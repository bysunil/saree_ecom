import io
import uuid
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.rate_limit import _fallback_buckets, enforce_rate_limit
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models import Category, PolicyRule, PolicyScope, Product, ProductStatus, User, UserRole, Weaver
from app.services.policy_resolver import resolve_effective_policies_batch, resolve_effective_policy


class _SyncToAsyncSession:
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
def sec_env():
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

    with SessionLocal() as db:
        customer = User(
            full_name="Test Buyer",
            phone="+919999900001",
            email="buyer@test.in",
            password_hash=hash_password("StrongPass123!"),
            role=UserRole.CUSTOMER,
        )
        weaver = Weaver(
            code="WVR-SEC-1",
            name="Security Test Weaver",
            cluster_region="Varanasi",
            contact_phone="+919999900002",
        )
        cat = Category(name="Banarasi", slug="banarasi-sec", hsn_code="5007", gst_rate=Decimal("5.00"))
        db.add_all([customer, weaver, cat])
        db.flush()

        prod = Product(
            sku="SEC-001",
            weaver_id=weaver.id,
            category_id=cat.id,
            title="Test Banarasi Silk",
            slug="test-banarasi-sec",
            weave_type="Banarasi",
            fabric="Silk",
            base_price=Decimal("15000.00"),
            weaver_cost_price=Decimal("9000.00"),
            stock_qty=1,
            status=ProductStatus.ACTIVE,
        )
        db.add(prod)
        db.flush()

        db.add(PolicyRule(scope_type=PolicyScope.GLOBAL, allow_cod=False, return_window_days=7))
        db.add(PolicyRule(scope_type=PolicyScope.CATEGORY, scope_id=cat.id, allow_cod=True))
        db.commit()

        token = create_access_token(str(customer.id), customer.role.value)
        yield TestClient(app), token, SessionLocal, prod.id

    app.dependency_overrides.clear()


def test_unauthenticated_routes_rejected(sec_env):
    client, _, _, _ = sec_env
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/orders").status_code == 401
    assert client.get("/api/v1/admin/orders").status_code == 401
    assert client.get("/api/v1/admin/audit-logs").status_code == 401


def test_csrf_untrusted_origin_blocked_for_cookie_auth(sec_env):
    client, token, _, _ = sec_env
    client.cookies.set("saree_access_token", token)
    resp = client.post(
        "/api/v1/addresses",
        headers={"Origin": "https://evil-attacker.example"},
        json={
            "full_name": "Evil",
            "phone": "+919999900099",
            "line1": "Bad Street",
            "city": "Nowhere",
            "state_code": "KA",
            "pincode": "560001",
        },
    )
    assert resp.status_code == 403
    assert "CSRF" in resp.json()["detail"]


def test_upload_rejects_bad_extension_and_magic_bytes(sec_env):
    client, token, _, _ = sec_env
    headers = {"Authorization": f"Bearer {token}"}

    # Disallowed extension
    bad_ext = client.post(
        "/api/v1/media/upload",
        headers=headers,
        data={"folder": "bespoke"},
        files={"file": ("xss.svg", io.BytesIO(b"<svg onload=alert(1)></svg>"), "image/svg+xml")},
    )
    assert bad_ext.status_code == 400

    # Fake JPG with HTML bytes (magic-byte mismatch)
    fake_jpg = client.post(
        "/api/v1/media/upload",
        headers=headers,
        data={"folder": "bespoke"},
        files={"file": ("fake.jpg", io.BytesIO(b"<html><script>alert(1)</script></html>"), "image/jpeg")},
    )
    assert fake_jpg.status_code == 400
    assert "do not match" in fake_jpg.json()["detail"]


@pytest.mark.asyncio
async def test_rate_limiter_fallback_blocks_after_limit(monkeypatch):
    _fallback_buckets.clear()

    async def broken_redis():
        raise ConnectionError("offline")

    monkeypatch.setattr("app.core.rate_limit.get_redis", broken_redis)

    await enforce_rate_limit("unit_test_rl", limit=2, window_seconds=60, scope_key="ip1")
    await enforce_rate_limit("unit_test_rl", limit=2, window_seconds=60, scope_key="ip1")
    with pytest.raises(Exception) as exc:
        await enforce_rate_limit("unit_test_rl", limit=2, window_seconds=60, scope_key="ip1")
    assert getattr(exc.value, "status_code", None) == 429


@pytest.mark.asyncio
async def test_batch_policy_resolver_matches_single(sec_env):
    _, _, SessionLocal, prod_id = sec_env
    with SessionLocal() as db:
        prod = db.query(Product).filter(Product.id == prod_id).first()
        async_db = _SyncToAsyncSession(db)
        single = await resolve_effective_policy(async_db, prod.id, prod.category_id, prod.weaver_id)
        batched = await resolve_effective_policies_batch(async_db, [prod])
        assert batched[prod.id] == single
        assert batched[prod.id]["allow_cod"] is True
        assert batched[prod.id]["return_window_days"] == 7


def test_jwt_logout_revokes_jti_immediately(sec_env):
    client, token, _, _ = sec_env
    headers = {"Authorization": f"Bearer {token}"}

    # Token works before logout
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200

    # Logout revokes jti on server
    out = client.post("/api/v1/auth/logout", headers=headers)
    assert out.status_code == 200

    # Same JWT must now be rejected even before expiry
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_jwt_logout_all_bumps_token_version(sec_env):
    client, token_device_a, SessionLocal, _ = sec_env
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "buyer@test.in").first()
        token_device_b = create_access_token(
            str(user.id), user.role.value, token_version=user.token_version
        )

    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_device_a}"}).status_code == 200
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_device_b}"}).status_code == 200

    res = client.post("/api/v1/auth/logout-all", headers={"Authorization": f"Bearer {token_device_a}"})
    assert res.status_code == 200

    # Both devices' tokens are now rejected immediately
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_device_a}"}).status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_device_b}"}).status_code == 401


def test_checkout_idempotency_prevents_double_charge(sec_env):
    client, token, _, prod_id = sec_env
    headers = {"Authorization": f"Bearer {token}"}

    addr = client.post(
        "/api/v1/addresses",
        headers=headers,
        json={
            "full_name": "Test Buyer",
            "phone": "+919999900001",
            "line1": "10 Silk Street",
            "city": "Bengaluru",
            "state_code": "KA",
            "pincode": "560001",
            "is_default": True,
        },
    )
    assert addr.status_code == 201
    address_id = addr.json()["id"]

    idem_headers = {**headers, "Idempotency-Key": "idem-double-tap-001"}
    payload = {
        "items": [{"product_id": str(prod_id), "quantity": 1}],
        "address_id": address_id,
        "payment_mode": "PREPAID",
    }

    first = client.post("/api/v1/checkout/create-order", headers=idem_headers, json=payload)
    assert first.status_code == 201

    # Simulate double tap with the exact same Idempotency-Key
    second = client.post("/api/v1/checkout/create-order", headers=idem_headers, json=payload)
    assert second.status_code == 201
    assert second.json()["parent_order_id"] == first.json()["parent_order_id"]
    assert second.json()["order_number"] == first.json()["order_number"]
    assert second.json()["idempotent_replay"] is True


def test_error_spike_monitor_logs_critical_alert(caplog):
    from app.core.error_monitor import _error_timestamps, record_server_error
    import app.core.error_monitor as em

    _error_timestamps.clear()
    em._last_alert_sent_at = 0.0
    with caplog.at_level("CRITICAL"):
        for _ in range(5):
            record_server_error(500, "/api/v1/test-boom")
    assert any("ERROR_SPIKE_ALERT" in rec.message for rec in caplog.records)
