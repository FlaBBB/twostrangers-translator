import { describe, expect, test } from "bun:test";
import {
  normalizeUiLanguage,
  resolveUiLanguage,
  uiDirection,
} from "../../src/locale";

describe("UI locale", () => {
  test("normalizes unknown and explicit values", () => {
    expect(normalizeUiLanguage("auto")).toBe("auto");
    expect(normalizeUiLanguage("id")).toBe("id");
    expect(normalizeUiLanguage("fr")).toBe("auto");
    expect(normalizeUiLanguage(undefined)).toBe("auto");
  });

  test("maps browser locales to Batch 1", () => {
    expect(resolveUiLanguage("auto", ["en-US"])).toBe("en");
    expect(resolveUiLanguage("auto", ["id-ID"])).toBe("id");
    expect(resolveUiLanguage("auto", ["es-MX"])).toBe("es");
    expect(resolveUiLanguage("auto", ["pt-PT"])).toBe("pt-BR");
    expect(resolveUiLanguage("auto", ["ja-JP"])).toBe("ja");
    expect(resolveUiLanguage("auto", ["ko-KR"])).toBe("ko");
    expect(resolveUiLanguage("auto", ["zh-TW"])).toBe("zh-CN");
    expect(resolveUiLanguage("auto", ["ar-EG"])).toBe("ar");
    expect(resolveUiLanguage("auto", ["fr-FR"])).toBe("en");
  });

  test("manual choice wins over browser locale", () => {
    expect(resolveUiLanguage("ja", ["es-MX"])).toBe("ja");
  });

  test("Arabic is the RTL locale", () => {
    expect(uiDirection("ar")).toBe("rtl");
    expect(uiDirection("en")).toBe("ltr");
    expect(uiDirection("zh-CN")).toBe("ltr");
  });
});
