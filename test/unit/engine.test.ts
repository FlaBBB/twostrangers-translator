import { afterAll, describe, expect, test } from "bun:test";
import { RealEngine } from "../../src/engine";

type FakeTranslator = {
  availability(o: unknown): Promise<string>;
  create(o: unknown): Promise<{ translate(t: string): Promise<string> }>;
};

function install(behaviour: { failOnce: boolean }) {
  const calls: string[] = [];
  (globalThis as unknown as { Translator?: FakeTranslator }).Translator = {
    async availability() {
      calls.push("availability");
      return "downloadable";
    },
    async create() {
      calls.push("create");
      if (behaviour.failOnce) {
        behaviour.failOnce = false;
        const error = new Error("Unable to create translator for the given source and target language.");
        error.name = "NotSupportedError";
        throw error;
      }
      return {
        async translate() {
          return "ok";
        },
      };
    },
  };
  return calls;
}

describe("real engine cold-pack behaviour", () => {
  test("availability runs before create", async () => {
    const calls = install({ failOnce: false });
    const engine = new RealEngine();
    expect(await engine.translate({ from: "ja", to: "en" }, "hi")).toBe("ok");
    expect(calls).toEqual(["availability", "create"]);
  });

  test("a NotSupportedError is retried once after another availability probe", async () => {
    const calls = install({ failOnce: true });
    const engine = new RealEngine();
    expect(await engine.translate({ from: "ja", to: "en" }, "hi")).toBe("ok");
    expect(calls).toEqual(["availability", "create", "availability", "create"]);
  });
});

afterAll(() => {
  delete (globalThis as unknown as { Translator?: FakeTranslator }).Translator;
});
