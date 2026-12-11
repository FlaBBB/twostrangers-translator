import { describe, expect, test } from "bun:test";
import { detectLocally } from "../../src/detector";

describe("local language detector", () => {
  test("labels common Latin phrases", () => {
    expect(detectLocally("Hola, cómo te llamas?")?.lang).toBe("es");
    expect(detectLocally("Hello, how are you?")?.lang).toBe("en");
    expect(detectLocally("Bonjour, comment ça va ?")?.lang).toBe("fr");
  });

  test("labels short multi-word and accented chat messages", () => {
    expect(detectLocally("como estas")?.lang).toBe("es");
    expect(detectLocally("qué tal")?.lang).toBe("es");
    expect(detectLocally("buenos dias")?.lang).toBe("es");
    expect(detectLocally("ça va")?.lang).toBe("fr");
    expect(detectLocally("bonjour")?.lang).toBe("fr");
    expect(detectLocally("tudo bem")?.lang).toBe("pt");
  });

  test("uses session country and peerLang hints without catching English noise", () => {
    expect(detectLocally("hola", { country: "PY", target: "en" })?.lang).toBe("es");
    expect(detectLocally("GUARANI", { country: "PY", peerLang: "es", target: "en" })?.lang).toBe("es");
    expect(detectLocally("apa kabar", { country: "ID", target: "en" })?.lang).toBe("id");
    expect(detectLocally("Hiiii", { country: "PY", target: "en" })).toBeNull();
    expect(detectLocally("Yyyyy", { country: "PY", target: "en" })).toBeNull();
    expect(detectLocally("hello", { country: "PY", target: "en" })).toBeNull();
    expect(detectLocally("what", { country: "PY", target: "en" })?.lang).toBe("en");
  });

  test("script detection distinguishes Cyrillic and Chinese variants", () => {
    expect(detectLocally("こんにちは")?.lang).toBe("ja");
    expect(detectLocally("Привет, как дела?")?.lang).toBe("ru");
    expect(detectLocally("Привіт, як справи?")?.lang).toBe("uk");
    expect(detectLocally("Здравей, как си?")?.lang).toBe("bg");
    expect(detectLocally("مرحبا كيف حالك")?.lang).toBe("ar");
    expect(detectLocally("你好", { country: "TW" })?.lang).toBe("zh-Hant");
  });

  test("ignores URLs and handles when detecting", () => {
    expect(
      detectLocally("mira esto por favor https://example.com/some/very/long/english/slug")?.lang,
    ).toBe("es");
  });

  test("short noise is not a language", () => {
    expect(detectLocally("ok")).toBeNull();
    expect(detectLocally("haha")).toBeNull();
    expect(detectLocally("lol")).toBeNull();
  });

  test("the subset keeps unsupported languages out", () => {
    // Nepali is outside the 39-language subset; Devanagari is claimed by hi.
    const result = detectLocally("नमस्ते");
    expect(result === null || result.lang !== "ne").toBe(true);
  });
});
