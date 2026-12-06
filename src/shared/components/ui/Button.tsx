import { forwardRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent-fill)] text-[var(--accent-fill-fg)] border border-[var(--accent-fill-hover)] shadow-[0_2px_0_0_var(--accent-fill-hover)] hover:bg-[var(--accent-fill-hover)] active:translate-y-[1px] active:shadow-none",
  secondary:
    "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] shadow-[0_2px_0_0_var(--border)] hover:bg-[var(--surface-muted)] hover:border-[var(--border-strong)] active:translate-y-[1px] active:shadow-none",
  outline:
    "bg-transparent text-[var(--text)] border border-[var(--border)] shadow-[0_2px_0_0_var(--border)] hover:bg-[var(--surface-muted)] hover:border-[var(--border-strong)] active:translate-y-[1px] active:shadow-none",
  ghost:
    "bg-transparent text-[var(--text-muted)] border border-transparent hover:bg-[var(--surface-muted)] hover:text-[var(--text)] active:translate-y-[1px]",
  danger:
    "bg-[var(--danger-fill)] text-[var(--danger-fill-fg)] border border-[var(--danger-fill-hover)] shadow-[0_2px_0_0_var(--danger-fill-hover)] hover:bg-[var(--danger-fill-hover)] active:translate-y-[1px] active:shadow-none",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[36px] px-3 py-1.5 text-xs gap-1.5 rounded-lg",
  md: "min-h-[44px] px-4 py-2 text-xs gap-2 rounded-lg",
  lg: "min-h-[48px] px-5 py-2.5 text-sm gap-2 rounded-xl",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "secondary",
      size = "md",
      loading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled,
      type = "button",
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const isDisabled = Boolean(disabled || loading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          "inline-flex items-center justify-center font-sans font-semibold select-none cursor-pointer transition-all duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]",
          "disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:shadow-none disabled:translate-y-0",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          fullWidth && "w-full",
          className,
        )}
        {...rest}
      >
        {loading ? (
          <span
            aria-hidden="true"
            className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
          />
        ) : (
          leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>
        )}
        {children}
        {!loading && rightIcon && (
          <span className="shrink-0 inline-flex">{rightIcon}</span>
        )}
      </button>
    );
  },
);
