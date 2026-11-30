import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bitcoin,
  CreditCard,
  Landmark,
  PiggyBank,
  Plus,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { type Account, type AccountType, api } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import {
  Amount,
  Badge,
  type BadgeTone,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EChart,
  ListRow,
  SegmentedControl,
} from "@/components/ds";
import {
  buildAllocationChartOption,
  buildNetWorthChartOption,
  buildSankeyChartOption,
} from "@/components/charts/chartOptions";
import { formatMoney, formatPercent } from "@/lib/format";

export const ACCOUNT_TYPE_META: Record<
  AccountType,
  { label: string; tone: BadgeTone; icon: typeof Landmark }
> = {
  isa: { label: "ISA", tone: "brand", icon: TrendingUp },
  brokerage: { label: "주식·증권", tone: "rise", icon: TrendingUp },
  parking: { label: "파킹통장", tone: "positive", icon: PiggyBank },
  checking: { label: "입출금", tone: "neutral", icon: Landmark },
  crypto: { label: "코인", tone: "warning", icon: Bitcoin },
  cash: { label: "현금", tone: "neutral", icon: Wallet },
  credit_card: { label: "신용카드", tone: "fall", icon: CreditCard },
  loan: { label: "대출", tone: "fall", icon: Landmark },
};

interface DashboardPageProps {
  onOpenQuickTx: () => void;
  onGoAccounts: () => void;
}

