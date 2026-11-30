from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field, PlainSerializer

from app.models import AccountType, CategoryKind, TransactionKind

# Serialize Decimal deterministically as string to prevent JS float precision loss
MoneyStr = Annotated[Decimal, PlainSerializer(lambda v: f"{v:.2f}", return_type=str)]
QtyStr = Annotated[Decimal, PlainSerializer(lambda v: f"{v:f}", return_type=str)]


# ---------- Auth ----------
class SignupRequest(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: EmailStr
    name: str
    webhook_token: str
    base_currency: str
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------- Accounts & Holdings ----------
class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    institution: str | None = Field(default=None, max_length=120)
    account_type: AccountType
    currency: str = Field(default="KRW", min_length=3, max_length=3)
    balance: Decimal = Field(default=Decimal("0"))
    interest_rate: Decimal | None = None
    annual_limit: Decimal | None = None
    memo: str | None = Field(default=None, max_length=255)


class AccountUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    institution: str | None = Field(default=None, max_length=120)
    balance: Decimal | None = None
    interest_rate: Decimal | None = None
    annual_limit: Decimal | None = None
    memo: str | None = Field(default=None, max_length=255)
    is_active: bool | None = None


class HoldingCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=120)
    asset_class: str = Field(default="kr_stock", max_length=24)
    currency: str = Field(default="KRW", min_length=3, max_length=3)
    quantity: Decimal = Field(gt=0)
    avg_cost: Decimal = Field(ge=0)
    current_price: Decimal | None = Field(default=None, ge=0)


class HoldingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    account_id: str
    symbol: str
    name: str
    asset_class: str
    currency: str
    quantity: QtyStr
    avg_cost: MoneyStr
    current_price: MoneyStr
    market_value: MoneyStr
    return_pct: float
    price_updated_at: datetime | None


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    institution: str | None
    account_type: str
    currency: str
    balance: MoneyStr
    interest_rate: Decimal | None
    annual_limit: MoneyStr | None
    memo: str | None
    is_active: bool
    is_liability: bool
    holdings_count: int = 0
    return_pct: float | None = None


# ---------- Categories ----------
class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    kind: CategoryKind = CategoryKind.EXPENSE
    color: str = Field(default="#3182F6", max_length=20)


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    kind: str
    color: str


# ---------- Transactions ----------
class TransactionCreate(BaseModel):
    account_id: str
    counterparty_account_id: str | None = None
    category_id: str | None = None
    kind: TransactionKind
    amount: Decimal = Field(gt=0)
    currency: str = Field(default="KRW", min_length=3, max_length=3)
    merchant: str = Field(min_length=1, max_length=160)
    memo: str | None = Field(default=None, max_length=255)
    occurred_at: datetime | None = None


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    account_id: str
    account_name: str
    counterparty_account_id: str | None
    category_id: str | None
    category_name: str | None
    category_color: str | None
    kind: str
    amount: MoneyStr
    currency: str
    merchant: str
    memo: str | None
    source: str
    occurred_at: datetime


# ---------- Budgets ----------
class BudgetUpsert(BaseModel):
    category_id: str
    month: str = Field(pattern=r"^\d{4}-\d{2}$")
    amount: Decimal = Field(gt=0)


class BudgetOut(BaseModel):
    id: str
    category_id: str
    category_name: str
    category_color: str
    month: str
    budget_amount: MoneyStr
    spent_amount: MoneyStr
    remaining_amount: MoneyStr
    usage_pct: float


# ---------- Analytics ----------
class NetWorthPoint(BaseModel):
    date: str
    total_assets: MoneyStr
    total_liabilities: MoneyStr
    net_worth: MoneyStr


class NetWorthResponse(BaseModel):
    current_assets: MoneyStr
    current_liabilities: MoneyStr
    current_net_worth: MoneyStr
    change_amount: MoneyStr
    change_pct: float
    points: list[NetWorthPoint]


class AllocationItem(BaseModel):
    key: str
    label: str
    amount: MoneyStr
    pct: float


class SankeyNode(BaseModel):
    name: str
    kind: str


class SankeyLink(BaseModel):
    source: str
    target: str
    value: MoneyStr


class CashFlowResponse(BaseModel):
    month: str
    total_income: MoneyStr
    total_expense: MoneyStr
    total_saved_invested: MoneyStr
    savings_rate_pct: float
    nodes: list[SankeyNode]
    links: list[SankeyLink]


# ---------- Ingest ----------
class WebhookIngestRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    account_id: str | None = None
    sender: str | None = None
    received_at: datetime | None = None


class WebhookIngestResponse(BaseModel):
    status: str  # imported / duplicate / failed
    message: str
    transaction_id: str | None = None


class FileUploadResponse(BaseModel):
    imported: int
    duplicates: int
    failed: int
    message: str


class PriceSyncResponse(BaseModel):
    updated_holdings: int
    usdkrw_rate: float
    message: str


class SecuritySearchItem(BaseModel):
    symbol: str
    name: str
    asset_class: str  # kr_stock / us_stock / etf / crypto
    currency: str     # KRW / USD
    exchange: str | None = None


class IngestLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    channel: str
    status: str
    summary: str
    created_at: datetime
