import { describe, expect, test } from "bun:test";
import { hasTranslation, tr } from "../../src/i18n";

describe("interface translations", () => {
  test("English is the source and placeholders interpolate", () => {
    expect(tr("en", "Download packs ({n})", { n: 2 })).toBe("Download packs (2)");
  });

  test("Batch 1 dictionaries translate dynamic labels", () => {
    expect(tr("id", "Download packs ({n})", { n: 2 })).toBe("Unduh paket (2)");
    expect(tr("ja", "Translations ready")).toBe("翻訳の準備完了");
    expect(tr("ar", "Interface language")).toBe("لغة الواجهة");
  });

  test("unknown keys and unknown placeholders fall back safely", () => {
    expect(tr("es", "A key that does not exist")).toBe("A key that does not exist");
    expect(tr("es", "Hello {name}", {})).toBe("Hello {name}");
  });

  test("English reports no dictionary entries", () => {
    expect(hasTranslation("en", "Download")).toBe(false);
    expect(hasTranslation("ko", "Download")).toBe(true);
  });
});
