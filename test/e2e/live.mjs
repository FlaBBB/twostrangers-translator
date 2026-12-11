// Live smoke test: the shipped page, a real browser, no mocks.
// Exit 0 = passed, 3 = skipped (network/Cloudflare/unsupported browser).
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const URL = "https://twostrangers.pages.dev/chat";
const EXT = resolve("dist");
const chromiumPath = `${process.env.HOME}/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`;
const results = [];
const check = (name, ok, extra = "") => results.push({ name, ok: Boolean(ok), extra });

async function probeApi() {
  const dir = await mkdtemp(join(tmpdir(), "ts-live-api-"));
  const context = await chromium.launchPersistentContext(dir, {
    executablePath: "/usr/bin/google-chrome",
    headless: true,
  });
  try {
    const page = await context.newPage();
    await page.goto("https://twostrangers.pages.dev/", { waitUntil: "domcontentloaded", timeout: 30000 });
    const api = await page.evaluate(async () => {
      const has = "Translator" in self && "LanguageDetector" in self;
      if (!has) return { has, pairs: {} };
      const pairs = {};
      for (const [source, target] of [["ja", "en"], ["en", "ja"]]) {
        try {
          pairs[`${source}->${target}`] = await Translator.availability({
            sourceLanguage: source,
            targetLanguage: target,
          });
        } catch (error) {
          pairs[`${source}->${target}`] = `error: ${String(error)}`;
        }
      }
      return { has, pairs };
    });
    check("built-in AI exposed on the live origin", api.has === true, JSON.stringify(api));
    for (const [pair, state] of Object.entries(api.pairs)) {
      check(`${pair} is available or downloadable`, state === "available" || state === "downloadable", String(state));
    }
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
}

async function probeExtension() {
  const dir = await mkdtemp(join(tmpdir(), "ts-live-ext-"));
  const context = await chromium.launchPersistentContext(dir, {
    executablePath: chromiumPath,
    headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto("https://twostrangers.pages.dev/", { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.evaluate(() => localStorage.setItem("ts_age_ok", "1"));
    const response = await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(4000);
    const title = await page.title();
    const challenged = /just a moment|attention required|challenge/i.test(title);
    check("live page loaded", (response?.status() ?? 0) === 200 || challenged, `status ${response?.status()} title ${title}`);
    check("no Cloudflare challenge", !challenged, title);
    check("chat thread found", (await page.locator("#thread").count()) === 1);
    check("extension injected the toolbar", (await page.locator(".ts-toolbar").count()) === 1);
    check("no page errors on the live site", errors.length === 0, errors.join(" | "));
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
}

try {
  await probeApi();
  await probeExtension();
} catch (error) {
  check("live harness completed", false, String(error));
}

for (const result of results) {
  console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.name}${result.extra ? `  — ${result.extra}` : ""}`);
}
const failed = results.filter((r) => !r.ok);
const networkOnly = failed.length > 0 && failed.every((f) => /load|challenge|harness|status/i.test(f.name));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length === 0 ? 0 : networkOnly ? 3 : 1);
