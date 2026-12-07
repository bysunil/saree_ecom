from datetime import datetime, timedelta, timezone
from decimal import Decimal
import uuid

from app.models import (
    Coupon,
    CourierType,
    ParentOrder,
    PaymentStatus,
    PolicyRule,
    PolicyScope,
    Product,
    ReturnPolicyType,
    SubOrder,
    SubOrderStatus,
    Weaver,
)
from app.services.order_engine import (
    CheckoutLineInput,
    build_checkout_preview,
    compute_gst_split,
    evaluate_cancellation_preview,
)
from app.services.policy_resolver import resolve_policy_from_rules


def test_hierarchical_policy_resolution_precedence():
    global_rule = PolicyRule(
        scope_type=PolicyScope.GLOBAL,
        allow_cod=True,
        cod_max_amount=Decimal("25000.00"),
        courier_partner=CourierType.DTDC,
        return_type=ReturnPolicyType.REFUND_ALLOWED,
        return_window_days=7,
        unboxing_video_mandatory=False,
    )
    weaver_rule = PolicyRule(
        scope_type=PolicyScope.WEAVER,
        scope_id=uuid.uuid4(),
        courier_partner=CourierType.DELHIVERY,
    )
    category_rule = PolicyRule(
        scope_type=PolicyScope.CATEGORY,
        scope_id=uuid.uuid4(),
        return_type=ReturnPolicyType.EXCHANGE_ONLY,
        unboxing_video_mandatory=True,
    )
    product_rule = PolicyRule(
        scope_type=PolicyScope.PRODUCT,
        scope_id=uuid.uuid4(),
        allow_cod=False,
    )

    resolved = resolve_policy_from_rules(global_rule, weaver_rule, category_rule, product_rule)

    assert resolved["allow_cod"] is False
    assert resolved["sources"]["allow_cod"] == "PRODUCT"
    assert resolved["return_type"] == "EXCHANGE_ONLY"
    assert resolved["sources"]["return_type"] == "CATEGORY"
    assert resolved["courier_partner"] == "DELHIVERY"
    assert resolved["sources"]["courier_partner"] == "WEAVER"
    assert resolved["return_window_days"] == 7
    assert resolved["sources"]["return_window_days"] == "GLOBAL"


def test_gst_split_intra_vs_inter_state():
    cgst, sgst, igst = compute_gst_split(Decimal("10000.00"), Decimal("5.00"), "KA", "KA")
    assert cgst == Decimal("250.00")
    assert sgst == Decimal("250.00")
    assert igst == Decimal("0.00")

    cgst2, sgst2, igst2 = compute_gst_split(Decimal("10000.00"), Decimal("5.00"), "MH", "KA")
    assert cgst2 == Decimal("0.00")
    assert sgst2 == Decimal("0.00")
    assert igst2 == Decimal("500.00")


