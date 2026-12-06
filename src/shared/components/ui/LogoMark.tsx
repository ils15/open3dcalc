import { cn } from "@/shared/lib/cn";

export type LogoMarkSize = "sm" | "md" | "lg" | number;
export type LogoMarkVariant = "keycap" | "mark";

export interface LogoMarkProps {
  size?: LogoMarkSize;
  variant?: LogoMarkVariant;
  showWordmark?: boolean;
  className?: string;
}

const SIZE_PX: Record<"sm" | "md" | "lg", number> = {
  sm: 24,
  md: 32,
  lg: 40,
};

/**
 * Clean Technical geometric 3D-cube / tactile keycap brand mark for Open3DCalc.
 * Uses semantic CSS tokens so it adapts cleanly to both Light and Dark themes.
 */
export function LogoMark({
  size = "md",
  variant = "keycap",
  showWordmark = false,
  className,
}: LogoMarkProps) {
  const px = typeof size === "number" ? size : SIZE_PX[size];

  const svg = (
    <svg
      width={px}
      height={px}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Isometric 3D filament cube */}
      <path
        d="M16 4.5L26.5 10.5V21.5L16 27.5L5.5 21.5V10.5L16 4.5Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M16 16L26.5 10.5M16 16L5.5 10.5M16 16V27.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="10.25" r="1.75" fill="currentColor" />
    </svg>
  );

  const badge =
    variant === "keycap" ? (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-lg shrink-0",
          "bg-[var(--accent-fill)] text-[var(--accent-fill-fg)]",
          "border border-[var(--accent-fill-hover)] shadow-[0_2px_0_0_var(--accent-fill-hover)]",
          "p-1.5",
        )}
      >
        {svg}
      </span>
    ) : (
      <span className="inline-flex items-center justify-center text-[var(--accent)] shrink-0">
        {svg}
      </span>
    );

  if (!showWordmark) {
    return (
      <span className={cn("inline-flex items-center", className)}>{badge}</span>
    );
  }

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {badge}
      <span className="font-display font-bold tracking-tight text-[var(--text)] leading-none">
        Open3DCalc
      </span>
    </span>
  );
}
