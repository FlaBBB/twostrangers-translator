import { chromium } from "@playwright/test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ORIGIN = "https://twostrangers.pages.dev";
const EXT = resolve("dist");
const indexHtml = await readFile("test/site/index.html", "utf8");
const chatHtml = await readFile("test/site/chat.html", "utf8");
const fakePage = (body, script = "") =>
  `<!doctype html><html><head><meta charset="utf-8"><script>localStorage.setItem("ts:fake", "{}")</script></head><body>${body}<script>${script}</script></body></html>`;
const classThreadHtml = fakePage('<div class="chat-shell"><main class="thread"></main></div>');
const lateThreadHtml = fakePage(
  "",
  'setTimeout(() => { const shell = document.createElement("div"); shell.className = "chat-shell"; shell.innerHTML = \'<main class="thread"></main>\'; document.body.append(shell); }, 2000);',
);
const newChatHtml = fakePage(
  `<div class="chat-page">
    <header class="topbar"><div class="topbar__inner"><a class="brand" href="/">TwoStrangers</a></div></header>
    <div class="bar"><div class="peer">Connected to a stranger in 🇵🇾 Paraguay! Say hi!</div></div>
    <main class="chat">
      <div class="messages" aria-live="polite">
        <div class="msg msg--them">こんにちは</div>
        <div class="msg msg--me">hello</div>
      </div>
    </main>
    <form class="composer">
      <div class="composer__inner">
        <input class="composer__input" placeholder="Say something…" aria-label="Your message" />
        <button class="composer__send" type="submit">Send</button>
      </div>
    </form>
  </div>`,
);
const results = [];
const check = (name, ok, extra = "") => results.push({ name, ok: Boolean(ok), extra });

const userDataDir = await mkdtemp(join(tmpdir(), "ts-e2e-"));
// Chrome 151 ignores --load-extension; Playwright's bundled Chromium still honours it.
const executablePath = process.env.TS_CHROME ?? chromium.executablePath();

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath,
  headless: true,
  viewport: { width: 900, height: 780 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});

await context.route(`${ORIGIN}/**`, (route) => {
  const path = new URL(route.request().url()).pathname;
  const body =
    path === "/class-thread"
      ? classThreadHtml
      : path === "/late-thread"
        ? lateThreadHtml
        : path === "/new-chat"
          ? newChatHtml
          : path.startsWith("/chat")
            ? chatHtml
            : indexHtml;
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body });
});

let sw = context.serviceWorkers()[0];
if (!sw) sw = await context.waitForEvent("serviceworker");

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.stack ?? String(error)));
page.on("console", (msg) => {
  if (msg.type() === "error") {
    const loc = msg.location();
    errors.push(`${msg.text()} @ ${loc.url}:${loc.lineNumber}`);
  }
});

async function setSettings(patch) {
  await sw.evaluate(async (value) => {
    const current = await chrome.storage.sync.get(null);
    await chrome.storage.sync.set({ ...current, ...value });
  }, patch);
}

