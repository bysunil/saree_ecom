# Project Specification & System Blueprint: Handcrafted Saree D2C Platform

**Target Agent:** Antigravity (Autonomous Coding & Architecture Agent)  
**Document Purpose:** Complete, self-contained specification covering product requirements, system architecture, database schema, business logic engines, third-party integrations, and UI/UX design system. Proceed directly to scaffolding and implementation without asking clarifying questions.

---

## 1. Executive Summary & Business Model

* **Platform Type:** Single-brand Indian D2C e-commerce platform for unique, limited-edition, handwoven sarees.
* **Fulfillment & Supply Model:** Centralized procurement & Quality Check (QC) hub paired with an **invite-only network of master weavers/manufacturers**. All products are sold strictly under the platform's brand name. Weavers do not have login access; internal operations admins manage all weaver records, manufacturing assignments, and payout ledgers.
* **Geography & Tax:** India-only D2C. Auto-generates GST-compliant PDF tax invoices (5% GST on handloom/silk sarees; CGST+SGST for intra-state orders, IGST for inter-state orders). No external accounting/billing software is used.
* **Authentication:** Mandatory user registration/login before purchasing or requesting bespoke commissions. Role-Based Access Control (RBAC) for `CUSTOMER`, `DESIGNER`, `OPS_ADMIN`, and `SUPER_ADMIN`.

---

## 2. Tech Stack & Free-Tier Infrastructure

* **Frontend:** Next.js 15 (App Router, TypeScript) + Tailwind CSS (deployed on Vercel Hobby Tier).
* **Backend:** Python 3.11+ with FastAPI, SQLAlchemy 2.0 (async), Alembic, and Pydantic v2.
* **Background Workers:** ARQ or Celery with Redis broker (for async GST invoice generation, `wacrm` API sync, and email delivery).
* **Database:** PostgreSQL 16 (Neon or Supabase Free Tier).
* **Cache & Distributed Locks:** Redis (Upstash Free Tier) for 5-minute atomic inventory reservations.
* **WhatsApp CRM:** Self-hosted open-source **`wacrm`** (deployed via Docker Compose alongside FastAPI) for zero-cost WhatsApp consultation, deal pipelines, and two-way webhooks.
* **Media Storage:** Cloudflare R2 (zero egress fees) for high-resolution saree photography, weave macro shots, and drape videos.
* **Payments & Email:** Razorpay (Orders API + Payment Links API for bespoke advance/balance) + Resend/Brevo free tier for transactional emails.

---

## 3. Core Functional Modules & Business Rules

### 3.1 Catalog, 1-of-1 Inventory & 5-Minute Redis Cart Lock
* **Limited Stock & Archive:** Most sarees have `stock_qty = 1` (or very low stock). Once a unique saree is sold, its status transitions to `SOLD_ARCHIVE`—it remains publicly visible in the catalog/archive with a **"Request Similar Custom Weave"** CTA.
* **Atomic 5-Minute Cart Reservation:**
  * When a logged-in user adds an item to their cart, FastAPI executes an atomic **Redis Lua Script** setting `lock:product:{product_id}:{unit_index} = user_id` with `TTL = 300s` (5 minutes).
  * Frontend renders a live countdown timer (`04:59`) in a sticky banner and cart drawer.
  * When the user initiates Razorpay checkout, the backend extends the lock TTL by `+180s` to accommodate payment gateway processing.
  * Upon payment webhook success, stock is permanently decremented in PostgreSQL and the Redis lock is deleted. If TTL expires without payment, the item automatically becomes available again.

### 3.2 Hierarchical Admin Policy Rule Engine
Admins can customize **Payment**, **Logistics**, and **Post-Purchase** rules at 4 levels in the Admin Portal. Resolution follows strict specificity override order:

$$\text{Effective Rule} = \text{Product Rule} \;\triangleright\; \text{Category Rule} \;\triangleright\; \text{Weaver Rule} \;\triangleright\; \text{Global Default}$$

