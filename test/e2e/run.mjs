import { chromium } from "@playwright/test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ORIGIN = "https://twostrangers.pages.dev";
const EXT = resolve("dist");
const html = await readFile("test/e2e/mock.html", "utf8");
const results = [];
const check = (name, ok, extra = "") => results.push({ name, ok: Boolean(ok), extra });

const userDataDir = await mkdtemp(join(tmpdir(), "ts-e2e-"));
// Chrome 151 ignores --load-extension; Playwright's bundled Chromium still honours it.
const executablePath =
  process.env.TS_CHROME ??
  `${process.env.HOME}/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`;

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath,
  headless: true,
  viewport: { width: 900, height: 760 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});

await context.route(`${ORIGIN}/**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }),
);

let sw = context.serviceWorkers()[0];
if (!sw) sw = await context.waitForEvent("serviceworker");

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

async function setSettings(patch) {
  await sw.evaluate(async (value) => {
    const current = await chrome.storage.sync.get(null);
    await chrome.storage.sync.set({ ...current, ...value });
  }, patch);
}

async function open() {
  await page.goto(`${ORIGIN}/chat`, { waitUntil: "domcontentloaded" });
  await page.locator(".ts-pill").waitFor({ timeout: 5000 });
}

const captionText = (index) => page.locator(".msg.them").nth(index).locator(".ts-caption-host .text");
const captionBadge = (index) => page.locator(".msg.them").nth(index).locator(".ts-caption-host .badge");
const bubble = (index) => page.locator(".msg.them").nth(index).locator(".bubble");

async function waitCaption(index, timeout = 4000) {
  const locator = captionText(index);
  const deadline = Date.now() + timeout;
  let seen = "";
  while (Date.now() < deadline) {
    seen = (await locator.textContent().catch(() => null)) ?? "";
    if (seen && seen !== "translating…") return seen;
    await page.waitForTimeout(50);
  }
  throw new Error(`caption ${index} never settled: ${JSON.stringify(seen)}`);
}

try {
  await setSettings({ target: "en", autoTranslate: { mode: "always", entries: [] }, onboarded: true });
  await open();

  // 0. Onboarded users do not see the setup button (regression: all:unset beat [hidden]).
  check("setup button hidden once onboarded", !(await page.locator(".ts-pill .setup").isVisible()));

  // 1. A Japanese message gets a translated caption and a country badge.
  await page.evaluate(() => ts.connect("JP", "Japan"));
  await page.evaluate(() => ts.them("こんにちは"));
  const first = await waitCaption(0);
  check("caption appears for Japanese", first === "Hello there", first);
  check("badge shows the country", (await captionBadge(0).textContent()) === "JP");

  // 2. The original is untouched.
  check("original text untouched", (await bubble(0).textContent()) === "こんにちは");

  // 3. Same language as the target is skipped.
  await page.evaluate(() => ts.them("Hello there"));
  await page.waitForTimeout(350);
  check("same-language message has no caption", (await captionText(1).count()) === 0);

  // 4. Emoji-only is skipped.
  await page.evaluate(() => ts.them("😀😀"));
  await page.waitForTimeout(350);
  check("emoji-only message has no caption", (await captionText(2).count()) === 0);

  // 5. URLs survive translation.
  await page.evaluate(() => ts.them("見て https://example.com/x"));
  const urlCaption = await waitCaption(3);
  check("url preserved in caption", urlCaption.includes("https://example.com/x"), urlCaption);

  // 6. RTL caption gets dir=auto.
  await page.evaluate(() => ts.them("مرحبا"));
  await waitCaption(4);
  const dir = await page
    .locator(".msg.them")
    .nth(4)
    .locator(".ts-caption-host .text")
    .getAttribute("dir");
  check("caption carries dir=auto", dir === "auto");

  // 7. Caption is not selectable, so copying a message cannot include it.
  const userSelect = await page
    .locator(".msg.them")
    .nth(0)
    .locator(".ts-caption-host .text")
    .evaluate((el) => getComputedStyle(el).userSelect);
  check("caption is not selectable", userSelect === "none", userSelect);

  // 8. "only ja" blocks English automatically, with a one-shot action.
  await setSettings({ autoTranslate: { mode: "only", entries: [{ v: "ja", u: "language" }] } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".ts-pill").waitFor();
  await page.evaluate(() => ts.connect("JP", "Japan"));
  await page.evaluate(() => ts.them("안녕하세요"));
  await page.waitForTimeout(400);
  check("policy blocks automatic Korean", (await captionText(0).count()) === 0);
  const affordance = page.locator(".msg.them").nth(0).locator(".ts-affordance button:not([disabled])");
  check("one-shot action offered", (await affordance.count()) === 1);
  await affordance.click();
  const forced = await waitCaption(0);
  check("one-shot translates anyway", forced.length > 0, forced);

  // 9. Country policy, pill override, and reset on Next.
  await setSettings({ autoTranslate: { mode: "except", entries: [{ v: "JP", u: "country" }] } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".ts-pill").waitFor();
  await page.evaluate(() => ts.connect("JP", "Japan"));
  await page.evaluate(() => ts.them("こんにちは"));
  await page.waitForTimeout(400);
  check("country policy suppresses captions", (await captionText(0).count()) === 0);
  await page.locator(".ts-pill .main").click(); // Auto -> On
  await page.evaluate(() => ts.them("元気ですか？"));
  check("pill override forces captions", (await waitCaption(1)) === "How are you?");
  await page.evaluate(() => ts.next());
  await page.evaluate(() => ts.connect("JP", "Japan"));
  await page.evaluate(() => ts.them("こんにちは"));
  await page.waitForTimeout(400);
  const mode = await page.locator(".ts-pill .label").textContent();
  check("Next resets the override", mode === "Auto", String(mode));
  check("policy applies again after reset", (await captionText(0).count()) === 0);

  // 10. Unsupported language: no caption, explicit marker.
  await setSettings({ autoTranslate: { mode: "always", entries: [] } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".ts-pill").waitFor();
  await page.evaluate(() => ts.connect("NP", "Nepal"));
  await page.evaluate(() => ts.them("नमस्ते"));
  await page.waitForTimeout(400);
  check("unsupported language has no caption", (await captionText(0).count()) === 0);
  check(
    "unsupported marker shown",
    (await page.locator(".msg.them").nth(0).locator(".ts-affordance button").count()) === 1,
  );

  // 11. My own messages are never captioned.
  await page.evaluate(() => ts.me("こんにちは"));
  await page.waitForTimeout(300);
  check("own message untouched", (await page.locator(".msg.me .ts-caption-host").count()) === 0);

  // 12. No page errors during the run.
  check("no console errors", errors.length === 0, errors.join(" | "));

  // 13. Extension pages boot with the real bundle.
  const extensionId = new URL(sw.url()).host;
  const uiErrors = [];
  const popup = await context.newPage();
  popup.on("pageerror", (error) => uiErrors.push(`popup: ${error}`));
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.waitForFunction(() => document.querySelectorAll("#target option").length > 0, { timeout: 5000 });
  check("popup lists 39 languages", (await popup.locator("#target option").count()) === 39);
  check("popup has three modes", (await popup.locator("input[name=mode]").count()) === 3);

  const options = await context.newPage();
  options.on("pageerror", (error) => uiErrors.push(`options: ${error}`));
  await options.goto(`chrome-extension://${extensionId}/options.html?welcome=1`);
  await options.waitForFunction(() => document.querySelectorAll("#target option").length > 0, { timeout: 5000 });
  check("options lists 39 languages", (await options.locator("#target option").count()) === 39);
  check("options shows the setup card", await options.locator("#welcome").isVisible());
  check("options has the manual tool", (await options.locator("#manualText").count()) === 1);
  check("extension pages have no errors", uiErrors.length === 0, uiErrors.join(" | "));
} catch (error) {
  check("harness completed", false, String(error));
} finally {
  await context.close();
  await rm(userDataDir, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok);
for (const result of results) {
  console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.name}${result.extra ? `  — ${result.extra}` : ""}`);
}
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length === 0 ? 0 : 1);
