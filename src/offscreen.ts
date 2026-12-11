import { pipeline, env } from "@huggingface/transformers";
import { detectLocally } from "./detector";
import { PackNotDownloadedError, type Pair } from "./engine";
import { bergamotDirectionsFor, floresCode } from "./languages";
import { runPool } from "./pool";
import { SerialQueue } from "./queue";
import { parseDownloadedState, parseTfModelStates, type DownloadedState } from "./readiness";
import type { EngineKind, NllbModel } from "./settings";

const REGISTRY_URL =
  "https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json";
const BERGAMOT_CACHE = "ts-bergamot-v1";
const TF_CACHE = "transformers-cache";
const TF_MODELS: Record<NllbModel, string> = {
  "600m": "Xenova/nllb-200-distilled-600M",
  "1.3b": "nssim516/nllb-200-distilled-1.3B-ONNX",
};
const DEFAULT_MODEL: NllbModel = "600m";
const PACKS_KEY = "tsBergamotPacks";
const DIRS_KEY = "tsBergamotDirs";
const STATE_KEY = "tsDownloadedState";
const MODELS_KEY = "tsTfModels";
let tfActiveModel: NllbModel | null = null;

type RegFile = {
  path: string;
  uncompressedSize?: number;
  uncompressedHash?: string;
};
type RegEntry = {
  architecture?: string;
  releaseStatus?: string;
  sourceLanguage?: string;
  targetLanguage?: string;
  files: Record<string, RegFile | undefined>;
};
type Registry = { baseUrl: string; models: Record<string, RegEntry[]> };

type PackMeta = {
  bytes: number;
  parts: string[];
  modelPath: string;
  at: number;
};

type Progress = (value: number, stage?: string) => void;

/* ---------- ORT / Transformers.js setup ---------- */

env.allowLocalModels = false;
env.allowRemoteModels = false;
env.useBrowserCache = true;
const ort = env.backends.onnx as unknown as {
  wasm: { wasmPaths: string; numThreads: number };
};
ort.wasm.wasmPaths = chrome.runtime.getURL("ort/");
// Offscreen documents are not crossOriginIsolated, so threaded WASM would only
// fall back with warnings. One thread is predictable everywhere.
ort.wasm.numThreads = 1;

// Remote resolution must stay enabled for Transformers.js to read cached
// files, but its fetch must never touch the network outside an explicit
// download. Missing files reject instead of silently downloading.
let allowNetwork = false;
env.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  if (!allowNetwork) return Promise.reject(new Error("MODEL_NOT_CACHED"));
  return fetch(input, init);
}) as typeof fetch;

/* ---------- storage (proxied through the service worker) ---------- */

type StoreReply = { ok?: boolean; value?: Record<string, unknown>; error?: { message?: string } };

async function storeGet(keys: string[]): Promise<Record<string, unknown>> {
  const reply = (await chrome.runtime.sendMessage({ type: "ts:store:get", keys })) as
    | StoreReply
    | undefined;
  if (!reply?.ok) throw new Error(reply?.error?.message ?? "Extension storage is unavailable.");
  return reply.value ?? {};
}

async function storeSet(values: Record<string, unknown>): Promise<void> {
  const reply = (await chrome.runtime.sendMessage({ type: "ts:store:set", values })) as
    | StoreReply
    | undefined;
  if (!reply?.ok) throw new Error(reply?.error?.message ?? "Extension storage is unavailable.");
}

async function getPacks(): Promise<Record<string, PackMeta>> {
  const stored = await storeGet([PACKS_KEY]);
  const raw = stored.tsBergamotPacks;
  if (!raw || typeof raw !== "object") return {};
  const packs: Record<string, PackMeta> = {};
  for (const [dir, value] of Object.entries(raw as Record<string, unknown>)) {
    const meta = value as Partial<PackMeta>;
    if (
      typeof meta?.bytes === "number" &&
      typeof meta.modelPath === "string" &&
      Array.isArray(meta.parts) &&
      meta.parts.every((part) => typeof part === "string")
    ) {
      packs[dir] = {
        bytes: meta.bytes,
        parts: meta.parts as string[],
        modelPath: meta.modelPath,
        at: typeof meta.at === "number" ? meta.at : Date.now(),
      };
    }
  }
  return packs;
}

async function setPacks(packs: Record<string, PackMeta>): Promise<void> {
  await storeSet({ tsBergamotPacks: packs });
  await syncState();
}

