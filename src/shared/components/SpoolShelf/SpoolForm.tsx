import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence } from "framer-motion";
import { PackageCheck, X } from "lucide-react";
import { useReducedMotion } from "@/shared/hooks/useReducedMotion";
import { InputGroup } from "@/shared/components/ui/InputGroup";
import { filamentBrands } from "@/shared/lib/filamentBrands";
import { Select } from "@/shared/components/ui/Select";
import {
  MULTICOLOR_PRESETS,
  SPOOL_COLOR_COUNTS,
  SPOOL_FINISHES,
  SPOOL_MATERIALS,
  buildColorGradientCss,
  normalizeSpoolColorCount,
  type FilamentSpool,
  type SpoolColorCount,
  type SpoolFinish,
  type SpoolStatus,
} from "@/shared/stores/spoolStore";
import { comboName } from "./comboLabels";

/** Valores do formulário — espelham o payload do store (sem id/dateAdded). */
export interface SpoolFormValues {
  brand: string;
  material: string;
  color: string;
  colorHex: string;
  colorCount?: SpoolColorCount;
  secondaryColors?: string[];
  finish?: SpoolFinish;
  productLine?: string;
  weightGrams: number;
  originalWeightGrams: number;
  costPerKg: number;
  diameterMm: number;
  notes: string;
  status: SpoolStatus;
  purchaseStore: string;
}

/** Valores parciais permitidos ao abrir um novo carretel a partir do cálculo. */
export type SpoolFormInitialValues = Partial<SpoolFormValues>;

export interface SpoolFormProps {
  open: boolean;
  /** Spool existente = modo edição; null = cadastro. */
  initial: FilamentSpool | null;
  /** Pré-preenche campos de um novo carretel sem transformar o cálculo em edição. */
  initialValues?: SpoolFormInitialValues;
  /** Carretéis que podem ser reutilizados em vez de criar uma duplicata. */
  compatibleSpools?: readonly FilamentSpool[];
  onUseExisting?: (spool: FilamentSpool) => void;
  onSubmit: (values: SpoolFormValues) => void;
  onClose: () => void;
}

const STATUSES: SpoolStatus[] = ["in_stock", "on_the_way", "empty"];

const STATUS_KEY: Record<SpoolStatus, string> = {
  in_stock: "spools.statusInStock",
  on_the_way: "spools.statusOnTheWay",
  empty: "spools.statusEmpty",
};

const COLOR_COUNT_KEY: Record<SpoolColorCount, string> = {
  1: "spools.form.colorSingle",
  2: "spools.form.colorDual",
  3: "spools.form.colorTri",
};

const DEFAULT_SECONDARY_COLOR_2 = "#10b981";
const DEFAULT_SECONDARY_COLOR_3 = "#7c3aed";

const toStr = (n: number): string => (n > 0 ? String(n) : "");

