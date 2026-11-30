import { type FormEvent, useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type Account, type Category, ApiError, api } from "@/lib/api";
import { Button, Input, SegmentedControl, Sheet } from "@/components/ds";

interface QuickTxSheetProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  categories: Category[];
}

export function QuickTxSheet({
  open,
  onClose,
  accounts,
  categories,
}: QuickTxSheetProps) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<"expense" | "income" | "transfer">("expense");
  const [accountId, setAccountId] = useState("");
  const [destAccountId, setDestAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [merchant, setMerchant] = useState("");
  const [memo, setMemo] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && accounts.length > 0 && !accountId) {
      setAccountId(accounts[0].id);
      if (accounts.length > 1) setDestAccountId(accounts[1].id);
    }
  }, [open, accounts, accountId]);

  const filteredCategories = categories.filter((c) =>
    kind === "income" ? c.kind === "income" : c.kind === "expense"
  );

  const mutation = useMutation({
    mutationFn: () =>
      api.createTransaction({
        account_id: accountId,
        counterparty_account_id: kind === "transfer" ? destAccountId : null,
        category_id: kind === "transfer" ? null : categoryId || null,
        kind,
        amount,
        merchant: merchant.trim() || (kind === "transfer" ? "계좌 이체" : "직접 입력"),
        memo: memo.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transactions"] });
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["analytics"] });
      qc.invalidateQueries({ queryKey: ["budgets"] });
      setAmount("");
      setMerchant("");
      setMemo("");
      setError(null);
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "거래 저장에 실패했습니다.");
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!accountId) {
      setError("먼저 '자산' 탭에서 계좌를 1개 이상 추가해 주세요.");
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setError("0원보다 큰 금액을 입력해 주세요.");
      return;
    }
    mutation.mutate();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="거래 직접 입력"
      description="지출 · 수입 · 이체를 기록하면 계좌 잔액과 차트가 즉시 반영됩니다."
      footer={
        <Button
          size="lg"
          fullWidth
          loading={mutation.isPending}
          onClick={handleSubmit}
        >
          저장하기
        </Button>
      }
    >
      <form className="flex flex-col gap-3.5" onSubmit={handleSubmit}>
        <SegmentedControl
          value={kind}
          onChange={setKind}
          options={[
            { value: "expense", label: "지출" },
            { value: "income", label: "수입" },
            { value: "transfer", label: "이체" },
          ]}
        />

        <Input
          label="금액"
          type="number"
          inputMode="numeric"
          placeholder="15000"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          rightSlot={<span className="text-[14px] font-semibold text-secondary">원</span>}
        />

        <Input
          label="내용 (가맹점)"
          placeholder={kind === "transfer" ? "예: ISA 적립 이체" : "예: 스타벅스, 점심 식사"}
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-[13px] font-semibold text-secondary pl-0.5">
            {kind === "transfer" ? "출금 계좌" : "계좌"}
          </label>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="h-12 w-full rounded-[14px] bg-elevated px-3.5 text-[16px] text-primary border border-border-subtle focus:outline-none focus:border-brand"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        {kind === "transfer" ? (
          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-semibold text-secondary pl-0.5">
              받는 계좌
            </label>
            <select
              value={destAccountId}
              onChange={(e) => setDestAccountId(e.target.value)}
              className="h-12 w-full rounded-[14px] bg-elevated px-3.5 text-[16px] text-primary border border-border-subtle focus:outline-none focus:border-brand"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-semibold text-secondary pl-0.5">
              카테고리
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-12 w-full rounded-[14px] bg-elevated px-3.5 text-[16px] text-primary border border-border-subtle focus:outline-none focus:border-brand"
            >
              <option value="">미분류</option>
              {filteredCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <Input
          label="메모 (선택)"
          placeholder="간단한 메모"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />

        {error && (
          <div className="rounded-[12px] bg-rise-soft px-3.5 py-2.5 text-[13px] font-medium text-rise">
            {error}
          </div>
        )}
      </form>
    </Sheet>
  );
}
