import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useCatalogStore } from "@/shared/stores/catalogStore";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { PrinterTagEditor } from "@/shared/components/Catalog/PrinterTagEditor";
import { InputGroup } from "@/shared/components/ui/InputGroup";
import { Select } from "@/shared/components/ui/Select";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { printers } from "@/shared/lib/printers";
import { isPersonalPrinter } from "@/shared/lib/printerCatalog";
import {
  isPersonalMarketplace,
  isPersonalMaterial,
} from "@/shared/lib/catalogOwnership";
import { materials } from "@/shared/lib/materials";
import {
  calculateMarketplaceFee,
  marketplaces,
} from "@/shared/lib/marketplace";
import {
  ArrowUpDown,
  Calculator,
  Check,
  Copy,
  Pencil,
  Plus,
  Printer as PrinterIcon,
  Search,
  Trash2,
  X,
  Zap,
  ArrowLeft,
} from "lucide-react";
import { useCurrency } from "@/shared/hooks/useCurrency";
import type { PrinterProfile } from "@/shared/types";
import type { CatalogPrinter } from "@/shared/stores/catalogStore";
import { resolveMarketplaceImageSource } from "@/shared/components/marketplaceImageSource";
import { MarketplaceArt } from "@/shared/components/MarketplaceArt";

export type CatalogSection = "printers" | "materials" | "marketplaces";

interface CatalogTabProps {
  activeSection?: CatalogSection;
  initialSection?: CatalogSection;
  onActiveSectionChange?: (section: CatalogSection) => void;
  showHeader?: boolean;
  showSectionTabs?: boolean;
  onOpenCalculator?: () => void;
}

const uid = () => Math.random().toString(36).slice(2, 9);
const SHIPPED_PRINTER_IMAGE_PATHS = new Set([
  "/images/printers/fallback-fdm.svg",
  "/images/printers/fallback-resin.svg",
  ...printers
    .map((printer) => printer.image)
    .filter((image): image is string => Boolean(image)),
]);
function resolveCatalogImageSource(
  source: string | undefined,
  allowedSources: ReadonlySet<string>,
): string | null {
  const normalizedSource = source?.trim();
  if (!normalizedSource || !allowedSources.has(normalizedSource)) {
    return null;
  }

  const baseUrl = import.meta.env.BASE_URL;
  if (baseUrl === "/") return normalizedSource;
  return `${baseUrl.replace(/\/?$/, "/")}${normalizedSource.slice(1)}`;
}

function getImageSource(source: string | undefined): string | null {
  return resolveCatalogImageSource(source, SHIPPED_PRINTER_IMAGE_PATHS);
}

interface CatalogCardProps {
  ariaLabel: string;
  children: ReactNode;
  className?: string;
}

function CatalogCard({
  ariaLabel,
  children,
  className = "",
}: CatalogCardProps) {
  return (
    <article
      aria-label={ariaLabel}
      className={`surface min-w-0 rounded-xl border border-[var(--color-border)] p-4 shadow-sm ${className}`}
    >
      {children}
    </article>
  );
}

interface CatalogSearchFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

function CatalogSearchField({
  label,
  value,
  onChange,
}: CatalogSearchFieldProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="relative min-w-0 flex-1" role="search" aria-label={label}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
      />
      <input
        ref={inputRef}
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] py-2 pl-9 pr-10 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
      />
      {value && (
        <button
          type="button"
          aria-label={t("catalog.clearSearch")}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

interface CatalogSectionLayoutProps {
  form: ReactNode;
  toolbar: ReactNode;
  children: ReactNode;
}

function CatalogSectionLayout({
  form,
  toolbar,
  children,
}: CatalogSectionLayoutProps) {
  return (
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      {form}
      <section className="min-w-0 space-y-3">
        {toolbar}
        {children}
      </section>
    </div>
  );
}

interface PrinterThumbnailProps {
  source?: string;
  className?: string;
}

function PrinterThumbnail({ source, className = "" }: PrinterThumbnailProps) {
  const { t } = useTranslation();
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const imageSource = getImageSource(source) ?? "";
  const showImage = Boolean(imageSource) && failedSource !== imageSource;

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-muted)] ${className}`}
    >
      {showImage ? (
        <img
          src={imageSource}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          onError={() => setFailedSource(imageSource)}
          className="h-full w-full object-contain p-1"
        />
      ) : (
        <span
          role="img"
          aria-label={t("catalog.imageUnavailable")}
          className="flex h-full w-full items-center justify-center"
        >
          <PrinterIcon aria-hidden="true" className="h-5 w-5" />
        </span>
      )}
    </span>
  );
}

const SECTION_ORDER: CatalogSection[] = [
  "printers",
  "materials",
  "marketplaces",
];

export function CatalogTab({
  activeSection,
  initialSection = "printers",
  onActiveSectionChange,
  showHeader = true,
  showSectionTabs = true,
  onOpenCalculator,
}: CatalogTabProps = {}) {
  const { t } = useTranslation();
  const store = useCatalogStore();
  const [internalSection, setInternalSection] =
    useState<CatalogSection>(initialSection);
  const section = activeSection ?? internalSection;
  const setSection = (next: CatalogSection) => {
    if (activeSection === undefined) setInternalSection(next);
    onActiveSectionChange?.(next);
  };

  const load = useCatalogStore((s) => s.load);
  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(
    () => ({
      printers: store.printers.length,
      materials: store.materials.length,
      marketplaces: store.marketplaces.length,
    }),
    [store.printers.length, store.materials.length, store.marketplaces.length],
  );

  const handleTabKeyDown = (
    e: React.KeyboardEvent,
    current: CatalogSection,
  ) => {
    const idx = SECTION_ORDER.indexOf(current);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setSection(SECTION_ORDER[(idx + 1) % SECTION_ORDER.length]);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSection(
        SECTION_ORDER[(idx - 1 + SECTION_ORDER.length) % SECTION_ORDER.length],
      );
    }
  };

  return (
    <div className="space-y-5">
      {showHeader && (
        <div className="surface rounded-xl p-5 flex flex-wrap gap-3 items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
              {t("catalog.title")}
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              {t("catalog.subtitle")}
            </p>
          </div>
          {/*
         VIS-003(a) — `flex-wrap` so the three stat chips reflow instead of
         pushing the page wide. Measured at 390px: this row was 294px inside a
         242px column and reached x=420, making the document 420px wide on the
         Cadastros destination even after the shell and the dock were fixed. The
         chips were already token-driven; only the layout was at fault.
         */}
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-[6px] bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
              {stats.printers} {t("catalog.printers")}
            </span>
            <span className="px-3 py-1.5 rounded-[6px] bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
              {stats.materials} {t("catalog.materials")}
            </span>
            <span className="px-3 py-1.5 rounded-[6px] bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
              {stats.marketplaces} {t("catalog.marketplaces")}
            </span>
          </div>
        </div>
      )}

      {/*
         VIS-004 — the fee tabs were uneven and clipped at 390px.

         Measured before: 83 / 61 / 92px. `flex-1` alone does not equalise them,
         because a flex item defaults to `min-width: auto` and therefore cannot
         shrink below its longest label. On the 390px layout, the collapsed
         sidebar leaves too little room for three legible labels in one row.
         `grid-cols-1` gives each tab the full row on mobile; `sm:grid-cols-3`
         restores equal-width columns once the content area can fit the labels.
         `whitespace-nowrap` keeps each label uncut.
         */}
      {showSectionTabs && (
        <div
          className="surface grid grid-cols-1 gap-2 rounded-xl p-2 sm:grid-cols-3"
          role="tablist"
          aria-label={t("catalog.title")}
        >
          <button
            role="tab"
            aria-selected={section === "printers"}
            aria-controls="tabpanel-printers"
            onClick={() => setSection("printers")}
            onKeyDown={(e) => handleTabKeyDown(e, "printers")}
            className={`min-h-11 w-full rounded-lg px-3 py-2.5 text-center text-sm font-semibold whitespace-nowrap transition-all focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${section === "printers" ? "bg-[var(--accent-fill)] text-[var(--color-accent-fill-fg)]" : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"}`}
          >
            {t("catalog.printers")}
          </button>
          <button
            role="tab"
            aria-selected={section === "materials"}
            aria-controls="tabpanel-materials"
            onClick={() => setSection("materials")}
            onKeyDown={(e) => handleTabKeyDown(e, "materials")}
            className={`min-h-11 w-full rounded-lg px-3 py-2.5 text-center text-sm font-semibold whitespace-nowrap transition-all focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${section === "materials" ? "bg-[var(--accent-fill)] text-[var(--color-accent-fill-fg)]" : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"}`}
          >
            {t("catalog.materials")}
          </button>
          <button
            role="tab"
            aria-selected={section === "marketplaces"}
            aria-controls="tabpanel-marketplaces"
            onClick={() => setSection("marketplaces")}
            onKeyDown={(e) => handleTabKeyDown(e, "marketplaces")}
            className={`min-h-11 w-full rounded-lg px-3 py-2.5 text-center text-sm font-semibold whitespace-nowrap transition-all focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${section === "marketplaces" ? "bg-[var(--accent-fill)] text-[var(--color-accent-fill-fg)]" : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"}`}
          >
            {t("catalog.marketplaces")}
          </button>
        </div>
      )}

      {section === "printers" && (
        <div id="tabpanel-printers" role="tabpanel">
          <PrinterManager onOpenCalculator={onOpenCalculator} />
        </div>
      )}
      {section === "materials" && (
        <div id="tabpanel-materials" role="tabpanel">
          <MaterialManager />
        </div>
      )}
      {section === "marketplaces" && (
        <div id="tabpanel-marketplaces" role="tabpanel">
          <MarketplaceManager />
        </div>
      )}
    </div>
  );
}

