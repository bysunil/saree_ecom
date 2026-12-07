import hashlib
import json
import os
import secrets
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel

DB_PATH = os.getenv("WACRM_DB_PATH", "./wacrm.db")
DEFAULT_API_KEY = os.getenv("WACRM_API_KEY", "dev-wacrm-secret")

app = FastAPI(title="wacrm-local", version="1.0.0")


def _conn() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DB_PATH) or ".", exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _init_db() -> None:
    with _conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS admins (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS contacts (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                phone TEXT UNIQUE NOT NULL,
                email TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS deals (
                id TEXT PRIMARY KEY,
                contact_id TEXT NOT NULL,
                title TEXT NOT NULL,
                stage TEXT NOT NULL,
                metadata TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                phone TEXT NOT NULL,
                template TEXT NOT NULL,
                variables TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )


@app.on_event("startup")
def on_startup() -> None:
    _init_db()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _hash_password(password: str, salt: Optional[str] = None) -> str:
    use_salt = salt or secrets.token_hex(8)
    digest = hashlib.sha256(f"{use_salt}:{password}".encode("utf-8")).hexdigest()
    return f"{use_salt}${digest}"


def _verify_password(password: str, stored: str) -> bool:
    if "$" not in stored:
        return False
    salt, _ = stored.split("$", 1)
    return secrets.compare_digest(_hash_password(password, salt), stored)


def _require_api_key(authorization: Optional[str] = Header(default=None)) -> str:
    if not DEFAULT_API_KEY:
        return ""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer API key",
        )
    token = authorization.removeprefix("Bearer ").strip()
    if not secrets.compare_digest(token, DEFAULT_API_KEY):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key",
        )
    return token


class LoginIn(BaseModel):
    email: str
    password: str


class ContactIn(BaseModel):
    name: str
    phone: str
    email: Optional[str] = None


class DealIn(BaseModel):
    contact_id: str
    title: str
    stage: str = "NEW_INQUIRY"
    metadata: dict[str, Any] = {}


class SendTemplateIn(BaseModel):
    phone: str
    template: str
    variables: dict[str, Any] = {}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "wacrm-local"}


@app.post("/api/auth/login")
def login(payload: LoginIn) -> dict[str, str]:
    email = payload.email.strip().lower()
    if not email or not payload.password:
        raise HTTPException(status_code=400, detail="Email and password are required")

    with _conn() as conn:
        row = conn.execute(
            "SELECT id, email, password_hash FROM admins WHERE email = ?", (email,)
        ).fetchone()
        if row is None:
            admin_id = str(uuid.uuid4())
            conn.execute(
                "INSERT INTO admins (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (admin_id, email, _hash_password(payload.password), _now()),
            )
            conn.commit()
        elif not _verify_password(payload.password, row["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password")

    return {"token": DEFAULT_API_KEY, "email": email}


@app.post("/api/contacts")
def upsert_contact(
    payload: ContactIn, _: str = Depends(_require_api_key)
) -> dict[str, Any]:
    now = _now()
    phone = payload.phone.strip()
    with _conn() as conn:
        existing = conn.execute(
            "SELECT id FROM contacts WHERE phone = ?", (phone,)
        ).fetchone()
        if existing:
            contact_id = existing["id"]
            conn.execute(
                "UPDATE contacts SET name = ?, email = ?, updated_at = ? WHERE id = ?",
                (payload.name.strip(), payload.email, now, contact_id),
            )
        else:
            contact_id = str(uuid.uuid4())
            conn.execute(
                "INSERT INTO contacts (id, name, phone, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (contact_id, payload.name.strip(), phone, payload.email, now, now),
            )
        conn.commit()

    return {
        "id": contact_id,
        "contact_id": contact_id,
        "name": payload.name.strip(),
        "phone": phone,
        "email": payload.email,
    }


@app.get("/api/contacts")
def list_contacts(_: str = Depends(_require_api_key)) -> list[dict[str, Any]]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT id, name, phone, email, created_at, updated_at FROM contacts ORDER BY updated_at DESC LIMIT 100"
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/deals")
def create_deal(
    payload: DealIn, _: str = Depends(_require_api_key)
) -> dict[str, Any]:
    deal_id = str(uuid.uuid4())
    now = _now()
    with _conn() as conn:
        conn.execute(
            "INSERT INTO deals (id, contact_id, title, stage, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (
                deal_id,
                payload.contact_id,
                payload.title.strip(),
                payload.stage,
                json.dumps(payload.metadata),
                now,
            ),
        )
        conn.commit()

    return {
        "id": deal_id,
        "deal_id": deal_id,
        "contact_id": payload.contact_id,
        "title": payload.title.strip(),
        "stage": payload.stage,
        "metadata": payload.metadata,
        "created_at": now,
    }


@app.get("/api/deals")
def list_deals(_: str = Depends(_require_api_key)) -> list[dict[str, Any]]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT id, contact_id, title, stage, metadata, created_at FROM deals ORDER BY created_at DESC LIMIT 100"
        ).fetchall()
    result = []
    for r in rows:
        item = dict(r)
        try:
            item["metadata"] = json.loads(item["metadata"])
        except Exception:
            item["metadata"] = {}
        result.append(item)
    return result


@app.post("/api/webhooks/send-template")
def send_template(
    payload: SendTemplateIn, _: str = Depends(_require_api_key)
) -> dict[str, Any]:
    msg_id = str(uuid.uuid4())
    now = _now()
    with _conn() as conn:
        conn.execute(
            "INSERT INTO messages (id, phone, template, variables, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (
                msg_id,
                payload.phone.strip(),
                payload.template.strip(),
                json.dumps(payload.variables),
                "sent",
                now,
            ),
        )
        conn.commit()

    return {
        "id": msg_id,
        "phone": payload.phone.strip(),
        "template": payload.template.strip(),
        "status": "sent",
        "created_at": now,
    }


@app.get("/api/messages")
def list_messages(_: str = Depends(_require_api_key)) -> list[dict[str, Any]]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT id, phone, template, variables, status, created_at FROM messages ORDER BY created_at DESC LIMIT 100"
        ).fetchall()
    result = []
    for r in rows:
        item = dict(r)
        try:
            item["variables"] = json.loads(item["variables"])
        except Exception:
            item["variables"] = {}
        result.append(item)
    return result
