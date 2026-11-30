from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

from openpyxl import load_workbook
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Account, Category, IngestLog, Transaction, TransactionKind, User
from app.services.accounting import apply_transaction_to_balances, record_daily_snapshot
from app.services.ingest_webhook import build_fingerprint, guess_category_name

DATE_COLS = ("날짜", "거래일시", "거래일", "이용일", "date", "occurred_at")
MERCHANT_COLS = ("가맹점", "적요", "내용", "거래처", "이용가맹점", "merchant", "description")
AMOUNT_COLS = ("금액", "이용금액", "거래금액", "amount")
OUT_COLS = ("출금", "출금액", "지출")
IN_COLS = ("입금", "입금액", "수입")
MEMO_COLS = ("메모", "비고", "memo")


def _decode_csv_bytes(data: bytes) -> str:
    for enc in ("utf-8-sig", "utf-8", "cp949", "euc-kr"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def _parse_date(val: object) -> datetime:
    if isinstance(val, datetime):
        return val if val.tzinfo else val.replace(tzinfo=timezone.utc)
    text = str(val or "").strip()
    for fmt in (
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%Y-%m-%d",
        "%Y.%m.%d %H:%M:%S",
        "%Y.%m.%d",
        "%Y/%m/%d",
    ):
        try:
            return datetime.strptime(text, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return datetime.now(timezone.utc)


def _parse_decimal(val: object) -> Decimal | None:
    if val is None:
        return None
    text = str(val).strip().replace(",", "").replace("원", "").replace(" ", "")
    if not text or text == "-":
        return None
    try:
        return Decimal(text)
    except InvalidOperation:
        return None


def _find_col(headers: list[str], candidates: tuple[str, ...]) -> int | None:
    lowered = [h.strip().lower() for h in headers]
    for idx, h in enumerate(lowered):
        for cand in candidates:
            if cand.lower() in h:
                return idx
    return None


def _extract_rows(filename: str, content: bytes) -> tuple[list[str], list[list[object]]]:
    lower = filename.lower()
    if lower.endswith(".xlsx"):
        wb = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        ws = wb.active
        all_rows = [list(r) for r in ws.iter_rows(values_only=True) if any(r)]
        if not all_rows:
            return [], []
        headers = [str(c or "").strip() for c in all_rows[0]]
        return headers, all_rows[1:]

    text = _decode_csv_bytes(content)
    reader = list(csv.reader(io.StringIO(text)))
    non_empty = [r for r in reader if any(cell.strip() for cell in r)]
    if not non_empty:
        return [], []
    return non_empty[0], non_empty[1:]


def ingest_statement_file(
    db: Session,
    user: User,
    account: Account,
    filename: str,
    content: bytes,
) -> tuple[int, int, int]:
    headers, rows = _extract_rows(filename, content)
    if not headers or not rows:
        return 0, 0, 0

    date_i = _find_col(headers, DATE_COLS)
    merch_i = _find_col(headers, MERCHANT_COLS)
    amt_i = _find_col(headers, AMOUNT_COLS)
    out_i = _find_col(headers, OUT_COLS)
    in_i = _find_col(headers, IN_COLS)
    memo_i = _find_col(headers, MEMO_COLS)

    cat_by_name = {
        c.name: c.id
        for c in db.scalars(select(Category).where(Category.user_id == user.id)).all()
    }

    imported = 0
    duplicates = 0
    failed = 0

    for row in rows:
        try:
            def cell(idx: int | None) -> object:
                if idx is None or idx >= len(row):
                    return None
                return row[idx]

            occurred_at = _parse_date(cell(date_i))
            merchant = str(cell(merch_i) or "").strip() or "명세서 거래"
            memo = str(cell(memo_i) or "").strip() or f"파일 가져오기 ({filename})"

            kind = TransactionKind.EXPENSE.value
            amount: Decimal | None = None

            if out_i is not None or in_i is not None:
                out_val = _parse_decimal(cell(out_i)) or Decimal("0")
                in_val = _parse_decimal(cell(in_i)) or Decimal("0")
                if in_val > 0:
                    kind = TransactionKind.INCOME.value
                    amount = abs(in_val)
                elif out_val != 0:
                    kind = TransactionKind.EXPENSE.value
                    amount = abs(out_val)
            elif amt_i is not None:
                raw_amt = _parse_decimal(cell(amt_i))
                if raw_amt is not None and raw_amt != 0:
                    if raw_amt > 0:
                        # Bank/card CSVs often list positive expenses; check sign conventions
                        kind = TransactionKind.EXPENSE.value
                        amount = raw_amt
                    else:
                        kind = TransactionKind.EXPENSE.value
                        amount = abs(raw_amt)

            if amount is None or amount <= 0:
                failed += 1
                continue

            fp = build_fingerprint(user.id, occurred_at, amount, merchant)
            exists = db.scalar(
                select(Transaction.id).where(
                    Transaction.user_id == user.id,
                    Transaction.fingerprint == fp,
                )
            )
            if exists:
                duplicates += 1
                continue

            suggested = guess_category_name(merchant, kind)
            tx = Transaction(
                user_id=user.id,
                account_id=account.id,
                category_id=cat_by_name.get(suggested) if suggested else None,
                kind=kind,
                amount=amount,
                currency=account.currency,
                merchant=merchant[:160],
                memo=memo[:255],
                source="file_upload",
                fingerprint=fp,
                occurred_at=occurred_at,
            )
            db.add(tx)
            db.flush()
            apply_transaction_to_balances(db, tx)
            imported += 1
        except Exception:
            failed += 1

    if imported > 0:
        record_daily_snapshot(db, user.id)

    db.add(
        IngestLog(
            user_id=user.id,
            channel="file_upload",
            status="imported" if imported > 0 else ("duplicate" if duplicates > 0 else "failed"),
            summary=f"{filename}: {imported}건 등록, {duplicates}건 중복, {failed}건 실패",
        )
    )
    db.commit()
    return imported, duplicates, failed
