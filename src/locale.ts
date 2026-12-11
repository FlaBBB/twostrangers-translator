export const UI_LANGUAGES = [
  { value: "en", native: "English" },
  { value: "id", native: "Bahasa Indonesia" },
  { value: "es", native: "Español" },
  { value: "pt-BR", native: "Português (Brasil)" },
  { value: "ja", native: "日本語" },
  { value: "ko", native: "한국어" },
  { value: "zh-CN", native: "简体中文" },
  { value: "ar", native: "العربية" },
] as const;

export type UiLanguage = (typeof UI_LANGUAGES)[number]["value"];
export type UiLanguageSetting = "auto" | UiLanguage;

const UI_VALUES = new Set<string>(UI_LANGUAGES.map((entry) => entry.value));

export function isUiLanguage(value: unknown): value is UiLanguage {
  return typeof value === "string" && UI_VALUES.has(value);
}

/** Keep stored settings safe; unknown/old values fall back to automatic. */
export function normalizeUiLanguage(value: unknown): UiLanguageSetting {
  if (value === "auto") return "auto";
  return isUiLanguage(value) ? value : "auto";
}

/** Map the browser's locale list onto Batch 1. */
export function resolveUiLanguage(
  setting: UiLanguageSetting,
  languages?: readonly string[],
): UiLanguage {
  if (setting !== "auto" && isUiLanguage(setting)) return setting;
  const candidates =
    languages ??
    (typeof navigator !== "undefined"
      ? navigator.languages?.length
        ? navigator.languages
        : [navigator.language]
      : []);
  for (const raw of candidates) {
    const tag = raw.toLowerCase();
    if (tag.startsWith("en")) return "en";
    if (tag.startsWith("id")) return "id";
    if (tag.startsWith("es")) return "es";
    if (tag.startsWith("pt")) return "pt-BR";
    if (tag.startsWith("ja")) return "ja";
    if (tag.startsWith("ko")) return "ko";
    if (tag.startsWith("zh")) return "zh-CN";
    if (tag.startsWith("ar")) return "ar";
  }
  return "en";
}

export function uiDirection(language: UiLanguage): "ltr" | "rtl" {
  return language === "ar" ? "rtl" : "ltr";
}
