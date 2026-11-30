from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal
import time

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Account, Holding, IngestLog
from app.services.accounting import (
    DEFAULT_USDKRW,
    recalculate_account_from_holdings,
    record_daily_snapshot,
)

# Built-in Korean-friendly popular tickers so Korean search ("구글", "삼성", "미국S&P") works instantly
POPULAR_SECURITIES: list[dict[str, str]] = [
    {"symbol": "005930.KS", "name": "삼성전자", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "삼성 삼전 samsung"},
    {"symbol": "000660.KS", "name": "SK하이닉스", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "하이닉스 hynix"},
    {"symbol": "035420.KS", "name": "NAVER", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "네이버"},
    {"symbol": "035720.KS", "name": "카카오", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "kakao"},
    {"symbol": "005380.KS", "name": "현대차", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "현대자동차 hyundai"},
    {"symbol": "360750.KS", "name": "TIGER 미국S&P500", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "타이거 sp500 s&p500"},
    {"symbol": "133690.KS", "name": "TIGER 미국나스닥100", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "타이거 나스닥 nasdaq"},
    {"symbol": "379800.KS", "name": "KODEX 미국S&P500TR", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "코덱스 sp500"},
    {"symbol": "069500.KS", "name": "KODEX 200", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "코덱스 코스피200"},
    {"symbol": "458730.KS", "name": "TIGER 미국배당다우존스", "asset_class": "kr_stock", "currency": "KRW", "exchange": "KOSPI", "aliases": "미배당 슈드 schd"},
    {"symbol": "GOOGL", "name": "알파벳 A (구글)", "asset_class": "us_stock", "currency": "USD", "exchange": "NASDAQ", "aliases": "구글 google alphabet"},
    {"symbol": "AAPL", "name": "애플 (Apple)", "asset_class": "us_stock", "currency": "USD", "exchange": "NASDAQ", "aliases": "애플 apple"},
    {"symbol": "NVDA", "name": "엔비디아 (NVIDIA)", "asset_class": "us_stock", "currency": "USD", "exchange": "NASDAQ", "aliases": "엔비디아 nvidia"},
    {"symbol": "MSFT", "name": "마이크로소프트 (Microsoft)", "asset_class": "us_stock", "currency": "USD", "exchange": "NASDAQ", "aliases": "마소 microsoft"},
    {"symbol": "TSLA", "name": "테슬라 (Tesla)", "asset_class": "us_stock", "currency": "USD", "exchange": "NASDAQ", "aliases": "테슬라 tesla"},
    {"symbol": "AMZN", "name": "아마존 (Amazon)", "asset_class": "us_stock", "currency": "USD", "exchange": "NASDAQ", "aliases": "아마존 amazon"},
    {"symbol": "META", "name": "메타 (Meta)", "asset_class": "us_stock", "currency": "USD", "exchange": "NASDAQ", "aliases": "메타 페이스북 facebook"},
    {"symbol": "QQQ", "name": "Invesco QQQ Trust", "asset_class": "us_stock", "currency": "USD", "exchange": "NASDAQ", "aliases": "나스닥100"},
    {"symbol": "VOO", "name": "Vanguard S&P 500 ETF", "asset_class": "us_stock", "currency": "USD", "exchange": "NYSE", "aliases": "sp500 s&p500"},
    {"symbol": "SCHD", "name": "Schwab US Dividend Equity ETF", "asset_class": "us_stock", "currency": "USD", "exchange": "NYSE", "aliases": "슈드 배당"},
]

_UPBIT_CACHE: tuple[float, list[dict[str, str]]] = (0.0, [])


def _get_upbit_krw_markets() -> list[dict[str, str]]:
    global _UPBIT_CACHE
    ts, cached = _UPBIT_CACHE
    if cached and (time.time() - ts) < 3600:
        return cached
    try:
        resp = httpx.get("https://api.upbit.com/v1/market/all", timeout=5.0)
        resp.raise_for_status()
        markets = [
            {
                "symbol": m["market"],
                "name": m["korean_name"],
                "english_name": m.get("english_name", ""),
                "asset_class": "crypto",
                "currency": "KRW",
                "exchange": "UPBIT",
            }
            for m in resp.json()
            if str(m.get("market", "")).startswith("KRW-")
        ]
        _UPBIT_CACHE = (time.time(), markets)
        return markets
    except Exception:
        return cached


