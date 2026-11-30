from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    Account,
    Category,
    IngestLog,
    Transaction,
    TransactionKind,
    User,
)
from app.services.accounting import apply_transaction_to_balances, record_daily_snapshot

AMOUNT_RE = re.compile(r"([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)\s*원")

INCOME_KEYWORDS = ("입금", "급여", "월급", "이자", "배당", "환급", "취소")

CATEGORY_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("카페·간식", ("스타벅스", "투썸", "메가커피", "컴포즈", "이디야", "카페", "베이커리", "빵")),
    ("식비", ("배달의민족", "배민", "쿠팡이츠", "요기요", "식당", "김밥", "국밥", "치킨", "버거", "맥도날드", "편의점", "GS25", "CU", "세븐일레븐")),
    ("교통·차량", ("티머니", "지하철", "버스", "카카오T", "택시", "주유", "하이패스", "코레일", "SRT")),
    ("생활·쇼핑", ("쿠팡", "네이버페이", "다이소", "올리브영", "무신사", "이마트", "홈플러스", "롯데마트", "마켓컬리")),
    ("주거·공과금", ("관리비", "월세", "한국전력", "가스", "수도", "KT", "SKT", "LG U+", "통신")),
    ("의료·건강", ("병원", "약국", "의원", "치과", "헬스")),
    ("문화·구독", ("넷플릭스", "유튜브", "스포티파이", "애플", "CGV", "메가박스", "교보문고")),
    ("급여", ("급여", "월급", "상여")),
    ("이자·배당", ("이자", "배당")),
]


@dataclass
class ParsedNotification:
    amount: Decimal
    kind: str
    merchant: str
    suggested_category: str | None


def guess_category_name(text: str, kind: str) -> str | None:
    upper = text.upper()
    for cat_name, keywords in CATEGORY_KEYWORDS:
        for kw in keywords:
            if kw.upper() in upper:
                if kind == TransactionKind.INCOME.value and cat_name not in ("급여", "이자·배당"):
                    continue
                return cat_name
    return None


def parse_korean_notification(text: str) -> ParsedNotification | None:
    cleaned = " ".join(text.strip().split())
    match = AMOUNT_RE.search(cleaned)
    if not match:
        return None

    amount = Decimal(match.group(1).replace(",", ""))
    if amount <= 0:
        return None

    kind = (
        TransactionKind.INCOME.value
        if any(kw in cleaned for kw in INCOME_KEYWORDS)
        else TransactionKind.EXPENSE.value
    )

    # Try to extract merchant: strip [Web발신], card/bank prefixes, amount, dates
    merchant_candidate = re.sub(r"\[[^\]]+\]", " ", cleaned)
    merchant_candidate = AMOUNT_RE.sub(" ", merchant_candidate)
    merchant_candidate = re.sub(r"\d{1,2}/\d{1,2}\s+\d{1,2}:\d{2}", " ", merchant_candidate)
    merchant_candidate = re.sub(
        r"(승인|일시불|할부|체크|신용|결제|출금|입금|잔액\s*[0-9,]+원?|누적\s*[0-9,]+원?|님|사용)",
        " ",
        merchant_candidate,
    )
    tokens = [t for t in merchant_candidate.split() if len(t) >= 2]
    merchant = " ".join(tokens[-2:]) if tokens else "자동수집 거래"
    merchant = merchant[:120]

    suggested_cat = guess_category_name(cleaned, kind)
    return ParsedNotification(
        amount=amount,
        kind=kind,
        merchant=merchant,
        suggested_category=suggested_cat,
    )


def build_fingerprint(user_id: str, occurred_at: datetime, amount: Decimal, merchant: str) -> str:
    minute_bucket = occurred_at.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M")
    raw = f"{user_id}|{minute_bucket}|{amount:.2f}|{merchant.strip().lower()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def ingest_ios_webhook(
    db: Session,
    user: User,
    text: str,
    account_id: str | None = None,
    received_at: datetime | None = None,
) -> tuple[str, str, str | None]:
    occurred_at = received_at or datetime.now(timezone.utc)
    parsed = parse_korean_notification(text)

    if not parsed:
        db.add(
            IngestLog(
                user_id=user.id,
                channel="ios_webhook",
                status="failed",
                summary="금액을 인식하지 못했습니다.",
                raw_payload=text[:1500],
            )
        )
        db.commit()
        return ("failed", "메시지에서 원화 금액(예: 12,500원)을 찾지 못했습니다.", None)

    account = None
    if account_id:
        account = db.scalar(
            select(Account).where(Account.id == account_id, Account.user_id == user.id)
        )
    if not account:
        account = db.scalar(
            select(Account)
            .where(Account.user_id == user.id, Account.is_active.is_(True))
            .order_by(Account.created_at.asc())
        )
    if not account:
        db.add(
            IngestLog(
                user_id=user.id,
                channel="ios_webhook",
                status="failed",
                summary="연결할 활성 계좌가 없습니다.",
                raw_payload=text[:1500],
            )
        )
        db.commit()
        return ("failed", "먼저 계좌를 1개 이상 등록해 주세요.", None)

    fp = build_fingerprint(user.id, occurred_at, parsed.amount, parsed.merchant)
    dup = db.scalar(
        select(Transaction).where(
            Transaction.user_id == user.id,
            Transaction.fingerprint == fp,
        )
    )
    if dup:
        db.add(
            IngestLog(
                user_id=user.id,
                channel="ios_webhook",
                status="duplicate",
                summary=f"중복 무시: {parsed.merchant} ({parsed.amount:,.0f}원)",
                raw_payload=text[:1500],
            )
        )
        db.commit()
        return ("duplicate", "이미 수집된 동일한 거래입니다.", dup.id)

    category_id = None
    if parsed.suggested_category:
        cat = db.scalar(
            select(Category).where(
                Category.user_id == user.id,
                Category.name == parsed.suggested_category,
            )
        )
        if cat:
            category_id = cat.id

    tx = Transaction(
        user_id=user.id,
        account_id=account.id,
        category_id=category_id,
        kind=parsed.kind,
        amount=parsed.amount,
        currency="KRW",
        merchant=parsed.merchant,
        memo="iOS 단축어 자동수집",
        source="ios_webhook",
        fingerprint=fp,
        occurred_at=occurred_at,
    )
    db.add(tx)
    db.flush()
    apply_transaction_to_balances(db, tx)
    record_daily_snapshot(db, user.id)

    db.add(
        IngestLog(
            user_id=user.id,
            channel="ios_webhook",
            status="imported",
            summary=f"{parsed.merchant} {parsed.amount:,.0f}원 ({parsed.kind})",
            raw_payload=text[:1500],
        )
    )
    db.commit()
    return ("imported", f"'{parsed.merchant}' {parsed.amount:,.0f}원 자동 등록 완료", tx.id)
