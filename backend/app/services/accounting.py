from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    Account,
    DailySnapshot,
    Holding,
    LIABILITY_ACCOUNT_TYPES,
    Transaction,
    TransactionKind,
)

DEFAULT_USDKRW = Decimal("1380")


def to_krw(amount: Decimal, currency: str, usdkrw: Decimal = DEFAULT_USDKRW) -> Decimal:
    if currency.upper() == "USD":
        return (amount * usdkrw).quantize(Decimal("0.01"))
    return amount


def apply_transaction_to_balances(
    db: Session,
    tx: Transaction,
    reverse: bool = False,
) -> None:
    """Update account balance(s) when a transaction is created or deleted."""
    sign = Decimal("-1") if reverse else Decimal("1")
    account = db.get(Account, tx.account_id)
    if not account:
        return

    amount = tx.amount * sign
    if tx.kind == TransactionKind.EXPENSE.value:
        if account.is_liability:
            # Spending on a credit card increases liability balance
            account.balance += amount
        else:
            account.balance -= amount
    elif tx.kind == TransactionKind.INCOME.value:
        if account.is_liability:
            account.balance -= amount
        else:
            account.balance += amount
    elif tx.kind == TransactionKind.TRANSFER.value:
        # Outflow from source account
        if account.is_liability:
            account.balance += amount
        else:
            account.balance -= amount

        # Inflow to destination account
        if tx.counterparty_account_id:
            dest = db.get(Account, tx.counterparty_account_id)
            if dest:
                if dest.is_liability:
                    # Paying off credit card or loan reduces liability
                    dest.balance -= amount
                else:
                    dest.balance += amount

    db.flush()


def recalculate_account_from_holdings(db: Session, account: Account, usdkrw: Decimal = DEFAULT_USDKRW) -> None:
    """If an investment/ISA/crypto account has holdings, sync its balance to total holdings market value."""
    holdings = list(
        db.scalars(select(Holding).where(Holding.account_id == account.id)).all()
    )
    if not holdings:
        return

    total = Decimal("0")
    for h in holdings:
        mv = h.quantity * h.current_price
        if account.currency == "KRW" and h.currency == "USD":
            total += to_krw(mv, "USD", usdkrw)
        else:
            total += mv

    account.balance = total.quantize(Decimal("0.01"))
    db.flush()


def record_daily_snapshot(
    db: Session,
    user_id: str,
    snapshot_date: date | None = None,
    usdkrw: Decimal = DEFAULT_USDKRW,
) -> DailySnapshot:
    snap_date = snapshot_date or datetime.now(timezone.utc).date()
    accounts = list(
        db.scalars(
            select(Account).where(Account.user_id == user_id, Account.is_active.is_(True))
        ).all()
    )

    total_assets = Decimal("0")
    total_liabilities = Decimal("0")
    for acc in accounts:
        krw_bal = to_krw(acc.balance, acc.currency, usdkrw)
        if acc.account_type in LIABILITY_ACCOUNT_TYPES:
            total_liabilities += krw_bal
        else:
            total_assets += krw_bal

    net_worth = total_assets - total_liabilities

    existing = db.scalar(
        select(DailySnapshot).where(
            DailySnapshot.user_id == user_id,
            DailySnapshot.snapshot_date == snap_date,
        )
    )
    if existing:
        existing.total_assets = total_assets
        existing.total_liabilities = total_liabilities
        existing.net_worth = net_worth
        db.flush()
        return existing

    snap = DailySnapshot(
        user_id=user_id,
        snapshot_date=snap_date,
        total_assets=total_assets,
        total_liabilities=total_liabilities,
        net_worth=net_worth,
    )
    db.add(snap)
    db.flush()
    return snap
