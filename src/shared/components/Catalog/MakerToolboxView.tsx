import { useMemo, useState, type ReactElement } from "react";
import { AlertTriangle, Check, Gauge, Ruler, Scale, Wrench } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BRAND_TARE_GRAMS, lookupBrandTare } from "@/shared/lib/brandTare";
import {
  calculateFailureRate,
  compareFailureModels,
} from "@/shared/lib/failureRate";
import {
  DEFAULT_SPOOL_DIAMETER_MM,
  metersFromGrams,
  remainingNetGrams,
} from "@/shared/lib/filamentRemaining";
import { resolveFilamentDensity } from "@/shared/lib/filamentProfiles";
import {
  computeRecommendedHoleDiameter,
  computeVolumetricFlow,
  HEAT_SET_INSERTS,
  type FitType,
  type ToolboxMaterial,
} from "@/shared/lib/holeTolerance";
import { useFilamentInventory } from "@/shared/stores/filamentInventory";

const MATERIALS: readonly ToolboxMaterial[] = [
  "PLA",
  "PETG",
  "ABS",
  "ASA",
  "TPU",
];

const FIT_LABELS: Record<FitType, { labelKey: string; descKey: string }> = {
  clearance_loose: {
    labelKey: "makerToolbox.fit.clearanceLoose.label",
    descKey: "makerToolbox.fit.clearanceLoose.desc",
  },
  snug_fit: {
    labelKey: "makerToolbox.fit.snugFit.label",
    descKey: "makerToolbox.fit.snugFit.desc",
  },
  press_fit: {
    labelKey: "makerToolbox.fit.pressFit.label",
    descKey: "makerToolbox.fit.pressFit.desc",
  },
};

const HOTEND_TIER_LABEL = {
  standard_ptfe: {
    nameKey: "makerToolbox.hotend.standardPtfe",
    tone: "text-positive bg-positive-subtle border-positive/30",
  },
  all_metal: {
    nameKey: "makerToolbox.hotend.allMetal",
    tone: "text-accent bg-accent-subtle border-accent/30",
  },
  high_flow: {
    nameKey: "makerToolbox.hotend.highFlow",
    tone: "text-warning bg-warning-subtle border-warning/30",
  },
  ultra_high_flow: {
    nameKey: "makerToolbox.hotend.ultraHighFlow",
    tone: "text-critical bg-critical-subtle border-critical/30",
  },
} as const;

