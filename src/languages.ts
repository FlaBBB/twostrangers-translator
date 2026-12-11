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

export function languageName(tag: string, locale = "en"): string {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(tag) ?? LANGUAGES[tag]?.en ?? tag;
  } catch {
    return LANGUAGES[tag]?.en ?? tag;
  }
}

/** Language labels for a UI locale, keeping the native name first. */
export function targetsFor(locale = "en"): { code: string; label: string }[] {
  return Object.entries(LANGUAGES)
    .map(([code, meta]) => {
      const localized = languageName(code, locale);
      return {
        code,
        label: meta.native === localized ? meta.native : `${meta.native} · ${localized}`,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, locale));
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
export function replyTargetFor(country: string | null, fallback: string, exclude?: string): string {
  const safe = SUPPORTED.has(fallback) ? fallback : "en";
  if (!country) return safe;
  const langs = langsForCountry(country).filter((l) => SUPPORTED.has(l) && l !== exclude);
  if (langs.length === 1) return langs[0]!;
  if (langs.includes(safe)) return safe;
  return langs[0] ?? safe;
}

const labelOf = (m: { native: string; en: string }) =>
  m.native === m.en ? m.en : `${m.native} · ${m.en}`;

export const TARGETS: { code: string; label: string }[] = Object.entries(LANGUAGES)
  .map(([code, m]) => ({ code, label: labelOf(m) }))
  .sort((a, b) => a.label.localeCompare(b.label));

/**
 * Mozilla Bergamot direction tags. Bergamot spells traditional Chinese
 * "zh_hant" and pivots every non-English pair through English.
 */
export function bergamotTag(tag: string): string {
  const lower = tag.toLowerCase();
  if (lower === "zh-hant") return "zh_hant";
  return baseLang(lower);
}

/** Turn a Bergamot tag back into one of our language tags. */
export function bergamotLang(tag: string): string {
  return tag === "zh_hant" ? "zh-Hant" : tag;
}

/**
 * Packs needed for one translation. With English on either side one direction
 * suffices; otherwise the text goes source → English → target.
 */
export function bergamotDirectionsFor(pair: { from: string; to: string }): string[] {
  const from = bergamotTag(pair.from);
  const to = bergamotTag(pair.to);
  if (!from || !to || from === to) return [];
  if (from === "en" || to === "en") return [`${from}-${to}`];
  return [`${from}-en`, `en-${to}`];
}

// FLORES-200 codes for NLLB-200, one per supported tag.
const FLORES: Record<string, string> = {
  ar: "arb_Arab",
  bg: "bul_Cyrl",
  bn: "ben_Beng",
  cs: "ces_Latn",
  da: "dan_Latn",
  de: "deu_Latn",
  el: "ell_Grek",
  en: "eng_Latn",
  es: "spa_Latn",
  fi: "fin_Latn",
  fr: "fra_Latn",
  he: "heb_Hebr",
  hi: "hin_Deva",
  hr: "hrv_Latn",
  hu: "hun_Latn",
  id: "ind_Latn",
  it: "ita_Latn",
  ja: "jpn_Jpan",
  kn: "kan_Knda",
  ko: "kor_Hang",
  lt: "lit_Latn",
  mr: "mar_Deva",
  nl: "nld_Latn",
  no: "nob_Latn",
  pl: "pol_Latn",
  pt: "por_Latn",
  ro: "ron_Latn",
  ru: "rus_Cyrl",
  sk: "slk_Latn",
  sl: "slv_Latn",
  sv: "swe_Latn",
  ta: "tam_Taml",
  te: "tel_Telu",
  th: "tha_Thai",
  tr: "tur_Latn",
  uk: "ukr_Cyrl",
  vi: "vie_Latn",
  zh: "zho_Hans",
  "zh-Hant": "zho_Hant",
};

export function floresCode(tag: string): string | null {
  return FLORES[tag] ?? FLORES[baseLang(tag)] ?? null;
}

/** Both directions for a pair, so a manual translator works either way offline. */
export function bergamotBothDirectionsFor(pair: { from: string; to: string }): string[] {
  return [
    ...new Set([
      ...bergamotDirectionsFor(pair),
      ...bergamotDirectionsFor({ from: pair.to, to: pair.from }),
    ]),
  ];
}
