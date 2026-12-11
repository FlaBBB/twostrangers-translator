import { bergamotBothDirectionsFor, bergamotDirectionsFor } from "./languages";
import {
  EMPTY_DOWNLOADED,
  parseDownloadedState,
  parseTfModelStates,
  stateForModel,
  type DownloadedState,
} from "./readiness";
import type { EngineKind, NllbModel } from "./settings";

export type Pair = { from: string; to: string };
export type Detection = { lang: string; conf: number };
export type DetectHint = {
  country?: string | null;
  peerLang?: string | null;
  target?: string | null;
};
export type Availability = "available" | "downloadable" | "downloading" | "unavailable";

export interface Engine {
  detect(text: string, hint?: DetectHint): Promise<Detection | null>;
  availability(pair: Pair): Promise<Availability>;
  prepare(pair: Pair, onProgress?: (p: number) => void): Promise<void>;
  translate(pair: Pair, text: string): Promise<string>;
}

/** The options page needs more than the content script does. */
export interface EngineManager extends Engine {
  kind: EngineKind;
  model: NllbModel;
  setKind(kind: EngineKind): void;
  setModel(model: NllbModel): void;
  listDirs(): Promise<string[]>;
  downloadDirs(dirs: string[], onProgress?: (p: number) => void): Promise<void>;
  deleteDirs(dirs: string[]): Promise<void>;
  downloadModel(onProgress?: (p: number) => void): Promise<void>;
  deleteModel(): Promise<void>;
  webgpu(): Promise<boolean>;
  device(): Promise<"webgpu" | "wasm">;
  downloaded(): Promise<DownloadedState>;
  unload(): Promise<void>;
  warm(): Promise<void>;
}

export class PackNotDownloadedError extends Error {
  readonly dirs: string[];
  constructor(readonly engine: EngineKind, dirs: string[] = []) {
    super(`Language pack not downloaded${dirs.length ? `: ${dirs.join(", ")}` : ""}`);
    this.name = "PackNotDownloadedError";
    this.dirs = dirs;
  }
}

const SCRIPT_LANG: [RegExp, string][] = [
  [/[\u3040-\u30ff]/, "ja"],
  [/[\uac00-\ud7af\u1100-\u11ff]/, "ko"],
  [/[\u4e00-\u9fff]/, "zh"],
  [/[\u0600-\u06ff]/, "ar"],
  [/[\u0590-\u05ff]/, "he"],
  [/[\u0e00-\u0e7f]/, "th"],
  [/[\u0900-\u097f]/, "hi"],
  [/[\u0980-\u09ff]/, "bn"],
  [/[\u0b80-\u0bff]/, "ta"],
  [/[\u0c00-\u0c7f]/, "te"],
  [/[\u0c80-\u0cff]/, "kn"],
  [/[\u0370-\u03ff]/, "el"],
  [/[\u0400-\u04ff]/, "ru"],
];

/** Cheap, deterministic script detection. Latin text needs the local model. */
export function scriptLanguage(text: string): Detection | null {
  for (const [re, lang] of SCRIPT_LANG) {
    if (re.test(text)) return { lang, conf: 0.98 };
  }
  return null;
}

type Reply<T> =
  | { ok: true; value: T }
  | { ok: false; error?: { code?: string; message?: string; dirs?: string[] } };

let downloadSerial = 0;

async function sendRaw<T>(message: Record<string, unknown>): Promise<Reply<T> | undefined> {
  try {
    return (await chrome.runtime.sendMessage(message)) as Reply<T> | undefined;
  } catch (error) {
    const msg = String(error);
    if (/Extension context invalidated/i.test(msg)) throw error;
    if (/Receiving end does not exist|Could not establish connection|message port closed/i.test(msg)) {
      await new Promise((resolve) => setTimeout(resolve, 60));
      return (await chrome.runtime.sendMessage(message)) as Reply<T> | undefined;
    }
    throw error;
  }
}

