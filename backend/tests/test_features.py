import asyncio
import io
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models import (
    BespokeRequest,
    Category,
    OrderItem,
    ParentOrder,
    PaymentStatus,
    Product,
    ProductStatus,
    SubOrder,
    SubOrderStatus,
    User,
    UserRole,
    Weaver,
)
from app.services.delhivery_client import (
    apply_delhivery_status_update,
    ensure_delhivery_shipment_mapped,
    schedule_delhivery_pickup_for_sub_order,
)
from app.services.media_optimizer import optimize_image_lossless


class _SyncToAsyncSession:
    def __init__(self, session):
        self._s = session

    def add(self, obj):
        self._s.add(obj)

    def add_all(self, objs):
        self._s.add_all(objs)

    async def execute(self, stmt, *args, **kwargs):
        return self._s.execute(stmt, *args, **kwargs)

    async def flush(self):
        self._s.flush()

    async def commit(self):
        self._s.commit()

    async def refresh(self, obj):
        self._s.refresh(obj)

    async def close(self):
        self._s.close()


@pytest.fixture
def feature_env():
    engine = create_engine(
        "sqlite:///:memory:",
        echo=False,
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)

    async def override_get_db():
        db = SessionLocal()
        try:
            yield _SyncToAsyncSession(db)
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    db = SessionLocal()
    admin = User(
        full_name="Ops Admin",
        email="ops@kalyaniheritage.in",
        phone="+919900000001",
        password_hash=hash_password("Admin@123"),
        role=UserRole.OPS_ADMIN,
    )
    customer = User(
        full_name="Meera Iyer",
        email="meera@example.com",
        phone="+919900000002",
        password_hash=hash_password("Saree@123"),
        role=UserRole.CUSTOMER,
    )
    weaver = Weaver(name="Kanchipuram Guild", code="KAN01", cluster_region="Kanchipuram", contact_phone="+919800000001")
    cat = Category(name="Kanchipuram Silk", slug="kanchipuram-silk", hsn_code="5007", gst_rate=Decimal("5.00"))
    db.add_all([admin, customer, weaver, cat])
    db.flush()

    prod = Product(
        sku="KLY-TEST-01",
        weaver_id=weaver.id,
        category_id=cat.id,
        title="Crimson Temple Kanchipuram",
        slug="crimson-temple-kanchipuram",
        weave_type="Korvai",
        fabric="Pure Mulberry Silk",
        base_price=Decimal("24000.00"),
        weaver_cost_price=Decimal("16000.00"),
        stock_qty=1,
        status=ProductStatus.ACTIVE,
    )
    db.add(prod)
    db.flush()

    order = ParentOrder(
        order_number="KLY-TEST-1001",
        billing_invoice_number="INV-KLY-TEST-1001",
        user_id=customer.id,
        shipping_address_snapshot={
            "full_name": "Meera Iyer",
            "phone": "+919900000002",
            "line1": "12 MG Road",
            "city": "Bengaluru",
            "state_code": "KA",
            "pincode": "560001",
        },
        subtotal=Decimal("24000.00"),
        coupon_discount_amount=Decimal("0.00"),
        tax_total=Decimal("1200.00"),
        grand_total=Decimal("25200.00"),
        payment_mode="PREPAID",
        payment_status=PaymentStatus.PAID,
    )
    db.add(order)
    db.flush()

    so = SubOrder(
        parent_order_id=order.id,
        weaver_id=weaver.id,
        sub_order_number="KLY-TEST-1001-S1",
        status=SubOrderStatus.PACKED,
        item_subtotal=Decimal("24000.00"),
        net_payable=Decimal("25200.00"),
        courier_name="DELHIVERY",
        applied_policy_snapshot={"courier_partner": "DELHIVERY"},
    )
    db.add(so)
    db.flush()
    db.add(
        OrderItem(
            sub_order_id=so.id,
            product_id=prod.id,
            quantity=1,
            unit_price=Decimal("24000.00"),
            weaver_cost_snapshot=Decimal("16000.00"),
        )
    )

    bespoke = BespokeRequest(
        request_number="BSP-TEST-01",
        user_id=customer.id,
        occasion="Bridal",
    )
    db.add(bespoke)
    db.commit()

    yield {
        "client": TestClient(app),
        "admin_token": create_access_token(str(admin.id), admin.role.value),
        "customer_token": create_access_token(str(customer.id), customer.role.value),
        "product_id": str(prod.id),
        "weaver_id": str(weaver.id),
        "category_id": str(cat.id),
        "bespoke_id": str(bespoke.id),
        "order_id": str(order.id),
        "sub_order_id": str(so.id),
    }

    db.close()
    app.dependency_overrides.clear()


