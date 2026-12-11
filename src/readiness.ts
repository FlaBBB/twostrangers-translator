import type { EngineKind, NllbModel } from "./settings";
import { bergamotTag } from "./languages";

export type DownloadedState = {
  bergamot: { dirs: string[]; bytes?: number };
  transformers: { downloaded: boolean; device?: "webgpu" | "wasm"; bytes?: number };
};

export type TfModelStates = Partial<
  Record<NllbModel, { downloaded: boolean; device?: "webgpu" | "wasm"; bytes?: number }>
>;

export const EMPTY_DOWNLOADED: DownloadedState = {
  bergamot: { dirs: [] },
  transformers: { downloaded: false },
};

export function parseTfModelStates(raw: unknown): TfModelStates {
  const value = (raw ?? {}) as Record<string, { downloaded?: unknown; device?: unknown; bytes?: unknown } | undefined>;
  const out: TfModelStates = {};
  for (const model of ["600m", "1.3b"] as const) {
    const entry = value[model];
    if (!entry) continue;
    out[model] = {
      downloaded: entry.downloaded === true,
      device:
        entry.device === "webgpu" ? "webgpu" : entry.device === "wasm" ? "wasm" : undefined,
      bytes: typeof entry.bytes === "number" ? entry.bytes : undefined,
    };
  }
  return out;
}

/**
 * The selected model's state. Old installs have no per-model map: their
 * top-level flag can only describe the original 600M model.
 */
export function stateForModel(
  models: TfModelStates,
  model: NllbModel,
  fallback: DownloadedState["transformers"],
): DownloadedState["transformers"] {
  const hasModelMap = Object.keys(models).length > 0;
  return models[model] ?? (hasModelMap || model !== "600m" ? { downloaded: false } : fallback);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

/** Storage is user-writable; never trust its shape. */
export function parseDownloadedState(raw: unknown): DownloadedState {
  const value = (raw ?? {}) as {
    bergamot?: { dirs?: unknown; bytes?: unknown };
    transformers?: { downloaded?: unknown; device?: unknown; bytes?: unknown };
  };
  const bytes = typeof value.bergamot?.bytes === "number" ? value.bergamot.bytes : undefined;
  const tfBytes = typeof value.transformers?.bytes === "number" ? value.transformers.bytes : undefined;
  return {
    bergamot: { dirs: strings(value.bergamot?.dirs), bytes },
    transformers: {
      downloaded: value.transformers?.downloaded === true,
      device: value.transformers?.device === "webgpu" ? "webgpu" : value.transformers?.device === "wasm" ? "wasm" : undefined,
      bytes: tfBytes,
    },
  };
}

/**
 * Has the active engine got anything that can produce `target`? For Bergamot
 * that means at least one downloaded direction ending in the target tag
 * (normally en→target). Transformers.js has one universal model.
 */
export function isEngineReadyForTarget(
  engine: EngineKind,
  target: string,
  state: DownloadedState,
): boolean {
  if (engine === "transformers") return state.transformers.downloaded;
  const tag = bergamotTag(target);
  return state.bergamot.dirs.some((dir) => dir.endsWith(`-${tag}`));
}

export function formatBytes(bytes: number | undefined): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / 1_000_000;
  return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}
