import { type ButtonHTMLAttributes, forwardRef } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-white hover:bg-brand-hover disabled:opacity-45",
  secondary:
    "bg-elevated text-primary border border-border-subtle hover:bg-subtle disabled:opacity-45",
  soft:
    "bg-brand-soft text-brand hover:opacity-90 disabled:opacity-45",
  ghost:
    "bg-transparent text-secondary hover:bg-elevated hover:text-primary disabled:opacity-45",
  danger:
    "bg-rise-soft text-rise hover:opacity-90 disabled:opacity-45",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-10 px-3.5 text-[14px] rounded-[12px] gap-1.5",
  md: "h-12 px-4 text-[15px] rounded-[14px] gap-2",
  lg: "h-[54px] px-5 text-[16px] rounded-[16px] gap-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      fullWidth = false,
      loading = false,
      disabled,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center font-semibold transition-all duration-150 select-none cursor-pointer",
          "active:scale-[0.98] disabled:active:scale-100 disabled:cursor-not-allowed",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          variantClasses[variant],
          sizeClasses[size],
          fullWidth && "w-full",
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
