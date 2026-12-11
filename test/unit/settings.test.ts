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

describe("settings v4", () => {
  beforeEach(() => {
    for (const key of Object.keys(memory)) delete memory[key];
  });

  test("v3 data migrates to Bergamot", async () => {
    Object.assign(memory, {
      version: 3,
      target: "id",
      autoTranslate: { mode: "only", countries: ["JP"] },
      showToolbar: false,
      onboarded: true,
    });
    const loaded = await loadSettings();
    expect(loaded.version).toBe(4);
    expect(loaded.engine).toBe("bergamot");
    expect(loaded.target).toBe("id");
    expect(loaded.showToolbar).toBe(false);
  });

  test("an unknown engine falls back to Bergamot", async () => {
    Object.assign(memory, { ...DEFAULTS, engine: "chrome" });
    expect((await loadSettings()).engine).toBe("bergamot");
  });

  test("Transformers.js is preserved and written back", async () => {
    Object.assign(memory, { ...DEFAULTS, engine: "transformers" });
    expect((await loadSettings()).engine).toBe("transformers");
    await saveSettings({ engine: "bergamot" });
    expect(memory.engine).toBe("bergamot");
    expect(memory.version).toBe(4);
  });
});