function toValues(
  spool: FilamentSpool | null,
  initialValues?: SpoolFormInitialValues,
): Record<string, string> {
  if (spool) {
    const colorCount = normalizeSpoolColorCount(spool.colorCount);
    return {
      brand: spool.brand,
      material: spool.material,
      color: spool.color,
      colorHex: spool.colorHex,
      colorCount: String(colorCount),
      colorHex2: spool.secondaryColors?.[0] || DEFAULT_SECONDARY_COLOR_2,
      colorHex3: spool.secondaryColors?.[1] || DEFAULT_SECONDARY_COLOR_3,
      finish: spool.finish || "",
      productLine: spool.productLine || "",
      weight: toStr(spool.weightGrams),
      originalWeight: toStr(spool.originalWeightGrams),
      costPerKg: toStr(spool.costPerKg),
      diameter: toStr(spool.diameterMm),
      notes: spool.notes,
      status: spool.status,
      purchaseStore: spool.purchaseStore,
    };
  }

  const values: Record<string, string> = {
    brand: "",
    material: "PLA",
    color: "",
    colorHex: "",
    colorCount: "1",
    colorHex2: DEFAULT_SECONDARY_COLOR_2,
    colorHex3: DEFAULT_SECONDARY_COLOR_3,
    finish: "",
    productLine: "",
    weight: "",
    originalWeight: "",
    costPerKg: "",
    diameter: "1.75",
    notes: "",
    status: "in_stock",
    purchaseStore: "",
  };
  if (!initialValues) return values;

  if (initialValues.brand !== undefined) values.brand = initialValues.brand;
  if (initialValues.material !== undefined)
    values.material = initialValues.material;
  if (initialValues.color !== undefined) values.color = initialValues.color;
  if (initialValues.colorHex !== undefined)
    values.colorHex = initialValues.colorHex;
  if (initialValues.colorCount !== undefined)
    values.colorCount = String(
      normalizeSpoolColorCount(initialValues.colorCount),
    );
  if (initialValues.secondaryColors?.[0])
    values.colorHex2 = initialValues.secondaryColors[0];
  if (initialValues.secondaryColors?.[1])
    values.colorHex3 = initialValues.secondaryColors[1];
  if (initialValues.finish !== undefined) values.finish = initialValues.finish;
  if (initialValues.productLine !== undefined)
    values.productLine = initialValues.productLine;
  if (initialValues.weightGrams !== undefined) {
    values.weight = toStr(initialValues.weightGrams);
  }
  if (initialValues.originalWeightGrams !== undefined) {
    values.originalWeight = toStr(initialValues.originalWeightGrams);
  }
  if (initialValues.costPerKg !== undefined) {
    values.costPerKg = toStr(initialValues.costPerKg);
  }
  if (initialValues.diameterMm !== undefined) {
    values.diameter = toStr(initialValues.diameterMm);
  }
  if (initialValues.notes !== undefined) values.notes = initialValues.notes;
  if (initialValues.status !== undefined) values.status = initialValues.status;
  if (initialValues.purchaseStore !== undefined) {
    values.purchaseStore = initialValues.purchaseStore;
  }
  return values;
}

