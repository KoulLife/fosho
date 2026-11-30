from datetime import datetime, timezone
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Account, Holding, User
from app.schemas import (
    AccountCreate,
    AccountOut,
    AccountUpdate,
    HoldingCreate,
    HoldingOut,
)
from app.services.accounting import (
    recalculate_account_from_holdings,
    record_daily_snapshot,
)
from app.services.market_sync import (
    fetch_upbit_price,
    fetch_usdkrw_rate,
    fetch_yahoo_price,
)

router = APIRouter(prefix="/accounts", tags=["accounts"])


def _serialize_holding(h: Holding) -> HoldingOut:
    market_value = (h.quantity * h.current_price).quantize(Decimal("0.01"))
    cost_basis = h.quantity * h.avg_cost
    return_pct = (
        round(float(((market_value - cost_basis) / cost_basis) * Decimal("100")), 2)
        if cost_basis > 0
        else 0.0
    )
    return HoldingOut(
        id=h.id,
        account_id=h.account_id,
        symbol=h.symbol,
        name=h.name,
        asset_class=h.asset_class,
        currency=h.currency,
        quantity=h.quantity,
        avg_cost=h.avg_cost,
        current_price=h.current_price,
        market_value=market_value,
        return_pct=return_pct,
        price_updated_at=h.price_updated_at,
    )


def _serialize_account(db: Session, acc: Account) -> AccountOut:
    holdings = list(
        db.scalars(select(Holding).where(Holding.account_id == acc.id)).all()
    )
    return_pct: float | None = None
    if holdings:
        total_cost = sum((h.quantity * h.avg_cost for h in holdings), Decimal("0"))
        total_val = sum((h.quantity * h.current_price for h in holdings), Decimal("0"))
        if total_cost > 0:
            return_pct = round(
                float(((total_val - total_cost) / total_cost) * Decimal("100")), 2
            )

    return AccountOut(
        id=acc.id,
        name=acc.name,
        institution=acc.institution,
        account_type=acc.account_type,
        currency=acc.currency,
        balance=acc.balance,
        interest_rate=acc.interest_rate,
        annual_limit=acc.annual_limit,
        memo=acc.memo,
        is_active=acc.is_active,
        is_liability=acc.is_liability,
        holdings_count=len(holdings),
        return_pct=return_pct,
    )


@router.get("", response_model=list[AccountOut])
def list_accounts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AccountOut]:
    accounts = list(
        db.scalars(
            select(Account)
            .where(Account.user_id == current_user.id)
            .order_by(Account.created_at.asc())
        ).all()
    )
    return [_serialize_account(db, a) for a in accounts]


@router.post("", response_model=AccountOut, status_code=status.HTTP_201_CREATED)
def create_account(
    payload: AccountCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AccountOut:
    acc = Account(
        user_id=current_user.id,
        name=payload.name.strip(),
        institution=payload.institution.strip() if payload.institution else None,
        account_type=payload.account_type.value,
        currency=payload.currency.upper(),
        balance=payload.balance,
        interest_rate=payload.interest_rate,
        annual_limit=payload.annual_limit,
        memo=payload.memo,
    )
    db.add(acc)
    db.flush()
    record_daily_snapshot(db, current_user.id)
    db.commit()
    db.refresh(acc)
    return _serialize_account(db, acc)


@router.patch("/{account_id}", response_model=AccountOut)
def update_account(
    account_id: str,
    payload: AccountUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AccountOut:
    acc = db.scalar(
        select(Account).where(Account.id == account_id, Account.user_id == current_user.id)
    )
    if not acc:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(acc, field, value)

    db.flush()
    record_daily_snapshot(db, current_user.id)
    db.commit()
    db.refresh(acc)
    return _serialize_account(db, acc)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    account_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    acc = db.scalar(
        select(Account).where(Account.id == account_id, Account.user_id == current_user.id)
    )
    if not acc:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")
    db.delete(acc)
    db.flush()
    record_daily_snapshot(db, current_user.id)
    db.commit()


# ---------- Holdings inside an account ----------
@router.get("/{account_id}/holdings", response_model=list[HoldingOut])
def list_holdings(
    account_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[HoldingOut]:
    acc = db.scalar(
        select(Account).where(Account.id == account_id, Account.user_id == current_user.id)
    )
    if not acc:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")
    holdings = list(
        db.scalars(
            select(Holding)
            .where(Holding.account_id == account_id, Holding.user_id == current_user.id)
            .order_by(Holding.created_at.asc())
        ).all()
    )
    return [_serialize_holding(h) for h in holdings]


@router.post(
    "/{account_id}/holdings",
    response_model=HoldingOut,
    status_code=status.HTTP_201_CREATED,
)
def add_holding(
    account_id: str,
    payload: HoldingCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HoldingOut:
    acc = db.scalar(
        select(Account).where(Account.id == account_id, Account.user_id == current_user.id)
    )
    if not acc:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")

    symbol_norm = payload.symbol.strip().upper()
    live_price: Decimal | None = payload.current_price
    price_updated_at: datetime | None = None

    if live_price is None:
        if payload.asset_class == "crypto":
            fetched = fetch_upbit_price(symbol_norm)
        else:
            sym_query = (
                f"{symbol_norm}.KS"
                if payload.asset_class == "kr_stock" and symbol_norm.isdigit() and len(symbol_norm) == 6
                else symbol_norm
            )
            fetched = fetch_yahoo_price(sym_query)
        if fetched is not None and fetched > 0:
            live_price = fetched
            price_updated_at = datetime.now(timezone.utc)
        else:
            live_price = payload.avg_cost

    h = Holding(
        user_id=current_user.id,
        account_id=acc.id,
        symbol=symbol_norm,
        name=payload.name.strip(),
        asset_class=payload.asset_class,
        currency=payload.currency.upper(),
        quantity=payload.quantity,
        avg_cost=payload.avg_cost,
        current_price=live_price,
        price_updated_at=price_updated_at,
    )
    db.add(h)
    db.flush()
    usdkrw = fetch_usdkrw_rate() if payload.currency.upper() == "USD" else Decimal("1380")
    recalculate_account_from_holdings(db, acc, usdkrw=usdkrw)
    record_daily_snapshot(db, current_user.id, usdkrw=usdkrw)
    db.commit()
    db.refresh(h)
    return _serialize_holding(h)


@router.delete("/{account_id}/holdings/{holding_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_holding(
    account_id: str,
    holding_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    acc = db.scalar(
        select(Account).where(Account.id == account_id, Account.user_id == current_user.id)
    )
    if not acc:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")
    h = db.scalar(
        select(Holding).where(
            Holding.id == holding_id,
            Holding.account_id == account_id,
            Holding.user_id == current_user.id,
        )
    )
    if not h:
        raise HTTPException(status_code=404, detail="보유 종목을 찾을 수 없습니다.")
    db.delete(h)
    db.flush()
    recalculate_account_from_holdings(db, acc)
    record_daily_snapshot(db, current_user.id)
    db.commit()
