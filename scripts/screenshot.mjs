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
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`,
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
    target: "en",
    autoTranslate: { mode: "always", languages: [], countries: [] },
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

const extensionId = new URL(sw.url()).host;
const options = await context.newPage();
await options.setViewportSize({ width: 900, height: 1000 });
await options.goto(`chrome-extension://${extensionId}/options.html`);
await options.evaluate(() => localStorage.setItem("ts:fake", JSON.stringify({ downloadable: true })));
await options.reload();
await options.locator('input[name=mode][value="only"]').check();
await options.locator("#ruleInput").waitFor();
await options.locator("#ruleInput").click();
await options.locator("#ruleInput").fill("English");
await options.locator(".combo-opt", { hasText: "English" }).first().click();
await options.locator("#ruleInput").fill("Brazil");
await options.locator(".combo-opt", { hasText: "Brazil" }).first().click();
await options.keyboard.press("Escape");
if (await options.locator("#countryDetails").evaluate((details) => details.open)) {
  await options.locator("#countryDetails > summary").click();
}
if (await options.locator("#downloadMissing").isVisible()) {
  await options.locator("#downloadMissing").click();
  await options.waitForFunction(() =>
    /^Ready to translate/.test(document.querySelector("#readinessTitle")?.textContent ?? ""),
  );
}
await options.evaluate(() => {
  if (document.activeElement) document.activeElement.blur();
  window.scrollTo(0, 0);
});
await options.waitForTimeout(300);
await options.screenshot({ path: "docs/options.png", fullPage: true });

await context.close();
await rm(dir, { recursive: true, force: true });
console.log("wrote docs/chat.png, docs/options.png");
