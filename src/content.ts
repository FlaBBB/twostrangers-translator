import { SELECTORS, bubbleOf, findInput, findMessages, findThread, sideOf } from "./adapter";
import { createAffordance } from "./affordance";
import { createBar } from "./bar";
import { badgeFor, createCaption } from "./caption";
import { createEngine, type Pair } from "./engine";
import { parseSignal } from "./signal";
import { decide } from "./gate";
import { LANGUAGES, baseLang, replyTargetFor } from "./languages";
import { hasLetters, mask, unmask } from "./mask";
import { countryFromText, createSession, isMatchNote, isPeerLeftNote, type Session } from "./session";
import { DEFAULTS, loadSettings, type Settings } from "./settings";
import { createToolbar } from "./toolbar";

const MARK = "data-ts-done";
const cache = new Map<string, string>();

function pairFor(lang: string, target: string): Pair | null {
  const exact = LANGUAGES[lang] ? lang : LANGUAGES[baseLang(lang)] ? baseLang(lang) : null;
  if (!exact || !LANGUAGES[target] || exact === target) return null;
  return { from: exact, to: target };
}

const engine = createEngine();
let settings: Settings;
let session: Session = createSession();
let packsReady = false;

function openSettings() {
  chrome.runtime.sendMessage({ type: "ts:open-settings" }).catch(() => undefined);
}

const bar = createBar({
  engine,
  getDefaults: () => ({
    from: settings?.target ?? "en",
    to: replyTargetFor(
      session.country,
      session.peerLang ?? (settings?.target === "en" ? "ja" : "en"),
    ),
  }),
  onOpenSettings: openSettings,
  onInsert(text) {
    const input = findInput();
    if (!input) return;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  },
  onVisibility(open) {
    if (open && settings?.engine === "transformers") void engine.warm();
    updateToolbar();
  },
});

const toolbar = createToolbar({
  onCycle() {
    if (!chatMounted && !sessionActive) return;
    session.override =
      session.override === "auto" ? "on" : session.override === "on" ? "off" : "auto";
    updateToolbar();
  },
  onToggleBar() {
    bar.toggle();
    updateToolbar();
  },
  onOpenSettings: openSettings,
});

let chatMounted = false;
let sessionActive = false;
let mountedThread: HTMLElement | null = null;
let nextBound = false;

function updateToolbar(error?: string) {
  toolbar.update({
    mode: session.override,
    target: settings?.target ?? "en",
    country: session.country,
    ready: chatMounted || sessionActive,
    setup: !settings?.onboarded,
    barOpen: bar.isOpen(),
    error,
    notice: packsReady
      ? undefined
      : settings?.engine === "transformers"
        ? settings?.model === "1.3b"
          ? "Download the 1.3B model in Settings — translation is off"
          : "Download the model in Settings — translation is off"
        : "Download packs in Settings — translation is off",
    noticeShort:
      settings?.engine === "transformers"
        ? settings?.model === "1.3b"
          ? "Download 1.3B model"
          : "Download model"
        : "Download packs",
  });
}

