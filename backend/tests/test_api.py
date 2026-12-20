import uuid
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models import Category, Product, ProductStatus, User, UserRole, Weaver


class _SyncToAsyncSession:
    """Minimal async-compatible adapter over a sync SQLAlchemy Session for Windows sandbox testing."""

    def __init__(self, session: Session):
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
def client(monkeypatch):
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

    async def fake_get_redis():
        raise ConnectionError("Redis disabled in unit test")

    monkeypatch.setattr("app.api.v1.products.get_redis", fake_get_redis)

    otp_store: dict[str, str] = {}
    sent_otps: list[str] = []

    class FakeRedis:
        async def get(self, key: str):
            return otp_store.get(key)

        async def set(self, key: str, value: str, ex: int | None = None):
            otp_store[key] = value

        async def incr(self, key: str) -> int:
            val = int(otp_store.get(key, "0")) + 1
            otp_store[key] = str(val)
            return val

        async def delete(self, *keys: str):
            for k in keys:
                otp_store.pop(k, None)

    fake_redis = FakeRedis()

    async def override_auth_redis():
        return fake_redis

    async def fake_send_template(self, phone: str, template_name: str, variables: dict):
        sent_otps.append(str(variables["otp"]))
        return True

    async def fake_upsert_contact(self, full_name: str, phone: str, email=None):
        return "wacrm-contact-1"

    monkeypatch.setattr("app.api.v1.auth.get_redis", override_auth_redis)
    monkeypatch.setattr("app.services.wacrm_client.WacrmClient.send_template", fake_send_template)
    monkeypatch.setattr("app.services.wacrm_client.WacrmClient.upsert_contact", fake_upsert_contact)
    client_sent_otps = sent_otps

    with SessionLocal() as db:
        admin = User(
            full_name="Admin User",
            phone="+919000000001",
            email="admin@test.in",
            password_hash=hash_password("Admin@123"),
            role=UserRole.SUPER_ADMIN,
        )
        weaver = Weaver(
            code="WVR-TEST-01",
            name="Test Kanchi Weaver",
            cluster_region="Kanchipuram",
            contact_phone="+919000000002",
        )
        cat = Category(name="Kanchipuram", slug="kanchipuram", hsn_code="5007", gst_rate=Decimal("5.00"))
        db.add_all([admin, weaver, cat])
        db.flush()

        prod = Product(
            sku="TST-001",
            weaver_id=weaver.id,
            category_id=cat.id,
            title="Test Korvai Silk",
            slug="test-korvai-silk",
            weave_type="Korvai",
            fabric="Mulberry Silk",
            base_price=Decimal("20000.00"),
            weaver_cost_price=Decimal("14000.00"),
            stock_qty=1,
            status=ProductStatus.ACTIVE,
        )
        db.add(prod)
        db.commit()

    with TestClient(app) as tc:
        tc.sent_otps = client_sent_otps  # type: ignore[attr-defined]
        yield tc

    app.dependency_overrides.clear()
    engine.dispose()


def test_auth_catalog_and_checkout_flow(client: TestClient):
    # 1. Send WhatsApp OTP & Register customer
    otp_resp = client.post("/api/v1/auth/send-otp", json={"phone": "+919876543210"})
    assert otp_resp.status_code == 200
    otp_code = client.sent_otps[-1]  # type: ignore[attr-defined]

    # 1a. Reject registration without age confirmation & terms acceptance
    missing_consent = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Priya Nair",
            "phone": "+919876543210",
            "email": "priya@test.in",
            "password": "Password123",
            "otp": otp_code,
        },
    )
    assert missing_consent.status_code == 400

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Priya Nair",
            "phone": "+919876543210",
            "email": "priya@test.in",
            "password": "Password123",
            "otp": otp_code,
            "age_confirmed": True,
            "terms_accepted": True,
            "marketing_opt_in": False,
        },
    )
    assert reg.status_code == 201
    assert reg.json()["user"]["age_verified"] is True
    assert reg.json()["user"]["privacy_policy_version"] is not None
    assert reg.json()["user"]["marketing_opt_in"] is False
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1b. Verify WhatsApp OTP login for existing user
    login_otp_send = client.post(
        "/api/v1/auth/send-otp",
        json={"phone": "+919876543210", "purpose": "login"},
    )
    assert login_otp_send.status_code == 200
    login_otp_code = client.sent_otps[-1]  # type: ignore[attr-defined]
    login_otp_resp = client.post(
        "/api/v1/auth/login-otp",
        json={"phone": "+919876543210", "otp": login_otp_code},
    )
    assert login_otp_resp.status_code == 200
    assert login_otp_resp.json()["user"]["phone"] == "+919876543210"

    # 2. List & view product detail
    prods = client.get("/api/v1/products")
    assert prods.status_code == 200
    assert len(prods.json()) == 1
    prod_id = prods.json()[0]["id"]

    detail = client.get("/api/v1/products/test-korvai-silk")
    assert detail.status_code == 200
    assert detail.json()["resolved_policy"]["courier_partner"] == "BLUEDART"

    # 3. Create address & preview checkout
    addr = client.post(
        "/api/v1/addresses",
        headers=headers,
        json={
            "full_name": "Priya Nair",
            "phone": "+919876543210",
            "line1": "12 MG Road",
            "city": "Bengaluru",
            "state_code": "KA",
            "pincode": "560001",
            "is_default": True,
        },
    )
    assert addr.status_code == 201
    address_id = addr.json()["id"]

    prev = client.post(
        "/api/v1/checkout/preview",
        headers=headers,
        json={
            "items": [{"product_id": prod_id, "quantity": 1}],
            "address_id": address_id,
        },
    )
    assert prev.status_code == 200
    data = prev.json()
    assert data["subtotal"] == 20000.0
    assert data["tax_total"] == 1000.0
    assert data["grand_total"] == 21000.0
    assert data["sub_orders"][0]["cgst"] == 500.0
    assert data["sub_orders"][0]["sgst"] == 500.0
    assert data["sub_orders"][0]["igst"] == 0.0

    # 4. Create order
    order_res = client.post(
        "/api/v1/checkout/create-order",
        headers=headers,
        json={
            "items": [{"product_id": prod_id, "quantity": 1}],
            "address_id": address_id,
            "payment_mode": "PREPAID",
        },
    )
    assert order_res.status_code == 201
    assert order_res.json()["grand_total"] == 21000.0

    # 5. Security RBAC check: CUSTOMER must be blocked (403) from admin & catalog upload endpoints
    assert client.get("/api/v1/admin/orders", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/banners", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/weavers", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/audit-logs", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/privacy-requests", headers=headers).status_code == 403
    assert (
        client.post(
            "/api/v1/media/presign",
            headers=headers,
            json={"filename": "hack.jpg", "folder": "sarees"},
        ).status_code
        == 403
    )

    # 6. Privacy self-service export & deletion request
    export_res = client.get("/api/v1/auth/privacy/export", headers=headers)
    assert export_res.status_code == 200
    assert export_res.json()["profile"]["email"] == "priya@test.in"
    del_res = client.post(
        "/api/v1/auth/privacy/delete-request",
        headers=headers,
        json={"reason": "Testing deletion flow"},
    )
    assert del_res.status_code == 202
    assert del_res.json()["status"] == "PENDING"
    cancel_del = client.delete("/api/v1/auth/privacy/delete-request", headers=headers)
    assert cancel_del.status_code == 200
