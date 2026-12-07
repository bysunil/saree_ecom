# Kalyani Heritage Handlooms — Handcrafted Saree D2C Platform

A single-brand Indian D2C e-commerce platform for unique, limited-edition (1-of-1) handwoven sarees, built according to [handcrafted_saree_d2c_platform.md](handcrafted_saree_d2c_platform.md).

---

## Architecture Overview

- **Frontend (`/frontend`):** Next.js 15 (App Router, TypeScript) + Tailwind CSS with the **Royal Heritage & Festive** design system (`Cormorant Garamond` + `Plus Jakarta Sans` with `tabular-nums`).
- **Backend (`/backend`):** Python 3.11+ / FastAPI, SQLAlchemy 2.0 (async), Alembic, Pydantic v2, Celery + Redis worker, and WeasyPrint (with HTML fallback) for GST invoices.
- **Data & Infra (`docker-compose.yml`):** PostgreSQL 16, Redis 7 (atomic Lua cart reservations + pub/sub SSE), FastAPI API, Celery worker, and optional `wacrm` profile.

---

## Requirement vs. Implementation Status

| Spec Section | Requirement | Status | Implementation / Notes |
| :--- | :--- | :---: | :--- |
| **§1** | Single-brand D2C, invite-only weavers (no weaver login), India-only 5% GST, RBAC (`CUSTOMER`, `DESIGNER`, `OPS_ADMIN`, `SUPER_ADMIN`) | **Done** | `backend/app/models/__init__.py`, `backend/app/api/deps.py` |
| **§2** | Next.js 15 + Tailwind CSS + FastAPI + SQLAlchemy 2.0 + Alembic + PostgreSQL 16 + Redis 7 + Celery | **Done** | Verified via `docker compose up`, `alembic upgrade head`, `next build` (14 routes) |
| **§2 / §3.4** | Self-hosted `wacrm` two-way WhatsApp CRM | **Partial** | Outbound client (`wacrm_client.py`) and `/api/v1/webhooks/wacrm-inbound` are implemented. `wacrm` in `docker-compose.yml` is gated under `profiles: ["wacrm"]` because `ghcr.io/wacrm/wacrm:latest` returned `denied`; backend runs cleanly with `wacrm` offline. |
| **§2** | Cloudflare R2 media storage | **Done (Fallback-ready)** | `storage_service.py` + `/api/v1/media/presign` & `/upload` (uses R2 presigned PUT when `R2_*` env vars are set, or local media serving otherwise); wired into `/admin/catalog` and `/bespoke`. |
| **§2** | Razorpay Orders API, Payment Links & Webhooks | **Done (Modal + Mock)** | `razorpay_client.py`, `/api/v1/webhooks/razorpay`, and `checkout.razorpay.com/v1/checkout.js` modal in `checkout/page.tsx` (auto-simulates capture in placeholder mode). |
| **§2** | Transactional Email (Resend / Brevo) | **Done** | `email_service.py` supports Resend & Brevo APIs; wired into order confirmation Celery task and bespoke quote/balance endpoints. |
| **§3.1** | 1-of-1 stock, `SOLD_ARCHIVE` transition, 5-min Redis Lua lock (`+180s` extend), SSE inventory stream | **Done** | `inventory_lock.py`, `cart.py`, `StoreContext.tsx`, `CartDrawer.tsx` |
| **§3.2** | 4-Tier Hierarchical Policy Engine (`Product ▷ Category ▷ Weaver ▷ Global`) + order snapshotting | **Done** | `policy_resolver.py`, `admin/policies/page.tsx` (unit-tested) |
| **§3.3** | Split Sub-Orders by `weaver_id`, Coupons (no gift cards), CGST+SGST vs. IGST, Threshold-Cancellation Clawback (`Option A` vs `Option B`) | **Done** | `order_engine.py`, `checkout.py`, `account/orders/page.tsx` (unit-tested) |
| **§3.4** | Bespoke 3-step wizard, "Request Similar", Add-ons WhatsApp CTA, Custom Advance Quote & Balance Link | **Done** | `bespoke.py`, `bespoke/page.tsx`, `admin/bespoke/page.tsx` |
| **§3.5** | Internal Weaver Ledger (`CREDIT_PAYABLE` on delivery/dispatch, `DEBIT_PAYOUT` with UTR) | **Done** | `weaver_ledger_service.py`, `admin/orders/page.tsx`, `admin/weavers/page.tsx` |
| **§4** | PostgreSQL DDL (all 9 enums & 14 tables) | **Done** | `alembic/versions/0001_initial_schema.py` |
| **§6** | Storefront (`/`, `/collections`, `/products/[slug]`, `/bespoke`, `/account/orders`, `/checkout`, `/login`) | **Done** | All routes built and verified with `next build` |
| **§6** | Admin Portal (`/admin/orders`, `/admin/bespoke`, `/admin/policies`, `/admin/weavers`, `/admin/catalog`) | **Done** | All 5 ops modules built and verified with `next build` |

