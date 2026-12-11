import { describe, expect, test } from "bun:test";
import { autoAllows, configHits, decide, initialMode, type AutoConfig } from "../../src/gate";
import { countriesForLanguage } from "../../src/languages";

const always: AutoConfig = { mode: "always", countries: [] };

const base = {
  config: always,
  override: "auto" as const,
  lang: "ja",
  target: "id",
  country: "JP",
  supported: true,
};

describe("language → country expansion", () => {
  test("English covers its main countries, not Japan", () => {
    const countries = countriesForLanguage("en");
    for (const code of ["US", "GB", "AU", "CA", "NZ"]) {
      expect(countries, code).toContain(code);
    }
    expect(countries).not.toContain("JP");
  });

  test("Japanese maps to Japan only", () => {
    expect(countriesForLanguage("ja")).toEqual(["JP"]);
  });

  test("unknown languages expand to nothing", () => {
    expect(countriesForLanguage("ne")).toEqual([]);
  });
});

describe("country rules", () => {
  test("matches the stored country", () => {
    const config: AutoConfig = { mode: "only", countries: ["JP"] };
    expect(configHits(config, "JP")).toBe(true);
    expect(configHits(config, "KR")).toBe(false);
  });

  test("is case-insensitive", () => {
    expect(configHits({ mode: "only", countries: ["JP"] }, "jp")).toBe(true);
  });

  test("does not match without a country", () => {
    expect(configHits({ mode: "only", countries: ["JP"] }, null)).toBe(false);
  });
});

describe("auto modes", () => {
  test("always allows everyone", () => {
    expect(autoAllows(always, "JP")).toBe(true);
    expect(autoAllows(always, null)).toBe(true);
  });

  test("only translates for listed countries", () => {
    const config: AutoConfig = { mode: "only", countries: ["JP"] };
    expect(autoAllows(config, "JP")).toBe(true);
    expect(autoAllows(config, "KR")).toBe(false);
  });

  test("only with an empty list translates nothing", () => {
    expect(autoAllows({ mode: "only", countries: [] }, "JP")).toBe(false);
  });

  test("except excludes listed countries", () => {
    const config: AutoConfig = { mode: "except", countries: ["KR"] };
    expect(autoAllows(config, "KR")).toBe(false);
    expect(autoAllows(config, "JP")).toBe(true);
  });

  test("except with an empty list allows everything", () => {
    expect(autoAllows({ mode: "except", countries: [] }, "KR")).toBe(true);
  });
});

describe("session start policy", () => {
  const args = { config: always, country: "JP", lang: "ja", target: "en", supported: true };

  test("a foreign country starts on", () => {
    expect(initialMode(args)).toBe("on");
  });

  test("a blacklisted country starts off", () => {
    expect(
      initialMode({
        ...args,
        config: { mode: "except", countries: ["ID"] },
        country: "ID",
        lang: "id",
        supported: true,
      }),
    ).toBe("off");
  });

  test("an English-speaking country with an English target starts off", () => {
    expect(initialMode({ ...args, country: "US", lang: "en", supported: false })).toBe("off");
  });

  test("unknown country follows the mode", () => {
    expect(initialMode({ ...args, country: null, lang: null, supported: false })).toBe("on");
    expect(
      initialMode({
        ...args,
        config: { mode: "only", countries: ["JP"] },
        country: null,
        lang: null,
        supported: false,
      }),
    ).toBe("off");
  });
});

describe("decide", () => {
  test("skips when the source equals the target", () => {
    expect(decide({ ...base, lang: "id", target: "id" }).translate).toBe(false);
  });

  test("same language is reported as such even without a pair", () => {
    expect(decide({ ...base, lang: "en", target: "en", supported: false })).toEqual({
      translate: false,
      reason: "same-language",
    });
  });

  test("zh and zh-Hant are distinct pairs", () => {
    expect(decide({ ...base, lang: "zh", target: "zh-Hant", supported: true }).translate).toBe(true);
  });

  test("override on forces translation past the config", () => {
    const config: AutoConfig = { mode: "only", countries: [] };
    expect(decide({ ...base, config, override: "on" }).translate).toBe(true);
  });

  test("override off suppresses an allowed country", () => {
    expect(decide({ ...base, override: "off" }).translate).toBe(false);
  });

  test("unsupported wins over the override", () => {
    expect(decide({ ...base, override: "on", supported: false })).toEqual({
      translate: false,
      reason: "unsupported",
    });
  });

  test("unknown language is not translated", () => {
    expect(decide({ ...base, lang: null })).toEqual({ translate: false, reason: "no-language" });
  });

  test("reason distinguishes config from override", () => {
    const config: AutoConfig = { mode: "except", countries: ["JP"] };
    expect(decide({ ...base, config })).toEqual({ translate: false, reason: "not-auto" });
    expect(decide({ ...base, override: "off" })).toEqual({ translate: false, reason: "override-off" });
    expect(decide({ ...base })).toEqual({ translate: true, reason: "auto" });
    expect(decide({ ...base, config: { mode: "only", countries: [] }, override: "on" })).toEqual({
      translate: true,
      reason: "forced",
    });
  });
});