def test_lossless_media_optimizer_preserves_pixels():
    img = Image.new("RGB", (320, 400), color=(122, 24, 38))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    raw = buf.getvalue()

    opt_bytes, opt_name = optimize_image_lossless(raw, "saree.png")
    assert opt_name == "saree.webp"
    assert len(opt_bytes) <= len(raw)

    decoded = Image.open(io.BytesIO(opt_bytes)).convert("RGB")
    assert decoded.getpixel((10, 10)) == (122, 24, 38)
    assert decoded.size == (320, 400)

    video_bytes, video_name = optimize_image_lossless(b"fake-mp4-stream", "drape.mp4")
    assert video_name == "drape.mp4"
    assert video_bytes == b"fake-mp4-stream"


def test_delhivery_mapping_and_pickup_flow():
    order = ParentOrder(
        order_number="KLY-DLV-01",
        billing_invoice_number="INV-DLV-01",
        shipping_address_snapshot={
            "full_name": "Ananya",
            "phone": "9820011223",
            "line1": "402 Worli",
            "city": "Mumbai",
            "state_code": "MH",
            "pincode": "400018",
        },
        subtotal=Decimal("20000.00"),
        tax_total=Decimal("1000.00"),
        grand_total=Decimal("21000.00"),
        payment_mode="PREPAID",
    )
    so = SubOrder(
        sub_order_number="KLY-DLV-01-S1",
        status=SubOrderStatus.PENDING_PROCUREMENT,
        item_subtotal=Decimal("20000.00"),
        net_payable=Decimal("21000.00"),
        applied_policy_snapshot={},
    )
    so.items = []

    details = asyncio.run(ensure_delhivery_shipment_mapped(so, order))
    assert so.courier_name == "DELHIVERY"
    assert so.awb_tracking_number.startswith("DLV")
    assert details["scans"][0]["status"] == "Manifested"

    pickup_details = asyncio.run(schedule_delhivery_pickup_for_sub_order(so, order))
    assert so.delhivery_pickup_id.startswith("PKP-")
    assert pickup_details["scans"][0]["status"] == "Ready for Pickup"

    new_status = apply_delhivery_status_update(so, status_label="Delivered", location="Mumbai")
    assert new_status == SubOrderStatus.DELIVERED


def test_admin_dashboard_product_edit_and_bespoke_media_limit(feature_env):
    c: TestClient = feature_env["client"]
    admin_hdr = {"Authorization": f"Bearer {feature_env['admin_token']}"}
    cust_hdr = {"Authorization": f"Bearer {feature_env['customer_token']}"}

    # 1. Dashboard insights
    dash = c.get("/api/v1/admin/dashboard/insights", headers=admin_hdr)
    assert dash.status_code == 200
    kpis = dash.json()["kpis"]
    assert kpis["total_orders"] == 1
    assert kpis["net_revenue"] == 25200.0

    # 2. Admin product get + edit
    pid = feature_env["product_id"]
    p_get = c.get(f"/api/v1/admin/catalog/products/{pid}", headers=admin_hdr)
    assert p_get.status_code == 200
    assert p_get.json()["sku"] == "KLY-TEST-01"

    p_patch = c.patch(
        f"/api/v1/admin/catalog/products/{pid}",
        headers=admin_hdr,
        json={
            "sku": "KLY-TEST-01",
            "weaver_id": feature_env["weaver_id"],
            "category_id": feature_env["category_id"],
            "title": "Crimson Temple Kanchipuram (Edited)",
            "slug": "crimson-temple-kanchipuram",
            "weave_type": "Korvai",
            "fabric": "Pure Mulberry Silk",
            "base_price": 26500,
            "weaver_cost_price": 17000,
            "stock_qty": 1,
            "status": "ACTIVE",
            "media_urls": [],
        },
    )
    assert p_patch.status_code == 200

    # 3. Bespoke notes reference media limit (max 6)
    bid = feature_env["bespoke_id"]
    too_many = c.patch(
        f"/api/v1/bespoke/requests/{bid}/notes",
        headers=cust_hdr,
        json={
            "notes": "My motif ideas",
            "reference_images": [f"https://cdn.example.com/{i}.webp" for i in range(7)],
        },
    )
    assert too_many.status_code == 422

    ok_notes = c.patch(
        f"/api/v1/bespoke/requests/{bid}/notes",
        headers=cust_hdr,
        json={
            "notes": "My motif ideas",
            "reference_images": [f"https://cdn.example.com/{i}.webp" for i in range(6)],
        },
    )
    assert ok_notes.status_code == 200
    assert len(ok_notes.json()["reference_images"]) == 6


