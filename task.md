# Implementation Task Tracker: Remaining Spec Items

Tracking implementation of the remaining gaps identified against [handcrafted_saree_d2c_platform.md](handcrafted_saree_d2c_platform.md).

- [x] **1. Cloudflare R2 Media Upload Service & Endpoints** (`backend/app/services/storage_service.py`, `backend/app/api/v1/media.py` — `POST /api/v1/media/presign`, `/upload`, `/files/{folder}/{filename}`)
- [x] **2. Transactional Email Service (Resend / Brevo)** (`backend/app/services/email_service.py` wired into Celery tasks, webhooks, and bespoke quotes/balance links)
- [x] **3. COD Advance Percentage Split (`cod_advance_percent`)** (`backend/app/services/order_engine.py`, `backend/app/api/v1/checkout.py`, `frontend/src/app/checkout/page.tsx`)
- [x] **4. Celery Async Task Queuing** (`bespoke.py` & `webhooks.py` queue `sync_bespoke_to_wacrm` & `generate_invoice_and_notify` with inline fallback)
- [x] **5. Frontend Razorpay Checkout Modal** (`frontend/src/app/checkout/page.tsx` loads `checkout.razorpay.com/v1/checkout.js` + test-mode webhook simulation)
- [x] **6. PDP Live SSE `RESERVED`/`RELEASED`/`SOLD` State & Multi-Media Gallery + Drape Video** (`frontend/src/app/products/[slug]/page.tsx`)
- [x] **7. Homepage Featured Limited Weaves Grid** (`frontend/src/app/page.tsx`)
- [x] **8. Reference Image Uploader in Bespoke Wizard & R2 Uploader in Admin Catalog** (`frontend/src/app/bespoke/page.tsx`, `frontend/src/app/admin/catalog/page.tsx`)
- [x] **9. Verification (`pytest` 5/5 passed + `next build`) & Update `README.md` / `task.md`**
