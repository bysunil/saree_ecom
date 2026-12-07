from decimal import Decimal
from typing import Optional
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import LedgerEntryType, WeaverLedger


async def record_credit_payable(
    db: AsyncSession,
    weaver_id: UUID,
    amount: Decimal,
    sub_order_id: Optional[UUID] = None,
    bespoke_request_id: Optional[UUID] = None,
    notes: Optional[str] = None,
) -> WeaverLedger:
    entry = WeaverLedger(
        weaver_id=weaver_id,
        sub_order_id=sub_order_id,
        bespoke_request_id=bespoke_request_id,
        entry_type=LedgerEntryType.CREDIT_PAYABLE,
        amount=amount,
        status="UNSETTLED",
        notes=notes,
    )
    db.add(entry)
    await db.flush()
    return entry


async def record_debit_payout(
    db: AsyncSession,
    weaver_id: UUID,
    amount: Decimal,
    utr_reference: str,
    admin_id: UUID,
    notes: Optional[str] = None,
) -> WeaverLedger:
    if amount <= Decimal("0.00"):
        raise ValueError("Settlement amount must be positive")

    entry = WeaverLedger(
        weaver_id=weaver_id,
        entry_type=LedgerEntryType.DEBIT_PAYOUT,
        amount=amount,
        status="SETTLED",
        utr_reference=utr_reference,
        settled_by_admin_id=admin_id,
        notes=notes,
    )
    db.add(entry)

    # Mark unsettled credit entries as settled up to the payout amount
    stmt = (
        select(WeaverLedger)
        .where(
            WeaverLedger.weaver_id == weaver_id,
            WeaverLedger.entry_type == LedgerEntryType.CREDIT_PAYABLE,
            WeaverLedger.status == "UNSETTLED",
        )
        .order_by(WeaverLedger.created_at.asc())
    )
    credits = (await db.execute(stmt)).scalars().all()
    remaining = amount
    for credit in credits:
        if remaining >= credit.amount:
            credit.status = "SETTLED"
            credit.utr_reference = utr_reference
            credit.settled_by_admin_id = admin_id
            remaining -= credit.amount
        else:
            break

    await db.flush()
    return entry


async def get_weaver_ledger_summary(db: AsyncSession, weaver_id: UUID) -> dict:
    stmt = (
        select(WeaverLedger)
        .where(WeaverLedger.weaver_id == weaver_id)
        .order_by(WeaverLedger.created_at.desc())
    )
    entries = (await db.execute(stmt)).scalars().all()

    total_payable = sum(
        (e.amount for e in entries if e.entry_type == LedgerEntryType.CREDIT_PAYABLE),
        Decimal("0.00"),
    )
    settled_payouts = sum(
        (e.amount for e in entries if e.entry_type == LedgerEntryType.DEBIT_PAYOUT),
        Decimal("0.00"),
    )
    adjustments = sum(
        (e.amount for e in entries if e.entry_type == LedgerEntryType.ADJUSTMENT),
        Decimal("0.00"),
    )
    pending_balance = total_payable + adjustments - settled_payouts

    return {
        "weaver_id": str(weaver_id),
        "total_payable": float(total_payable),
        "settled_payouts": float(settled_payouts),
        "pending_balance": float(pending_balance),
        "entries": entries,
    }
