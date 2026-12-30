import { useMemo, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  Lightbulb,
  MessageCircle,
  Sliders,
  TrendingUp,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { guardExport } from "@/shared/lib/demoExportGuard";
import { splitHoursMinutes } from "@/shared/lib/format";
import {
  LocalRecommendationsPanel,
  MarginPanel,
  SalesPitchPanel,
  type MaterialProfile,
} from "./AIAssistantPanels";

interface AIAssistantModalProps {
  open: boolean;
  onClose: () => void;
}

type AssistantTab = "tech" | "pitch" | "finance";

export function AIAssistantModal({ open, onClose }: AIAssistantModalProps) {
  const { t } = useTranslation();
  const { format } = useCurrency();
  const calcStore = useCalculatorStore();
  const results = calcStore.results;
  const [activeTab, setActiveTab] = useState<AssistantTab>("tech");
  const [copiedPitch, setCopiedPitch] = useState(false);

  const suggestedPriceFormatted = results
    ? format(results.sellPrice)
    : "R$ 42,27";
  const costFormatted = results ? format(results.totalCost) : "R$ 18,18";
  const materialType =
    (calcStore.activeTab === "fdm"
      ? calcStore.fdmMaterial?.type
      : calcStore.resinMaterial?.type) || "pla";
  const printHours = calcStore.fdmPrintParams?.printTimeHours ?? 0;
  const { hours: printWholeHours, minutes: printMinutes } =
    splitHoursMinutes(printHours);
  const printWeight = calcStore.fdmMaterial?.weightUsed ?? 50;
  const targetMargin = calcStore.fdmSales?.profitMarginPercent ?? 100;
  const productName = calcStore.productName || "Peça 3D";

  const materialProfile = useMemo<MaterialProfile>(() => {
    const material = materialType.toLowerCase();
    if (material.includes("petg")) {
      return {
        name: "PETG",
        nozzleTemp: "230°C - 245°C",
        bedTemp: "70°C - 80°C",
        infillOptimal: "15% - 25% Gyroid",
        warpingRisk: "Médio",
        warpingColor: "text-[var(--color-warning)]",
        tips: "Evite resfriamento excessivo para máxima adesão intercamadas. Use spray adesivo ou PEI texturizado.",
      };
    }
    if (material.includes("abs") || material.includes("asa")) {
      return {
        name: "ABS / ASA",
        nozzleTemp: "240°C - 260°C",
        bedTemp: "95°C - 110°C",
        infillOptimal: "20% - 30% Honeycomb",
        warpingRisk: "Alto (Crítico)",
        warpingColor: "text-[var(--color-danger)]",
        tips: "Gabinete fechado recomendado. Pré-aqueça a câmara antes de iniciar.",
      };
    }
    if (material.includes("tpu")) {
      return {
        name: "TPU Flexível",
        nozzleTemp: "215°C - 230°C",
        bedTemp: "40°C - 55°C",
        infillOptimal: "10% - 18% Concêntrico",
        warpingRisk: "Baixo",
        warpingColor: "text-[var(--color-success)]",
        tips: "Imprima em baixa velocidade. Reduza a retração para evitar entupimento.",
      };
    }
    if (material.includes("silk") || material.includes("pla")) {
      return {
        name: "PLA / Silk",
        nozzleTemp: "200°C - 215°C",
        bedTemp: "50°C - 60°C",
        infillOptimal: "12% - 20% Gyroid",
        warpingRisk: "Muito Baixo",
        warpingColor: "text-[var(--color-success)]",
        tips: "Boa estabilidade dimensional. Garanta ventilação de peça após as primeiras camadas.",
      };
    }
    return {
      name: materialType.toUpperCase(),
      nozzleTemp: "210°C - 230°C",
      bedTemp: "60°C",
      infillOptimal: "15% - 20%",
      warpingRisk: "Moderado",
      warpingColor: "text-[var(--color-info)]",
      tips: "Calibre uma torre de temperatura para este filamento técnico.",
    };
  }, [materialType]);

  const hourlyProfit =
    printHours > 0 && results ? results.profit / printHours : 0;
  const breakEvenUnits =
    results && results.profit > 0 ? Math.ceil(2500 / results.profit) : 0;
  const commercialPitch = useMemo(
    () =>
      `Olá! Segue a proposta detalhada para produção da peça *${productName}*:\n\n` +
      `• *Tecnologia & Material:* Manufatura Aditiva FDM em ${materialProfile.name} de alta performance\n` +
      `• *Peso Estimado:* ${printWeight}g com preenchimento estrutural reforçado\n` +
      `• *Tempo de Produção Dedicado:* ${printWholeHours}h ${printMinutes}m de impressão de alta precisão\n` +
      `• *Investimento Total:* *${suggestedPriceFormatted}*\n\n` +
      `✓ Inclui acabamento técnico, remoção de suportes e garantia de tolerância dimensional.\n` +
      `Podemos aprovar o início da produção agora?`,
    [
      materialProfile.name,
      printWholeHours,
      printMinutes,
      printWeight,
      productName,
      suggestedPriceFormatted,
    ],
  );

  const handleCopyPitch = () => {
    if (guardExport()) return;
    void navigator.clipboard.writeText(commercialPitch);
    setCopiedPitch(true);
    window.setTimeout(() => setCopiedPitch(false), 2500);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

    event.preventDefault();
    const tabs: AssistantTab[] = ["tech", "pitch", "finance"];
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const nextTabIndex =
      (tabs.indexOf(activeTab) + direction + tabs.length) % tabs.length;
    const nextTab = tabs[nextTabIndex];
    setActiveTab(nextTab);
    document.getElementById(`copilot-tab-${nextTab}`)?.focus();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[var(--color-overlay-scrim)] p-3 backdrop-blur-md sm:p-5">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="copilot-modal-title"
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="my-auto flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-md">
              <Lightbulb
                className="h-4 w-4"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="copilot-modal-title"
                  className="text-sm font-bold tracking-tight text-[var(--color-text-primary)]"
                >
                  {t("copilot.title")}
                </h2>
                <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-2 py-0.5 tabular-nums text-[10px] font-semibold text-[var(--color-text-secondary)]">
                  {t("copilot.localBadge")}
                </span>
              </div>
              <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                {t("copilot.project")} {productName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("copilot.close")}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label={t("copilot.tabsLabel")}
          className="no-scrollbar flex items-center overflow-x-auto border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-4 text-xs"
        >
          <button
            type="button"
            id="copilot-tab-tech"
            role="tab"
            aria-selected={activeTab === "tech"}
            aria-controls="copilot-panel-tech"
            tabIndex={activeTab === "tech" ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            onClick={() => setActiveTab("tech")}
            className={`flex whitespace-nowrap items-center gap-1.5 border-b-2 px-3 py-3 font-semibold transition-colors ${activeTab === "tech" ? "border-[var(--color-info)] text-[var(--color-text-primary)]" : "border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"}`}
          >
            <Sliders
              className="h-3.5 w-3.5 text-[var(--color-info)]"
              aria-hidden="true"
            />
            {t("copilot.technicalTab")}
          </button>
          <button
            type="button"
            id="copilot-tab-pitch"
            role="tab"
            aria-selected={activeTab === "pitch"}
            aria-controls="copilot-panel-pitch"
            tabIndex={activeTab === "pitch" ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            onClick={() => setActiveTab("pitch")}
            className={`flex whitespace-nowrap items-center gap-1.5 border-b-2 px-3 py-3 font-semibold transition-colors ${activeTab === "pitch" ? "border-[var(--color-success)] text-[var(--color-text-primary)]" : "border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"}`}
          >
            <MessageCircle
              className="h-3.5 w-3.5 text-[var(--color-success)]"
              aria-hidden="true"
            />
            {t("copilot.pitchTab")}
          </button>
          <button
            type="button"
            id="copilot-tab-finance"
            role="tab"
            aria-selected={activeTab === "finance"}
            aria-controls="copilot-panel-finance"
            tabIndex={activeTab === "finance" ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            onClick={() => setActiveTab("finance")}
            className={`flex whitespace-nowrap items-center gap-1.5 border-b-2 px-3 py-3 font-semibold transition-colors ${activeTab === "finance" ? "border-[var(--color-warning)] text-[var(--color-text-primary)]" : "border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"}`}
          >
            <TrendingUp
              className="h-3.5 w-3.5 text-[var(--color-warning)]"
              aria-hidden="true"
            />
            {t("copilot.financeTab")}
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5 text-xs leading-relaxed">
          {activeTab === "tech" && (
            <LocalRecommendationsPanel profile={materialProfile} />
          )}
          {activeTab === "pitch" && (
            <SalesPitchPanel
              pitch={commercialPitch}
              price={suggestedPriceFormatted}
              copied={copiedPitch}
              onCopy={handleCopyPitch}
            />
          )}
          {activeTab === "finance" && (
            <MarginPanel
              cost={costFormatted}
              margin={targetMargin}
              price={suggestedPriceFormatted}
              hourlyProfit={hourlyProfit}
              breakEvenUnits={breakEvenUnits}
              format={format}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-5 py-3 text-xs text-[var(--color-text-secondary)]">
          <p className="flex items-center gap-1.5">
            <Activity
              className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <span>{t("copilot.localDisclosure")}</span>
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("copilot.closeButton")}
            className="shrink-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-4 py-1.5 font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
          >
            {t("copilot.closeButton")}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