*(Any non-null field on a higher-priority scope overrides lower-priority scopes.)*
* **Configurable Policy Fields:**
  * `allow_cod` (boolean), `cod_max_amount` (decimal), `cod_advance_percent` (decimal)
  * `courier_partner` (`DELHIVERY` | `BLUEDART` | `DTDC` | `MANUAL`)
  * `return_type` (`NO_RETURN` | `EXCHANGE_ONLY` | `REFUND_ALLOWED`), `return_window_days` (int), `unboxing_video_mandatory` (boolean)
* **Policy Snapshotting:** When an order is placed, the resolved policy JSON is saved inside `sub_orders.applied_policy_snapshot` so future admin rule changes never alter existing customer orders.

### 3.3 Split Sub-Orders, Coupons & Threshold-Cancellation Clawback Engine
* **No Gift Cards:** Built-in coupon/discount engine supports flat amount, percentage off, and minimum-spend threshold coupons (`is_threshold_coupon = true`, `min_order_value`). Gift cards are excluded.
* **Single Billing, Split Fulfillment:**
  * If a cart contains items from different weavers/procurement batches, the system creates **one `parent_order`** (with a single `billing_invoice_number` and single payment) and multiple **`sub_orders`** (one per weaver/shipment) for independent tracking.
* **Cancellation & Discount Clawback Rules:**
  1. **No Threshold Coupon Applied:** Customer can cancel individual `sub_orders` independently; full paid value of the cancelled sub-order is refunded.
  2. **Threshold Coupon Applied (e.g., ₹2,000 off on orders $\ge$ ₹18,000):**
     * If cancelling one `sub_order` keeps the remaining active order subtotal $\ge$ `min_order_value`, allow partial cancellation and refund normally.
     * If cancelling one `sub_order` drops the remaining active order subtotal **below** `min_order_value`, the system enforces two user-selectable options:
       * **Option A (Cancel All):** Cancels all `sub_orders` under the `parent_order` and issues a 100% refund of the paid amount.
       * **Option B (Partial Cancel with Discount Clawback):** Cancels only the selected `sub_order`, revokes the threshold coupon on the remaining item(s) (repricing them at full base price), and calculates refund as:
         $$\text{Refund Amount} = \max\Big(0,\; \text{Total Paid} - \text{Retained Items Full Price (incl. GST)}\Big)$$

### 3.4 Bespoke Co-Creation, Add-Ons & Two-Way `wacrm` Integration
* **Triggers:**
  1. Customer submits the **"Commission a Custom Saree"** wizard (Occasion, Budget, Fabric/Weave preference, Color palette, Target delivery date, Reference images).
  2. Customer clicks **"Request Similar Weave"** on a `SOLD_ARCHIVE` saree.
  3. Customer clicks **"Consult for Add-ons (Fall/Pico, Tassels/Kuchu, Custom Blouse)"** on any Product Detail Page.
* **Two-Way `wacrm` Sync:**
  * **Outbound (`FastAPI -> wacrm`):** Creates/updates contact (`POST /api/contacts`) and deal (`POST /api/deals`) in `wacrm`. Also triggers automated WhatsApp templates (`POST /api/webhooks/send-template`) for Order Confirmed, Bespoke Quote Ready, Balance Payment Due, Shipped, and Delivered.
  * **Inbound (`wacrm -> FastAPI`):** Webhook endpoint `POST /api/webhooks/wacrm-inbound` receives WhatsApp message events and stage changes from `wacrm` to update `bespoke_requests` activity logs in the Admin Portal.
* **Bespoke Payment & Manufacturing Flow:**
  1. Designer discusses requirements with customer on WhatsApp (`wacrm`), finalizes specs/add-ons, and creates a `bespoke_quote` in the Admin Portal with an **admin-customized advance amount** (not fixed percentage) and assigns an invite-only weaver.
  2. System generates a Razorpay Payment Link for the advance and sends it via WhatsApp (`wacrm`) + Email.
  3. Upon advance payment webhook, status moves to `IN_WEAVING`.
  4. Once received at hub and QC-approved, admin triggers the **Balance Payment Link** (`total_price - custom_advance_amount`) via WhatsApp + Email.
  5. Upon balance payment, system generates the GST invoice, shipping label, and credits the weaver's payout ledger.

