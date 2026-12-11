import { SELECTORS, bubbleOf, findInput, findMessages, findThread, sideOf } from "./adapter";
import { createAffordance } from "./affordance";
import { createBar } from "./bar";
import { badgeFor, createCaption } from "./caption";
import { createEngine, type Pair } from "./engine";
import { tr } from "./i18n";
import { resolveUiLanguage, type UiLanguage } from "./locale";
import { SerialQueue } from "./queue";
import { parseSignal } from "./signal";
import { autoAllows, decide, initialMode } from "./gate";
import { LANGUAGES, baseLang, langsForCountry, replyTargetFor } from "./languages";
import { hasLetters, mask, unmask } from "./mask";
import { isEngineReadyForTarget } from "./readiness";
import { countryFromText, createSession, isMatchNote, isPeerLeftNote, type Session } from "./session";
import { DEFAULTS, loadSettings, type Settings } from "./settings";
import { createToolbar } from "./toolbar";

const MARK = "data-ts-done";
const cache = new Map<string, string>();
const inFlight = new WeakSet<HTMLElement>();

function pairFor(lang: string, target: string): Pair | null {
  const exact = LANGUAGES[lang] ? lang : LANGUAGES[baseLang(lang)] ? baseLang(lang) : null;
  if (!exact || !LANGUAGES[target] || exact === target) return null;
  return { from: exact, to: target };
}

const engine = createEngine();
const detectQueue = new SerialQueue();
let settings: Settings = DEFAULTS;
let uiLanguage: UiLanguage = "en";
let session: Session = createSession();
let packsReady = false;
let chatMounted = false;
let sessionActive = false;
let matchedViaSignal = false;
let mountedThread: HTMLElement | null = null;
let threadObserver: MutationObserver | null = null;
let rootObserver: MutationObserver | null = null;
let nextBound = false;

function openSettings() {
  chrome.runtime.sendMessage({ type: "ts:open-settings" }).catch(() => undefined);
}

const bar = createBar({
  engine,
  getDefaults: () => {
    const target = settings.target;
    const targetBase = baseLang(target);
    const peerLang =
      session.peerLang && baseLang(session.peerLang) !== targetBase ? session.peerLang : null;
    const countryLangs = session.country
      ? langsForCountry(session.country).filter((lang) => baseLang(lang) !== targetBase)
      : [];
    // A country with one supported language is the strongest signal; the
    // detected peer language only decides genuinely multilingual countries.
    const countryTo = countryLangs.length === 1 ? countryLangs[0]! : null;
    const fallback = target === "en" ? "ja" : "en";
    const to = countryTo ?? peerLang ?? replyTargetFor(session.country, fallback, target);
    return {
      from: target,
      to,
      peer: Boolean(countryLangs.length > 0 || peerLang),
    };
  },
  onOpenSettings: openSettings,
  onInsert(text) {
    const input = findInput();
    if (!input) return;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  },
  onVisibility(open) {
    if (open && settings.engine === "transformers" && packsReady) void engine.warm();
    updateToolbar();
  },
  onDownloaded() {
    void refreshReadiness();
  },
});

const toolbar = createToolbar({
  onCycle() {
    if (!chatMounted && !sessionActive) return;
    session.override = session.override === "on" ? "off" : "on";
    session.manual = true;
    updateToolbar();
    if (session.override === "on") {
      reprocessThread(new Set(["not-auto", "override-off", "no-language", "error"]));
    }
  },
  onToggleBar() {
    bar.toggle();
    updateToolbar();
  },
  onOpenSettings: openSettings,
});

function updateToolbar(error?: string) {
  toolbar.update({
    mode: session.override,
    target: settings.target,
    country: session.country,
    ready: chatMounted || sessionActive,
    setup: !settings.onboarded,
    barOpen: bar.isOpen(),
    error,
    notice: packsReady
      ? undefined
      : settings.engine === "transformers"
        ? settings.model === "1.3b"
          ? tr(uiLanguage, "Download the 1.3B model in Settings — translation is off")
          : tr(uiLanguage, "Download the model in Settings — translation is off")
        : tr(uiLanguage, "Download packs in Settings — translation is off"),
    noticeShort:
      settings.engine === "transformers"
        ? settings.model === "1.3b"
          ? tr(uiLanguage, "Download 1.3B model")
          : tr(uiLanguage, "Download model")
        : tr(uiLanguage, "Download packs"),
  });
}

