import React from "react";
import { X, Keyboard } from "lucide-react";

interface StudioShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StudioShortcutsModal: React.FC<StudioShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  const shortcuts = [
    { key: "Ctrl + K", desc: "Abrir Busca Rápida & Comandos" },
    { key: "1", desc: "Ir para Calculadora 3D" },
    { key: "2", desc: "Ir para Dashboard Geral" },
    { key: "3", desc: "Ir para Frota de Impressoras" },
    { key: "4", desc: "Ir para Estoque de Carretéis" },
    { key: "M", desc: "Abrir / Fechar Mini-Dash" },
    { key: "F", desc: "Alternar Modo Foco" },
    { key: "Esc", desc: "Fechar modais abertos" },
    { key: "?", desc: "Abrir esta tela de atalhos" },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Atalhos de Teclado"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-surface-overlay border border-border-subtle rounded-2xl w-full max-w-md shadow-2xl p-5 flex flex-col gap-4 text-text-primary animate-fade-up">
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-accent" />
            <h3 className="font-bold text-sm text-text-primary">
              Atalhos de Teclado
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar atalhos"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-sunken transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-2">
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
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