### 3.5 Internal Weaver Ledger & Payouts
* Every delivered `sub_order` or dispatched `bespoke_request` automatically creates a `CREDIT_PAYABLE` entry in `weaver_ledger` for `weaver_cost_price`.
* Admin Portal provides a **Weaver Ledger** view per weaver showing total payable, settled payouts, pending balance, and an action to record settlements (`DEBIT_PAYOUT` with bank UTR reference).

---

## 4. PostgreSQL Database Schema (DDL Specification)

```sql
-- ENUMS
CREATE TYPE user_role AS ENUM ('CUSTOMER', 'DESIGNER', 'OPS_ADMIN', 'SUPER_ADMIN');
CREATE TYPE product_status AS ENUM ('DRAFT', 'ACTIVE', 'SOLD_ARCHIVE');
CREATE TYPE policy_scope AS ENUM ('GLOBAL', 'WEAVER', 'CATEGORY', 'PRODUCT');
CREATE TYPE courier_type AS ENUM ('DELHIVERY', 'BLUEDART', 'DTDC', 'MANUAL');
CREATE TYPE return_policy_type AS ENUM ('NO_RETURN', 'EXCHANGE_ONLY', 'REFUND_ALLOWED');
CREATE TYPE payment_status AS ENUM ('PENDING', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED');
CREATE TYPE sub_order_status AS ENUM (
    'PENDING_PROCUREMENT', 'QC_AT_HUB', 'PACKED', 'SHIPPED', 
    'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'REFUNDED'
);
CREATE TYPE bespoke_status AS ENUM (
    'NEW_INQUIRY', 'IN_CONSULTATION', 'QUOTE_SENT', 'ADVANCE_PAID', 
    'IN_WEAVING', 'QC_HUB', 'BALANCE_PENDING', 'DISPATCHED', 'DELIVERED', 'CANCELLED'
);
CREATE TYPE ledger_entry_type AS ENUM ('CREDIT_PAYABLE', 'DEBIT_PAYOUT', 'ADJUSTMENT');

-- 1. USERS & ADDRESSES
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(15) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'CUSTOMER',
    gstin VARCHAR(20),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(15) NOT NULL,
    line1 TEXT NOT NULL,
    line2 TEXT,
    city VARCHAR(100) NOT NULL,
    state_code VARCHAR(5) NOT NULL, -- e.g., 'KA', 'TN', 'MH' for GST split
    pincode VARCHAR(10) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE
);

-- 2. INVITE-ONLY WEAVERS (NO LOGIN; INTERNAL OPS MANAGED)
CREATE TABLE weavers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(30) UNIQUE NOT NULL, -- e.g., WVR-KANCHI-01
    name VARCHAR(150) NOT NULL,
    cluster_region VARCHAR(100) NOT NULL,
    contact_phone VARCHAR(15) NOT NULL,
    bank_details JSONB NOT NULL DEFAULT '{}',
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. CATEGORIES, PRODUCTS & MEDIA
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) UNIQUE NOT NULL,
    parent_id UUID REFERENCES categories(id),
    hsn_code VARCHAR(15) NOT NULL DEFAULT '5007',
    gst_rate NUMERIC(5,2) NOT NULL DEFAULT 5.00
);

CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku VARCHAR(50) UNIQUE NOT NULL,
    weaver_id UUID NOT NULL REFERENCES weavers(id),
    category_id UUID NOT NULL REFERENCES categories(id),
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    weave_type VARCHAR(100) NOT NULL,
    fabric VARCHAR(100) NOT NULL,
    zari_grade VARCHAR(100),
    loom_hours INTEGER,
    weaver_story TEXT,
    base_price NUMERIC(12,2) NOT NULL,
    weaver_cost_price NUMERIC(12,2) NOT NULL,
    stock_qty INTEGER NOT NULL DEFAULT 1 CHECK (stock_qty >= 0),
    status product_status NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE product_media (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    media_type VARCHAR(20) NOT NULL, -- 'IMAGE', 'DRAPE_VIDEO', 'WEAVE_MACRO'
    display_order INTEGER NOT NULL DEFAULT 0
);

-- 4. HIERARCHICAL POLICY RULE ENGINE
CREATE TABLE policy_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_type policy_scope NOT NULL,
    scope_id UUID, -- NULL when scope_type = 'GLOBAL'
    allow_cod BOOLEAN,
    cod_max_amount NUMERIC(12,2),
    cod_advance_percent NUMERIC(5,2),
    courier_partner courier_type,
    return_type return_policy_type,
    return_window_days INTEGER,
    unboxing_video_mandatory BOOLEAN,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (scope_type, scope_id)
);

-- 5. COUPONS (NO GIFT CARDS)
CREATE TABLE coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) UNIQUE NOT NULL,
    discount_type VARCHAR(15) NOT NULL, -- 'FLAT' or 'PERCENT'
    discount_value NUMERIC(12,2) NOT NULL,
    max_discount_cap NUMERIC(12,2),
    is_threshold_coupon BOOLEAN NOT NULL DEFAULT FALSE,
    min_order_value NUMERIC(12,2) NOT NULL DEFAULT 0,
    usage_limit INTEGER,
    used_count INTEGER NOT NULL DEFAULT 0,
    valid_from TIMESTAMPTZ NOT NULL,
    valid_until TIMESTAMPTZ NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 6. PARENT ORDERS, SPLIT SUB-ORDERS & ITEMS
CREATE TABLE parent_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number VARCHAR(30) UNIQUE NOT NULL,
    billing_invoice_number VARCHAR(40) UNIQUE,
    user_id UUID NOT NULL REFERENCES users(id),
    shipping_address_snapshot JSONB NOT NULL,
    subtotal NUMERIC(12,2) NOT NULL,
    coupon_id UUID REFERENCES coupons(id),
    coupon_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    is_threshold_coupon BOOLEAN NOT NULL DEFAULT FALSE,
    coupon_min_order_value NUMERIC(12,2) NOT NULL DEFAULT 0,
    tax_total NUMERIC(12,2) NOT NULL,
    grand_total NUMERIC(12,2) NOT NULL,
    payment_mode VARCHAR(20) NOT NULL, -- 'PREPAID' or 'COD'
    payment_status payment_status NOT NULL DEFAULT 'PENDING',
    razorpay_order_id VARCHAR(100),
    razorpay_payment_id VARCHAR(100),
    invoice_pdf_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sub_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_order_id UUID NOT NULL REFERENCES parent_orders(id) ON DELETE CASCADE,
    weaver_id UUID NOT NULL REFERENCES weavers(id),
    sub_order_number VARCHAR(35) UNIQUE NOT NULL,
    status sub_order_status NOT NULL DEFAULT 'PENDING_PROCUREMENT',
    item_subtotal NUMERIC(12,2) NOT NULL,
    allocated_discount NUMERIC(12,2) NOT NULL DEFAULT 0,
    cgst NUMERIC(12,2) NOT NULL DEFAULT 0,
    sgst NUMERIC(12,2) NOT NULL DEFAULT 0,
    igst NUMERIC(12,2) NOT NULL DEFAULT 0,
    net_payable NUMERIC(12,2) NOT NULL,
    courier_name VARCHAR(50),
    awb_tracking_number VARCHAR(100),
    applied_policy_snapshot JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sub_order_id UUID NOT NULL REFERENCES sub_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price NUMERIC(12,2) NOT NULL,
    weaver_cost_snapshot NUMERIC(12,2) NOT NULL
);

-- 7. BESPOKE CO-CREATION & WACRM SYNC
CREATE TABLE bespoke_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_number VARCHAR(30) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    source_product_id UUID REFERENCES products(id), -- Set if from Sold Archive
    occasion VARCHAR(100) NOT NULL,
    preferred_fabric VARCHAR(100),
    color_palette VARCHAR(100),
    budget_range VARCHAR(50),
    target_date DATE,
    notes TEXT,
    reference_images JSONB NOT NULL DEFAULT '[]',
    wacrm_contact_id VARCHAR(100),
    wacrm_deal_id VARCHAR(100),
    status bespoke_status NOT NULL DEFAULT 'NEW_INQUIRY',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE bespoke_quotes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bespoke_request_id UUID UNIQUE NOT NULL REFERENCES bespoke_requests(id) ON DELETE CASCADE,
    assigned_weaver_id UUID NOT NULL REFERENCES weavers(id),
    final_specs_text TEXT NOT NULL,
    addons_included JSONB NOT NULL DEFAULT '[]', -- e.g. ["Fall & Pico", "Kuchu Tassels"]
    total_price NUMERIC(12,2) NOT NULL,
    weaver_cost_price NUMERIC(12,2) NOT NULL,
    custom_advance_amount NUMERIC(12,2) NOT NULL,
    balance_amount NUMERIC(12,2) NOT NULL,
    advance_payment_link_id VARCHAR(100),
    advance_paid_at TIMESTAMPTZ,
    balance_payment_link_id VARCHAR(100),
    balance_paid_at TIMESTAMPTZ,
    estimated_dispatch_date DATE,
    invoice_pdf_url TEXT
);

-- 8. INTERNAL WEAVER LEDGER
CREATE TABLE weaver_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    weaver_id UUID NOT NULL REFERENCES weavers(id),
    sub_order_id UUID REFERENCES sub_orders(id),
    bespoke_request_id UUID REFERENCES bespoke_requests(id),
    entry_type ledger_entry_type NOT NULL,
    amount NUMERIC(12,2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'UNSETTLED', -- 'UNSETTLED', 'SETTLED'
    utr_reference VARCHAR(100),
    settled_by_admin_id UUID REFERENCES users(id),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

```

