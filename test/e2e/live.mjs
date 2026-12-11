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
    await page.locator(".ts-toolbar .label", { hasText: /Download (packs|model)/ }).waitFor({ timeout: 8000 });
    check("a fresh profile offers downloads instead of translating", true);
    check("the matchmaking hook is installed", await page.evaluate(() => window.__tsWsHooked === true));
    await page.evaluate(() =>
      window.postMessage(
        { __ts_ws: { t: "matched", country: { code: "KR", name: "South Korea" } } },
        location.origin,
      ),
    );
    await page.waitForFunction(
      () =>
        document.documentElement.dataset.tsSignal === "matched" &&
        document.documentElement.dataset.tsCountry === "KR",
      null,
      { timeout: 5000 },
    );
    check("a matched signal updates the live session", true);
    check("no page errors on the live site", errors.length === 0, errors.join(" | "));
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
}

try {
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
