import { describe, expect, test } from "bun:test";
import {
  LANGUAGES,
  SUPPORTED,
  baseLang,
  bergamotBothDirectionsFor,
  bergamotDirectionsFor,
  bergamotTag,
  countryName,
  flagOf,
  floresCode,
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
    expect(langsForCountry("PY")).toContain("es");
    expect(replyTargetFor("JP", "en")).toBe("ja");
    expect(replyTargetFor("PY", "ja", "en")).toBe("es");
    expect(replyTargetFor("CA", "en", "en")).toBe("fr");
    expect(replyTargetFor("CA", "fr", "en")).toBe("fr");
    expect(replyTargetFor(null, "en")).toBe("en");
  });
});


describe("FLORES-200 mapping", () => {
  test("every supported language has a code", () => {
    for (const tag of Object.keys(LANGUAGES)) {
      expect(floresCode(tag), tag).toMatch(/^[a-z]{3}_[A-Z][a-z]{3}$/);
    }
  });

  test("known codes are exact", () => {
    expect(floresCode("en")).toBe("eng_Latn");
    expect(floresCode("ja")).toBe("jpn_Jpan");
    expect(floresCode("id")).toBe("ind_Latn");
    expect(floresCode("zh")).toBe("zho_Hans");
    expect(floresCode("zh-Hant")).toBe("zho_Hant");
    expect(floresCode("no")).toBe("nob_Latn");
    expect(floresCode("he")).toBe("heb_Hebr");
  });

  test("codes are unique", () => {
    const codes = Object.keys(LANGUAGES).map((tag) => floresCode(tag));
    expect(new Set(codes).size).toBe(codes.length);
  });

  test("unsupported tags return null", () => {
    expect(floresCode("ne")).toBeNull();
  });
});

describe("Bergamot directions", () => {
  test("English on either side needs one pack", () => {
    expect(bergamotDirectionsFor({ from: "ja", to: "en" })).toEqual(["ja-en"]);
    expect(bergamotDirectionsFor({ from: "en", to: "ja" })).toEqual(["en-ja"]);
  });

  test("other pairs pivot through English", () => {
    expect(bergamotDirectionsFor({ from: "ja", to: "id" })).toEqual(["ja-en", "en-id"]);
  });

  test("traditional Chinese uses Bergamot's tag", () => {
    expect(bergamotTag("zh-Hant")).toBe("zh_hant");
    expect(bergamotDirectionsFor({ from: "zh-Hant", to: "ja" })).toEqual(["zh_hant-en", "en-ja"]);
  });

  test("identical languages need nothing", () => {
    expect(bergamotDirectionsFor({ from: "en", to: "en" })).toEqual([]);
  });
});


describe("Bergamot two-way packs", () => {
  test("a pair downloads both directions", () => {
    expect(bergamotBothDirectionsFor({ from: "ja", to: "en" })).toEqual(["ja-en", "en-ja"]);
    expect(bergamotBothDirectionsFor({ from: "ja", to: "id" })).toEqual([
      "ja-en",
      "en-id",
      "id-en",
      "en-ja",
    ]);
  });
});
