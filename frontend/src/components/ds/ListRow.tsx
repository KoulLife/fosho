import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface ListRowProps {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  trailingSub?: ReactNode;
  showChevron?: boolean;
  onClick?: () => void;
  className?: string;
}

export function ListRow({
  leading,
  title,
  subtitle,
  trailing,
  trailingSub,
  showChevron = false,
  onClick,
  className,
}: ListRowProps) {
  const Component = onClick ? "button" : "div";

  return (
    <Component
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex w-full items-center justify-between gap-3.5 min-h-[60px] py-2.5 px-2 -mx-2 rounded-[14px] text-left transition-colors duration-150",
        onClick && "cursor-pointer hover:bg-elevated active:scale-[0.99]",
        className
      )}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        {leading && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-elevated text-secondary">
            {leading}
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[15px] leading-[21px] font-semibold text-primary truncate">
            {title}
          </div>
          {subtitle && (
            <div className="text-[13px] leading-[18px] text-tertiary truncate mt-0.5">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <div className="text-right">
          {trailing && (
            <div className="text-[15px] leading-[21px] font-bold text-primary tabular-nums">
              {trailing}
            </div>
          )}
          {trailingSub && (
            <div className="text-[12px] leading-[16px] text-tertiary tabular-nums mt-0.5">
              {trailingSub}
            </div>
          )}
        </div>
        {showChevron && (
          <ChevronRight className="h-4 w-4 text-tertiary" aria-hidden="true" />
        )}
      </div>
    </Component>
  );
}
