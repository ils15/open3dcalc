interface SwitchRowProps {
  label: string;
  /** Says what the switch does to the price while it is off. */
  offHint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

/** Full-width on/off row: the whole row is the (44px) target, not the knob. */
export function SwitchRow({
  label,
  offHint,
  checked,
  onChange,
  className = "",
}: SwitchRowProps): React.ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${className}`}
    >
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-[var(--color-text-primary)]">
          {label}
        </span>
        {!checked && offHint && (
          <span className="block text-xs text-[var(--color-text-secondary)]">
            {offHint}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={`relative h-6 w-10 shrink-0 rounded-full border transition-colors ${
          checked
            ? "border-transparent bg-[var(--accent-fill)]"
            : "border-[var(--color-border-hover)] bg-[var(--color-bg-hover)]"
        }`}
      >
        <span
          className={`absolute top-[3px] h-4 w-4 rounded-full transition-all ${
            checked
              ? "left-[19px] bg-[var(--accent-fill-fg)]"
              : "left-[3px] bg-[var(--color-text-secondary)]"
          }`}
        />
      </span>
    </button>
  );
}