/** Resolve the one-time auto state from the session's country/language. */
function resolveSessionMode(): void {
  const target = settings.target;
  const targetBase = baseLang(target);
  const country = session.country;
  const countryLangs = country ? langsForCountry(country) : [];
  const foreign = countryLangs.filter((lang) => baseLang(lang) !== targetBase);
  const peerLang =
    session.peerLang && baseLang(session.peerLang) !== targetBase ? session.peerLang : null;
  const probe = peerLang ?? foreign[0] ?? null;

  if (probe) {
    session.override = initialMode({
      config: settings.autoTranslate,
      country,
      lang: probe,
      target,
      supported: Boolean(pairFor(probe, target)),
    });
  } else if (country) {
    // A country that only speaks the target (or has no supported language)
    // starts off; the user can still toggle it on for this chat.
    session.override = "off";
  } else {
    session.override = autoAllows(settings.autoTranslate, null) ? "on" : "off";
  }
}

function resetSession(country: string | null = null) {
  session = createSession();
  session.country = country;
  resolveSessionMode();
  bar.update(true);
  updateToolbar();
}

function attachCaption(bubble: HTMLElement, badge: string) {
  const caption = createCaption(badge);
  bubble.append(caption.host);
  return caption;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  const { promise: timeout, reject } = Promise.withResolvers<T>();
  const timer = setTimeout(() => reject(new Error("timeout")), ms);
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    timeout,
  ]);
}

function clearRowArtifacts(row: HTMLElement, bubble: HTMLElement) {
  for (const el of bubble.querySelectorAll(".ts-affordance, .ts-caption-host")) el.remove();
  if (bubble !== row) {
    for (const el of row.querySelectorAll(".ts-affordance, .ts-caption-host")) el.remove();
  }
}

function fallbackLangForSession(): string | null {
  const targetBase = baseLang(settings.target);
  if (session.peerLang && baseLang(session.peerLang) !== targetBase) return session.peerLang;
  if (session.country) {
    const guess = replyTargetFor(session.country, "", targetBase);
    if (guess && baseLang(guess) !== targetBase) return guess;
  }
  return null;
}

