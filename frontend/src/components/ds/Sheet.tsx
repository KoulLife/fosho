import { type ReactNode, useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Responsive overlay:
 * - Mobile (< md): Bottom Sheet with drag handle & safe-area bottom inset
 * - Desktop (>= md): Centered Modal
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-scrim p-0 md:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "w-full md:max-w-[440px] bg-surface text-primary",
          "rounded-t-[24px] md:rounded-[24px]",
          "shadow-[var(--shadow-sheet)] md:shadow-[var(--shadow-modal)]",
          "max-h-[90dvh] flex flex-col overflow-hidden safe-bottom"
        )}
      >
        {/* Mobile grabber */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden">
          <div className="h-1 w-10 rounded-full bg-subtle" />
        </div>

        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
          <div>
            <h3 className="text-[19px] leading-[26px] font-bold tracking-[-0.02em]">
              {title}
            </h3>
            {description && (
              <p className="text-[13px] text-tertiary mt-1">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex h-9 w-9 items-center justify-center rounded-full text-tertiary hover:bg-elevated hover:text-primary cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pb-5 overflow-y-auto">{children}</div>

        {footer && (
          <div className="px-5 py-4 border-t border-border-subtle bg-surface">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
