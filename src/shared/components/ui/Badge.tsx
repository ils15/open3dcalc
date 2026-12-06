import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export type BadgeVariant =
  | "default"
  | "accent"
  | "positive"
  | "warning"
  | "danger"
  | "info"
  | "outline";

export type BadgeSize = "sm" | "md";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  mono?: boolean;
  icon?: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default:
    "bg-[var(--surface-muted)] text-[var(--text-muted)] border border-[var(--border)]",
  accent:
    "bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--border-accent)]/30",
  positive:
    "bg-[var(--positive-subtle)] text-[var(--positive)] border border-[var(--positive)]/25",
  warning:
    "bg-[var(--warning-subtle)] text-[var(--warning)] border border-[var(--warning)]/25",
  danger:
    "bg-[var(--critical-subtle)] text-[var(--critical)] border border-[var(--critical)]/25",
  info: "bg-[var(--info-subtle)] text-[var(--info)] border border-[var(--info)]/25",
  outline:
    "bg-transparent text-[var(--text)] border border-[var(--border)]",
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: "px-1.5 py-0.5 text-[10px] leading-tight gap-1 rounded-md",
  md: "px-2.5 py-1 text-xs leading-tight gap-1.5 rounded-lg",
};

export function Badge({
  variant = "default",
  size = "sm",
  mono = false,
  icon,
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center font-semibold tracking-wide shrink-0",
        mono ? "font-mono tabular-nums" : "font-sans",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    >
      {icon && <span className="inline-flex shrink-0">{icon}</span>}
      {children}
    </span>
  );
}
