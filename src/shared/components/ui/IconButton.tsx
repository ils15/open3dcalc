import { forwardRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import type { ButtonSize, ButtonVariant } from "./Button";

export interface IconButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  "aria-label": string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  loading?: boolean;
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
  sm: "h-9 w-9 rounded-lg",
  md: "h-11 w-11 rounded-lg",
  lg: "h-12 w-12 rounded-xl",
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      variant = "secondary",
      size = "md",
      icon,
      loading = false,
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
          "inline-flex items-center justify-center shrink-0 select-none cursor-pointer transition-all duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]",
          "disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:shadow-none disabled:translate-y-0",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className,
        )}
        {...rest}
      >
        {loading ? (
          <span
            aria-hidden="true"
            className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
          />
        ) : (
          (icon ?? children)
        )}
      </button>
    );
  },
);