async function send<T>(message: Record<string, unknown>): Promise<T> {
  let reply = await sendRaw<T>(message);
  if (!reply) {
    await new Promise((resolve) => setTimeout(resolve, 60));
    reply = await sendRaw<T>(message);
  }
  if (!reply) throw new Error("The translation worker is not reachable.");
  if (!reply.ok) {
    if (reply.error?.code === "pack-not-downloaded") {
      throw new PackNotDownloadedError(
        (message.engine as EngineKind) ?? "bergamot",
        reply.error.dirs ?? [],
      );
    }
    throw new Error(reply.error?.message ?? "The local engine failed.");
  }
  return reply.value;
}

/**
 * Content-script side of the offscreen engine. It never imports a model:
 * requests cross chrome.runtime, the offscreen document does the work.
 */
export class OffscreenEngine implements EngineManager {
  kind: EngineKind;
  model: NllbModel;
  private state: DownloadedState = EMPTY_DOWNLOADED;
  private supported: string[] = [];
  private loading: Promise<void>;
  private progress = new Map<number, (progress: number) => void>();

  constructor(kind: EngineKind = "bergamot", model: NllbModel = "600m") {
    this.kind = kind;
    this.model = model;
    this.loading = this.refresh();
    if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(() => {
        this.loading = this.refresh();
      });
    }
    if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((message: unknown) => {
        const msg = message as { type?: string; id?: number; progress?: number };
        if (msg?.type !== "ts:engine:progress" || typeof msg.id !== "number") return false;
        const handler = this.progress.get(msg.id);
        if (handler && typeof msg.progress === "number") handler(msg.progress);
        return false;
      });
    }
  }

  setKind(kind: EngineKind) {
    this.kind = kind;
  }

  setModel(model: NllbModel) {
    if (this.model === model) return;
    this.model = model;
    this.loading = this.refresh();
  }

  async refresh(): Promise<void> {
    try {
      const stored = (await chrome.storage.local.get([
        "tsDownloadedState",
        "tsBergamotDirs",
        "tsTfModels",
      ])) as {
        tsDownloadedState?: unknown;
        tsBergamotDirs?: unknown;
        tsTfModels?: unknown;
      };
      const parsed = parseDownloadedState(stored.tsDownloadedState);
      this.state = {
        ...parsed,
        transformers: stateForModel(
          parseTfModelStates(stored.tsTfModels),
          this.model,
          parsed.transformers,
        ),
      };
      this.supported = Array.isArray(stored.tsBergamotDirs)
        ? stored.tsBergamotDirs.filter((dir): dir is string => typeof dir === "string")
        : [];
    } catch {
      this.state = EMPTY_DOWNLOADED;
      this.supported = [];
    }
  }

  async detect(text: string, hint?: DetectHint): Promise<Detection | null> {
    const script = scriptLanguage(text);
    // Cyrillic (ru/uk/bg) and Hanzi (zh/zh-Hant) are refined by detectLocally + hint.
    if (script && script.lang !== "ru" && script.lang !== "zh") return script;
    try {
      return await send<Detection | null>({ type: "ts:engine:detect", text, hint });
    } catch {
      return script;
    }
  }

  async availability(pair: Pair): Promise<Availability> {
    await this.loading;
    if (this.kind === "transformers") {
      return this.state.transformers.downloaded ? "available" : "downloadable";
    }
    const dirs = bergamotDirectionsFor(pair);
    if (dirs.length === 0) return "unavailable";
    if (dirs.every((dir) => this.state.bergamot.dirs.includes(dir))) return "available";
    if (this.supported.length > 0 && dirs.some((dir) => !this.supported.includes(dir))) {
      return "unavailable";
    }
    return "downloadable";
  }

  async prepare(pair: Pair, onProgress?: (p: number) => void): Promise<void> {
    if (this.kind === "transformers") {
      await this.downloadModel(onProgress);
      return;
    }
    await this.downloadDirs(bergamotBothDirectionsFor(pair), onProgress);
  }

  async translate(pair: Pair, text: string): Promise<string> {
    return send<string>({
      type: "ts:engine:translate",
      engine: this.kind,
      model: this.model,
      pair,
      text,
    });
  }

  async downloadDirs(dirs: string[], onProgress?: (p: number) => void): Promise<void> {
    if (dirs.length === 0) return;
    await this.runDownload(onProgress, (id) => ({
      type: "ts:engine:download",
      engine: "bergamot",
      dirs,
      id,
    }));
    await this.refresh();
  }

  async downloadModel(onProgress?: (p: number) => void): Promise<void> {
    await this.runDownload(onProgress, (id) => ({
      type: "ts:engine:download",
      engine: "transformers",
      model: this.model,
      id,
    }));
    await this.refresh();
  }

  private async runDownload(
    onProgress: ((p: number) => void) | undefined,
    message: (id: number) => Record<string, unknown>,
  ): Promise<void> {
    const id = ++downloadSerial;
    if (onProgress) this.progress.set(id, onProgress);
    try {
      await send<unknown>(message(id));
    } finally {
      this.progress.delete(id);
    }
  }

  async deleteDirs(dirs: string[]): Promise<void> {
    if (dirs.length === 0) return;
    await send<unknown>({ type: "ts:engine:delete", engine: "bergamot", dirs });
    await this.refresh();
  }

  async deleteModel(): Promise<void> {
    await send<unknown>({ type: "ts:engine:delete", engine: "transformers", model: this.model });
    await this.refresh();
  }

  async listDirs(): Promise<string[]> {
    try {
      return await send<string[]>({ type: "ts:engine:registry" });
    } catch {
      return [];
    }
  }

  async webgpu(): Promise<boolean> {
    try {
      return (await send<{ webgpu: boolean }>({ type: "ts:engine:webgpu" })).webgpu;
    } catch {
      return false;
    }
  }

  async device(): Promise<"webgpu" | "wasm"> {
    await this.loading;
    return this.state.transformers.device ?? "wasm";
  }

  async downloaded(): Promise<DownloadedState> {
    await this.refresh();
    if (this.kind === "transformers") {
      try {
        const status = await send<{
          downloaded: boolean;
          device?: "webgpu" | "wasm";
          bytes?: number;
        }>({ type: "ts:engine:model-status", model: this.model });
        this.state = { ...this.state, transformers: status };
      } catch {
        /* the map in local storage is still the best available answer */
      }
    }
    return this.state;
  }

  async unload(): Promise<void> {
    try {
      await send<unknown>({ type: "ts:engine:unload", keep: this.kind, model: this.model });
    } catch {
      /* the offscreen document may not exist yet */
    }
  }

  async warm(): Promise<void> {
    try {
      await send<unknown>({ type: "ts:engine:warm", model: this.model });
    } catch {
      /* warm-up is optional; the first translate will retry */
    }
  }
}

