import { describe, expect, test } from "bun:test";
import { detectLocally } from "../../src/detector";

describe("local language detector", () => {
  test("labels common Latin phrases", () => {
    expect(detectLocally("Hola, cómo te llamas?")?.lang).toBe("es");
    expect(detectLocally("Hello, how are you?")?.lang).toBe("en");
    expect(detectLocally("Bonjour, comment ça va ?")?.lang).toBe("fr");
  });

  test("script detection wins for non-Latin text", () => {
    expect(detectLocally("こんにちは")?.lang).toBe("ja");
    expect(detectLocally("Привет, как дела?")?.lang).toBe("ru");
    expect(detectLocally("مرحبا كيف حالك")?.lang).toBe("ar");
  });

  test("short noise is not a language", () => {
    expect(detectLocally("ok")).toBeNull();
    expect(detectLocally("haha")).toBeNull();
  });

  test("the subset keeps unsupported languages out", () => {
    // Nepali is outside the 39-language subset; Devanagari is claimed by hi.
    const result = detectLocally("नमस्ते");
    expect(result === null || result.lang !== "ne").toBe(true);
  });
});
