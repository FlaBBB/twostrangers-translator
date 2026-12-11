import { describe, expect, test } from "bun:test";
import {
  EMPTY_DOWNLOADED,
  formatBytes,
  isEngineReadyForTarget,
  parseDownloadedState,
  parseTfModelStates,
  stateForModel,
} from "../../src/readiness";

describe("download state", () => {
  test("sanitizes arbitrary storage values", () => {
    expect(parseDownloadedState(null)).toEqual(EMPTY_DOWNLOADED);
    expect(
      parseDownloadedState({
        bergamot: { dirs: ["ja-en", 7] },
        transformers: { downloaded: "yes", device: "gpu" },
      }),
    ).toEqual({ bergamot: { dirs: ["ja-en"], bytes: undefined }, transformers: { downloaded: false, device: undefined, bytes: undefined } });
  });

  test("knows when a target has no usable pack", () => {
    const empty = EMPTY_DOWNLOADED;
    expect(isEngineReadyForTarget("bergamot", "en", empty)).toBe(false);
    expect(isEngineReadyForTarget("bergamot", "en", parseDownloadedState({ bergamot: { dirs: ["ja-en"] } }))).toBe(true);
    expect(isEngineReadyForTarget("bergamot", "id", parseDownloadedState({ bergamot: { dirs: ["ja-en"] } }))).toBe(false);
    expect(isEngineReadyForTarget("bergamot", "id", parseDownloadedState({ bergamot: { dirs: ["en-id"] } }))).toBe(true);
    expect(
      isEngineReadyForTarget("bergamot", "zh-Hant", parseDownloadedState({ bergamot: { dirs: ["en-zh_hant"] } })),
    ).toBe(true);
  });

  test("Transformers.js readiness follows the selected model", () => {
    const models = parseTfModelStates({ "1.3b": { downloaded: true, device: "webgpu" } });
    expect(
      isEngineReadyForTarget(
        "transformers",
        "ja",
        { ...EMPTY_DOWNLOADED, transformers: stateForModel(models, "1.3b", { downloaded: false }) },
      ),
    ).toBe(true);
    expect(
      isEngineReadyForTarget(
        "transformers",
        "ja",
        { ...EMPTY_DOWNLOADED, transformers: stateForModel(models, "600m", { downloaded: true }) },
      ),
    ).toBe(false);
  });

  test("legacy top-level state only describes 600M", () => {
    expect(stateForModel({}, "600m", { downloaded: true })).toEqual({ downloaded: true });
    expect(stateForModel({}, "1.3b", { downloaded: true })).toEqual({ downloaded: false });
  });

  test("byte formatting stays readable", () => {
    expect(formatBytes(0)).toBe("0 MB");
    expect(formatBytes(43_977_787)).toBe("44.0 MB");
    expect(formatBytes(650_000_000)).toBe("650 MB");
  });
});