async function translateInto(
  bubble: HTMLElement,
  row: HTMLElement,
  text: string,
  lang: string,
  pair: Pair,
  forced: boolean,
  country: string | null,
  sessionId: number,
) {
  const key = `${pair.from}>${pair.to}:${text}`;
  const caption = attachCaption(
    bubble,
    forced
      ? "•"
      : country && badgeFor({ translate: true, reason: "auto" }, lang, country) === country
        ? country
        : lang.toUpperCase(),
  );
  caption.setText(tr(uiLanguage, "translating…"), "loading");

  const cached = cache.get(key);
  if (cached) {
    caption.setText(cached, "done");
    row.setAttribute(MARK, "translated");
    return;
  }

  const availability = await engine.availability(pair);
  if (!row.isConnected || !caption.host.isConnected || session.id !== sessionId) return;
  if (availability !== "available") {
    const unavailable = availability === "unavailable";
    const isModel = settings.engine === "transformers";
    const high = isModel && settings.model === "1.3b";
    row.setAttribute(MARK, "error");
    caption.setText(
      unavailable
        ? tr(uiLanguage, "no language pack for this pair")
        : isModel
          ? high
            ? tr(uiLanguage, "1.3B model not downloaded")
            : tr(uiLanguage, "model not downloaded")
          : tr(uiLanguage, "language pack not downloaded"),
      "error",
      unavailable
        ? tr(uiLanguage, "{from} → {to} has no released Bergamot model.", { from: pair.from, to: pair.to })
        : tr(uiLanguage, "{from} → {to}. Download it in place.", { from: pair.from, to: pair.to }),
      unavailable
        ? { label: tr(uiLanguage, "Open Settings"), onClick: openSettings }
        : {
            label: isModel
              ? high
                ? tr(uiLanguage, "Download 1.3B model")
                : tr(uiLanguage, "Download model")
              : tr(uiLanguage, "Download"),
            onClick: () => void downloadForCaption(row, caption, pair),
          },
    );
    return;
  }

  const masked = mask(text);
  try {
    const raw = await withTimeout(engine.translate(pair, masked.text), 90_000);
    if (!row.isConnected || !caption.host.isConnected || session.id !== sessionId) return;
    const restored = unmask(raw, masked.slots);
    if (!restored.ok) {
      row.setAttribute(MARK, "error");
      caption.setText(
        tr(uiLanguage, "couldn't translate links safely"),
        "error",
        tr(uiLanguage, "Protected parts were lost in translation"),
      );
      return;
    }
    if (!restored.text.trim()) {
      row.setAttribute(MARK, "error");
      caption.setText(
        tr(uiLanguage, "translation failed"),
        "error",
        tr(uiLanguage, "The local engine returned an empty translation"),
        {
          label: tr(uiLanguage, "Retry"),
          onClick: () => {
            row.removeAttribute(MARK);
            caption.host.remove();
            void handleMessage(row, forced);
          },
        },
      );
      return;
    }
    cache.set(key, restored.text);
    row.setAttribute(MARK, "translated");
    caption.setText(restored.text, "done");
  } catch (error) {
    if (!row.isConnected || !caption.host.isConnected || session.id !== sessionId) return;
    row.setAttribute(MARK, "error");
    const errText = String(error);
    if (errText.includes("not downloaded") || errText.includes("MODEL_NOT_CACHED")) {
      const isModel = settings.engine === "transformers";
      const high = isModel && settings.model === "1.3b";
      caption.setText(
        isModel
          ? high
            ? tr(uiLanguage, "1.3B model not downloaded")
            : tr(uiLanguage, "model not downloaded")
          : tr(uiLanguage, "language pack not downloaded"),
        "error",
        tr(uiLanguage, "{from} → {to}. Download it in place or in Settings.", { from: pair.from, to: pair.to }),
        {
          label: isModel
            ? high
              ? tr(uiLanguage, "Download 1.3B model")
              : tr(uiLanguage, "Download model")
            : tr(uiLanguage, "Download"),
          onClick: () => void downloadForCaption(row, caption, pair),
        },
      );
    } else {
      caption.setText(
        tr(uiLanguage, "translation failed"),
        "error",
        tr(uiLanguage, "The local engine could not translate this message"),
        {
          label: tr(uiLanguage, "Retry"),
          onClick: () => {
            row.removeAttribute(MARK);
            caption.host.remove();
            void handleMessage(row, forced);
          },
        },
      );
    }
  }
}

async function downloadForCaption(
  row: HTMLElement,
  caption: ReturnType<typeof createCaption>,
  pair: Pair,
) {
  if (!caption.host.isConnected) return;
  caption.setText(tr(uiLanguage, "downloading…"), "loading");
  try {
    await engine.prepare(pair, (progress) => {
      if (caption.host.isConnected) {
        caption.setText(tr(uiLanguage, "downloading… {pct}%", { pct: Math.round(progress * 100) }), "loading");
      }
    });
    if (!caption.host.isConnected) return;
    row.removeAttribute(MARK);
    caption.host.remove();
    await refreshReadiness();
    await handleMessage(row, true);
  } catch {
    if (caption.host.isConnected) {
      caption.setText(tr(uiLanguage, "download failed"), "error", tr(uiLanguage, "Try again or open Settings"), {
        label: tr(uiLanguage, "Open Settings"),
        onClick: openSettings,
      });
    }
  }
}