/* Test engine: deterministic, driven by localStorage so the E2E suite can
   exercise the whole pipeline without downloading a model. */
type FakeConfig = {
  detect?: Record<string, string>;
  translate?: Record<string, string>;
  fail?: boolean;
  delayMs?: number;
  downloadable?: boolean;
  notDownloaded?: boolean | string[];
  engine?: EngineKind;
  model?: NllbModel;
  webgpu?: boolean;
  supportedDirs?: string[];
};

export class FakeEngine implements EngineManager {
  kind: EngineKind;
  model: NllbModel;
  private config: FakeConfig;
  private prepared = new Set<string>();

  constructor() {
    try {
      this.config = JSON.parse(localStorage.getItem("ts:fake") ?? "{}") as FakeConfig;
    } catch {
      this.config = {};
    }
    this.kind = this.config.engine === "transformers" ? "transformers" : "bergamot";
    this.model = this.config.model === "1.3b" ? "1.3b" : "600m";
  }

  setKind(kind: EngineKind) {
    this.kind = kind;
  }

  setModel(model: NllbModel) {
    this.model = model;
  }

  private modelKey(): string {
    return `model:${this.model}`;
  }

  async detect(text: string, _hint?: DetectHint): Promise<Detection | null> {
    const overridden = this.config.detect?.[text];
    if (overridden) return { lang: overridden, conf: 0.99 };
    const script = scriptLanguage(text);
    if (script) return script;
    if (/[a-z]/i.test(text)) return { lang: "en", conf: 0.99 };
    return null;
  }