export function DashboardPage({
  onOpenQuickTx,
  onGoAccounts,
}: DashboardPageProps) {
  const dark = useAuthStore((s) => s.dark);
  const [period, setPeriod] = useState<"1M" | "3M" | "1Y" | "ALL">("1M");
  const currentMonth = new Date().toISOString().slice(0, 7);

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: api.listAccounts,
  });
  const { data: txs = [] } = useQuery({
    queryKey: ["transactions", "recent"],
    queryFn: () => api.listTransactions(),
  });
  const { data: netWorth } = useQuery({
    queryKey: ["analytics", "net-worth", period],
    queryFn: () => api.getNetWorth(period),
  });
  const { data: allocation = [] } = useQuery({
    queryKey: ["analytics", "allocation"],
    queryFn: api.getAllocation,
  });
  const { data: cashFlow } = useQuery({
    queryKey: ["analytics", "cash-flow", currentMonth],
    queryFn: () => api.getCashFlow(currentMonth),
  });

  const netWorthOption = useMemo(
    () => buildNetWorthChartOption(netWorth?.points ?? [], dark),
    [netWorth, dark]
  );
  const allocationOption = useMemo(
    () => buildAllocationChartOption(allocation, dark),
    [allocation, dark]
  );
  const sankeyOption = useMemo(
    () => (cashFlow ? buildSankeyChartOption(cashFlow, dark) : null),
    [cashFlow, dark]
  );

  const deltaNum = Number(netWorth?.change_amount ?? 0);

  return (
    <div className="flex flex-col gap-4">
      {/* Hero Net Worth Card */}
      <Card padding="lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[14px] font-medium text-secondary">총 순자산</p>
            <div className="mt-1">
              <Amount value={netWorth?.current_net_worth ?? 0} size="display" />
            </div>
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <Badge tone={deltaNum >= 0 ? "rise" : "fall"}>
                기간 변동 {formatMoney(deltaNum, "KRW", { showSign: true })} (
                {formatPercent(netWorth?.change_pct ?? 0)})
              </Badge>
              {Number(netWorth?.current_liabilities ?? 0) > 0 && (
                <Badge tone="neutral">
                  부채 {formatMoney(netWorth?.current_liabilities ?? 0)}
                </Badge>
              )}
            </div>
          </div>
          <Button variant="soft" size="sm" onClick={onOpenQuickTx}>
            <Plus className="h-4 w-4" />
            직접 입력
          </Button>
        </div>

        <div className="mt-4">
          {netWorth && netWorth.points.length > 0 ? (
            <EChart option={netWorthOption} height={180} />
          ) : (
            <div className="h-[140px] flex items-center justify-center text-[14px] text-tertiary">
              계좌를 추가하면 순자산 추이 그래프가 표시됩니다.
            </div>
          )}
        </div>

        <div className="mt-3">
          <SegmentedControl
            value={period}
            onChange={setPeriod}
            options={[
              { value: "1M", label: "1개월" },
              { value: "3M", label: "3개월" },
              { value: "1Y", label: "1년" },
              { value: "ALL", label: "전체" },
            ]}
          />
        </div>
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>자산 비중</CardTitle>
              <CardDescription>계좌 유형별 포트폴리오</CardDescription>
            </div>
          </CardHeader>
          {allocation.length > 0 ? (
            <EChart option={allocationOption} height={240} />
          ) : (
            <div className="h-[200px] flex flex-col items-center justify-center gap-2 text-center">
              <p className="text-[14px] text-tertiary">등록된 자산이 아직 없습니다.</p>
              <Button variant="soft" size="sm" onClick={onGoAccounts}>
                계좌 추가하기
              </Button>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>이번 달 현금흐름 ({currentMonth})</CardTitle>
              <CardDescription>
                수입 {formatMoney(cashFlow?.total_income ?? 0)} · 지출{" "}
                {formatMoney(cashFlow?.total_expense ?? 0)}
              </CardDescription>
            </div>
            {cashFlow && Number(cashFlow.total_income) > 0 && (
              <Badge tone="positive">저축·투자율 {cashFlow.savings_rate_pct}%</Badge>
            )}
          </CardHeader>
          {sankeyOption && cashFlow && cashFlow.links.length > 0 ? (
            <EChart option={sankeyOption} height={240} />
          ) : (
            <div className="h-[200px] flex flex-col items-center justify-center gap-2 text-center">
              <p className="text-[14px] text-tertiary">
                이번 달 수입·지출을 입력하면 Sankey 흐름도가 그려집니다.
              </p>
              <Button variant="soft" size="sm" onClick={onOpenQuickTx}>
                첫 거래 입력하기
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Accounts & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>내 계좌</CardTitle>
              <CardDescription>ISA · 파킹 · 통장 · 주식 · 코인 · 현금</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={onGoAccounts}>
              관리
            </Button>
          </CardHeader>
          {accounts.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-[14px] text-tertiary mb-3">
                첫 계좌(파킹통장, ISA, 입출금 등)를 등록해 보세요.
              </p>
              <Button variant="primary" size="sm" onClick={onGoAccounts}>
                계좌 등록
              </Button>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle/60">
              {accounts.slice(0, 6).map((acc: Account) => {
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
                      (acc.holdings_count > 0 ? `보유 종목 ${acc.holdings_count}개` : meta.label)
                    }
                    trailing={
                      <Amount
                        value={acc.is_liability ? -Number(acc.balance) : acc.balance}
                        currency={acc.currency}
                        size="md"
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
                    onClick={onGoAccounts}
                    showChevron
                  />
                );
              })}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>최근 거래</CardTitle>
              <CardDescription>최신 {Math.min(txs.length, 5)}건</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={onOpenQuickTx}>
              추가
            </Button>
          </CardHeader>
          {txs.length === 0 ? (
            <div className="py-8 text-center text-[14px] text-tertiary">
              아직 기록된 거래가 없습니다.
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle/60">
              {txs.slice(0, 5).map((tx) => {
                const signed =
                  tx.kind === "expense" ? -Number(tx.amount) : Number(tx.amount);
                return (
                  <ListRow
                    key={tx.id}
                    leading={
                      tx.kind === "income" ? (
                        <ArrowDownLeft className="h-4 w-4 text-positive" />
                      ) : tx.kind === "transfer" ? (
                        <ArrowLeftRight className="h-4 w-4 text-brand" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4 text-secondary" />
                      )
                    }
                    title={tx.merchant}
                    subtitle={`${tx.occurred_at.slice(5, 10)} · ${tx.category_name || tx.account_name}`}
                    trailing={
                      <Amount
                        value={signed}
                        currency={tx.currency}
                        mode={tx.kind === "transfer" ? "neutral" : "cashflow"}
                        size="md"
                      />
                    }
                  />
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
