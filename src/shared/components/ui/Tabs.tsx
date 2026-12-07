import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export type TabsVariant = "keycap" | "underline" | "pills";
export type TabsSize = "sm" | "md";

export interface TabItem {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
}

interface TabsContextValue {
  value: string;
  onChange: (value: string) => void;
  variant: TabsVariant;
  size: TabsSize;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext() {
  const ctx = useContext(TabsContext);
  if (!ctx) {
    throw new Error("Tabs subcomponents must be used inside <Tabs>");
  }
  return ctx;
}

export interface TabsProps {
  value: string;
  onChange: (value: string) => void;
  items?: TabItem[];
  variant?: TabsVariant;
  size?: TabsSize;
  ariaLabel?: string;
  className?: string;
  children?: ReactNode;
}

export function Tabs({
  value,
  onChange,
  items,
  variant = "keycap",
  size = "md",
  ariaLabel,
  className,
  children,
}: TabsProps) {
  return (
    <TabsContext.Provider value={{ value, onChange, variant, size }}>
      <div className={cn("w-full", className)}>
        {items && (
          <TabsList aria-label={ariaLabel}>
            {items.map((item) => (
              <TabsTrigger
                key={item.id}
                value={item.id}
                icon={item.icon}
                badge={item.badge}
                disabled={item.disabled}
              >
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        )}
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export interface TabsListProps {
  "aria-label"?: string;
  className?: string;
  children: ReactNode;
}

export function TabsList({
  "aria-label": ariaLabel,
  className,
  children,
}: TabsListProps) {
  const { variant } = useTabsContext();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center max-w-full overflow-x-auto",
        variant === "keycap" &&
          "bg-[var(--surface-muted)] border border-[var(--border)] p-1 rounded-xl gap-1",
        variant === "pills" && "gap-1.5",
        variant === "underline" &&
          "border-b border-[var(--border)] gap-1 w-full",
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface TabsTriggerProps {
  value: string;
  icon?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function TabsTrigger({
  value,
  icon,
  badge,
  disabled = false,
  className,
  children,
}: TabsTriggerProps) {
  const { value: activeValue, onChange, variant, size } = useTabsContext();
  const active = activeValue === value;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      disabled={disabled}
      onClick={() => onChange(value)}
      className={cn(
        "inline-flex items-center justify-center shrink-0 font-sans font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer select-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        size === "sm"
          ? "min-h-[34px] px-2.5 py-1 text-xs gap-1.5 rounded-lg"
          : "min-h-[40px] px-3.5 py-1.5 text-xs gap-2 rounded-lg",
        variant === "keycap" &&
          (active
            ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] shadow-[0_1px_0_0_var(--border)]"
            : "text-[var(--text-muted)] border border-transparent hover:text-[var(--text)] hover:bg-[var(--surface)]/50"),
        variant === "pills" &&
          (active
            ? "bg-[var(--accent-fill)] text-[var(--accent-fill-fg)] border border-[var(--accent-fill-hover)] shadow-[0_1px_0_0_var(--accent-lip)]"
            : "bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)] shadow-[0_1px_0_0_var(--border)] hover:text-[var(--text)] hover:border-[var(--border-default)]"),
        variant === "underline" &&
          (active
            ? "text-[var(--accent)] border-b-2 border-[var(--accent)] rounded-none -mb-px"
            : "text-[var(--text-muted)] border-b-2 border-transparent rounded-none -mb-px hover:text-[var(--text)]"),
        className,
      )}
    >
      {icon && <span className="inline-flex shrink-0">{icon}</span>}
      <span>{children}</span>
      {badge && <span className="inline-flex shrink-0">{badge}</span>}
    </button>
  );
}

export interface TabsContentProps {
  value: string;
  className?: string;
  children: ReactNode;
}

export function TabsContent({ value, className, children }: TabsContentProps) {
  const { value: activeValue } = useTabsContext();
  if (activeValue !== value) return null;

  return (
    <div role="tabpanel" className={cn("mt-3", className)}>
      {children}
    </div>
  );
}
