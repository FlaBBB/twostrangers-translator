import type { AutoConfig, AutoMode } from "./gate";
import { LANGUAGES, SUPPORTED } from "./languages";
import { normalizeUiLanguage, type UiLanguageSetting } from "./locale";

export type EngineKind = "bergamot" | "transformers";
export type NllbModel = "600m" | "1.3b";

export type Settings = {
  version: 7;
  engine: EngineKind;
  model: NllbModel;
  target: string;
  uiLanguage: UiLanguageSetting;
  autoTranslate: AutoConfig;
  showToolbar: boolean;
  onboarded: boolean;
};

export function defaultTarget(): string {
  const base = (navigator.language || "en").split("-")[0]!.toLowerCase();
  if (SUPPORTED.has(base)) return base;
  return "en";
}

export const DEFAULTS: Settings = {
  version: 7,
  engine: "transformers",
  model: "600m",
  target: "en",
  uiLanguage: "auto",
  autoTranslate: { mode: "always", countries: [] },
  showToolbar: true,
  onboarded: false,
};

type LegacyEntry = { v?: string; u?: string };
type Stored = Partial<Settings> & {
  autoTranslate?: Partial<AutoConfig> & {
    languages?: string[];
    entries?: LegacyEntry[];
  };
};

/** v1 entries and v2 language packages both expand into the same country list. */
function normalizeAuto(stored: Stored["autoTranslate"]): AutoConfig {
  const mode: AutoMode =
    stored?.mode === "only" || stored?.mode === "except" ? stored.mode : "always";
  const countries = new Set<string>();

  for (const code of stored?.countries ?? []) {
    if (typeof code === "string") countries.add(code.toUpperCase());
  }
  for (const code of stored?.languages ?? []) {
    for (const country of LANGUAGES[code]?.countries ?? []) countries.add(country);
  }
  for (const entry of stored?.entries ?? []) {
    if (!entry?.v) continue;
    if (entry.u === "language") {
      for (const country of LANGUAGES[entry.v]?.countries ?? []) countries.add(country);
    } else {
      countries.add(entry.v.toUpperCase());
    }
  }

  return {
    mode,
    countries: [...countries].filter((code) => /^[A-Z]{2}$/.test(code)),
  };
}

export async function loadSettings(): Promise<Settings> {
  // Pass target: "" so an unset stored target falls through to defaultTarget()
  // instead of being shadowed by DEFAULTS.target.
  const stored = (await chrome.storage.sync.get({ ...DEFAULTS, target: "" })) as Stored & {
    version?: number;
  };
  const target = stored.target && SUPPORTED.has(stored.target) ? stored.target : defaultTarget();
  const version = typeof stored.version === "number" ? stored.version : 0;
  // v4 and earlier shipped with Bergamot as the default; move those users to
  // NLLB once. A v5 choice of Bergamot is explicit and stays.
  const engine =
    stored.engine === "transformers"
      ? "transformers"
      : version >= 5 && stored.engine === "bergamot"
        ? "bergamot"
        : "transformers";
  const model: NllbModel = stored.model === "1.3b" ? "1.3b" : "600m";
  return {
    version: 7,
    engine,
    model,
    target,
    uiLanguage: normalizeUiLanguage(stored.uiLanguage),
    autoTranslate: normalizeAuto(stored.autoTranslate),
    showToolbar: stored.showToolbar !== false,
    onboarded: stored.onboarded === true,
  };
}

/** Writes a fully-formed settings object without a read-modify-write race. */
export async function writeSettings(next: Settings): Promise<void> {
  await chrome.storage.sync.set(next);
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const current = await loadSettings();
  const next: Settings = {
    ...current,
    ...patch,
    engine:
      patch.engine === "transformers"
        ? "transformers"
        : patch.engine === "bergamot"
          ? "bergamot"
          : current.engine,
    model:
      patch.model === "1.3b" ? "1.3b" : patch.model === "600m" ? "600m" : current.model,
    version: 7,
    uiLanguage: patch.uiLanguage ? normalizeUiLanguage(patch.uiLanguage) : current.uiLanguage,
    autoTranslate: patch.autoTranslate
      ? normalizeAuto(patch.autoTranslate)
      : current.autoTranslate,
  };
  await chrome.storage.sync.set(next);
}
