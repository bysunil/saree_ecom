import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.security import hash_password
from app.models import (
    Address,
    BespokeMessage,
    BespokeQuote,
    BespokeRequest,
    BespokeStatus,
    Category,
    Coupon,
    CourierType,
    HeroBanner,
    LedgerEntryType,
    OrderItem,
    ParentOrder,
    PaymentStatus,
    PolicyRule,
    PolicyScope,
    Product,
    ProductMedia,
    ProductReview,
    ProductStatus,
    ReturnPolicyType,
    SiteSetting,
    SubOrder,
    SubOrderStatus,
    User,
    UserRole,
    Weaver,
    WeaverLedger,
    WishlistItem,
)

IMG_CRIMSON = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=80"
IMG_EMERALD = "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=80"
IMG_IVORY = "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=80"
IMG_GOLD = "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=900&q=80"


async def seed() -> None:
    async with AsyncSessionLocal() as db:
        existing_admin = (
            await db.execute(
                select(User).where(
                    (User.email == "admin@sasilks.com") | (User.phone == "+919845000001")
                )
            )
        ).scalar_one_or_none()
        if existing_admin:
            updated = False
            if existing_admin.email != "admin@sasilks.com":
                existing_admin.email = "admin@sasilks.com"
                updated = True
            existing_designer = (
                await db.execute(select(User).where(User.phone == "+919845000002"))
            ).scalar_one_or_none()
            if existing_designer and existing_designer.email != "designer@sasilks.com":
                existing_designer.email = "designer@sasilks.com"
                updated = True
            if updated:
                await db.commit()
                print("Updated existing demo admin/designer emails to @sasilks.com.")
            else:
                print("Seed data already exists.")
            return

        now = datetime.now(timezone.utc)

        # 1. Users
        admin = User(
            full_name="Meera Krishnan (Ops Admin)",
            phone="+919845000001",
            email="admin@sasilks.com",
            password_hash=hash_password("Admin@123"),
            role=UserRole.SUPER_ADMIN,
        )
        designer = User(
            full_name="Arundhati Rao (Head Designer)",
            phone="+919845000002",
            email="designer@sasilks.com",
            password_hash=hash_password("Designer@123"),
            role=UserRole.DESIGNER,
        )
        ananya = User(
            full_name="Ananya Deshmukh",
            phone="+919820011223",
            email="ananya@example.com",
            password_hash=hash_password("Saree@123"),
            role=UserRole.CUSTOMER,
        )
        kavya = User(
            full_name="Kavya Subramanian",
            phone="+919840022334",
            email="kavya@example.com",
            password_hash=hash_password("Saree@123"),
            role=UserRole.CUSTOMER,
        )
        priya = User(
            full_name="Priya Reddy",
            phone="+919849033445",
            email="priya@example.com",
            password_hash=hash_password("Saree@123"),
            role=UserRole.CUSTOMER,
        )
        db.add_all([admin, designer, ananya, kavya, priya])
        await db.flush()

        # 2. Addresses
        addr_ananya = Address(
            user_id=ananya.id,
            full_name="Ananya Deshmukh",
            phone="+919820011223",
            line1="402, Heritage Residency, Worli Sea Face",
            city="Mumbai",
            state_code="MH",
            pincode="400018",
            is_default=True,
        )
        addr_ananya_blr = Address(
            user_id=ananya.id,
            full_name="Ananya Deshmukh",
            phone="+919820011223",
            line1="18, Lavelle Road, Shanthala Nagar",
            city="Bengaluru",
            state_code="KA",
            pincode="560001",
            is_default=False,
        )
        addr_kavya = Address(
            user_id=kavya.id,
            full_name="Kavya Subramanian",
            phone="+919840022334",
            line1="22, Boat Club Road, RA Puram",
            city="Chennai",
            state_code="TN",
            pincode="600028",
            is_default=True,
        )
        addr_priya = Address(
            user_id=priya.id,
            full_name="Priya Reddy",
            phone="+919849033445",
            line1="Plot 14, Jubilee Hills Road No. 36",
            city="Hyderabad",
            state_code="TS",
            pincode="500033",
            is_default=True,
        )
        db.add_all([addr_ananya, addr_ananya_blr, addr_kavya, addr_priya])
        await db.flush()

        # 3. Master Weaver Guilds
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
        w_chanderi = Weaver(
            code="WVR-CHANDERI-03",
            name="Chanderi Royal Weavers Collective",
            cluster_region="Chanderi, Madhya Pradesh",
            contact_phone="+919425033445",
            bank_details={"account_holder": "Chanderi Collective", "ifsc": "ICIC0003456", "account_no": "XXXX7723"},
        )
        w_patan = Weaver(
            code="WVR-PATAN-04",
            name="Salvi Heritage Patola Looms",
            cluster_region="Patan, Gujarat",
            contact_phone="+919825044556",
            bank_details={"account_holder": "Salvi Looms", "ifsc": "BARB0004567", "account_no": "XXXX1190"},
        )
        db.add_all([w_kanchi, w_banaras, w_chanderi, w_patan])
        await db.flush()

        # 4. Categories
        c_kanchi = Category(name="Kanchipuram Silk", slug="kanchipuram-silk", hsn_code="5007", gst_rate=Decimal("5.00"))
        c_banarasi = Category(name="Banarasi Katan", slug="banarasi-katan", hsn_code="5007", gst_rate=Decimal("5.00"))
        c_tussar = Category(name="Heritage Tussar", slug="heritage-tussar", hsn_code="5007", gst_rate=Decimal("5.00"))
        c_patola = Category(name="Patan Patola", slug="patan-patola", hsn_code="5007", gst_rate=Decimal("5.00"))
        db.add_all([c_kanchi, c_banarasi, c_tussar, c_patola])
        await db.flush()

        # 5. Products (8 Active + 2 Sold Archive)
        products_spec = [
            (
                Product(
                    sku="KLY-KAN-001",
                    weaver_id=w_kanchi.id,
                    category_id=c_kanchi.id,
                    title="Royal Crimson Korvai Kanchipuram Silk Saree",
                    slug="royal-crimson-korvai-kanchipuram-silk",
                    weave_type="Korvai",
                    fabric="Pure Mulberry Silk",
                    color_primary="Crimson",
                    zari_grade="2G Tested Pure Silver Zari",
                    border_type="Temple Border",
                    pallu_details="Grand Peacock & Yali Zari Pallu",
                    loom_hours=180,
                    weaver_story="Handwoven over 22 days on a traditional throw-shuttle pit loom in Pillaiyarpalayam.",
                    description="Rich bridal crimson body paired with temple-spire korvai border in pure tested silver-gold zari.",
                    base_price=Decimal("24500.00"),
                    weaver_cost_price=Decimal("16500.00"),
                    stock_qty=1,
                    status=ProductStatus.ACTIVE,
                ),
                [IMG_CRIMSON, IMG_GOLD],
            ),
            (
                Product(
                    sku="KLY-BAN-002",
                    weaver_id=w_banaras.id,
                    category_id=c_banarasi.id,
                    title="Emerald Kadwa Jangla Banarasi Katan Silk",
                    slug="emerald-kadwa-jangla-banarasi-katan",
                    weave_type="Kadhua",
                    fabric="Katan Silk",
                    color_primary="Emerald",
                    zari_grade="Pure Gold Zari",
                    border_type="Meenakari",
                    pallu_details="All-over Floral Shikargah Kadwa Pallu",
                    loom_hours=210,
                    weaver_story="Intricate floral jaal woven without floating threads on the reverse using kadwa technique.",
                    description="Deep emerald katan silk illuminated with antique gold meenakari floral vines.",
                    base_price=Decimal("28000.00"),
                    weaver_cost_price=Decimal("19000.00"),
                    stock_qty=1,
                    status=ProductStatus.ACTIVE,
                ),
                [IMG_EMERALD, IMG_CRIMSON],
            ),
            (
                Product(
                    sku="KLY-KAN-003",
                    weaver_id=w_kanchi.id,
                    category_id=c_kanchi.id,
                    title="Peacock Blue Zari Korvai Kanchipuram",
                    slug="peacock-blue-zari-korvai-kanchipuram",
                    weave_type="Korvai",
                    fabric="Pure Mulberry Silk",
                    color_primary="Peacock Blue",
                    zari_grade="2G Tested Pure Silver Zari",
                    border_type="Zari Korvai",
                    pallu_details="Rudraksham & Annapakshi Zari Pallu",
                    loom_hours=195,
                    weaver_story="Double-dyed peacock blue warp interlocked with antique gold borders.",
                    description="Lustrous peacock blue body with classic rudraksham motifs along the selvedge.",
                    base_price=Decimal("26500.00"),
                    weaver_cost_price=Decimal("18000.00"),
                    stock_qty=1,
                    status=ProductStatus.ACTIVE,
                ),
                [IMG_IVORY, IMG_CRIMSON],
            ),
            (
                Product(
                    sku="KLY-TUS-004",
                    weaver_id=w_chanderi.id,
                    category_id=c_tussar.id,
                    title="Antique Gold Tissue & Heritage Tussar Saree",
                    slug="antique-gold-tissue-heritage-tussar",
                    weave_type="Tissue",
                    fabric="Tussar Silk",
                    color_primary="Gold",
                    zari_grade="Tested Silver Zari",
                    border_type="Minimalist",
                    pallu_details="Hand-spun Zari Stripes & Tassels",
                    loom_hours=140,
                    weaver_story="Featherweight handspun tussar warp blended with fine gold tissue weft.",
                    description="Luminous champagne-gold drape suited for daytime receptions and pujas.",
                    base_price=Decimal("18500.00"),
                    weaver_cost_price=Decimal("12500.00"),
                    stock_qty=1,
                    status=ProductStatus.ACTIVE,
                ),
                [IMG_GOLD, IMG_IVORY],
            ),
            (
                Product(
                    sku="KLY-BAN-005",
                    weaver_id=w_banaras.id,
                    category_id=c_banarasi.id,
                    title="Deep Maroon Brocade Banarasi Tanchoi",
                    slug="deep-maroon-brocade-banarasi-tanchoi",
                    weave_type="Brocade",
                    fabric="Katan Silk",
                    color_primary="Maroon",
                    zari_grade="Pure Gold Zari",
                    border_type="Zari Korvai",
                    pallu_details="Mughal Archway Brocade Pallu",
                    loom_hours=230,
                    weaver_story="Woven with twin-shuttle satin-ground brocade in Madanpura.",
                    description="Heirloom maroon brocade with jewel-toned floral medallions.",
                    base_price=Decimal("32500.00"),
                    weaver_cost_price=Decimal("22000.00"),
                    stock_qty=1,
                    status=ProductStatus.ACTIVE,
                ),
                [IMG_CRIMSON, IMG_EMERALD],
            ),
            (
                Product(
                    sku="KLY-PAT-006",
                    weaver_id=w_patan.id,
                    category_id=c_patola.id,
                    title="Navratna Double-Ikat Patan Patola Silk",
                    slug="navratna-double-ikat-patan-patola",
                    weave_type="Patola",
                    fabric="Pure Mulberry Silk",
                    color_primary="Magenta",
                    zari_grade="Resham & Zari",
                    border_type="Paithani Muniya",
                    pallu_details="Traditional Geometric Pan Bhat Pallu",
                    loom_hours=320,
                    weaver_story="Both warp and weft resist-dyed before weaving over 45 days in Patan.",
                    description="Museum-grade double ikat Patola in nine auspicious jewel tones.",
                    base_price=Decimal("64000.00"),
                    weaver_cost_price=Decimal("46000.00"),
                    stock_qty=1,
                    status=ProductStatus.ACTIVE,
                ),
                [IMG_EMERALD, IMG_GOLD],
            ),
            (
                Product(
                    sku="KLY-TUS-007",
                    weaver_id=w_chanderi.id,
                    category_id=c_tussar.id,
                    title="Mustard & Ivory Jamdani Organza Silk Saree",
                    slug="mustard-ivory-jamdani-organza-silk",
                    weave_type="Jamdani",
                    fabric="Organza Silk",
                    color_primary="Mustard",
                    zari_grade="Tested Silver Zari",
                    border_type="Minimalist",
                    pallu_details="Buti Jamdani Scattered Pallu",
                    loom_hours=125,
                    weaver_story="Delicate discontinuous weft motifs inserted by hand with bamboo needles.",
                    description="Airy mustard-ochre organza silk with subtle silver-zari geometric butis.",
                    base_price=Decimal("16500.00"),
                    weaver_cost_price=Decimal("11000.00"),
                    stock_qty=1,
                    status=ProductStatus.ACTIVE,
                ),
                [IMG_IVORY, IMG_GOLD],
            ),
            (
                Product(
                    sku="KLY-KAN-008",
                    weaver_id=w_kanchi.id,
                    category_id=c_kanchi.id,
                    title="Temple Mustard & Crimson Bridal Kanchipuram",
                    slug="temple-mustard-crimson-bridal-kanchipuram",
                    weave_type="Korvai",
                    fabric="Pure Mulberry Silk",
                    color_primary="Mustard",
                    zari_grade="2G Tested Pure Silver Zari",
                    border_type="Temple Border",
                    pallu_details="Vairaoosi Needle-Stripes & Temple Pallu",
                    loom_hours=205,
                    weaver_story="Classic muhurtham palette woven in Kanchipuram's oldest guild.",
                    description="Auspicious turmeric-mustard body contrasted with rich crimson korvai borders.",
                    base_price=Decimal("29500.00"),
                    weaver_cost_price=Decimal("20000.00"),
                    stock_qty=1,
                    status=ProductStatus.ACTIVE,
                ),
                [IMG_GOLD, IMG_CRIMSON],
            ),
            (
                Product(
                    sku="KLY-KAN-009",
                    weaver_id=w_kanchi.id,
                    category_id=c_kanchi.id,
                    title="Ivory & Antique Gold Bridal Muhurtham Saree",
                    slug="ivory-antique-gold-bridal-muhurtham",
                    weave_type="Korvai",
                    fabric="Pure Mulberry Silk",
                    color_primary="Ivory",
                    zari_grade="Pure Gold Zari",
                    border_type="Temple Border",
                    pallu_details="Peacock Chakra Bridal Pallu",
                    loom_hours=260,
                    weaver_story="A collector's bridal heirloom featuring temple spires and peacock chakras.",
                    description="Sold archive collector piece available for bespoke recreation.",
                    base_price=Decimal("42000.00"),
                    weaver_cost_price=Decimal("29000.00"),
                    stock_qty=0,
                    status=ProductStatus.SOLD_ARCHIVE,
                ),
                [IMG_IVORY, IMG_EMERALD],
            ),
            (
                Product(
                    sku="KLY-BAN-010",
                    weaver_id=w_banaras.id,
                    category_id=c_banarasi.id,
                    title="Midnight Crimson Rangkat Banarasi Archive",
                    slug="midnight-crimson-rangkat-banarasi-archive",
                    weave_type="Kadhua",
                    fabric="Katan Silk",
                    color_primary="Crimson",
                    zari_grade="Pure Gold Zari",
                    border_type="Meenakari",
                    pallu_details="Rangkat Rainbow Dye Kadwa Pallu",
                    loom_hours=280,
                    weaver_story="Rare multi-hued rangkat warp dyed in small batches in Varanasi.",
                    description="Sold archive edition available for custom loom commission.",
                    base_price=Decimal("48000.00"),
                    weaver_cost_price=Decimal("34000.00"),
                    stock_qty=0,
                    status=ProductStatus.SOLD_ARCHIVE,
                ),
                [IMG_CRIMSON, IMG_IVORY],
            ),
        ]

        products: list[Product] = []
        for prod, _ in products_spec:
            db.add(prod)
            products.append(prod)
        await db.flush()

        for prod, urls in products_spec:
            for idx, url in enumerate(urls):
                db.add(
                    ProductMedia(
                        product_id=prod.id,
                        url=url,
                        media_type="WEAVE_MACRO" if idx == 1 else "IMAGE",
                        display_order=idx,
                    )
                )

        # 6. Policy Rules
        db.add_all([
            PolicyRule(
                scope_type=PolicyScope.GLOBAL,
                scope_id=None,
                allow_cod=False,
                courier_partner=CourierType.DELHIVERY,
                return_type=ReturnPolicyType.EXCHANGE_ONLY,
                return_window_days=7,
                unboxing_video_mandatory=True,
                refund_delivery_fee_on_cancel=False,
                delivery_fee_amount=Decimal("250.00"),
            ),
            PolicyRule(
                scope_type=PolicyScope.WEAVER,
                scope_id=w_kanchi.id,
                allow_cod=True,
                courier_partner=CourierType.DELHIVERY,
            ),
        ])

        # 7. Coupons
        db.add_all([
            Coupon(
                code="FESTIVE2000",
                discount_type="FLAT",
                discount_value=Decimal("2000.00"),
                is_threshold_coupon=True,
                min_order_value=Decimal("18000.00"),
                valid_from=now - timedelta(days=5),
                valid_until=now + timedelta(days=365),
                custom_note="₹2,000 off orders above ₹18,000",
                is_active=True,
            ),
            Coupon(
                code="WELCOME10",
                discount_type="PERCENT",
                discount_value=Decimal("10.00"),
                max_discount_cap=Decimal("3500.00"),
                is_threshold_coupon=False,
                min_order_value=Decimal("12000.00"),
                valid_from=now - timedelta(days=5),
                valid_until=now + timedelta(days=180),
                custom_note="10% welcome privilege (up to ₹3,500)",
                is_active=True,
            ),
            Coupon(
                code="BRIDAL5000",
                discount_type="FLAT",
                discount_value=Decimal("5000.00"),
                is_threshold_coupon=True,
                min_order_value=Decimal("40000.00"),
                exclude_discounted_items=True,
                valid_from=now - timedelta(days=2),
                valid_until=now + timedelta(days=365),
                custom_note="Bridal trousseau privilege on orders ₹40,000+",
                is_active=True,
            ),
        ])

        # 8. Orders & Sub-Orders with Delhivery Tracking across multiple days
        p_crimson, p_emerald, p_peacock, p_tussar, p_maroon, p_patola, p_jamdani, p_mustard, p_arch1, p_arch2 = products

        def _snap(addr: Address) -> dict:
            return {
                "full_name": addr.full_name,
                "phone": addr.phone,
                "line1": addr.line1,
                "city": addr.city,
                "state_code": addr.state_code,
                "pincode": addr.pincode,
            }

        # Order 1: Delivered 14 days ago (with Delhivery scans + WeaverLedger credit)
        o1 = ParentOrder(
            order_number="KLY-20261202-A101",
            billing_invoice_number="INV-KLY-20261202-A101",
            user_id=ananya.id,
            shipping_address_snapshot=_snap(addr_ananya),
            subtotal=Decimal("24500.00"),
            coupon_discount_amount=Decimal("0.00"),
            tax_total=Decimal("1225.00"),
            grand_total=Decimal("25725.00"),
            payment_mode="PREPAID",
            payment_status=PaymentStatus.PAID,
            razorpay_order_id="order_seed_a101",
            razorpay_payment_id="pay_seed_a101",
            created_at=now - timedelta(days=14),
        )
        db.add(o1)
        await db.flush()
        so1 = SubOrder(
            parent_order_id=o1.id,
            weaver_id=w_kanchi.id,
            sub_order_number="KLY-20261202-A101-S1",
            status=SubOrderStatus.DELIVERED,
            item_subtotal=Decimal("24500.00"),
            igst=Decimal("1225.00"),
            net_payable=Decimal("25725.00"),
            courier_name="DELHIVERY",
            awb_tracking_number="DLV88123450011",
            delhivery_pickup_id="PKP-1001A1",
            pickup_scheduled_at=now - timedelta(days=13),
            tracking_details={
                "provider": "DELHIVERY",
                "mode": "sandbox",
                "waybill": "DLV88123450011",
                "upload_wbn": "UPL-KLY-20261202-A101-S1",
                "sort_code": "MH/400018",
                "current_status": "Delivered",
                "pickup_id": "PKP-1001A1",
                "pickup_date": (now - timedelta(days=13)).strftime("%Y-%m-%d"),
                "pickup_time": "14:00:00",
                "pickup_location": "Sasilks Hub",
                "origin": "Bengaluru (560038)",
                "destination": "Mumbai (400018)",
                "expected_delivery_date": (now - timedelta(days=10)).strftime("%Y-%m-%d"),
                "last_synced_at": (now - timedelta(days=10)).isoformat(),
                "scans": [
                    {"status": "Delivered", "location": "Mumbai Worli Hub", "instructions": "Delivered to consignee", "timestamp": (now - timedelta(days=10)).isoformat()},
                    {"status": "Out for Delivery", "location": "Mumbai Worli Hub", "instructions": "Rider dispatched for delivery", "timestamp": (now - timedelta(days=10, hours=4)).isoformat()},
                    {"status": "In Transit", "location": "Bengaluru Hub (BLR)", "instructions": "Handed over to Delhivery linehaul", "timestamp": (now - timedelta(days=12)).isoformat()},
                    {"status": "Ready for Pickup", "location": "Sasilks Hub", "instructions": "Pickup scheduled (PKP-1001A1)", "timestamp": (now - timedelta(days=13)).isoformat()},
                    {"status": "Manifested", "location": "Sasilks Hub", "instructions": "Delhivery shipment created", "timestamp": (now - timedelta(days=14)).isoformat()},
                ],
            },
            applied_policy_snapshot={"courier_partner": "DELHIVERY"},
        )
        db.add(so1)
        await db.flush()
        db.add(OrderItem(sub_order_id=so1.id, product_id=p_crimson.id, quantity=1, unit_price=Decimal("24500.00"), weaver_cost_snapshot=Decimal("16500.00")))
        db.add(WeaverLedger(weaver_id=w_kanchi.id, sub_order_id=so1.id, entry_type=LedgerEntryType.CREDIT_PAYABLE, amount=Decimal("16500.00"), notes="Auto-credit on delivery of KLY-20261202-A101-S1"))

        # Order 2: Shipped / In Transit (5 days ago)
        o2 = ParentOrder(
            order_number="KLY-20261211-B202",
            billing_invoice_number="INV-KLY-20261211-B202",
            user_id=ananya.id,
            shipping_address_snapshot=_snap(addr_ananya),
            subtotal=Decimal("28000.00"),
            coupon_discount_amount=Decimal("2000.00"),
            is_threshold_coupon=True,
            coupon_min_order_value=Decimal("18000.00"),
            tax_total=Decimal("1300.00"),
            grand_total=Decimal("27300.00"),
            payment_mode="PREPAID",
            payment_status=PaymentStatus.PAID,
            razorpay_order_id="order_seed_b202",
            razorpay_payment_id="pay_seed_b202",
            created_at=now - timedelta(days=5),
        )
        db.add(o2)
        await db.flush()
        so2 = SubOrder(
            parent_order_id=o2.id,
            weaver_id=w_banaras.id,
            sub_order_number="KLY-20261211-B202-S1",
            status=SubOrderStatus.SHIPPED,
            item_subtotal=Decimal("28000.00"),
            allocated_discount=Decimal("2000.00"),
            igst=Decimal("1300.00"),
            net_payable=Decimal("27300.00"),
            courier_name="DELHIVERY",
            awb_tracking_number="DLV88123450022",
            delhivery_pickup_id="PKP-2002B2",
            pickup_scheduled_at=now - timedelta(days=3),
            tracking_details={
                "provider": "DELHIVERY",
                "mode": "sandbox",
                "waybill": "DLV88123450022",
                "upload_wbn": "UPL-KLY-20261211-B202-S1",
                "sort_code": "MH/400018",
                "current_status": "In Transit",
                "pickup_id": "PKP-2002B2",
                "pickup_date": (now - timedelta(days=3)).strftime("%Y-%m-%d"),
                "pickup_time": "14:00:00",
                "pickup_location": "Sasilks Hub",
                "origin": "Bengaluru (560038)",
                "destination": "Mumbai (400018)",
                "expected_delivery_date": (now + timedelta(days=2)).strftime("%Y-%m-%d"),
                "last_synced_at": (now - timedelta(hours=6)).isoformat(),
                "scans": [
                    {"status": "In Transit", "location": "Pune Hub (PNQ)", "instructions": "Bag received at transit hub", "timestamp": (now - timedelta(hours=6)).isoformat()},
                    {"status": "Ready for Pickup", "location": "Sasilks Hub", "instructions": "Pickup scheduled (PKP-2002B2)", "timestamp": (now - timedelta(days=3)).isoformat()},
                    {"status": "Manifested", "location": "Sasilks Hub", "instructions": "Delhivery shipment created", "timestamp": (now - timedelta(days=5)).isoformat()},
                ],
            },
            applied_policy_snapshot={"courier_partner": "DELHIVERY"},
        )
        db.add(so2)
        await db.flush()
        db.add(OrderItem(sub_order_id=so2.id, product_id=p_emerald.id, quantity=1, unit_price=Decimal("28000.00"), weaver_cost_snapshot=Decimal("19000.00")))

        # Order 3: Ready for Pickup (2 days ago)
        o3 = ParentOrder(
            order_number="KLY-20261214-C303",
            billing_invoice_number="INV-KLY-20261214-C303",
            user_id=ananya.id,
            shipping_address_snapshot=_snap(addr_ananya_blr),
            subtotal=Decimal("18500.00"),
            coupon_discount_amount=Decimal("0.00"),
            tax_total=Decimal("925.00"),
            grand_total=Decimal("19425.00"),
            payment_mode="PREPAID",
            payment_status=PaymentStatus.PAID,
            razorpay_order_id="order_seed_c303",
            razorpay_payment_id="pay_seed_c303",
            created_at=now - timedelta(days=2),
        )
        db.add(o3)
        await db.flush()
        so3 = SubOrder(
            parent_order_id=o3.id,
            weaver_id=w_chanderi.id,
            sub_order_number="KLY-20261214-C303-S1",
            status=SubOrderStatus.READY_FOR_PICKUP,
            item_subtotal=Decimal("18500.00"),
            cgst=Decimal("462.50"),
            sgst=Decimal("462.50"),
            net_payable=Decimal("19425.00"),
            courier_name="DELHIVERY",
            awb_tracking_number="DLV88123450033",
            delhivery_pickup_id="PKP-3003C3",
            pickup_scheduled_at=now - timedelta(hours=12),
            tracking_details={
                "provider": "DELHIVERY",
                "mode": "sandbox",
                "waybill": "DLV88123450033",
                "upload_wbn": "UPL-KLY-20261214-C303-S1",
                "sort_code": "KA/560001",
                "current_status": "Ready for Pickup",
                "pickup_id": "PKP-3003C3",
                "pickup_date": (now + timedelta(days=1)).strftime("%Y-%m-%d"),
                "pickup_time": "14:00:00",
                "pickup_location": "Sasilks Hub",
                "origin": "Bengaluru (560038)",
                "destination": "Bengaluru (560001)",
                "expected_delivery_date": (now + timedelta(days=3)).strftime("%Y-%m-%d"),
                "last_synced_at": (now - timedelta(hours=12)).isoformat(),
                "scans": [
                    {"status": "Ready for Pickup", "location": "Sasilks Hub", "instructions": "Pickup scheduled (PKP-3003C3)", "timestamp": (now - timedelta(hours=12)).isoformat()},
                    {"status": "Manifested", "location": "Sasilks Hub", "instructions": "Delhivery shipment created", "timestamp": (now - timedelta(days=2)).isoformat()},
                ],
            },
            applied_policy_snapshot={"courier_partner": "DELHIVERY"},
        )
        db.add(so3)
        await db.flush()
        db.add(OrderItem(sub_order_id=so3.id, product_id=p_tussar.id, quantity=1, unit_price=Decimal("18500.00"), weaver_cost_snapshot=Decimal("12500.00")))

        # Order 4: Multi-weaver split order (Kavya, 8 days ago)
        o4 = ParentOrder(
            order_number="KLY-20261208-D404",
            billing_invoice_number="INV-KLY-20261208-D404",
            user_id=kavya.id,
            shipping_address_snapshot=_snap(addr_kavya),
            subtotal=Decimal("59000.00"),
            coupon_discount_amount=Decimal("5000.00"),
            is_threshold_coupon=True,
            coupon_min_order_value=Decimal("40000.00"),
            tax_total=Decimal("2700.00"),
            grand_total=Decimal("56700.00"),
            payment_mode="PREPAID",
            payment_status=PaymentStatus.PAID,
            razorpay_order_id="order_seed_d404",
            razorpay_payment_id="pay_seed_d404",
            created_at=now - timedelta(days=8),
        )
        db.add(o4)
        await db.flush()
        so4a = SubOrder(
            parent_order_id=o4.id,
            weaver_id=w_kanchi.id,
            sub_order_number="KLY-20261208-D404-S1",
            status=SubOrderStatus.DELIVERED,
            item_subtotal=Decimal("26500.00"),
            allocated_discount=Decimal("2245.76"),
            igst=Decimal("1212.71"),
            net_payable=Decimal("25466.95"),
            courier_name="DELHIVERY",
            awb_tracking_number="DLV88123450044",
            delhivery_pickup_id="PKP-4004D4",
            tracking_details={
                "provider": "DELHIVERY",
                "waybill": "DLV88123450044",
                "current_status": "Delivered",
                "origin": "Bengaluru (560038)",
                "destination": "Chennai (600028)",
                "scans": [
                    {"status": "Delivered", "location": "Chennai Adyar Hub", "instructions": "Delivered to consignee", "timestamp": (now - timedelta(days=4)).isoformat()},
                    {"status": "Manifested", "location": "Sasilks Hub", "instructions": "Delhivery shipment created", "timestamp": (now - timedelta(days=8)).isoformat()},
                ],
            },
            applied_policy_snapshot={"courier_partner": "DELHIVERY"},
        )
        so4b = SubOrder(
            parent_order_id=o4.id,
            weaver_id=w_banaras.id,
            sub_order_number="KLY-20261208-D404-S2",
            status=SubOrderStatus.PACKED,
            item_subtotal=Decimal("32500.00"),
            allocated_discount=Decimal("2754.24"),
            igst=Decimal("1487.29"),
            net_payable=Decimal("31233.05"),
            courier_name="DELHIVERY",
            awb_tracking_number="DLV88123450045",
            tracking_details={
                "provider": "DELHIVERY",
                "waybill": "DLV88123450045",
                "current_status": "Manifested",
                "origin": "Bengaluru (560038)",
                "destination": "Chennai (600028)",
                "scans": [
                    {"status": "Manifested", "location": "Sasilks Hub", "instructions": "Delhivery shipment created", "timestamp": (now - timedelta(days=8)).isoformat()},
                ],
            },
            applied_policy_snapshot={"courier_partner": "DELHIVERY"},
        )
        db.add_all([so4a, so4b])
        await db.flush()
        db.add_all([
            OrderItem(sub_order_id=so4a.id, product_id=p_peacock.id, quantity=1, unit_price=Decimal("26500.00"), weaver_cost_snapshot=Decimal("18000.00")),
            OrderItem(sub_order_id=so4b.id, product_id=p_maroon.id, quantity=1, unit_price=Decimal("32500.00"), weaver_cost_snapshot=Decimal("22000.00")),
            WeaverLedger(weaver_id=w_kanchi.id, sub_order_id=so4a.id, entry_type=LedgerEntryType.CREDIT_PAYABLE, amount=Decimal("18000.00"), notes="Auto-credit on delivery of KLY-20261208-D404-S1"),
        ])

        # Order 5: COD Pending Procurement (today)
        o5 = ParentOrder(
            order_number="KLY-20261216-E505",
            billing_invoice_number="INV-KLY-20261216-E505",
            user_id=priya.id,
            shipping_address_snapshot=_snap(addr_priya),
            subtotal=Decimal("29500.00"),
            coupon_discount_amount=Decimal("2000.00"),
            is_threshold_coupon=True,
            coupon_min_order_value=Decimal("18000.00"),
            tax_total=Decimal("1375.00"),
            grand_total=Decimal("28875.00"),
            payment_mode="COD",
            payment_status=PaymentStatus.PAID,
            razorpay_order_id="order_seed_e505",
            razorpay_payment_id="pay_seed_e505",
            created_at=now - timedelta(hours=3),
        )
        db.add(o5)
        await db.flush()
        so5 = SubOrder(
            parent_order_id=o5.id,
            weaver_id=w_kanchi.id,
            sub_order_number="KLY-20261216-E505-S1",
            status=SubOrderStatus.PENDING_PROCUREMENT,
            item_subtotal=Decimal("29500.00"),
            allocated_discount=Decimal("2000.00"),
            igst=Decimal("1375.00"),
            net_payable=Decimal("28875.00"),
            courier_name="DELHIVERY",
            awb_tracking_number="DLV88123450055",
            tracking_details={
                "provider": "DELHIVERY",
                "waybill": "DLV88123450055",
                "current_status": "Manifested",
                "origin": "Bengaluru (560038)",
                "destination": "Hyderabad (500033)",
                "scans": [
                    {"status": "Manifested", "location": "Sasilks Hub", "instructions": "Delhivery shipment created", "timestamp": (now - timedelta(hours=3)).isoformat()},
                ],
            },
            applied_policy_snapshot={"courier_partner": "DELHIVERY"},
        )
        db.add(so5)
        await db.flush()
        db.add(OrderItem(sub_order_id=so5.id, product_id=p_mustard.id, quantity=1, unit_price=Decimal("29500.00"), weaver_cost_snapshot=Decimal("20000.00")))

        # Order 6: Cancelled & Refunded (11 days ago)
        o6 = ParentOrder(
            order_number="KLY-20261205-F606",
            billing_invoice_number="INV-KLY-20261205-F606",
            user_id=priya.id,
            shipping_address_snapshot=_snap(addr_priya),
            subtotal=Decimal("16500.00"),
            coupon_discount_amount=Decimal("0.00"),
            tax_total=Decimal("825.00"),
            grand_total=Decimal("17325.00"),
            payment_mode="PREPAID",
            payment_status=PaymentStatus.REFUNDED,
            razorpay_order_id="order_seed_f606",
            razorpay_payment_id="pay_seed_f606",
            created_at=now - timedelta(days=11),
        )
        db.add(o6)
        await db.flush()
        so6 = SubOrder(
            parent_order_id=o6.id,
            weaver_id=w_chanderi.id,
            sub_order_number="KLY-20261205-F606-S1",
            status=SubOrderStatus.CANCELLED,
            item_subtotal=Decimal("16500.00"),
            igst=Decimal("825.00"),
            net_payable=Decimal("17325.00"),
            courier_name="DELHIVERY",
            cancellation_reason="Changed event date",
            cancelled_at=now - timedelta(days=10),
            applied_policy_snapshot={"courier_partner": "DELHIVERY"},
        )
        db.add(so6)
        await db.flush()
        db.add(OrderItem(sub_order_id=so6.id, product_id=p_jamdani.id, quantity=1, unit_price=Decimal("16500.00"), weaver_cost_snapshot=Decimal("11000.00")))

        # 9. Bespoke Requests, Quotes & Chat Messages
        b1 = BespokeRequest(
            request_number="BSP-2026-101",
            user_id=ananya.id,
            source_product_id=p_arch1.id,
            occasion="Bridal Muhurtham",
            preferred_fabric="Pure Mulberry Silk",
            color_palette="Ivory & Antique Gold",
            budget_range="₹35,000 - ₹50,000",
            target_date=(now + timedelta(days=60)).date(),
            scheduled_call_at=now + timedelta(days=2),
            call_slot_label="11:30 AM - 12:00 PM IST",
            call_status="CONFIRMED",
            notes="Looking to recreate the Ivory & Gold temple border with custom peacock kuchu.",
            reference_images=[IMG_IVORY, IMG_GOLD],
            status=BespokeStatus.IN_CONSULTATION,
        )
        b2 = BespokeRequest(
            request_number="BSP-2026-102",
            user_id=kavya.id,
            occasion="Reception",
            preferred_fabric="Katan Silk",
            color_palette="Emerald & Rose Gold",
            budget_range="₹25,000 - ₹35,000",
            target_date=(now + timedelta(days=45)).date(),
            call_status="COMPLETED",
            notes="Prefer lightweight kadwa jaal with 0.9m contrast blouse.",
            reference_images=[IMG_EMERALD],
            status=BespokeStatus.QUOTE_SENT,
        )
        b3 = BespokeRequest(
            request_number="BSP-2026-103",
            user_id=priya.id,
            source_product_id=p_arch2.id,
            occasion="Engagement",
            preferred_fabric="Katan Silk",
            color_palette="Crimson Rangkat",
            budget_range="₹40,000+",
            target_date=(now + timedelta(days=75)).date(),
            notes="Interested in recreating the Midnight Crimson Rangkat Banarasi.",
            reference_images=[IMG_CRIMSON],
            status=BespokeStatus.NEW_INQUIRY,
        )
        db.add_all([b1, b2, b3])
        await db.flush()

        db.add(
            BespokeQuote(
                bespoke_request_id=b2.id,
                assigned_weaver_id=w_banaras.id,
                final_specs_text="Emerald Katan Silk, Rose-Gold Kadwa Floral Jaal, Fall/Pico & 0.9m Contrast Blouse included.",
                addons_included=["Fall & Pico", "Tassel Kuchu"],
                total_price=Decimal("32000.00"),
                weaver_cost_price=Decimal("22000.00"),
                custom_advance_amount=Decimal("12000.00"),
                balance_amount=Decimal("20000.00"),
            )
        )
        db.add_all([
            BespokeMessage(
                bespoke_request_id=b1.id,
                sender_id=ananya.id,
                sender_name=ananya.full_name,
                sender_role="CUSTOMER",
                content="Namaste! Uploaded 2 reference photos for the ivory & gold temple border.",
            ),
            BespokeMessage(
                bespoke_request_id=b1.id,
                sender_id=designer.id,
                sender_name=designer.full_name,
                sender_role="DESIGNER",
                content="Received! We can weave the 2G silver-gold temple spires with custom peacock kuchu.",
            ),
        ])

        # 10. Reviews & Wishlist
        db.add_all([
            ProductReview(
                product_id=p_crimson.id,
                user_id=ananya.id,
                rating=5,
                title="Heirloom quality weave",
                comment="The korvai border and zari lustre are extraordinary. Arrived carefully wrapped in muslin.",
            ),
            ProductReview(
                product_id=p_peacock.id,
                user_id=kavya.id,
                rating=5,
                title="Rich peacock tone",
                comment="Even more vibrant in natural daylight than in photos.",
            ),
            WishlistItem(user_id=ananya.id, product_id=p_patola.id),
            WishlistItem(user_id=ananya.id, product_id=p_maroon.id),
        ])

        # 11. Hero Banners & Marquee
        db.add_all([
            HeroBanner(
                badge_text="Single-Loom Heirloom Editions",
                headline="Woven Once.",
                highlight_text="Cherished Forever.",
                subheadline=(
                    "Every Sasilks saree is a 1-of-1 creation crafted by our invite-only network "
                    "of master weavers across Kanchipuram, Varanasi, Chanderi, and Patan."
                ),
                cta_label="Explore Limited Weaves",
                cta_href="/collections",
                secondary_cta_label="Commission a Custom Saree",
                secondary_cta_href="/bespoke",
                media_url=IMG_CRIMSON,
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
                    "Collaborate directly with our textile designers in Atelier Live for custom borders, "
                    "zari tones, fall/pico, and heirloom kuchu tassels."
                ),
                cta_label="Start Bespoke Wizard",
                cta_href="/bespoke",
                secondary_cta_label="View Sold Archive",
                secondary_cta_href="/collections?availability=sold",
                media_url=IMG_EMERALD,
                media_type="IMAGE",
                callout_title="Custom Advance Milestones",
                callout_subtitle="Tailored loom schedules with direct master weaver provenance.",
                bg_variant="DEEP_MAROON",
                display_order=1,
                is_active=True,
            ),
        ])
        db.add(
            SiteSetting(
                key="hero_marquee",
                value={
                    "items": [
                        "Handwoven in India",
                        "Direct from Invite-Only Master Weavers",
                        "100% Silk Mark Certified",
                        "Complimentary Insured Dispatch",
                    ]
                },
            )
        )
        db.add(
            SiteSetting(
                key="hero_marquee",
                value={
                    "items": [
                        "Handwoven in India",
                        "Direct from Invite-Only Master Weavers",
                        "100% Silk Mark Certified",
                        "Complimentary Insured Dispatch",
                    ]
                },
            )
        )

        await db.commit()
        print("Seeded rich Sasilks test dataset successfully.")


if __name__ == "__main__":
    asyncio.run(seed())
