import i18next from "i18next";
import ptBRLocale from "@/shared/i18n/locales/pt-BR.json";
import enUSLocale from "@/shared/i18n/locales/en-US.json";

const instance = i18next.createInstance();
void instance.init({
  lng: "pt-BR",
  resources: { "pt-BR": { translation: ptBRLocale } },
  interpolation: { escapeValue: false },
});

/** Real pt-BR lookup for tests that mock `react-i18next` to echo keys. */
export function ptBR(key: string, options?: Record<string, unknown>): string {
  return instance.t(key, options ?? {}) as string;
}

const enInstance = i18next.createInstance();
void enInstance.init({
  lng: "en-US",
  resources: { "en-US": { translation: enUSLocale } },
  interpolation: { escapeValue: false },
});

/** Same as `ptBR`, for tests that render the app in English. */
export function enUS(key: string, options?: Record<string, unknown>): string {
  return enInstance.t(key, options ?? {}) as string;
}

/** Keys holding the app shell's labels, which used to be hardcoded in pt-BR. */
const SHELL_KEYS =
  /^(common\.|whatsNew\.|spoolManager\.(addSpool|combo\.)|catalog\.resin$|focusMode\.enter$|quickActions\.shortcutsTitle$|studio\.(palette|dock|header|layout|sidebar|abQuote|common|cmd|width|\w+Title$))/;

/**
 * For tests that assert on other keys verbatim: resolves the app shell labels
 * to pt-BR and echoes everything else.
 */
export function shellPtBR(
  key: string,
  options?: Record<string, unknown>,
): string {
  return SHELL_KEYS.test(key) ? ptBR(key, options) : key;
}