async function handleMessage(row: HTMLElement, force = false) {
  if (row.hasAttribute(MARK) || inFlight.has(row)) return;
  const bubble = bubbleOf(row);
  const text = bubble?.textContent?.trim() ?? "";
  if (!bubble || !text || !hasLetters(text)) return;
  if (bubble.querySelector(".ts-caption-host")) return;

  inFlight.add(row);
  const sessionId = session.id;
  let learnedNewLang = false;

  try {
    // A late mount can hand us several historical messages at once. Detect in
    // DOM order so the first confident label teaches peerLang to the next one;
    // translations remain independently queued in the offscreen worker.
    const detection = await detectQueue.run(async () => {
      const found = await engine.detect(text, {
        country: session.country,
        peerLang: session.peerLang,
        target: settings.target,
      });
      if (
        session.id === sessionId &&
        found &&
        found.conf >= 0.6 &&
        session.peerLang !== found.lang
      ) {
        session.peerLang = found.lang;
        learnedNewLang = true;
        bar.update(true);
        void chrome.storage.local.set({ tsLastPeerLang: found.lang }).catch(() => undefined);
      }
      return found;
    });
    if (!row.isConnected || session.id !== sessionId) return;

    let lang = detection?.lang ?? null;
    if (!lang && (force || session.override === "on")) {
      lang = fallbackLangForSession();
    }

    const supported = !!lang && !!pairFor(lang, settings.target);
    const decision = decide({
      config: settings.autoTranslate,
      override: force ? "on" : session.override,
      lang,
      target: settings.target,
      country: session.country,
      supported,
    });

    if (!decision.translate) {
      clearRowArtifacts(row, bubble);
      if (decision.reason === "not-auto" || decision.reason === "override-off") {
        const action = createAffordance("once", uiLanguage, () => {
          row.removeAttribute(MARK);
          void handleMessage(row, true);
        });
        bubble.append(action);
      } else if (decision.reason === "unsupported") {
        bubble.append(createAffordance("unsupported", uiLanguage));
      }
      row.setAttribute(MARK, decision.reason);
      if (learnedNewLang) reprocessThread(new Set(["no-language"]));
      return;
    }

    const pair = pairFor(lang!, settings.target);
    if (!pair) return;
    clearRowArtifacts(row, bubble);
    row.setAttribute(MARK, "translated");
    if (learnedNewLang) reprocessThread(new Set(["no-language"]));
    await translateInto(bubble, row, text, lang!, pair, force, session.country, sessionId);
  } finally {
    inFlight.delete(row);
  }
}

function reprocessThread(reasons: Set<string> | null) {
  if (!mountedThread || !mountedThread.isConnected) return;
  for (const row of findMessages(mountedThread)) {
    if (sideOf(row) !== "them" || inFlight.has(row)) continue;
    const mark = row.getAttribute(MARK);
    if (reasons !== null && (!mark || !reasons.has(mark))) continue;
    const bubble = bubbleOf(row);
    if (bubble) clearRowArtifacts(row, bubble);
    row.removeAttribute(MARK);
    void handleMessage(row);
  }
}

function handleSystemNote(node: HTMLElement) {
  const text = node.textContent ?? "";
  if (isPeerLeftNote(text)) {
    updateToolbar();
    return;
  }
  if (!isMatchNote(text)) return;
  matchedViaSignal = false;
  resetSession(countryFromText(text));
}

function handleNode(node: HTMLElement) {
  if (node.classList.contains("sys") || node.classList.contains("msg--end")) {
    handleSystemNote(node);
    return;
  }
  if (!node.classList.contains("msg")) return;
  if (sideOf(node) !== "them") return;
  void handleMessage(node);
}

function disconnectThreadObserver() {
  threadObserver?.disconnect();
  threadObserver = null;
}

function isPeerVisible(peer: HTMLElement): boolean {
  return !peer.hidden && !peer.closest("[hidden]");
}

