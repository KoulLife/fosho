export type CurrencyCode = "KRW" | "USD";

export function formatMoney(
  value: number | string,
  currency: CurrencyCode = "KRW",
  options?: { showSign?: boolean }
): string {
  const num = typeof value === "string" ? Number(value) : value;
  const abs = Math.abs(num);
  const sign =
    num < 0 ? "-" : options?.showSign && num > 0 ? "+" : "";

  if (currency === "KRW") {
    const formatted = new Intl.NumberFormat("ko-KR", {
      maximumFractionDigits: 0,
    }).format(Math.round(abs));
    return `${sign}${formatted}원`;
  }

  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${sign}$${formatted}`;
}

export function formatPercent(value: number, showSign = true): string {
  const sign = value > 0 && showSign ? "+" : value < 0 ? "-" : "";
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}
