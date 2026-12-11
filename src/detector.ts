import { eld } from "eld/small";
import { scriptLanguage, type Detection } from "./engine";
import { SUPPORTED, baseLang } from "./languages";

// Restrict ELD to the languages the extension can actually translate. Without
// this, short chat messages get misclassified as obscure languages.
const SUBSET = [...new Set([...SUPPORTED].map(baseLang))];
let configured = false;

/**
 * Local detection: scripts first (deterministic), ELD for Latin/ambiguous text.
 * Both paths stay on-device and synchronous apart from ELD's own tables.
 */
export function detectLocally(text: string): Detection | null {
  const script = scriptLanguage(text);
  if (script) return script;

  try {
    if (!configured) {
      eld.setLanguageSubset(SUBSET);
      configured = true;
    }
    const result = eld.detect(text);
    if (!result.language || !result.isReliable()) return null;
    const lang = SUPPORTED.has(result.language) ? result.language : baseLang(result.language);
    if (!SUPPORTED.has(lang)) return null;
    const conf = result.getScores()[result.language] ?? 0;
    if (conf < 0.35) return null;
    return { lang, conf: Math.min(0.99, conf) };
  } catch {
    return null;
  }
}