function start(thread: HTMLElement) {
  let peerWasVisible = false;
  let lastPeer = "";

  const syncPeer = () => {
    const peer =
      thread.querySelector<HTMLElement>(SELECTORS.peer) ??
      document.querySelector<HTMLElement>(SELECTORS.peer);
    if (!peer) return;
    if (!isPeerVisible(peer)) {
      peerWasVisible = false;
      lastPeer = "";
      return;
    }
    const text = peer.textContent?.trim() ?? "";
    if (!text || (peerWasVisible && text === lastPeer)) return;
    const newlyVisible = !peerWasVisible;
    peerWasVisible = true;
    lastPeer = text;
    if (newlyVisible && matchedViaSignal) {
      const country = countryFromText(text);
      if (country && !session.country) {
        session.country = country;
        if (!session.manual) resolveSessionMode();
        document.documentElement.dataset.tsCountry = country;
        bar.update(true);
        updateToolbar();
      }
      return;
    }
    handleSystemNote(peer);
  };

  disconnectThreadObserver();
  threadObserver = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") {
        const el = record.target.parentElement?.closest<HTMLElement>(".msg, .sys");
        if (el) handleNode(el);
        continue;
      }
      if (record.type === "attributes") {
        const target = record.target;
        if (target instanceof HTMLElement && target.matches(".msg, .sys")) handleNode(target);
        continue;
      }
      for (const added of record.addedNodes) {
        if (!(added instanceof HTMLElement)) continue;
        if (added.matches(".msg, .sys")) handleNode(added);
        else added.querySelectorAll<HTMLElement>(".msg, .sys").forEach(handleNode);
      }
    }
    syncPeer();
  });
  threadObserver.observe(thread, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["class", "hidden"],
  });

  syncPeer();
  for (const node of thread.querySelectorAll<HTMLElement>(".sys, .msg--end")) {
    handleSystemNote(node);
  }
  for (const row of findMessages(thread)) {
    if (sideOf(row) === "them") void handleMessage(row);
  }
}

/** The site can mount or replace the thread after injection; adopt it then. */
function ensureChat(): boolean {
  const thread = findThread();
  if (!thread) {
    if (chatMounted) {
      disconnectThreadObserver();
      mountedThread = null;
      chatMounted = false;
      sessionActive = false;
      matchedViaSignal = false;
      document.documentElement.dataset.tsCountry = "";
      resetSession(null);
    }
    return false;
  }
  if (chatMounted && thread === mountedThread) return false;
  mountedThread = thread;
  chatMounted = true;
  if (settings.engine === "transformers" && packsReady) void engine.warm();
  start(thread);
  updateToolbar();
  return true;
}

function mountChat(): boolean {
  return ensureChat();
}

function listenForSignals() {
  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const signal = parseSignal((event.data as { __ts_ws?: unknown } | null)?.__ts_ws);
    if (!signal) return;

    document.documentElement.dataset.tsSignal = signal.type;
    if (signal.type === "matched") {
      sessionActive = true;
      matchedViaSignal = true;
      document.documentElement.dataset.tsCountry = signal.country ?? "";
      resetSession(signal.country);
      ensureChat();
    } else if (signal.type === "peer-country") {
      if (signal.country) {
        session.country = signal.country;
        if (!session.manual) resolveSessionMode();
        document.documentElement.dataset.tsCountry = signal.country;
        bar.update(true);
      }
    } else if (signal.type === "waiting" || signal.type === "next" || signal.type === "busy") {
      sessionActive = false;
      matchedViaSignal = false;
      document.documentElement.dataset.tsCountry = "";
      resetSession(null);
    }
    updateToolbar();
  });
  // The page script buffered any frames that arrived before this listener.
  window.postMessage({ __ts_ws_hello: true }, location.origin);
}

function bindNext() {
  if (nextBound) return;
  nextBound = true;
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target as Element | null;
      const nextBtn = target?.closest(SELECTORS.next);
      if (!nextBtn) return;
      // On .chat-page, the first click on "Skip" only arms "Skip?".
      const awaitingConfirm =
        nextBtn.classList.contains("btn-next") &&
        /^\s*skip\b/i.test(nextBtn.textContent ?? "") &&
        !nextBtn.classList.contains("btn-next--confirm");
      if (!awaitingConfirm) {
        matchedViaSignal = false;
        resetSession();
      }
    },
    { capture: true },
  );
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, reply) => {
  const msg = message as { type?: string; value?: unknown };
  if (msg?.type === "ts:state") {
    reply({ override: session.override, country: session.country, target: settings.target });
    return true;
  }
  if (msg?.type === "ts:override" && typeof msg.value === "string") {
    if (msg.value === "on" || msg.value === "off") {
      session.override = msg.value;
      session.manual = true;
    } else if (msg.value === "auto") {
      session.manual = false;
      resolveSessionMode();
    }
    updateToolbar();
    reply({ ok: true });
    return true;
  }
  return false;
});

function syncToolbar() {
  const attached = toolbar.host.isConnected;
  if (settings.showToolbar && !attached && document.body) {
    document.body.append(toolbar.host);
  } else if (!settings.showToolbar && attached) {
    toolbar.host.remove();
  }
}