---

## 5. Key API Endpoints Specification (FastAPI)

### Auth & Catalog

* `POST /api/v1/auth/register` & `POST /api/v1/auth/login` (JWT + HTTP-only cookies; required for cart/checkout).
* `GET /api/v1/products` (Filters: `weave_type`, `fabric`, `category`, `price_min`, `price_max`, `include_archive=true`).
* `GET /api/v1/products/{slug}` (Returns product details, media, weaver story, active Redis lock TTL if reserved, and **resolved policy rules** for UI display).

### Cart & 5-Minute Redis Reservation

* `POST /api/v1/cart/reserve` — Runs Redis Lua script to lock `product_id` for `user_id` for `300s`. Returns `expires_at` timestamp.
* `POST /api/v1/cart/extend-lock` — Extends active user lock by `+180s` when opening Razorpay modal.
* `DELETE /api/v1/cart/release/{product_id}` — Releases lock immediately if user removes item from bag.
* `GET /api/v1/events/inventory-stream` — SSE endpoint pushing real-time `RESERVED` / `RELEASED` / `SOLD` status updates to product pages.

### Checkout, Split Orders & Cancellations

* `POST /api/v1/checkout/preview` — Validates coupon, splits items by `weaver_id`, resolves `policy_rules` per item, computes CGST/SGST vs. IGST based on `shipping_address.state_code`.
* `POST /api/v1/checkout/create-order` — Creates `parent_order` + `sub_orders` + Razorpay Order ID.
* `POST /api/v1/webhooks/razorpay` — Verifies signature; marks `parent_order` as `PAID` (or marks `bespoke_quotes` advance/balance paid), converts products with `stock_qty = 0` to `SOLD_ARCHIVE`, triggers GST PDF invoice generation, and fires `wacrm` + Email notifications.
* `POST /api/v1/orders/{parent_id}/sub-orders/{sub_id}/cancel-preview` — Evaluates threshold coupon rules and returns exact refund breakdown (`Option A: Cancel All` vs. `Option B: Partial Cancel with Discount Clawback`).
* `POST /api/v1/orders/{parent_id}/sub-orders/{sub_id}/cancel` — Executes selected cancellation option and initiates Razorpay Refund API.

