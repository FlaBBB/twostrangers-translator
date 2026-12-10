import { describe, expect, test } from "bun:test";
import { autoAllows, decide, type AutoPolicy } from "../../src/gate";

const always: AutoPolicy = { mode: "always", entries: [] };

const base = {
  policy: always,
  override: "auto" as const,
  lang: "ja",
  target: "id",
  country: "JP",
  supported: true,
};

describe("auto policy", () => {
  test("always allows everyone", () => {
    expect(autoAllows(always, "ja", "JP")).toBe(true);
    expect(autoAllows(always, "en", null)).toBe(true);
  });

  test("only translates when an entry matches", () => {
    const only: AutoPolicy = { mode: "only", entries: [{ v: "ja", u: "language" }] };
    expect(autoAllows(only, "ja", "JP")).toBe(true);
    expect(autoAllows(only, "ko", "KR")).toBe(false);
  });

  test("only with an empty list translates nothing", () => {
    expect(autoAllows({ mode: "only", entries: [] }, "ja", "JP")).toBe(false);
  });

  test("except excludes a country", () => {
    const except: AutoPolicy = { mode: "except", entries: [{ v: "JP", u: "country" }] };
    expect(autoAllows(except, "ja", "JP")).toBe(false);
    expect(autoAllows(except, "ja", "BR")).toBe(true);
  });

  test("country entries are case-insensitive", () => {
    const except: AutoPolicy = { mode: "except", entries: [{ v: "jp", u: "country" }] };
    expect(autoAllows(except, "ja", "JP")).toBe(false);
  });

  test("zh variants collapse for rules but not for pairs", () => {
    const only: AutoPolicy = { mode: "only", entries: [{ v: "zh", u: "language" }] };
    expect(autoAllows(only, "zh-Hant", "TW")).toBe(true);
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

  test("override on forces translation past the policy", () => {
    const only: AutoPolicy = { mode: "only", entries: [] };
    expect(decide({ ...base, policy: only, override: "on" }).translate).toBe(true);
  });

  test("override off suppresses an allowed language", () => {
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

  test("reason distinguishes policy from override", () => {
    const except: AutoPolicy = { mode: "except", entries: [{ v: "JP", u: "country" }] };
    expect(decide({ ...base, policy: except })).toEqual({ translate: false, reason: "not-auto" });
    expect(decide({ ...base, override: "off" })).toEqual({ translate: false, reason: "override-off" });
    expect(decide({ ...base })).toEqual({ translate: true, reason: "auto" });
    expect(decide({ ...base, policy: { mode: "only", entries: [] }, override: "on" })).toEqual({
      translate: true,
      reason: "forced",
    });
  });
});
