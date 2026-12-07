import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.security import hash_password
from app.models import (
    Address,
    Category,
    Coupon,
    CourierType,
    HeroBanner,
    PolicyRule,
    PolicyScope,
    Product,
    ProductMedia,
    ProductStatus,
    ReturnPolicyType,
    User,
    UserRole,
    Weaver,
)


async def seed() -> None:
    async with AsyncSessionLocal() as db:
        existing_admin = (
            await db.execute(select(User).where(User.email == "admin@kalyaniheritage.in"))
        ).scalar_one_or_none()
        if existing_admin:
            print("Seed data already exists.")
            return

        # Users
        admin = User(
            full_name="Meera Krishnan (Ops Admin)",
            phone="+919845000001",
            email="admin@kalyaniheritage.in",
            password_hash=hash_password("Admin@123"),
            role=UserRole.SUPER_ADMIN,
        )
        customer = User(
            full_name="Ananya Deshmukh",
            phone="+919820011223",
            email="ananya@example.com",
            password_hash=hash_password("Saree@123"),
            role=UserRole.CUSTOMER,
        )
        db.add_all([admin, customer])
        await db.flush()

        db.add(
            Address(
                user_id=customer.id,
                full_name="Ananya Deshmukh",
                phone="+919820011223",
                line1="402, Heritage Residency, Worli Sea Face",
                city="Mumbai",
                state_code="MH",
                pincode="400018",
                is_default=True,
            )
        )

        # Weavers
        w_kanchi = Weaver(
            code="WVR-KANCHI-01",
            name="Master Weaver Balasubramanian Guild",
            cluster_region="Kanchipuram, Tamil Nadu",
            contact_phone="+919443011223",
            bank_details={"account_holder": "Balasubramanian S", "ifsc": "SBIN0001234", "account_no": "XXXX9821"},
        )
        w_banaras = Weaver(
            code="WVR-BANARAS-02",
            name="Haji Abdul Rahim Looms",
            cluster_region="Madanpura, Varanasi",
            contact_phone="+919415022334",
            bank_details={"account_holder": "Abdul Rahim", "ifsc": "HDFC0002345", "account_no": "XXXX4410"},
        )
        db.add_all([w_kanchi, w_banaras])
        await db.flush()

        # Categories
        c_kanchi = Category(name="Kanchipuram Silk", slug="kanchipuram-silk", hsn_code="5007", gst_rate=Decimal("5.00"))
        c_banarasi = Category(name="Banarasi Katan", slug="banarasi-katan", hsn_code="5007", gst_rate=Decimal("5.00"))
        c_tussar = Category(name="Heritage Tussar", slug="heritage-tussar", hsn_code="5007", gst_rate=Decimal("5.00"))
        db.add_all([c_kanchi, c_banarasi, c_tussar])
        await db.flush()

        # Products
        p1 = Product(
            sku="KLY-KAN-001",
            weaver_id=w_kanchi.id,
            category_id=c_kanchi.id,
            title="Royal Crimson Korvai Kanchipuram Silk Saree",
            slug="royal-crimson-korvai-kanchipuram-silk",
            weave_type="Korvai Temple Border",
            fabric="Pure Mulberry Silk",
            zari_grade="2G Tested Pure Silver Zari",
            loom_hours=180,
            weaver_story="Handwoven over 22 days on a traditional throw-shuttle pit loom in Pillaiyarpalayam.",
            base_price=Decimal("24500.00"),
            weaver_cost_price=Decimal("16500.00"),
            stock_qty=1,
            status=ProductStatus.ACTIVE,
        )
        p2 = Product(
            sku="KLY-BAN-002",
            weaver_id=w_banaras.id,
            category_id=c_banarasi.id,
            title="Emerald Kadwa Jangla Banarasi Katan Silk",
            slug="emerald-kadwa-jangla-banarasi-katan",
            weave_type="Kadwa Jangla",
            fabric="Pure Katan Silk",
            zari_grade="Gold-Dipped Silver Zari",
            loom_hours=210,
            weaver_story="Intricate floral jaal woven without floating threads on the reverse using kadwa technique.",
            base_price=Decimal("28000.00"),
            weaver_cost_price=Decimal("19000.00"),
            stock_qty=1,
            status=ProductStatus.ACTIVE,
        )
        p3 = Product(
            sku="KLY-KAN-003",
            weaver_id=w_kanchi.id,
            category_id=c_kanchi.id,
            title="Ivory & Antique Gold Bridal Muhurtham Saree",
            slug="ivory-antique-gold-bridal-muhurtham",
            weave_type="Petni & Rudraksham",
            fabric="Pure Mulberry Silk",
            zari_grade="Pure Gold-Plated Silver Zari",
            loom_hours=260,
            weaver_story="A collector's bridal heirloom featuring temple spires and peacock chakras.",
            base_price=Decimal("42000.00"),
            weaver_cost_price=Decimal("29000.00"),
            stock_qty=0,
            status=ProductStatus.SOLD_ARCHIVE,
        )
        db.add_all([p1, p2, p3])
        await db.flush()

        for prod, url in [
            (p1, "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=80"),
            (p2, "https://images.unsplash.com/photo-1583391733956-6c78276477e2?auto=format&fit=crop&w=900&q=80"),
            (p3, "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=80"),
        ]:
            db.add(ProductMedia(product_id=prod.id, url=url, media_type="IMAGE", display_order=0))

        # Hierarchical Policy Rules
        db.add_all([
            PolicyRule(
                scope_type=PolicyScope.GLOBAL,
                scope_id=None,
                allow_cod=False,
                courier_partner=CourierType.BLUEDART,
                return_type=ReturnPolicyType.EXCHANGE_ONLY,
                return_window_days=7,
                unboxing_video_mandatory=True,
            ),
            PolicyRule(
                scope_type=PolicyScope.WEAVER,
                scope_id=w_kanchi.id,
                courier_partner=CourierType.DELHIVERY,
            ),
        ])

        # Threshold Coupon: FESTIVE2000 (₹2,000 off on orders >= ₹18,000)
        now = datetime.now(timezone.utc)
        db.add(
            Coupon(
                code="FESTIVE2000",
                discount_type="FLAT",
                discount_value=Decimal("2000.00"),
                is_threshold_coupon=True,
                min_order_value=Decimal("18000.00"),
                valid_from=now - timedelta(days=1),
                valid_until=now + timedelta(days=365),
                is_active=True,
            )
        )

        # Default Hero Banners
        db.add_all([
            HeroBanner(
                badge_text="Single-Loom Heirloom Editions",
                headline="Woven Once.",
                highlight_text="Cherished Forever.",
                subheadline=(
                    "Every Kalyani Heritage saree is a 1-of-1 creation crafted by our invite-only network "
                    "of master weavers across Kanchipuram, Varanasi, and Patan."
                ),
                cta_label="Explore Limited Weaves",
                cta_href="/collections",
                secondary_cta_label="Commission a Custom Saree",
                secondary_cta_href="/bespoke",
                media_url="https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=80",
                media_type="IMAGE",
                callout_title="Exclusive 5-Minute Bag Hold",
                callout_subtitle="Each single-loom saree is held exclusively for you the moment you reserve it.",
                bg_variant="MAROON",
                display_order=0,
                is_active=True,
            ),
            HeroBanner(
                badge_text="Bridal Muhurtham Atelier",
                headline="Bespoke Trousseau,",
                highlight_text="Woven to Your Story.",
                subheadline=(
                    "Collaborate directly with our textile designers on WhatsApp for custom borders, "
                    "zari tones, fall/pico, and heirloom kuchu tassels."
                ),
                cta_label="Start Bespoke Wizard",
                cta_href="/bespoke",
                secondary_cta_label="View Sold Archive",
                secondary_cta_href="/collections",
                media_url="https://images.unsplash.com/photo-1583391733956-6c78276477e2?auto=format&fit=crop&w=900&q=80",
                media_type="IMAGE",
                callout_title="Custom Advance Milestones",
                callout_subtitle="Tailored loom schedules with direct master weaver provenance.",
                bg_variant="DEEP_MAROON",
                display_order=1,
                is_active=True,
            ),
        ])

        await db.commit()
        print("Seeded Kalyani Heritage Handlooms database successfully.")


if __name__ == "__main__":
    asyncio.run(seed())
