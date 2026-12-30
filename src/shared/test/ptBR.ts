import i18next from "i18next";
import ptBRLocale from "@/shared/i18n/locales/pt-BR.json";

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
