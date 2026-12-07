import {
  Check,
  Copy,
  Flame,
  Info,
  MessageCircle,
  Activity,
} from "lucide-react";
import { BrandIcon } from "@/shared/components/BrandIcon";
import { useTranslation } from "react-i18next";
import { guardExport } from "@/shared/lib/demoExportGuard";

export interface MaterialProfile {
  name: string;
  nozzleTemp: string;
  bedTemp: string;
  infillOptimal: string;
  warpingRisk: string;
  warpingColor: string;
  tips: string;
}

interface LocalRecommendationsPanelProps {
  profile: MaterialProfile;
}

export function LocalRecommendationsPanel({
  profile,
}: LocalRecommendationsPanelProps) {
  const { t } = useTranslation();

  return (
    <div
      role="tabpanel"
      id="copilot-panel-tech"
      aria-labelledby="copilot-tab-tech"
      tabIndex={0}
      className="space-y-4"
    >
      <div className="flex items-start gap-2 rounded-xl border border-[var(--color-info)]/30 bg-[var(--color-info-muted)] p-3.5 text-[var(--color-text-primary)]">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-info)]"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <strong className="text-xs font-semibold text-[var(--color-info)]">
            {t("copilot.localDisclosure")}
          </strong>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {t("copilot.localDescription")}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
          <Flame className="h-4 w-4 text-[var(--color-warning)]" aria-hidden="true" />
          Parâmetros térmicos e dicas locais ({profile.name})
        </h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <RecommendationValue
            label="Bico / Nozzle"
            value={profile.nozzleTemp}
          />
          <RecommendationValue label="Mesa / Bed" value={profile.bedTemp} />
          <RecommendationValue
            label="Preenchimento"
            value={profile.infillOptimal}
            valueClassName="text-[var(--color-success)]"
          />
          <RecommendationValue
            label="Risco de warping"
            value={profile.warpingRisk}
            valueClassName={profile.warpingColor}
          />
        </div>
        <div className="space-y-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-3.5">
          <strong className="block text-[11px] font-semibold text-[var(--color-text-secondary)]">
            Dica de processo:
          </strong>
          <p className="text-xs text-[var(--color-text-secondary)]">{profile.tips}</p>
        </div>
      </div>
    </div>
  );
}

interface RecommendationValueProps {
  label: string;
  value: string;
  valueClassName?: string;
}

function RecommendationValue({
  label,
  value,
  valueClassName = "text-[var(--color-text-primary)]",
}: RecommendationValueProps) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-3">
      <span className="block font-mono text-[10px] uppercase text-[var(--color-text-muted)]">
        {label}
      </span>
      <strong className={`text-xs font-bold ${valueClassName}`}>{value}</strong>
    </div>
  );
}

interface SalesPitchPanelProps {
  pitch: string;
  price: string;
  copied: boolean;
  onCopy: () => void;
}

export function SalesPitchPanel({
  pitch,
  price,
  copied,
  onCopy,
}: SalesPitchPanelProps) {
  const { t } = useTranslation();

  return (
    <div
      role="tabpanel"
      id="copilot-panel-pitch"
      aria-labelledby="copilot-tab-pitch"
      tabIndex={0}
      className="space-y-4"
    >
      <div className="space-y-1.5">
        <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
          <MessageCircle
            className="h-4 w-4 text-[var(--color-success)]"
            aria-hidden="true"
          />
          Proposta pronta para WhatsApp e negociação
        </h3>
        <p className="text-[11px] text-[var(--color-text-secondary)]">
          Texto de modelo montado localmente com os valores desta calculadora:
        </p>
      </div>

      <div className="relative">
        <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-4 font-mono text-xs leading-relaxed text-[var(--color-success)]">
          {pitch}
        </div>
        <button
          type="button"
          onClick={onCopy}
          aria-label={
            copied ? t("copilot.copiedPitch") : t("copilot.copyPitch")
          }
          className="absolute right-3 top-3 flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-text-primary)] shadow hover:bg-[var(--color-bg-hover)]"
        >
          {copied ? (
            <Check
              className="h-3.5 w-3.5 text-[var(--color-success)]"
              aria-hidden="true"
            />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {copied ? t("copilot.copiedShort") : t("copilot.copyShort")}
        </button>
      </div>

      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="text-[11px] text-[var(--color-text-secondary)]">
          Valor orçado: <strong className="text-[var(--color-text-primary)]">{price}</strong>
        </span>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(pitch)}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => {
            if (guardExport()) event.preventDefault();
          }}
          aria-label={t("copilot.openWhatsApp")}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--color-positive-fill)] px-4 py-2 text-xs font-bold text-[var(--color-positive-fill-fg)] shadow-md transition-all hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
        >
          <BrandIcon brand="whatsapp" className="h-4 w-4" aria-hidden="true" />
          {t("copilot.openWhatsApp")}
        </a>
      </div>
    </div>
  );
}

interface MarginPanelProps {
  cost: string;
  margin: number;
  price: string;
  hourlyProfit: number;
  breakEvenUnits: number;
  format: (value: number) => string;
}

export function MarginPanel({
  cost,
  margin,
  price,
  hourlyProfit,
  breakEvenUnits,
  format,
}: MarginPanelProps) {
  return (
    <div
      role="tabpanel"
      id="copilot-panel-finance"
      aria-labelledby="copilot-tab-finance"
      tabIndex={0}
      className="space-y-4"
    >
      <div className="space-y-1 rounded-xl border border-[var(--color-info)]/30 bg-[var(--color-info-muted)] p-3.5">
        <strong className="flex items-center gap-1 text-xs font-semibold text-[var(--color-info)]">
          <Activity className="h-4 w-4" aria-hidden="true" />
          Diagnóstico de viabilidade econômica local
        </strong>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Para cobrir o custo de produção de{" "}
          <strong className="text-[var(--color-text-primary)]">{cost}</strong> com margem de{" "}
          <strong className="text-[var(--color-success)]">{margin}%</strong>, o preço
          sugerido é <strong className="text-[var(--color-text-primary)]">{price}</strong>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-3.5">
          <span className="text-[11px] text-[var(--color-text-secondary)]">
            Retorno por hora de máquina:
          </span>
          <div className="text-lg font-bold text-[var(--color-success)]">
            {format(hourlyProfit)}/h
          </div>
          <p className="text-[10px] text-[var(--color-text-muted)]">
            {hourlyProfit >= 15
              ? "Margem horária acima da referência de R$ 15/h."
              : "Atenção: margem horária apertada para peças longas."}
          </p>
        </div>
        <div className="space-y-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-3.5">
          <span className="text-[11px] text-[var(--color-text-secondary)]">
            Ponto de equilíbrio da impressora:
          </span>
          <div className="text-lg font-bold text-[var(--color-info)]">
            {breakEvenUnits > 0 ? `${breakEvenUnits} peças` : "N/A"}
          </div>
          <p className="text-[10px] text-[var(--color-text-muted)]">
            Quantidade deste projeto para cobrir o valor de aquisição da
            máquina.
          </p>
        </div>
      </div>
    </div>
  );
}
