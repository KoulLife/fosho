from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Account, Category, Transaction, TransactionKind, User
from app.schemas import TransactionCreate, TransactionOut
from app.services.accounting import apply_transaction_to_balances, record_daily_snapshot

router = APIRouter(prefix="/transactions", tags=["transactions"])


def _serialize_tx(
    tx: Transaction,
    acc_map: dict[str, Account],
    cat_map: dict[str, Category],
) -> TransactionOut:
    acc = acc_map.get(tx.account_id)
    cat = cat_map.get(tx.category_id) if tx.category_id else None
    return TransactionOut(
        id=tx.id,
        account_id=tx.account_id,
        account_name=acc.name if acc else "알 수 없음",
        counterparty_account_id=tx.counterparty_account_id,
        category_id=tx.category_id,
        category_name=cat.name if cat else None,
        category_color=cat.color if cat else None,
        kind=tx.kind,
        amount=tx.amount,
        currency=tx.currency,
        merchant=tx.merchant,
        memo=tx.memo,
        source=tx.source,
        occurred_at=tx.occurred_at,
    )


@router.get("", response_model=list[TransactionOut])
def list_transactions(
    account_id: str | None = Query(default=None),
    kind: str | None = Query(default=None),
    search: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[TransactionOut]:
    stmt = select(Transaction).where(Transaction.user_id == current_user.id)
    if account_id:
        stmt = stmt.where(Transaction.account_id == account_id)
    if kind:
        stmt = stmt.where(Transaction.kind == kind)
    if search:
        stmt = stmt.where(Transaction.merchant.ilike(f"%{search.strip()}%"))

    stmt = stmt.order_by(Transaction.occurred_at.desc(), Transaction.created_at.desc()).limit(limit)
    rows = list(db.scalars(stmt).all())

    acc_map = {
        a.id: a
        for a in db.scalars(select(Account).where(Account.user_id == current_user.id)).all()
    }
    cat_map = {
        c.id: c
        for c in db.scalars(select(Category).where(Category.user_id == current_user.id)).all()
    }
    return [_serialize_tx(tx, acc_map, cat_map) for tx in rows]


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionOut:
    acc = db.scalar(
        select(Account).where(Account.id == payload.account_id, Account.user_id == current_user.id)
    )
    if not acc:
        raise HTTPException(status_code=404, detail="출금/대상 계좌를 찾을 수 없습니다.")

    if payload.kind == TransactionKind.TRANSFER:
        if not payload.counterparty_account_id:
            raise HTTPException(status_code=422, detail="이체 시 받는 계좌를 선택해 주세요.")
        if payload.counterparty_account_id == payload.account_id:
            raise HTTPException(status_code=422, detail="같은 계좌로는 이체할 수 없습니다.")
        dest = db.scalar(
            select(Account).where(
                Account.id == payload.counterparty_account_id,
                Account.user_id == current_user.id,
            )
        )
        if not dest:
            raise HTTPException(status_code=404, detail="받는 계좌를 찾을 수 없습니다.")

    cat = None
    if payload.category_id:
        cat = db.scalar(
            select(Category).where(
                Category.id == payload.category_id, Category.user_id == current_user.id
            )
        )
        if not cat:
            raise HTTPException(status_code=404, detail="카테고리를 찾을 수 없습니다.")

    tx = Transaction(
        user_id=current_user.id,
        account_id=acc.id,
        counterparty_account_id=payload.counterparty_account_id,
        category_id=cat.id if cat else None,
        kind=payload.kind.value,
        amount=payload.amount,
        currency=payload.currency.upper(),
        merchant=payload.merchant.strip(),
        memo=payload.memo,
        source="manual",
        occurred_at=payload.occurred_at or datetime.now(timezone.utc),
    )
    db.add(tx)
    db.flush()
    apply_transaction_to_balances(db, tx)
    record_daily_snapshot(db, current_user.id)
    db.commit()
    db.refresh(tx)

    return _serialize_tx(tx, {acc.id: acc}, {cat.id: cat} if cat else {})


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(
    transaction_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    tx = db.scalar(
        select(Transaction).where(
            Transaction.id == transaction_id, Transaction.user_id == current_user.id
        )
    )
    if not tx:
        raise HTTPException(status_code=404, detail="거래를 찾을 수 없습니다.")

    apply_transaction_to_balances(db, tx, reverse=True)
    db.delete(tx)
    db.flush()
    record_daily_snapshot(db, current_user.id)
    db.commit()