def search_securities(query: str, asset_class: str | None = None) -> list[dict[str, str | None]]:
    q = query.strip()
    if not q:
        return []
    q_low = q.lower()
    results: list[dict[str, str | None]] = []
    seen: set[str] = set()

    def push(item: dict[str, str | None]) -> None:
        sym = str(item["symbol"])
        if sym in seen:
            return
        seen.add(sym)
        results.append(item)

    # 1) Crypto via Upbit KRW market list
    if asset_class in (None, "", "crypto"):
        for m in _get_upbit_krw_markets():
            hay = f"{m['symbol']} {m['name']} {m['english_name']}".lower()
            if q_low in hay:
                push(
                    {
                        "symbol": m["symbol"],
                        "name": m["name"],
                        "asset_class": "crypto",
                        "currency": "KRW",
                        "exchange": "UPBIT",
                    }
                )
                if len(results) >= 8:
                    return results

    # 2) Built-in Korean-friendly popular stocks/ETFs
    for item in POPULAR_SECURITIES:
        if asset_class and asset_class != item["asset_class"]:
            continue
        hay = f"{item['symbol']} {item['name']} {item['aliases']}".lower()
        if q_low in hay:
            push(
                {
                    "symbol": item["symbol"],
                    "name": item["name"],
                    "asset_class": item["asset_class"],
                    "currency": item["currency"],
                    "exchange": item["exchange"],
                }
            )

    # 3) Live Yahoo Finance search for any US/KR stock or ETF
    if asset_class != "crypto" and len(results) < 8:
        try:
            resp = httpx.get(
                "https://query1.finance.yahoo.com/v1/finance/search",
                params={"q": q, "quotesCount": 10, "newsCount": 0},
                headers={"User-Agent": "Mozilla/5.0"},
                timeout=4.5,
            )
            resp.raise_for_status()
            for quote in resp.json().get("quotes", []):
                sym = str(quote.get("symbol") or "").strip()
                qtype = str(quote.get("quoteType") or "").upper()
                if not sym or qtype not in ("EQUITY", "ETF", "MUTUALFUND"):
                    continue
                is_kr = sym.endswith(".KS") or sym.endswith(".KQ")
                cls = "kr_stock" if is_kr else "us_stock"
                if asset_class == "kr_stock" and not is_kr:
                    continue
                if asset_class == "us_stock" and is_kr:
                    continue
                name = str(quote.get("shortname") or quote.get("longname") or sym)
                exch = str(quote.get("exchDisp") or quote.get("exchange") or "")
                push(
                    {
                        "symbol": sym,
                        "name": name,
                        "asset_class": cls,
                        "currency": "KRW" if is_kr else "USD",
                        "exchange": exch or None,
                    }
                )
                if len(results) >= 8:
                    break
        except Exception:
            pass

    return results[:8]


def fetch_usdkrw_rate() -> Decimal:
    # 1) Yahoo Finance KRW=X / USDKRW=X
    for ticker in ("KRW=X", "USDKRW=X"):
        try:
            resp = httpx.get(
                f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker}",
                params={"interval": "1d", "range": "1d"},
                headers={"User-Agent": "Mozilla/5.0"},
                timeout=6.0,
            )
            resp.raise_for_status()
            meta = resp.json()["chart"]["result"][0]["meta"]
            price = meta.get("regularMarketPrice")
            if price and float(price) > 500:
                return Decimal(str(price)).quantize(Decimal("0.01"))
        except Exception:
            continue

    # 2) Free open.er-api.com fallback
    try:
        resp = httpx.get("https://open.er-api.com/v6/latest/USD", timeout=6.0)
        resp.raise_for_status()
        krw = resp.json().get("rates", {}).get("KRW")
        if krw and float(krw) > 500:
            return Decimal(str(krw)).quantize(Decimal("0.01"))
    except Exception:
        pass

    return DEFAULT_USDKRW


