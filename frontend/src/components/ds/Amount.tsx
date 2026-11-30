import { cn } from "@/lib/cn";
import { type CurrencyCode, formatMoney } from "@/lib/format";

export type AmountMode = "neutral" | "cashflow" | "market";
export type AmountSize = "sm" | "md" | "lg" | "display";

export interface AmountProps {
  value: number | string;
  currency?: CurrencyCode;
  mode?: AmountMode;
  size?: AmountSize;
  showSign?: boolean;
  className?: string;
}

const sizeClasses: Record<AmountSize, string> = {
  sm: "text-[14px] leading-[20px] font-semibold",
  md: "text-[16px] leading-[22px] font-bold",
  lg: "text-[22px] leading-[28px] font-bold tracking-[-0.02em]",
  display: "text-[30px] leading-[38px] font-bold tracking-[-0.025em]",
};

export function Amount({
  value,
  currency = "KRW",
  mode = "neutral",
  size = "md",
  showSign,
  className,
}: AmountProps) {
  const num = typeof value === "string" ? Number(value) : value;
  const shouldShowSign = showSign ?? mode !== "neutral";

  const colorClass = (() => {
    if (mode === "neutral" || num === 0) return "text-primary";
    if (mode === "cashflow") {
      return num > 0 ? "text-positive" : "text-primary";
    }
    // Korean market convention: rise = red, fall = blue
    return num > 0 ? "text-rise" : "text-fall";
  })();

  return (
    <span
      className={cn("tabular-nums whitespace-nowrap", sizeClasses[size], colorClass, className)}
    >
      {formatMoney(num, currency, { showSign: shouldShowSign })}
    </span>
  );
}
