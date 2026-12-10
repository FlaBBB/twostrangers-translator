// Generates the README screenshots from the mock chat page and the extension UI.
import { chromium } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ORIGIN = "https://twostrangers.pages.dev";
const EXT = resolve("dist");
const html = await readFile("test/e2e/mock.html", "utf8");
await mkdir("docs", { recursive: true });

const dir = await mkdtemp(join(tmpdir(), "ts-shot-"));
const context = await chromium.launchPersistentContext(dir, {
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`,
  headless: true,
  viewport: { width: 640, height: 720 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
await context.route(`${ORIGIN}/**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }),
);

let sw = context.serviceWorkers()[0];
if (!sw) sw = await context.waitForEvent("serviceworker");
await sw.evaluate(async () => {
  await chrome.storage.sync.set({
    target: "en",
    autoTranslate: { mode: "always", entries: [] },
    onboarded: true,
  });
});

const page = await context.newPage();
await page.goto(`${ORIGIN}/chat`, { waitUntil: "domcontentloaded" });
await page.reload({ waitUntil: "domcontentloaded" });
await page.locator(".ts-pill").waitFor();
await page.waitForFunction(() => document.querySelector(".ts-pill").shadowRoot.querySelector(".setup").hidden === true, { timeout: 5000 });
await page.evaluate(() => {
  ts.connect("JP", "Japan");
  ts.them("こんにちは");
  ts.me("Hi! Nice to meet you.");
  ts.them("元気ですか？");
});
await page.waitForTimeout(600);
await page.screenshot({ path: "docs/chat.png" });

const extensionId = new URL(sw.url()).host;
const popup = await context.newPage();
await popup.setViewportSize({ width: 360, height: 520 });
await popup.goto(`chrome-extension://${extensionId}/popup.html`);
await popup.waitForFunction(() => document.querySelectorAll("#target option").length > 0);
await popup.waitForTimeout(300);
await popup.screenshot({ path: "docs/popup.png", fullPage: true });

const options = await context.newPage();
await options.setViewportSize({ width: 820, height: 1000 });
await options.goto(`chrome-extension://${extensionId}/options.html?welcome=1`);
await options.waitForFunction(() => document.querySelectorAll("#target option").length > 0);
await options.waitForTimeout(300);
await options.screenshot({ path: "docs/options.png", fullPage: true });

await context.close();
await rm(dir, { recursive: true, force: true });
console.log("wrote docs/chat.png, docs/popup.png, docs/options.png");
