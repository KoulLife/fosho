import { cn } from "@/lib/cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "grid auto-cols-fr grid-flow-col rounded-[14px] bg-elevated p-1 gap-1",
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "h-9 rounded-[10px] px-3 text-[14px] font-semibold transition-all duration-150 cursor-pointer select-none",
              active
                ? "bg-surface text-primary shadow-[var(--shadow-card)]"
                : "text-tertiary hover:text-secondary"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