function resetSession(country: string | null = null) {
  session = createSession();
  session.country = country;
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

async function translateInto(
  bubble: HTMLElement,
  row: HTMLElement,
  text: string,
  lang: string,
  pair: Pair,
  forced: boolean,
  country: string | null,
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
  caption.setText("translating…", "loading");

  const cached = cache.get(key);
  if (cached) {
    caption.setText(cached, "done");
    return;
  }

  const availability = await engine.availability(pair);
  if (availability !== "available") {
    const unavailable = availability === "unavailable";
    const isModel = settings?.engine === "transformers";
    const high = isModel && settings?.model === "1.3b";
    caption.setText(
      unavailable
        ? "no language pack for this pair"
        : isModel
          ? high
            ? "1.3B model not downloaded"
            : "model not downloaded"
          : "language pack not downloaded",
      "error",
      unavailable
        ? `${pair.from} → ${pair.to} has no released Bergamot model.`
        : `${pair.from} → ${pair.to}. Download it in place.`,
      unavailable
        ? { label: "Open Settings", onClick: openSettings }
        : {
            label: isModel ? (high ? "Download 1.3B model" : "Download model") : "Download",
            onClick: () => void downloadForCaption(row, caption, pair),
          },
    );
    return;
  }

  const masked = mask(text);
  try {
    const raw = await withTimeout(engine.translate(pair, masked.text), 30_000);
    const restored = unmask(raw, masked.slots);
    if (!restored.ok) {
      caption.setText("couldn't translate links safely", "error", "Protected parts were lost in translation");
      return;
    }
    cache.set(key, restored.text);
    if (caption.host.isConnected) caption.setText(restored.text, "done");
  } catch (error) {
    if (!caption.host.isConnected) return;
    if (String(error).includes("not downloaded")) {
      caption.setText(
        "language pack not downloaded",
        "error",
        `${pair.from} → ${pair.to}. Download it in Settings first.`,
        { label: "Open Settings", onClick: openSettings },
      );
    } else {
      caption.setText("translation failed", "error", "The local engine could not translate this message");
    }
  }
}

async function downloadForCaption(
  row: HTMLElement,
  caption: ReturnType<typeof createCaption>,
  pair: Pair,
) {
  if (!caption.host.isConnected) return;
  caption.setText("downloading…", "loading");
  try {
    await engine.prepare(pair, (progress) => {
      if (caption.host.isConnected) {
        caption.setText(`downloading… ${Math.round(progress * 100)}%`, "loading");
      }
    });
    if (!caption.host.isConnected) return;
    row.removeAttribute(MARK);
    caption.host.remove();
    await handleMessage(row, true);
  } catch {
    if (caption.host.isConnected) {
      caption.setText("download failed", "error", "Try again or open Settings", {
        label: "Open Settings",
        onClick: openSettings,
      });
    }
  }
}

async function handleMessage(row: HTMLElement, force = false) {
  if (row.hasAttribute(MARK)) return;
  const bubble = bubbleOf(row);
  const text = bubble?.textContent?.trim() ?? "";
  if (!bubble || !text || !hasLetters(text)) return;
  if (bubble.querySelector(".ts-caption-host")) return;

  const detection = await engine.detect(text);
  const lang = detection?.lang ?? null;
  const supported = !!lang && !!pairFor(lang, settings.target);
  const decision = decide({
    config: settings.autoTranslate,
    override: force ? "on" : session.override,
    lang,
    target: settings.target,
    country: session.country,
    supported,
  });

  if (lang && detection && detection.conf >= 0.6 && session.peerLang !== lang) {
    session.peerLang = lang;
    bar.update();
    void chrome.storage.local.set({ tsLastPeerLang: lang }).catch(() => undefined);
  }

  if (!decision.translate) {
    if (decision.reason === "not-auto" || decision.reason === "override-off") {
      const action = createAffordance("once", () => {
        row.removeAttribute(MARK);
        void handleMessage(row, true);
      });
      bubble.append(action);
    } else if (decision.reason === "unsupported") {
      bubble.append(createAffordance("unsupported"));
    }
    row.setAttribute(MARK, decision.reason);
    return;
  }

  const pair = pairFor(lang!, settings.target);
  if (!pair) return;
  row.setAttribute(MARK, "translated");
  await translateInto(bubble, row, text, lang!, pair, force, session.country);
}

function handleSystemNote(node: HTMLElement) {
  const text = node.textContent ?? "";
  if (isPeerLeftNote(text)) {
    updateToolbar();
    return;
  }
  if (!isMatchNote(text)) return;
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

function mountChat(): boolean {
  return ensureChat();
}

function start(thread: HTMLElement) {
  let lastPeer = "";
  const syncPeer = () => {
    const peer =
      thread.querySelector<HTMLElement>(SELECTORS.peer) ??
      document.querySelector<HTMLElement>(SELECTORS.peer);
    const text = peer?.textContent?.trim() ?? "";
    if (!peer || !text || text === lastPeer) return;
    lastPeer = text;
    handleSystemNote(peer);
  };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const added of record.addedNodes) {
        if (!(added instanceof HTMLElement)) continue;
        if (added.matches(".msg, .sys")) handleNode(added);
        else added.querySelectorAll<HTMLElement>(".msg, .sys").forEach(handleNode);
      }
    }
    syncPeer();
  });
  observer.observe(thread, { childList: true, subtree: true, characterData: true });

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
  if (!thread) return false;
  if (chatMounted && thread === mountedThread) return false;
  mountedThread = thread;
  chatMounted = true;
  if (settings?.engine === "transformers") void engine.warm();
  start(thread);
  updateToolbar();
  return true;
}

function listenForSignals() {
  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const signal = parseSignal((event.data as { __ts_ws?: unknown } | null)?.__ts_ws);
    if (!signal) return;

    document.documentElement.dataset.tsSignal = signal.type;
    if (signal.type === "matched") {
      sessionActive = true;
      document.documentElement.dataset.tsCountry = signal.country ?? "";
      resetSession(signal.country);
      ensureChat();
    } else if (signal.type === "waiting" || signal.type === "next" || signal.type === "stop") {
      sessionActive = false;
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
      if (target?.closest(SELECTORS.next)) resetSession();
    },
    { capture: true },
  );
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, reply) => {
  const msg = message as { type?: string; value?: unknown };
  if (msg?.type === "ts:state") {
    reply({ override: session.override, country: session.country, target: settings?.target });
    return true;
  }
  if (msg?.type === "ts:override" && typeof msg.value === "string") {
    session.override = msg.value === "on" || msg.value === "off" ? msg.value : "auto";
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
  const probe: Pair = {
    from: settings.target === "en" ? "ja" : "en",
    to: settings.target,
  };
  try {
    packsReady = (await engine.availability(probe)) === "available";
  } catch {
    packsReady = false;
  }
  updateToolbar();
}

chrome.storage.onChanged.addListener((changes) => {
  const settingsChanged = [
    "target",
    "autoTranslate",
    "engine",
    "model",
    "showToolbar",
    "onboarded",
  ].some((key) => key in changes);
  if (!settingsChanged) {
    if (changes.tsDownloadedState || changes.tsTfModels) {
      cache.clear();
      if (settings.engine === "transformers" && (chatMounted || sessionActive)) void engine.warm();
      void refreshReadiness();
    }
    return;
  }
  void loadSettings().then(async (next) => {
    const engineChanged = next.engine !== settings.engine || next.model !== settings.model;
    settings = next;
    engine.setKind(settings.engine);
    engine.setModel(settings.model);
    if (engineChanged || changes.tsDownloadedState) cache.clear();
    if (settings.engine === "transformers" && (chatMounted || sessionActive)) void engine.warm();
    syncToolbar();
    bar.update(true);
    await refreshReadiness();
  });
});

function watchForChat() {
  // A site update can add or replace #thread without a navigation. A light
  // poll is cheaper and more reliable than observing every mutation of the app.
  setInterval(() => {
    if (!mountedThread || !mountedThread.isConnected) mountChat();
    else {
      const thread = findThread();
      if (thread && thread !== mountedThread) mountChat();
    }
  }, 1500);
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

  engine.setKind(settings.engine);
  engine.setModel(settings.model);
  document.body.append(bar.host);
  syncToolbar();
  listenForSignals();
  bindNext();
  if (!mountChat()) updateToolbar();
  watchForChat();
  await refreshReadiness();
}

void init();
