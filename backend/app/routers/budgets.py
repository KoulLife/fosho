from datetime import datetime, timezone
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Budget, Category, Transaction, TransactionKind, User
from app.schemas import BudgetOut, BudgetUpsert

router = APIRouter(prefix="/budgets", tags=["budgets"])


@router.get("", response_model=list[BudgetOut])
def list_budgets(
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[BudgetOut]:
    target_month = month or datetime.now(timezone.utc).strftime("%Y-%m")
    year, mon = map(int, target_month.split("-"))
    start_dt = datetime(year, mon, 1, tzinfo=timezone.utc)
    end_dt = (
        datetime(year + 1, 1, 1, tzinfo=timezone.utc)
        if mon == 12
        else datetime(year, mon + 1, 1, tzinfo=timezone.utc)
    )

    budgets = list(
        db.scalars(
            select(Budget).where(
                Budget.user_id == current_user.id,
                Budget.month == target_month,
            )
        ).all()
    )
    cat_map = {
        c.id: c
        for c in db.scalars(select(Category).where(Category.user_id == current_user.id)).all()
    }
    txs = list(
        db.scalars(
            select(Transaction).where(
                Transaction.user_id == current_user.id,
                Transaction.kind == TransactionKind.EXPENSE.value,
                Transaction.occurred_at >= start_dt,
                Transaction.occurred_at < end_dt,
            )
        ).all()
    )

    spent_by_cat: dict[str, Decimal] = {}
    for tx in txs:
        if tx.category_id:
            spent_by_cat[tx.category_id] = spent_by_cat.get(tx.category_id, Decimal("0")) + tx.amount

    result: list[BudgetOut] = []
    for b in budgets:
        cat = cat_map.get(b.category_id)
        spent = spent_by_cat.get(b.category_id, Decimal("0"))
        remaining = b.amount - spent
        usage_pct = round(float((spent / b.amount) * Decimal("100")), 1) if b.amount > 0 else 0.0
        result.append(
            BudgetOut(
                id=b.id,
                category_id=b.category_id,
                category_name=cat.name if cat else "삭제된 카테고리",
                category_color=cat.color if cat else "#8B95A1",
                month=b.month,
                budget_amount=b.amount,
                spent_amount=spent,
                remaining_amount=remaining,
                usage_pct=usage_pct,
            )
        )
    return result


@router.put("", response_model=BudgetOut)
def upsert_budget(
    payload: BudgetUpsert,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetOut:
    cat = db.scalar(
        select(Category).where(
            Category.id == payload.category_id, Category.user_id == current_user.id
        )
    )
    if not cat:
        raise HTTPException(status_code=404, detail="카테고리를 찾을 수 없습니다.")

    existing = db.scalar(
        select(Budget).where(
            Budget.user_id == current_user.id,
            Budget.category_id == payload.category_id,
            Budget.month == payload.month,
        )
    )
    if existing:
        existing.amount = payload.amount
    else:
        existing = Budget(
            user_id=current_user.id,
            category_id=payload.category_id,
            month=payload.month,
            amount=payload.amount,
        )
        db.add(existing)

    db.commit()
    db.refresh(existing)
    all_for_month = list_budgets(month=payload.month, current_user=current_user, db=db)
    for item in all_for_month:
        if item.id == existing.id:
            return item
    raise HTTPException(status_code=500, detail="예산 저장 후 조회에 실패했습니다.")


@router.delete("/{budget_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(
    budget_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    b = db.scalar(
        select(Budget).where(Budget.id == budget_id, Budget.user_id == current_user.id)
    )
    if not b:
        raise HTTPException(status_code=404, detail="예산을 찾을 수 없습니다.")
    db.delete(b)
    db.commit()