async function readState(): Promise<DownloadedState> {
  const stored = await storeGet([STATE_KEY]);
  return parseDownloadedState(stored.tsDownloadedState);
}

async function writeState(state: DownloadedState): Promise<void> {
  await storeSet({ [STATE_KEY]: state });
}

async function syncState(
  tf?: Partial<DownloadedState["transformers"]>,
  model: NllbModel = tfActiveModel ?? DEFAULT_MODEL,
): Promise<DownloadedState> {
  const [packs, previous] = await Promise.all([getPacks(), readState()]);
  const dirs = Object.keys(packs).sort();
  const next: DownloadedState = {
    bergamot: {
      dirs,
      bytes: Object.values(packs).reduce((sum, pack) => sum + pack.bytes, 0),
    },
    transformers: { ...previous.transformers, ...tf },
  };
  await writeState(next);
  if (tf) {
    const stored = await storeGet([MODELS_KEY]);
    const models = parseTfModelStates(stored[MODELS_KEY]);
    models[model] = { ...(models[model] ?? { downloaded: false }), ...tf };
    await storeSet({ [MODELS_KEY]: models });
  }
  return next;
}

/* ---------- Bergamot registry ---------- */

let registryPromise: Promise<Registry> | null = null;

async function loadRegistry(): Promise<Registry> {
  registryPromise ??= (async () => {
    const response = await fetch(REGISTRY_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`Model registry HTTP ${response.status}`);
    const data = (await response.json()) as Registry;
    if (!data?.models || !data.baseUrl) throw new Error("Model registry is malformed.");
    const dirs = Object.entries(data.models)
      .filter(([, entries]) =>
        entries.some(
          (entry) =>
            typeof entry.releaseStatus === "string" && entry.releaseStatus.startsWith("Release"),
        ),
      )
      .map(([dir]) => dir)
      .sort();
    await storeSet({ [DIRS_KEY]: dirs });
    return data;
  })().catch((error) => {
    registryPromise = null;
    throw error;
  });
  return registryPromise;
}

function pickEntry(registry: Registry, dir: string): RegEntry | null {
  const rank = (entry: RegEntry) =>
    entry.architecture === "base-memory" ? 0 : entry.architecture === "base" ? 1 : entry.architecture === "tiny" ? 2 : 3;
  const released = (registry.models[dir] ?? [])
    .filter(
      (entry) =>
        typeof entry.releaseStatus === "string" && entry.releaseStatus.startsWith("Release"),
    )
    .sort((a, b) => rank(a) - rank(b));
  return released[0] ?? null;
}

function partsFor(entry: RegEntry): { part: string; file: RegFile }[] {
  const files = entry.files;
  const parts: { part: string; file: RegFile }[] = [];
  if (files.model?.path) parts.push({ part: "model", file: files.model });
  if (files.lexicalShortlist?.path) {
    parts.push({ part: "shortlist", file: files.lexicalShortlist });
  }
  if (files.vocab?.path) {
    parts.push({ part: "vocab", file: files.vocab });
  } else {
    if (files.srcVocab?.path) parts.push({ part: "srcVocab", file: files.srcVocab });
    if (files.trgVocab?.path) parts.push({ part: "trgVocab", file: files.trgVocab });
  }
  return parts;
}

/* ---------- cache helpers ---------- */

const partUrl = (dir: string, part: string) =>
  `https://ts-cache.local/bergamot/${encodeURIComponent(dir)}/${encodeURIComponent(part)}`;

async function partExists(cache: Cache, dir: string, part: string): Promise<boolean> {
  return (await cache.match(new Request(partUrl(dir, part)))) !== undefined;
}

async function verifyPack(cache: Cache, dir: string, meta: PackMeta): Promise<boolean> {
  for (const part of meta.parts) {
    if (!(await partExists(cache, dir, part))) return false;
  }
  return true;
}

async function readPart(cache: Cache, dir: string, part: string): Promise<ArrayBuffer> {
  const response = await cache.match(new Request(partUrl(dir, part)));
  if (!response) throw new PackNotDownloadedError("bergamot", [dir]);
  return response.arrayBuffer();
}

/* ---------- download plumbing ---------- */

async function readWithProgress(
  response: Response,
  onFraction: (fraction: number) => void,
): Promise<Uint8Array> {
  const length = Number(response.headers.get("content-length") ?? 0);
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    onFraction(1);
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.length;
      onFraction(length > 0 ? Math.min(0.99, loaded / length) : 0.5);
    }
  }
  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

