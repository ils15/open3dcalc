import { forwardRef, useId } from "react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/shared/lib/cn";

export type SwitchSize = "sm" | "md";

export interface SwitchProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  size?: SwitchSize;
  label?: string;
  description?: string;
}

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch(
  {
    checked,
    onCheckedChange,
    size = "md",
    label,
    description,
    disabled = false,
    id: providedId,
    className,
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId ?? generatedId;

  const trackSize = size === "sm" ? "h-5 w-9" : "h-6 w-11";
  const thumbSize = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  const thumbTranslate =
    size === "sm"
      ? checked
        ? "translate-x-[17px]"
        : "translate-x-[3px]"
      : checked
        ? "translate-x-[21px]"
        : "translate-x-[3px]";

  const control = (
    <button
      ref={ref}
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex items-center shrink-0 rounded-full border transition-all duration-150 cursor-pointer",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        trackSize,
        checked
          ? "bg-[var(--accent-fill)] border-[var(--accent-fill-hover)] shadow-[inset_0_1px_0_0_var(--accent-fill-hover)]"
          : "bg-[var(--surface-muted)] border-[var(--border)] shadow-[inset_0_1px_0_0_var(--border)] hover:border-[var(--border-strong)]",
        !label && className,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none inline-block rounded-full bg-[var(--surface)] border border-[var(--border)] shadow-[0_1px_0_0_var(--border)] transition-transform duration-150",
          thumbSize,
          thumbTranslate,
        )}
      />
    </button>
  );

  if (!label && !description) {
    return control;
  }

  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <div className="min-w-0">
        {label && (
          <label
            htmlFor={id}
            className="block text-xs font-semibold text-[var(--text)] cursor-pointer select-none"
          >
            {label}
          </label>
        )}
        {description && (
          <p className="text-[11px] text-[var(--text-muted)] leading-snug">
            {description}
          </p>
        )}
      </div>
      {control}
    </div>
  );
});
