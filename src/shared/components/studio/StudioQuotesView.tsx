import React, { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FileText,
  Plus,
  Edit2,
  Trash2,
  Check,
  Clock,
  DollarSign,
  Users,
  Calendar,
  Eye,
  Download,
  List,
  LayoutGrid,
  Upload,
  Sparkles,
} from "lucide-react";
import { BrandIcon } from "@/shared/components/BrandIcon";
import { Tab } from "@/shared/components/AppShell/tabs";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import { useCustomerStore } from "@/shared/stores/customerStore";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { Quote, QuoteFormData } from "@/shared/types";
import { PiiWriteRefusalNotice } from "@/shared/components/Privacy/PiiWriteRefusalNotice";
import {
  PII_STORE_KEY,
  beginPiiSurfaceWrite,
} from "@/shared/lib/localPiiPersistence";
import { guardExport } from "@/shared/lib/demoExportGuard";
import { importData } from "@/shared/lib/dataSync";
import confetti from "canvas-confetti";
import { exportCommercialQuotePdf } from "./exportQuotePdf";
import {
  StudioWhatsAppModal,
  type StudioWhatsAppModalInitialData,
} from "./StudioWhatsAppModal";
import { useWorkspaceContainerClass } from "./workspaceWidth";
import { useEscapeKey } from "./useEscapeKey";
import { StudioKpiStrip, type StudioKpiItem } from "./StudioKpiStrip";
import { StudioViewToolbar } from "./StudioViewToolbar";
import { StudioSplitInspector } from "./StudioSplitInspector";

interface StudioQuotesViewProps {
  onTabChange?: (tab: Tab) => void;
  onOpenNewQuote?: () => void;
}

type FeedbackTone = "positive" | "warning" | "critical";

/** Status text and borders pair with theme-reactive semantic surfaces. */
const FEEDBACK_CLASS: Record<FeedbackTone, string> = {
  positive: "border-positive/40 text-positive",
  warning: "border-warning/40 text-warning",
  critical: "border-critical/40 text-critical",
};

const STATUS_CONFIG: Record<
  Quote["status"],
  { labelKey: string; color: string; bg: string; border: string }
> = {
  draft: {
    labelKey: "studio.quotes.status.draft",
    color: "text-text-secondary",
    bg: "bg-surface-sunken",
    border: "border-border-subtle",
  },
  sent: {
    labelKey: "studio.quotes.status.sent",
    color: "text-accent",
    bg: "bg-accent-subtle",
    border: "border-accent/40",
  },
  approved: {
    labelKey: "studio.quotes.status.approved",
    color: "text-positive",
    bg: "bg-positive-subtle",
    border: "border-positive/40",
  },
  rejected: {
    labelKey: "studio.quotes.status.rejected",
    color: "text-critical",
    bg: "bg-critical-subtle",
    border: "border-critical/40",
  },
};

const EMPTY_ITEM = {
  name: "",
  quantity: 1,
  unitPrice: 0,
  discountPercent: 0,
};

