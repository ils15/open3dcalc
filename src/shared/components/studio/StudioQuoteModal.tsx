import React, { useState } from "react";
import { X, Copy, Check, FileText, Printer, Save, Table } from "lucide-react";
import { useTranslation } from "react-i18next";
import confetti from "canvas-confetti";
import { downloadBlob } from "@/shared/lib/download";
import { PiiWriteRefusalNotice } from "@/shared/components/Privacy/PiiWriteRefusalNotice";
import { BrandIcon } from "@/shared/components/BrandIcon";
import { useCustomerStore } from "@/shared/stores/customerStore";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import {
  PII_STORE_KEY,
  beginPiiSurfaceWrite,
} from "@/shared/lib/localPiiPersistence";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { guardExport } from "@/shared/lib/demoExportGuard";
import { serializeCsvRows } from "@/shared/lib/csvExport";
import { StudioWhatsAppModal } from "./StudioWhatsAppModal";

export interface StudioQuoteModalSeed {
  projectName?: string;
  material?: string;
  weightGrams?: number;
  hours?: number;
  minutes?: number;
  totalCost?: number;
  sellPrice?: number;
  profit?: number;
  initialCustomerId?: string;
}

/** Only fills the preview: never saved as if it were a real customer. */
const SAMPLE_CLIENT_NAME = "Cliente Especial";

