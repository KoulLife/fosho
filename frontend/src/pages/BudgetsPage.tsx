import { type FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import {
  Amount,
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Sheet,
} from "@/components/ds";
import { formatMoney } from "@/lib/format";

export function BudgetsPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [open, setOpen] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");

  const { data: budgets = [] } = useQuery({
    queryKey: ["budgets", month],
    queryFn: () => api.listBudgets(month),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: api.listCategories,
  });

  const expenseCategories = categories.filter((c) => c.kind === "expense");

  const upsert = useMutation({
    mutationFn: () =>
      api.upsertBudget({
        category_id: categoryId || expenseCategories[0]?.id,
        month,
        amount,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["budgets", month] });
      setOpen(false);
      setAmount("");
    },
  });

  const remove = useMutation({
    mutationFn: api.deleteBudget,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["budgets", month] }),
  });

  function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) return;
    upsert.mutate();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em]">월별 예산</h1>
          <p className="text-[13px] text-tertiary">카테고리별 목표 지출과 진행률을 확인해요.</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="h-10 rounded-[12px] bg-surface px-3 text-[14px] font-semibold border border-border-subtle"
          />
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            예산 설정
          </Button>
        </div>
      </div>

      {budgets.length === 0 ? (
        <Card className="py-12 text-center">
          <p className="text-[14px] text-tertiary mb-4">
            {month}에 설정된 예산이 없습니다. 식비·쇼핑 예산을 추가해 보세요.
          </p>
          <Button size="sm" onClick={() => setOpen(true)}>
            예산 추가하기
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => {
            const over = b.usage_pct > 100;
            const warn = b.usage_pct >= 80 && !over;
            return (
              <Card key={b.id}>
                <CardHeader>
                  <div>
                    <CardTitle>{b.category_name}</CardTitle>
                    <CardDescription>
                      예산 {formatMoney(b.budget_amount)}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={over ? "rise" : warn ? "warning" : "positive"}>
                      {b.usage_pct}%
                    </Badge>
                    <button
                      type="button"
                      onClick={() => remove.mutate(b.id)}
                      className="p-1.5 text-tertiary hover:text-rise cursor-pointer"
                      aria-label="예산 삭제"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </CardHeader>

                <div className="h-2.5 w-full rounded-full bg-elevated overflow-hidden mb-3">
                  <div
                    className={`h-full rounded-full transition-all ${
                      over ? "bg-rise" : warn ? "bg-warning" : "bg-brand"
                    }`}
                    style={{ width: `${Math.min(b.usage_pct, 100)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-secondary">
                    지출 <Amount value={b.spent_amount} size="sm" />
                  </span>
                  <span className={over ? "text-rise font-semibold" : "text-tertiary"}>
                    {over
                      ? `${formatMoney(Math.abs(Number(b.remaining_amount)))} 초과`
                      : `${formatMoney(b.remaining_amount)} 남음`}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={`${month} 예산 설정`}
        footer={
          <Button size="lg" fullWidth loading={upsert.isPending} onClick={handleSave}>
            저장하기
          </Button>
        }
      >
        <form className="flex flex-col gap-4" onSubmit={handleSave}>
          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-semibold text-secondary">카테고리</label>
            <select
              value={categoryId || expenseCategories[0]?.id || ""}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-12 rounded-[14px] bg-elevated px-3.5 text-[16px] border border-border-subtle"
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="월 예산 금액"
            type="number"
            inputMode="numeric"
            placeholder="500000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            rightSlot={<span className="text-[14px] font-semibold">원</span>}
          />
        </form>
      </Sheet>
    </div>
  );
}