export const StudioQuotesView: React.FC<StudioQuotesViewProps> = ({
  onOpenNewQuote,
}) => {
  const { t, i18n } = useTranslation();
  const locale = i18n?.language || "pt-BR";
  const containerClass = useWorkspaceContainerClass();
  const { format: formatCurrency, symbol: currencySymbol } = useCurrency();
  const quotes = useQuoteStore((s) => s.quotes);
  const addQuote = useQuoteStore((s) => s.addQuote);
  const updateQuote = useQuoteStore((s) => s.updateQuote);
  const removeQuote = useQuoteStore((s) => s.removeQuote);
  const setQuoteStatus = useQuoteStore((s) => s.setQuoteStatus);
  const customers = useCustomerStore((s) => s.customers);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | Quote["status"]>(
    "all",
  );
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const isDesktopTableViewport = useMediaQuery("(min-width: 768px)");
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [whatsAppData, setWhatsAppData] =
    useState<StudioWhatsAppModalInitialData | null>(null);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  // Consumes `quotes.saveSuccess` (pt-BR/en-US parity) via the same polite
  // status-banner pattern as ProductActionsCard, so a save is confirmed in the
  // user's language instead of only by a confetti burst.
  const [feedback, setFeedback] = useState<{
    tone: FeedbackTone;
    message: string;
  } | null>(null);
  const itemSeq = useRef(0);
  const importInputRef = useRef<HTMLInputElement>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await importData(file, { mode: "merge" });
      setFeedback({
        tone: "positive",
        message: t("studio.quotes.importSuccess", { count: res.imported }),
      });
    } catch (err) {
      setFeedback({
        tone: "critical",
        message:
          err instanceof Error ? err.message : t("studio.quotes.importFailed"),
      });
    } finally {
      if (e.target) e.target.value = "";
    }
  };

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [viewingQuote, setViewingQuote] = useState<Quote | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Topmost layer first: WhatsApp can be opened over the viewing modal.
  useEscapeKey(
    isWhatsAppModalOpen ||
      confirmDeleteId !== null ||
      isFormOpen ||
      viewingQuote !== null,
    () => {
      if (isWhatsAppModalOpen) setIsWhatsAppModalOpen(false);
      else if (confirmDeleteId !== null) setConfirmDeleteId(null);
      else if (isFormOpen) setIsFormOpen(false);
      else setViewingQuote(null);
    },
  );

  const [formError, setFormError] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [status, setStatus] = useState<Quote["status"]>("draft");
  const [validUntil, setValidUntil] = useState("");
  const [paymentTerms, setPaymentTerms] = useState(
    "50% entrada + 50% na entrega",
  );
  const [notes, setNotes] = useState("");
  const [deliveryEstimate, setDeliveryEstimate] = useState("");
  const [globalDiscount, setGlobalDiscount] = useState(0);
  const [items, setItems] = useState<
    {
      name: string;
      quantity: number;
      unitPrice: number;
      discountPercent: number;
    }[]
  >([]);

  // Filtered quotes
  const filteredQuotes = useMemo(
    () =>
      quotes.filter((q) => {
        if (statusFilter !== "all" && q.status !== statusFilter) return false;
        if (!search.trim()) return true;
        const query = search.toLowerCase();
        const customer = customers.find((c) => c.id === q.customerId);
        // `customerSnapshot` is the single authority for the customer's name on a
        // stored quote. The live customer record wins when it is still around;
        // the snapshot is what keeps the quote readable after a customer is gone.
        const snapshotName = q.customerSnapshot?.name;
        return (
          q.title.toLowerCase().includes(query) ||
          String(q.number).includes(query) ||
          (snapshotName && snapshotName.toLowerCase().includes(query)) ||
          (customer && customer.name.toLowerCase().includes(query))
        );
      }),
    [quotes, statusFilter, search, customers],
  );

  const selectedQuote = useMemo(
    () => filteredQuotes.find((q) => q.id === selectedQuoteId) ?? null,
    [filteredQuotes, selectedQuoteId],
  );

  // KPI calculations
  const totalQuotesCount = quotes.length;
  const approvedQuotes = quotes.filter((q) => q.status === "approved");
  const approvedTotal = approvedQuotes.reduce(
    (acc, q) => acc + (q.total || 0),
    0,
  );
  const pendingQuotes = quotes.filter(
    (q) => q.status === "sent" || q.status === "draft",
  );
  const pendingTotal = pendingQuotes.reduce(
    (acc, q) => acc + (q.total || 0),
    0,
  );
  const avgTicket =
    totalQuotesCount > 0
      ? quotes.reduce((acc, q) => acc + (q.total || 0), 0) / totalQuotesCount
      : 0;

  const kpiItems: StudioKpiItem[] = [
    {
      id: "total-quotes",
      label: t("studio.quotes.kpiTotal"),
      value: totalQuotesCount,
      unit: t("studio.quotes.kpiIssued"),
      subtitle: t("studio.quotes.kpiPending", { count: pendingQuotes.length }),
      icon: <FileText className="w-4 h-4 text-accent" />,
    },
    {
      id: "approved-total",
      label: t("studio.quotes.kpiApproved"),
      value: formatCurrency(approvedTotal),
      subtitle: t("studio.quotes.kpiClosed", { count: approvedQuotes.length }),
      icon: <Check className="w-4 h-4 text-positive" />,
      tone: "positive",
    },
    {
      id: "pending-total",
      label: t("studio.quotes.kpiOpen"),
      value: formatCurrency(pendingTotal),
      subtitle: t("studio.quotes.kpiOpenSub"),
      icon: <Clock className="w-4 h-4 text-warning" />,
      tone: "warning",
    },
    {
      id: "avg-ticket",
      label: t("studio.quotes.kpiAverage"),
      value: formatCurrency(avgTicket),
      subtitle: t("studio.quotes.kpiAverageSub"),
      icon: <DollarSign className="w-4 h-4 text-accent" />,
      tone: "accent",
    },
  ];

  const openCreateModal = () => {
    setEditingQuote(null);
    setTitle("Orçamento de Impressão 3D");
    setCustomerId(customers[0]?.id || "");
    setCustomerName(customers[0]?.name || "");
    setStatus("draft");
    // Default validity: 15 days ahead
    const d = new Date();
    d.setDate(d.getDate() + 15);
    setValidUntil(d.toISOString().slice(0, 10));
    setPaymentTerms("50% sinal + 50% entrega (PIX)");
    setNotes("Peças produzidas em alta resolução com tolerância de encaixe.");
    setGlobalDiscount(0);
    setItems([{ ...EMPTY_ITEM }]);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (q: Quote) => {
    setEditingQuote(q);
    setTitle(q.title);
    setCustomerId(q.customerId || "");
    setCustomerName(q.customerSnapshot?.name || "");
    setStatus(q.status);
    setValidUntil(q.validUntil || "");
    setPaymentTerms(q.paymentTerms || "");
    setNotes(q.footerNote || "");
    setDeliveryEstimate(q.deliveryEstimate || "");
    setGlobalDiscount(q.globalDiscountPercent || 0);
    setItems(
      q.items.map((it) => ({
        name: it.name,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        discountPercent: it.discountPercent || 0,
      })),
    );
    setFormError(null);
    setIsFormOpen(true);
  };

  const addItemToForm = () => {
    setItems((prev) => [...prev, { ...EMPTY_ITEM }]);
  };

  const removeItemFromForm = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateItemInForm = (
    idx: number,
    field: "name" | "quantity" | "unitPrice" | "discountPercent",
    value: string | number,
  ) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[idx] = {
        ...copy[idx],
        [field]: field === "name" ? value : Number(value) || 0,
      };
      return copy;
    });
  };

  const formSubtotal = items.reduce(
    (acc, it) => acc + it.quantity * it.unitPrice,
    0,
  );
  const formDiscountVal = formSubtotal * (globalDiscount / 100);
  const formTotal = Math.max(0, formSubtotal - formDiscountVal);

  const handleSaveQuote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (items.length === 0) {
      setFormError("studio.quotes.itemsRequired");
      return;
    }
    if (items.some((it) => !it.name.trim())) {
      setFormError("studio.quotes.itemNameRequired");
      return;
    }
    setFormError(null);

    // H-4: refuse BEFORE the quote enters memory. If Desktop storage is not
    // ready, the store could mutate in memory, the UI would say "saved", and
    // write, and the quote would evaporate on reload with no message at all.
    if (beginPiiSurfaceWrite(PII_STORE_KEY.quotes) !== null) return;

    const payload: QuoteFormData = {
      title,
      customerId: customerId || undefined,
      customerSnapshot: customerName.trim()
        ? { name: customerName.trim() }
        : undefined,
      status,
      validUntil,
      paymentTerms,
      footerNote: notes || undefined,
      globalDiscountPercent: globalDiscount,
      // The caller owns the price: this form is where the unit price was
      // typed, so it travels with the line instead of the store guessing 0.
      items: items.map((it) => ({
        historyEntryId: `quote_item_${itemSeq.current++}`,
        name: it.name,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        discountPercent: it.discountPercent,
      })),
      deliveryEstimate,
    };

    if (editingQuote) {
      updateQuote(editingQuote.id, {
        title: payload.title,
        customerId: payload.customerId,
        customerSnapshot: payload.customerSnapshot,
        status: payload.status,
        validUntil: payload.validUntil,
        paymentTerms: payload.paymentTerms,
        deliveryEstimate: payload.deliveryEstimate,
        footerNote: payload.footerNote,
        globalDiscountPercent: payload.globalDiscountPercent,
        items: payload.items.map((item, idx) => ({
          historyEntryId:
            editingQuote.items[idx]?.historyEntryId ?? item.historyEntryId,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice:
            item.quantity * item.unitPrice * (1 - item.discountPercent / 100),
          discountPercent: item.discountPercent,
        })),
        subtotal: formSubtotal,
        discountAmount: formDiscountVal,
        total: formTotal,
      });
      setFeedback({ tone: "positive", message: t("quotes.updatedSuccess") });
    } else {
      addQuote(payload);
      confetti({ particleCount: 40, spread: 60, origin: { y: 0.8 } });
      setFeedback({ tone: "positive", message: t("quotes.saveSuccess") });
    }

    setIsFormOpen(false);
  };

  // Export Quote to Professional PDF using centralized export helper
  const exportQuoteToPdf = (quote: Quote) => {
    const customer = customers.find((c) => c.id === quote.customerId);
    exportCommercialQuotePdf(quote, customer);
  };

  // WhatsApp Share helper with interactive modal & customized templates
  const shareWhatsApp = (q: Quote): void => {
    if (guardExport()) return;
    const customer = customers.find((c) => c.id === q.customerId);
    setWhatsAppData({
      clientName: customer ? customer.name : q.customerSnapshot?.name || "",
      clientPhone: customer ? customer.phone : "",
      clientCompany: customer ? customer.company : "",
      projectName: `Orçamento #${String(q.number).padStart(3, "0")} - ${q.title}`,
      items: q.items.map((it) => `${it.quantity}x ${it.name}`).join(", "),
      totalValue: q.total,
      paymentTerms: q.paymentTerms,
    });
    setIsWhatsAppModalOpen(true);
  };

  const handleQuickStatusUpdate = (
    quote: Quote,
    nextStatus: Quote["status"],
  ) => {
    if (beginPiiSurfaceWrite(PII_STORE_KEY.quotes) !== null) return;
    setQuoteStatus(quote.id, nextStatus);
    if (viewingQuote?.id === quote.id) {
      setViewingQuote({ ...quote, status: nextStatus });
    }
  };

  const selectedCustomerObj = selectedQuote
    ? customers.find((c) => c.id === selectedQuote.customerId)
    : undefined;
  const selectedCustomerName = selectedQuote
    ? selectedCustomerObj?.name ||
      selectedQuote.customerSnapshot?.name ||
      t("studio.quotes.unnamedCustomer")
    : "";

  return (
    <div
      className={`flex flex-col gap-6 text-text-primary ${containerClass} pb-20`}
    >
      {!isFormOpen && !viewingQuote && confirmDeleteId === null && (
        <PiiWriteRefusalNotice storeKey={PII_STORE_KEY.quotes} />
      )}
      {feedback !== null && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border bg-surface-raised px-4 py-2.5 text-xs font-semibold ${FEEDBACK_CLASS[feedback.tone]}`}
        >
          {feedback.message}
        </div>
      )}

      <StudioKpiStrip items={kpiItems} />

      <StudioViewToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t("studio.quotes.searchPlaceholder")}
        filters={
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "draft", "sent", "approved", "rejected"] as const).map(
                (st) => {
                  const count =
                    st === "all"
                      ? quotes.length
                      : quotes.filter((q) => q.status === st).length;
                  const label =
                    st === "all"
                      ? t("studio.quotes.filterAll")
                      : t(STATUS_CONFIG[st].labelKey);
                  const isActive = statusFilter === st;

                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                        isActive
                          ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                          : "bg-surface-sunken text-text-secondary hover:text-text-primary hover:bg-surface-overlay"
                      }`}
                    >
                      <span>{label}</span>
                      <span className="text-[10px] tabular-nums px-1.5 py-0.2 rounded bg-surface-raised/60">
                        {count}
                      </span>
                    </button>
                  );
                },
              )}
            </div>

            <div className="hidden md:flex items-center bg-surface-sunken border border-border-subtle rounded-xl p-0.5 shrink-0 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`flex min-h-11 items-center gap-1.5 px-3 py-1 rounded-lg transition-all font-semibold ${
                  viewMode === "list"
                    ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                    : "text-text-secondary hover:text-text-primary"
                }`}
                title={t("studio.quotes.listViewTitle")}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {t("studio.quotes.list")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`flex min-h-11 items-center gap-1.5 px-3 py-1 rounded-lg transition-all font-semibold ${
                  viewMode === "grid"
                    ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                    : "text-text-secondary hover:text-text-primary"
                }`}
                title={t("studio.quotes.gridViewTitle")}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {t("studio.quotes.cards")}
                </span>
              </button>
            </div>
          </>
        }
        actions={
          <>
            {onOpenNewQuote ? (
              <button
                type="button"
                onClick={onOpenNewQuote}
                className="flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-sunken border border-border-subtle hover:bg-surface-overlay text-text-secondary hover:text-text-primary text-xs font-semibold transition-all shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                <span className="hidden md:inline">
                  {t("studio.quotes.quickProposal")}
                </span>
              </button>
            ) : null}

            <input
              ref={importInputRef}
              type="file"
              accept=".open3dcalc,.json,application/json"
              onChange={handleImportFile}
              className="sr-only"
              aria-label={t("studio.quotes.importAria")}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title={t("studio.quotes.importTitle")}
              className="flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-sunken border border-border-subtle hover:bg-surface-overlay text-text-secondary hover:text-text-primary text-xs font-semibold transition-all shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {t("studio.quotes.import")}
              </span>
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] text-xs font-bold transition-all shadow-md shrink-0 hover:scale-[1.02] active:scale-[0.98] font-display"
            >
              <Plus className="w-4 h-4" />
              <span>{t("studio.quotes.newQuote")}</span>
            </button>
          </>
        }
      />

      {/* Quote List or Cards + Split Inspector */}
      {filteredQuotes.length === 0 ? (
        <div className="bg-surface-raised border border-border-subtle rounded-2xl p-12 text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-accent-subtle border border-accent/20 flex items-center justify-center text-accent mb-3">
            <FileText className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-text-primary mb-1">
            {t("studio.quotes.emptyTitle")}
          </h3>
          <p className="text-xs text-text-secondary max-w-sm mb-4">
            {search || statusFilter !== "all"
              ? t("studio.quotes.emptyFiltered")
              : t("studio.quotes.emptyHint")}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={openCreateModal}
              className="flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] text-xs font-bold transition-all shadow-md font-display"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t("studio.quotes.createFirst")}</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-lg bg-surface-raised border border-border-subtle hover:bg-surface-overlay text-text-secondary hover:text-text-primary text-xs font-semibold transition-all"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t("studio.quotes.importData")}</span>
            </button>
          </div>
        </div>
      ) : (
        <StudioSplitInspector
          isOpen={selectedQuote !== null}
          onClose={() => setSelectedQuoteId(null)}
          title={selectedQuote?.title || t("studio.quotes.proposal")}
          subtitle={
            selectedQuote
              ? `#${String(selectedQuote.number).padStart(3, "0")} • ${selectedCustomerName}`
              : undefined
          }
          badge={
            selectedQuote ? (
              <span
                className={`inline-block text-[10px] uppercase px-2.5 py-0.5 rounded-full font-bold border ${STATUS_CONFIG[selectedQuote.status].bg} ${STATUS_CONFIG[selectedQuote.status].color} ${STATUS_CONFIG[selectedQuote.status].border}`}
              >
                {t(STATUS_CONFIG[selectedQuote.status].labelKey)}
              </span>
            ) : null
          }
          inspectorContent={
            selectedQuote ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-text-secondary">
                    {t("studio.quotes.quickStatus")}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["draft", "sent", "approved", "rejected"] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            handleQuickStatusUpdate(selectedQuote, st)
                          }
                          className={`min-h-10 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                            selectedQuote.status === st
                              ? `${STATUS_CONFIG[st].bg} ${STATUS_CONFIG[st].color} ${STATUS_CONFIG[st].border}`
                              : "bg-surface-sunken border-border-subtle text-text-secondary hover:bg-surface-overlay hover:text-text-primary"
                          }`}
                        >
                          {t(STATUS_CONFIG[st].labelKey)}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div className="bg-surface-sunken border border-border-subtle rounded-xl p-3 space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-text-secondary block">
                    {t("studio.quotes.parts", {
                      count: selectedQuote.items.length,
                    })}
                  </span>
                  {selectedQuote.items.map((it, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between text-xs text-text-secondary border-b border-border-subtle pb-1 last:border-none last:pb-0"
                    >
                      <span className="truncate">
                        {it.quantity}x {it.name}
                      </span>
                      <span className="tabular-nums font-bold text-positive shrink-0 ml-2">
                        {formatCurrency(it.quantity * it.unitPrice)}
                      </span>
                    </div>
                  ))}
                  <div className="pt-2 border-t border-border-subtle flex items-center justify-between">
                    <span className="text-[10px] uppercase text-text-muted">
                      {t("studio.quotes.finalTotal")}
                    </span>
                    <span className="text-base font-extrabold text-positive tabular-nums">
                      {formatCurrency(selectedQuote.total)}
                    </span>
                  </div>
                </div>

                <div className="bg-surface-sunken border border-border-subtle rounded-xl p-3 space-y-1 text-[11px] text-text-secondary">
                  <div className="flex justify-between gap-2">
                    <span>{t("studio.quotes.payment")}</span>
                    <strong className="text-text-primary text-right">
                      {selectedQuote.paymentTerms ||
                        t("studio.quotes.toBeAgreed")}
                    </strong>
                  </div>
                  {selectedQuote.deliveryEstimate ? (
                    <div className="flex justify-between gap-2">
                      <span>{t("studio.quotes.leadTime")}</span>
                      <strong className="text-text-primary">
                        {selectedQuote.deliveryEstimate}
                      </strong>
                    </div>
                  ) : null}
                  {selectedQuote.validUntil ? (
                    <div className="flex justify-between gap-2">
                      <span>{t("studio.quotes.validity")}</span>
                      <strong className="text-text-primary">
                        {new Date(selectedQuote.validUntil).toLocaleDateString(
                          locale,
                        )}
                      </strong>
                    </div>
                  ) : null}
                </div>
              </>
            ) : null
          }
          footer={
            selectedQuote ? (
              <>
                <button
                  type="button"
                  onClick={() => exportQuoteToPdf(selectedQuote)}
                  className="flex-1 flex min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:brightness-110 text-[var(--color-accent-fill-fg)] font-bold text-xs transition-all font-display"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t("studio.quotes.commercialPdf")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => shareWhatsApp(selectedQuote)}
                  className="flex min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--accent-fill-fg)] font-bold text-xs hover:brightness-110 transition-all font-display"
                >
                  <BrandIcon brand="whatsapp" className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(selectedQuote)}
                  className="flex min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface-sunken hover:bg-surface-overlay border border-border-subtle text-text-primary font-semibold text-xs transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>{t("studio.quotes.edit")}</span>
                </button>
              </>
            ) : null
          }
        >
          {viewMode === "list" && isDesktopTableViewport ? (
            <div className="hidden md:block bg-surface-raised border border-border-subtle rounded-2xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border-subtle bg-surface-sunken text-[10px] uppercase tracking-wider text-text-secondary">
                      <th className="py-3.5 px-3 font-bold">
                        {t("studio.quotes.colCode")}
                      </th>
                      <th className="py-3.5 px-3 font-bold">
                        {t("studio.quotes.colCustomer")}
                      </th>
                      <th className="py-3.5 px-3 font-bold">
                        {t("studio.quotes.colProposal")}
                      </th>
                      <th className="py-3.5 px-3 font-bold">
                        {t("studio.quotes.colIssued")}
                      </th>
                      <th className="py-3.5 px-3 font-bold text-center">
                        {t("studio.quotes.colStatus")}
                      </th>
                      <th className="py-3.5 px-3 font-bold text-right">
                        {t("studio.quotes.colValue")}
                      </th>
                      <th className="py-3.5 px-3 font-bold text-right">
                        {t("studio.quotes.colActions")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredQuotes.map((quote) => {
                      const customer = customers.find(
                        (c) => c.id === quote.customerId,
                      );
                      const statusCfg = STATUS_CONFIG[quote.status];
                      const customerDisplayName = customer
                        ? customer.name
                        : quote.customerSnapshot?.name ||
                          t("studio.quotes.unnamedCustomer");
                      const dateStr = new Date(
                        quote.createdAt,
                      ).toLocaleDateString(locale);
                      const isSelected = selectedQuote?.id === quote.id;

                      return (
                        <tr
                          key={quote.id}
                          onClick={() =>
                            setSelectedQuoteId((prev) =>
                              prev === quote.id ? null : quote.id,
                            )
                          }
                          className={`cursor-pointer transition-colors group ${
                            isSelected
                              ? "bg-accent-subtle/30"
                              : "hover:bg-surface-overlay/50"
                          }`}
                        >
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="text-xs tabular-nums font-bold text-accent px-2 py-1 rounded bg-accent-subtle border border-accent/20">
                              #{String(quote.number).padStart(3, "0")}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-surface-sunken border border-border-subtle flex items-center justify-center text-[10px] font-bold text-text-secondary">
                                {customerDisplayName
                                  .substring(0, 2)
                                  .toUpperCase()}
                              </div>
                              <div>
                                <span className="font-semibold text-text-primary block">
                                  {customerDisplayName}
                                </span>
                                {customer?.company ? (
                                  <span className="text-[10px] text-text-secondary">
                                    {customer.company}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="max-w-xs md:max-w-md">
                              <span className="font-bold text-text-secondary block truncate group-hover:text-accent transition-colors">
                                {quote.title}
                              </span>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-text-secondary truncate">
                                <span className="px-1.5 py-0.2 rounded bg-surface-sunken text-[10px] text-text-secondary tabular-nums">
                                  {t("studio.quotes.itemCount", {
                                    count: quote.items.length,
                                  })}
                                </span>
                                <span className="truncate">
                                  {quote.items
                                    .map((it) => `${it.quantity}x ${it.name}`)
                                    .join(", ")}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap text-text-secondary tabular-nums text-[11px]">
                            <div className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-text-muted" />
                              <span>{dateStr}</span>
                            </div>
                            {quote.validUntil ? (
                              <span className="text-[10px] text-text-muted block">
                                {t("studio.quotes.until", {
                                  date: new Date(
                                    quote.validUntil,
                                  ).toLocaleDateString(locale),
                                })}
                              </span>
                            ) : null}
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap text-center">
                            <span
                              className={`inline-block text-[10px] uppercase px-2.5 py-1 rounded-full font-bold border ${statusCfg.bg} ${statusCfg.color} ${statusCfg.border}`}
                            >
                              {t(statusCfg.labelKey)}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap text-right">
                            <span className="text-sm font-extrabold text-positive tabular-nums">
                              {formatCurrency(quote.total)}
                            </span>
                          </td>

                          <td
                            className="py-3.5 px-3 whitespace-nowrap text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewingQuote(quote)}
                                className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-accent-subtle hover:brightness-110 text-accent border border-accent/30 transition-all"
                                title={t("studio.quotes.viewTitle")}
                                aria-label={t("studio.quotes.viewAria", {
                                  number: String(quote.number).padStart(3, "0"),
                                  customer: customerDisplayName,
                                })}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => exportQuoteToPdf(quote)}
                                className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-surface-overlay text-text-secondary hover:text-text-primary border border-border-subtle transition-colors"
                                title={t(
                                  "studio.quotes.downloadCommercialTitle",
                                )}
                                aria-label={t("studio.quotes.downloadAria", {
                                  number: String(quote.number).padStart(3, "0"),
                                  customer: customerDisplayName,
                                })}
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => shareWhatsApp(quote)}
                                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-positive/30 bg-positive-subtle p-1.5 text-positive transition-colors hover:border-[var(--accent-fill)] hover:bg-[var(--accent-fill)] hover:text-[var(--accent-fill-fg)] active:scale-[.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-raised)]"
                                title={t("studio.quotes.sendTitle")}
                                aria-label={t("studio.quotes.sendAria", {
                                  number: String(quote.number).padStart(3, "0"),
                                  customer: customerDisplayName,
                                })}
                              >
                                <BrandIcon
                                  brand="whatsapp"
                                  className="h-3.5 w-3.5"
                                />
                              </button>

                              <button
                                type="button"
                                onClick={() => openEditModal(quote)}
                                className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-surface-overlay text-text-secondary hover:text-text-primary border border-border-subtle transition-colors"
                                title={t("studio.quotes.editTitle")}
                                aria-label={t("studio.quotes.editAria", {
                                  number: String(quote.number).padStart(3, "0"),
                                  customer: customerDisplayName,
                                })}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(quote.id)}
                                className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-critical-subtle text-text-secondary hover:text-critical border border-border-subtle hover:border-critical/30 transition-colors"
                                title={t("studio.quotes.deleteTitle")}
                                aria-label={t("studio.quotes.deleteAria", {
                                  number: String(quote.number).padStart(3, "0"),
                                  customer: customerDisplayName,
                                })}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 md:grid-cols-2 ${
                selectedQuote
                  ? "xl:grid-cols-2 2xl:grid-cols-3"
                  : "xl:grid-cols-3 2xl:grid-cols-4"
              } gap-4`}
            >
              {filteredQuotes.map((quote) => {
                const customer = customers.find(
                  (c) => c.id === quote.customerId,
                );
                const customerDisplayName = customer
                  ? customer.name
                  : quote.customerSnapshot?.name ||
                    t("studio.quotes.unnamedCustomer");
                const statusCfg = STATUS_CONFIG[quote.status];
                const isSelected = selectedQuote?.id === quote.id;

                return (
                  <div
                    key={quote.id}
                    onClick={() =>
                      setSelectedQuoteId((prev) =>
                        prev === quote.id ? null : quote.id,
                      )
                    }
                    className={`cursor-pointer bg-surface-raised hover:bg-surface-overlay/50 border rounded-2xl p-4 flex flex-col justify-between gap-4 transition-all group relative ${
                      isSelected
                        ? "border-accent ring-1 ring-accent/30"
                        : "border-border-subtle hover:border-border"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs tabular-nums font-bold text-accent px-2 py-0.5 rounded bg-accent-subtle border border-accent/20">
                          #{String(quote.number).padStart(3, "0")}
                        </span>
                        <span
                          className={`text-[9px] uppercase px-2 py-0.5 rounded-full font-bold border ${statusCfg.bg} ${statusCfg.color} ${statusCfg.border}`}
                        >
                          {t(statusCfg.labelKey)}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors line-clamp-1">
                        {quote.title}
                      </h3>

                      <div className="flex items-center gap-1.5 text-xs text-text-secondary mt-1 truncate">
                        <Users className="w-3.5 h-3.5 text-text-muted shrink-0" />
                        <span className="truncate text-text-secondary font-medium">
                          {customerDisplayName}
                        </span>
                      </div>

                      <div className="bg-surface-sunken border border-border-subtle rounded-xl p-2.5 mt-3 flex flex-col gap-1.5">
                        <div className="text-[11px] text-text-secondary flex items-center justify-between">
                          <span>
                            {t("studio.quotes.itemsInOrder", {
                              count: quote.items.length,
                            })}
                          </span>
                          <span className="tabular-nums text-text-muted">
                            {new Date(quote.createdAt).toLocaleDateString(
                              locale,
                            )}
                          </span>
                        </div>

                        <div className="space-y-1">
                          {quote.items.slice(0, 2).map((item, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between text-xs text-text-secondary truncate"
                            >
                              <span className="truncate text-[11px]">
                                {item.quantity}x {item.name}
                              </span>
                              <span className="tabular-nums text-text-secondary text-[10px] ml-2">
                                {formatCurrency(item.quantity * item.unitPrice)}
                              </span>
                            </div>
                          ))}
                          {quote.items.length > 2 && (
                            <span className="text-[10px] text-text-muted italic block">
                              {t("studio.quotes.moreItems", {
                                count: quote.items.length - 2,
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      className="pt-2 border-t border-border-subtle flex flex-col gap-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase text-text-muted">
                          {t("studio.quotes.totalValue")}
                        </span>
                        <span className="text-base font-extrabold text-positive tabular-nums">
                          {formatCurrency(quote.total)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setViewingQuote(quote)}
                          className="flex-1 flex min-h-11 items-center justify-center gap-1 py-1.5 rounded-lg bg-accent-subtle hover:brightness-110 text-accent font-semibold text-xs border border-accent/30 transition-all"
                          title={t("studio.quotes.viewDetailsTitle")}
                          aria-label={t("studio.quotes.viewAria", {
                            number: String(quote.number).padStart(3, "0"),
                            customer: customerDisplayName,
                          })}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t("studio.quotes.view")}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => exportQuoteToPdf(quote)}
                          className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-surface-overlay text-text-secondary hover:text-text-primary transition-colors border border-border-subtle"
                          title={t("studio.quotes.downloadTitle")}
                          aria-label={t("studio.quotes.downloadAria", {
                            number: String(quote.number).padStart(3, "0"),
                            customer: customerDisplayName,
                          })}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => shareWhatsApp(quote)}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-positive/30 bg-positive-subtle p-1.5 text-positive transition-colors hover:border-[var(--accent-fill)] hover:bg-[var(--accent-fill)] hover:text-[var(--accent-fill-fg)] active:scale-[.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-raised)]"
                          title={t("studio.quotes.shareTitle")}
                          aria-label={t("studio.quotes.sendAria", {
                            number: String(quote.number).padStart(3, "0"),
                            customer: customerDisplayName,
                          })}
                        >
                          <BrandIcon brand="whatsapp" className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditModal(quote)}
                          className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-surface-overlay text-text-secondary hover:text-text-primary transition-colors border border-border-subtle"
                          title={t("studio.quotes.editTitle")}
                          aria-label={t("studio.quotes.editAria", {
                            number: String(quote.number).padStart(3, "0"),
                            customer: customerDisplayName,
                          })}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(quote.id)}
                          className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-critical-subtle text-text-secondary hover:text-critical transition-colors border border-border-subtle hover:border-critical/30"
                          title={t("studio.quotes.deleteTitle")}
                          aria-label={t("studio.quotes.deleteAria", {
                            number: String(quote.number).padStart(3, "0"),
                            customer: customerDisplayName,
                          })}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </StudioSplitInspector>
      )}

      {/* Create / Edit Quote Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="studio-quote-form-title"
            className="bg-surface-raised border border-border-subtle rounded-2xl max-w-2xl w-full p-6 shadow-2xl flex flex-col gap-4 text-text-secondary animate-scale-in max-h-[90vh] overflow-y-auto"
          >
            <PiiWriteRefusalNotice storeKey={PII_STORE_KEY.quotes} />
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div>
                <h3
                  id="studio-quote-form-title"
                  className="text-base font-bold text-text-primary flex items-center gap-2"
                >
                  <FileText className="w-4 h-4 text-accent" />
                  {editingQuote
                    ? t("studio.quotes.formEditTitle", {
                        number: String(editingQuote.number).padStart(3, "0"),
                      })
                    : t("studio.quotes.formNewTitle")}
                </h3>
                <span className="text-xs text-text-secondary">
                  {t("studio.quotes.formSubtitle")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-text-secondary hover:text-text-primary p-1"
                aria-label={t("studio.quotes.closeProposal")}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveQuote} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.quotes.proposalTitle")}
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t("studio.quotes.titlePlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none focus:border-accent font-semibold"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.quotes.linkedCustomer")}
                  </label>
                  <select
                    value={customerId}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      const c = customers.find(
                        (cust) => cust.id === e.target.value,
                      );
                      if (c) setCustomerName(c.name);
                    }}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none focus:border-accent"
                  >
                    <option value="">
                      {t("studio.quotes.selectCustomer")}
                    </option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.company ? `(${c.company})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Status and Validity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.quotes.colStatus")}
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as Quote["status"])
                    }
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none"
                  >
                    <option value="draft">
                      {t("studio.quotes.status.draft")}
                    </option>
                    <option value="sent">
                      {t("studio.quotes.status.sent")}
                    </option>
                    <option value="approved">
                      {t("studio.quotes.status.approved")}
                    </option>
                    <option value="rejected">
                      {t("studio.quotes.status.rejected")}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.quotes.proposalValidity")}
                  </label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.quotes.globalDiscount")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={globalDiscount}
                    onChange={(e) => setGlobalDiscount(Number(e.target.value))}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none"
                  />
                </div>
              </div>

              {/* Items List */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs pb-1 border-b border-border-subtle">
                  <span className="font-bold text-text-primary">
                    {t("studio.quotes.formItems")}
                  </span>
                  <button
                    type="button"
                    onClick={addItemToForm}
                    className="flex items-center gap-1 text-accent hover:underline font-bold text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t("studio.quotes.addPart")}</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {items.map((it, idx) => (
                    <div
                      key={idx}
                      className="bg-surface-raised border border-border-subtle p-2.5 rounded-xl grid grid-cols-12 gap-2 items-center text-xs"
                    >
                      <div className="col-span-5">
                        <input
                          type="text"
                          aria-required="true"
                          aria-invalid={formError !== null && !it.name.trim()}
                          value={it.name}
                          onChange={(e) =>
                            updateItemInForm(idx, "name", e.target.value)
                          }
                          placeholder={t("studio.quotes.partNamePlaceholder")}
                          className="w-full bg-transparent border-b border-border-subtle px-1 py-1 text-xs text-text-primary outline-none focus:border-info"
                        />
                      </div>
                      <div className="col-span-2">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-text-muted">
                            {t("studio.quotes.qty")}
                          </span>
                          <input
                            type="number"
                            min="1"
                            value={it.quantity}
                            onChange={(e) =>
                              updateItemInForm(idx, "quantity", e.target.value)
                            }
                            className="w-full bg-surface-raised border border-border-subtle rounded px-1.5 py-1 text-xs text-text-primary text-center outline-none"
                          />
                        </div>
                      </div>
                      <div className="col-span-3">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-text-muted">
                            {currencySymbol}:
                          </span>
                          <input
                            type="number"
                            step="0.5"
                            value={it.unitPrice}
                            onChange={(e) =>
                              updateItemInForm(idx, "unitPrice", e.target.value)
                            }
                            className="w-full bg-surface-raised border border-border-subtle rounded px-1.5 py-1 text-xs text-text-primary text-right outline-none"
                          />
                        </div>
                      </div>
                      <div className="col-span-2 flex items-center justify-end gap-1">
                        <span className="tabular-nums text-positive text-xs font-bold">
                          {formatCurrency(it.quantity * it.unitPrice)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItemFromForm(idx)}
                          aria-label={t("studio.quotes.removeItem")}
                          className="text-text-muted hover:text-critical p-1"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {formError !== null && (
                <p role="alert" className="text-xs text-critical">
                  {t(formError)}
                </p>
              )}

              {/* Conditions and Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.quotes.paymentTermsLabel")}
                  </label>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    placeholder={t("studio.quotes.paymentPlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="studio-quote-delivery"
                    className="text-[10px] text-text-secondary uppercase block mb-1"
                  >
                    {t("quotes.deliveryEstimate")}
                  </label>
                  <input
                    id="studio-quote-delivery"
                    type="text"
                    value={deliveryEstimate}
                    onChange={(e) => setDeliveryEstimate(e.target.value)}
                    placeholder={t("studio.quotes.deliveryPlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="studio-quote-notes"
                    className="text-[10px] text-text-secondary uppercase block mb-1"
                  >
                    {t("quotes.footerNote")}
                  </label>
                  <input
                    id="studio-quote-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t("studio.quotes.notesPlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none"
                  />
                </div>
              </div>

              {/* Total Summary Footer */}
              <div className="bg-surface-sunken border border-border-subtle p-3 rounded-xl flex items-center justify-between text-xs">
                <span className="text-text-secondary">
                  {t("studio.quotes.subtotal")}{" "}
                  <strong className="text-text-secondary">
                    {formatCurrency(formSubtotal)}
                  </strong>
                  {globalDiscount > 0 &&
                    t("studio.quotes.discountSuffix", {
                      percent: globalDiscount,
                    })}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-text-secondary">
                    {t("studio.quotes.finalTotalColon")}
                  </span>
                  <span className="text-lg font-extrabold text-positive tabular-nums">
                    {formatCurrency(formTotal)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="min-h-11 px-4 py-2 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary bg-surface-sunken hover:bg-surface-overlay transition-colors"
                >
                  {t("studio.quotes.cancel")}
                </button>
                <button
                  type="submit"
                  className="min-h-11 px-5 py-2 rounded-lg text-xs font-bold text-[var(--color-accent-fill-fg)] bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 transition-colors shadow-md font-display"
                >
                  {editingQuote
                    ? t("studio.quotes.saveChanges")
                    : t("studio.quotes.createQuote")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Viewing Quote Modal */}
      {viewingQuote && (
        <div className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="studio-quote-view-title"
            className="bg-surface-raised border border-border-subtle rounded-2xl max-w-xl w-full p-6 shadow-2xl flex flex-col gap-4 text-text-secondary animate-scale-in"
          >
            <PiiWriteRefusalNotice storeKey={PII_STORE_KEY.quotes} />
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div>
                <span className="text-[10px] text-accent font-bold uppercase">
                  {t("studio.quotes.quoteNumber", {
                    number: String(viewingQuote.number).padStart(3, "0"),
                  })}
                </span>
                <h3
                  id="studio-quote-view-title"
                  className="text-base font-bold text-text-primary"
                >
                  {viewingQuote.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingQuote(null)}
                aria-label={t("studio.quotes.close")}
                className="text-text-secondary hover:text-text-primary p-1"
              >
                ✕
              </button>
            </div>

            {/* Status Switcher Quick Bar */}
            <div className="flex items-center justify-between p-2 rounded-xl bg-surface-sunken border border-border-subtle text-xs">
              <span className="text-text-secondary text-[11px] font-medium">
                {t("studio.quotes.changeStatus")}
              </span>
              <div className="flex items-center gap-1">
                {(["draft", "sent", "approved", "rejected"] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleQuickStatusUpdate(viewingQuote, st)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all ${
                        viewingQuote.status === st
                          ? `${STATUS_CONFIG[st].bg} ${STATUS_CONFIG[st].color} border ${STATUS_CONFIG[st].border}`
                          : "text-text-muted hover:text-text-secondary"
                      }`}
                    >
                      {t(STATUS_CONFIG[st].labelKey)}
                    </button>
                  ),
                )}
              </div>
            </div>

            {/* Items table */}
            <div className="flex flex-col gap-2">
              <span className="text-[10px] uppercase text-text-secondary font-bold">
                {t("studio.quotes.partsProducts")}
              </span>
              <div className="bg-surface-sunken border border-border-subtle rounded-xl p-3 space-y-2">
                {viewingQuote.items.map((it, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs border-b border-border-subtle pb-1.5 last:border-none last:pb-0"
                  >
                    <span className="text-text-secondary">
                      {it.quantity}x {it.name}
                    </span>
                    <span className="tabular-nums text-positive font-bold">
                      {formatCurrency(it.quantity * it.unitPrice)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Total and Notes */}
            <div className="flex items-center justify-between pt-2 border-t border-border-subtle">
              <div>
                <span className="text-[10px] text-text-muted uppercase block">
                  {t("studio.quotes.terms")}
                </span>
                <span className="text-xs text-text-secondary">
                  {viewingQuote.paymentTerms || t("studio.quotes.toBeAgreed")}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-text-muted uppercase block">
                  {t("studio.quotes.proposalTotal")}
                </span>
                <span className="text-xl font-extrabold text-positive tabular-nums">
                  {formatCurrency(viewingQuote.total)}
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => shareWhatsApp(viewingQuote)}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-fill)] bg-[var(--accent-fill)] px-3 py-2 text-xs font-bold text-[var(--accent-fill-fg)] shadow-sm transition-[filter,transform] hover:brightness-110 active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-raised)] font-display"
              >
                <BrandIcon brand="whatsapp" className="h-3.5 w-3.5" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => exportQuoteToPdf(viewingQuote)}
                className="flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-[var(--color-accent-fill-fg)] bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 transition-colors shadow-md font-display"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t("studio.quotes.downloadPdf")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="studio-quote-delete-title"
            aria-describedby="studio-quote-delete-description"
            className="bg-surface-raised border border-border-subtle rounded-2xl max-w-sm w-full p-5 shadow-2xl flex flex-col gap-3 text-text-secondary"
          >
            <PiiWriteRefusalNotice storeKey={PII_STORE_KEY.quotes} />
            <h4
              id="studio-quote-delete-title"
              className="text-sm font-bold text-text-primary"
            >
              {t("studio.quotes.deleteConfirmTitle")}
            </h4>
            <p
              id="studio-quote-delete-description"
              className="text-xs text-text-secondary"
            >
              {t("studio.quotes.deleteConfirmBody")}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-11 px-3 py-1.5 rounded-lg text-xs text-text-secondary hover:text-text-primary hover:bg-surface-overlay"
              >
                {t("studio.quotes.cancel")}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (beginPiiSurfaceWrite(PII_STORE_KEY.quotes) !== null)
                    return;
                  removeQuote(confirmDeleteId);
                  if (selectedQuoteId === confirmDeleteId) {
                    setSelectedQuoteId(null);
                  }
                  setConfirmDeleteId(null);
                }}
                className="min-h-11 px-3 py-1.5 rounded-lg text-xs font-bold bg-critical hover:ring-2 hover:ring-critical/40 text-text-inverse"
              >
                {t("studio.quotes.delete")}
              </button>
            </div>
          </div>
        </div>
      )}

      <StudioWhatsAppModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => setIsWhatsAppModalOpen(false)}
        initialData={whatsAppData ?? undefined}
      />
    </div>
  );
};
