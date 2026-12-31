import type { Marketplace } from "@/shared/types";

export type { Marketplace };

/** Last date the built-in marketplace fee presets were reviewed (YYYY-MM-DD). */
export const MARKETPLACE_FEES_LAST_VERIFIED = "2026-12-30";

/** Recommended maximum interval (days) before re-checking marketplace fees. */
export const MARKETPLACE_FEES_MAX_AGE_DAYS = 90;

/**
 * Returns `true` when `verifiedDate` (YYYY-MM-DD) is missing, invalid, or
 * older than `maxAgeDays` relative to `now`.
 */
export function isMarketplaceFeesStale(
  verifiedDate: string = MARKETPLACE_FEES_LAST_VERIFIED,
  now: Date = new Date(),
  maxAgeDays: number = MARKETPLACE_FEES_MAX_AGE_DAYS,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(verifiedDate)) return true;
  const parsed = Date.parse(`${verifiedDate}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return true;
  const diffDays = (now.getTime() - parsed) / (1000 * 60 * 60 * 24);
  return diffDays > maxAgeDays;
}

// Thumbnails are original stylized artwork (shopping-bag silhouettes with
// characteristic brand colors) — NOT registered trademark logos.
export const marketplaces: Marketplace[] = [
  {
    id: "direct",
    name: "Venda Direta",
    feePercent: 0,
    feeFixed: 0,
    hasFreeShipping: false,
    logo: "/images/marketplaces/direct.svg",
  },
  {
    id: "shopee_ate79",
    name: "Shopee (até R$79)",
    feePercent: 20,
    feeFixed: 4,
    hasFreeShipping: true,
    shippingFeePercent: 0,
    logo: "/images/marketplaces/shopee_ate79.svg",
  },
  {
    id: "shopee_80mais",
    name: "Shopee (R$80+)",
    feePercent: 14,
    feeFixed: 16,
    hasFreeShipping: true,
    shippingFeePercent: 0,
    logo: "/images/marketplaces/shopee_80mais.svg",
  },
  {
    id: "mercadolivre",
    name: "Mercado Livre",
    feePercent: 16,
    feeFixed: 6.5,
    hasFreeShipping: true,
    shippingFeePercent: 0,
    logo: "/images/marketplaces/mercadolivre.svg",
  },
  {
    id: "amazon",
    name: "Amazon",
    feePercent: 15,
    feeFixed: 0,
    hasFreeShipping: false,
    logo: "/images/marketplaces/amazon.svg",
  },
  {
    id: "etsy",
    name: "Etsy",
    feePercent: 6.5,
    feeFixed: 3,
    hasFreeShipping: false,
    logo: "/images/marketplaces/etsy.svg",
  },
  {
    id: "shein",
    name: "Shein",
    feePercent: 16,
    feeFixed: 0,
    hasFreeShipping: true,
    logo: "/images/marketplaces/shein.svg",
  },
  {
    id: "tiktok_shop",
    name: "TikTok Shop",
    feePercent: 6,
    feeFixed: 4,
    hasFreeShipping: false,
    logo: "/images/marketplaces/tiktokshop.svg",
  },
  {
    id: "magalu",
    name: "Magalu",
    feePercent: 16,
    feeFixed: 0,
    hasFreeShipping: false,
    logo: "/images/marketplaces/magalu.svg",
  },
  {
    id: "balcao",
    name: "Balcão / retirada",
    feePercent: 0,
    feeFixed: 0,
    hasFreeShipping: false,
    logo: "/images/marketplaces/balcao.svg",
  },
];

export function findMarketplace(
  id: string,
  availableMarketplaces: readonly Marketplace[] = marketplaces,
): Marketplace | undefined {
  return (
    availableMarketplaces.find((m) => m.id === id) ??
    marketplaces.find((m) => m.id === id)
  );
}

export function getMarketplace(
  id: string,
  availableMarketplaces: readonly Marketplace[] = marketplaces,
): Marketplace {
  return findMarketplace(id, availableMarketplaces) ?? marketplaces[0];
}

export function calculateMarketplaceFee(
  price: number,
  market: Marketplace,
): { fee: number; feePercent: number } {
  const percentFee = price * (market.feePercent / 100);
  const totalFee = percentFee + market.feeFixed;
  return { fee: totalFee, feePercent: market.feePercent };
}
