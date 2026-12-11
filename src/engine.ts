export type Pair = { from: string; to: string };
export type Detection = { lang: string; conf: number };
export type Availability = "available" | "downloadable" | "downloading" | "unavailable";

export interface Engine {
  detect(text: string): Promise<Detection | null>;
  availability(pair: Pair): Promise<Availability>;
  prepare(pair: Pair, onProgress?: (p: number) => void): Promise<void>;
  translate(pair: Pair, text: string): Promise<string>;
}

type DownloadMonitor = {
  addEventListener(type: "downloadprogress", fn: (e: { loaded: number }) => void): void;
};
type TranslatorInstance = {
  translate(t: string): Promise<string>;
  destroy?(): void;
};
type ApiPair = { sourceLanguage: string; targetLanguage: string };
type TranslatorCtor = {
  availability(o: ApiPair): Promise<Availability>;
  create(o: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (m: DownloadMonitor) => void;
  }): Promise<TranslatorInstance>;
};
type DetectorCtor = {
  create(o?: { monitor?: (m: DownloadMonitor) => void }): Promise<{
    detect(t: string): Promise<{ detectedLanguage: string; confidence: number }[]>;
  }>;
};
type AiGlobals = { Translator?: TranslatorCtor; LanguageDetector?: DetectorCtor };

// Chrome installs these on every Window world; the cast is the boundary.
const ai = globalThis as unknown as AiGlobals;

/** Chrome's API takes sourceLanguage/targetLanguage; our Pair is from/to. */
export function chromePair(pair: Pair): ApiPair {
  return { sourceLanguage: pair.from, targetLanguage: pair.to };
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

/** Cheap, deterministic script detection. Latin text returns null: it needs the model. */
export function scriptLanguage(text: string): Detection | null {
  for (const [re, lang] of SCRIPT_LANG) {
    if (re.test(text)) return { lang, conf: 0.98 };
  }
  return null;
}

class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();
  run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.tail.then(fn, fn);
    this.tail = next.catch(() => undefined);
    return next;
  }
}

export class RealEngine implements Engine {
  private detector: Promise<{ detect(t: string): Promise<{ detectedLanguage: string; confidence: number }[]> }> | null = null;
  private translators = new Map<string, Promise<TranslatorInstance>>();
  private queue = new SerialQueue();

  async detect(text: string): Promise<Detection | null> {
    const script = scriptLanguage(text);
    if (script) return script;
    if (!ai.LanguageDetector) return null;

    try {
      this.detector ??= ai.LanguageDetector.create();
      const detector = await this.detector;
      const top = (await detector.detect(text))[0];
      if (!top || top.confidence < 0.35) return null;
      return { lang: top.detectedLanguage, conf: top.confidence };
    } catch {
      this.detector = null;
      return null;
    }
  }

  async availability(pair: Pair): Promise<Availability> {
    if (!ai.Translator) return "unavailable";
    try {
      return await ai.Translator.availability(chromePair(pair));
    } catch {
      return "unavailable";
    }
  }

  async prepare(pair: Pair, onProgress?: (p: number) => void): Promise<void> {
    await this.translator(pair, onProgress);
  }

  async translate(pair: Pair, text: string): Promise<string> {
    return this.queue.run(async () => (await this.translator(pair)).translate(text));
  }

  private translator(pair: Pair, onProgress?: (p: number) => void) {
    const key = `${pair.from}>${pair.to}`;
    const existing = this.translators.get(key);
    if (existing) return existing;

    const api = ai.Translator;
    if (!api) return Promise.reject(new Error("Translator unavailable"));

    const { promise: deadline, reject } = Promise.withResolvers<never>();
    const timer = setTimeout(() => reject(new Error("Translator.create timed out")), 90_000);

    const created = (async () => {
      const apiPair = chromePair(pair);
      // A cold pack needs availability() first; create() alone throws
      // NotSupportedError. Verified against Chrome 151 on the live origin.
      await api.availability(apiPair);
      const make = () =>
        api.create({
          ...apiPair,
          monitor(m) {
            m.addEventListener("downloadprogress", (e) => onProgress?.(e.loaded));
          },
        });
      try {
        return await make();
      } catch (error) {
        if ((error as Error)?.name !== "NotSupportedError") throw error;
        await api.availability(apiPair);
        return await make();
      }
    })();

    const guarded = Promise.race([created, deadline])
      .finally(() => clearTimeout(timer))
      .catch((error) => {
        this.translators.delete(key);
        throw error;
      });

    this.translators.set(key, guarded);
    return guarded;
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
};

export class FakeEngine implements Engine {
  private config: FakeConfig;
  private prepared = new Set<string>();
  constructor() {
    try {
      this.config = JSON.parse(localStorage.getItem("ts:fake") ?? "{}") as FakeConfig;
    } catch {
      this.config = {};
    }
  }

  async detect(text: string): Promise<Detection | null> {
    const overridden = this.config.detect?.[text];
    if (overridden) return { lang: overridden, conf: 0.99 };
    const script = scriptLanguage(text);
    if (script) return script;
    if (/[a-z]/i.test(text)) return { lang: "en", conf: 0.99 };
    return null;
  }

  async availability(pair: Pair): Promise<Availability> {
    if (!this.config.downloadable) return "available";
    return this.prepared.has(`${pair.from}>${pair.to}`) ? "available" : "downloadable";
  }

  async prepare(pair: Pair, onProgress?: (p: number) => void): Promise<void> {
    if (!this.config.downloadable) return;
    for (const step of [0.2, 0.55, 0.9, 1]) {
      const { promise, resolve } = Promise.withResolvers<void>();
      setTimeout(resolve, 15);
      await promise;
      onProgress?.(step);
    }
    this.prepared.add(`${pair.from}>${pair.to}`);
  }

  async translate(pair: Pair, text: string): Promise<string> {
    const { promise, resolve } = Promise.withResolvers<void>();
    setTimeout(resolve, this.config.delayMs ?? 5);
    await promise;
    if (this.config.fail) throw new Error("fake failure");
    return this.config.translate?.[text] ?? `[${pair.to}] ${text}`;
  }
}

/** Test mode is a page-local flag, so E2E can swap engines without touching the extension. */
export function createEngine(): Engine {
  try {
    return localStorage.getItem("ts:fake") !== null ? new FakeEngine() : new RealEngine();
  } catch {
    return new RealEngine();
  }
}
