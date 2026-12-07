from decimal import Decimal
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CourierType, PolicyRule, PolicyScope, ReturnPolicyType

SYSTEM_DEFAULT_POLICY: dict[str, Any] = {
    "allow_cod": False,
    "cod_max_amount": None,
    "cod_advance_percent": None,
    "courier_partner": CourierType.BLUEDART.value,
    "return_type": ReturnPolicyType.EXCHANGE_ONLY.value,
    "return_window_days": 7,
    "unboxing_video_mandatory": True,
    "refund_delivery_fee_on_cancel": True,
    "delivery_fee_amount": 0.0,
}

POLICY_FIELDS = (
    "allow_cod",
    "cod_max_amount",
    "cod_advance_percent",
    "courier_partner",
    "return_type",
    "return_window_days",
    "unboxing_video_mandatory",
    "refund_delivery_fee_on_cancel",
    "delivery_fee_amount",
)


def _serialize_field(value: Any) -> Any:
    if isinstance(value, Decimal):
        return float(value)
    if hasattr(value, "value"):
        return value.value
    return value


def resolve_policy_from_rules(
    global_rule: Optional[PolicyRule],
    weaver_rule: Optional[PolicyRule],
    category_rule: Optional[PolicyRule],
    product_rule: Optional[PolicyRule],
) -> dict[str, Any]:
    """
    Effective Rule = Product Rule |> Category Rule |> Weaver Rule |> Global Default
    Any non-null field on a higher-priority scope overrides lower-priority scopes.
    """
    resolved = dict(SYSTEM_DEFAULT_POLICY)
    sources: dict[str, str] = {field: "SYSTEM_DEFAULT" for field in POLICY_FIELDS}

    ordered_layers: list[tuple[str, Optional[PolicyRule]]] = [
        (PolicyScope.GLOBAL.value, global_rule),
        (PolicyScope.WEAVER.value, weaver_rule),
        (PolicyScope.CATEGORY.value, category_rule),
        (PolicyScope.PRODUCT.value, product_rule),
    ]

    for scope_name, rule in ordered_layers:
        if rule is None:
            continue
        for field in POLICY_FIELDS:
            val = getattr(rule, field, None)
            if val is not None:
                resolved[field] = _serialize_field(val)
                sources[field] = scope_name

    resolved["sources"] = sources
    return resolved


async def resolve_effective_policy(
    db: AsyncSession,
    product_id: UUID,
    category_id: UUID,
    weaver_id: UUID,
) -> dict[str, Any]:
    stmt = select(PolicyRule).where(
        or_(
            PolicyRule.scope_type == PolicyScope.GLOBAL,
            and_(PolicyRule.scope_type == PolicyScope.WEAVER, PolicyRule.scope_id == weaver_id),
            and_(PolicyRule.scope_type == PolicyScope.CATEGORY, PolicyRule.scope_id == category_id),
            and_(PolicyRule.scope_type == PolicyScope.PRODUCT, PolicyRule.scope_id == product_id),
        )
    )
    result = await db.execute(stmt)
    rules = result.scalars().all()

    by_scope: dict[PolicyScope, PolicyRule] = {rule.scope_type: rule for rule in rules}
    return resolve_policy_from_rules(
        global_rule=by_scope.get(PolicyScope.GLOBAL),
        weaver_rule=by_scope.get(PolicyScope.WEAVER),
        category_rule=by_scope.get(PolicyScope.CATEGORY),
        product_rule=by_scope.get(PolicyScope.PRODUCT),
    )