def test_split_order_and_threshold_clawback_engine():
    w1_id, w2_id = uuid.uuid4(), uuid.uuid4()
    w1 = Weaver(id=w1_id, code="W1", name="Kanchi Weaver", cluster_region="TN", contact_phone="999")
    w2 = Weaver(id=w2_id, code="W2", name="Banaras Weaver", cluster_region="UP", contact_phone="888")

    p1 = Product(
        id=uuid.uuid4(), sku="S1", weaver_id=w1_id, category_id=uuid.uuid4(),
        title="Saree 1", slug="s1", weave_type="Korvai", fabric="Silk",
        base_price=Decimal("10000.00"), weaver_cost_price=Decimal("7000.00"), stock_qty=1,
    )
    p1.weaver = w1
    p2 = Product(
        id=uuid.uuid4(), sku="S2", weaver_id=w2_id, category_id=uuid.uuid4(),
        title="Saree 2", slug="s2", weave_type="Kadwa", fabric="Silk",
        base_price=Decimal("10000.00"), weaver_cost_price=Decimal("7000.00"), stock_qty=1,
    )
    p2.weaver = w2

    now = datetime.now(timezone.utc)
    coupon = Coupon(
        id=uuid.uuid4(), code="FESTIVE2000", discount_type="FLAT", discount_value=Decimal("2000.00"),
        is_threshold_coupon=True, min_order_value=Decimal("18000.00"),
        valid_from=now - timedelta(days=1), valid_until=now + timedelta(days=1), is_active=True,
    )

    preview = build_checkout_preview(
        lines=[
            CheckoutLineInput(product=p1, quantity=1, gst_rate=Decimal("5.00"), resolved_policy={"allow_cod": False}),
            CheckoutLineInput(product=p2, quantity=1, gst_rate=Decimal("5.00"), resolved_policy={"allow_cod": False}),
        ],
        shipping_state_code="MH",
        coupon=coupon,
        seller_state_code="KA",
    )

    assert len(preview.sub_orders) == 2
    assert preview.subtotal == Decimal("20000.00")
    assert preview.coupon_discount_amount == Decimal("2000.00")
    assert preview.tax_total == Decimal("900.00")  # 5% of 18,000
    assert preview.grand_total == Decimal("18900.00")

    # Build ParentOrder + SubOrders to test clawback when cancelling SubOrder 1
    parent_id = uuid.uuid4()
    sub1 = SubOrder(
        id=uuid.uuid4(), parent_order_id=parent_id, weaver_id=w1_id, sub_order_number="ORD-S1",
        status=SubOrderStatus.PENDING_PROCUREMENT,
        item_subtotal=preview.sub_orders[0].item_subtotal,
        allocated_discount=preview.sub_orders[0].allocated_discount,
        cgst=preview.sub_orders[0].cgst, sgst=preview.sub_orders[0].sgst, igst=preview.sub_orders[0].igst,
        net_payable=preview.sub_orders[0].net_payable,
        applied_policy_snapshot={},
    )
    sub2 = SubOrder(
        id=uuid.uuid4(), parent_order_id=parent_id, weaver_id=w2_id, sub_order_number="ORD-S2",
        status=SubOrderStatus.PENDING_PROCUREMENT,
        item_subtotal=preview.sub_orders[1].item_subtotal,
        allocated_discount=preview.sub_orders[1].allocated_discount,
        cgst=preview.sub_orders[1].cgst, sgst=preview.sub_orders[1].sgst, igst=preview.sub_orders[1].igst,
        net_payable=preview.sub_orders[1].net_payable,
        applied_policy_snapshot={},
    )
    parent = ParentOrder(
        id=parent_id, order_number="ORD-1", user_id=uuid.uuid4(),
        shipping_address_snapshot={"state_code": "MH"},
        subtotal=preview.subtotal, coupon_discount_amount=preview.coupon_discount_amount,
        is_threshold_coupon=True, coupon_min_order_value=Decimal("18000.00"),
        tax_total=preview.tax_total, grand_total=preview.grand_total,
        payment_mode="PREPAID", payment_status=PaymentStatus.PAID,
        sub_orders=[sub1, sub2],
    )

    cancel_prev = evaluate_cancellation_preview(parent, sub1.id)
    assert cancel_prev.requires_clawback_choice is True
    assert len(cancel_prev.options) == 2

    opt_a = next(o for o in cancel_prev.options if o.option_code == "CANCEL_ALL")
    opt_b = next(o for o in cancel_prev.options if o.option_code == "PARTIAL_CLAWBACK")

    # Option A: 100% refund of 18,900
    assert opt_a.refund_amount == Decimal("18900.00")
    # Option B: Retained item full price incl 5% GST = 10,000 + 500 = 10,500
    # Refund = max(0, 18,900 - 10,500) = 8,400
    assert opt_b.refund_amount == Decimal("8400.00")


def test_cod_advance_percentage_split():
    w1_id = uuid.uuid4()
    w1 = Weaver(id=w1_id, code="W1", name="Kanchi Weaver", cluster_region="TN", contact_phone="999")
    p1 = Product(
        id=uuid.uuid4(), sku="S1", weaver_id=w1_id, category_id=uuid.uuid4(),
        title="Saree 1", slug="s1", weave_type="Korvai", fabric="Silk",
        base_price=Decimal("20000.00"), weaver_cost_price=Decimal("14000.00"), stock_qty=1,
    )
    p1.weaver = w1

    preview = build_checkout_preview(
        lines=[
            CheckoutLineInput(
                product=p1,
                quantity=1,
                gst_rate=Decimal("5.00"),
                resolved_policy={"allow_cod": True, "cod_max_amount": 25000, "cod_advance_percent": 20},
            )
        ],
        shipping_state_code="KA",
        seller_state_code="KA",
    )
    assert preview.cod_eligible is True
    assert preview.grand_total == Decimal("21000.00")
    assert preview.cod_advance_amount == Decimal("4200.00")
    assert preview.cod_balance_due == Decimal("16800.00")