### Bespoke & Two-Way `wacrm` Webhooks

* `POST /api/v1/bespoke/requests` — Submits bespoke or "Request Similar" form; queues Celery task to create Contact + Deal in `wacrm`.
* `POST /api/v1/admin/bespoke/{request_id}/quote` — Admin submits finalized specs, weaver assignment, total price, and **custom advance amount**; generates Razorpay Payment Link and pushes WhatsApp template via `wacrm`.
* `POST /api/v1/admin/bespoke/{request_id}/request-balance` — Generates Razorpay Balance Payment Link after hub QC and triggers `wacrm` notification.
* `POST /api/v1/webhooks/wacrm-inbound` — Receives incoming WhatsApp messages/stage webhooks from self-hosted `wacrm` and updates `bespoke_requests` timeline.

### Admin Rules & Weaver Ledger

* `GET / PUT /api/v1/admin/policies` — CRUD for `GLOBAL`, `WEAVER`, `CATEGORY`, and `PRODUCT` rule overrides.
* `GET /api/v1/admin/weavers/{weaver_id}/ledger` & `POST /api/v1/admin/weavers/{weaver_id}/settle` — View unsettled payables and record bank UTR payouts.

---

## 6. UI/UX Design System ("Royal Heritage & Festive")

* **Color Tokens (Tailwind Config):**
* `ivory-silk`: `#FAF6F0` (Main page background)
* `sandstone-card`: `#F3ECE1` (Card & accordion surfaces)
* `kanjeevaram-maroon`: `#5B1422` (Primary brand color, primary buttons, top announcement bar)
* `temple-emerald`: `#134E3A` (Verified handloom badges, active 5-min timer bar, WhatsApp CTAs)
* `antique-gold`: `#C59B27` (1px borders, motif dividers, `ONLY 1 PIECE` & `ARCHIVED` badges)
* `charcoal-ink`: `#1F1A18` (Primary body text)