---

## UI-Focused Project & Page Structure (`/frontend`)

### Design System & Global Shell
- **Theme Tokens (`frontend/tailwind.config.ts`, `frontend/src/app/globals.css`):**
  - Canvases: `ivory-silk` (`#FAF6F0`), `sandstone-card` (`#F3ECE1`), `parchment-hover` (`#EAE0D0`)
  - Accents: `kanjeevaram-maroon` (`#5B1422`), `maroon-deep` (`#3E0B15`), `temple-emerald` (`#134E3A`), `antique-gold` (`#C59B27`), `gold-shimmer` (`#DFBE6F`)
  - Text & Badges: `charcoal-ink` (`#1F1A18`), `muted-bronze` (`#6B5E55`), `archived-charcoal` (`#3A322D`)
  - Typography: `Cormorant Garamond` (`font-serif`) for display/headings + `Plus Jakarta Sans` (`font-sans`, `tabular-nums`) for numerals, INR pricing, and countdown timers.
  - Motifs: `1px` antique-gold hairline borders (`rounded-sm`) and [OrnateDivider.tsx](frontend/src/components/OrnateDivider.tsx).
- **Global Shell (`frontend/src/app/layout.tsx`, `StoreContext.tsx`):**
  - [Navbar.tsx](frontend/src/components/Navbar.tsx): Top `#5B1422` announcement ribbon, sticky `#134E3A` emerald 5-minute reservation bar (`04:59` live countdown), navigation links (`Collections`, `Sold Archive`, `Bespoke Commission`, `My Orders`, `Ops Portal`), and `Bag (N)` trigger.
  - [CartDrawer.tsx](frontend/src/components/CartDrawer.tsx): Slide-over bag drawer displaying reserved 1-of-1 sarees, per-item live `tabular-nums` hold timers, `Release` lock button (`DELETE /api/v1/cart/release/{id}`), and `Proceed to Checkout` CTA.

### Customer Storefront Pages (7 Routes)

| Route | File | UI Focus & Key Interactive Elements |
| :--- | :--- | :--- |
| **`/`** | `frontend/src/app/page.tsx` | **Editorial Homepage:** Warm ivory hero with serif quote, dual CTAs (*Explore Limited Weaves* & *Commission Custom Saree*), 1px gold-framed drape photography, live **Curated Limited Weaves** `3:4` portrait grid (`ONLY 1 PIECE` / `ARCHIVED • REQUEST SIMILAR` badges), **Crafted by Master Guilds** cluster cards, and **Bespoke Commission** banner. |
| **`/collections`** | `frontend/src/app/collections/page.tsx` | **Catalog & Sold Archive:** Filterable by `weave_type`, `fabric`, and `Show Sold Archive` toggle. `3:4` portrait cards with hairline gold frames, loom hours/origin metadata, and status badges (`ONLY 1 PIECE` or `ARCHIVED • REQUEST SIMILAR`). |
| **`/products/[slug]`** | `frontend/src/app/products/[slug]/page.tsx` | **Product Detail Page (PDP):** Multi-image click-to-zoom gallery + `DRAPE_VIDEO` player + thumbnail strip; dynamic `sandstone-card` **Policy Rule Pills** (`Prepaid Only • Insured Air`, courier, return window); live SSE `/events/inventory-stream` lock state; dual CTAs (*Reserve & Proceed to Checkout* in Maroon + *Discuss Fall / Kuchu / Custom Blouse on WhatsApp* in Emerald); collapsible accordions for *The Master Weaver's Story* and *Fabric, Zari Purity & Care*. |
| **`/bespoke`** | `frontend/src/app/bespoke/page.tsx` | **3-Step Bespoke Commission Wizard:** Step 1 (*Occasion & Budget*), Step 2 (*Weave & Palette*), Step 3 (*Target Date, Notes & Reference Image Upload* via R2/local media endpoint). Syncs with `wacrm` and displays confirmation with generated `BSP-*` request number. |
| **`/checkout`** | `frontend/src/app/checkout/page.tsx` | **Checkout & Split Summary:** Saved address selector + inline address creator, coupon input (`FESTIVE2000`), **Weaver Fulfillment Splits** showing per-sub-order `CGST + SGST` vs. `IGST`, COD eligibility + `cod_advance_percent` split breakdown, `extend-lock` (`+180s`), and Razorpay JS Checkout Modal (with test-mode capture simulation). |
| **`/account/orders`** | `frontend/src/app/account/orders/page.tsx` | **My Orders & Smart Cancellation:** Parent orders with GST Tax Invoice PDF/HTML download, per-weaver split sub-order tracking (`AWB`, status), and **Smart Threshold-Coupon Cancellation Modal** presenting `Option A: Cancel Entire Order` vs. `Option B: Partial Cancel with Discount Clawback`. |
| **`/login`** | `frontend/src/app/login/page.tsx` | **Collector Auth:** Toggleable Sign In / Register card with HTTP-only cookie + JWT token storage. |

