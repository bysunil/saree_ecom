from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Optional
from uuid import UUID

from app.core.config import get_settings
from app.models import Coupon, ParentOrder, Product, SubOrder, SubOrderStatus

TWO_PLACES = Decimal("0.01")


def round_money(value: Decimal | int | float) -> Decimal:
    return Decimal(str(value)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


@dataclass
class CheckoutLineInput:
    product: Product
    quantity: int
    gst_rate: Decimal
    resolved_policy: dict[str, Any]


@dataclass
class SplitSubOrderPreview:
    weaver_id: UUID
    weaver_name: str
    items: list[CheckoutLineInput]
    item_subtotal: Decimal
    allocated_discount: Decimal
    taxable_value: Decimal
    cgst: Decimal
    sgst: Decimal
    igst: Decimal
    net_payable: Decimal
    applied_policy_snapshot: dict[str, Any]


@dataclass
class CheckoutPreviewResult:
    subtotal: Decimal
    coupon_id: Optional[UUID]
    coupon_code: Optional[str]
    coupon_discount_amount: Decimal
    is_threshold_coupon: bool
    coupon_min_order_value: Decimal
    tax_total: Decimal
    grand_total: Decimal
    cod_eligible: bool
    cod_advance_amount: Decimal
    cod_balance_due: Decimal
    sub_orders: list[SplitSubOrderPreview]


def validate_and_compute_coupon(
    coupon: Optional[Coupon],
    subtotal: Decimal,
    now: Optional[datetime] = None,
) -> tuple[Decimal, bool, Decimal]:
    """
    Validates coupon eligibility and returns:
    (discount_amount, is_threshold_coupon, min_order_value)
    """
    if coupon is None:
        return Decimal("0.00"), False, Decimal("0.00")

    if subtotal <= Decimal("0.00"):
        raise ValueError("Cart subtotal must be greater than zero to apply a coupon")

    current_time = now or datetime.now(timezone.utc)
    if not coupon.is_active:
        raise ValueError(f"Coupon {coupon.code} is currently inactive")

    valid_from = coupon.valid_from if coupon.valid_from.tzinfo else coupon.valid_from.replace(tzinfo=timezone.utc)
    valid_until = coupon.valid_until if coupon.valid_until.tzinfo else coupon.valid_until.replace(tzinfo=timezone.utc)
    if current_time < valid_from:
        raise ValueError(f"Coupon {coupon.code} is not active yet")
    if current_time > valid_until:
        raise ValueError(f"Coupon {coupon.code} has expired")

    if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
        raise ValueError(f"Coupon {coupon.code} usage limit has been reached")

    min_order_val = max(Decimal("0.00"), Decimal(str(coupon.min_order_value or 0)))
    if subtotal < min_order_val:
        shortfall = round_money(min_order_val - subtotal)
        raise ValueError(
            f"Minimum order value of ₹{min_order_val:,.0f} required for {coupon.code} "
            f"(add ₹{shortfall:,.0f} more)"
        )

    disc_value = Decimal(str(coupon.discount_value))
    if disc_value <= Decimal("0.00"):
        raise ValueError(f"Coupon {coupon.code} has an invalid discount value")

    if coupon.discount_type.upper() == "FLAT":
        discount = disc_value
    elif coupon.discount_type.upper() == "PERCENT":
        if disc_value > Decimal("100"):
            raise ValueError(f"Coupon {coupon.code} percentage exceeds 100%")
        discount = round_money(subtotal * disc_value / Decimal("100"))
        if coupon.max_discount_cap is not None:
            cap = max(Decimal("0.00"), Decimal(str(coupon.max_discount_cap)))
            discount = min(discount, cap)
    else:
        raise ValueError(f"Unsupported coupon discount_type: {coupon.discount_type}")

    discount = max(Decimal("0.00"), min(round_money(discount), subtotal))
    return discount, bool(coupon.is_threshold_coupon), round_money(min_order_val)


def compute_gst_split(
    taxable_amount: Decimal,
    gst_rate: Decimal,
    shipping_state_code: str,
    seller_state_code: Optional[str] = None,
) -> tuple[Decimal, Decimal, Decimal]:
    """
    Computes (cgst, sgst, igst) based on intra-state vs inter-state supply.
    """
    origin_state = (seller_state_code or get_settings().SELLER_STATE_CODE).strip().upper()
    dest_state = shipping_state_code.strip().upper()
    total_tax = round_money(taxable_amount * gst_rate / Decimal("100"))

    if dest_state == origin_state:
        cgst = round_money(total_tax / Decimal("2"))
        sgst = round_money(total_tax - cgst)
        return cgst, sgst, Decimal("0.00")
    return Decimal("0.00"), Decimal("0.00"), total_tax


def build_checkout_preview(
    lines: list[CheckoutLineInput],
    shipping_state_code: str,
    coupon: Optional[Coupon] = None,
    seller_state_code: Optional[str] = None,
) -> CheckoutPreviewResult:
    if not lines:
        raise ValueError("Cart is empty")

    # Group lines by weaver_id
    grouped: dict[UUID, list[CheckoutLineInput]] = {}
    for line in lines:
        grouped.setdefault(line.product.weaver_id, []).append(line)

    subtotal = round_money(
        sum(Decimal(str(l.product.base_price)) * l.quantity for l in lines)
    )
    discount_amount, is_threshold, min_order_val = validate_and_compute_coupon(coupon, subtotal)

    # Sort weaver groups deterministically for proportional discount allocation
    weaver_ids = list(grouped.keys())
    group_subtotals: dict[UUID, Decimal] = {
        wid: round_money(sum(Decimal(str(l.product.base_price)) * l.quantity for l in grouped[wid]))
        for wid in weaver_ids
    }

    allocated_discounts: dict[UUID, Decimal] = {}
    remaining_discount = discount_amount
    for idx, wid in enumerate(weaver_ids):
        if idx == len(weaver_ids) - 1:
            share = min(group_subtotals[wid], max(Decimal("0.00"), round_money(remaining_discount)))
            allocated_discounts[wid] = share
        else:
            raw_share = (
                round_money(discount_amount * group_subtotals[wid] / subtotal)
                if subtotal > 0
                else Decimal("0.00")
            )
            share = min(group_subtotals[wid], max(Decimal("0.00"), min(raw_share, remaining_discount)))
            allocated_discounts[wid] = share
            remaining_discount = max(Decimal("0.00"), remaining_discount - share)

    sub_orders: list[SplitSubOrderPreview] = []
    tax_total = Decimal("0.00")
    grand_total = Decimal("0.00")
    cod_eligible = True

    for wid in weaver_ids:
        group_lines = grouped[wid]
        item_sub = group_subtotals[wid]
        alloc_disc = allocated_discounts[wid]
        taxable = max(Decimal("0.00"), item_sub - alloc_disc)

        # Weighted GST rate across items in the sub-order (typically all 5% HSN 5007)
        if item_sub > 0:
            weighted_tax = Decimal("0.00")
            for l in group_lines:
                line_val = Decimal(str(l.product.base_price)) * l.quantity
                line_share = line_val / item_sub
                line_taxable = taxable * line_share
                weighted_tax += line_taxable * l.gst_rate / Decimal("100")
            effective_rate = (weighted_tax / taxable * Decimal("100")) if taxable > 0 else Decimal("5.00")
        else:
            effective_rate = Decimal("5.00")

        cgst, sgst, igst = compute_gst_split(
            taxable, effective_rate, shipping_state_code, seller_state_code
        )
        net_pay = round_money(taxable + cgst + sgst + igst)

        # Merge policy snapshot (strictest COD rule across items in sub-order)
        primary_policy = dict(group_lines[0].resolved_policy)
        for l in group_lines:
            if not l.resolved_policy.get("allow_cod", False):
                primary_policy["allow_cod"] = False
                cod_eligible = False
        if not primary_policy.get("allow_cod", False):
            cod_eligible = False

        weaver_name = (
            group_lines[0].product.weaver.name
            if getattr(group_lines[0].product, "weaver", None) is not None
            else str(wid)
        )

        sub_orders.append(
            SplitSubOrderPreview(
                weaver_id=wid,
                weaver_name=weaver_name,
                items=group_lines,
                item_subtotal=item_sub,
                allocated_discount=alloc_disc,
                taxable_value=taxable,
                cgst=cgst,
                sgst=sgst,
                igst=igst,
                net_payable=net_pay,
                applied_policy_snapshot=primary_policy,
            )
        )
        tax_total += cgst + sgst + igst
        grand_total += net_pay

    cod_advance_pct = Decimal("0.00")
    if cod_eligible:
        # Check cod_max_amount and cod_advance_percent across all sub-orders
        for so in sub_orders:
            max_amt = so.applied_policy_snapshot.get("cod_max_amount")
            if max_amt is not None and grand_total > Decimal(str(max_amt)):
                cod_eligible = False
                break
            adv_pct = so.applied_policy_snapshot.get("cod_advance_percent")
            if adv_pct is not None:
                cod_advance_pct = max(cod_advance_pct, Decimal(str(adv_pct)))

    rounded_grand = round_money(grand_total)
    if cod_eligible and cod_advance_pct > Decimal("0.00"):
        cod_advance_amount = round_money(rounded_grand * cod_advance_pct / Decimal("100"))
    else:
        cod_advance_amount = Decimal("0.00")
    cod_balance_due = round_money(rounded_grand - cod_advance_amount) if cod_eligible else Decimal("0.00")

    return CheckoutPreviewResult(
        subtotal=subtotal,
        coupon_id=coupon.id if coupon else None,
        coupon_code=coupon.code if coupon else None,
        coupon_discount_amount=discount_amount,
        is_threshold_coupon=is_threshold,
        coupon_min_order_value=min_order_val,
        tax_total=round_money(tax_total),
        grand_total=rounded_grand,
        cod_eligible=cod_eligible,
        cod_advance_amount=cod_advance_amount,
        cod_balance_due=cod_balance_due,
        sub_orders=sub_orders,
    )


@dataclass
class CancellationOption:
    option_code: str  # "NORMAL_PARTIAL" | "CANCEL_ALL" | "PARTIAL_CLAWBACK"
    label: str
    description: str
    refund_amount: Decimal
    clawback_amount: Decimal
    cancelled_sub_order_ids: list[UUID]


@dataclass
class CancellationPreview:
    parent_order_id: UUID
    target_sub_order_id: UUID
    requires_clawback_choice: bool
    remaining_active_subtotal: Decimal
    coupon_min_order_value: Decimal
    options: list[CancellationOption]


NON_CANCELLABLE_STATUSES = {
    SubOrderStatus.SHIPPED,
    SubOrderStatus.DELIVERED,
    SubOrderStatus.CANCELLED,
    SubOrderStatus.REFUNDED,
}


def evaluate_cancellation_preview(
    parent_order: ParentOrder,
    target_sub_order_id: UUID,
    gst_rate: Decimal = Decimal("5.00"),
    refund_delivery_fee: bool = True,
    delivery_fee_amount: Decimal = Decimal("0.00"),
) -> CancellationPreview:
    fee_deduction = (
        round_money(delivery_fee_amount)
        if not refund_delivery_fee and delivery_fee_amount > Decimal("0.00")
        else Decimal("0.00")
    )
    active_subs: list[SubOrder] = [
        so for so in parent_order.sub_orders
        if so.status not in {SubOrderStatus.CANCELLED, SubOrderStatus.REFUNDED}
    ]
    target_sub = next((so for so in parent_order.sub_orders if so.id == target_sub_order_id), None)
    if target_sub is None:
        raise ValueError("Sub-order not found under this parent order")
    if target_sub.status in NON_CANCELLABLE_STATUSES:
        raise ValueError(f"Sub-order cannot be cancelled in status {target_sub.status.value}")

    retained_subs = [so for so in active_subs if so.id != target_sub_order_id]
    remaining_active_subtotal = round_money(
        sum((Decimal(str(so.item_subtotal)) for so in retained_subs), Decimal("0.00"))
    )
    min_order_val = round_money(Decimal(str(parent_order.coupon_min_order_value or 0)))

    # Case 1: No threshold coupon, or only 1 sub-order left, or remaining subtotal still >= threshold
    if (
        not parent_order.is_threshold_coupon
        or not retained_subs
        or remaining_active_subtotal >= min_order_val
    ):
        refund_amt = max(Decimal("0.00"), round_money(Decimal(str(target_sub.net_payable)) - fee_deduction))
        return CancellationPreview(
            parent_order_id=parent_order.id,
            target_sub_order_id=target_sub_order_id,
            requires_clawback_choice=False,
            remaining_active_subtotal=remaining_active_subtotal,
            coupon_min_order_value=min_order_val,
            options=[
                CancellationOption(
                    option_code="NORMAL_PARTIAL",
                    label="Cancel Selected Item(s)",
                    description=(
                        "Full paid value of the selected sub-order will be refunded."
                        if fee_deduction == Decimal("0.00")
                        else f"Net refund after non-refundable delivery fee of ₹{fee_deduction}."
                    ),
                    refund_amount=refund_amt,
                    clawback_amount=Decimal("0.00"),
                    cancelled_sub_order_ids=[target_sub_order_id],
                )
            ],
        )

    # Case 2: Threshold coupon applied & remaining subtotal drops below min_order_value
    total_paid_active = round_money(sum(Decimal(str(so.net_payable)) for so in active_subs))

    # Option B: Reprice retained items at full base price (incl. GST) without threshold coupon
    retained_full_price_incl_gst = Decimal("0.00")
    for so in retained_subs:
        base_sub = Decimal(str(so.item_subtotal))
        tax = round_money(base_sub * gst_rate / Decimal("100"))
        retained_full_price_incl_gst += base_sub + tax
    retained_full_price_incl_gst = round_money(retained_full_price_incl_gst)

    partial_refund = max(
        Decimal("0.00"),
        round_money(total_paid_active - retained_full_price_incl_gst - fee_deduction),
    )
    all_refund = max(Decimal("0.00"), round_money(total_paid_active - fee_deduction))
    normal_target_paid = round_money(Decimal(str(target_sub.net_payable)))
    clawback_amount = max(Decimal("0.00"), round_money(normal_target_paid - partial_refund - fee_deduction))

    return CancellationPreview(
        parent_order_id=parent_order.id,
        target_sub_order_id=target_sub_order_id,
        requires_clawback_choice=True,
        remaining_active_subtotal=remaining_active_subtotal,
        coupon_min_order_value=min_order_val,
        options=[
            CancellationOption(
                option_code="CANCEL_ALL",
                label="Option A: Cancel Entire Order",
                description=(
                    f"Cancels all remaining items in order {parent_order.order_number} "
                    f"for a refund of ₹{all_refund}."
                ),
                refund_amount=all_refund,
                clawback_amount=Decimal("0.00"),
                cancelled_sub_order_ids=[so.id for so in active_subs],
            ),
            CancellationOption(
                option_code="PARTIAL_CLAWBACK",
                label="Option B: Partial Cancel with Discount Clawback",
                description=(
                    f"Cancels only this shipment. Since remaining order value (₹{remaining_active_subtotal}) "
                    f"falls below ₹{min_order_val}, the threshold coupon is revoked on retained items "
                    f"(₹{clawback_amount} clawback)."
                ),
                refund_amount=partial_refund,
                clawback_amount=clawback_amount,
                cancelled_sub_order_ids=[target_sub_order_id],
            ),
        ],
    )