* **Typography:**
* Headings: `Cormorant Garamond` (Weights: 500, 600, 700)
* Body & Numerals: `Plus Jakarta Sans` (Weights: 400, 500, 600 — use `tabular-nums` for countdown timers and INR pricing)


* **Core Storefront Pages to Scaffold:**
1. `/` — Royal Heritage Hero with drape video, Featured Limited Weaves, Bespoke Commission Banner, Weaver Cluster Spotlight.
2. `/collections` — Filterable catalog with toggle for **Sold Archive** pieces; cards display `ONLY 1 PIECE` or `ARCHIVED • REQUEST SIMILAR`.
3. `/products/[slug]` — High-res zoom gallery + drape video, Weaver Story, dynamic Policy Rule pills (`Prepaid Only`, `Exchange Policy`), `[Reserve & Add to Bag]` (5-min lock), and `[Consult Add-ons on WhatsApp]`.
4. `/bespoke` — 3-step custom saree commission wizard connected to `wacrm`.
5. `/account/orders` — Split sub-order tracking, GST invoice PDF download, and smart threshold-coupon cancellation modal.


* **Core Admin Pages to Scaffold (`/admin`):**
1. `/admin/orders` — Parent/Sub-order management, AWB tracking entry, QC status toggles.
2. `/admin/bespoke` — Kanban/list pipeline synced with `wacrm`, custom advance quote builder, balance payment link trigger.
3. `/admin/policies` — Visual 4-tier rule matrix editor (`Global -> Weaver -> Category -> Product`).
4. `/admin/weavers` — Invite-only weaver directory + Payable Ledger & UTR settlement modal.
5. `/admin/catalog` — 1-of-1 saree uploader, archive manager, and coupon creator.



---

## 7. Implementation Execution Order for Antigravity

1. **Repository Setup:** Initialize monorepo with `/backend` (FastAPI + SQLAlchemy + Alembic + Celery + WeasyPrint for GST PDFs) and `/frontend` (Next.js 15 + Tailwind CSS + Shadcn/UI customized with Royal Heritage theme tokens) plus root `docker-compose.yml` (PostgreSQL, Redis, FastAPI, Worker, `wacrm`).
2. **Database & Models:** Generate SQLAlchemy models and initial Alembic migration matching Section 4 DDL.
3. **Core Backend Engines:** Implement (a) Redis Lua 5-minute reservation service, (b) Hierarchical Policy Resolver, (c) Order Splitter + GST calculator + Threshold-Coupon Clawback service, and (d) `wacrm` bidirectional webhook client.
4. **Frontend Storefront & Admin UI:** Build the Royal Heritage storefront pages, live SSE/Redis countdown cart drawer, and the 5 Admin Operations modules.

```