async function refreshReadiness() {
  try {
    if (settings.engine === "transformers") {
      const probe: Pair = {
        from: settings.target === "en" ? "ja" : "en",
        to: settings.target,
      };
      packsReady = (await engine.availability(probe)) === "available";
    } else if (settings.autoTranslate.mode === "only") {
      const langs = [
        ...new Set(
          settings.autoTranslate.countries
            .flatMap(langsForCountry)
            .filter((l) => LANGUAGES[l] && baseLang(l) !== baseLang(settings.target)),
        ),
      ];
      if (langs.length === 0) {
        packsReady = false;
      } else {
        const checks = await Promise.all(
          langs.slice(0, 6).map((from) => engine.availability({ from, to: settings.target })),
        );
        packsReady = checks.some((status) => status === "available");
      }
    } else {
      const state = await engine.downloaded();
      if (isEngineReadyForTarget("bergamot", settings.target, state)) {
        packsReady = true;
      } else {
        const probe: Pair = {
          from: settings.target === "en" ? "ja" : "en",
          to: settings.target,
        };
        packsReady = (await engine.availability(probe)) === "available";
      }
    }
  } catch {
    packsReady = false;
  }
  updateToolbar();
}

chrome.storage.onChanged.addListener((changes) => {
  const settingsChanged = [
    "target",
    "uiLanguage",
    "autoTranslate",
    "engine",
    "model",
    "showToolbar",
    "onboarded",
  ].some((key) => key in changes);
  if (!settingsChanged) {
    if (changes.tsDownloadedState || changes.tsTfModels) {
      cache.clear();
      void refreshReadiness().then(() => {
        if (settings.engine === "transformers" && packsReady && (chatMounted || sessionActive)) {
          void engine.warm();
        }
        reprocessThread(new Set(["error", "not-auto", "no-language"]));
      });
    }
    return;
  }
  void loadSettings().then(async (next) => {
    const engineChanged = next.engine !== settings.engine || next.model !== settings.model;
    const languageChanged = next.uiLanguage !== settings.uiLanguage;
    const rulesChanged =
      engineChanged ||
      next.target !== settings.target ||
      JSON.stringify(next.autoTranslate) !== JSON.stringify(settings.autoTranslate);
    settings = next;
    uiLanguage = resolveUiLanguage(settings.uiLanguage);
    toolbar.setLanguage(uiLanguage);
    bar.setLanguage(uiLanguage);
    engine.setKind(settings.engine);
    engine.setModel(settings.model);
    if (!session.manual) resolveSessionMode();
    if (engineChanged || changes.tsDownloadedState) cache.clear();
    syncToolbar();
    bar.update();
    await refreshReadiness();
    if (settings.engine === "transformers" && packsReady && (chatMounted || sessionActive)) {
      void engine.warm();
    }
    if (rulesChanged || languageChanged) reprocessThread(null);
  });
});

function watchForChat() {
  const check = () => {
    if (!mountedThread || !mountedThread.isConnected) mountChat();
    else {
      const thread = findThread();
      if (thread && thread !== mountedThread) mountChat();
    }
  };
  const root = document.getElementById("app") ?? document.body;
  if (root) {
    rootObserver?.disconnect();
    rootObserver = new MutationObserver(check);
    rootObserver.observe(root, { childList: true });
  }
  window.addEventListener("popstate", check);
  setInterval(check, 1500);
}

async function init() {
  try {
    settings = await loadSettings();
  } catch {
    settings = DEFAULTS;
  }
  void chrome.storage.local
    .set({ tsLastSeen: { host: location.host, at: Date.now() } })
    .catch(() => undefined);

  uiLanguage = resolveUiLanguage(settings.uiLanguage);
  toolbar.setLanguage(uiLanguage);
  bar.setLanguage(uiLanguage);
  engine.setKind(settings.engine);
  engine.setModel(settings.model);
  resolveSessionMode();
  await refreshReadiness();
  document.body.append(bar.host);
  syncToolbar();
  listenForSignals();
  bindNext();
  if (!mountChat()) updateToolbar();
  watchForChat();
}

void init();
