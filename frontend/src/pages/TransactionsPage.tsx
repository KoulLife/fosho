import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  Amount,
  Badge,
  Button,
  Card,
  Input,
  ListRow,
  SegmentedControl,
} from "@/components/ds";

interface TransactionsPageProps {
  onOpenQuickTx: () => void;
}

export function TransactionsPage({ onOpenQuickTx }: TransactionsPageProps) {
  const qc = useQueryClient();
  const [kindFilter, setKindFilter] = useState<"all" | "expense" | "income" | "transfer">("all");
  const [search, setSearch] = useState("");

  const { data: txs = [] } = useQuery({
    queryKey: ["transactions", kindFilter, search],
    queryFn: () =>
      api.listTransactions({
        kind: kindFilter === "all" ? undefined : kindFilter,
        search: search.trim() || undefined,
      }),
  });

  const deleteTx = useMutation({
    mutationFn: api.deleteTransaction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transactions"] });
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["analytics"] });
      qc.invalidateQueries({ queryKey: ["budgets"] });
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em]">거래 내역</h1>
          <p className="text-[13px] text-tertiary">
            직접 입력 · iOS 자동수집 · 명세서 업로드 내역이 모두 모여요.
          </p>
        </div>
        <Button size="sm" onClick={onOpenQuickTx}>
          <Plus className="h-4 w-4" />
          거래 입력
        </Button>
      </div>

      <Card padding="sm" className="flex flex-col gap-3">
        <Input
          placeholder="가맹점 검색 (예: 스타벅스, 쿠팡)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          rightSlot={<Search className="h-4 w-4" />}
        />
        <SegmentedControl
          value={kindFilter}
          onChange={setKindFilter}
          options={[
            { value: "all", label: "전체" },
            { value: "expense", label: "지출" },
            { value: "income", label: "수입" },
            { value: "transfer", label: "이체" },
          ]}
        />
      </Card>

      <Card>
        {txs.length === 0 ? (
          <div className="py-12 text-center text-[14px] text-tertiary">
            조건에 맞는 거래 내역이 없습니다.
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-border-subtle/60">
            {txs.map((tx) => {
              const signed =
                tx.kind === "expense" ? -Number(tx.amount) : Number(tx.amount);
              return (
                <div key={tx.id} className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <ListRow
                      leading={
                        tx.kind === "income" ? (
                          <ArrowDownLeft className="h-4 w-4 text-positive" />
                        ) : tx.kind === "transfer" ? (
                          <ArrowLeftRight className="h-4 w-4 text-brand" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4 text-secondary" />
                        )
                      }
                      title={
                        <>
                          <span className="truncate">{tx.merchant}</span>
                          {tx.source === "ios_webhook" && (
                            <Badge tone="brand">iOS</Badge>
                          )}
                          {tx.source === "file_upload" && (
                            <Badge tone="neutral">명세서</Badge>
                          )}
                        </>
                      }
                      subtitle={`${tx.occurred_at.slice(0, 10)} · ${tx.account_name}${tx.category_name ? ` · ${tx.category_name}` : ""}`}
                      trailing={
                        <Amount
                          value={signed}
                          currency={tx.currency}
                          mode={tx.kind === "transfer" ? "neutral" : "cashflow"}
                        />
                      }
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteTx.mutate(tx.id)}
                    aria-label="거래 삭제"
                    className="p-2 text-tertiary hover:text-rise cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
