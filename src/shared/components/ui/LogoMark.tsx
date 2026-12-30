import { cn } from "@/shared/lib/cn";

export type LogoMarkSize = "sm" | "md" | "lg" | number;
export interface LogoMarkProps {
  size?: LogoMarkSize;
  showWordmark?: boolean;
  className?: string;
}

const SIZE_PX: Record<"sm" | "md" | "lg", number> = {
  sm: 24,
  md: 32,
  lg: 40,
};

/**
 * Approved Open3DCalc V2c brand mark (closed-chamber 3D printer printing a
 * 3x3 calculator with tall `=` key) and bicolor N1 wordmark (`Open` + `3DCalc`).
 * Uses semantic CSS tokens only so it adapts cleanly to Light and Dark themes.
 */
export function LogoMark({
  size = "md",
  showWordmark = false,
  className,
}: LogoMarkProps) {
  const px = typeof size === "number" ? size : SIZE_PX[size];

  const detailFill = "var(--color-accent-fill)";
  const chamberFill = "var(--color-accent-fill-fg)";

  const svg = (
    <svg
      width={px}
      height={px}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="100" height="100" rx="21" fill={detailFill} />
      <rect x="12.5" y="16" width="75" height="68" rx="11.5" fill={chamberFill} />
      <path
        d="M41.5 16H58.5V21Q58.5 23.8 55.7 23.8H44.3Q41.5 23.8 41.5 21Z"
        fill={detailFill}
      />
      <path
        d="M45.2 25.4H54.8L51.8 29.8H48.2Z"
        fill={detailFill}
      />
      <rect
        x="48.3"
        y="29.3"
        width="3.4"
        height="5.2"
        rx="1.7"
        fill={detailFill}
      />
      <rect
        x="12.5"
        y="70.5"
        width="75"
        height="2.4"
        fill={detailFill}
      />
      <rect
        x="22"
        y="76.5"
        width="15"
        height="3.8"
        rx="1.9"
        fill={detailFill}
      />
      <circle
        cx="75.5"
        cy="78.4"
        r="2.5"
        fill={detailFill}
      />
      <path
        fill={detailFill}
        d="M35.5 33.5H64.5Q70.0 33.5 70.0 39.0V71H30.0V39.0Q30.0 33.5 35.5 33.5Z"
      />
      <rect x="33.8" y="37" width="32.4" height="7.6" rx="2" fill={chamberFill} />
      <rect
        x="53.2"
        y="39.7"
        width="10.2"
        height="2.2"
        rx="1.1"
        fill={detailFill}
      />
      <rect x="33.8" y="47.4" width="9.47" height="5.27" rx="1.8" fill={chamberFill} />
      <rect x="45.27" y="47.4" width="9.47" height="5.27" rx="1.8" fill={chamberFill} />
      <rect x="33.8" y="54.57" width="9.47" height="5.27" rx="1.8" fill={chamberFill} />
      <rect x="45.27" y="54.57" width="9.47" height="5.27" rx="1.8" fill={chamberFill} />
      <rect x="33.8" y="61.73" width="9.47" height="5.27" rx="1.8" fill={chamberFill} />
      <rect x="45.27" y="61.73" width="9.47" height="5.27" rx="1.8" fill={chamberFill} />
      <rect x="56.73" y="47.4" width="9.47" height="5.27" rx="1.8" fill={chamberFill} />
      <rect x="56.73" y="54.57" width="9.47" height="12.43" rx="1.8" fill={chamberFill} />
      <rect
        x="59.07"
        y="58.63"
        width="4.8"
        height="1.45"
        rx="0.72"
        fill={detailFill}
      />
      <rect
        x="59.07"
        y="61.48"
        width="4.8"
        height="1.45"
        rx="0.72"
        fill={detailFill}
      />
    </svg>
  );

  const badge = <span className="inline-flex shrink-0">{svg}</span>;

  if (!showWordmark) {
    return (
      <span className={cn("inline-flex items-center", className)}>{badge}</span>
    );
  }

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {badge}
      <Wordmark />
    </span>
  );
}

/** Nome bicolor N1: `Open` neutro + `3DCalc` índigo, Plus Jakarta Sans 800. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-display font-extrabold tracking-[-0.04em] leading-none whitespace-nowrap",
        className,
      )}
    >
      <span className="text-[var(--color-text-primary)]">Open</span>
      <span className="text-[var(--color-accent)]">3DCalc</span>
    </span>
  );
}
