import { useTranslation } from "react-i18next";
import { InputGroup } from "@/shared/components/ui/InputGroup";
import { SwitchRow } from "@/shared/components/ui/SwitchRow";
import { priceDiscountPercent } from "@/shared/lib/volumeDiscount";
import type { SalesParameters, VolumeDiscount } from "@/shared/types";

interface VolumeDiscountPanelProps {
  quantity: number;
  sales: SalesParameters;
  onChange: (sales: SalesParameters) => void;
}

const toNumber = (value: string): number =>
  Math.max(0, Number.parseFloat(value) || 0);

/** Lets the owner decide whether bigger orders get a lower unit price. */
export function VolumeDiscountPanel({
  quantity,
  sales,
  onChange,
}: VolumeDiscountPanelProps): React.ReactElement {
  const { t } = useTranslation();
  const enabled = sales.volumeDiscountOnPrice === true;
  const tiers = sales.volumeDiscounts;

  const updateTier = (index: number, patch: Partial<VolumeDiscount>) =>
    onChange({
      ...sales,
      volumeDiscounts: tiers.map((tier, i) =>
        i === index ? { ...tier, ...patch } : tier,
      ),
    });

  return (
    <div className="surface rounded-xl p-3.5 sm:p-4">
      <SwitchRow
        label={t("calc.volumeDiscount.toggle")}
        offHint={t("calc.volumeDiscount.off")}
        checked={enabled}
        onChange={(volumeDiscountOnPrice) =>
          onChange({ ...sales, volumeDiscountOnPrice })
        }
      />
      {enabled && (
        <div className="mt-3 space-y-3">
          {tiers.map((tier, index) => (
            <div
              key={index}
              role="group"
              aria-label={t("calc.volumeDiscount.tier", { number: index + 1 })}
              className="grid grid-cols-2 gap-3"
            >
              <InputGroup
                label={t("calc.volumeDiscount.from")}
                value={tier.minQuantity}
                onChange={(v) =>
                  updateTier(index, { minQuantity: Math.round(toNumber(v)) })
                }
                type="number"
                min={1}
                unit={t("calc.volumeDiscount.parts")}
              />
              <InputGroup
                label={t("calc.volumeDiscount.discount")}
                value={tier.discountPercent}
                onChange={(v) =>
                  updateTier(index, {
                    discountPercent: Math.min(100, toNumber(v)),
                  })
                }
                type="number"
                min={0}
                max={100}
                unit="%"
              />
            </div>
          ))}
          <p
            role="status"
            className="text-[13px] font-semibold text-[var(--color-text-primary)]"
          >
            {t("calc.volumeDiscount.current", {
              quantity,
              percent: priceDiscountPercent(sales, quantity),
            })}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {t("calc.volumeDiscount.hint")}
          </p>
        </div>
      )}
    </div>
  );
}
