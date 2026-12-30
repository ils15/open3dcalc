import { DollarSign } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCallback } from "react";
import { InputGroup } from "@/shared/components/ui/InputGroup";
import { Select } from "@/shared/components/ui/Select";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useCatalogStore } from "@/shared/stores/catalogStore";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { SectionHeader } from "./SectionHeader";
import { VolumeDiscountPanel } from "./VolumeDiscountPanel";
import { DerivedMarginDisplay } from "../DerivedMarginDisplay";
import { isFieldVisibleForLevel } from "../Calculator.constants";
import { MarketplaceComparison } from "../MarketplaceComparison";
import { markupAfterDiscount } from "@/shared/lib/volumeDiscount";
import { resolveMarketplaceImageSource } from "@/shared/components/marketplaceImageSource";

const MARKUP_PRESETS = [100, 150, 200, 250, 300, 500];

export function SalesSection({ step }: { step?: number }) {
  const { t, i18n } = useTranslation();
  const store = useCalculatorStore();
  const catalogMarketplaces = useCatalogStore((s) => s.marketplaces);
  const { symbol: currencySymbol, format: formatAmount } = useCurrency();
  const isFDM = store.activeTab === "fdm";
  const locale = i18n.language?.startsWith("en") ? "en-US" : "pt-BR";

  const handleInput = (value: string, setter: (v: number) => void) => {
    setter(value === "" ? 0 : parseFloat(value) || 0);
  };

  const isFieldVisible = useCallback(
    (sectionId: string, fieldId: string) =>
      isFieldVisibleForLevel(
        store.calcLevel,
        store.hiddenFields,
        sectionId,
        fieldId,
      ),
    [store.calcLevel, store.hiddenFields],
  );

  const handleMarketplaceChange = (id: string) => {
    const mp = catalogMarketplaces.find((m) => m.id === id);
    if (mp) store.setSelectedMarketplace(mp);
  };

  // The extras total ("Custos Extras" slot of the Example) is this section's
  // own result field: `result.extrasCost` (calculator.ts), charted as
  // `results.extrasCost` by useFinancialBreakdown. It is omitted until a
  // result exists rather than rendered as a dash.
  const extrasTotal = store.results?.extrasCost;
  const metric =
    extrasTotal !== undefined && Number.isFinite(extrasTotal)
      ? `${t("calc.sectionMetric.totalExtras")}: ${formatAmount(extrasTotal)}`
      : undefined;

  const sales = isFDM ? store.fdmSales : store.resinSales;
  const discountOnPrice = sales.volumeDiscountOnPrice === true;

  // One flowing grid (Example reference): every visible field packs into a
  // 3-col row instead of stacked pairs with an empty cell when its partner is
  // hidden by the quick level.
  const salesFields = (
    <>
      <InputGroup
        label={t("calc.quantity")}
        value={store.quantity}
        onChange={(v) =>
          handleInput(v, (val) => store.setQuantity(val > 0 ? val : 1))
        }
        type="number"
        unit="un"
        tooltip={t("tooltip.quantity")}
      />
      {isFieldVisible("sales", "infillPercent") && (
        <InputGroup
          label={t("calc.infillPercent")}
          value={store.infillPercent}
          onChange={(v) => handleInput(v, (val) => store.setInfillPercent(val))}
          type="number"
          unit="%"
          tooltip={t("tooltip.infillPercent")}
        />
      )}
      {isFieldVisible("sales", "extrasCost") && (
        <InputGroup
          label={t("calc.extras")}
          value={
            isFDM ? store.fdmExtras.extrasCost : store.resinExtras.extrasCost
          }
          onChange={(v) =>
            handleInput(v, (val) =>
              isFDM
                ? store.setFdmExtras({ extrasCost: val })
                : store.setResinExtras({ extrasCost: val }),
            )
          }
          type="number"
          prefix={currencySymbol}
          tooltip={t("tooltip.extras")}
        />
      )}
      <InputGroup
        label={t("calc.packaging")}
        value={
          isFDM ? store.fdmSales.packagingCost : store.resinSales.packagingCost
        }
        onChange={(v) =>
          handleInput(v, (val) =>
            isFDM
              ? store.setFdmSales({
                  ...store.fdmSales,
                  packagingCost: val,
                })
              : store.setResinSales({
                  ...store.resinSales,
                  packagingCost: val,
                }),
          )
        }
        type="number"
        prefix={currencySymbol}
        tooltip={t("tooltip.packaging")}
      />
      {isFieldVisible("sales", "shippingCost") && (
        <InputGroup
          label={t("calc.shipping")}
          value={
            isFDM ? store.fdmSales.shippingCost : store.resinSales.shippingCost
          }
          onChange={(v) =>
            handleInput(v, (val) =>
              isFDM
                ? store.setFdmSales({
                    ...store.fdmSales,
                    shippingCost: val,
                  })
                : store.setResinSales({
                    ...store.resinSales,
                    shippingCost: val,
                  }),
            )
          }
          type="number"
          prefix={currencySymbol}
          tooltip={t("tooltip.shipping")}
        />
      )}
      {isFieldVisible("sales", "marketplace") && (
        <div className="min-w-0">
          <Select
            label={t("calc.marketplace")}
            value={store.selectedMarketplace.id}
            onChange={handleMarketplaceChange}
            options={catalogMarketplaces.map((m) => ({
              label: m.name,
              value: m.id,
              image: resolveMarketplaceImageSource(m.logo) ?? undefined,
              subtitle: `${m.feePercent}% + ${currencySymbol} ${m.feeFixed}`,
            }))}
            search
          />
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            {t("calc.marketplaceFeeFixedHint")}
          </p>
        </div>
      )}
      {isFieldVisible("sales", "taxPercent") && (
        <InputGroup
          label={t("calc.taxPercent")}
          value={
            isFDM ? store.fdmSales.taxPercent : store.resinSales.taxPercent
          }
          onChange={(v) =>
            handleInput(v, (val) =>
              isFDM
                ? store.setFdmSales({
                    ...store.fdmSales,
                    taxPercent: val,
                  })
                : store.setResinSales({
                    ...store.resinSales,
                    taxPercent: val,
                  }),
            )
          }
          type="number"
          unit="%"
          tooltip={t("tooltip.taxPercent")}
        />
      )}
      {isFieldVisible("sales", "marketplaceFeePercent") && (
        <InputGroup
          label={t("bento.fields.fee")}
          value={
            isFDM
              ? store.fdmSales.marketplaceFeePercent
              : store.resinSales.marketplaceFeePercent
          }
          onChange={(v) =>
            handleInput(v, (val) =>
              isFDM
                ? store.setFdmSales({
                    ...store.fdmSales,
                    marketplaceFeePercent: val,
                  })
                : store.setResinSales({
                    ...store.resinSales,
                    marketplaceFeePercent: val,
                  }),
            )
          }
          type="number"
          unit="%"
          tooltip={t("tooltip.marketplaceFee")}
        />
      )}
    </>
  );

  return (
    <div className="surface rounded-xl p-3 sm:p-5">
      <SectionHeader
        Icon={DollarSign}
        title={t("calc.sales")}
        step={step}
        subtitle={t("calc.sectionDesc.sales")}
        metric={metric}
      />
      <div className="space-y-3">
        <div className="grid grid-cols-1 @pair:grid-cols-2 @form:grid-cols-2 @form3:grid-cols-3 gap-3 items-start">
          {salesFields}
        </div>

        {(store.quantity > 1 || discountOnPrice) && (
          <VolumeDiscountPanel
            quantity={store.quantity}
            sales={sales}
            onChange={isFDM ? store.setFdmSales : store.setResinSales}
          />
        )}

        {/* Markup presets + margin + real-margin readout share ONE compact
            band (Example reference), instead of two stacked full-width boxes. */}
        {isFieldVisible("sales", "markupPresets") && (
          <div className="surface rounded-xl p-3.5 sm:p-4 grid grid-cols-1 @form:grid-cols-2 gap-3 items-start">
            <div>
              <div className="text-xs sm:text-sm text-[var(--color-text-secondary)] mb-1.5">
                {t("calc.markupPresets")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MARKUP_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    onClick={() =>
                      isFDM
                        ? store.setFdmSales({
                            ...store.fdmSales,
                            profitMarginPercent: pct,
                          })
                        : store.setResinSales({
                            ...store.resinSales,
                            profitMarginPercent: pct,
                          })
                    }
                    className={`px-3 min-h-[44px] text-[11px] sm:text-xs rounded-md transition-all flex items-center ${
                      (isFDM
                        ? store.fdmSales.profitMarginPercent
                        : store.resinSales.profitMarginPercent) === pct
                        ? "bg-[var(--accent-fill)] text-[var(--accent-fill-fg)]"
                        : "bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
            <div>
              <InputGroup
                label={t("calc.profitMargin")}
                value={
                  isFDM
                    ? store.fdmSales.profitMarginPercent
                    : store.resinSales.profitMarginPercent
                }
                onChange={(v) =>
                  handleInput(v, (val) =>
                    isFDM
                      ? store.setFdmSales({
                          ...store.fdmSales,
                          profitMarginPercent: val,
                        })
                      : store.setResinSales({
                          ...store.resinSales,
                          profitMarginPercent: val,
                        }),
                  )
                }
                type="number"
                unit="%"
                tooltip={t("tooltip.profitMargin")}
              />
              <DerivedMarginDisplay
                profit={store.results?.profit}
                sellPrice={store.results?.sellPrice}
                label={t("calc.actualMargin")}
                helper={t("tooltip.profitMargin")}
                locale={locale}
                testId="classic-derived-real-margin"
              />
            </div>
          </div>
        )}
        {!isFieldVisible("sales", "markupPresets") && (
          <div className="grid grid-cols-1 @pair:grid-cols-2 @form:grid-cols-2 gap-3">
            <InputGroup
              label={t("calc.profitMargin")}
              value={
                isFDM
                  ? store.fdmSales.profitMarginPercent
                  : store.resinSales.profitMarginPercent
              }
              onChange={(v) =>
                handleInput(v, (val) =>
                  isFDM
                    ? store.setFdmSales({
                        ...store.fdmSales,
                        profitMarginPercent: val,
                      })
                    : store.setResinSales({
                        ...store.resinSales,
                        profitMarginPercent: val,
                      }),
                )
              }
              type="number"
              unit="%"
              tooltip={t("tooltip.profitMargin")}
            />
          </div>
        )}
        {store.results && (
          <MarketplaceComparison
            totalCost={store.results.totalCost}
            marginPercent={markupAfterDiscount(sales, store.quantity)}
            taxPercent={
              isFDM ? store.fdmSales.taxPercent : store.resinSales.taxPercent
            }
            marketplaces={catalogMarketplaces}
            selectedMarketplaceId={store.selectedMarketplace.id}
            onUseMarketplace={store.setSelectedMarketplace}
          />
        )}
      </div>
    </div>
  );
}
