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

describe("settings v5", () => {
  beforeEach(() => {
    for (const key of Object.keys(memory)) delete memory[key];
  });

  test("Transformers.js is the default", async () => {
    expect(DEFAULTS.engine).toBe("transformers");
    const loaded = await loadSettings();
    expect(loaded.version).toBe(5);
    expect(loaded.engine).toBe("transformers");
  });

  test("v3 data migrates to Transformers.js", async () => {
    Object.assign(memory, {
      version: 3,
      target: "id",
      autoTranslate: { mode: "only", countries: ["JP"] },
      showToolbar: false,
      onboarded: true,
    });
    const loaded = await loadSettings();
    expect(loaded.version).toBe(5);
    expect(loaded.engine).toBe("transformers");
    expect(loaded.target).toBe("id");
    expect(loaded.showToolbar).toBe(false);
  });

  test("a v4 Bergamot default migrates to Transformers.js", async () => {
    Object.assign(memory, { ...DEFAULTS, version: 4, engine: "bergamot" });
    expect((await loadSettings()).engine).toBe("transformers");
  });

  test("a v5 Bergamot choice is kept", async () => {
    Object.assign(memory, { ...DEFAULTS, version: 5, engine: "bergamot" });
    expect((await loadSettings()).engine).toBe("bergamot");
  });

  test("an unknown engine falls back to Transformers.js", async () => {
    Object.assign(memory, { ...DEFAULTS, engine: "chrome" });
    expect((await loadSettings()).engine).toBe("transformers");
  });

  test("an explicit choice is written back at version 5", async () => {
    Object.assign(memory, { ...DEFAULTS, engine: "transformers" });
    await saveSettings({ engine: "bergamot" });
    expect(memory.engine).toBe("bergamot");
    expect(memory.version).toBe(5);
  });
});