def test_security_headers_xss_escaping_and_webhook_auth(feature_env, monkeypatch):
    c: TestClient = feature_env["client"]

    # 1. Security headers present on responses
    health = c.get("/health")
    assert health.status_code == 200
    assert health.headers.get("X-Content-Type-Options") == "nosniff"
    assert health.headers.get("X-Frame-Options") == "DENY"
    assert health.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"

    # 2. Path traversal blocked on media endpoint
    trav = c.get("/api/v1/media/files/sarees/../../main.py")
    assert trav.status_code in (400, 404)

    # 3. Delhivery webhook fails closed in production when secret is unset
    from app.core.config import get_settings

    cfg = get_settings()
    monkeypatch.setattr(cfg, "ENVIRONMENT", "production")
    monkeypatch.setattr(cfg, "DELHIVERY_WEBHOOK_SECRET", "")
    r_unconfigured = c.post("/api/v1/webhooks/delhivery", json={"waybill": "DLV123", "status": "Delivered"})
    assert r_unconfigured.status_code == 503

    monkeypatch.setattr(cfg, "DELHIVERY_WEBHOOK_SECRET", "super-secret-dlv")
    r_bad = c.post(
        "/api/v1/webhooks/delhivery",
        headers={"x-delhivery-secret": "wrong"},
        json={"waybill": "DLV123", "status": "Delivered"},
    )
    assert r_bad.status_code == 400

    # 4. Invoice HTML generation escapes XSS payloads
    from datetime import datetime, timezone
    from pathlib import Path
    import app.services.invoice_service as inv_mod

    captured_html: list[str] = []
    orig_env_cls = inv_mod.Environment

    class CapturingEnv(orig_env_cls):
        def from_string(self, source, *args, **kwargs):
            tmpl = super().from_string(source, *args, **kwargs)
            orig_render = tmpl.render

            def wrapped_render(*r_args, **r_kwargs):
                out = orig_render(*r_args, **r_kwargs)
                captured_html.append(out)
                return out

            tmpl.render = wrapped_render
            return tmpl

    monkeypatch.setattr(inv_mod, "Environment", CapturingEnv)

    xss_order = ParentOrder(
        order_number="KLY-XSS-1",
        billing_invoice_number="INV-XSS-1",
        shipping_address_snapshot={
            "full_name": "<script>alert(1)</script>",
            "line1": "MG Rd",
            "city": "BLR",
            "state_code": "KA",
            "pincode": "560001",
            "phone": "999",
        },
        subtotal=Decimal("100.00"),
        coupon_discount_amount=Decimal("0.00"),
        tax_total=Decimal("5.00"),
        grand_total=Decimal("105.00"),
        payment_mode="PREPAID",
        payment_status=PaymentStatus.PAID,
        created_at=datetime.now(timezone.utc),
    )
    xss_order.sub_orders = []
    inv_mod.generate_gst_invoice_pdf(xss_order)
    pdf_file = Path(cfg.INVOICE_STORAGE_DIR) / "INV-XSS-1.pdf"
    if pdf_file.exists():
        pdf_file.unlink()
    assert captured_html
    assert "<script>alert(1)</script>" not in captured_html[0]
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in captured_html[0]

