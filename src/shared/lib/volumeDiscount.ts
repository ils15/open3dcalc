import { getBulkDiscount } from "@/shared/lib/calculator";
import type { SalesParameters } from "@/shared/types";

/** Tier discount (%) the customer gets on the price: 0 while the switch is off. */
export function priceDiscountPercent(
  sales: SalesParameters,
  quantity: number,
): number {
  if (sales.volumeDiscountOnPrice !== true || !(quantity > 1)) return 0;
  return getBulkDiscount(quantity, sales.volumeDiscounts);
}

/** Markup left after that discount, for tools that price from cost + markup. */
export function markupAfterDiscount(
  sales: SalesParameters,
  quantity: number,
): number {
  const discount = priceDiscountPercent(sales, quantity);
  if (discount === 0) return sales.profitMarginPercent;
  return (
    ((1 + sales.profitMarginPercent / 100) * (1 - discount / 100) - 1) * 100
  );
}