/** "10 dias corridos" → a real date, so the saved quote has a deadline. */
function validUntilFrom(validity: string): string {
  const days = Number(validity.match(/\d+/)?.[0]);
  if (!Number.isInteger(days) || days > 3650) return "";
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface StudioQuoteModalProps extends StudioQuoteModalSeed {
  isOpen: boolean;
  onClose: () => void;
}

export const StudioQuoteModal: React.FC<StudioQuoteModalProps> = (props) => {
  if (!props.isOpen) return null;
  return (
    <StudioQuoteModalContent
      key={props.initialCustomerId || "default"}
      {...props}
    />
  );
};

const StudioQuoteModalContent: React.FC<StudioQuoteModalProps> = ({
  onClose,
  projectName = "Suporte de Impressão 3D",
  material = "PLA Basic",
  weightGrams = 120,
  hours = 3,
  minutes = 45,
  totalCost = 18.5,
  sellPrice = 45.0,
  profit = 26.5,
  initialCustomerId,
}) => {
  const { t, i18n } = useTranslation();
  const locale = i18n?.language || "pt-BR";
  const { format: formatCurrency } = useCurrency();
  const customers = useCustomerStore((s) => s.customers);
  const initialCustomer = initialCustomerId
    ? customers.find((c) => c.id === initialCustomerId)
    : undefined;
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    initialCustomerId ?? "",
  );
  const [clientName, setClientName] = useState(
    initialCustomer?.name || SAMPLE_CLIENT_NAME,
  );
  const [clientCompany, setClientCompany] = useState(
    initialCustomer?.company || "",
  );
  const [paymentTerms, setPaymentTerms] = useState(
    "50% entrada + 50% entrega (PIX ou Cartão)",
  );
  const [deliveryDays, setDeliveryDays] = useState("2 a 3 dias úteis");
  const [proposalValidity, setProposalValidity] = useState("10 dias corridos");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const addQuote = useQuoteStore((s) => s.addQuote);
  const updateQuote = useQuoteStore((s) => s.updateQuote);
  const [savedQuoteId, setSavedQuoteId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");

  const handleSelectCustomer = (id: string) => {
    setSelectedCustomerId(id);
    const found = customers.find((c) => c.id === id);
    if (found) {
      setClientName(found.name);
      setClientCompany(found.company || "");
    }
  };

  const formattedSellPrice = formatCurrency(sellPrice ?? 45.0);
  const formattedCost = formatCurrency(totalCost ?? 18.5);
  const formattedProfit = formatCurrency(profit ?? 26.5);
  const marginPercent =
    totalCost > 0 ? Math.round(((profit || 0) / totalCost) * 100) : 100;

  const quoteText =
    `*PROPOSTA COMERCIAL & ORÇAMENTO DE FABRICAÇÃO 3D*\n` +
    `===============================================\n` +
    `Projeto: *${projectName}*\n` +
    `Cliente: *${clientName}*${clientCompany ? ` (${clientCompany})` : ""}\n` +
    `Data de Emissão: ${new Date().toLocaleDateString("pt-BR")}\n` +
    `Validade da Proposta: ${proposalValidity}\n` +
    `-----------------------------------------------\n` +
    `ESPECIFICAÇÕES TÉCNICAS DA PEÇA:\n` +
    `• Material: ${material}\n` +
    `• Peso Estimado: ${weightGrams}g\n` +
    `• Tempo de Máquina: ${hours}h ${minutes}min\n` +
    `• Acabamento: Remoção de suportes & inspeção dimensional\n` +
    `-----------------------------------------------\n` +
    `CONDIÇÕES COMERCIAIS:\n` +
    `• Investimento Total: *${formattedSellPrice}*\n` +
    `• Prazo de Fabricação: ${deliveryDays}\n` +
    `• Condição de Pagamento: ${paymentTerms}\n` +
    `===============================================\n` +
    `Open3DCalc Studio • Oficina de Manufatura Digital`;

  const handleCopy = async (): Promise<void> => {
    if (guardExport()) return;
    if (!navigator.clipboard) {
      setCopied(false);
      setCopyError(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(quoteText);
      setCopyError(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setCopyError(true);
    }
  };

  // The modal has no line editor, so a second save updates the same quote
  // instead of filling the list with copies.
  const handleSave = (): void => {
    if (beginPiiSurfaceWrite(PII_STORE_KEY.quotes) !== null) return;
    const name = clientName.trim();
    const details = {
      title: projectName,
      customerId: selectedCustomerId || undefined,
      customerSnapshot:
        name && name !== SAMPLE_CLIENT_NAME
          ? { name, company: clientCompany || undefined }
          : undefined,
      validUntil: validUntilFrom(proposalValidity),
      paymentTerms,
      deliveryEstimate: deliveryDays,
    };
    if (
      savedQuoteId &&
      useQuoteStore.getState().quotes.some((q) => q.id === savedQuoteId)
    ) {
      updateQuote(savedQuoteId, details);
    } else {
      setSavedQuoteId(
        addQuote({
          ...details,
          globalDiscountPercent: 0,
          items: [
            {
              historyEntryId: `quick_quote_${Date.now()}`,
              name: `${projectName} (${material})`,
              quantity: 1,
              unitPrice: sellPrice,
              discountPercent: 0,
            },
          ],
        }),
      );
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handlePrint = (): void => {
    if (guardExport()) return;
    confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
    window.print();
  };

  const handleDownloadCsv = (): void => {
    const csvContent = serializeCsvRows([
      {
        Projeto: projectName,
        Cliente: clientName,
        Material: material,
        Peso_g: weightGrams,
        Tempo_h: (hours + minutes / 60).toFixed(2),
        Custo_Fabricacao_BRL: totalCost.toFixed(2),
        Preco_Venda_BRL: sellPrice.toFixed(2),
        Lucro_BRL: profit.toFixed(2),
        Margem_Pct: `${marginPercent}%`,
        Data: new Date().toISOString(),
      },
    ]);

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    // Single funnel: `downloadBlob` is the only place a Blob reaches the disk,
    // and it is what refuses the write while the demo session is active.
    downloadBlob(
      blob,
      `Relatorio_${projectName.replace(/\s+/g, "_")}_${Date.now()}.csv`,
    );
  };

  const handleWhatsApp = (): void => {
    if (guardExport()) return;
    setIsWhatsAppOpen(true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-quote-modal-title"
        className="bg-surface-overlay border border-border-subtle rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col text-text-primary max-h-[92vh] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 sm:px-6 pt-4 sm:pt-5 pb-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-positive-subtle border border-positive/30 flex items-center justify-center text-positive">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="studio-quote-modal-title"
                className="font-bold text-sm text-text-primary truncate"
              >
                {t("studio.quoteModal.title")}
              </h3>
              <p className="text-[11px] text-text-secondary truncate">
                {t("studio.quoteModal.subtitle")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-sunken transition-colors"
            aria-label={t("studio.quoteModal.close")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile Edit / Preview Switcher */}
        <div
          role="tablist"
          aria-label={t("studio.quoteModal.sections")}
          className="lg:hidden shrink-0 px-4 sm:px-6 pt-3"
        >
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-sunken border border-border-subtle p-1">
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "edit"}
              onClick={() => setMobileTab("edit")}
              className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                mobileTab === "edit"
                  ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {t("studio.quoteModal.edit")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "preview"}
              onClick={() => setMobileTab("preview")}
              className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                mobileTab === "preview"
                  ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {t("studio.quoteModal.preview")}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 flex flex-col gap-4">
          <PiiWriteRefusalNotice />
          {copyError && (
            <p role="alert" className="text-xs text-critical">
              {t("studio.quoteModal.copyError")}
            </p>
          )}

          {/* Form Fields */}
          <div
            className={
              mobileTab === "edit"
                ? "flex flex-col gap-3"
                : "hidden lg:flex lg:flex-col lg:gap-3"
            }
          >
            {/* Customer Select Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-surface-sunken border border-border-subtle rounded-xl p-3">
              <div>
                <label className="text-[10px] uppercase text-text-secondary font-bold block mb-1">
                  {t("studio.quoteModal.linkCustomer")}
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => handleSelectCustomer(e.target.value)}
                  className="w-full min-h-10 bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none cursor-pointer"
                >
                  <option value="">{t("studio.quoteModal.newCustomer")}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.company ? `(${c.company})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] uppercase text-text-secondary font-bold block mb-1">
                  {t("studio.quoteModal.clientName")}
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder={t("studio.quoteModal.clientPlaceholder")}
                  className="w-full min-h-10 bg-surface-raised border border-border-subtle rounded-lg px-3 py-1.5 text-xs text-text-primary outline-none focus:border-positive font-medium"
                />
              </div>
            </div>

            {/* Commercial Terms Configuration */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-[10px] uppercase text-text-secondary font-bold block mb-1">
                  {t("studio.quoteModal.leadTime")}
                </label>
                <input
                  type="text"
                  value={deliveryDays}
                  onChange={(e) => setDeliveryDays(e.target.value)}
                  className="w-full min-h-10 bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-1.5 text-text-primary outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase text-text-secondary font-bold block mb-1">
                  {t("studio.quoteModal.payment")}
                </label>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="w-full min-h-10 bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-1.5 text-text-primary outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase text-text-secondary font-bold block mb-1">
                  {t("studio.quoteModal.validity")}
                </label>
                <input
                  type="text"
                  value={proposalValidity}
                  onChange={(e) => setProposalValidity(e.target.value)}
                  className="w-full min-h-10 bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-1.5 text-text-primary outline-none"
                />
              </div>
            </div>
          </div>

          {/* Live Proposal Preview */}
          <div
            className={`${
              mobileTab === "preview" ? "flex" : "hidden lg:flex"
            } border border-border-subtle bg-surface-sunken rounded-xl p-4 flex-col gap-3 font-sans`}
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-2">
              <span className="text-[10px] uppercase text-positive font-bold tracking-wider">
                {t("studio.quoteModal.previewHeading")}
              </span>
              <span className="text-[11px] tabular-nums text-text-secondary">
                {t("studio.quoteModal.issuedOn", {
                  date: new Date().toLocaleDateString(locale),
                })}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-sm font-bold text-text-primary block">
                  {projectName}
                </span>
                <span className="text-xs text-text-secondary">
                  {t("studio.quoteModal.client")}{" "}
                  <strong className="text-text-secondary">{clientName}</strong>
                </span>
              </div>
              <div className="text-left sm:text-right">
                <span className="text-[10px] text-text-secondary uppercase block">
                  {t("studio.quoteModal.suggestedPrice")}
                </span>
                <span className="text-xl font-extrabold text-positive">
                  {formattedSellPrice}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs bg-surface-raised p-2.5 rounded-lg border border-border-subtle">
              <div>
                <span className="text-[10px] text-text-secondary uppercase block">
                  {t("studio.quoteModal.material")}
                </span>
                <span className="font-semibold text-text-primary truncate block">
                  {material}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-text-secondary uppercase block">
                  {t("studio.quoteModal.weight")}
                </span>
                <span className="font-semibold text-text-primary">
                  {weightGrams}g
                </span>
              </div>
              <div>
                <span className="text-[10px] text-text-secondary uppercase block">
                  {t("studio.quoteModal.time")}
                </span>
                <span className="font-semibold text-text-primary">
                  {hours}h {minutes}m
                </span>
              </div>
              <div>
                <span className="text-[10px] text-text-secondary uppercase block">
                  {t("studio.quoteModal.cost")}
                </span>
                <span className="font-semibold text-text-secondary">
                  {formattedCost}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-positive uppercase block font-bold">
                  {t("studio.quoteModal.profit", { percent: marginPercent })}
                </span>
                <span className="font-bold text-positive">
                  {formattedProfit}
                </span>
              </div>
            </div>

            {/* Formatted Text Box */}
            <div className="bg-surface-sunken border border-border-subtle rounded-lg p-2.5 text-[11px] tabular-nums text-text-secondary whitespace-pre-line leading-relaxed max-h-36 overflow-y-auto">
              {quoteText}
            </div>
          </div>
        </div>

        {/* Sticky/Pinned Footer: save to the list + 4 export methods */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-t border-border-subtle bg-surface-raised text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-sunken hover:bg-surface-overlay border border-border-subtle text-text-secondary font-semibold transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-positive" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>
                {copied
                  ? t("studio.quoteModal.copied")
                  : t("studio.quoteModal.copyText")}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-sunken hover:bg-surface-overlay border border-border-subtle text-text-secondary font-semibold transition-colors"
              title={t("studio.quoteModal.csvTitle")}
            >
              <Table className="w-3.5 h-3.5 text-accent" />
              <span>{t("studio.quoteModal.exportCsv")}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-sunken hover:bg-surface-overlay border border-accent/40 text-accent font-bold transition-all shadow-sm"
            >
              {saved ? (
                <Check className="w-3.5 h-3.5 text-positive" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span role="status">
                {saved
                  ? t("studio.quoteModal.saved")
                  : t("studio.quoteModal.save")}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-sunken hover:bg-surface-overlay border border-accent/40 text-accent font-bold transition-all shadow-sm"
              title={t("studio.quoteModal.printTitle")}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t("studio.quoteModal.print")}</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsApp}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-fill)] bg-[var(--accent-fill)] px-4 py-2 font-bold text-[var(--accent-fill-fg)] shadow-sm transition-[filter,transform] hover:brightness-110 active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-raised)] font-display"
            >
              <BrandIcon brand="whatsapp" className="h-3.5 w-3.5" />
              <span>{t("studio.quoteModal.send")}</span>
            </button>
          </div>
        </div>
      </div>

      <StudioWhatsAppModal
        isOpen={isWhatsAppOpen}
        onClose={() => setIsWhatsAppOpen(false)}
        initialData={{
          clientName,
          clientCompany,
          projectName,
          items: `${projectName} (${material}, ${weightGrams}g, ${hours}h ${minutes}m)`,
          totalValue: sellPrice,
          leadTime: deliveryDays,
          paymentTerms,
        }}
      />
    </div>
  );
};
