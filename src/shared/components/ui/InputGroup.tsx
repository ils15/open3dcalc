import { Info, AlertCircle } from "lucide-react";
import { useId } from "react";
import { Tooltip } from "@/shared/components/ui/Tooltip";
import { cn } from "@/shared/lib/cn";

export interface InputGroupProps {
  label: string;
  value: number | string;
  onChange: (value: string) => void;
  type?: "text" | "number";
  unit?: string;
  placeholder?: string;
  tooltip?: string;
  prefix?: string;
  step?: string;
  min?: string | number;
  max?: string | number;
  disabled?: boolean;
  className?: string;
  error?: string | null;
  onBlur?: () => void;
  onFocus?: () => void;
}

export function InputGroup({
  label,
  value,
  onChange,
  type = "text",
  unit,
  placeholder,
  tooltip,
  prefix,
  step,
  min,
  max,
  disabled = false,
  className = "",
  error,
  onBlur,
  onFocus,
}: InputGroupProps) {
  const id = useId();

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between gap-2 min-h-5">
        <div className="flex items-center gap-1.5 min-w-0">
          <label
            htmlFor={id}
            className={cn(
              "text-[13px] font-semibold sm:text-[12px] sm:uppercase sm:tracking-wider truncate",
              error ? "text-[var(--critical)]" : "text-[var(--text-secondary)]",
            )}
          >
            {label}
          </label>
          {tooltip && (
            <Tooltip content={tooltip}>
              <Info className="w-3.5 h-3.5 text-[var(--text-muted)] cursor-help shrink-0" />
            </Tooltip>
          )}
        </div>
      </div>
      <div className="relative">
        {prefix && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-[var(--text-muted)]">
            {prefix}
          </span>
        )}
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          onFocus={onFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          placeholder={placeholder}
          step={step}
          min={min}
          max={max}
          disabled={disabled}
          /* Prefixo e unidade ficam dentro do campo, então ele reserva o
             espaço dos dois pelo tamanho do texto. */
          style={{
            paddingLeft: prefix
              ? `calc(${prefix.length}ch + 1.1rem)`
              : undefined,
            paddingRight: unit ? `calc(${unit.length}ch + 1.1rem)` : undefined,
          }}
          className={cn(
            "w-full min-w-0 bg-[var(--surface-input)] border rounded-lg text-sm text-[var(--text)] min-h-[44px] px-3 transition-all",
            "placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:ring-2",
            "disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:text-[var(--text-disabled)]",
            type === "number" && " tabular-nums",
            error
              ? "border-[var(--critical)]/60 focus:border-[var(--critical)] focus:ring-[var(--critical)]/40"
              : "border-[var(--border)] hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:ring-[var(--focus-ring)]/25",
          )}
        />
        {unit && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-[var(--text-muted)]">
            {unit}
          </span>
        )}
      </div>
      {error && (
        <div
          id={`${id}-error`}
          className="flex items-center gap-1 text-[11px] text-[var(--critical)] mt-0.5"
          role="alert"
        >
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

export interface SelectGroupProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: { label: string; value: string; image?: string }[];
  disabled?: boolean;
  className?: string;
}

export function SelectGroup({
  label,
  value,
  onChange,
  options,
  disabled = false,
  className,
}: SelectGroupProps) {
  const id = useId();

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label
        htmlFor={id}
        className="text-[13px] font-semibold sm:text-[12px] sm:uppercase sm:tracking-wider text-[var(--text-secondary)]"
      >
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "w-full bg-[var(--surface-input)] border border-[var(--border)] hover:border-[var(--border-strong)] rounded-lg text-sm text-[var(--text)] min-h-[44px] px-3",
          "focus:ring-2 focus:ring-[var(--focus-ring)]/25 focus:border-[var(--accent)] outline-none transition-all appearance-none cursor-pointer",
          "disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:text-[var(--text-disabled)]",
        )}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
