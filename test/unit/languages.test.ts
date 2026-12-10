import { describe, expect, test } from "bun:test";
import {
  LANGUAGES,
  SUPPORTED,
  baseLang,
  countryName,
  flagOf,
  isSupported,
  langsForCountry,
  replyTargetFor,
  sameLang,
} from "../../src/languages";

describe("language table", () => {
  test("has 39 entries, as Chrome supports", () => {
    expect(Object.keys(LANGUAGES)).toHaveLength(39);
    expect(SUPPORTED.size).toBe(39);
  });

  test("every entry has a native name, English name and countries", () => {
    for (const [code, meta] of Object.entries(LANGUAGES)) {
      expect(meta.native.length, code).toBeGreaterThan(0);
      expect(meta.en.length, code).toBeGreaterThan(0);
      expect(meta.countries.length, code).toBeGreaterThan(0);
      for (const country of meta.countries) expect(country, code).toMatch(/^[A-Z]{2}$/);
    }
  });

  test("zh-Hant is a separate variant", () => {
    expect(LANGUAGES["zh"]).toBeDefined();
    expect(LANGUAGES["zh-Hant"]).toBeDefined();
    expect(isSupported("zh-Hant")).toBe(true);
  });

  test("unknown languages are unsupported", () => {
    expect(isSupported("ne")).toBe(false);
    expect(isSupported("ur")).toBe(false);
  });
});

describe("matching helpers", () => {
  test("baseLang collapses variants", () => {
    expect(baseLang("zh-Hant")).toBe("zh");
    expect(baseLang("pt-BR")).toBe("pt");
    expect(baseLang("JA")).toBe("ja");
  });

  test("sameLang keeps Chinese scripts apart", () => {
    expect(sameLang("ja", "ja")).toBe(true);
    expect(sameLang("pt", "pt-BR")).toBe(true);
    expect(sameLang("zh", "zh-Hant")).toBe(false);
  });

  test("flags and names resolve", () => {
    expect(flagOf("JP")).toBe("🇯🇵");
    expect(countryName("JP")).toBe("Japan");
  });

  test("country to language and back", () => {
    expect(langsForCountry("JP")).toEqual(["ja"]);
    expect(replyTargetFor("JP", "en")).toBe("ja");
    expect(replyTargetFor(null, "en")).toBe("en");
  });
});
