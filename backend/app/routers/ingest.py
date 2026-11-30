from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Account, IngestLog, User
from app.schemas import (
    FileUploadResponse,
    IngestLogOut,
    PriceSyncResponse,
    SecuritySearchItem,
    WebhookIngestRequest,
    WebhookIngestResponse,
)
from app.services.ingest_file import ingest_statement_file
from app.services.ingest_webhook import ingest_ios_webhook
from app.services.market_sync import search_securities, sync_user_holding_prices

router = APIRouter(prefix="/ingest", tags=["ingest"])


@router.post("/webhook", response_model=WebhookIngestResponse)
def ios_shortcut_webhook(
    payload: WebhookIngestRequest,
    x_webhook_token: str | None = Header(default=None, alias="X-Webhook-Token"),
    db: Session = Depends(get_db),
) -> WebhookIngestResponse:
    """Endpoint called directly from iOS Shortcuts automation using personal X-Webhook-Token."""
    if not x_webhook_token:
        raise HTTPException(status_code=401, detail="X-Webhook-Token 헤더가 필요합니다.")
    user = db.scalar(select(User).where(User.webhook_token == x_webhook_token))
    if not user:
        raise HTTPException(status_code=401, detail="유효하지 않은 Webhook 토큰입니다.")

    status_str, msg, tx_id = ingest_ios_webhook(
        db=db,
        user=user,
        text=payload.text,
        account_id=payload.account_id,
        received_at=payload.received_at,
    )
    return WebhookIngestResponse(status=status_str, message=msg, transaction_id=tx_id)


@router.post("/webhook/test", response_model=WebhookIngestResponse)
def test_webhook_authenticated(
    payload: WebhookIngestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WebhookIngestResponse:
    """Allow logged-in web user to test iOS SMS/Apple Pay parsing right from the UI."""
    status_str, msg, tx_id = ingest_ios_webhook(
        db=db,
        user=current_user,
        text=payload.text,
        account_id=payload.account_id,
        received_at=payload.received_at,
    )
    return WebhookIngestResponse(status=status_str, message=msg, transaction_id=tx_id)


@router.post("/upload", response_model=FileUploadResponse)
async def upload_statement(
    account_id: str = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileUploadResponse:
    acc = db.scalar(
        select(Account).where(Account.id == account_id, Account.user_id == current_user.id)
    )
    if not acc:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")

    content = await file.read()
    filename = file.filename or "statement.csv"
    imported, duplicates, failed = ingest_statement_file(
        db=db,
        user=current_user,
        account=acc,
        filename=filename,
        content=content,
    )
    return FileUploadResponse(
        imported=imported,
        duplicates=duplicates,
        failed=failed,
        message=f"{imported}건 등록, {duplicates}건 중복 무시, {failed}건 실패",
    )


@router.post("/sync-prices", response_model=PriceSyncResponse)
def sync_prices(
    log: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PriceSyncResponse:
    updated, usdkrw = sync_user_holding_prices(db, current_user.id, record_log=log)
    return PriceSyncResponse(
        updated_holdings=updated,
        usdkrw_rate=float(usdkrw),
        message=f"{updated}개 종목 시세 갱신 완료 (USD/KRW {usdkrw:,.1f}원)",
    )


@router.get("/search-securities", response_model=list[SecuritySearchItem])
def search_securities_endpoint(
    q: str = Query(min_length=1, max_length=60),
    asset_class: str | None = Query(default=None),
    _current_user: User = Depends(get_current_user),
) -> list[SecuritySearchItem]:
    items = search_securities(q, asset_class=asset_class)
    return [SecuritySearchItem(**it) for it in items]


@router.get("/logs", response_model=list[IngestLogOut])
def list_ingest_logs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[IngestLogOut]:
    rows = list(
        db.scalars(
            select(IngestLog)
            .where(IngestLog.user_id == current_user.id)
            .order_by(IngestLog.created_at.desc())
            .limit(30)
        ).all()
    )
    return [IngestLogOut.model_validate(r) for r in rows]
