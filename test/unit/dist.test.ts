import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const DIST = join(import.meta.dir, "../../dist");
const manifest = JSON.parse(readFileSync(join(DIST, "manifest.json"), "utf8"));

describe("shipped manifest", () => {
  test("is MV3 and targets Chrome 138+", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(Number(manifest.minimum_chrome_version)).toBeGreaterThanOrEqual(138);
  });

  test("holds the minimum permissions", () => {
    expect(manifest.permissions).toEqual(["storage"]);
    expect(manifest.host_permissions).toEqual(["https://twostrangers.pages.dev/*"]);
  });

  test("content script is scoped to the one origin", () => {
    expect(manifest.content_scripts).toHaveLength(1);
    expect(manifest.content_scripts[0].matches).toEqual(["https://twostrangers.pages.dev/*"]);
    expect(manifest.content_scripts[0].js).toEqual(["content.js"]);
  });

  test("the logo is web-accessible on the one origin", () => {
    expect(manifest.web_accessible_resources).toEqual([
      { resources: ["icons/*"], matches: ["https://twostrangers.pages.dev/*"] },
    ]);
  });

  test("the icon opens settings instead of a popup", () => {
    expect(manifest.action.default_popup).toBeUndefined();
    const background = readFileSync(join(DIST, "background.js"), "utf8");
    expect(background.includes("openOptionsPage")).toBe(true);
  });

  test("every referenced file exists", () => {
    const referenced = [
      manifest.background.service_worker,
      manifest.options_ui.page,
      ...Object.values(manifest.icons),
      ...manifest.content_scripts[0].js,
    ];
    for (const file of referenced) {
      expect(existsSync(join(DIST, file)), file).toBe(true);
    }
  });
});

describe("shipped bundle", () => {
  const js = readdirSync(DIST)
    .filter((file) => file.endsWith(".js"))
    .map((file) => readFileSync(join(DIST, file), "utf8"))
    .join("\n");

  test("contains no network calls", () => {
    for (const needle of ["fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "navigator.sendBeacon"]) {
      expect(js.includes(needle), needle).toBe(false);
    }
  });

  test("contains no remote code loaders", () => {
    for (const needle of ["import(", "new Function", "eval("]) {
      expect(js.includes(needle), needle).toBe(false);
    }
  });

  test("stays small", () => {
    const total = readdirSync(DIST)
      .filter((file) => file.endsWith(".js") || file.endsWith(".css") || file.endsWith(".html"))
      .reduce((sum, file) => sum + statSync(join(DIST, file)).size, 0);
    expect(total).toBeLessThan(200_000);
  });
});
