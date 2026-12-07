import { forwardRef } from "react";
import type { HTMLAttributes } from "react";
import { cn } from "@/shared/lib/cn";

export type CardVariant = "default" | "muted" | "elevated" | "interactive";
export type CardPadding = "none" | "sm" | "md" | "lg";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: CardPadding;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default:
    "bg-[var(--surface)] border border-[var(--border)] rounded-lg shadow-[0_1px_0_0_var(--border)]",
  muted:
    "bg-[var(--surface-muted)] border border-[var(--border)] rounded-lg",
  elevated:
    "bg-[var(--surface)] border border-[var(--border-default)] rounded-lg shadow-[0_1px_0_0_var(--border)]",
  interactive:
    "bg-[var(--surface)] border border-[var(--border)] rounded-lg shadow-[0_1px_0_0_var(--border)] transition-all duration-150 hover:border-[var(--accent)] active:translate-y-[1px] active:shadow-none",
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: "",
  sm: "p-3",
  md: "p-4 sm:p-5",
  lg: "p-5 sm:p-6",
};

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { variant = "default", padding = "md", className, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        "text-[var(--text)]",
        VARIANT_CLASSES[variant],
        PADDING_CLASSES[padding],
        className,
      )}
      {...rest}
    />
  );
});

export function CardHeader({
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex items-start justify-between gap-3 mb-3", className)}
      {...rest}
    />
  );
}

export function CardTitle({
  className,
  ...rest
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn(
        "font-display text-sm font-semibold tracking-tight text-[var(--text)]",
        className,
      )}
      {...rest}
    />
  );
}

export function CardDescription({
  className,
  ...rest
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn("text-xs text-[var(--text-muted)] leading-relaxed", className)}
      {...rest}
    />
  );
}

export function CardContent({
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("space-y-3", className)} {...rest} />;
}

export function CardFooter({
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2",
        className,
      )}
      {...rest}
    />
  );
}