def fetch_upbit_price(market: str) -> Decimal | None:
    """e.g., market='KRW-BTC' or 'BTC' -> normalized to 'KRW-BTC'."""
    norm = market.upper() if "-" in market else f"KRW-{market.upper()}"
    try:
        resp = httpx.get(
            "https://api.upbit.com/v1/ticker",
            params={"markets": norm},
            timeout=5.0,
        )
        resp.raise_for_status()
        data = resp.json()
        if data and "trade_price" in data[0]:
            return Decimal(str(data[0]["trade_price"]))
    except Exception:
        pass
    return None


def fetch_yahoo_price(symbol: str) -> Decimal | None:
    """Supports KR stocks (e.g. 005930.KS) and US stocks (e.g. NVDA, QQQ), including pre/post-market."""
    try:
        resp = httpx.get(
            f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}",
            params={"interval": "1m", "range": "1d", "includePrePost": "true"},
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=6.0,
        )
        resp.raise_for_status()
        result = resp.json()["chart"]["result"][0]
        meta = result.get("meta", {})
        # Prefer Yahoo's live fulldayPrice (includes pre/post-market when active)
        fullday = meta.get("fulldayPrice")
        if fullday is not None and float(fullday) > 0:
            return Decimal(str(fullday)).quantize(Decimal("0.0001"))

        # Next prefer latest extended-hours non-null 1m close price
        closes = (
            result.get("indicators", {})
            .get("quote", [{}])[0]
            .get("close", [])
        )
        for c in reversed(closes):
            if c is not None and float(c) > 0:
                return Decimal(str(c)).quantize(Decimal("0.0001"))

        price = meta.get("regularMarketPrice")
        if price is not None:
            return Decimal(str(price)).quantize(Decimal("0.0001"))
    except Exception:
        pass
    return None


def _fetch_single_holding_price(h: Holding) -> tuple[str, Decimal | None]:
    if h.asset_class == "crypto":
        return h.id, fetch_upbit_price(h.symbol)
    symbol = h.symbol
    if h.asset_class == "kr_stock" and symbol.isdigit() and len(symbol) == 6:
        symbol = f"{symbol}.KS"
    return h.id, fetch_yahoo_price(symbol)


def sync_user_holding_prices(
    db: Session,
    user_id: str,
    record_log: bool = True,
) -> tuple[int, Decimal]:
    holdings = list(
        db.scalars(select(Holding).where(Holding.user_id == user_id)).all()
    )
    if not holdings:
        usdkrw = fetch_usdkrw_rate()
        return 0, usdkrw

    with ThreadPoolExecutor(max_workers=8) as pool:
        fx_future = pool.submit(fetch_usdkrw_rate)
        price_futures = [pool.submit(_fetch_single_holding_price, h) for h in holdings]
        usdkrw = fx_future.result()
        price_by_id = dict(f.result() for f in price_futures)

    updated = 0
    touched_account_ids: set[str] = set()
    now = datetime.now(timezone.utc)

    for h in holdings:
        price = price_by_id.get(h.id)
        if price is not None and price > 0:
            h.current_price = price
            h.price_updated_at = now
            touched_account_ids.add(h.account_id)
            updated += 1

    for acc_id in touched_account_ids:
        acc = db.get(Account, acc_id)
        if acc:
            recalculate_account_from_holdings(db, acc, usdkrw)

    record_daily_snapshot(db, user_id, usdkrw=usdkrw)
    if record_log:
        db.add(
            IngestLog(
                user_id=user_id,
                channel="price_sync",
                status="imported" if updated > 0 else "partial",
                summary=f"보유 종목 {updated}건 시세 갱신 (USD/KRW {usdkrw:,.1f})",
            )
        )
    db.commit()
    return updated, usdkrw