interface PrinterEditForm {
  name: string;
  brand: string;
  power: string;
  value: string;
  usefulLife: string;
  maintenancePerHour: string;
}

const emptyPrinterForm = (): PrinterEditForm => ({
  name: "",
  brand: "",
  power: "",
  value: "",
  usefulLife: "3000",
  maintenancePerHour: "0.25",
});

type PrinterSortKey = "name" | "powerAsc" | "valueAsc" | "hourCostAsc";

function getPrinterHourlyCost(printer: CatalogPrinter): number {
  const depreciation =
    printer.usefulLife > 0 ? printer.value / printer.usefulLife : 0;
  return depreciation + printer.maintenancePerHour;
}

function PrinterManager({
  onOpenCalculator,
}: {
  onOpenCalculator?: () => void;
}) {
  const store = useCatalogStore();
  const activePrinterId = useCalculatorStore(
    (state) => state.selectedPrinter.id,
  );
  const { t } = useTranslation();
  const { symbol: currencySymbol } = useCurrency();
  const [collection, setCollection] = useState<"mine" | "library">("mine");
  const [search, setSearch] = useState("");
  const [technology, setTechnology] = useState<"all" | "fdm" | "resin">("all");
  const [sortBy, setSortBy] = useState<PrinterSortKey>("name");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingPrinterId, setEditingPrinterId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<PrinterEditForm>(emptyPrinterForm());
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const editFormRef = useRef<PrinterEditForm>(emptyPrinterForm());
  const modalRef = useRef<HTMLDivElement>(null);
  const editTriggerRef = useRef<HTMLElement | null>(null);

  const personalPrinters = useMemo(
    () => store.printers.filter(isPersonalPrinter),
    [store.printers],
  );
  const libraryPrinters = useMemo(
    () => store.printers.filter((printer) => !isPersonalPrinter(printer)),
    [store.printers],
  );
  const visiblePrinters =
    collection === "mine" ? personalPrinters : libraryPrinters;

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    store.printers.forEach((printer) =>
      (printer.tags ?? []).forEach((tag) => tags.add(tag)),
    );
    return [...tags].sort((a, b) => a.localeCompare(b));
  }, [store.printers]);

  const filteredPrinters = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    const filtered = visiblePrinters.filter((printer) => {
      const matchesSearch =
        !normalizedSearch ||
        `${printer.name} ${printer.brand}`
          .toLocaleLowerCase()
          .includes(normalizedSearch);
      const matchesTechnology =
        technology === "all" || printer.technology === technology;
      const matchesTag =
        collection !== "mine" ||
        !store.selectedPrinterTag ||
        (printer.tags ?? []).includes(store.selectedPrinterTag);
      return matchesSearch && matchesTechnology && matchesTag;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === "powerAsc") return a.power - b.power;
      if (sortBy === "valueAsc") return a.value - b.value;
      if (sortBy === "hourCostAsc") {
        return getPrinterHourlyCost(a) - getPrinterHourlyCost(b);
      }
      return a.name.localeCompare(b.name);
    });
  }, [
    collection,
    search,
    sortBy,
    store.selectedPrinterTag,
    technology,
    visiblePrinters,
  ]);

  const tagChipClass = (active: boolean) =>
    `whitespace-nowrap rounded-lg sm:rounded border px-3 sm:px-2.5 py-1 max-sm:min-h-11 max-sm:min-w-11 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
      active
        ? "border-transparent bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
        : "border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
    }`;

  const clonePrinterToMine = useCallback(
    (printer: CatalogPrinter) => {
      store.addPrinter({
        ...printer,
        id: uid(),
        name: `${printer.name} (${t("workshop.customSuffix")})`,
        custom: true,
      });
      setCollection("mine");
    },
    [store, t],
  );

  const selectPrinterForCalculation = useCallback((printer: CatalogPrinter) => {
    useCalculatorStore.getState().setSelectedPrinter(printer);
  }, []);

  const updEdit = (key: keyof PrinterEditForm, value: string) => {
    setEditForm((form) => {
      const next = { ...form, [key]: value };
      editFormRef.current = next;
      return next;
    });
  };

  const openEditPrinter = useCallback((printer: CatalogPrinter) => {
    editTriggerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const form: PrinterEditForm = {
      name: printer.name,
      brand: printer.brand,
      power: String(printer.power),
      value: String(printer.value),
      usefulLife: String(printer.usefulLife),
      maintenancePerHour: String(printer.maintenancePerHour),
    };
    setEditingPrinterId(printer.id);
    setEditForm(form);
    editFormRef.current = form;
  }, []);

  const closeEditPrinter = useCallback(() => {
    setEditingPrinterId(null);
    setEditForm(emptyPrinterForm());
    editFormRef.current = emptyPrinterForm();
    setShowUnsavedConfirm(false);
  }, []);

  const hasUnsavedChanges = useMemo(() => {
    if (!editingPrinterId) return false;
    const original = store.printers.find(
      (printer) => printer.id === editingPrinterId,
    );
    if (!original) return false;
    return (
      editForm.name !== original.name ||
      editForm.brand !== original.brand ||
      editForm.power !== String(original.power) ||
      editForm.value !== String(original.value) ||
      editForm.usefulLife !== String(original.usefulLife) ||
      editForm.maintenancePerHour !== String(original.maintenancePerHour)
    );
  }, [editingPrinterId, editForm, store.printers]);

  const requestClose = useCallback(() => {
    if (hasUnsavedChanges) setShowUnsavedConfirm(true);
    else closeEditPrinter();
  }, [closeEditPrinter, hasUnsavedChanges]);

  const savePrinter = useCallback(() => {
    if (!editingPrinterId) return;
    store.updatePrinter(editingPrinterId, {
      name: editForm.name || t("catalog.defaultPrinterName"),
      brand: editForm.brand || t("catalog.customPrinter"),
      power: Number(editForm.power) || 0,
      value: Number(editForm.value) || 0,
      usefulLife: Number(editForm.usefulLife) || 3000,
      maintenancePerHour: Number(editForm.maintenancePerHour) || 0.25,
    });
    closeEditPrinter();
  }, [closeEditPrinter, editForm, editingPrinterId, store, t]);

  useEffect(() => {
    if (!editingPrinterId) {
      const trigger = editTriggerRef.current;
      editTriggerRef.current = null;
      if (trigger?.isConnected) trigger.focus();
      return;
    }

    const dialog = modalRef.current;
    const initialFocus =
      dialog?.querySelector<HTMLElement>("input:not(:disabled)") ??
      dialog?.querySelector<HTMLElement>(
        'button:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );
    initialFocus?.focus();
  }, [editingPrinterId]);

  useEffect(() => {
    if (!editingPrinterId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        requestClose();
        return;
      }
      if (event.key !== "Tab") return;
      const activeDialog = modalRef.current;
      if (!activeDialog) return;
      const focusable = activeDialog.querySelectorAll<HTMLElement>(
        'input:not(:disabled), button:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!activeDialog.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [editingPrinterId, requestClose]);

  const editingPrinter = store.printers.find(
    (printer) => printer.id === editingPrinterId,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
        <div
          className="inline-flex max-w-full flex-wrap rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-1"
          role="group"
          aria-label={t("catalog.printerCollections")}
        >
          {(
            [
              ["mine", "catalog.myPrinters", personalPrinters.length],
              ["library", "catalog.printerLibrary", libraryPrinters.length],
            ] as const
          ).map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              aria-pressed={collection === value}
              onClick={() => {
                setCollection(value);
                store.setPrinterTagFilter(null);
              }}
              className={`min-h-11 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                collection === value
                  ? "bg-[var(--accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                  : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {t(label)} <span className="opacity-75">({count})</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-expanded={showCreateForm}
          onClick={() => setShowCreateForm(true)}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-accent-fill)] hover:bg-[var(--color-accent-fill-hover)] px-3.5 py-2 text-xs font-bold text-[var(--color-accent-fill-fg)] transition-all shadow-sm shrink-0 self-start sm:self-auto font-display"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>{t("catalog.addPrinter")}</span>
        </button>
      </div>

      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <CatalogSearchField
          label={t("catalog.printerSearch")}
          value={search}
          onChange={setSearch}
        />
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={t("catalog.materialType")}
        >
          <span className="mr-1 text-xs text-[var(--color-text-muted)]">
            {t("catalog.materialType")}
          </span>
          {(
            [
              ["all", t("spools.filterAll")],
              ["fdm", t("catalog.fdm")],
              ["resin", t("catalog.resin")],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={technology === value}
              onClick={() => setTechnology(value)}
              className={tagChipClass(technology === value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-2.5 max-sm:min-h-11 sm:py-1">
          <ArrowUpDown
            className="h-3.5 w-3.5 text-[var(--color-text-muted)]"
            aria-hidden="true"
          />
          <label htmlFor="printer-sort-select" className="sr-only">
            {t("workshop.sortPrintersLabel")}
          </label>
          <select
            id="printer-sort-select"
            data-testid="printer-sort-select"
            aria-label={t("workshop.sortPrintersLabel")}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as PrinterSortKey)}
            className="bg-transparent max-sm:min-h-11 max-sm:grow text-xs font-semibold text-[var(--color-text-primary)] focus-visible:outline-none"
          >
            <option value="name">{t("workshop.sortName")}</option>
            <option value="powerAsc">{t("workshop.sortPowerAsc")}</option>
            <option value="valueAsc">{t("workshop.sortValueAsc")}</option>
            <option value="hourCostAsc">{t("workshop.sortHourCostAsc")}</option>
          </select>
        </div>
        {collection === "mine" && allTags.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label={t("catalog.filterByTag")}
          >
            <span className="mr-1 text-xs text-[var(--color-text-muted)]">
              {t("catalog.filterByTag")}
            </span>
            <button
              type="button"
              aria-pressed={store.selectedPrinterTag === null}
              onClick={() => store.setPrinterTagFilter(null)}
              className={tagChipClass(store.selectedPrinterTag === null)}
            >
              {t("catalog.allTags")}
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={store.selectedPrinterTag === tag}
                onClick={() =>
                  store.setPrinterTagFilter(
                    store.selectedPrinterTag === tag ? null : tag,
                  )
                }
                className={tagChipClass(store.selectedPrinterTag === tag)}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {showCreateForm && (
        <PrinterCreateForm
          onCancel={() => setShowCreateForm(false)}
          onCreated={(printer) => {
            setCollection("mine");
            setShowCreateForm(false);
            void selectPrinterForCalculation(printer);
          }}
        />
      )}

      <div
        className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
        role="group"
        aria-label={t("catalog.printers")}
      >
        {filteredPrinters.map((printer) => {
          const personal = isPersonalPrinter(printer);
          return (
            <PrinterProfileCard
              key={printer.id}
              printer={printer}
              personal={personal}
              selected={activePrinterId === printer.id}
              onSelect={() => void selectPrinterForCalculation(printer)}
              onClone={
                !personal ? () => clonePrinterToMine(printer) : undefined
              }
              onOpenCalculator={onOpenCalculator}
              onEdit={() => openEditPrinter(printer)}
              onRemove={() => store.removePrinter(printer.id)}
            />
          );
        })}
        {filteredPrinters.length === 0 && (
          <div
            role="status"
            aria-live="polite"
            className="col-span-full rounded-xl border border-dashed border-[var(--color-border)] p-6 text-center"
          >
            <p className="text-sm text-[var(--color-text-muted)]">
              {collection === "mine" && personalPrinters.length === 0
                ? t("catalog.emptyPersonalPrinters")
                : t("history.noResults")}
            </p>
            {collection === "mine" && personalPrinters.length === 0 && (
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                {t("catalog.emptyPersonalPrintersHint")}
              </p>
            )}
            {collection === "mine" && personalPrinters.length === 0 && (
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent-fill)] px-4 py-2 text-sm font-semibold text-[var(--color-accent-fill-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] font-display"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                {t("catalog.addPrinter")}
              </button>
            )}
          </div>
        )}
      </div>

      {editingPrinter && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay-scrim)] p-4"
          onClick={requestClose}
          role="dialog"
          aria-modal="true"
          aria-label={t("catalog.editPrinter")}
        >
          <div
            ref={modalRef}
            className="surface max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                {t("catalog.editPrinter")}
              </h3>
              <button
                type="button"
                onClick={requestClose}
                aria-label={t("catalog.cancel")}
                className="flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-elevated)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <InputGroup
                label={t("catalog.printerName")}
                value={editForm.name}
                onChange={(v) => updEdit("name", v)}
              />
              <InputGroup
                label={t("catalog.printerBrand")}
                value={editForm.brand}
                onChange={(v) => updEdit("brand", v)}
              />
              <InputGroup
                label={t("catalog.power")}
                value={editForm.power}
                onChange={(v) => updEdit("power", v)}
                type="number"
                unit="W"
              />
              <InputGroup
                label={t("catalog.value")}
                value={editForm.value}
                onChange={(v) => updEdit("value", v)}
                type="number"
                prefix={currencySymbol}
              />
              <InputGroup
                label={t("catalog.usefulLife")}
                value={editForm.usefulLife}
                onChange={(v) => updEdit("usefulLife", v)}
                type="number"
                unit="h"
              />
              <InputGroup
                label={t("catalog.maintenancePerHour")}
                value={editForm.maintenancePerHour}
                onChange={(v) => updEdit("maintenancePerHour", v)}
                type="number"
                prefix={currencySymbol}
              />
            </div>
            <button
              data-testid="catalog-tab-save-printer-button"
              type="button"
              onClick={savePrinter}
              disabled={!editForm.name.trim()}
              className="mt-5 w-full rounded-lg bg-[var(--accent-fill)] py-3 font-semibold text-[var(--accent-fill-fg)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-fill)] font-display"
            >
              {t("catalog.saveChanges")}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showUnsavedConfirm}
        title={t("common.confirm")}
        message={t("catalog.unsavedChanges")}
        confirmLabel={t("catalog.cancel")}
        cancelLabel={t("catalog.saveChanges")}
        variant="warning"
        onConfirm={closeEditPrinter}
        onCancel={() => setShowUnsavedConfirm(false)}
      />
    </div>
  );
}

interface PrinterCreateFormProps {
  onCancel: () => void;
  onCreated: (printer: CatalogPrinter) => void;
}

function PrinterCreateForm({ onCancel, onCreated }: PrinterCreateFormProps) {
  const store = useCatalogStore();
  const { t } = useTranslation();
  const { symbol: currencySymbol } = useCurrency();

  const [mode, setMode] = useState<"presets" | "custom">("presets");
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [presetSearch, setPresetSearch] = useState("");
  const [presetTechFilter, setPresetTechFilter] = useState<
    "all" | "fdm" | "resin"
  >("all");
  const [presetBrandFilter, setPresetBrandFilter] = useState<string>("all");

  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [power, setPower] = useState("");
  const [value, setValue] = useState("");
  const [usefulLife, setUsefulLife] = useState("3000");
  const [maintenancePerHour, setMaintenancePerHour] = useState("0.25");
  const [technology, setTechnology] = useState<PrinterProfile["technology"]>();
  const [buildVolumeMm, setBuildVolumeMm] =
    useState<PrinterProfile["buildVolumeMm"]>();

  // Unique list of brands in presets
  const presetBrands = useMemo(() => {
    const bSet = new Set<string>();
    printers.forEach((p) => bSet.add(p.brand));
    return ["all", ...Array.from(bSet).sort()];
  }, []);

  // Filter presets
  const filteredPresets = useMemo(() => {
    const q = presetSearch.trim().toLowerCase();
    return printers.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q);
      const matchesTech =
        presetTechFilter === "all" || p.technology === presetTechFilter;
      const matchesBrand =
        presetBrandFilter === "all" || p.brand === presetBrandFilter;
      return matchesSearch && matchesTech && matchesBrand;
    });
  }, [presetSearch, presetTechFilter, presetBrandFilter]);

  const selectPreset = (profile: PrinterProfile) => {
    setSelectedPresetId(profile.id);
    setName(profile.name);
    setBrand(profile.brand);
    setPower(String(profile.power));
    setValue(String(profile.value));
    setUsefulLife(String(profile.usefulLife));
    setMaintenancePerHour(String(profile.maintenancePerHour));
    setTechnology(profile.technology);
    setBuildVolumeMm(profile.buildVolumeMm);
  };

  const add = () => {
    if (!name.trim()) return;
    const printer: CatalogPrinter = {
      id: uid(),
      name,
      brand: brand || t("catalog.customPrinter"),
      power: Number(power) || 0,
      value: Number(value) || 0,
      usefulLife: Number(usefulLife) || 3000,
      maintenancePerHour: Number(maintenancePerHour) || 0.25,
      custom: true,
      ...(technology ? { technology } : {}),
      ...(buildVolumeMm ? { buildVolumeMm } : {}),
    };
    store.addPrinter(printer);
    onCreated(printer);
  };

  const numVal = Number(value) || 0;
  const numLife = Number(usefulLife) || 3000;
  const numMaint = Number(maintenancePerHour) || 0;
  const depreciationPerHour = numLife > 0 ? numVal / numLife : 0;
  const totalMachineHourCost = depreciationPerHour + numMaint;

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <section
        className="surface bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl text-[var(--color-text-primary)] animate-scale-in"
        aria-label={t("catalog.addPrinter")}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-accent)] animate-pulse" />
              <span className="text-[10px] uppercase tracking-wider text-[var(--color-accent)] font-bold">
                {t("catalog.addToFleet")}
              </span>
            </div>
            <h2 className="text-lg font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <PrinterIcon className="w-5 h-5 text-[var(--color-accent)]" />
              {t("catalog.presetsTitle")}
            </h2>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {t("catalog.presetsSubtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t("catalog.cancel")}
            className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] p-1.5 rounded-lg hover:bg-[var(--color-bg-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        {!selectedPresetId && mode === "presets" && (
          <div className="flex items-center justify-between p-3 border-b border-[var(--color-border)] bg-[var(--color-bg-elevated)] gap-3">
            <div className="flex items-center bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-xl p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode("presets");
                  setSelectedPresetId(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                  mode === "presets"
                    ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>
                  {t("catalog.verifiedPresets", { total: printers.length })}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("custom");
                  setSelectedPresetId("custom");
                  setName(t("catalog.customPrinterName"));
                  setBrand("DIY / Custom");
                  setPower("200");
                  setValue("2000");
                  setUsefulLife("3000");
                  setMaintenancePerHour("0.30");
                  setTechnology("fdm");
                  setBuildVolumeMm({ x: 220, y: 220, z: 250 });
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t("catalog.customFromScratch")}</span>
              </button>
            </div>

            <div className="text-xs text-[var(--color-text-muted)] tabular-nums hidden sm:block">
              {t("catalog.modelsFound", { total: filteredPresets.length })}
            </div>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {!selectedPresetId && mode === "presets" ? (
            /* Presets Gallery View */
            <div className="space-y-4">
              {/* Preset Search and Filter Bar */}
              <div className="flex flex-col sm:flex-row items-center gap-3 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] p-3 rounded-xl">
                <div className="relative flex-1 w-full">
                  <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={presetSearch}
                    onChange={(e) => setPresetSearch(e.target.value)}
                    placeholder={t("catalog.presetSearchPlaceholder")}
                    className="w-full bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-accent)] font-semibold"
                  />
                  {presetSearch && (
                    <button
                      type="button"
                      onClick={() => setPresetSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Technology Filter */}
                <div className="flex items-center bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-lg p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setPresetTechFilter("all")}
                    className={`px-2.5 py-1 max-sm:min-h-11 max-sm:min-w-11 rounded transition-all ${
                      presetTechFilter === "all"
                        ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {t("catalog.allTechnologies")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetTechFilter("fdm")}
                    className={`px-2.5 py-1 max-sm:min-h-11 max-sm:min-w-11 rounded transition-all ${
                      presetTechFilter === "fdm"
                        ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    FDM
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetTechFilter("resin")}
                    className={`px-2.5 py-1 max-sm:min-h-11 max-sm:min-w-11 rounded transition-all ${
                      presetTechFilter === "resin"
                        ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {t("catalog.resinFilter")}
                  </button>
                </div>
              </div>

              {/* Brands Horizontal Scroll */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                <span className="text-[10px] text-[var(--color-text-muted)] uppercase shrink-0 mr-1">
                  {t("catalog.brandLabel")}
                </span>
                {presetBrands.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setPresetBrandFilter(b)}
                    className={`px-2.5 py-1 max-sm:min-h-11 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                      presetBrandFilter === b
                        ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                        : "bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-[var(--color-border)]"
                    }`}
                  >
                    {b === "all" ? t("catalog.allBrands") : b}
                  </button>
                ))}
              </div>

              {/* Presets Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredPresets.map((preset) => {
                  const vol = preset.buildVolumeMm
                    ? `${preset.buildVolumeMm.x}×${preset.buildVolumeMm.y}×${preset.buildVolumeMm.z} mm`
                    : t("catalog.standardVolume");
                  const technologyLabel = preset.technology
                    ? t(`catalog.${preset.technology}`)
                    : t("catalog.technologyUnknown");

                  return (
                    <div
                      key={preset.id}
                      className="bg-[var(--color-bg-primary)] hover:bg-[var(--color-bg-hover)] border border-[var(--color-border)] hover:border-[var(--color-border-accent)] rounded-xl p-3.5 flex flex-col justify-between gap-3 transition-all group"
                    >
                      <div>
                        <PrinterThumbnail
                          source={preset.image}
                          className="mb-3 h-20 w-full"
                        />
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-[10px] tabular-nums font-bold text-[var(--color-text-secondary)] px-2 py-0.5 rounded bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
                            {preset.brand}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${
                              preset.technology
                                ? "border-[var(--color-accent-muted)] bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                                : "border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)]"
                            }`}
                          >
                            {technologyLabel}
                          </span>
                        </div>

                        <h4 className="text-sm font-bold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent)] transition-colors">
                          {preset.name}
                        </h4>

                        <div className="mt-2 space-y-1 text-[11px] tabular-nums text-[var(--color-text-secondary)] bg-[var(--color-bg-elevated)] p-2 rounded-lg border border-[var(--color-border)]">
                          <div className="flex items-center justify-between">
                            <span>{t("catalog.volumeSpec")}</span>
                            <span className="text-[var(--color-text-primary)]">
                              {vol}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>{t("catalog.powerSpec")}</span>
                            <span className="text-[var(--color-text-primary)]">
                              {preset.power} W
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>{t("catalog.baseValueSpec")}</span>
                            <span className="text-[var(--color-positive)] font-bold">
                              {currencySymbol} {preset.value}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => selectPreset(preset)}
                        className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] font-bold text-xs transition-all shadow-sm font-display"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t("catalog.addThisMachine")}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Selected Preset / Custom Config Form */
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPresetId(null);
                    setMode("presets");
                  }}
                  className="flex items-center gap-1 text-xs text-[var(--color-accent)] hover:underline font-semibold"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t("catalog.backToPresets")}</span>
                </button>
                <span className="text-xs tabular-nums text-[var(--color-text-muted)]">
                  {t("catalog.adjustParams")}
                </span>
              </div>

              {/* Form Fields */}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <InputGroup
                  label={t("catalog.printerName")}
                  value={name}
                  onChange={setName}
                />
                <InputGroup
                  label={t("catalog.printerBrand")}
                  value={brand}
                  onChange={setBrand}
                />
                <InputGroup
                  label={t("catalog.power")}
                  value={power}
                  onChange={setPower}
                  type="number"
                  unit="W"
                />
                <InputGroup
                  label={t("catalog.value")}
                  value={value}
                  onChange={setValue}
                  type="number"
                  prefix={currencySymbol}
                />
                <InputGroup
                  label={t("catalog.usefulLife")}
                  value={usefulLife}
                  onChange={setUsefulLife}
                  type="number"
                  unit="h"
                />
                <InputGroup
                  label={t("catalog.maintenancePerHour")}
                  value={maintenancePerHour}
                  onChange={setMaintenancePerHour}
                  type="number"
                  prefix={currencySymbol}
                />
              </div>

              {/* Economic & Hourly Cost Summary */}
              <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                <div>
                  <span className="text-[10px] uppercase text-[var(--color-text-muted)] block mb-1">
                    {t("catalog.machineHourCost")}
                  </span>
                  <div className="text-sm font-bold text-[var(--color-text-primary)] flex items-center gap-3">
                    <span>
                      {t("catalog.depreciationLabel")}{" "}
                      <strong className="tabular-nums text-[var(--color-text-secondary)]">
                        {currencySymbol} {depreciationPerHour.toFixed(2)}/h
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      {t("catalog.maintenanceLabel")}{" "}
                      <strong className="tabular-nums text-[var(--color-text-secondary)]">
                        {currencySymbol} {numMaint.toFixed(2)}/h
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">
                    {t("catalog.machineHourTotal")}
                  </span>
                  <span className="text-xl font-extrabold text-[var(--color-positive)] tabular-nums">
                    {currencySymbol}{" "}
                    {totalMachineHourCost.toFixed(2).replace(".", ",")}/h
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-[var(--color-border)] bg-[var(--color-bg-secondary)] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
          >
            {t("catalog.cancel")}
          </button>

          {(selectedPresetId || mode === "custom") && (
            <button
              type="button"
              onClick={add}
              disabled={!name.trim()}
              className="px-5 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:bg-[var(--color-accent-fill-hover)] text-[var(--color-accent-fill-fg)] text-xs font-bold transition-all shadow-md disabled:opacity-40 font-display"
            >
              {t("catalog.save")}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

interface PrinterProfileCardProps {
  printer: CatalogPrinter;
  personal: boolean;
  selected: boolean;
  onSelect: () => void;
  onClone?: () => void;
  onOpenCalculator?: () => void;
  onEdit: () => void;
  onRemove: () => void;
}

function PrinterProfileCard({
  printer,
  personal,
  selected,
  onSelect,
  onClone,
  onOpenCalculator,
  onEdit,
  onRemove,
}: PrinterProfileCardProps) {
  const { t } = useTranslation();
  const { symbol: currencySymbol, format: formatCurrency } = useCurrency();
  const technologyLabel = printer.technology
    ? t(`catalog.${printer.technology}`)
    : t("catalog.technologyUnknown");
  const volumeLabel = printer.buildVolumeMm
    ? `${printer.buildVolumeMm.x} × ${printer.buildVolumeMm.y} × ${printer.buildVolumeMm.z} mm`
    : "—";
  const hourlyCost = getPrinterHourlyCost(printer);
  const specs = [
    { label: t("stl.volume"), value: volumeLabel },
    { label: t("catalog.power"), value: `${printer.power} W` },
    { label: t("catalog.value"), value: `${currencySymbol} ${printer.value}` },
    { label: t("catalog.usefulLife"), value: `${printer.usefulLife} h` },
    {
      label: t("catalog.maintenancePerHour"),
      value: `${currencySymbol} ${printer.maintenancePerHour}/h`,
    },
    {
      label: t("workshop.machineHourCost"),
      value: `${formatCurrency(hourlyCost)}/h`,
    },
  ];

  return (
    <CatalogCard
      ariaLabel={`${printer.name} ${printer.brand}`}
      className={`flex flex-col justify-between gap-3 transition-colors ${
        selected
          ? "border-[var(--color-accent)]"
          : "hover:border-[var(--color-accent)]"
      }`}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <PrinterThumbnail source={printer.image} className="h-14 w-14" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
              {printer.name}
            </h3>
            <p className="truncate text-xs text-[var(--color-text-secondary)]">
              {printer.brand}
            </p>
            <span
              className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                printer.technology === "fdm"
                  ? "border-[var(--color-accent-muted)] bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                  : printer.technology === "resin"
                    ? "border-[var(--color-accent-muted)] bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                    : "border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)]"
              }`}
            >
              {technologyLabel}
            </span>
          </div>
        </div>
        {personal ? (
          <span className="shrink-0 rounded border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-secondary)]">
            {t("catalog.customPrinter")}
          </span>
        ) : (
          <span className="shrink-0 rounded border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-secondary)]">
            {t("catalog.defaultPrinter")}
          </span>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-3 text-xs">
        {specs.map((spec) => (
          <div key={spec.label} className="min-w-0">
            <dt className="truncate text-[10px] text-[var(--color-text-muted)]">
              {spec.label}
            </dt>
            <dd className="truncate font-semibold text-[var(--color-text-primary)]">
              {spec.value}
            </dd>
          </div>
        ))}
      </dl>

      {printer.custom && <PrinterTagEditor printer={printer} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={selected}
            onClick={onSelect}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
              selected
                ? "border-[var(--color-accent)] bg-[var(--color-bg-elevated)] text-[var(--color-accent)]"
                : "border-[var(--color-border)] bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)]"
            }`}
          >
            {selected ? <Check aria-hidden="true" className="h-3 w-3" /> : null}
            {t("catalog.selectPrinter")}
          </button>
          {!personal && onClone && (
            <button
              type="button"
              data-testid="catalog-clone-printer-btn"
              onClick={onClone}
              className="inline-flex items-center gap-1 rounded border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <Copy aria-hidden="true" className="h-3 w-3" />
              <span>{t("workshop.cloneToMine")}</span>
            </button>
          )}
          {selected && onOpenCalculator && (
            <button
              type="button"
              data-testid="catalog-open-calculator-btn"
              onClick={onOpenCalculator}
              className="inline-flex items-center gap-1 rounded border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--color-accent)] transition-colors hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <Calculator aria-hidden="true" className="h-3 w-3" />
              <span>{t("workshop.openCalculatorAction")}</span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          {personal && (
            <button
              type="button"
              onClick={onEdit}
              aria-label={t("catalog.editPrinter")}
              title={t("catalog.editPrinter")}
              className="flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-elevated)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
          {personal && (
            <button
              type="button"
              onClick={onRemove}
              aria-label={t("catalog.remove")}
              title={t("catalog.remove")}
              className="flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-elevated)] hover:text-[var(--color-danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-danger)]"
            >
              <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </CatalogCard>
  );
}

function MaterialManager() {
  const store = useCatalogStore();
  const activeTechnology = useCalculatorStore((s) => s.activeTab);
  const fdmMaterial = useCalculatorStore((s) => s.fdmMaterial);
  const resinMaterial = useCalculatorStore((s) => s.resinMaterial);
  const setActiveTab = useCalculatorStore((s) => s.setActiveTab);
  const setFdmMaterial = useCalculatorStore((s) => s.setFdmMaterial);
  const setResinMaterial = useCalculatorStore((s) => s.setResinMaterial);
  const { t } = useTranslation();
  const { symbol: currencySymbol } = useCurrency();
  const [name, setName] = useState("");
  const [type, setType] = useState<"fdm" | "resin">("fdm");
  const [density, setDensity] = useState("");
  const [price, setPrice] = useState("");
  const [search, setSearch] = useState("");
  const [collection, setCollection] = useState<"mine" | "library">("mine");
  const [techFilter, setTechFilter] = useState<"all" | "fdm" | "resin">("all");
  const [sortBy, setSortBy] = useState<"name" | "priceAsc" | "priceDesc">(
    "name",
  );

  const personalMaterials = useMemo(
    () => store.materials.filter(isPersonalMaterial),
    [store.materials],
  );
  const libraryMaterials = useMemo(
    () => store.materials.filter((m) => !isPersonalMaterial(m)),
    [store.materials],
  );

  const filteredMaterials = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const pool = collection === "mine" ? personalMaterials : libraryMaterials;
    const filtered = pool.filter((material) => {
      if (techFilter !== "all" && material.type !== techFilter) return false;
      return !query || material.name.toLocaleLowerCase().includes(query);
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === "priceAsc") return a.avgPrice - b.avgPrice;
      if (sortBy === "priceDesc") return b.avgPrice - a.avgPrice;
      return a.name.localeCompare(b.name);
    });
  }, [
    collection,
    search,
    techFilter,
    sortBy,
    personalMaterials,
    libraryMaterials,
  ]);

  const applyMaterialToCalculator = (m: (typeof store.materials)[number]) => {
    if (m.type === "fdm") {
      setActiveTab?.("fdm");
      setFdmMaterial?.({
        ...fdmMaterial,
        type: m.name,
        costPerKg: m.avgPrice,
        density: m.density,
      });
    } else {
      setActiveTab?.("resin");
      setResinMaterial?.({
        ...resinMaterial,
        type: m.name,
        costPerLiter: m.avgPrice,
      });
    }
  };

  const cloneMaterialToMine = (m: (typeof store.materials)[number]) => {
    store.addMaterial({
      id: uid(),
      name: `${m.name} (${t("workshop.customSuffix")})`,
      type: m.type,
      density: m.density,
      avgPrice: m.avgPrice,
      custom: true,
    });
    setCollection("mine");
  };

  const add = () => {
    if (!name.trim()) return;
    store.addMaterial({
      id: uid(),
      name,
      type,
      density: Number(density) || 0,
      avgPrice: Number(price) || 0,
      custom: true,
    });
    setName("");
    setType("fdm");
    setDensity("");
    setPrice("");
  };

  return (
    <CatalogSectionLayout
      form={
        <div className="surface rounded-xl p-5 space-y-3">
          <div className="text-sm font-semibold text-[var(--color-text-primary)]">
            {t("catalog.addMaterial")}
          </div>
          <Select
            label={t("catalog.selectMaterial")}
            value=""
            onChange={(id) => {
              const m = materials.find((mat) => mat.id === id);
              if (m) {
                setName(m.name);
                setType(m.type);
                setDensity(String(m.density));
                setPrice(String(m.avgPrice));
              }
            }}
            options={[
              { label: t("catalog.customMaterial"), value: "" },
              ...materials.map((m) => ({
                label: m.name,
                value: m.id,
                subtitle: `${m.density}g/cm³ · ${currencySymbol} ${m.avgPrice}`,
                group: t(m.type === "fdm" ? "catalog.fdm" : "catalog.resin"),
              })),
            ]}
            groups
            search
          />
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--color-border)]" />
            </div>
            <div className="relative flex justify-center text-xs text-[var(--color-text-muted)]">
              <span className="bg-[var(--color-bg-primary)] px-2">
                {t("catalog.orManual")}
              </span>
            </div>
          </div>
          <InputGroup
            label={t("catalog.materialName")}
            value={name}
            onChange={setName}
          />
          <Select
            label={t("catalog.materialType")}
            value={type}
            onChange={(v) => setType(v as "fdm" | "resin")}
            options={[
              { label: "FDM", value: "fdm" },
              { label: t("catalog.resinOption"), value: "resin" },
            ]}
            search={false}
          />
          <div className="grid grid-cols-2 gap-3">
            <InputGroup
              label={t("catalog.density")}
              value={density}
              onChange={setDensity}
              type="number"
            />
            <InputGroup
              label={t("catalog.avgPrice")}
              value={price}
              onChange={setPrice}
              type="number"
              prefix={currencySymbol}
            />
          </div>
          <button
            type="button"
            onClick={add}
            className="w-full py-3 rounded-lg bg-[var(--accent-fill)] text-[var(--color-accent-fill-fg)] font-semibold hover:bg-[var(--accent-fill-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none font-display"
          >
            {t("catalog.save")}
          </button>
        </div>
      }
      toolbar={
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
            <div
              className="inline-flex max-w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-1"
              role="group"
              aria-label={t("catalog.materialCollections")}
            >
              {(
                [
                  ["mine", "catalog.myMaterials", personalMaterials.length],
                  [
                    "library",
                    "catalog.materialLibrary",
                    libraryMaterials.length,
                  ],
                ] as const
              ).map(([value, label, count]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={collection === value}
                  onClick={() => setCollection(value)}
                  className={`min-h-11 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                    collection === value
                      ? "bg-[var(--accent-fill)] text-[var(--color-accent-fill-fg)]"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)]"
                  }`}
                >
                  {t(label)} <span className="opacity-75">({count})</span>
                </button>
              ))}
            </div>
            <CatalogSearchField
              label={t("catalog.materialSearch")}
              value={search}
              onChange={setSearch}
            />
          </div>
          {/* Secondary filter & sort toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label={t("workshop.filterTechLabel")}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-1"
            >
              {(
                [
                  ["all", t("workshop.filterAll")],
                  ["fdm", "FDM"],
                  ["resin", t("catalog.resin")],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  data-testid={`material-filter-tech-${value}`}
                  aria-pressed={techFilter === value}
                  onClick={() => setTechFilter(value)}
                  className={`min-h-11 sm:min-h-8 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                    techFilter === value
                      ? "bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-2.5 py-1">
              <ArrowUpDown
                className="h-3.5 w-3.5 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <label htmlFor="material-sort-select" className="sr-only">
                {t("workshop.sortLabel")}
              </label>
              <select
                id="material-sort-select"
                data-testid="material-sort-select"
                aria-label={t("workshop.sortLabel")}
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "name" | "priceAsc" | "priceDesc")
                }
                className="bg-transparent max-sm:min-h-11 max-sm:grow text-xs font-semibold text-[var(--color-text-primary)] focus-visible:outline-none"
              >
                <option value="name">{t("workshop.sortName")}</option>
                <option value="priceAsc">{t("workshop.sortPriceAsc")}</option>
                <option value="priceDesc">{t("workshop.sortPriceDesc")}</option>
              </select>
            </div>
          </div>
        </div>
      }
    >
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {filteredMaterials.map((m) => {
          const isActiveInCalc =
            (m.type === "fdm" &&
              activeTechnology === "fdm" &&
              fdmMaterial?.type === m.name &&
              fdmMaterial?.costPerKg === m.avgPrice) ||
            (m.type === "resin" &&
              activeTechnology === "resin" &&
              resinMaterial?.type === m.name &&
              resinMaterial?.costPerLiter === m.avgPrice);

          return (
            <CatalogCard key={m.id} ariaLabel={m.name} className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-[var(--color-text-primary)]">
                    {m.name}
                  </div>
                  <div className="text-xs text-[var(--color-text-muted)] uppercase">
                    {m.type}
                  </div>
                </div>
                {m.custom && (
                  /* contrast-site: catalog-tab-material-custom-badge */
                  <span className="text-[10px] px-2 py-1 rounded-full bg-[var(--color-accent)]/20 text-[var(--color-accent)]">
                    {t("catalog.customBadge")}
                  </span>
                )}
              </div>
              <div className="text-xs text-[var(--color-text-secondary)]">
                {t("catalog.density")}: {m.density}
              </div>
              <div className="text-xs text-[var(--color-text-secondary)]">
                {t("catalog.avgPrice")}: {currencySymbol} {m.avgPrice}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border)] pt-2">
                <button
                  type="button"
                  data-testid="catalog-apply-material-btn"
                  aria-pressed={isActiveInCalc}
                  onClick={() => applyMaterialToCalculator(m)}
                  className={`inline-flex min-h-11 sm:min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                    isActiveInCalc
                      ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                      : "border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
                  }`}
                >
                  {isActiveInCalc ? (
                    <Check
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isActiveInCalc
                      ? t("workshop.activeInCalculator")
                      : t("workshop.applyMaterial")}
                  </span>
                </button>
                {!m.custom && (
                  <button
                    type="button"
                    data-testid="catalog-clone-material-btn"
                    onClick={() => cloneMaterialToMine(m)}
                    className="inline-flex min-h-11 sm:min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  >
                    <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{t("workshop.cloneToMine")}</span>
                  </button>
                )}
                {m.custom && (
                  <button
                    onClick={() => store.removeMaterial(m.id)}
                    className="ml-auto text-xs text-[var(--color-danger)] hover:opacity-80 focus-visible:ring-2 focus-visible:ring-[var(--color-danger)] focus-visible:outline-none rounded"
                  >
                    {t("catalog.remove")}
                  </button>
                )}
              </div>
            </CatalogCard>
          );
        })}
        {filteredMaterials.length === 0 && (
          <div
            role="status"
            aria-live="polite"
            className="col-span-full rounded-lg border border-dashed border-[var(--color-border)] p-6 text-center text-sm text-[var(--color-text-muted)] space-y-2"
          >
            <p>{t("history.noResults")}</p>
            {collection === "mine" && personalMaterials.length === 0 && (
              <button
                type="button"
                onClick={() => setCollection("library")}
                className="text-xs font-semibold text-[var(--color-accent)] underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] rounded"
              >
                {t("catalog.browseMaterialLibrary")}
              </button>
            )}
          </div>
        )}
      </div>
    </CatalogSectionLayout>
  );
}