  private dirsFor(pair: Pair): string[] {
    return this.kind === "transformers" ? [this.modelKey()] : bergamotDirectionsFor(pair);
  }

  private missingDirs(pair: Pair): string[] {
    const dirs = this.dirsFor(pair);
    const notDownloaded = this.config.notDownloaded;
    if (notDownloaded === true) return dirs.filter((dir) => !this.prepared.has(dir));
    if (Array.isArray(notDownloaded)) {
      return dirs.filter((dir) => notDownloaded.includes(dir) && !this.prepared.has(dir));
    }
    if (this.config.downloadable) return dirs.filter((dir) => !this.prepared.has(dir));
    return [];
  }

  async availability(pair: Pair): Promise<Availability> {
    return this.missingDirs(pair).length > 0 ? "downloadable" : "available";
  }

  async prepare(pair: Pair, onProgress?: (p: number) => void): Promise<void> {
    const dirs = this.kind === "transformers" ? [this.modelKey()] : bergamotBothDirectionsFor(pair);
    await this.downloadDirs(dirs, onProgress);
  }

  async translate(pair: Pair, text: string): Promise<string> {
    if (this.missingDirs(pair).length > 0) {
      throw new PackNotDownloadedError(this.kind, this.missingDirs(pair));
    }
    const { promise, resolve } = Promise.withResolvers<void>();
    setTimeout(resolve, this.config.delayMs ?? 5);
    await promise;
    if (this.config.fail) throw new Error("fake failure");
    return this.config.translate?.[text] ?? `[${pair.to}] ${text}`;
  }

  async downloadDirs(dirs: string[], onProgress?: (p: number) => void): Promise<void> {
    for (const step of [0.2, 0.55, 0.9, 1]) {
      const { promise, resolve } = Promise.withResolvers<void>();
      setTimeout(resolve, 15);
      await promise;
      onProgress?.(step);
    }
    for (const dir of dirs) this.prepared.add(dir);
  }

  async deleteDirs(dirs: string[]): Promise<void> {
    for (const dir of dirs) this.prepared.delete(dir);
  }

  async downloadModel(onProgress?: (p: number) => void): Promise<void> {
    await this.downloadDirs([this.modelKey()], onProgress);
  }

  async deleteModel(): Promise<void> {
    this.prepared.delete(this.modelKey());
  }

  async listDirs(): Promise<string[]> {
    return this.config.supportedDirs ?? [];
  }

  async webgpu(): Promise<boolean> {
    return this.config.webgpu === true;
  }

  async device(): Promise<"webgpu" | "wasm"> {
    return this.config.webgpu ? "webgpu" : "wasm";
  }

  async downloaded(): Promise<DownloadedState> {
    const dirs = [...this.prepared].filter((dir) => !dir.startsWith("model:"));
    return {
      bergamot: { dirs },
      transformers: {
        downloaded: this.prepared.has(this.modelKey()),
        device: this.config.webgpu ? "webgpu" : "wasm",
      },
    };
  }

  async unload(): Promise<void> {}

  async warm(): Promise<void> {}
}

/** Test mode is a page-local flag, so E2E can swap engines without touching the extension. */
export function createEngine(
  kind: EngineKind = "bergamot",
  model: NllbModel = "600m",
): EngineManager {
  try {
    return localStorage.getItem("ts:fake") !== null
      ? new FakeEngine()
      : new OffscreenEngine(kind, model);
  } catch {
    return new OffscreenEngine(kind, model);
  }
}
