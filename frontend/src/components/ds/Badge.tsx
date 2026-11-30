import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone =
  | "neutral"
  | "brand"
  | "positive"
  | "rise"
  | "fall"
  | "warning";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: "bg-elevated text-secondary",
  brand: "bg-brand-soft text-brand",
  positive: "bg-positive-soft text-positive",
  rise: "bg-rise-soft text-rise",
  fall: "bg-fall-soft text-fall",
  warning: "bg-warning-soft text-warning",
};

export function Badge({
  className,
  tone = "neutral",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[8px] px-2 py-0.5 text-[12px] leading-[18px] font-semibold tracking-[-0.01em] whitespace-nowrap",
        toneClasses[tone],
        className
      )}
      {...props}
    />
  );
}