export function MakerToolboxView(): ReactElement {
  const { t } = useTranslation();
  // 1. Hole Tolerance & Heat-Set Inserts
  const [material, setMaterial] = useState<ToolboxMaterial>("PLA");
  const [fitType, setFitType] = useState<FitType>("snug_fit");
  const [nominalDiameterMm, setNominalDiameterMm] = useState<number>(4);

  const holeResult = useMemo(
    () => computeRecommendedHoleDiameter(nominalDiameterMm, material, fitType),
    [nominalDiameterMm, material, fitType],
  );

  // 2. Kitchen Scale Spool Checker
  const spools = useFilamentInventory((s) => s.spools ?? []);
  const updateSpool = useFilamentInventory((s) => s.updateSpool);
  const [selectedSpoolId, setSelectedSpoolId] = useState<string>("");
  const [brandInput, setBrandInput] = useState<string>("Bambu Lab");
  const [manualTareGrams, setManualTareGrams] = useState<number>(250);
  const [grossScaleGrams, setGrossScaleGrams] = useState<number>(680);
  const [spoolMaterial, setSpoolMaterial] = useState<string>("PLA");
  const [spoolUpdatedId, setSpoolUpdatedId] = useState<string | null>(null);

  const selectedSpool = useMemo(
    () => spools.find((s) => s.id === selectedSpoolId) ?? null,
    [spools, selectedSpoolId],
  );

  const effectiveTare = useMemo(() => {
    const brandTare = selectedSpool
      ? lookupBrandTare(selectedSpool.brand)
      : lookupBrandTare(brandInput);
    return brandTare > 0 ? brandTare : manualTareGrams;
  }, [selectedSpool, brandInput, manualTareGrams]);

  const activeMaterialForScale = selectedSpool?.material ?? spoolMaterial;
  const netRemainingGrams = useMemo(
    () =>
      remainingNetGrams(
        {
          brand: selectedSpool?.brand ?? brandInput,
          material: activeMaterialForScale,
          weightGrams: grossScaleGrams,
        },
        effectiveTare,
      ),
    [
      selectedSpool?.brand,
      brandInput,
      activeMaterialForScale,
      grossScaleGrams,
      effectiveTare,
    ],
  );
  const remainingMetersEstimate = useMemo(
    () =>
      metersFromGrams(
        netRemainingGrams,
        resolveFilamentDensity(activeMaterialForScale),
        selectedSpool?.diameterMm ?? DEFAULT_SPOOL_DIAMETER_MM,
      ),
    [netRemainingGrams, activeMaterialForScale, selectedSpool?.diameterMm],
  );

  const handleUpdateStockFromScale = () => {
    if (!selectedSpool) return;
    updateSpool(selectedSpool.id, {
      weightGrams: Number(netRemainingGrams.toFixed(1)),
    });
    setSpoolUpdatedId(selectedSpool.id);
    setTimeout(() => setSpoolUpdatedId(null), 2200);
  };

  // 4. Failure Rate Tracker (linear vs. geometric expectation model)
  const [successfulPrints, setSuccessfulPrints] = useState<number>(18);
  const [failedPrints, setFailedPrints] = useState<number>(2);
  const [avgGramsPerFailure, setAvgGramsPerFailure] = useState<number>(35);
  const failureRateResult = useMemo(
    () =>
      calculateFailureRate({
        successfulPrints,
        failedPrints,
        avgGramsPerFailure,
      }),
    [successfulPrints, failedPrints, avgGramsPerFailure],
  );
  const failureModelComparison = useMemo(
    () => compareFailureModels(failureRateResult.failureRatePercent ?? 0),
    [failureRateResult.failureRatePercent],
  );

  // 3. Volumetric Flow Rate Calculator
  const [layerHeightMm, setLayerHeightMm] = useState<number>(0.2);
  const [lineWidthMm, setLineWidthMm] = useState<number>(0.42);
  const [printSpeedMmS, setPrintSpeedMmS] = useState<number>(180);

  const flowResult = useMemo(
    () => computeVolumetricFlow(layerHeightMm, lineWidthMm, printSpeedMmS),
    [layerHeightMm, lineWidthMm, printSpeedMmS],
  );
  const tierMeta = HOTEND_TIER_LABEL[flowResult.tier];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border-subtle bg-surface-raised p-4 sm:p-5">
        <div className="flex items-center gap-2.5 mb-1">
          <Wrench className="w-5 h-5 text-accent" aria-hidden="true" />
          <h2 className="text-base font-bold text-text-primary">
            {t("makerToolbox.title")}
          </h2>
        </div>
        <p className="text-xs text-text-secondary">
          {t("makerToolbox.subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Tool 1: Hole Tolerance & Heat-Set Inserts */}
        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Ruler className="w-4 h-4 text-accent" aria-hidden="true" />
            <h3 className="text-sm font-bold text-text-primary">
              {t("makerToolbox.holeTitle")}
            </h3>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MATERIALS.map((mat) => (
              <button
                key={mat}
                type="button"
                onClick={() => setMaterial(mat)}
                className={`min-h-11 sm:min-h-8 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-lg tabular-nums text-xs font-bold border transition-colors ${
                  material === mat
                    ? "border-accent bg-accent-subtle text-accent"
                    : "border-border-subtle bg-surface-sunken text-text-secondary hover:text-text-primary"
                }`}
              >
                {mat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-[10px] uppercase text-text-muted block">
                {t("makerToolbox.nominalDiameter")}
              </span>
              <input
                type="number"
                step="0.1"
                min={0.5}
                value={nominalDiameterMm}
                onChange={(e) =>
                  setNominalDiameterMm(Number(e.target.value) || 0.5)
                }
                className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-3 py-2 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[10px] uppercase text-text-muted block">
                {t("makerToolbox.fitType")}
              </span>
              <select
                value={fitType}
                onChange={(e) => setFitType(e.target.value as FitType)}
                className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-3 py-2 text-xs font-semibold text-text-primary outline-none focus:border-accent"
              >
                {(Object.keys(FIT_LABELS) as FitType[]).map((key) => (
                  <option key={key} value={key}>
                    {t(FIT_LABELS[key].labelKey)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="rounded-xl border border-accent/30 bg-accent-subtle p-3.5 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase text-text-muted block">
                {t("makerToolbox.modelInCad", {
                  fit: t(FIT_LABELS[fitType].descKey),
                })}
              </span>
              <span className="text-xl font-extrabold tabular-nums text-accent">
                Ø {holeResult.cadHoleMm.toFixed(2)} mm
              </span>
            </div>
            <div className="text-right tabular-nums text-xs text-text-secondary">
              <div>
                {t("makerToolbox.compensation")}{" "}
                <strong className="text-text-primary">
                  {holeResult.offsetMm >= 0 ? "+" : ""}
                  {holeResult.offsetMm.toFixed(2)} mm
                </strong>
              </div>
              <div className="text-[10px] text-text-muted mt-0.5">
                {t(`makerToolbox.shrinkage.${material}`)}
              </div>
            </div>
          </div>

          <div>
            <span className="text-[10px] uppercase text-text-muted font-bold block mb-2">
              {t("makerToolbox.insertsTitle")}
            </span>
            <div className="overflow-x-auto rounded-xl border border-border-subtle">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-surface-sunken border-b border-border-subtle text-[10px] uppercase text-text-muted">
                    <th className="py-2 px-3">{t("makerToolbox.thread")}</th>
                    <th className="py-2 px-3">{t("makerToolbox.cadHole")}</th>
                    <th className="py-2 px-3">{t("makerToolbox.minDepth")}</th>
                    <th className="py-2 px-3">{t("makerToolbox.minWall")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle tabular-nums">
                  {HEAT_SET_INSERTS.map((row) => (
                    <tr
                      key={row.thread}
                      className="hover:bg-surface-overlay/40"
                    >
                      <td className="py-1.5 px-3 font-bold text-text-primary">
                        {row.thread}
                      </td>
                      <td className="py-1.5 px-3 font-bold text-accent">
                        {row.holeDiameterMm.toFixed(1)} mm
                      </td>
                      <td className="py-1.5 px-3 text-text-secondary">
                        {row.minHoleDepthMm.toFixed(1)} mm
                      </td>
                      <td className="py-1.5 px-3 text-text-secondary">
                        {row.minWallThicknessMm.toFixed(1)} mm
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Tool 2 & 3 Right Column */}
        <div className="space-y-5">
          {/* Tool 2: Kitchen Scale Spool Checker */}
          <section className="rounded-2xl border border-border-subtle bg-surface-raised p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-positive" aria-hidden="true" />
              <h3 className="text-sm font-bold text-text-primary">
                {t("makerToolbox.scaleTitle")}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {spools.length > 0 && (
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-[10px] uppercase text-text-muted block">
                    {t("makerToolbox.mySpool")}
                  </span>
                  <select
                    value={selectedSpoolId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedSpoolId(id);
                      const found = spools.find((s) => s.id === id);
                      if (found) {
                        setBrandInput(found.brand);
                        setSpoolMaterial(found.material);
                      }
                    }}
                    className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-3 py-2 text-xs font-semibold text-text-primary outline-none focus:border-accent"
                  >
                    <option value="">{t("makerToolbox.manualOption")}</option>
                    {spools.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.brand} · {sp.material} ({sp.color}) —{" "}
                        {t("makerToolbox.currentWeight", {
                          grams: Math.round(sp.weightGrams),
                        })}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.grossWeight")}
                </span>
                <input
                  type="number"
                  min={0}
                  value={grossScaleGrams}
                  onChange={(e) =>
                    setGrossScaleGrams(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-3 py-2 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.brandTare")}
                </span>
                <select
                  value={
                    lookupBrandTare(brandInput) > 0 ? brandInput : "__custom__"
                  }
                  onChange={(e) => {
                    if (e.target.value === "__custom__") {
                      setBrandInput("");
                    } else {
                      setBrandInput(e.target.value);
                    }
                  }}
                  className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-3 py-2 text-xs font-semibold text-text-primary outline-none focus:border-accent"
                >
                  {BRAND_TARE_GRAMS.map((entry) => (
                    <option key={entry.brand} value={entry.brand}>
                      {entry.brand} (
                      {t("makerToolbox.tareGrams", { grams: entry.tareGrams })})
                    </option>
                  ))}
                  <option value="__custom__">
                    {t("makerToolbox.manualTare")}
                  </option>
                </select>
              </label>

              {lookupBrandTare(brandInput) === 0 && (
                <label className="block space-y-1">
                  <span className="text-[10px] uppercase text-text-muted block">
                    {t("makerToolbox.manualTareGrams")}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={manualTareGrams}
                    onChange={(e) =>
                      setManualTareGrams(
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-3 py-2 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
                  />
                </label>
              )}
            </div>

            <div className="rounded-xl border border-positive/30 bg-positive-subtle p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.netRemaining", { grams: effectiveTare })}
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-extrabold tabular-nums text-positive">
                    {netRemainingGrams.toFixed(0)} g
                  </span>
                  <span className="text-xs tabular-nums text-text-secondary">
                    ≈ {remainingMetersEstimate.toFixed(1)} m (
                    {activeMaterialForScale})
                  </span>
                </div>
              </div>

              {selectedSpool && (
                <button
                  type="button"
                  onClick={handleUpdateStockFromScale}
                  className="inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 rounded-lg bg-[var(--color-accent-fill)] px-3 py-1.5 text-xs font-bold text-[var(--color-accent-fill-fg)] hover:brightness-110 transition-all font-display"
                >
                  {spoolUpdatedId === selectedSpool.id ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{t("makerToolbox.stockUpdated")}</span>
                    </>
                  ) : (
                    <span>{t("makerToolbox.updateStock")}</span>
                  )}
                </button>
              )}
            </div>

            <p className="text-[10px] text-text-muted">
              {t("inventory.tareSourceNote")}
            </p>
          </section>

          {/* Tool 3: Volumetric Flow Rate Calculator */}
          <section className="rounded-2xl border border-border-subtle bg-surface-raised p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-warning" aria-hidden="true" />
              <h3 className="text-sm font-bold text-text-primary">
                {t("makerToolbox.flowTitle")}
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.layer")}
                </span>
                <input
                  type="number"
                  step="0.02"
                  min={0.05}
                  value={layerHeightMm}
                  onChange={(e) =>
                    setLayerHeightMm(Number(e.target.value) || 0.2)
                  }
                  className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-2.5 py-2 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.line")}
                </span>
                <input
                  type="number"
                  step="0.02"
                  min={0.1}
                  value={lineWidthMm}
                  onChange={(e) =>
                    setLineWidthMm(Number(e.target.value) || 0.42)
                  }
                  className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-2.5 py-2 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.speed")}
                </span>
                <input
                  type="number"
                  step="10"
                  min={10}
                  value={printSpeedMmS}
                  onChange={(e) =>
                    setPrintSpeedMmS(Number(e.target.value) || 60)
                  }
                  className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-2.5 py-2 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
                />
              </label>
            </div>

            <div
              className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2 ${tierMeta.tone}`}
            >
              <div>
                <span className="text-[10px] uppercase block opacity-85">
                  {t("makerToolbox.requiredFlow")}
                </span>
                <span className="text-xl font-extrabold tabular-nums">
                  {flowResult.flowMm3PerSec.toFixed(2)} mm³/s
                </span>
              </div>
              <div className="text-right text-[11px] font-semibold">
                <div>{t(tierMeta.nameKey)}</div>
                <div className="tabular-nums text-[10px] opacity-85">
                  {t("makerToolbox.allMetalCeiling")}{" "}
                  {flowResult.maxSafeSpeedForAllMetalMmPerSec} mm/s · High-Flow:{" "}
                  {flowResult.maxSafeSpeedForHighFlowMmPerSec} mm/s
                </div>
              </div>
            </div>
          </section>

          {/* 4. Failure Rate Tracker */}
          <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-text-primary">
              <AlertTriangle
                className="h-4 w-4 text-warning shrink-0"
                aria-hidden="true"
              />
              <span>{t("makerToolbox.failureTitle")}</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.failureSuccess")}
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={successfulPrints}
                  onChange={(e) =>
                    setSuccessfulPrints(
                      Math.max(0, Math.floor(Number(e.target.value) || 0)),
                    )
                  }
                  className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-2.5 py-2 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.failureFailed")}
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={failedPrints}
                  onChange={(e) =>
                    setFailedPrints(
                      Math.max(0, Math.floor(Number(e.target.value) || 0)),
                    )
                  }
                  className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-2.5 py-2 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.failureAvgGrams")}
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={avgGramsPerFailure}
                  onChange={(e) =>
                    setAvgGramsPerFailure(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="min-h-11 sm:min-h-9 w-full rounded-lg border border-border-subtle bg-surface-sunken px-2.5 py-2 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
                />
              </label>
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface-sunken p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase text-text-muted block">
                  {t("makerToolbox.failureObserved")}
                </span>
                <span className="text-xl font-extrabold tabular-nums text-text-primary">
                  {failureRateResult.failureRatePercent === null
                    ? t("makerToolbox.failureNoData")
                    : `${failureRateResult.failureRatePercent.toFixed(1)}%`}
                </span>
              </div>
              <div className="text-right text-[11px] font-semibold text-text-secondary">
                <div className="tabular-nums">
                  {t("makerToolbox.failureWaste")}{" "}
                  {failureRateResult.wastedGrams.toFixed(0)} g
                </div>
                <div className="tabular-nums text-[10px] text-text-muted">
                  {t("makerToolbox.failureLinearVsGeo", {
                    linear: failureModelComparison.linearMultiplier.toFixed(3),
                    geo:
                      failureModelComparison.geometricMultiplier !== null
                        ? failureModelComparison.geometricMultiplier.toFixed(3)
                        : "∞",
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