### Internal Operations & Atelier Portal (`/admin` — 5 Routes)

Shared Left-Sidebar Workspace: [frontend/src/app/admin/layout.tsx](frontend/src/app/admin/layout.tsx)

| Route | File | UI Focus & Ops Capabilities |
| :--- | :--- | :--- |
| **`/admin/orders`** | `frontend/src/app/admin/orders/page.tsx` | **Split Orders & AWB:** View parent orders and individual weaver sub-orders, update fulfillment status (`PENDING_PROCUREMENT` → `QC_AT_HUB` → `PACKED` → `SHIPPED` → `DELIVERED`), enter `AWB Tracking #`, and auto-credit `weaver_ledger` on `DELIVERED`. |
| **`/admin/bespoke`** | `frontend/src/app/admin/bespoke/page.tsx` | **Bespoke & `wacrm` Kanban Pipeline:** 4-column board (`NEW INQUIRY`, `QUOTE / WHATSAPP`, `IN WEAVING & QC`, `DISPATCHED / DONE`) with `wacrm` deal IDs, custom advance quote modal (`Send Adv Link`), and `Trigger Balance Link` button. |
| **`/admin/catalog`** | `frontend/src/app/admin/catalog/page.tsx` | **1-of-1 Catalog & Coupons:** Upload 1-of-1 sarees with direct R2/local file upload (`image/*,video/*`), assign weaver & category, and create flat or threshold-clawback coupons. |
| **`/admin/policies`** | `frontend/src/app/admin/policies/page.tsx` | **4-Tier Policy Matrix Editor:** Configure `GLOBAL`, `WEAVER`, `CATEGORY`, and `PRODUCT` overrides for COD eligibility, courier partner, return type/window, and mandatory unboxing video. |
| **`/admin/weavers`** | `frontend/src/app/admin/weavers/page.tsx` | **Invite-Only Weavers & Payable Ledger:** Register weavers (no login), inspect `Total Payable`, `Settled`, and `Pending` balances, and record bank `UTR` settlements (`DEBIT_PAYOUT`). |

---

## Quick Start (Local Development)

### 1. Start Backend Stack (Docker Compose)
```powershell
Copy-Item .env.example .env
docker compose up --build -d
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.seed
```
- API & Swagger Docs: `http://localhost:8000/docs`

### 2. Start Frontend (Next.js 15)
```powershell
cd frontend
npm install
npm run dev
```
- Storefront: `http://localhost:3000`

### 3. Demo Accounts (Seeded)
- **Customer:** `ananya@example.com` / `Saree@123`
- **Super Admin (Ops Portal `/admin/orders`):** `admin@kalyaniheritage.in` / `Admin@123`
- **Threshold Coupon:** `FESTIVE2000` (₹2,000 off on orders ≥ ₹18,000)

---

## Verification

- **Backend (`pytest`):**
  ```powershell
  cd backend
  .\.venv\Scripts\pytest.exe -v
  ```
  Verified: `5 passed` (`test_engines.py` + `test_api.py`).
- **Frontend (`next build`):**
  ```powershell
  cd frontend
  npm run build
  ```
  Verified: All 14 routes compiled and type-checked with 0 errors.
