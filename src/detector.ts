import { eld } from "eld/medium";
import { scriptLanguage, type DetectHint, type Detection } from "./engine";
import { SUPPORTED, baseLang, langsForCountry } from "./languages";
import { hasLetters, mask } from "./mask";

// Restrict ELD to the languages the extension can actually translate. Without
// this, short chat messages get misclassified as obscure languages.
const SUBSET = [...new Set([...SUPPORTED].map(baseLang))];
let configured = false;

const UNIVERSAL_NOISE = new Set([
  "ok", "okay", "kk", "k", "haha", "hahaha", "hehe", "hehehe", "jaja", "jajaja",
  "kkk", "kkkk", "mdr", "lol", "lmao", "rofl", "lmfao", "xd", "omg", "wtf",
  "idk", "brb", "gtg", "ty", "thx", "np", "gg", "hm", "hmm", "mhm", "oh", "ah",
  "wow", "oof", "bruh", "yo", "hi", "asl",
]);

const EN_SHORT_NOISE = new Set([
  "hey", "hello", "sup", "bye", "cya", "yes", "yeah", "yep", "yup",
  "no", "nah", "nope", "nice", "cool", "good", "thanks", "sorry", "bro",
]);

const TRADITIONAL_COUNTRIES = new Set(["TW", "HK", "MO"]);
const CYRILLIC_RE = /[\u0400-\u04ff]/;
const UKRAINIAN_CHAR_RE = /[\u0404\u0406\u0407\u0490\u0454\u0456\u0457\u0491]/;

function ensureEld() {
  if (configured) return;
  eld.setLanguageSubset(SUBSET);
  eld.enableTextCleanup(true);
  configured = true;
}

function collapseRepeats(word: string): string {
  return word.toLowerCase().replace(/(.)\1{2,}/g, "$1").replace(/([aeiouy])\1+$/g, "$1");
}

/** True when a short chat message is pure interjection/noise or single-letter spam. */
export function isChatNoise(text: string, target?: string | null): boolean {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.length === 0) return true;
  if (words.every((w) => new Set(w).size === 1 && w.length >= 2)) return true;
  const checkEn = !target || baseLang(target) === "en";
  return words.every((w) => {
    const collapsed = collapseRepeats(w);
    return (
      UNIVERSAL_NOISE.has(w) ||
      UNIVERSAL_NOISE.has(collapsed) ||
      (checkEn && (EN_SHORT_NOISE.has(w) || EN_SHORT_NOISE.has(collapsed)))
    );
  });
}

function stripMasked(input: string): string {
  const masked = mask(input).text.replace(/X\s*\d+\s*X/gi, " ").replace(/\s+/g, " ").trim();
  return hasLetters(masked) ? masked : input.trim();
}

function preferredHints(hint?: DetectHint): string[] {
  const target = hint?.target ? baseLang(hint.target) : null;
  const out: string[] = [];
  if (hint?.peerLang && SUPPORTED.has(hint.peerLang) && baseLang(hint.peerLang) !== target) {
    out.push(hint.peerLang);
  }
  if (hint?.country) {
    const langs = langsForCountry(hint.country).filter(
      (l) => SUPPORTED.has(l) && (!target || baseLang(l) !== target),
    );
    if (langs.length === 1 && !out.includes(langs[0]!)) out.push(langs[0]!);
  }
  return out;
}

/**
 * Local detection: scripts first, Cyrillic/Hanzi refinement, then ELD with
 * short-phrase and session-context support.
 */
export function detectLocally(text: string, hint?: DetectHint): Detection | null {
  const clean = stripMasked(text);
  if (!hasLetters(clean)) return null;

  try {
    ensureEld();

    if (CYRILLIC_RE.test(clean)) {
      if (UKRAINIAN_CHAR_RE.test(clean)) return { lang: "uk", conf: 0.98 };
      const r = eld.detect(clean);
      if (r.language && (r.language === "ru" || r.language === "uk" || r.language === "bg") && r.isReliable()) {
        const conf = r.getScores()[r.language] ?? 0.85;
        return { lang: r.language, conf: Math.min(0.99, conf) };
      }
      const country = hint?.country?.toUpperCase();
      if (country === "UA" || hint?.peerLang === "uk") return { lang: "uk", conf: 0.85 };
      if (country === "BG" || hint?.peerLang === "bg") return { lang: "bg", conf: 0.85 };
      return { lang: "ru", conf: 0.9 };
    }

    const script = scriptLanguage(clean);
    if (script) {
      if (
        script.lang === "zh" &&
        (hint?.peerLang === "zh-Hant" || TRADITIONAL_COUNTRIES.has(hint?.country?.toUpperCase() ?? ""))
      ) {
        return { lang: "zh-Hant", conf: 0.98 };
      }
      return script;
    }

    const target = hint?.target ?? "en";
    if (isChatNoise(clean, target)) return null;

    const result = eld.detect(clean);
    const rawScores = result.getScores();
    const ranked: [string, number][] = [];
    for (const [code, score] of Object.entries(rawScores)) {
      const lang = SUPPORTED.has(code) ? code : baseLang(code);
      if (SUPPORTED.has(lang)) ranked.push([lang, score]);
    }
    const top = ranked[0];
    const second = ranked[1];

    const hints = preferredHints(hint);
    const primaryHint = hints[0] ?? null;

    const letters = (clean.match(/\p{L}/gu) ?? []).length;
    const words = clean.match(/\p{L}+/gu) ?? [];
    const hasNonAscii = /[^\x00-\x7f]/.test(clean);

    if (result.language && result.isReliable() && top) {
      const [topLang, topScore] = top;
      const secondScore = second?.[1] ?? 0;
      const weakTie =
        topScore < 0.62 && topScore - secondScore < 0.04 && words.length <= 2 && !hasNonAscii;
      if (!weakTie) {
        if (primaryHint) {
          const matched = ranked.find(([l]) => l === primaryHint);
          if (matched && topScore - matched[1] <= 0.05) {
            return { lang: primaryHint, conf: Math.min(0.99, matched[1]) };
          }
        }
        if (topScore >= 0.35) return { lang: topLang, conf: Math.min(0.99, topScore) };
      }
    }

    const targetBase = baseLang(target);
    const targetScore = ranked.find(([l]) => l === targetBase)?.[1] ?? 0;

    if (top) {
      const [topLang, topScore] = top;
      const closeToTarget =
        targetScore > 0 && topLang !== targetBase && topScore - targetScore < 0.08;
      // Short target-language words (e.g. "what", "from", "speak") score cleanly as target.
      if (topLang === targetBase && topScore >= 0.78 && letters >= 4) {
        return { lang: targetBase, conf: Math.min(0.85, topScore * 0.9) };
      }
      const strongShort =
        topScore >= 0.74 &&
        !closeToTarget &&
        ((words.length >= 2 && letters >= 4) || hasNonAscii || (letters >= 7 && topScore >= 0.78));
      if (strongShort) {
        if (primaryHint) {
          const matched = ranked.find(([l]) => l === primaryHint);
          if (matched && topScore - matched[1] <= 0.06) {
            return { lang: primaryHint, conf: Math.min(0.88, matched[1]) };
          }
        }
        return { lang: topLang, conf: Math.min(0.85, topScore * 0.9) };
      }
    }

    if (primaryHint && letters >= 4 && targetScore < 0.72) {
      return { lang: primaryHint, conf: 0.55 };
    }

    return null;
  } catch {
    return null;
  }
}