function MarketplaceManager() {
  const store = useCatalogStore();
  const selectedMarketplace = useCalculatorStore((s) => s.selectedMarketplace);
  const setSelectedMarketplace = useCalculatorStore(
    (s) => s.setSelectedMarketplace,
  );
  const sellPrice = useCalculatorStore((s) => s.results?.sellPrice ?? 0);
  const { t } = useTranslation();
  const { symbol: currencySymbol, format: formatCurrency } = useCurrency();
  const [name, setName] = useState("");
  const [feePercent, setFeePercent] = useState("");
  const [feeFixed, setFeeFixed] = useState("");
  const [hasFreeShipping, setHasFreeShipping] = useState(false);
  const [search, setSearch] = useState("");
  const [collection, setCollection] = useState<"mine" | "library">("mine");

  const personalMarketplaces = useMemo(
    () => store.marketplaces.filter(isPersonalMarketplace),
    [store.marketplaces],
  );
  const libraryMarketplaces = useMemo(
    () => store.marketplaces.filter((m) => !isPersonalMarketplace(m)),
    [store.marketplaces],
  );

  const filteredMarketplaces = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const pool =
      collection === "mine" ? personalMarketplaces : libraryMarketplaces;
    return pool.filter((marketplace) => {
      const searchable = `${marketplace.name} ${marketplace.feePercent}% ${marketplace.feeFixed}`;
      return !query || searchable.toLocaleLowerCase().includes(query);
    });
  }, [collection, search, personalMarketplaces, libraryMarketplaces]);

  const cloneMarketplaceToMine = (m: (typeof store.marketplaces)[number]) => {
    store.addMarketplace({
      id: uid(),
      name: `${m.name} (${t("workshop.customSuffix")})`,
      feePercent: m.feePercent,
      feeFixed: m.feeFixed,
      hasFreeShipping: m.hasFreeShipping,
      logo: m.logo,
      custom: true,
    });
    setCollection("mine");
  };

  const add = () => {
    if (!name.trim()) return;
    store.addMarketplace({
      id: uid(),
      name,
      feePercent: Number(feePercent) || 0,
      feeFixed: Number(feeFixed) || 0,
      hasFreeShipping,
      custom: true,
    });
    setName("");
    setFeePercent("");
    setFeeFixed("");
    setHasFreeShipping(false);
  };

  return (
    <CatalogSectionLayout
      form={
        <div className="surface rounded-xl p-5 space-y-3">
          <div className="text-sm font-semibold text-[var(--color-text-primary)]">
            {t("catalog.addMarketplace")}
          </div>
          <Select
            label={t("catalog.selectMarketplace")}
            value=""
            onChange={(id) => {
              const m = marketplaces.find((mp) => mp.id === id);
              if (m) {
                setName(m.name);
                setFeePercent(String(m.feePercent));
                setFeeFixed(String(m.feeFixed));
                setHasFreeShipping(m.hasFreeShipping);
              }
            }}
            options={[
              {
                label: t("catalog.customMarketplace"),
                value: "",
                group: t("catalog.marketplaceManualGroup"),
              },
              ...marketplaces.map((m) => ({
                label: m.name,
                value: m.id,
                image: resolveMarketplaceImageSource(m.logo) ?? undefined,
                group: t("catalog.marketplaceLibrary"),
                subtitle: `${m.feePercent}% + ${currencySymbol}${m.feeFixed}`,
              })),
            ]}
            search
            groups
          />
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--color-border)]" />
            </div>
            <div className="relative flex justify-center text-xs text-[var(--color-text-muted)]">
              <span className="bg-[var(--color-bg-primary)] px-2">
                {t("catalog.orManual")}
              </span>
            </div>
          </div>
          <InputGroup
            label={t("catalog.marketplaceName")}
            value={name}
            onChange={setName}
          />
          <div className="grid grid-cols-2 gap-3">
            <InputGroup
              label={t("catalog.feePercent")}
              value={feePercent}
              onChange={setFeePercent}
              type="number"
              unit="%"
            />
            <InputGroup
              label={t("catalog.feeFixed")}
              value={feeFixed}
              onChange={setFeeFixed}
              type="number"
              prefix={currencySymbol}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={hasFreeShipping}
              onChange={(e) => setHasFreeShipping(e.target.checked)}
              className="rounded bg-[var(--color-bg-elevated)] border-[var(--color-border)]"
            />
            {t("catalog.freeShipping")}
          </label>
          <button
            type="button"
            onClick={add}
            className="w-full py-3 rounded-lg bg-[var(--accent-fill)] text-[var(--color-accent-fill-fg)] font-semibold hover:bg-[var(--accent-fill-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none font-display"
          >
            {t("catalog.save")}
          </button>
        </div>
      }
      toolbar={
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          <div
            className="inline-flex max-w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-1"
            role="group"
            aria-label={t("catalog.marketplaceCollections")}
          >
            {(
              [
                ["mine", "catalog.myMarketplaces", personalMarketplaces.length],
                [
                  "library",
                  "catalog.marketplaceLibrary",
                  libraryMarketplaces.length,
                ],
              ] as const
            ).map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                aria-pressed={collection === value}
                onClick={() => setCollection(value)}
                className={`min-h-11 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                  collection === value
                    ? "bg-[var(--accent-fill)] text-[var(--color-accent-fill-fg)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)]"
                }`}
              >
                {t(label)} <span className="opacity-75">({count})</span>
              </button>
            ))}
          </div>
          <CatalogSearchField
            label={t("catalog.marketplaceSearch")}
            value={search}
            onChange={setSearch}
          />
        </div>
      }
    >
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {filteredMarketplaces.map((m) => {
          const isSelected = selectedMarketplace?.id === m.id;
          const liveFee =
            sellPrice > 0 ? calculateMarketplaceFee(sellPrice, m) : null;
          const effectivePct =
            liveFee && sellPrice > 0
              ? ((liveFee.fee / sellPrice) * 100).toFixed(1)
              : null;

          return (
            <CatalogCard key={m.id} ariaLabel={m.name} className="space-y-3">
              <div className="flex min-w-0 items-center gap-3">
                <MarketplaceArt source={m.logo} className="h-12 w-12" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-[var(--color-text-primary)]">
                    {m.name}
                  </div>
                  <span
                    className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      m.custom
                        ? "border-[var(--color-accent-muted)] bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                        : "border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)]"
                    }`}
                  >
                    {m.custom
                      ? t("catalog.customMarketplace")
                      : t("catalog.defaultMarketplace")}
                  </span>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-3 text-xs">
                <div>
                  <dt className="text-[10px] text-[var(--color-text-muted)]">
                    {t("catalog.feePercent")}
                  </dt>
                  <dd className="font-semibold text-[var(--color-text-primary)]">
                    {m.feePercent}%
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[var(--color-text-muted)]">
                    {t("catalog.feeFixed")}
                  </dt>
                  <dd className="font-semibold text-[var(--color-text-primary)]">
                    {currencySymbol} {m.feeFixed}
                  </dd>
                </div>
                <div className="col-span-2 border-t border-[var(--color-border)] pt-2 text-[var(--color-text-secondary)]">
                  {m.hasFreeShipping
                    ? t("catalog.hasFreeShipping")
                    : t("catalog.noFreeShipping")}
                </div>
                {liveFee && effectivePct && (
                  <div
                    data-testid="catalog-channel-live-fee"
                    className="col-span-2 border-t border-[var(--color-border)] pt-1.5 text-[11px] font-medium text-[var(--color-text-secondary)]"
                  >
                    {t("workshop.estimatedFeeLive", {
                      fee: formatCurrency(liveFee.fee),
                      pct: effectivePct,
                    })}
                  </div>
                )}
              </dl>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  data-testid="catalog-select-channel-btn"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedMarketplace?.(m)}
                  className={`inline-flex min-h-11 sm:min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                    isSelected
                      ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                      : "border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
                  }`}
                >
                  {isSelected ? (
                    <Check
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isSelected
                      ? t("workshop.activeChannel")
                      : t("workshop.selectChannel")}
                  </span>
                </button>
                {!m.custom && (
                  <button
                    type="button"
                    data-testid="catalog-clone-channel-btn"
                    onClick={() => cloneMarketplaceToMine(m)}
                    className="inline-flex min-h-11 sm:min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  >
                    <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{t("workshop.cloneToMine")}</span>
                  </button>
                )}
                {m.custom && (
                  <button
                    onClick={() => store.removeMarketplace(m.id)}
                    className="ml-auto text-xs text-[var(--color-danger)] hover:opacity-80 focus-visible:ring-2 focus-visible:ring-[var(--color-danger)] focus-visible:outline-none rounded"
                  >
                    {t("catalog.remove")}
                  </button>
                )}
              </div>
            </CatalogCard>
          );
        })}
        {filteredMarketplaces.length === 0 && (
          <div
            role="status"
            aria-live="polite"
            className="col-span-full rounded-lg border border-dashed border-[var(--color-border)] p-6 text-center text-sm text-[var(--color-text-muted)] space-y-2"
          >
            <p>{t("history.noResults")}</p>
            {collection === "mine" && personalMarketplaces.length === 0 && (
              <button
                type="button"
                onClick={() => setCollection("library")}
                className="text-xs font-semibold text-[var(--color-accent)] underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] rounded"
              >
                {t("catalog.browseMarketplaceLibrary")}
              </button>
            )}
          </div>
        )}
      </div>
    </CatalogSectionLayout>
  );
}
