import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const DIST = join(import.meta.dir, "../../dist");
const manifest = JSON.parse(readFileSync(join(DIST, "manifest.json"), "utf8"));
const read = (file: string) => readFileSync(join(DIST, file), "utf8");

describe("shipped manifest", () => {
  test("is MV3 and works on Chromium 111+", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(Number(manifest.minimum_chrome_version)).toBe(111);
  });

  test("requests storage, offscreen, and only the download origins", () => {
    expect(manifest.permissions).toEqual(["storage", "offscreen"]);
    expect(manifest.host_permissions).toEqual([
      "https://twostrangers.pages.dev/*",
      "https://storage.googleapis.com/*",
      "https://huggingface.co/*",
      "https://*.hf.co/*",
    ]);
  });

  test("allows WASM but no remote code", () => {
    expect(manifest.content_security_policy).toEqual({
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    });
  });

  test("content scripts are scoped to the one origin", () => {
    expect(manifest.content_scripts).toHaveLength(2);
    const [injected, isolated] = manifest.content_scripts;
    expect(injected).toMatchObject({
      matches: ["https://twostrangers.pages.dev/*"],
      js: ["injected.js"],
      run_at: "document_start",
      world: "MAIN",
    });
    expect(isolated).toMatchObject({
      matches: ["https://twostrangers.pages.dev/*"],
      js: ["content.js"],
      run_at: "document_idle",
    });
  });

  test("every referenced file exists", () => {
    const referenced = [
      manifest.background.service_worker,
      manifest.options_ui.page,
      "offscreen.html",
      "offscreen.js",
      ...Object.values(manifest.icons),
      ...manifest.content_scripts.flatMap((script: { js: string[] }) => script.js),
    ];
    for (const file of referenced) expect(existsSync(join(DIST, file)), file).toBe(true);
  });

  test("the logo stays web-accessible on the one origin", () => {
    expect(manifest.web_accessible_resources).toEqual([
      { resources: ["icons/*"], matches: ["https://twostrangers.pages.dev/*"] },
    ]);
  });
});

describe("local engine assets", () => {
  test("Bergamot runtime is shipped", () => {
    for (const file of [
      "bergamot/translator-worker.js",
      "bergamot/bergamot-translator-worker.js",
      "bergamot/bergamot-translator-worker.wasm",
    ]) {
      expect(existsSync(join(DIST, file)), file).toBe(true);
    }
  });

  test("onnxruntime wasm and loaders are shipped", () => {
    for (const variant of ["", ".jsep", ".asyncify", ".jspi"]) {
      for (const extension of ["mjs", "wasm"]) {
        const file = `ort/ort-wasm-simd-threaded${variant}.${extension}`;
        expect(existsSync(join(DIST, file)), file).toBe(true);
      }
    }
  });
});

describe("bundle boundaries", () => {
  const content = read("content.js");
  const offscreen = read("offscreen.js");
  const background = read("background.js");

  test("the content script has no network or ML runtime", () => {
    for (const needle of [
      "fetch(",
      "XMLHttpRequest",
      "WebSocket",
      "sendBeacon",
      "translator-worker",
      "onnxruntime",
      "huggingface",
      "@huggingface/transformers",
      "onnxruntime-web",
      "bergamot-translator",
      "AutoTokenizer",
      "AutoModelForSeq2SeqLM",
    ]) {
      expect(content.includes(needle), needle).toBe(false);
    }
  });

  test("the content script cannot load remote code", () => {
    for (const needle of ["import(", "new Function", "eval("]) {
      expect(content.includes(needle), needle).toBe(false);
    }
  });

  test("the matchmaking hook is a main-world WebSocket wrapper", () => {
    const injected = read("injected.js");
    expect(injected.includes("WebSocket")).toBe(true);
    expect(injected.includes("__ts_ws_hello")).toBe(true);
    expect(injected.includes("fetch(")).toBe(false);
  });

  test("downloads live only in the offscreen bundle", () => {
    expect(offscreen.includes("fetch(")).toBe(true);
    expect(offscreen.includes("storage.googleapis.com")).toBe(true);
    expect(offscreen.includes("transformers-cache")).toBe(true);
    expect(offscreen.includes("Xenova/nllb-200-distilled-600M")).toBe(true);
    expect(offscreen.includes("nssim516/nllb-200-distilled-1.3B-ONNX")).toBe(true);
  });

  test("the background creates one offscreen document", () => {
    expect(background.includes("getContexts")).toBe(true);
    expect(background.includes("createDocument")).toBe(true);
    expect(background.includes("openOptionsPage")).toBe(true);
  });

  test("bundles stay reasonably small", () => {
    const total = readdirSync(DIST)
      .filter((file) => file.endsWith(".js"))
      .reduce((sum, file) => sum + statSync(join(DIST, file)).size, 0);
    expect(total).toBeLessThan(6_000_000);
    expect(statSync(join(DIST, "content.js")).size).toBeLessThan(300_000);
  });
});
