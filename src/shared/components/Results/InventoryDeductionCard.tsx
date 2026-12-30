import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import { CheckCircle2, PackagePlus, TriangleAlert } from "lucide-react";

import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import {
  useFilamentInventory,
  type FilamentSpool,
} from "@/shared/stores/filamentInventory";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import {
  SpoolForm,
  type SpoolFormInitialValues,
  type SpoolFormValues,
} from "@/shared/components/SpoolShelf/SpoolForm";

/**
 * FDM-only "deduct from inventory" dropdown with its confirmation dialog.
 *
 * Owns the explicit dropdown deduction, its confirmation and focus return.
 * Saving a calculation never mutates inventory; this is the only deduction path.
 */
export function InventoryDeductionCard() {
  const { t } = useTranslation();

  const {
    activeTab,
    fdmMaterial,
    resinType,
    selectedSpoolId,
    setSelectedSpoolId,
    quantity,
    calculationIssues,
  } = useCalculatorStore(
    useShallow((s) => ({
      activeTab: s.activeTab,
      fdmMaterial: s.fdmMaterial,
      resinType: s.resinMaterial.type,
      selectedSpoolId: s.selectedSpoolId,
      setSelectedSpoolId: s.setSelectedSpoolId,
      quantity: s.quantity,
      calculationIssues: s.calculationIssues,
    })),
  );
  const results = useCalculatorStore((s) => s.results);
  const {
    spools,
    deductWeight: deductWeightFromSpool,
    addSpool,
  } = useFilamentInventory(
    useShallow((s) => ({
      spools: s.spools,
      deductWeight: s.deductWeight,
      addSpool: s.addSpool,
    })),
  );

  const [showInventoryDropdown, setShowInventoryDropdown] = useState(false);
  const [selectedSpool, setSelectedSpool] = useState<FilamentSpool | null>(
    null,
  );
  const [showDeductConfirm, setShowDeductConfirm] = useState(false);
  const [deductSuccess, setDeductSuccess] = useState(false);
  const [showSpoolForm, setShowSpoolForm] = useState(false);
  const [shelfMessage, setShelfMessage] = useState<string | null>(null);
  const [focusRestoreToken, setFocusRestoreToken] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inventoryBtnRef = useRef<HTMLButtonElement>(null);
  const deductionInFlightRef = useRef(false);
  const actionDescriptionId = useId();

  const isFDM = activeTab === "fdm";
  const currentMaterial = isFDM ? fdmMaterial.type : resinType;
  const unitWeight = (results?.unitWeight ?? 0) * quantity;

  const selectedSpoolForForm = useMemo(
    () => spools.find((spool) => spool.id === selectedSpoolId) ?? null,
    [selectedSpoolId, spools],
  );
  const calculationInitialValues = useMemo<SpoolFormInitialValues>(() => {
    const values: SpoolFormInitialValues = {
      material: currentMaterial,
      weightGrams: unitWeight,
      costPerKg: fdmMaterial.costPerKg,
    };
    if (!selectedSpoolForForm) return values;
    return {
      ...values,
      brand: selectedSpoolForForm.brand,
      color: selectedSpoolForForm.color,
      colorHex: selectedSpoolForForm.colorHex,
      originalWeightGrams: selectedSpoolForForm.originalWeightGrams,
      diameterMm: selectedSpoolForForm.diameterMm,
    };
  }, [
    currentMaterial,
    fdmMaterial.costPerKg,
    selectedSpoolForForm,
    unitWeight,
  ]);

  const availableSpools = useMemo(
    () =>
      spools.filter(
        (s) =>
          s.status === "in_stock" &&
          s.material.toLowerCase() === currentMaterial.toLowerCase() &&
          s.weightGrams >= unitWeight,
      ),
    [spools, currentMaterial, unitWeight],
  );

  // Close dropdown on click outside
  useEffect(() => {
    if (!showInventoryDropdown) return;
    const handleClick = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inventoryBtnRef.current &&
        !inventoryBtnRef.current.contains(e.target as Node)
      ) {
        setShowInventoryDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showInventoryDropdown]);

  // Close dropdown with Escape
  useEffect(() => {
    if (!showInventoryDropdown) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowInventoryDropdown(false);
        inventoryBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showInventoryDropdown]);

  // Auto-hide success message
  useEffect(() => {
    if (!deductSuccess) return;
    const timer = setTimeout(() => setDeductSuccess(false), 3000);
    return () => clearTimeout(timer);
  }, [deductSuccess]);

  useEffect(() => {
    if (focusRestoreToken === 0) return;
    inventoryBtnRef.current?.focus();
  }, [focusRestoreToken]);

  if (!isFDM || !results) return null;

  const restoreInventoryFocus = (): void => {
    setFocusRestoreToken((token) => token + 1);
  };

  const deductionLabel = t("results.deductFromInventoryWithAmount", {
    weight: unitWeight.toFixed(1),
  });
  const deductionDescription = t("results.inventoryActionDescription", {
    weight: unitWeight.toFixed(1),
  });

  const handleDeductClick = (spool: FilamentSpool) => {
    deductionInFlightRef.current = false;
    setSelectedSpool(spool);
    setShowInventoryDropdown(false);
    setShowDeductConfirm(true);
  };

  const handleConfirmDeduct = () => {
    if (!selectedSpool || deductionInFlightRef.current) return;
    deductionInFlightRef.current = true;
    deductWeightFromSpool(selectedSpool.id, unitWeight, {
      calculationIssues,
      quantity,
    });
    setShowDeductConfirm(false);
    setSelectedSpool(null);
    setDeductSuccess(true);
    restoreInventoryFocus();
    window.setTimeout(() => {
      deductionInFlightRef.current = false;
    }, 0);
  };

  const openAddToShelf = () => {
    setShowInventoryDropdown(false);
    setShelfMessage(null);
    setShowSpoolForm(true);
  };

  const handleAddToShelf = (values: SpoolFormValues) => {
    addSpool(values);
    setShowSpoolForm(false);
    setShelfMessage(t("results.addedToShelf"));
  };

  const handleUseExisting = (spool: FilamentSpool) => {
    setSelectedSpoolId(spool.id);
    setShowSpoolForm(false);
    setShelfMessage(
      t("results.usingExistingSpool", {
        spool: `${spool.brand} - ${spool.material}`,
      }),
    );
  };

  return (
    <>
      <div className="relative">
        <p
          id={actionDescriptionId}
          className="mb-2 text-xs leading-relaxed text-[var(--text-muted)]"
        >
          {deductionDescription}
        </p>
        <button
          ref={inventoryBtnRef}
          type="button"
          onClick={() => setShowInventoryDropdown((prev) => !prev)}
          className="w-full min-h-[44px] rounded-lg border border-[var(--border-default)] bg-[var(--surface-sunken)] py-3 text-[11px] font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-overlay)] focus-visible:ring-2 focus-visible:ring-[var(--critical)] focus-visible:outline-none flex items-center justify-center gap-1.5 relative"
          aria-label={t("results.deductFromInventory")}
          aria-describedby={actionDescriptionId}
          aria-expanded={showInventoryDropdown}
        >
          <TriangleAlert
            aria-hidden="true"
            className="size-3.5 shrink-0 text-[var(--critical)]"
          />
          {deductSuccess ? (
            <>
              <CheckCircle2
                className="size-3.5 text-[var(--positive)]"
                aria-hidden="true"
              />{" "}
              {t("results.deductSuccess")}
            </>
          ) : (
            deductionLabel
          )}
        </button>

        {showInventoryDropdown && (
          <div
            ref={dropdownRef}
            className="absolute mt-2 w-full surface rounded-xl p-3 border border-[var(--border-default)] shadow-2xl animate-fade-in"
            // --z-passive, not z-50. It owns Escape (so `escapeIsOwnedByOverlay`
            // correctly gives it the key) but it is a bounded `w-full` listbox
            // inside the sticky results column, not a scrim modal: it must not
            // paint over a modal's backdrop, and at 2xl a top-of-column dropdown
            // lands near the same corner the Focus Mode exit occupies. Passive
            // surfaces go under shell chrome — see the scale in tokens.css.
            style={{ zIndex: "var(--z-passive)" }}
            role="listbox"
            aria-label={t("results.deductSelect")}
          >
            <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)] mb-2">
              {t("results.deductSelect")}
            </div>
            {availableSpools.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-4">
                {t("common.noData")}
              </p>
            ) : (
              <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                {availableSpools.map((spool) => (
                  <button
                    key={spool.id}
                    type="button"
                    onClick={() => handleDeductClick(spool)}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-lg bg-[var(--surface-sunken)] p-2.5 text-left transition-colors hover:bg-[var(--surface-sunken)] focus-visible:ring-2 focus-visible:ring-[var(--positive)] focus-visible:outline-none"
                    role="option"
                    aria-selected={selectedSpool?.id === spool.id}
                  >
                    <span
                      className="w-3 h-3 rounded-full flex-shrink-0 ring-1 ring-[var(--border-default)]"
                      style={{ backgroundColor: spool.colorHex }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-[var(--text-primary)] font-medium truncate">
                        {spool.brand} — {spool.material}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {spool.color} &middot;{" "}
                        {t("results.deductAvailable", {
                          weight: spool.weightGrams.toFixed(0),
                        })}
                      </div>
                    </div>
                    <div className="text-[10px] tabular-nums text-[var(--positive)]/70 whitespace-nowrap">
                      -{unitWeight.toFixed(1)}g
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={openAddToShelf}
        className="w-full min-h-[44px] py-3 rounded-lg text-[11px] sm:text-xs font-bold bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-default)] hover:bg-[var(--surface-sunken)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none flex items-center justify-center gap-1.5"
        aria-label={t("results.addToShelf")}
      >
        <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
        {t("results.addToShelf")}
      </button>

      {shelfMessage && (
        <p role="status" className="text-center text-xs text-[var(--positive)]">
          {shelfMessage}
        </p>
      )}

      <SpoolForm
        open={showSpoolForm}
        initial={null}
        initialValues={calculationInitialValues}
        compatibleSpools={spools}
        onUseExisting={handleUseExisting}
        onSubmit={handleAddToShelf}
        onClose={() => setShowSpoolForm(false)}
      />

      <ConfirmDialog
        open={showDeductConfirm}
        title={t("results.deductFromInventory")}
        message={
          selectedSpool
            ? `${t("results.deductConfirm", {
                weight: unitWeight.toFixed(1),
                spool: `${selectedSpool.brand} - ${selectedSpool.material}`,
              })} ${t("results.deductConsequence")}`
            : ""
        }
        variant="danger"
        confirmLabel={t("common.confirm")}
        cancelLabel={t("common.cancel")}
        onConfirm={handleConfirmDeduct}
        onCancel={() => {
          deductionInFlightRef.current = false;
          setShowDeductConfirm(false);
          setSelectedSpool(null);
          restoreInventoryFocus();
        }}
      />
    </>
  );
}
