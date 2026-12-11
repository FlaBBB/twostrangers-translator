// Generates the README screenshots from the mock chat page and the extension UI.
import { chromium } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ORIGIN = "https://twostrangers.pages.dev";
const EXT = resolve("dist");
const indexHtml = await readFile("test/site/index.html", "utf8");
const chatHtml = await readFile("test/site/chat.html", "utf8");
await mkdir("docs", { recursive: true });

const dir = await mkdtemp(join(tmpdir(), "ts-shot-"));
const context = await chromium.launchPersistentContext(dir, {
  executablePath: process.env.TS_CHROME ?? chromium.executablePath(),
  headless: true,
  viewport: { width: 640, height: 720 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
await context.route(`${ORIGIN}/**`, (route) => {
  const path = new URL(route.request().url()).pathname;
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: path.startsWith("/chat") ? chatHtml : indexHtml,
  });
});

let sw = context.serviceWorkers()[0];
if (!sw) sw = await context.waitForEvent("serviceworker");
await sw.evaluate(async () => {
  await chrome.storage.sync.set({
    version: 7,
    engine: "transformers",
    model: "600m",
    target: "en",
    uiLanguage: "en",
    autoTranslate: { mode: "always", languages: [], countries: [] },
    showToolbar: true,
    onboarded: true,
  });
});

const page = await context.newPage();
await page.goto(`${ORIGIN}/`, { waitUntil: "domcontentloaded" });
await Promise.all([page.waitForURL("**/chat"), page.click("#start")]);
await page.locator(".ts-toolbar").waitFor();
await page.waitForFunction(() => document.querySelector(".ts-toolbar").shadowRoot.querySelector(".setup").hidden === true, { timeout: 5000 });
await page.evaluate(() => {
  ts.connect("JP", "Japan");
  ts.them("こんにちは");
  ts.me("Hi! Nice to meet you.");
  ts.them("元気ですか？");
});
 await page.waitForTimeout(600);
 await page.screenshot({ path: "docs/chat.png" });
 await page.locator('[aria-label="Open translation bar"]').click();
  await page.locator(".ts-bar .panel.open").waitFor();
  await page.locator(".ts-bar textarea").blur();
  await page.waitForTimeout(250);
  await page.locator(".ts-bar").screenshot({ path: "docs/translator.png" });

 const extensionId = new URL(sw.url()).host;
 const options = await context.newPage();
 await options.setViewportSize({ width: 1200, height: 900 });

 await sw.evaluate(async () => {
  const current = await chrome.storage.sync.get(null);
  await chrome.storage.sync.set({ ...current, onboarded: false, uiLanguage: "en", target: "en" });
 });
 await options.goto(`chrome-extension://${extensionId}/options.html`);
 await options.evaluate(() => localStorage.setItem("ts:fake", JSON.stringify({ downloadable: true })));
 await options.reload();
 await options.locator("#onboarding").waitFor();
 await options.evaluate(() => {
  if (document.activeElement) document.activeElement.blur();
  window.scrollTo(0, 0);
 });
 await options.waitForTimeout(350);
 await options.screenshot({ path: "docs/onboarding.png" });

 await sw.evaluate(async () => {
  const current = await chrome.storage.sync.get(null);
  await chrome.storage.sync.set({ ...current, onboarded: true });
 });
 await options.reload();
 await options.waitForFunction(
  () => document.querySelector("#readinessTitle")?.textContent !== "Checking downloads…",
 );
 if (await options.locator("#tfDownload").isVisible()) {
  await options.locator("#tfDownload").click();
  await options.waitForFunction(() =>
   /^Captions are ready/.test(document.querySelector("#readinessTitle")?.textContent ?? ""),
  );
 }
 await options.evaluate(() => {
  if (document.activeElement) document.activeElement.blur();
  window.scrollTo(0, 0);
 });
 await options.waitForTimeout(350);
 await options.screenshot({ path: "docs/options.png", fullPage: true });

 await context.close();
 await rm(dir, { recursive: true, force: true });
 console.log("wrote docs/chat.png, docs/translator.png, docs/onboarding.png, docs/options.png");