async function openChat() {
  await page.goto(`${ORIGIN}/`, { waitUntil: "domcontentloaded" });
  await Promise.all([page.waitForURL("**/chat"), page.click("#start")]);
  await page.locator(".ts-toolbar").waitFor({ timeout: 5000 });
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
  // 1. The replica mirrors the site's age redirect.
  const gatePage = await context.newPage();
  await gatePage.goto(`${ORIGIN}/chat`, { waitUntil: "domcontentloaded" });
  await gatePage.waitForTimeout(300);
  check("chat redirects to the age gate", gatePage.url().includes("gate=1"), gatePage.url());
  await gatePage.locator(".ts-toolbar").waitFor({ timeout: 5000 });
  check("toolbar mounts outside a chat", (await gatePage.locator(".ts-toolbar").count()) === 1);
  check("state is disabled without a chat", await gatePage.locator(".ts-toolbar .state").isDisabled());
  check(
    "toolbar says no chat",
    (await gatePage.locator(".ts-toolbar .label").textContent()) === "No chat",
  );
  await gatePage.close();

  await setSettings({
    version: 6,
    engine: "bergamot",
    model: "600m",
    target: "en",
    autoTranslate: { mode: "always", countries: [] },
    onboarded: true,
  });
  await openChat();

  // 2. Toolbar is the only chrome; setup is gone once onboarded.
  check("toolbar injected", (await page.locator(".ts-toolbar").count()) === 1);
  check("setup button hidden once onboarded", !(await page.locator(".ts-toolbar .setup").isVisible()));
  check("toolbar states the mode", (await page.locator(".ts-toolbar .label").textContent()) === "On");
  check("state enables once a chat mounts", !(await page.locator(".ts-toolbar .state").isDisabled()));
  check(
    "the manual translator is a labelled action",
    (await page.locator(".ts-toolbar .action").textContent()) === "Translate",
  );

  const [settingsPage] = await Promise.all([
    context.waitForEvent("page"),
    page.locator('.ts-toolbar [aria-label="Open settings"]').click(),
  ]);
  await settingsPage.waitForLoadState("domcontentloaded");
  check(
    "the settings button opens the options page",
    settingsPage.url().includes("options.html"),
    settingsPage.url(),
  );
  await settingsPage.close();

  // 2b. Mandatory pre-download gate on the chat page.
  const gateChat = await context.newPage();
  await gateChat.goto(`${ORIGIN}/chat?gated=1`, { waitUntil: "domcontentloaded" });
  await gateChat.locator(".ts-toolbar").waitFor();
  await gateChat.locator(".ts-toolbar .label", { hasText: "Download packs" }).waitFor();
  check("toolbar warns when packs are missing", true);
  await gateChat.evaluate(() => ts.connect("JP", "Japan"));
  await gateChat.evaluate(() => ts.them("こんにちは"));
  await gateChat
    .locator(".msg.them .ts-caption-host .text", { hasText: /not downloaded/i })
    .waitFor();
  check("caption explains the missing pack", true);
  const captionAction = gateChat.locator(".ts-caption-host .action");
  check("caption offers an in-place download", (await captionAction.textContent()) === "Download");
  await captionAction.click();
  await gateChat
    .locator(".msg.them .ts-caption-host .text", { hasText: "Hello there" })
    .waitFor({ timeout: 8000 });
  check("caption downloads and translates in place", true);
  await gateChat.locator(".ts-toolbar .label", { hasText: "On" }).waitFor({ timeout: 4000 });
  check("toolbar clears download notice after in-place pack download", true);

  await gateChat.locator('[aria-label="Open translation bar"]').click();
  await gateChat.locator(".ts-bar .panel.open").waitFor();
  await gateChat.locator('.ts-bar select[aria-label="Translate from"]').selectOption("fr");
  await gateChat.locator('.ts-bar select[aria-label="Translate to"]').selectOption("en");
  await gateChat.locator(".ts-bar textarea").fill("test");
  await gateChat.locator(".ts-bar .actions .primary").click();
  await gateChat.locator(".ts-bar .warn .primary").waitFor();
  check("bar offers a direct download", true);
  await gateChat.locator(".ts-bar .warn .primary").click();
  await gateChat.waitForFunction(
    () => document.querySelector(".ts-bar").shadowRoot.querySelector(".result").textContent === "[en] test",
  );
  check("bar downloads and translates in place", true);
  await gateChat.close();
  await page.evaluate(() => localStorage.removeItem("ts:bar.langs"));

  // 2c. The chat shell can mount late or lose its id; the toolbar must follow.
  const lateThread = await context.newPage();
  await lateThread.goto(`${ORIGIN}/late-thread`, { waitUntil: "domcontentloaded" });
  await lateThread.locator(".ts-toolbar").waitFor();
  await lateThread.locator(".ts-toolbar .label", { hasText: "No chat" }).waitFor({ timeout: 4000 });
  await lateThread.evaluate(() =>
    window.postMessage(
      { __ts_ws: { t: "matched", country: { code: "KR", name: "South Korea" } } },
      location.origin,
    ),
  );
  await lateThread.locator(".ts-toolbar .label", { hasText: "On" }).waitFor({ timeout: 4000 });
  check("a matched signal readies the toolbar", true);
  await lateThread.waitForFunction(
    () =>
      document.documentElement.dataset.tsSignal === "matched" &&
      document.documentElement.dataset.tsCountry === "KR",
  );
  check("the matched signal carries the country", true);
  await lateThread.waitForFunction(
    () => Boolean(document.querySelector("#thread, .chat-shell .thread")),
    null,
    { timeout: 5000 },
  );
  await lateThread.evaluate(() => {
    const thread = document.querySelector("#thread, .chat-shell .thread");
    if (!thread) return;
    const row = document.createElement("div");
    row.className = "msg them";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = "こんにちは";
    row.append(bubble);
    thread.append(row);
  });
  await lateThread
    .locator(".msg.them .ts-caption-host .text", { hasText: "[en] こんにちは" })
    .waitFor({ timeout: 6000 });
  check("a late thread receives captions", true);
  await lateThread.close();

  const classThread = await context.newPage();
  await classThread.goto(`${ORIGIN}/class-thread`, { waitUntil: "domcontentloaded" });
  await classThread.locator(".ts-toolbar").waitFor();
  await classThread.locator(".ts-toolbar .label", { hasText: "On" }).waitFor({ timeout: 5000 });
  check("a thread without the old id is adopted", true);
  await classThread.close();

  // 2d. The newer full-page chat: .chat-page, .msg--them, no .bubble.
  const newChat = await context.newPage();
  newChat.on("pageerror", (error) => errors.push(error.stack ?? String(error)));
  await newChat.goto(`${ORIGIN}/new-chat`, { waitUntil: "domcontentloaded" });
  await newChat.locator(".ts-toolbar").waitFor();
  await newChat.locator(".ts-toolbar .label", { hasText: "On" }).waitFor({ timeout: 5000 });
  check("the new chat UI is detected", true);
  await newChat
    .locator(".msg--them .ts-caption-host .text", { hasText: "[en] こんにちは" })
    .waitFor({ timeout: 8000 });
  check("the new chat UI renders captions", true);
  check(
    "the new chat UI reads the peer country",
    (await newChat.locator(".msg--them .ts-caption-host .badge").first().textContent()) === "PY",
  );
  await newChat.evaluate(() => {
    const messages = document.querySelector(".messages");
    if (!messages) return;
    const row = document.createElement("div");
    row.className = "msg msg--them";
    row.textContent = "ありがとう";
    messages.append(row);
  });
  await newChat
    .locator(".msg--them", { hasText: "ありがとう" })
    .locator(".ts-caption-host .text")
    .waitFor({ timeout: 6000 });
  check("the new chat UI adopts later messages", true);

  // The initial Japanese messages set peerLang=ja; Paraguay must still win.
  await newChat.evaluate(() =>
    localStorage.setItem("ts:bar.langs", JSON.stringify({ from: "en", to: "ja" })),
  );
  await newChat.locator('[aria-label="Open translation bar"]').click();
  await newChat.locator(".ts-bar .panel.open").waitFor();
  check(
    "the bar target follows an unambiguous country over stored/peer language",
    (await newChat.locator('.ts-bar select[aria-label="Translate to"]').inputValue()) === "es",
  );
  await newChat.locator(".ts-bar .close").click();

  // Typing stop frames and hidden .peer elements must not wipe the session.
  await newChat.evaluate(() => {
    window.postMessage(
      { __ts_ws: { t: "matched", country: { code: "PY", name: "Paraguay" } } },
      location.origin,
    );
  });
  await newChat.waitForFunction(() => document.documentElement.dataset.tsCountry === "PY");
  await newChat.evaluate(() => {
    window.postMessage({ __ts_ws: { t: "stop" } }, location.origin);
  });
  await newChat.waitForTimeout(200);
  check(
    "typing stop keeps session country and override intact",
    (await newChat.evaluate(() => document.documentElement.dataset.tsCountry)) === "PY" &&
      (await newChat.locator(".ts-toolbar .label").textContent()) === "On",
  );
  await newChat.evaluate(() => {
    window.postMessage({ __ts_ws: { t: "peer-country", code: "ES" } }, location.origin);
  });
  await newChat.waitForFunction(() => document.documentElement.dataset.tsCountry === "ES");
  check("peer-country updates session country without wiping override",
    (await newChat.locator(".ts-toolbar .label").textContent()) === "On",
  );

  // First click on Skip arms confirmation and must not reset the session; SPA unmount resets toolbar.
  await newChat.evaluate(() => {
    const inner = document.querySelector(".composer__inner");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-next";
    btn.textContent = "Skip (Esc)";
    inner?.prepend(btn);
  });
  await newChat.locator(".btn-next").click();
  await newChat.waitForTimeout(150);
  check(
    "first Skip click keeps override active",
    (await newChat.locator(".ts-toolbar .label").textContent()) === "On",
  );
  // The TO language must follow the match, not a stale ts:bar.langs value.
  await newChat.evaluate(() =>
    localStorage.setItem("ts:bar.langs", JSON.stringify({ from: "en", to: "ja" })),
  );
  await newChat.locator('[aria-label="Open translation bar"]').click();
  await newChat.locator(".ts-bar .panel.open").waitFor();
  check(
    "the bar target follows the peer country on open",
    (await newChat.locator('.ts-bar select[aria-label="Translate to"]').inputValue()) === "es",
  );
  await newChat.evaluate(() => {
    const peer = document.querySelector(".peer");
    if (peer) peer.textContent = "Connected to a stranger in 🇫🇷 France! Say hi!";
  });
  await newChat.waitForFunction(() => {
    const bar = document.querySelector(".ts-bar");
    return (
      bar?.shadowRoot?.querySelector('select[aria-label="Translate to"]')?.value === "fr"
    );
  });
  check("the bar target refreshes when the match changes", true);

  await newChat.evaluate(() => {
    document.querySelector(".chat-page")?.remove();
  });
  await newChat.locator(".ts-toolbar .label", { hasText: "No chat" }).waitFor({ timeout: 4000 });
  check("removing chat-page returns toolbar to No chat", true);
  await newChat.close();

  // 3. A Japanese message gets a translated caption and a country badge.
  await page.evaluate(() => ts.connect("JP", "Japan"));
  await page.evaluate(() => ts.them("こんにちは"));
  const first = await waitCaption(0);
  check("caption appears for Japanese", first === "Hello there", first);
  check("badge shows the country", (await captionBadge(0).textContent()) === "JP");
  check("original text untouched", (await bubble(0).textContent()) === "こんにちは");

  // 4. Skips.
  await page.evaluate(() => ts.them("Hello there"));
  await page.waitForTimeout(350);
  check("same-language message has no caption", (await captionText(1).count()) === 0);
  await page.evaluate(() => ts.them("😀😀"));
  await page.waitForTimeout(350);
  check("emoji-only message has no caption", (await captionText(2).count()) === 0);

  // 5. URLs survive, RTL direction, copy safety.
  await page.evaluate(() => ts.them("見て https://example.com/x"));
  const urlCaption = await waitCaption(3);
  check("url preserved in caption", urlCaption.includes("https://example.com/x"), urlCaption);
  await page.evaluate(() => ts.them("مرحبا"));
  await waitCaption(4);
  const dir = await captionText(4).getAttribute("dir");
  check("caption carries dir=auto", dir === "auto");
  const userSelect = await captionText(0).evaluate((el) => getComputedStyle(el).userSelect);
  check("caption is not selectable", userSelect === "none", userSelect);

  // 6. "only ja" blocks Korean automatically, with a one-shot action.
  await setSettings({ autoTranslate: { mode: "only", countries: ["JP"] } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".ts-toolbar").waitFor();
  await page.evaluate(() => ts.connect("KR", "South Korea"));
  await page.waitForTimeout(200);
  check("only rule starts Off", (await page.locator(".ts-toolbar .label").textContent()) === "Off");
  await page.evaluate(() => ts.them("안녕하세요"));
  await page.waitForTimeout(400);
  check("package rule blocks Korean", (await captionText(0).count()) === 0);
  const affordance = page.locator(".msg.them").nth(0).locator(".ts-affordance button:not([disabled])");
  check("one-shot action offered", (await affordance.count()) === 1);
  await affordance.click();
  check("one-shot translates anyway", (await waitCaption(0)) === "[en] 안녕하세요");

  // 7. A package excludes by country: ko covers KR, not JP.
  await setSettings({ autoTranslate: { mode: "except", countries: ["KR"] } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".ts-toolbar").waitFor();
  await page.evaluate(() => ts.connect("KR", "South Korea"));
  await page.waitForTimeout(200);
  check("blacklisted country starts Off", (await page.locator(".ts-toolbar .label").textContent()) === "Off");
  await page.evaluate(() => ts.them("안녕하세요"));
  await page.waitForTimeout(400);
  check("Korean package suppresses Korean", (await captionText(0).count()) === 0);
  await page.evaluate(() => ts.connect("JP", "Japan"));
  await page.waitForTimeout(200);
  check("allowed country starts On", (await page.locator(".ts-toolbar .label").textContent()) === "On");
  await page.evaluate(() => ts.them("こんにちは"));
  check("same rule leaves Japanese alone", (await waitCaption(0)) === "Hello there");

  // 8. Toolbar override, and Next resets it.
  await page.evaluate(() => ts.connect("KR", "South Korea"));
  await page.waitForTimeout(200);
  check("excluded country starts Off", (await page.locator(".ts-toolbar .label").textContent()) === "Off");
  await page.evaluate(() => ts.them("안녕하세요"));
  await page.waitForTimeout(400);
  await page.locator(".ts-toolbar .state").click(); // Off -> On
  check("toolbar shows On", (await page.locator(".ts-toolbar .label").textContent()) === "On");
  check("override translates skipped message", (await waitCaption(0)).startsWith("[en]"));
  await page.locator(".ts-toolbar .state").click(); // On -> Off
  check("the toggle has no Auto state", (await page.locator(".ts-toolbar .label").textContent()) === "Off");
  await page.locator(".ts-toolbar .state").click(); // Off -> On
  check("the toggle returns to On", (await page.locator(".ts-toolbar .label").textContent()) === "On");
  await page.evaluate(() => ts.them("반갑습니다"));
  check("override forces a caption", (await waitCaption(1)).startsWith("[en]"));
  await page.evaluate(() => ts.next());
  await page.evaluate(() => ts.connect("KR", "South Korea"));
  await page.waitForTimeout(300);
  check("Next resets the override", (await page.locator(".ts-toolbar .label").textContent()) === "Off");

  // 9. Unsupported language and own messages.
  await setSettings({ autoTranslate: { mode: "always", countries: [] } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".ts-toolbar").waitFor();
  await page.evaluate(() => ts.connect("NP", "Nepal"));
  await page.evaluate(() => ts.them("नमस्ते"));
  await page.waitForTimeout(400);
  check("unsupported language has no caption", (await captionText(0).count()) === 0);
  check(
    "unsupported marker shown",
    (await page.locator(".msg.them").nth(0).locator(".ts-affordance button").count()) === 1,
  );
  await page.evaluate(() => ts.me("こんにちは"));
  await page.waitForTimeout(300);
  check("own message untouched", (await page.locator(".msg.me .ts-caption-host").count()) === 0);

  // 10. Translation bar: defaults, translate, insert.
  await page.locator('[aria-label="Open translation bar"]').click();
  await page.locator(".ts-bar .panel.open").waitFor();
  const fromValue = await page.locator('.ts-bar select[aria-label="Translate from"]').inputValue();
  const toValue = await page.locator('.ts-bar select[aria-label="Translate to"]').inputValue();
  check("bar defaults to my language → theirs", fromValue === "en" && toValue === "ja", `${fromValue}→${toValue}`);
  check(
    "swap control is icon-only and labelled",
    ((await page.locator(".ts-bar .swap").textContent()) ?? "").trim() === "" &&
      (await page.locator(".ts-bar .swap").getAttribute("aria-label")) === "Swap languages" &&
      (await page.locator(".ts-bar .swap svg").count()) === 1,
  );
  const controlHeights = await page
    .locator(".ts-bar .swap, .ts-bar select")
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
  check(
    "language controls share one height",
    new Set(controlHeights).size === 1,
    controlHeights.join("×"),
  );
  await page.locator(".ts-bar .swap").click();
  check(
    "swap exchanges the language pair",
    (await page.locator('.ts-bar select[aria-label="Translate from"]').inputValue()) === "ja" &&
      (await page.locator('.ts-bar select[aria-label="Translate to"]').inputValue()) === "en",
  );
  await page.locator(".ts-bar .swap").click();
  await page.locator(".ts-bar textarea").fill("Hello");
  await page.locator(".ts-bar textarea").press("Enter");
  await page.waitForFunction(() => document.querySelector(".ts-bar").shadowRoot.querySelector(".result").textContent === "[ja] Hello");
  check(
    "Enter translates the manual message",
    (await page.locator(".ts-bar .result").textContent()) === "[ja] Hello",
  );
  check(
    "the manual translator explains the Enter shortcut",
    ((await page.locator(".ts-bar .hint").textContent()) ?? "").includes("Enter"),
  );
  check(
    "bar translates",
    (await page.locator(".ts-bar .result").textContent()) === "[ja] Hello",
  );
  await page.locator(".ts-bar .ghost", { hasText: "Insert" }).click();
  check("bar inserts into the composer", (await page.locator("#input").inputValue()) === "[ja] Hello");

  await page.locator(".ts-bar .close").click();
  check("bar closes with ×", !(await page.locator(".ts-bar .panel").isVisible()));
  check(
    "closing clears the toolbar highlight",
    (await page.locator('[aria-label="Open translation bar"]').getAttribute("aria-pressed")) === "false",
  );
  await page.locator('[aria-label="Open translation bar"]').click();
  await page.locator(".ts-bar .panel.open").waitFor();
  await page.locator(".ts-bar textarea").press("Escape");
  check("Escape leaves the bar open", await page.locator(".ts-bar .panel").isVisible());

  // 11. Drag moves the toolbar and persists.
  const before = await page.locator(".ts-toolbar").evaluate((el) => el.getBoundingClientRect().left);
  const grip = page.locator(".ts-toolbar .grip");
  const box = await grip.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 80, box.y + box.height / 2 - 40, { steps: 8 });
  await page.mouse.up();
  const after = await page.locator(".ts-toolbar").evaluate((el) => el.getBoundingClientRect().left);
  check("toolbar is draggable", Math.abs(after - before) > 20, `${before} -> ${after}`);
  check(
    "drag position persists",
    (await page.evaluate(() => localStorage.getItem("ts:toolbar.pos"))) !== null,
  );

  // 11b. The toolbar collapses to a launcher and remembers it.
  await page.locator(".ts-toolbar .collapse").click();
  check("toolbar collapses", !(await page.locator(".ts-toolbar .state").isVisible()));
  const logo = page.locator(".ts-toolbar .collapse .logo");
  check("collapsed launcher shows the logo", await logo.isVisible());
  check(
    "logo loads from the extension",
    await logo.evaluate((img) => img.complete && img.naturalWidth > 0),
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".ts-toolbar").waitFor();
  check("collapse persists", !(await page.locator(".ts-toolbar .state").isVisible()));
  await page.locator(".ts-toolbar .collapse").click();
  check("toolbar expands", await page.locator(".ts-toolbar .state").isVisible());

  // 12. Extension pages.
  const extensionId = new URL(sw.url()).host;
  const uiErrors = [];
  const options = await context.newPage();
  options.on("pageerror", (error) => uiErrors.push(`options: ${error}`));
  await options.goto(`chrome-extension://${extensionId}/options.html?welcome=1`);
  await options.evaluate(() => localStorage.setItem("ts:fake", JSON.stringify({ downloadable: true })));
  await options.reload();

  await options.locator("#onboarding").waitFor();
  check(
    "first visit opens the setup guide",
    await options.locator('.onboard-step[data-step="1"]').isVisible(),
  );
  await options.mouse.move(0, 0);
  await options.waitForTimeout(350);
  const welcomeBefore = await options.locator("#welcomeWord").textContent();
  await options.locator("#welcomeWord").hover();
  let welcomeChanged = false;
  try {
    await options.waitForFunction(
      (before) => document.querySelector("#welcomeWord")?.textContent !== before,
      welcomeBefore,
      { timeout: 2000 },
    );
    welcomeChanged = true;
  } catch {
    // The check below reports the timeout without aborting the rest of the suite.
  }
  check("the welcome word changes on hover", welcomeChanged);
  await options.locator("#onboardNext1").click();
  check(
    "the guide asks for the reading language",
    /what do you want to read/i.test(
      (await options.locator("#onboardLanguageHeading").textContent()) ?? "",
    ),
  );
  check(
    "the guide previews a caption",
    ((await options.locator("#onboardDemoCaption").textContent()) ?? "").length > 4,
  );
  await options.locator("#onboardNext2").click();
  check(
    "the download step names the size and purpose",
    /15–40 MB|900 MB/.test((await options.locator("#onboardSize").textContent()) ?? "") &&
      /model|pack/i.test((await options.locator("#onboardFactWhat").textContent()) ?? ""),
  );
  await options.locator("#onboardDownloadLater").click();
  check(
    "the done step summarizes the reading language",
    /English/.test((await options.locator("#doneLanguage").textContent()) ?? ""),
  );
  await options.locator("#reviewSettings").click();
  await options.waitForFunction(
    () => document.querySelector("#readinessTitle")?.textContent !== "Checking downloads…",
  );

  await options.locator("#setupGuide").click();
  check(
    "setup guide reopens from settings",
    await options.locator('.onboard-step[data-step="1"]').isVisible(),
  );
  check(
    "setup guide keeps its welcome parameter",
    new URL(options.url()).searchParams.has("welcome"),
    options.url(),
  );
  await options.evaluate(() => {
    window.__tsSetupNoReload = true;
  });
  await options.locator("#uiLanguageOnboard").selectOption("pt-BR");
  await options.waitForFunction(() => document.documentElement.lang === "pt-BR");
  check(
    "setup guide language changes in place",
    await options.evaluate(() => window.__tsSetupNoReload === true),
  );
  check(
    "setup guide stays open after changing its language",
    await options.locator("#onboarding").isVisible() &&
      (await options.locator('.onboard-step[data-step="1"]').isVisible()),
  );
  await options.locator("#onboardNext1").click();
  check(
    "setup guide continues after changing its language",
    await options.locator('.onboard-step[data-step="2"]').isVisible(),
  );
  await options.locator("#onboardBack2").click();
  await options.locator("#uiLanguageOnboard").selectOption("en");
  await options.waitForFunction(() => document.documentElement.lang === "en");
  await options.locator("#skipOnboarding").click();
  await options.waitForFunction(() => document.getElementById("onboarding")?.hidden === true);

  check("options offers both engines", (await options.locator('input[name=engine]').count()) === 2);
  check(
    "warning before any download",
    /language packs needed|one download left/i.test(
      (await options.locator("#readinessTitle").textContent()) ?? "",
    ),
  );
  check(
    "GPU requirement explained",
    /WebGPU|processor/i.test(
      (await options.locator(".engine-row", { hasText: "Transformers.js" }).textContent()) ?? "",
    ),
  );
  check(
    "WebGPU badge reports the truth",
    /Faster with WebGPU|Uses your processor/.test(
      (await options.locator("#gpuBadge").textContent()) ?? "",
    ),
  );
  check(
    "packs are not downloaded yet",
    /^Packs: 0\//.test((await options.locator("#packCount").textContent()) ?? ""),
  );

  await options.locator("#downloadMissing").click();
  await options.waitForFunction(() =>
    /^Captions are ready/i.test(document.querySelector("#readinessTitle")?.textContent ?? ""),
  );
  check(
    "downloading a pack turns the banner green",
    /^Captions are ready/i.test((await options.locator("#readinessTitle").textContent()) ?? ""),
  );

  await options.locator("#testTranslation").click();
  await options.waitForFunction(() =>
    document.querySelector("#testOut")?.textContent?.includes("[en]"),
  );
  check(
    "test translation runs locally",
    ((await options.locator("#testOut").textContent()) ?? "").includes("[en]"),
  );
  check(
    "test translation reports milliseconds",
    /^\d+ ms$/.test((await options.locator("#testOut .test-time").textContent()) ?? ""),
    (await options.locator("#testOut").textContent()) ?? "",
  );

  await options.locator('input[name=engine][value="transformers"]').check();
  await options.waitForFunction(
    () => !document.querySelector("#runtimePanel")?.classList.contains("hide"),
  );
  check(
    "Transformers shows a model warning",
    /one download left/i.test((await options.locator("#readinessTitle").textContent()) ?? ""),
  );
  await options.locator("#tfDownload").click();
  await options.waitForFunction(() =>
    /^Captions are ready/i.test(document.querySelector("#readinessTitle")?.textContent ?? ""),
  );
  check(
    "model download makes Transformers ready",
    /^Captions are ready/i.test((await options.locator("#readinessTitle").textContent()) ?? ""),
  );
  check(
    "active device is reported",
    /processor|graphics card/i.test((await options.locator("#tfDevice").textContent()) ?? ""),
  );

  await options.locator('input[name=tfModel][value="1.3b"]').check();
  await options.waitForFunction(
    () =>
      /download higher-quality model/i.test(document.querySelector("#tfDownload")?.textContent ?? "") &&
      /one download left/i.test(document.querySelector("#readinessTitle")?.textContent ?? ""),
  );
  check(
    "the higher-quality model is opt-in",
    (await options.locator('input[name=tfModel][value="1.3b"]').isChecked()) === true,
  );
  check(
    "the higher-quality model is not downloaded yet",
    /download higher-quality model/i.test((await options.locator("#tfDownload").textContent()) ?? ""),
  );
  const storedModel = await sw.evaluate(async () => {
    const stored = await chrome.storage.sync.get("model");
    return stored.model;
  });
  check("the model choice persists", storedModel === "1.3b", String(storedModel));
  await options.locator("#tfDownload").click();
  await options.waitForFunction(() =>
    /^Captions are ready/i.test(document.querySelector("#readinessTitle")?.textContent ?? ""),
  );
  check(
    "the higher-quality model can be downloaded",
    /^Captions are ready/i.test((await options.locator("#readinessTitle").textContent()) ?? ""),
  );
  await options.locator('input[name=tfModel][value="600m"]').check();
  await options.waitForFunction(() =>
    /^Captions are ready/i.test(document.querySelector("#readinessTitle")?.textContent ?? ""),
  );
  check(
    "600M remains available as the default",
    /^Captions are ready/i.test((await options.locator("#readinessTitle").textContent()) ?? ""),
  );

  await options.locator('input[name=engine][value="bergamot"]').check();
  await options.waitForFunction(
    () => !document.querySelector("#bergamotPanel")?.classList.contains("hide"),
  );

  await options.locator('input[name=mode][value="only"]').check();
  await options.locator("#ruleInput").click();
  await options.locator("#ruleInput").fill("Japan");
  await options.locator('.combo-opt', { hasText: "Japan" }).first().click();
  await options.waitForTimeout(150);
  check(
    "caption rules scope the pack list",
    (await options.locator(".pack-chip").count()) === 1 &&
      /Japanese/.test((await options.locator("#packRows").textContent()) ?? ""),
  );
  options.once("dialog", (dialog) => dialog.accept());
  await options.locator("#clearCache").click();
  await options.waitForFunction(() =>
    /^Packs: 0\/2/.test(document.querySelector("#packCount")?.textContent ?? ""),
  );
  check(
    "clearing packs marks both directions missing",
    /^Download packs \(2\)/.test((await options.locator("#downloadMissing").textContent()) ?? ""),
  );

  await options.locator('input[name=mode][value="only"]').check();
  await options.locator("#ruleInput").waitFor();
  check("options has no legacy Add button", (await options.getByRole("button", { name: /^Add$/ }).count()) === 0);
  check("options has no manual translator", (await options.locator("#manualText").count()) === 0);
  await options.locator("#ruleInput").click();
  check("the field opens the list", await options.locator("#ruleList").isVisible());
  const placement = await options.locator("#ruleInput").evaluate((input) => {
    const list = document.getElementById("ruleList");
    if (!list) return { up: false, above: false, wanted: false };
    const field = input.getBoundingClientRect();
    const panel = list.getBoundingClientRect();
    return {
      up: list.classList.contains("up"),
      above: panel.bottom <= field.top + 2,
      wanted: field.top - 16 >= 180,
    };
  });
  check("list opens upward", placement.up === placement.wanted && (!placement.up || placement.above));
  await options.locator("#ruleInput").fill("English");
  await options.locator('.combo-opt', { hasText: "English" }).first().click();
  const afterLanguage = await options.locator(".tag").count();
  check("a language adds its countries as tags", afterLanguage > 5, `${afterLanguage} tags`);
  const firstTag = options.locator(".tag").first();
  await firstTag.locator("button").click();
  check("a tag removes with its close button", (await options.locator(".tag").count()) === afterLanguage - 1);
  await options.locator("#ruleInput").fill("Brazil");
  await options.locator('.combo-opt', { hasText: "Brazil" }).first().click();
  check(
    "a single country can be added",
    (await options.locator(".tag", { hasText: "Brazil" }).count()) === 1,
  );
  await options.locator("#ruleInput").fill("Chile");
  const chileRows = await options.locator(".combo-opt", { hasText: "Chile" }).count();
  check("typing filters the list", chileRows >= 1, `${chileRows} rows`);

  await options.locator("#showToolbar").uncheck();
  await page.locator(".ts-toolbar").waitFor({ state: "detached", timeout: 4000 });
  check("settings hides the toolbar", (await page.locator(".ts-toolbar").count()) === 0);
  await options.locator("#showToolbar").check();
  await page.locator(".ts-toolbar").waitFor({ timeout: 4000 });
  check("settings restores the toolbar", (await page.locator(".ts-toolbar").count()) === 1);

  await options.evaluate(() =>
    localStorage.setItem(
      "ts:fake",
      JSON.stringify({ downloadable: true, supportedDirs: ["ja-en"] }),
    ),
  );
  await options.reload();
  await options.waitForFunction(
    () => document.querySelector("#readinessTitle")?.textContent !== "Checking downloads…",
  );
  await options.locator('input[name=mode][value="always"]').check();
  await options.waitForFunction(() =>
    /^Packs: 0\/1/.test(document.querySelector("#packCount")?.textContent ?? ""),
  );
  check(
    "unavailable languages do not block the download",
    /^Download packs \(1\)/.test((await options.locator("#downloadMissing").textContent()) ?? ""),
  );
  await options.locator("#downloadMissing").click();
  await options.waitForFunction(() =>
    /^Captions are ready/.test(document.querySelector("#readinessTitle")?.textContent ?? ""),
  );
  check(
    "bulk download completes with unavailable languages present",
    /^Captions are ready/.test((await options.locator("#readinessTitle").textContent()) ?? ""),
  );

  await options.locator("#uiLanguage").selectOption("id");
  await options.waitForFunction(() => document.documentElement.lang === "id");
  check(
    "interface language switches to Indonesian",
    (await options.locator("h2", { hasText: "Bahasa antarmuka" }).count()) > 0,
  );
  check(
    "multiline settings copy is localized",
    ((await options.locator("footer .sub").first().textContent()) ?? "").includes(
      "Takarir dibuat",
    ),
  );
  check(
    "Indonesian interface stays LTR",
    (await options.evaluate(() => document.documentElement.dir)) === "ltr",
  );

  await options.locator("#uiLanguage").selectOption("ar");
  await options.waitForFunction(() => document.documentElement.lang === "ar");
  check(
    "Arabic interface switches to RTL",
    (await options.evaluate(() => document.documentElement.dir)) === "rtl",
  );

  await options.locator("#uiLanguage").selectOption("en");
  await options.waitForFunction(() => document.documentElement.lang === "en");

  const injection = await options.locator("#injection").textContent();
  check("options reports where the toolbar is active", !/not seen yet/i.test(injection ?? ""), injection ?? "");
  check("options has no errors", uiErrors.length === 0, uiErrors.join(" | "));

  check("no console errors", errors.length === 0, errors.join(" | "));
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
