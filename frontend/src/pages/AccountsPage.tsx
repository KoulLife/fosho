import { type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import {
  type Account,
  type AccountType,
  type SecuritySearchItem,
  ApiError,
  api,
} from "@/lib/api";
import {
  Amount,
  Badge,
  Button,
  Card,
  CardTitle,
  Input,
  ListRow,
  Sheet,
} from "@/components/ds";
import { ACCOUNT_TYPE_META } from "@/pages/DashboardPage";
import { formatMoney, formatPercent } from "@/lib/format";

export function AccountsPage() {
  const qc = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [liveInfo, setLiveInfo] = useState<{ usdkrw: number; updatedAt: string } | null>(null);

  // New account form
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("parking");
  const [currency, setCurrency] = useState<"KRW" | "USD">("KRW");
  const [balance, setBalance] = useState("0");
  const [memo, setMemo] = useState("");

  // New holding form
  const [symbol, setSymbol] = useState("");
  const [holdingName, setHoldingName] = useState("");
  const [assetClass, setAssetClass] = useState<"kr_stock" | "us_stock" | "etf" | "crypto">("kr_stock");
  const [qty, setQty] = useState("");
  const [avgCost, setAvgCost] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    const q = symbol.trim();
    if (!q) {
      setDebouncedQuery("");
      return;
    }
    const timer = setTimeout(() => setDebouncedQuery(q), 200);
    return () => clearTimeout(timer);
  }, [symbol]);

  const { data: searchResults = [], isFetching: searching } = useQuery({
    queryKey: ["security-search", debouncedQuery, assetClass],
    queryFn: () => api.searchSecurities(debouncedQuery, assetClass),
    enabled: dropdownOpen && debouncedQuery.length >= 1,
    staleTime: 60_000,
  });

  function handleSelectSecurity(item: SecuritySearchItem) {
    setSymbol(item.symbol);
    setHoldingName(item.name);
    setDropdownOpen(false);
  }

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: api.listAccounts,
  });

  const { data: holdings = [] } = useQuery({
    queryKey: ["holdings", selectedAccount?.id],
    queryFn: () => api.listHoldings(selectedAccount!.id),
    enabled: Boolean(selectedAccount),
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["accounts"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
    qc.invalidateQueries({ queryKey: ["holdings"] });
  };

  const createAcc = useMutation({
    mutationFn: () =>
      api.createAccount({
        name: name.trim(),
        institution: institution.trim() || undefined,
        account_type: accountType,
        currency,
        balance: balance || "0",
        memo: memo.trim() || undefined,
      }),
    onSuccess: () => {
      invalidateAll();
      setAddOpen(false);
      setName("");
      setInstitution("");
      setBalance("0");
      setMemo("");
    },
  });

  const deleteAcc = useMutation({
    mutationFn: (id: string) => api.deleteAccount(id),
    onSuccess: () => {
      setSelectedAccount(null);
      invalidateAll();
    },
  });

  const addHolding = useMutation({
    mutationFn: () =>
      api.addHolding(selectedAccount!.id, {
        symbol: symbol.trim(),
        name: holdingName.trim(),
        asset_class: assetClass,
        currency: assetClass === "us_stock" ? "USD" : "KRW",
        quantity: qty,
        avg_cost: avgCost,
      }),
    onSuccess: () => {
      invalidateAll();
      setSymbol("");
      setHoldingName("");
      setQty("");
      setAvgCost("");
    },
  });

  const deleteHolding = useMutation({
    mutationFn: (holdingId: string) =>
      api.deleteHolding(selectedAccount!.id, holdingId),
    onSuccess: invalidateAll,
  });

  const syncPrices = useMutation({
    mutationFn: (log: boolean = true) => api.syncPrices(log),
    onSuccess: (res, log) => {
      const nowStr = new Date().toLocaleTimeString("ko-KR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setLiveInfo({ usdkrw: res.usdkrw_rate, updatedAt: nowStr });
      if (log) setSyncMsg(res.message);
      invalidateAll();
    },
    onError: (err, log) => {
      if (log) setSyncMsg(err instanceof ApiError ? err.message : "시세 갱신 실패");
    },
  });

  // Live stock-app style auto-refresh every 30s while tab is visible
  const hasHoldings = accounts.some((a) => a.holdings_count > 0);
  useEffect(() => {
    if (!liveEnabled || !hasHoldings) return;

    const tick = () => {
      if (document.visibilityState === "visible" && !syncPrices.isPending) {
        syncPrices.mutate(false);
      }
    };

    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveEnabled, hasHoldings]);

  function handleCreateAcc(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    createAcc.mutate();
  }

  function handleAddHolding(e: FormEvent) {
    e.preventDefault();
    if (!symbol.trim() || !holdingName.trim() || !qty || !avgCost) return;
    addHolding.mutate();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em]">내 자산 · 계좌</h1>
          <div className="flex items-center gap-2 flex-wrap mt-0.5">
            {hasHoldings && (
              <button
                type="button"
                onClick={() => setLiveEnabled((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-secondary hover:text-primary cursor-pointer"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    liveEnabled ? "bg-positive animate-pulse" : "bg-tertiary"
                  }`}
                />
                {liveEnabled ? "실시간 자동갱신 (30초)" : "실시간 일시정지"}
              </button>
            )}
            {liveInfo && (
              <span className="text-[12px] text-tertiary tabular-nums">
                · 1 USD = {liveInfo.usdkrw.toLocaleString()}원 · {liveInfo.updatedAt}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={syncPrices.isPending}
            onClick={() => syncPrices.mutate(true)}
          >
            <RefreshCw className="h-4 w-4" />
            시세 갱신
          </Button>
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            계좌 추가
          </Button>
        </div>
      </div>

      {syncMsg && (
        <div className="rounded-[14px] bg-brand-soft px-4 py-3 text-[13px] font-semibold text-brand">
          {syncMsg}
        </div>
      )}

      <Card>
        {accounts.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-[15px] font-medium text-secondary mb-2">
              아직 등록된 계좌가 없습니다
            </p>
            <p className="text-[13px] text-tertiary mb-4">
              파킹통장, 중개형 ISA, 미국주식 계좌, 업비트 등을 추가해 보세요.
            </p>
            <Button onClick={() => setAddOpen(true)}>첫 계좌 추가하기</Button>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-border-subtle/60">
            {accounts.map((acc) => {
              const meta = ACCOUNT_TYPE_META[acc.account_type];
              const Icon = meta.icon;
              return (
                <ListRow
                  key={acc.id}
                  leading={<Icon className="h-5 w-5 text-brand" />}
                  title={
                    <>
                      <span className="truncate">{acc.name}</span>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </>
                  }
                  subtitle={
                    acc.memo ||
                    acc.institution ||
                    (acc.holdings_count > 0 ? `보유 종목 ${acc.holdings_count}개` : "클릭하여 상세 관리")
                  }
                  trailing={
                    <Amount
                      value={acc.is_liability ? -Number(acc.balance) : acc.balance}
                      currency={acc.currency}
                    />
                  }
                  trailingSub={
                    acc.return_pct !== null ? (
                      <span
                        className={
                          acc.return_pct >= 0
                            ? "text-rise font-semibold"
                            : "text-fall font-semibold"
                        }
                      >
                        {formatPercent(acc.return_pct)}
                      </span>
                    ) : undefined
                  }
                  showChevron
                  onClick={() => setSelectedAccount(acc)}
                />
              );
            })}
          </div>
        )}
      </Card>

      {/* Add Account Sheet */}
      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="새 계좌 추가"
        footer={
          <Button
            size="lg"
            fullWidth
            loading={createAcc.isPending}
            onClick={handleCreateAcc}
          >
            계좌 등록
          </Button>
        }
      >
        <form className="flex flex-col gap-3.5" onSubmit={handleCreateAcc}>
          <Input
            label="계좌 이름"
            placeholder="예: 한국투자 중개형 ISA, 토스뱅크 파킹통장"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-secondary">유형</label>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as AccountType)}
                className="h-12 rounded-[14px] bg-elevated px-3 text-[15px] text-primary border border-border-subtle"
              >
                <option value="isa">ISA</option>
                <option value="parking">파킹통장</option>
                <option value="checking">입출금 통장</option>
                <option value="brokerage">주식·증권</option>
                <option value="crypto">코인</option>
                <option value="cash">현금</option>
                <option value="credit_card">신용카드 (부채)</option>
                <option value="loan">대출 (부채)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-secondary">통화</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as "KRW" | "USD")}
                className="h-12 rounded-[14px] bg-elevated px-3 text-[15px] text-primary border border-border-subtle"
              >
                <option value="KRW">KRW (원)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          <Input
            label="현재 잔액"
            type="number"
            inputMode="decimal"
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            rightSlot={<span className="text-[13px] font-semibold">{currency}</span>}
          />
          <Input
            label="금융기관 (선택)"
            placeholder="예: 한국투자증권, 토스뱅크, 업비트"
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
          />
          <Input
            label="메모 (선택)"
            placeholder="예: 연 2.8% 파킹, 비과세 한도 관리"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
        </form>
      </Sheet>

      {/* Account Detail & Holdings Sheet */}
      <Sheet
        open={Boolean(selectedAccount)}
        onClose={() => setSelectedAccount(null)}
        title={selectedAccount?.name ?? ""}
        description={
          selectedAccount
            ? `현재 잔액 ${Number(selectedAccount.balance).toLocaleString()} ${selectedAccount.currency}`
            : undefined
        }
        footer={
          selectedAccount && (
            <Button
              variant="danger"
              fullWidth
              loading={deleteAcc.isPending}
              onClick={() => deleteAcc.mutate(selectedAccount.id)}
            >
              <Trash2 className="h-4 w-4" />
              이 계좌 삭제
            </Button>
          )
        }
      >
        {selectedAccount && (
          <div className="flex flex-col gap-5">
            {["isa", "brokerage", "crypto"].includes(selectedAccount.account_type) && (
              <>
                <div>
                  <h4 className="text-[15px] font-bold mb-2">보유 종목 ({holdings.length})</h4>
                  {holdings.length === 0 ? (
                    <p className="text-[13px] text-tertiary">
                      종목을 추가하면 시세 갱신 시 계좌 평가액이 자동 반영됩니다.
                    </p>
                  ) : (
                    <div className="flex flex-col divide-y divide-border-subtle/60">
                      {holdings.map((h) => (
                        <div
                          key={h.id}
                          className="flex items-center justify-between py-2.5 gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold truncate">
                              {h.name}{" "}
                              <span className="text-[12px] text-tertiary">{h.symbol}</span>
                            </div>
                            <div className="text-[12px] text-tertiary tabular-nums">
                              {Number(h.quantity)}주 · 평단 {formatMoney(h.avg_cost, h.currency)} · 현재{" "}
                              <span className="text-secondary font-medium">
                                {formatMoney(h.current_price, h.currency)}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <Amount value={h.market_value} currency={h.currency} size="sm" />
                              <div
                                className={
                                  h.return_pct >= 0
                                    ? "text-[12px] font-semibold text-rise"
                                    : "text-[12px] font-semibold text-fall"
                                }
                              >
                                {formatPercent(h.return_pct)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteHolding.mutate(h.id)}
                              className="p-1.5 text-tertiary hover:text-rise cursor-pointer"
                              aria-label="종목 삭제"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleAddHolding}
                  className="flex flex-col gap-3 rounded-[16px] bg-elevated p-4"
                >
                  <CardTitle className="text-[15px]">보유 종목 추가</CardTitle>
                  <div className="grid grid-cols-2 gap-2.5">
                    <select
                      value={assetClass}
                      onChange={(e) => {
                        setAssetClass(
                          e.target.value as "kr_stock" | "us_stock" | "etf" | "crypto"
                        );
                        setDropdownOpen(false);
                      }}
                      className="h-12 rounded-[14px] bg-surface px-3 text-[14px] border border-border-subtle"
                    >
                      <option value="kr_stock">한국 주식/ETF</option>
                      <option value="us_stock">미국 주식/ETF</option>
                      <option value="crypto">코인 (업비트)</option>
                    </select>
                    <div className="relative">
                      <Input
                        placeholder={
                          assetClass === "crypto"
                            ? "비트코인, BTC"
                            : assetClass === "us_stock"
                              ? "GOOGL, 구글"
                              : "삼성전자, 005930"
                        }
                        value={symbol}
                        onFocus={() => setDropdownOpen(true)}
                        onChange={(e) => {
                          setSymbol(e.target.value);
                          setDropdownOpen(true);
                        }}
                        rightSlot={<Search className="h-4 w-4" />}
                      />
                    </div>
                  </div>

                  {dropdownOpen && debouncedQuery.length >= 1 && (
                    <div className="rounded-[14px] bg-surface border border-border-subtle shadow-[var(--shadow-card)] max-h-[210px] overflow-y-auto divide-y divide-border-subtle/60">
                      {searching && searchResults.length === 0 ? (
                        <div className="px-3.5 py-3 text-[13px] text-tertiary">
                          종목 검색 중...
                        </div>
                      ) : searchResults.length === 0 ? (
                        <div className="px-3.5 py-3 text-[13px] text-tertiary">
                          검색 결과가 없습니다. 티커와 종목명을 직접 입력해 주세요.
                        </div>
                      ) : (
                        searchResults.map((item) => (
                          <button
                            key={item.symbol}
                            type="button"
                            onClick={() => handleSelectSecurity(item)}
                            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-elevated transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-[14px] font-semibold text-primary truncate">
                                {item.name}
                              </div>
                              <div className="text-[12px] text-tertiary tabular-nums">
                                {item.symbol}
                              </div>
                            </div>
                            <Badge tone="neutral">
                              {item.exchange || item.currency}
                            </Badge>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                  <Input
                    placeholder="종목명 (예: 삼성전자, 엔비디아, 비트코인)"
                    value={holdingName}
                    onChange={(e) => setHoldingName(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <Input
                      type="number"
                      step="any"
                      placeholder="수량 (예: 10)"
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                      rightSlot={
                        <span className="text-[13px] font-semibold text-tertiary">
                          {assetClass === "crypto" ? "개" : "주"}
                        </span>
                      }
                    />
                    <Input
                      type="number"
                      step="any"
                      placeholder={assetClass === "us_stock" ? "평단 (예: 175.5)" : "평단 (예: 70000)"}
                      value={avgCost}
                      onChange={(e) => setAvgCost(e.target.value)}
                      rightSlot={
                        <span className="text-[13px] font-semibold text-brand">
                          {assetClass === "us_stock" ? "USD $" : "원"}
                        </span>
                      }
                    />
                  </div>
                  <p className="text-[12px] text-tertiary px-0.5">
                    {assetClass === "us_stock"
                      ? "미국 주식은 달러($)로 입력하면 원화 순자산에 환율이 자동 반영됩니다."
                      : "원화(KRW) 기준으로 입력해 주세요."}
                  </p>
                  <Button type="submit" size="sm" loading={addHolding.isPending}>
                    종목 추가
                  </Button>
                </form>
              </>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
