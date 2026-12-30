import React from "react";
import { useTranslation } from "react-i18next";
import { X, Keyboard } from "lucide-react";

interface StudioShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StudioShortcutsModal: React.FC<StudioShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useTranslation();
  if (!isOpen) return null;

  const shortcuts = [
    { key: "Ctrl + K", desc: t("studio.shortcuts.commandPalette") },
    { key: "1", desc: t("studio.shortcuts.goCalculator") },
    { key: "2", desc: t("studio.shortcuts.goDashboard") },
    { key: "3", desc: t("studio.shortcuts.goPrinters") },
    { key: "4", desc: t("studio.shortcuts.goSpools") },
    { key: "M", desc: t("studio.shortcuts.miniDash") },
    { key: "F", desc: t("studio.shortcuts.focusMode") },
    { key: "Alt + W", desc: t("studio.shortcuts.workspaceWidth") },
    { key: "Ctrl + Z", desc: t("studio.shortcuts.undo") },
    { key: "Ctrl + E", desc: t("studio.shortcuts.export") },
    { key: "Ctrl + P", desc: t("studio.shortcuts.print") },
    { key: "Esc", desc: t("studio.shortcuts.closeModals") },
    { key: "?", desc: t("studio.shortcuts.openShortcuts") },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("studio.shortcuts.title")}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-surface-overlay border border-border-subtle rounded-2xl w-full max-w-md max-h-[90vh] shadow-2xl p-5 flex flex-col gap-4 text-text-primary animate-fade-up">
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-accent" />
            <h3 className="font-bold text-sm text-text-primary">
              {t("studio.shortcuts.title")}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("studio.shortcuts.close")}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-sunken transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
          {shortcuts.map((s, i) => (
            <div
              key={i}
              className="flex items-center justify-between py-2 px-3 rounded-xl bg-surface-raised border border-border-subtle text-xs"
            >
              <span className="text-text-secondary font-medium">{s.desc}</span>
              <kbd className="px-2 py-0.5 rounded-md bg-surface-sunken font-mono font-bold text-text-primary border border-border-subtle text-[11px]">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent font-display"
          >
            {t("studio.shortcuts.gotIt")}
          </button>
        </div>
      </div>
    </div>
  );
};
