// The 39 language tags Chrome's on-device translator supports.
// 38 base tags + zh-Hant. Countries are "main" (official or de facto national),
// not every place the language is spoken. One source of truth: the reverse map
// and the reply-tool default derive from this file.

export type LangMeta = { native: string; en: string; countries: string[] };

export const LANGUAGES: Record<string, LangMeta> = {
  ar: { native: "العربية", en: "Arabic", countries: ["SA", "AE", "EG", "DZ", "MA", "TN", "LY", "IQ", "JO", "KW", "LB", "OM", "QA", "BH", "YE", "SY", "PS", "SD", "MR", "SO", "DJ", "KM"] },
  bg: { native: "Български", en: "Bulgarian", countries: ["BG"] },
  bn: { native: "বাংলা", en: "Bengali", countries: ["BD", "IN"] },
  cs: { native: "Čeština", en: "Czech", countries: ["CZ"] },
  da: { native: "Dansk", en: "Danish", countries: ["DK"] },
  de: { native: "Deutsch", en: "German", countries: ["DE", "AT", "CH", "BE", "LU", "LI"] },
  el: { native: "Ελληνικά", en: "Greek", countries: ["GR", "CY"] },
  en: { native: "English", en: "English", countries: ["GB", "US", "AU", "CA", "IE", "NZ", "ZA", "IN", "SG", "PH", "NG", "KE", "GH", "UG", "TZ", "ZW", "ZM", "MT", "JM", "TT", "BS", "BZ", "GY", "FJ", "BW", "MW", "NA", "RW", "SL", "GM", "PG", "PR"] },
  es: { native: "Español", en: "Spanish", countries: ["ES", "MX", "AR", "CO", "CL", "PE", "VE", "UY", "PY", "BO", "EC", "GT", "CU", "DO", "HN", "NI", "CR", "PA", "PR", "SV", "GQ"] },
  fi: { native: "Suomi", en: "Finnish", countries: ["FI"] },
  fr: { native: "Français", en: "French", countries: ["FR", "BE", "CA", "CH", "LU", "MC", "CI", "SN", "ML", "BF", "NE", "TG", "BJ", "GA", "CG", "CD", "CM", "MG", "HT", "VU", "SC", "MU", "RW", "BI", "TD", "CF", "KM"] },
  he: { native: "עברית", en: "Hebrew", countries: ["IL"] },
  hi: { native: "हिन्दी", en: "Hindi", countries: ["IN", "FJ"] },
  hr: { native: "Hrvatski", en: "Croatian", countries: ["HR", "BA"] },
  hu: { native: "Magyar", en: "Hungarian", countries: ["HU"] },
  id: { native: "Bahasa Indonesia", en: "Indonesian", countries: ["ID"] },
  it: { native: "Italiano", en: "Italian", countries: ["IT", "CH", "SM", "VA"] },
  ja: { native: "日本語", en: "Japanese", countries: ["JP"] },
  kn: { native: "ಕನ್ನಡ", en: "Kannada", countries: ["IN"] },
  ko: { native: "한국어", en: "Korean", countries: ["KR", "KP"] },
  lt: { native: "Lietuvių", en: "Lithuanian", countries: ["LT"] },
  mr: { native: "मराठी", en: "Marathi", countries: ["IN"] },
  nl: { native: "Nederlands", en: "Dutch", countries: ["NL", "BE", "SR", "CW", "AW", "SX", "BQ"] },
  no: { native: "Norsk", en: "Norwegian", countries: ["NO", "SJ"] },
  pl: { native: "Polski", en: "Polish", countries: ["PL"] },
  pt: { native: "Português", en: "Portuguese", countries: ["PT", "BR", "AO", "MZ", "CV", "GW", "ST", "TL", "GQ", "MO"] },
  ro: { native: "Română", en: "Romanian", countries: ["RO", "MD"] },
  ru: { native: "Русский", en: "Russian", countries: ["RU", "BY", "KZ", "KG"] },
  sk: { native: "Slovenčina", en: "Slovak", countries: ["SK"] },
  sl: { native: "Slovenščina", en: "Slovenian", countries: ["SI"] },
  sv: { native: "Svenska", en: "Swedish", countries: ["SE", "FI", "AX"] },
  ta: { native: "தமிழ்", en: "Tamil", countries: ["IN", "LK", "SG", "MY"] },
  te: { native: "తెలుగు", en: "Telugu", countries: ["IN"] },
  th: { native: "ไทย", en: "Thai", countries: ["TH"] },
  tr: { native: "Türkçe", en: "Turkish", countries: ["TR", "CY"] },
  uk: { native: "Українська", en: "Ukrainian", countries: ["UA"] },
  vi: { native: "Tiếng Việt", en: "Vietnamese", countries: ["VN"] },
  zh: { native: "简体中文", en: "Chinese (Simplified)", countries: ["CN", "SG", "MY"] },
  "zh-Hant": { native: "繁體中文", en: "Chinese (Traditional)", countries: ["TW", "HK", "MO"] },
};

export const SUPPORTED = new Set(Object.keys(LANGUAGES));

/** Rule matching collapses script variants: zh-Hant and zh are one language for rules. */
export function baseLang(tag: string): string {
  const t = tag.toLowerCase();
  if (t.startsWith("zh")) return "zh";
  return t.split("-")[0] ?? t;
}

/** Pair identity keeps zh variants distinct: translating zh <-> zh-Hant is a real job. */
export function sameLang(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x === y) return true;
  if (x.startsWith("zh") || y.startsWith("zh")) return false;
  return baseLang(x) === baseLang(y);
}

export function isSupported(tag: string): boolean {
  return SUPPORTED.has(tag) || SUPPORTED.has(baseLang(tag));
}

export function flagOf(country: string): string {
  if (!/^[A-Z]{2}$/.test(country)) return "🏳️";
  return String.fromCodePoint(
    ...[...country].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  );
}

export function countryName(country: string, locale = "en"): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(country) ?? country;
  } catch {
    return country;
  }
}

export function countriesForLanguage(code: string): string[] {
  return LANGUAGES[code]?.countries ?? [];
}

export function langsForCountry(country: string): string[] {
  const c = country.toUpperCase();
  return Object.entries(LANGUAGES)
    .filter(([, m]) => m.countries.includes(c))
    .map(([code]) => code);
}

/** Default reply target for a session: the country's main language, when unambiguous. */
export function replyTargetFor(country: string | null, fallback: string): string {
  const safe = SUPPORTED.has(fallback) ? fallback : "en";
  if (!country) return safe;
  const langs = langsForCountry(country);
  return langs.length === 1 ? langs[0]! : (langs.find((l) => SUPPORTED.has(l)) ?? safe);
}

const labelOf = (m: { native: string; en: string }) =>
  m.native === m.en ? m.en : `${m.native} · ${m.en}`;

export const TARGETS: { code: string; label: string }[] = Object.entries(LANGUAGES)
  .map(([code, m]) => ({ code, label: labelOf(m) }))
  .sort((a, b) => a.label.localeCompare(b.label));
