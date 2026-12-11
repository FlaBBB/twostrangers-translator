import { beforeEach, describe, expect, test } from "bun:test";
import { FakeEngine, PackNotDownloadedError, scriptLanguage } from "../../src/engine";

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

function fake(config: Record<string, unknown>) {
  store.set("ts:fake", JSON.stringify(config));
  return new FakeEngine();
}

describe("script detection", () => {
  test("distinct scripts are detected without a model", () => {
    expect(scriptLanguage("こんにちは")?.lang).toBe("ja");
    expect(scriptLanguage("Привет")?.lang).toBe("ru");
    expect(scriptLanguage("مرحبا")?.lang).toBe("ar");
    expect(scriptLanguage("hello")).toBeNull();
  });
});

describe("mandatory pre-download gate", () => {
  beforeEach(() => store.clear());

  test("Bergamot refuses to translate before its pack is downloaded", async () => {
    const engine = fake({ notDownloaded: true });
    expect(await engine.availability({ from: "ja", to: "en" })).toBe("downloadable");
    await expect(engine.translate({ from: "ja", to: "en" }, "こんにちは")).rejects.toBeInstanceOf(
      PackNotDownloadedError,
    );
  });

  test("an explicit download unlocks translation", async () => {
    const engine = fake({ notDownloaded: true });
    const progress: number[] = [];
    await engine.prepare({ from: "ja", to: "en" }, (value) => progress.push(value));
    expect(await engine.availability({ from: "ja", to: "en" })).toBe("available");
    expect(await engine.translate({ from: "ja", to: "en" }, "こんにちは")).toBe("[en] こんにちは");
    expect(progress.at(-1)).toBe(1);
  });

  test("pivoted pairs need both directions", async () => {
    const engine = fake({ notDownloaded: true });
    expect(await engine.availability({ from: "ja", to: "id" })).toBe("downloadable");
    await engine.downloadDirs(["ja-en"]);
    expect(await engine.availability({ from: "ja", to: "id" })).toBe("downloadable");
    await engine.downloadDirs(["en-id"]);
    expect(await engine.availability({ from: "ja", to: "id" })).toBe("available");
  });

  test("Transformers.js checks its universal model", async () => {
    const engine = fake({ engine: "transformers", downloadable: true });
    expect(await engine.availability({ from: "ja", to: "id" })).toBe("downloadable");
    await engine.downloadModel();
    expect(await engine.availability({ from: "ja", to: "id" })).toBe("available");
  });

  test("the 600M and 1.3B gates are independent", async () => {
    const engine = fake({ engine: "transformers", downloadable: true });
    await engine.downloadModel();
    expect(await engine.availability({ from: "ja", to: "en" })).toBe("available");
    engine.setModel("1.3b");
    expect(await engine.availability({ from: "ja", to: "en" })).toBe("downloadable");
    await engine.downloadModel();
    expect(await engine.availability({ from: "ja", to: "en" })).toBe("available");
    engine.setModel("600m");
    expect(await engine.availability({ from: "ja", to: "en" })).toBe("available");
  });

  test("an available engine translates without a download", async () => {
    const engine = fake({ translate: { hi: "hello" } });
    expect(await engine.availability({ from: "en", to: "id" })).toBe("available");
    expect(await engine.translate({ from: "en", to: "id" }, "hi")).toBe("hello");
  });
});
