from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    Account,
    AccountType,
    Category,
    DailySnapshot,
    LIABILITY_ACCOUNT_TYPES,
    Transaction,
    TransactionKind,
)
from app.schemas import (
    AllocationItem,
    CashFlowResponse,
    NetWorthPoint,
    NetWorthResponse,
    SankeyLink,
    SankeyNode,
)
from app.services.accounting import DEFAULT_USDKRW, record_daily_snapshot, to_krw

ACCOUNT_TYPE_LABELS: dict[str, str] = {
    AccountType.ISA.value: "ISA",
    AccountType.BROKERAGE.value: "주식·증권",
    AccountType.PARKING.value: "파킹통장",
    AccountType.CRYPTO.value: "코인",
    AccountType.CHECKING.value: "입출금 통장",
    AccountType.CASH.value: "현금",
}


def compute_net_worth(
    db: Session,
    user_id: str,
    period: str = "1M",
    usdkrw: Decimal = DEFAULT_USDKRW,
) -> NetWorthResponse:
    today = datetime.now(timezone.utc).date()
    latest = record_daily_snapshot(db, user_id, today, usdkrw)

    days_map = {"1M": 30, "3M": 90, "1Y": 365, "ALL": 3650}
    lookback = days_map.get(period.upper(), 30)
    start_date = today - timedelta(days=lookback)

    snapshots = list(
        db.scalars(
            select(DailySnapshot)
            .where(
                DailySnapshot.user_id == user_id,
                DailySnapshot.snapshot_date >= start_date,
            )
            .order_by(DailySnapshot.snapshot_date.asc())
        ).all()
    )

    if not snapshots:
        snapshots = [latest]

    first = snapshots[0]
    change_amount = latest.net_worth - first.net_worth
    if first.net_worth != 0:
        change_pct = float((change_amount / abs(first.net_worth)) * Decimal("100"))
    else:
        change_pct = 0.0

    points = [
        NetWorthPoint(
            date=s.snapshot_date.isoformat(),
            total_assets=s.total_assets,
            total_liabilities=s.total_liabilities,
            net_worth=s.net_worth,
        )
        for s in snapshots
    ]

    return NetWorthResponse(
        current_assets=latest.total_assets,
        current_liabilities=latest.total_liabilities,
        current_net_worth=latest.net_worth,
        change_amount=change_amount,
        change_pct=round(change_pct, 2),
        points=points,
    )


def compute_allocation(
    db: Session,
    user_id: str,
    usdkrw: Decimal = DEFAULT_USDKRW,
) -> list[AllocationItem]:
    accounts = list(
        db.scalars(
            select(Account).where(Account.user_id == user_id, Account.is_active.is_(True))
        ).all()
    )

    grouped: dict[str, Decimal] = defaultdict(lambda: Decimal("0"))
    total_assets = Decimal("0")

    for acc in accounts:
        if acc.account_type in LIABILITY_ACCOUNT_TYPES:
            continue
        val = to_krw(acc.balance, acc.currency, usdkrw)
        if val <= 0:
            continue
        grouped[acc.account_type] += val
        total_assets += val

    items: list[AllocationItem] = []
    for key, amt in sorted(grouped.items(), key=lambda kv: kv[1], reverse=True):
        pct = float((amt / total_assets) * Decimal("100")) if total_assets > 0 else 0.0
        items.append(
            AllocationItem(
                key=key,
                label=ACCOUNT_TYPE_LABELS.get(key, key),
                amount=amt,
                pct=round(pct, 1),
            )
        )
    return items


def compute_cash_flow(
    db: Session,
    user_id: str,
    month: str | None = None,
    usdkrw: Decimal = DEFAULT_USDKRW,
) -> CashFlowResponse:
    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")

    year, mon = map(int, month.split("-"))
    start_dt = datetime(year, mon, 1, tzinfo=timezone.utc)
    if mon == 12:
        end_dt = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
    else:
        end_dt = datetime(year, mon + 1, 1, tzinfo=timezone.utc)

    txs = list(
        db.scalars(
            select(Transaction).where(
                Transaction.user_id == user_id,
                Transaction.occurred_at >= start_dt,
                Transaction.occurred_at < end_dt,
            )
        ).all()
    )

    cat_map = {
        c.id: c
        for c in db.scalars(select(Category).where(Category.user_id == user_id)).all()
    }
    acc_map = {
        a.id: a
        for a in db.scalars(select(Account).where(Account.user_id == user_id)).all()
    }

    income_by_source: dict[str, Decimal] = defaultdict(lambda: Decimal("0"))
    expense_by_cat: dict[str, Decimal] = defaultdict(lambda: Decimal("0"))
    invested_total = Decimal("0")

    for tx in txs:
        amt = to_krw(tx.amount, tx.currency, usdkrw)
        cat = cat_map.get(tx.category_id) if tx.category_id else None

        if tx.kind == TransactionKind.INCOME.value:
            label = cat.name if cat else "기타 수입"
            income_by_source[label] += amt
        elif tx.kind == TransactionKind.EXPENSE.value:
            label = cat.name if cat else "미분류 지출"
            expense_by_cat[label] += amt
        elif tx.kind == TransactionKind.TRANSFER.value and tx.counterparty_account_id:
            dest = acc_map.get(tx.counterparty_account_id)
            if dest and dest.account_type in {
                AccountType.ISA.value,
                AccountType.BROKERAGE.value,
                AccountType.CRYPTO.value,
            }:
                invested_total += amt

    total_income = sum(income_by_source.values(), Decimal("0"))
    total_expense = sum(expense_by_cat.values(), Decimal("0"))
    surplus = max(total_income - total_expense - invested_total, Decimal("0"))
    total_saved_invested = invested_total + surplus
    savings_rate_pct = (
        round(float((total_saved_invested / total_income) * Decimal("100")), 1)
        if total_income > 0
        else 0.0
    )

    nodes: list[SankeyNode] = []
    seen_nodes: set[str] = set()
    links: list[SankeyLink] = []

    def add_node(name: str, kind: str) -> None:
        if name not in seen_nodes:
            seen_nodes.add(name)
            nodes.append(SankeyNode(name=name, kind=kind))

    if total_income > 0 or total_expense > 0:
        add_node("총 수입", "hub")

        if income_by_source:
            for src, val in sorted(income_by_source.items(), key=lambda kv: kv[1], reverse=True):
                if val > 0:
                    add_node(src, "income")
                    links.append(SankeyLink(source=src, target="총 수입", value=val))
        else:
            add_node("보유 자금", "income")
            links.append(
                SankeyLink(
                    source="보유 자금",
                    target="총 수입",
                    value=total_expense + invested_total,
                )
            )

        if invested_total > 0:
            add_node("ISA·주식 투자", "investment")
            links.append(
                SankeyLink(source="총 수입", target="ISA·주식 투자", value=invested_total)
            )

        if surplus > 0:
            add_node("저축·잉여", "savings")
            links.append(SankeyLink(source="총 수입", target="저축·잉여", value=surplus))

        for cat_name, val in sorted(expense_by_cat.items(), key=lambda kv: kv[1], reverse=True):
            if val > 0:
                add_node(cat_name, "expense")
                links.append(SankeyLink(source="총 수입", target=cat_name, value=val))

    return CashFlowResponse(
        month=month,
        total_income=total_income,
        total_expense=total_expense,
        total_saved_invested=total_saved_invested,
        savings_rate_pct=savings_rate_pct,
        nodes=nodes,
        links=links,
    )
