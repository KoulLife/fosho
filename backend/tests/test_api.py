from fastapi.testclient import TestClient


def _signup_and_headers(client: TestClient, email: str = "me@fosho.kr") -> tuple[dict[str, str], dict]:
    res = client.post(
        "/api/v1/auth/signup",
        json={"email": email, "name": "테스터", "password": "Password123!"},
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return {"Authorization": f"Bearer {body['access_token']}"}, body["user"]


def test_full_personal_finance_flow(client: TestClient):
    headers, user = _signup_and_headers(client)

    # Login works
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "me@fosho.kr", "password": "Password123!"},
    )
    assert login_res.status_code == 200

    # Default Korean categories seeded
    cats = client.get("/api/v1/categories", headers=headers).json()
    cat_by_name = {c["name"]: c["id"] for c in cats}
    assert "식비" in cat_by_name
    assert "급여" in cat_by_name

    # Create accounts: Checking, Parking, ISA, Crypto
    checking = client.post(
        "/api/v1/accounts",
        headers=headers,
        json={"name": "카카오뱅크 입출금", "account_type": "checking", "balance": "3000000"},
    ).json()
    isa = client.post(
        "/api/v1/accounts",
        headers=headers,
        json={"name": "한국투자 ISA", "account_type": "isa", "balance": "0", "annual_limit": "20000000"},
    ).json()

    # Add holding to ISA -> updates ISA balance automatically
    holding = client.post(
        f"/api/v1/accounts/{isa['id']}/holdings",
        headers=headers,
        json={
            "symbol": "005930.KS",
            "name": "삼성전자",
            "asset_class": "kr_stock",
            "currency": "KRW",
            "quantity": "10",
            "avg_cost": "70000",
            "current_price": "75000",
        },
    ).json()
    assert holding["market_value"] == "750000.00"

    # Income, Expense, and Transfer to ISA
    assert (
        client.post(
            "/api/v1/transactions",
            headers=headers,
            json={
                "account_id": checking["id"],
                "category_id": cat_by_name["급여"],
                "kind": "income",
                "amount": "4000000",
                "merchant": "회사 급여",
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/transactions",
            headers=headers,
            json={
                "account_id": checking["id"],
                "category_id": cat_by_name["식비"],
                "kind": "expense",
                "amount": "15000",
                "merchant": "김밥천국",
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/transactions",
            headers=headers,
            json={
                "account_id": checking["id"],
                "counterparty_account_id": isa["id"],
                "kind": "transfer",
                "amount": "1000000",
                "merchant": "ISA 적립 이체",
            },
        ).status_code
        == 201
    )

    # Budget upsert & progress check
    from datetime import datetime, timezone

    month = datetime.now(timezone.utc).strftime("%Y-%m")
    budget = client.put(
        "/api/v1/budgets",
        headers=headers,
        json={"category_id": cat_by_name["식비"], "month": month, "amount": "500000"},
    ).json()
    assert budget["spent_amount"] == "15000.00"

    # Analytics: Net worth, Allocation, Cash Flow Sankey
    nw = client.get("/api/v1/analytics/net-worth?period=1M", headers=headers).json()
    assert float(nw["current_net_worth"]) > 0
    alloc = client.get("/api/v1/analytics/allocation", headers=headers).json()
    assert len(alloc) >= 2
    cf = client.get(f"/api/v1/analytics/cash-flow?month={month}", headers=headers).json()
    assert cf["total_income"] == "4000000.00"
    assert len(cf["links"]) >= 2

    # iOS Webhook ingest + deduplication
    sms = "[Web발신] 신한카드승인 홍*동 5,800원 일시불 11/30 14:20 스타벅스강남점"
    wh1 = client.post(
        "/api/v1/ingest/webhook",
        headers={"X-Webhook-Token": user["webhook_token"]},
        json={"text": sms, "account_id": checking["id"]},
    ).json()
    assert wh1["status"] == "imported"

    wh2 = client.post(
        "/api/v1/ingest/webhook",
        headers={"X-Webhook-Token": user["webhook_token"]},
        json={"text": sms, "account_id": checking["id"]},
    ).json()
    assert wh2["status"] == "duplicate"

    # Korean CP949 CSV upload
    csv_text = "거래일시,가맹점,출금,입금,메모\n2026-11-29 12:00,쿠팡 로켓배송,29800,0,생활용품\n"
    up = client.post(
        "/api/v1/ingest/upload",
        headers=headers,
        data={"account_id": checking["id"]},
        files={"file": ("shinhan.csv", csv_text.encode("cp949"), "text/csv")},
    ).json()
    assert up["imported"] == 1
    assert up["duplicates"] == 0
