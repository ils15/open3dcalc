import { useEffect, useState, type ReactElement, type RefObject } from "react";
import { useTranslation } from "react-i18next";

import { useCurrency } from "@/shared/hooks/useCurrency";

export interface PinnedPriceBarProps {
  /** Price card this bar stands in for once it scrolls out of view. */
  readonly heroRef: RefObject<HTMLElement | null>;
  readonly price: number;
  readonly profit: number;
}

/**
 * Keeps price and profit in sight while the results column scrolls with the
 * page. It takes no height, so showing it never moves the cards. Hidden from
 * assistive tech because the price card it repeats is still in the document.
 */
export function PinnedPriceBar({
  heroRef,
  price,
  profit,
}: PinnedPriceBarProps): ReactElement {
  const { t } = useTranslation();
  const { format } = useCurrency();
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (entry) setPinned(!entry.isIntersecting);
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [heroRef]);

  return (
    <div
      aria-hidden="true"
      className="sticky top-[calc(var(--calc-sticky-top,4.5rem)-1rem)] z-20 h-0 before:absolute before:-inset-x-px before:-top-10 before:h-14 before:bg-[var(--surface-canvas)] before:content-none data-[pinned=true]:before:content-['']"
      data-pinned={pinned}
    >
      {pinned && (
        <div
          data-testid="pinned-price-bar"
          className="relative flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--surface-raised)] px-4 py-2.5 shadow-[var(--shadow-md)]"
        >
          <span className="min-w-0">
            <span className="block text-[11px] text-[var(--text-secondary)]">
              {t("results.sellPrice")}
            </span>
            <span className="block text-lg font-bold tabular-nums text-[var(--accent)]">
              {format(price)}
            </span>
          </span>
          <span className="min-w-0 text-right">
            <span className="block text-[11px] text-[var(--text-secondary)]">
              {t("results.netProfit")}
            </span>
            <span
              className={`block text-sm font-bold tabular-nums ${profit < 0 ? "text-[var(--critical)]" : "text-[var(--positive)]"}`}
            >
              {format(profit)}
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
