import { beforeEach, describe, expect, test } from "bun:test";
import { DEFAULTS, loadSettings, saveSettings } from "../../src/settings";

const memory: Record<string, unknown> = {};

(globalThis as unknown as { chrome: unknown }).chrome = {
  storage: {
    sync: {
      async get(defaults: Record<string, unknown>) {
        return { ...defaults, ...memory };
      },
      async set(value: Record<string, unknown>) {
        Object.assign(memory, value);
      },
    },
    local: { async get() { return {}; }, async set() {} },
  },
};

describe("settings v7", () => {
  beforeEach(() => {
    for (const key of Object.keys(memory)) delete memory[key];
  });

  test("Transformers.js and 600M are the defaults", async () => {
    expect(DEFAULTS.engine).toBe("transformers");
    expect(DEFAULTS.model).toBe("600m");
    const loaded = await loadSettings();
    expect(loaded.version).toBe(7);
    expect(loaded.engine).toBe("transformers");
    expect(loaded.model).toBe("600m");
    expect(loaded.uiLanguage).toBe("auto");
  });

  test("unset target picks up navigator.language", async () => {
    const prev = globalThis.navigator;
    Object.defineProperty(globalThis, "navigator", { value: { language: "es-PY" }, configurable: true });
    try {
      expect((await loadSettings()).target).toBe("es");
    } finally {
      Object.defineProperty(globalThis, "navigator", { value: prev, configurable: true });
    }
  });

  test("v3 data migrates to Transformers.js and 600M", async () => {
    Object.assign(memory, {
      version: 3,
      target: "id",
      autoTranslate: { mode: "only", countries: ["JP"] },
      showToolbar: false,
      onboarded: true,
    });
    const loaded = await loadSettings();
    expect(loaded.version).toBe(7);
    expect(loaded.engine).toBe("transformers");
    expect(loaded.model).toBe("600m");
    expect(loaded.uiLanguage).toBe("auto");
    expect(loaded.target).toBe("id");
    expect(loaded.showToolbar).toBe(false);
  });

  test("a v4 Bergamot default migrates to Transformers.js", async () => {
    Object.assign(memory, { ...DEFAULTS, version: 4, engine: "bergamot", model: undefined });
    const loaded = await loadSettings();
    expect(loaded.engine).toBe("transformers");
    expect(loaded.model).toBe("600m");
  });

  test("a v5 Bergamot choice is kept", async () => {
    Object.assign(memory, { ...DEFAULTS, version: 5, engine: "bergamot" });
    expect((await loadSettings()).engine).toBe("bergamot");
  });

  test("an explicit 1.3B choice is kept", async () => {
    Object.assign(memory, { ...DEFAULTS, model: "1.3b" });
    expect((await loadSettings()).model).toBe("1.3b");
  });

  test("an unknown model falls back to 600M", async () => {
    Object.assign(memory, { ...DEFAULTS, model: "3.3b" });
    expect((await loadSettings()).model).toBe("600m");
  });

  test("an unknown engine falls back to Transformers.js", async () => {
    Object.assign(memory, { ...DEFAULTS, engine: "chrome" });
    expect((await loadSettings()).engine).toBe("transformers");
  });

  test("an explicit choice is written back at version 7", async () => {
    Object.assign(memory, { ...DEFAULTS, engine: "transformers", model: "600m" });
    await saveSettings({ engine: "bergamot", model: "1.3b", uiLanguage: "id" });
    expect(memory.engine).toBe("bergamot");
    expect(memory.model).toBe("1.3b");
    expect(memory.uiLanguage).toBe("id");
    expect(memory.version).toBe(7);
  });

  test("v6 settings gain auto UI language without losing their choices", async () => {
    Object.assign(memory, { ...DEFAULTS, version: 6, uiLanguage: undefined, target: "ja" });
    const loaded = await loadSettings();
    expect(loaded.version).toBe(7);
    expect(loaded.uiLanguage).toBe("auto");
    expect(loaded.target).toBe("ja");
  });

  test("an explicit UI language is kept; an invalid one becomes auto", async () => {
    Object.assign(memory, { ...DEFAULTS, uiLanguage: "ja" });
    expect((await loadSettings()).uiLanguage).toBe("ja");
    Object.assign(memory, { ...DEFAULTS, uiLanguage: "fr" });
    expect((await loadSettings()).uiLanguage).toBe("auto");
  });
});
