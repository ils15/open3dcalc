import { memo, useId } from "react";

/**
 * Thumbnail do carretel (padrão OptionThumb do W10a).
 *
 * Renderiza o ícone da bobina na cor resolvida (ou gradiente de 2/3 cores para
 * carretéis Dual Color / Tri Color). Quando não há cor alguma cadastrada (dado
 * legado/importado), cai num monograma da marca — decoração visual,
 * `aria-hidden`, porque a informação já está no título do card.
 */
const FALLBACK_HEX = "#6366f1";

interface SpoolThumbProps {
  /** Hex armazenado do carretel; vazio cai no fallback. */
  hex: string;
  /** Lista opcional de cores (1, 2 ou 3 hex) para bobinas Dual/Tri Color. */
  colors?: readonly string[];
  /** Texto-base do monograma quando não há cor. */
  monogramFrom: string;
  size?: number;
  className?: string;
}

function SpoolIcon({
  color,
  colors,
  size,
}: {
  color: string;
  colors: readonly string[];
  size: number;
}) {
  const gradId = useId();
  const isMulti = colors.length >= 2;
  const fill = isMulti ? `url(#${gradId})` : color;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {isMulti && (
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            {colors.length === 2 ? (
              <>
                <stop offset="0%" stopColor={colors[0]} />
                <stop offset="48%" stopColor={colors[0]} />
                <stop offset="52%" stopColor={colors[1]} />
                <stop offset="100%" stopColor={colors[1]} />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor={colors[0]} />
                <stop offset="32%" stopColor={colors[0]} />
                <stop offset="34%" stopColor={colors[1]} />
                <stop offset="65%" stopColor={colors[1]} />
                <stop offset="67%" stopColor={colors[2]} />
                <stop offset="100%" stopColor={colors[2]} />
              </>
            )}
          </linearGradient>
        </defs>
      )}
      <ellipse cx="10" cy="22" rx="8" ry="13" fill={fill} opacity="0.9" />
      <ellipse cx="34" cy="22" rx="8" ry="13" fill={fill} opacity="0.9" />
      <rect x="10" y="15" width="24" height="14" fill={fill} opacity="0.25" />
      <rect
        x="10"
        y="17"
        width="24"
        height="3.5"
        rx="1"
        fill={fill}
        opacity="0.7"
      />
      <rect
        x="10"
        y="23.5"
        width="24"
        height="3.5"
        rx="1"
        fill={fill}
        opacity="0.7"
      />
      <circle cx="22" cy="22" r="3.5" fill="var(--color-surface-canvas)" />
    </svg>
  );
}

function getMonogram(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return words[0].slice(0, 2).toUpperCase();
}

export const SpoolThumb = memo(function SpoolThumb({
  hex,
  colors,
  monogramFrom,
  size = 44,
  className = "",
}: SpoolThumbProps) {
  const normalizedColors = (colors ?? [])
    .map((c) => c?.trim())
    .filter((c): c is string => Boolean(c));
  const color = normalizedColors[0] || hex.trim();
  const effectiveColors =
    normalizedColors.length > 0 ? normalizedColors : color ? [color] : [];

  if (!color) {
    return (
      <div
        aria-hidden="true"
        data-testid="spool-thumb"
        className={`shrink-0 rounded-full bg-[var(--color-accent)]/20 flex items-center justify-center font-bold text-[var(--color-accent)] leading-none select-none ${className}`}
        style={{ width: size, height: size, fontSize: size * 0.2 }}
      >
        {getMonogram(monogramFrom)}
      </div>
    );
  }

  return (
    <div
      data-testid="spool-thumb"
      className={`shrink-0 rounded-full p-0.5 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] ${className}`}
      style={{ width: size, height: size }}
    >
      <SpoolIcon color={color} colors={effectiveColors} size={size - 4} />
    </div>
  );
});

export { FALLBACK_HEX };