export function SpoolForm({
  open,
  initial,
  initialValues,
  compatibleSpools = [],
  onUseExisting,
  onSubmit,
  onClose,
}: SpoolFormProps): React.ReactElement | null {
  const { t } = useTranslation();
  const prefersReduced = useReducedMotion();
  const [values, setValues] = useState<Record<string, string>>(() =>
    toValues(initial, initialValues),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dialogRef = useRef<HTMLDivElement>(null);

  const colorCount = normalizeSpoolColorCount(Number(values.colorCount));
  const activeHexes = useMemo(() => {
    const c1 = values.colorHex || "#6366f1";
    if (colorCount === 1) return [c1];
    if (colorCount === 2)
      return [c1, values.colorHex2 || DEFAULT_SECONDARY_COLOR_2];
    return [
      c1,
      values.colorHex2 || DEFAULT_SECONDARY_COLOR_2,
      values.colorHex3 || DEFAULT_SECONDARY_COLOR_3,
    ];
  }, [colorCount, values.colorHex, values.colorHex2, values.colorHex3]);

  const compatibleSpool = useMemo(() => {
    const material = values.material.trim().toLowerCase();
    const brand = values.brand.trim().toLowerCase();
    if (!material || !brand) return null;
    return compatibleSpools.find(
      (spool) =>
        spool.material.trim().toLowerCase() === material &&
        spool.brand.trim().toLowerCase() === brand,
    );
  }, [compatibleSpools, values.brand, values.material]);

  // Reseta o formulário toda vez que o modal (re)abre — cobre cadastro→edição.
  useEffect(() => {
    if (!open) return;

    const resetId = setTimeout(() => {
      setValues(toValues(initial, initialValues));
      setErrors({});
    }, 0);
    // Foco no próprio diálogo (tabbable) — leitor de tela anuncia o título.
    dialogRef.current?.focus();
    return () => clearTimeout(resetId);
  }, [open, initial, initialValues]);

  const upd = useCallback((key: string, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    // Corrigiu o campo, some o aviso dele; os outros ficam até o próximo salvar.
    setErrors((current) => {
      if (!(key in current)) return current;
      const rest = { ...current };
      delete rest[key];
      return rest;
    });
  }, []);

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (!values.brand.trim()) e.brand = t("spools.form.errBrand");
    if (!values.color.trim()) e.color = t("spools.form.errColor");
    const weight = Number(values.weight);
    if (!(weight > 0)) e.weight = t("spools.form.errWeight");
    const original = Number(values.originalWeight);
    if (!(original > 0)) e.originalWeight = t("spools.form.errOriginal");
    return e;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    if (compatibleSpool && onUseExisting) {
      onUseExisting(compatibleSpool);
      return;
    }

    const secondaryColors =
      colorCount === 2
        ? [values.colorHex2 || DEFAULT_SECONDARY_COLOR_2]
        : colorCount === 3
          ? [
              values.colorHex2 || DEFAULT_SECONDARY_COLOR_2,
              values.colorHex3 || DEFAULT_SECONDARY_COLOR_3,
            ]
          : undefined;

    onSubmit({
      brand: values.brand.trim(),
      material: values.material,
      color: values.color.trim(),
      colorHex: values.colorHex,
      ...(colorCount > 1 ? { colorCount, secondaryColors } : { colorCount: 1 }),
      ...(values.finish ? { finish: values.finish as SpoolFinish } : {}),
      ...(values.productLine.trim()
        ? { productLine: values.productLine.trim() }
        : {}),
      weightGrams: Number(values.weight),
      originalWeightGrams: Number(values.originalWeight),
      costPerKg: Number(values.costPerKg) || 0,
      diameterMm: Number(values.diameter) || 1.75,
      notes: values.notes.trim(),
      status: values.status as SpoolStatus,
      purchaseStore: values.purchaseStore.trim(),
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay-scrim)] p-4"
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="spool-form-title"
            tabIndex={-1}
            initial={{ opacity: 0, scale: prefersReduced ? 1 : 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.15 }}
            className="surface rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={handleKeyDown}
          >
            <div className="flex items-center justify-between mb-5">
              <h3
                id="spool-form-title"
                className="text-base font-bold text-[var(--color-text-primary)]"
              >
                {initial ? t("spools.editSpool") : t("spools.newSpool")}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label={t("spools.close")}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-elevated)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-2 gap-3"
              noValidate
            >
              {compatibleSpool && onUseExisting && (
                <div
                  role="status"
                  className="col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success-muted)] p-2.5 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-1.5 text-[var(--color-text-primary)]">
                    <PackageCheck
                      className="h-4 w-4 shrink-0 text-[var(--color-success)]"
                      aria-hidden="true"
                    />
                    {t("spools.compatibleExisting", {
                      brand: compatibleSpool.brand,
                      material: compatibleSpool.material,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUseExisting(compatibleSpool)}
                    className="min-h-[36px] rounded-lg bg-[var(--color-accent-fill)] px-3 text-xs font-bold text-[var(--color-accent-fill-fg)] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[var(--color-success)] focus-visible:outline-none font-display"
                  >
                    {t("spools.useExisting")}
                  </button>
                </div>
              )}

              {/* Seletor de quantidade de cores no mesmo fio */}
              <div className="col-span-2 flex flex-col gap-1.5">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--color-text-muted)]">
                  {t("spools.form.colorCount")}
                </span>
                <div
                  role="group"
                  aria-label={t("spools.form.colorCount")}
                  className="grid grid-cols-3 gap-1.5"
                >
                  {SPOOL_COLOR_COUNTS.map((count) => (
                    <button
                      key={count}
                      type="button"
                      aria-pressed={colorCount === count}
                      onClick={() => {
                        upd("colorCount", String(count));
                        if (count > 1 && !values.colorHex) {
                          upd("colorHex", "#2b5bbe");
                        }
                      }}
                      className={`min-h-[36px] rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                        colorCount === count
                          ? "border-transparent bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                          : "border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      }`}
                    >
                      {t(COLOR_COUNT_KEY[count])}
                    </button>
                  ))}
                </div>
              </div>

              <div className="col-span-2 flex gap-2 items-end flex-wrap">
                <div className="flex-1 min-w-[160px]">
                  <InputGroup
                    label={t("spools.form.color")}
                    value={values.color}
                    onChange={(v) => upd("color", v)}
                    type="text"
                    placeholder={t("spools.form.colorPlaceholder")}
                    error={errors.color ?? null}
                  />
                </div>
                <div className="flex gap-2 shrink-0 items-end">
                  <div className="flex flex-col gap-1 shrink-0">
                    <label className="text-[11px] uppercase tracking-wider font-semibold text-[var(--color-text-muted)]">
                      {colorCount === 1
                        ? t("spools.form.hex")
                        : t("spools.form.colorSlot", { index: 1 })}
                    </label>
                    <input
                      type="color"
                      value={values.colorHex || "#6366f1"}
                      onChange={(e) => upd("colorHex", e.target.value)}
                      className="w-11 h-[42px] rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] cursor-pointer p-0.5"
                      aria-label={
                        colorCount === 1
                          ? t("spools.form.hex")
                          : t("spools.form.colorSlot", { index: 1 })
                      }
                    />
                  </div>
                  {colorCount >= 2 && (
                    <div className="flex flex-col gap-1 shrink-0">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[var(--color-text-muted)]">
                        {t("spools.form.colorSlot", { index: 2 })}
                      </label>
                      <input
                        type="color"
                        value={values.colorHex2 || DEFAULT_SECONDARY_COLOR_2}
                        onChange={(e) => upd("colorHex2", e.target.value)}
                        className="w-11 h-[42px] rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] cursor-pointer p-0.5"
                        aria-label={t("spools.form.colorSlot", { index: 2 })}
                      />
                    </div>
                  )}
                  {colorCount >= 3 && (
                    <div className="flex flex-col gap-1 shrink-0">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[var(--color-text-muted)]">
                        {t("spools.form.colorSlot", { index: 3 })}
                      </label>
                      <input
                        type="color"
                        value={values.colorHex3 || DEFAULT_SECONDARY_COLOR_3}
                        onChange={(e) => upd("colorHex3", e.target.value)}
                        className="w-11 h-[42px] rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] cursor-pointer p-0.5"
                        aria-label={t("spools.form.colorSlot", { index: 3 })}
                      />
                    </div>
                  )}
                </div>
              </div>

              {colorCount > 1 && (
                <div className="col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-2.5 space-y-2">
                  <div className="flex items-center gap-2">
                    <span
                      data-testid="multicolor-preview"
                      className="h-5 flex-1 rounded-md border border-[var(--color-border)]"
                      style={{ background: buildColorGradientCss(activeHexes) }}
                    />
                    <span className=" text-[10px] text-[var(--color-text-secondary)] uppercase shrink-0">
                      {activeHexes.join(" / ")}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-semibold text-[var(--color-text-muted)] mr-1">
                      {t("spools.form.quickCombos")}:
                    </span>
                    {MULTICOLOR_PRESETS.filter(
                      (p) => p.colorCount === colorCount,
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          upd("color", comboName(preset, t));
                          upd("colorHex", preset.colors[0]);
                          upd("colorHex2", preset.colors[1]);
                          if (preset.colors[2])
                            upd("colorHex3", preset.colors[2]);
                          if (!values.finish) upd("finish", preset.finish);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      >
                        <span
                          className="inline-block w-3 h-3 rounded-full border border-[var(--color-border)]"
                          style={{
                            background: buildColorGradientCss(preset.colors),
                          }}
                        />
                        {comboName(preset, t)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="col-span-2">
                <InputGroup
                  label={t("spools.form.brand")}
                  value={values.brand}
                  onChange={(v) => upd("brand", v)}
                  type="text"
                  placeholder="Bambu Lab"
                  error={errors.brand ?? null}
                />
                {/* Real filament brands (reference registry): one tap fills
                    the brand; the tooltip shows the typical BRL/kg range so a
                    new spool's cost lands in a sane range. Free text wins. */}
                <div
                  role="group"
                  aria-label={t("spools.form.brandSuggestions")}
                  className="mt-1.5 flex flex-wrap gap-1"
                >
                  {filamentBrands.map((brand) => (
                    <button
                      key={brand.id}
                      type="button"
                      title={`${brand.name} · ${brand.priceRangeBrl[0]}–${brand.priceRangeBrl[1]} R$/kg`}
                      onClick={() => upd("brand", brand.name)}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                        values.brand === brand.name
                          ? "border-transparent bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                          : "border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      }`}
                    >
                      {brand.name}
                    </button>
                  ))}
                </div>
              </div>

              <Select
                label={t("spools.form.material")}
                value={values.material}
                onChange={(v) => upd("material", v)}
                options={SPOOL_MATERIALS.map((m) => ({ value: m, label: m }))}
                search={false}
                inline
              />
              <Select
                label={t("spools.form.finish")}
                value={values.finish}
                onChange={(v) => upd("finish", v)}
                options={[
                  { value: "", label: "—" },
                  ...SPOOL_FINISHES.map((f) => ({
                    value: f.id,
                    label: t(f.labelKey),
                  })),
                ]}
                search={false}
                inline
              />

              <InputGroup
                label={t("spools.form.productLine")}
                value={values.productLine}
                onChange={(v) => upd("productLine", v)}
                type="text"
                placeholder={t("spools.form.productLinePlaceholder")}
              />
              <Select
                label={t("spools.form.status")}
                value={values.status}
                onChange={(v) => upd("status", v)}
                options={STATUSES.map((s) => ({
                  value: s,
                  label: t(STATUS_KEY[s]),
                }))}
                search={false}
                inline
              />

              <InputGroup
                label={t("spools.form.weight")}
                value={values.weight}
                onChange={(v) => upd("weight", v)}
                type="number"
                step="1"
                error={errors.weight ?? null}
              />
              <InputGroup
                label={t("spools.form.originalWeight")}
                value={values.originalWeight}
                onChange={(v) => upd("originalWeight", v)}
                type="number"
                step="1"
                error={errors.originalWeight ?? null}
              />
              <InputGroup
                label={t("spools.form.costPerKg")}
                value={values.costPerKg}
                onChange={(v) => upd("costPerKg", v)}
                type="number"
                step="0.01"
              />
              <InputGroup
                label={t("spools.form.diameter")}
                value={values.diameter}
                onChange={(v) => upd("diameter", v)}
                type="number"
                step="0.01"
              />
              <div className="col-span-2">
                <InputGroup
                  label={t("spools.form.purchaseStore")}
                  value={values.purchaseStore}
                  onChange={(v) => upd("purchaseStore", v)}
                  type="text"
                  placeholder={t("spools.form.purchaseStore")}
                />
              </div>
              <div className="col-span-2">
                <InputGroup
                  label={t("spools.form.notes")}
                  value={values.notes}
                  onChange={(v) => upd("notes", v)}
                  type="text"
                  placeholder={t("spools.form.notes")}
                />
              </div>

              <div className="col-span-2 flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-lg bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] text-sm font-bold hover:bg-[var(--color-accent-fill-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none font-display"
                >
                  {t("spools.form.save")}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-5 rounded-lg text-sm font-semibold bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
                >
                  {t("spools.cancel")}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
