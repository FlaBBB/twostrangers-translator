import type { AutoPolicy } from "./gate";
import { SUPPORTED } from "./languages";

export type Settings = {
  version: 1;
  target: string;
  autoTranslate: AutoPolicy;
  onboarded: boolean;
};

export function defaultTarget(): string {
  const base = (navigator.language || "en").split("-")[0]!.toLowerCase();
  if (SUPPORTED.has(base)) return base;
  if (base === "zh") return "zh";
  return "en";
}

export const DEFAULTS: Settings = {
  version: 1,
  target: "en",
  autoTranslate: { mode: "always", entries: [] },
  onboarded: false,
};

export async function loadSettings(): Promise<Settings> {
  const stored = (await chrome.storage.sync.get(DEFAULTS)) as Partial<Settings>;
  return {
    ...DEFAULTS,
    ...stored,
    target: stored.target && SUPPORTED.has(stored.target) ? stored.target : defaultTarget(),
    autoTranslate: {
      mode: stored.autoTranslate?.mode ?? DEFAULTS.autoTranslate.mode,
      entries: Array.isArray(stored.autoTranslate?.entries) ? stored.autoTranslate.entries : [],
    },
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await chrome.storage.sync.set(patch);
}
