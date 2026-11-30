export interface User {
  id: string;
  email: string;
  name: string;
  webhook_token: string;
  base_currency: string;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type AccountType =
  | "checking"
  | "parking"
  | "cash"
  | "isa"
  | "brokerage"
  | "crypto"
  | "credit_card"
  | "loan";

export interface Account {
  id: string;
  name: string;
  institution: string | null;
  account_type: AccountType;
  currency: "KRW" | "USD";
  balance: string;
  interest_rate: string | null;
  annual_limit: string | null;
  memo: string | null;
  is_active: boolean;
  is_liability: boolean;
  holdings_count: number;
  return_pct: number | null;
}

export interface Holding {
  id: string;
  account_id: string;
  symbol: string;
  name: string;
  asset_class: "kr_stock" | "us_stock" | "etf" | "crypto";
  currency: "KRW" | "USD";
  quantity: string;
  avg_cost: string;
  current_price: string;
  market_value: string;
  return_pct: number;
  price_updated_at: string | null;
}

export interface Category {
  id: string;
  name: string;
  kind: "expense" | "income" | "investment" | "savings";
  color: string;
}

export interface Transaction {
  id: string;
  account_id: string;
  account_name: string;
  counterparty_account_id: string | null;
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  kind: "expense" | "income" | "transfer";
  amount: string;
  currency: "KRW" | "USD";
  merchant: string;
  memo: string | null;
  source: string;
  occurred_at: string;
}

export interface Budget {
  id: string;
  category_id: string;
  category_name: string;
  category_color: string;
  month: string;
  budget_amount: string;
  spent_amount: string;
  remaining_amount: string;
  usage_pct: number;
}

export interface NetWorthPoint {
  date: string;
  total_assets: string;
  total_liabilities: string;
  net_worth: string;
}

export interface NetWorthResponse {
  current_assets: string;
  current_liabilities: string;
  current_net_worth: string;
  change_amount: string;
  change_pct: number;
  points: NetWorthPoint[];
}

export interface AllocationItem {
  key: string;
  label: string;
  amount: string;
  pct: number;
}

export interface CashFlowResponse {
  month: string;
  total_income: string;
  total_expense: string;
  total_saved_invested: string;
  savings_rate_pct: number;
  nodes: { name: string; kind: string }[];
  links: { source: string; target: string; value: string }[];
}

export interface IngestLog {
  id: string;
  channel: string;
  status: string;
  summary: string;
  created_at: string;
}

export interface SecuritySearchItem {
  symbol: string;
  name: string;
  asset_class: "kr_stock" | "us_stock" | "etf" | "crypto";
  currency: "KRW" | "USD";
  exchange: string | null;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const TOKEN_STORAGE_KEY = "fosho_access_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`/api/v1${path}`, { ...init, headers });
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail =
      (data && typeof data.detail === "string" && data.detail) ||
      `요청 실패 (${res.status})`;
    throw new ApiError(res.status, detail);
  }
  return data as T;
}

export const api = {
  // Auth
  signup: (body: { email: string; name: string; password: string }) =>
    request<AuthResponse>("/auth/signup", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  me: () => request<User>("/auth/me"),
  rotateWebhookToken: () =>
    request<User>("/auth/webhook-token/rotate", { method: "POST" }),

  // Accounts & Holdings
  listAccounts: () => request<Account[]>("/accounts"),
  createAccount: (body: {
    name: string;
    institution?: string;
    account_type: AccountType;
    currency: "KRW" | "USD";
    balance: string;
    interest_rate?: string;
    annual_limit?: string;
    memo?: string;
  }) =>
    request<Account>("/accounts", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateAccount: (id: string, body: { balance?: string; name?: string; memo?: string }) =>
    request<Account>(`/accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteAccount: (id: string) =>
    request<void>(`/accounts/${id}`, { method: "DELETE" }),
  listHoldings: (accountId: string) =>
    request<Holding[]>(`/accounts/${accountId}/holdings`),
  addHolding: (
    accountId: string,
    body: {
      symbol: string;
      name: string;
      asset_class: "kr_stock" | "us_stock" | "etf" | "crypto";
      currency: "KRW" | "USD";
      quantity: string;
      avg_cost: string;
      current_price?: string;
    }
  ) =>
    request<Holding>(`/accounts/${accountId}/holdings`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteHolding: (accountId: string, holdingId: string) =>
    request<void>(`/accounts/${accountId}/holdings/${holdingId}`, {
      method: "DELETE",
    }),

  // Categories
  listCategories: () => request<Category[]>("/categories"),

  // Transactions
  listTransactions: (params?: { search?: string; kind?: string; account_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.kind) qs.set("kind", params.kind);
    if (params?.account_id) qs.set("account_id", params.account_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<Transaction[]>(`/transactions${suffix}`);
  },
  createTransaction: (body: {
    account_id: string;
    counterparty_account_id?: string | null;
    category_id?: string | null;
    kind: "expense" | "income" | "transfer";
    amount: string;
    currency?: "KRW" | "USD";
    merchant: string;
    memo?: string;
    occurred_at?: string;
  }) =>
    request<Transaction>("/transactions", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteTransaction: (id: string) =>
    request<void>(`/transactions/${id}`, { method: "DELETE" }),

  // Budgets
  listBudgets: (month: string) => request<Budget[]>(`/budgets?month=${month}`),
  upsertBudget: (body: { category_id: string; month: string; amount: string }) =>
    request<Budget>("/budgets", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteBudget: (id: string) =>
    request<void>(`/budgets/${id}`, { method: "DELETE" }),

  // Analytics
  getNetWorth: (period: "1M" | "3M" | "1Y" | "ALL") =>
    request<NetWorthResponse>(`/analytics/net-worth?period=${period}`),
  getAllocation: () => request<AllocationItem[]>("/analytics/allocation"),
  getCashFlow: (month: string) =>
    request<CashFlowResponse>(`/analytics/cash-flow?month=${month}`),

  // Ingest
  testWebhook: (body: { text: string; account_id?: string | null }) =>
    request<{ status: string; message: string; transaction_id: string | null }>(
      "/ingest/webhook/test",
      { method: "POST", body: JSON.stringify(body) }
    ),
  uploadStatement: (accountId: string, file: File) => {
    const form = new FormData();
    form.append("account_id", accountId);
    form.append("file", file);
    return request<{
      imported: number;
      duplicates: number;
      failed: number;
      message: string;
    }>("/ingest/upload", { method: "POST", body: form });
  },
  syncPrices: (log = true) =>
    request<{ updated_holdings: number; usdkrw_rate: number; message: string }>(
      `/ingest/sync-prices?log=${log}`,
      { method: "POST" }
    ),
  searchSecurities: (q: string, assetClass?: string) => {
    const qs = new URLSearchParams({ q });
    if (assetClass) qs.set("asset_class", assetClass);
    return request<SecuritySearchItem[]>(`/ingest/search-securities?${qs.toString()}`);
  },
  listIngestLogs: () => request<IngestLog[]>("/ingest/logs"),
};