async function gunzip(bytes: Uint8Array, compressed: boolean): Promise<ArrayBuffer> {
  if (!compressed) {
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  }
  const slice = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const stream = new Blob([slice]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const DOWNLOAD_CONCURRENCY = 3;

async function downloadBergamot(dirs: string[], report: Progress): Promise<void> {
  const registry = await loadRegistry();
  const cache = await caches.open(BERGAMOT_CACHE);
  const packs = await getPacks();

  // Anything the metadata claims must still be in Cache Storage.
  for (const dir of Object.keys(packs)) {
    if (!(await verifyPack(cache, dir, packs[dir]!))) {
      delete packs[dir];
      for (const part of ["model", "shortlist", "vocab", "srcVocab", "trgVocab"]) {
        await cache.delete(new Request(partUrl(dir, part)));
      }
    }
  }

  // Unsupported directions must not abort the batch: skip them and keep going.
  const plans: { dir: string; entry: RegEntry; parts: { part: string; file: RegFile }[] }[] = [];
  for (const dir of dirs) {
    const entry = pickEntry(registry, dir);
    if (!entry) continue;
    const parts = partsFor(entry);
    const complete =
      parts.some((part) => part.part === "model") && parts.some((part) => part.part === "shortlist");
    if (!complete) continue;
    plans.push({ dir, entry, parts });
  }
  if (plans.length === 0) {
    report(1, "Nothing to download");
    return;
  }

  const weightOf = (part: { part: string; file: RegFile }) =>
    part.part === "model" && part.file.uncompressedSize
      ? part.file.uncompressedSize
      : 1_500_000;
  const jobs = plans.map((plan) => {
    const weights = plan.parts.map(weightOf);
    return { ...plan, weights, weight: weights.reduce((sum, value) => sum + value, 0) };
  });
  const total = jobs.reduce((sum, job) => sum + job.weight, 0);
  const fractions = new Map<string, number>();
  let lastEmit = 0;

  const emit = (stage: string) => {
    let loaded = 0;
    for (const job of jobs) loaded += job.weight * (fractions.get(job.dir) ?? 0);
    const value = Math.min(0.99, loaded / total);
    const now = performance.now();
    // Three downloads report at once; 8fps is plenty and keeps messaging cheap.
    if (value < 0.995 && now - lastEmit < 120) return;
    lastEmit = now;
    report(value, stage);
  };

  let persistChain = Promise.resolve();
  const persistPacks = () => {
    const snapshot = { ...packs };
    persistChain = persistChain.then(async () => {
      await storeSet({ [PACKS_KEY]: snapshot });
      await syncState();
    });
    return persistChain;
  };

  const clearDirParts = async (dir: string) => {
    const keys = await cache.keys();
    for (const key of keys) {
      if (key.url.includes(`/bergamot/${encodeURIComponent(dir)}/`)) await cache.delete(key);
    }
  };

  const failures: string[] = [];
  await runPool(jobs, DOWNLOAD_CONCURRENCY, async (job) => {
    try {
      let bytes = 0;
      let doneWeight = 0;
      for (const [index, part] of job.parts.entries()) {
        const weight = job.weights[index]!;
        const url = `${registry.baseUrl.replace(/\/$/, "")}/${part.file.path}`;
        const response = await fetch(url, { credentials: "omit" });
        if (!response.ok) {
          throw new Error(`${part.part} HTTP ${response.status}`);
        }
        const compressed = await readWithProgress(response, (fraction) => {
          fractions.set(
            job.dir,
            Math.min(0.99, (doneWeight + weight * fraction) / job.weight),
          );
          emit(`Downloading ${job.dir}`);
        });
        const raw = await gunzip(compressed, part.file.path.endsWith(".gz"));
        if (part.file.uncompressedHash) {
          const actual = hex(await crypto.subtle.digest("SHA-256", raw));
          if (actual !== part.file.uncompressedHash.toLowerCase()) {
            throw new Error(`${part.part} checksum mismatch`);
          }
        }
        bytes += raw.byteLength;
        await cache.put(new Request(partUrl(job.dir, part.part)), new Response(raw));
        doneWeight += weight;
        fractions.set(job.dir, Math.min(0.99, doneWeight / job.weight));
        emit(`Downloading ${job.dir}`);
      }
      fractions.set(job.dir, 1);
      emit(`Downloading ${job.dir}`);
      packs[job.dir] = {
        bytes,
        parts: job.parts.map((part) => part.part),
        modelPath: job.entry.files.model?.path ?? "",
        at: Date.now(),
      };
      await persistPacks();
    } catch (error) {
      failures.push(`${job.dir}: ${error instanceof Error ? error.message : String(error)}`);
      await clearDirParts(job.dir).catch(() => undefined);
      fractions.set(job.dir, 1);
      emit(`Skipped ${job.dir}`);
    }
  });

  if (failures.length > 0) {
    throw new Error(
      `Could not download ${failures.length} pack${failures.length === 1 ? "" : "s"}: ${failures
        .slice(0, 3)
        .join("; ")}`,
    );
  }
  report(1, "Ready");
}

async function deleteBergamot(dirs: string[]): Promise<void> {
  const cache = await caches.open(BERGAMOT_CACHE);
  const packs = await getPacks();
  const keys = await cache.keys();
  for (const dir of dirs) {
    for (const key of keys) {
      if (key.url.includes(`/bergamot/${encodeURIComponent(dir)}/`)) await cache.delete(key);
    }
    delete packs[dir];
  }
  await setPacks(packs);
  bergamot.terminate();
}

/* ---------- Bergamot worker ---------- */

type WorkerReply = { id: number; result?: unknown; error?: { message?: string } };

class Bergamot {
  private worker: Worker | null = null;
  private sequence = 0;
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();
  private loaded = new Set<string>();
  private queue = new SerialQueue();

  private call<T>(name: string, ...args: unknown[]): Promise<T> {
    const worker = this.worker;
    if (!worker) return Promise.reject(new Error("The Bergamot worker is not running."));
    const id = ++this.sequence;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Bergamot ${name} timed out.`));
      }, 180_000);
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject, timer });
      worker.postMessage({ id, name, args });
    });
  }

  private onMessage(reply: WorkerReply) {
    const pending = this.pending.get(reply.id);
    if (!pending) return;
    this.pending.delete(reply.id);
    clearTimeout(pending.timer);
    if (reply.error) pending.reject(new Error(reply.error.message ?? "Bergamot worker error."));
    else pending.resolve(reply.result);
  }

  private failAll(error: Error) {
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(error);
      this.pending.delete(id);
    }
  }

  async ensure(): Promise<void> {
    if (this.worker) return;
    const worker = new Worker(chrome.runtime.getURL("bergamot/translator-worker.js"));
    this.worker = worker;
    worker.addEventListener("message", (event) => this.onMessage(event.data as WorkerReply));
    worker.addEventListener("error", (event) => {
      this.failAll(new Error(event.message || "The Bergamot worker crashed."));
      this.terminate();
    });
    await this.call("initialize", {});
  }

  private async buffers(dir: string, meta: PackMeta) {
    const cache = await caches.open(BERGAMOT_CACHE);
    const read = (part: string) => readPart(cache, dir, part);
    const model = await read("model");
    const shortlist = await read("shortlist");
    const vocabs = meta.parts.includes("vocab")
      ? [await read("vocab")]
      : [await read("srcVocab"), await read("trgVocab")];
    const config: Record<string, string> = {};
    if (meta.modelPath.endsWith("intgemm8.bin")) config["gemm-precision"] = "int8shiftAll";
    return { model, shortlist, vocabs, config };
  }

  async translate(pair: Pair, text: string): Promise<string> {
    return this.queue.run(async () => {
      const dirs = bergamotDirectionsFor(pair);
      if (dirs.length === 0) throw new Error("Choose two different languages.");
      const packs = await getPacks();
      const missing = dirs.filter((dir) => !packs[dir]);
      if (missing.length > 0) throw new PackNotDownloadedError("bergamot", missing);

      await this.ensure();
      let current = text;
      for (const dir of dirs) {
        if (!this.loaded.has(dir)) {
          const meta = packs[dir]!;
          const buffers = await this.buffers(dir, meta);
          const [from, to] = dir.split("-") as [string, string];
          await this.call("loadTranslationModel", { from, to }, buffers);
          this.loaded.add(dir);
        }
        const [from, to] = dir.split("-") as [string, string];
        const output = await this.call<{ target: { text: string } }[]>("translate", {
          models: [{ from, to }],
          // The worker destructures each entry, so strings are not accepted.
          texts: [{ text: current }],
        });
        current = output[0]?.target?.text ?? current;
      }
      return current;
    });
  }

  terminate() {
    this.failAll(new Error("The Bergamot worker was unloaded."));
    this.worker?.terminate();
    this.worker = null;
    this.loaded.clear();
  }
}

const bergamot = new Bergamot();

/* ---------- Transformers.js ---------- */

let webgpuProbe: Promise<boolean> | null = null;
let webgpuDisabled = false;

function disableWebgpu() {
  webgpuDisabled = true;
  webgpuProbe = Promise.resolve(false);
}

function hasWebgpu(): Promise<boolean> {
  if (webgpuDisabled) return Promise.resolve(false);
  webgpuProbe ??= (async () => {
    try {
      const gpu = (
        navigator as unknown as {
          gpu?: {
            requestAdapter(): Promise<{
              requestDevice?: () => Promise<{ destroy?: () => void }>;
            } | null>;
          };
        }
      ).gpu;
      if (!gpu) return false;
      const adapter = await gpu.requestAdapter();
      if (!adapter) return false;
      if (typeof adapter.requestDevice === "function") {
        const device = await adapter.requestDevice().catch(() => null);
        if (!device) return false;
        try {
          device.destroy?.();
        } catch {
          /* ignore a lost probe device */
        }
      }
      return true;
    } catch {
      return false;
    }
  })();
  return webgpuProbe;
}

// ORT can reject an adapter internally even when the awaited call is caught.
window.addEventListener("unhandledrejection", (event) => {
  const message = String(
    (event.reason as { message?: string } | undefined)?.message ?? event.reason ?? "",
  );
  if (/no available adapters|webgpu/i.test(message)) {
    disableWebgpu();
    event.preventDefault();
  }
});

async function tfCacheUrls(): Promise<string[]> {
  const cache = await caches.open(TF_CACHE);
  return (await cache.keys()).map((request) => request.url);
}

async function tfModelCached(model: NllbModel): Promise<boolean> {
  const urls = await tfCacheUrls();
  const id = TF_MODELS[model];
  const mine = urls.filter((url) => url.includes(id));
  return mine.some((url) => url.endsWith(".onnx")) && mine.some((url) => url.endsWith("config.json"));
}

type TranslateFn = (
  text: string,
  options: Record<string, unknown>,
) => Promise<{ translation_text?: string }[]>;
type Pipeline = TranslateFn & { dispose?: () => void };

let tfPipeline: Pipeline | null = null;
let tfPipelinePromise: Promise<Pipeline> | null = null;
let tfPipelineDevice: "webgpu" | "wasm" | null = null;
let tfWarmed = false;
let tfWarmPromise: Promise<void> | null = null;

function disposeTransformers() {
  tfPipeline?.dispose?.();
  tfPipeline = null;
  tfPipelinePromise = null;
  tfPipelineDevice = null;
  tfActiveModel = null;
  tfWarmed = false;
  tfWarmPromise = null;
}

/** Keep one NLLB pipeline in memory; the other model stays in the disk cache. */
async function ensurePipeline(model: NllbModel): Promise<Pipeline> {
  if (tfPipeline && tfActiveModel === model) return tfPipeline;
  if (tfPipelinePromise) {
    await tfPipelinePromise;
    if (tfPipeline && tfActiveModel === model) return tfPipeline;
  }
  if (tfPipeline) disposeTransformers();
  if (!tfPipelinePromise) {
    tfPipelinePromise = (async () => {
      const attempt = (kind: "webgpu" | "wasm") =>
        pipeline("translation", TF_MODELS[model], {
          device: kind,
          dtype: kind === "webgpu" && model === "600m" ? "q4f16" : "q8",
        }) as unknown as Promise<Pipeline>;
      let device: "webgpu" | "wasm" = (await hasWebgpu()) ? "webgpu" : "wasm";
      try {
        tfPipeline = await attempt(device);
      } catch (error) {
        if (device !== "webgpu") throw error;
        disableWebgpu();
        device = "wasm";
        tfPipeline = await attempt(device);
        void syncState({ downloaded: true, device: "wasm" }, model);
      }
      tfActiveModel = model;
      tfPipelineDevice = device;
      return tfPipeline;
    })().finally(() => {
      tfPipelinePromise = null;
    });
  }
  return tfPipelinePromise;
}

/** A one-sentence inference compiles kernels and allocates the decode state. */
async function runWarm(instance: Pipeline): Promise<void> {
  if (tfWarmed) return;
  await instance("hello", { src_lang: "eng_Latn", tgt_lang: "spa_Latn", max_new_tokens: 8 });
  tfWarmed = true;
}

async function warmTransformers(model: NllbModel): Promise<void> {
  if (tfWarmed && tfActiveModel === model) return;
  if (!(await tfModelCached(model))) return;
  if (tfWarmPromise) {
    await tfWarmPromise;
    if (tfWarmed && tfActiveModel === model) return;
  }
  if (!tfWarmPromise) {
    tfWarmPromise = (async () => {
      bergamot.terminate();
      env.allowRemoteModels = true;
      allowNetwork = false;
      try {
        const instance = await ensurePipeline(model);
        await runWarm(instance);
      } catch {
        /* the first real translation reports the failure */
      } finally {
        env.allowRemoteModels = false;
      }
    })().finally(() => {
      tfWarmPromise = null;
    });
  }
  return tfWarmPromise;
}

async function downloadModel(model: NllbModel, report: Progress): Promise<void> {
  if (await tfModelCached(model)) {
    await syncState(
      { downloaded: true, device: (await hasWebgpu()) ? "webgpu" : "wasm" },
      model,
    );
    report(1, "Ready");
    return;
  }
  disposeTransformers();
  bergamot.terminate();
  env.allowRemoteModels = true;
  allowNetwork = true;
  const files = new Map<string, { loaded: number; total: number }>();
  let device: "webgpu" | "wasm" = (await hasWebgpu()) ? "webgpu" : "wasm";
  const progress_callback = (event: {
    status?: string;
    file?: string;
    loaded?: number;
    total?: number;
  }) => {
    if (!event.file || !event.total) return;
    files.set(event.file, { loaded: Number(event.loaded) || 0, total: event.total });
    let loaded = 0;
    let total = 0;
    for (const entry of files.values()) {
      loaded += entry.loaded;
      total += entry.total;
    }
    if (total > 0) report(Math.min(0.99, loaded / total), `Downloading ${event.file}`);
  };

  const run = (kind: "webgpu" | "wasm") =>
    pipeline("translation", TF_MODELS[model], {
      device: kind,
      dtype: kind === "webgpu" && model === "600m" ? "q4f16" : "q8",
      progress_callback,
    }) as unknown as Promise<Pipeline>;

  let instance: Pipeline | null = null;
  try {
    try {
      instance = await run(device);
    } catch (error) {
      if (device !== "webgpu") throw error;
      disableWebgpu();
      device = "wasm";
      instance = await run("wasm");
    }
  } finally {
    allowNetwork = false;
    env.allowRemoteModels = false;
  }

  if (!instance) throw new Error("The model pipeline could not start.");
  if (!(await tfModelCached(model))) throw new Error("The model download did not finish.");

  // Keep the pipeline loaded and run one short inference now, not on the
  // first message the user actually wants translated.
  tfPipeline = instance;
  tfActiveModel = model;
  tfPipelineDevice = device;
  tfWarmed = false;
  const bytes = [...files.values()].reduce((sum, entry) => sum + entry.total, 0);
  await syncState({ downloaded: true, device, bytes: bytes || undefined }, model);
  report(0.99, "Warming up");
  await warmTransformers(model).catch(() => undefined);
  report(1, "Ready");
}

async function translateTransformers(pair: Pair, text: string, model: NllbModel): Promise<string> {
  if (!(await tfModelCached(model))) throw new PackNotDownloadedError("transformers");
  const from = floresCode(pair.from);
  const to = floresCode(pair.to);
  if (!from || !to) throw new Error(`NLLB has no code for ${pair.from} → ${pair.to}.`);
  bergamot.terminate();
  // Warm awaits the same pipeline promise, so a first message cannot race it.
  await warmTransformers(model);
  // Cached files only: the fetch guard rejects anything the cache cannot serve.
  env.allowRemoteModels = true;
  allowNetwork = false;
  try {
    const instance = await ensurePipeline(model);
    const output = await instance(text, { src_lang: from, tgt_lang: to, max_new_tokens: 512 });
    return output[0]?.translation_text ?? "";
  } catch (error) {
    if (!(await tfModelCached(model))) throw new PackNotDownloadedError("transformers");
    throw error;
  } finally {
    env.allowRemoteModels = false;
  }
}

async function deleteModel(): Promise<void> {
  disposeTransformers();
  await caches.delete(TF_CACHE);
  await storeSet({ [MODELS_KEY]: {} });
  await syncState({ downloaded: false, device: undefined, bytes: undefined }, DEFAULT_MODEL);
}

/* ---------- verification and status ---------- */

async function verifyAll(model: NllbModel): Promise<void> {
  const packs = await getPacks();
  const cache = await caches.open(BERGAMOT_CACHE);
  let changed = false;
  for (const [dir, meta] of Object.entries(packs)) {
    if (!(await verifyPack(cache, dir, meta))) {
      delete packs[dir];
      changed = true;
    }
  }
  if (changed) await storeSet({ [PACKS_KEY]: packs });
  const tfDownloaded = await tfModelCached(model);
  await syncState({ downloaded: tfDownloaded }, model);
}

/* ---------- message router ---------- */

function serialize(error: unknown) {
  if (error instanceof PackNotDownloadedError) {
    return { code: "pack-not-downloaded", message: error.message, dirs: error.dirs };
  }
  return { message: error instanceof Error ? error.message : String(error) };
}

async function handle(message: Record<string, unknown>): Promise<unknown> {
  const engine = message.engine as EngineKind | undefined;
  const model: NllbModel = message.model === "1.3b" ? "1.3b" : "600m";
  const id = typeof message.id === "number" ? message.id : 0;
  const report: Progress = (progress, stage) => {
    void chrome.runtime
      .sendMessage({ type: "ts:engine:progress", id, engine, progress, stage })
      .catch(() => undefined);
  };

  switch (message.type) {
    case "ts:engine:ping":
      return { ok: true };
    case "ts:engine:detect":
      return detectLocally(String(message.text ?? ""));
    case "ts:engine:translate": {
      const pair = message.pair as Pair;
      const text = String(message.text ?? "");
      if (engine === "transformers") return translateTransformers(pair, text, model);
      return bergamot.translate(pair, text);
    }
    case "ts:engine:download": {
      const engineKind = engine === "transformers" ? "transformers" : "bergamot";
      if (engineKind === "transformers") {
        await downloadModel(model, report);
        return { downloaded: true };
      }
      const dirs = Array.isArray(message.dirs) ? (message.dirs as string[]) : [];
      await downloadBergamot(dirs, report);
      return { dirs: Object.keys(await getPacks()) };
    }
    case "ts:engine:delete": {
      if (engine === "transformers") {
        await deleteModel();
        return { ok: true };
      }
      await deleteBergamot(Array.isArray(message.dirs) ? (message.dirs as string[]) : []);
      return { ok: true };
    }
    case "ts:engine:registry":
      await loadRegistry();
      return (await storeGet([DIRS_KEY]))[DIRS_KEY] ?? [];
    case "ts:engine:warm":
      await warmTransformers(model);
      return { warm: tfWarmed && tfActiveModel === model };
    case "ts:engine:model-status": {
      const downloaded = await tfModelCached(model);
      const device = downloaded
        ? tfActiveModel === model
          ? (tfPipelineDevice ?? undefined)
          : (await hasWebgpu())
            ? "webgpu"
            : "wasm"
        : undefined;
      return { downloaded, device };
    }
    case "ts:engine:status":
      await verifyAll(model);
      return {
        downloaded: await readState(),
        webgpu: await hasWebgpu(),
        device: tfPipelineDevice ?? ((await hasWebgpu()) ? "webgpu" : "wasm"),
      };
    case "ts:engine:webgpu":
      return { webgpu: await hasWebgpu() };
    case "ts:engine:unload": {
      const keep = message.keep as EngineKind | undefined;
      if (keep !== "bergamot") bergamot.terminate();
      if (keep !== "transformers") disposeTransformers();
      else if (tfActiveModel && tfActiveModel !== model) disposeTransformers();
      return { ok: true };
    }
    default:
      throw new Error(`Unknown engine request: ${String(message.type)}`);
  }
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, reply) => {
  const msg = message as Record<string, unknown>;
  if (!msg || msg.target !== "ts-offscreen") return false;
  void handle(msg).then(
    (value) => reply({ ok: true, value }),
    (error) => reply({ ok: false, error: serialize(error) }),
  );
  return true;
});

void verifyAll(DEFAULT_MODEL).catch(() => undefined);
