import { type InputHTMLAttributes, type ReactNode, forwardRef, useId } from "react";
import { cn } from "@/lib/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  rightSlot?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, helperText, error, rightSlot, id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="text-[13px] font-semibold text-secondary pl-0.5"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            className={cn(
              // 16px font prevents automatic zoom on iOS Safari focus
              "h-12 w-full rounded-[14px] bg-elevated px-4 text-[16px] text-primary placeholder:text-tertiary",
              "border border-border-subtle transition-colors duration-150",
              "focus:outline-none focus:border-brand focus:bg-surface",
              error && "border-rise focus:border-rise",
              rightSlot && "pr-12",
              className
            )}
            {...props}
          />
          {rightSlot && (
            <div className="absolute right-3 flex items-center text-tertiary">
              {rightSlot}
            </div>
          )}
        </div>
        {error ? (
          <p className="text-[12px] font-medium text-rise pl-0.5">{error}</p>
        ) : helperText ? (
          <p className="text-[12px] text-tertiary pl-0.5">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
