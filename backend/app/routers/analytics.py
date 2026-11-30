from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import AllocationItem, CashFlowResponse, NetWorthResponse
from app.services.analytics import (
    compute_allocation,
    compute_cash_flow,
    compute_net_worth,
)

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/net-worth", response_model=NetWorthResponse)
def get_net_worth(
    period: str = Query(default="1M", pattern="^(1M|3M|1Y|ALL)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NetWorthResponse:
    res = compute_net_worth(db, current_user.id, period=period)
    db.commit()
    return res


@router.get("/allocation", response_model=list[AllocationItem])
def get_allocation(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AllocationItem]:
    return compute_allocation(db, current_user.id)


@router.get("/cash-flow", response_model=CashFlowResponse)
def get_cash_flow(
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CashFlowResponse:
    return compute_cash_flow(db, current_user.id, month=month)
