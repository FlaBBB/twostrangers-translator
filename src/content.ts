import { findInput, findThread } from "./adapter";
import { createAffordance } from "./affordance";
import { bubbleOf, sideOf } from "./adapter";
import { badgeFor, createCaption } from "./caption";
import { createEngine, type Pair } from "./engine";
import { decide } from "./gate";
import { LANGUAGES, baseLang } from "./languages";
import { hasLetters, mask, unmask } from "./mask";
import { createPill } from "./pill";
import { countryFromText, createSession, isMatchNote, isPeerLeftNote, type Session } from "./session";
import { loadSettings, type Settings } from "./settings";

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

const pill = createPill({
  onCycle() {
    session.override = session.override === "auto" ? "on" : session.override === "on" ? "off" : "auto";
    updatePill();
  },
  onSetup() {
    chrome.runtime.openOptionsPage().catch(() => undefined);
  },
});

function updatePill(error?: string) {
  pill.update({
    mode: session.override,
    target: settings?.target ?? "en",
    country: session.country,
    setup: !settings?.onboarded,
    error,
  });
}

function resetSession(country: string | null = null) {
  session = createSession();
  session.country = country;
  updatePill();
}

function attachCaption(bubble: HTMLElement, badge: string) {
  const caption = createCaption(badge);
  bubble.append(caption.host);
  return caption;
}

async function translateInto(
  bubble: HTMLElement,
  text: string,
  lang: string,
  pair: Pair,
  forced: boolean,
  country: string | null,
) {
  const key = `${pair.from}>${pair.to}:${text}`;
  const caption = attachCaption(
    bubble,
    forced ? "•" : country && badgeFor({ translate: true, reason: "auto" }, lang, country) === country ? country : lang.toUpperCase(),
  );
  caption.setText("translating…", "loading");

  const cached = cache.get(key);
  if (cached) {
    caption.setText(cached, "done");
    return;
  }

  const masked = mask(text);
  try {
    const raw = await engine.translate(pair, masked.text);
    const restored = unmask(raw, masked.slots);
    if (!restored.ok) {
      caption.setText("couldn't translate links safely", "error", "Protected parts were lost in translation");
      return;
    }
    cache.set(key, restored.text);
    if (caption.host.isConnected) caption.setText(restored.text, "done");
  } catch {
    if (caption.host.isConnected) {
      caption.setText("translation failed", "error", "Tap the message again after the language pack finishes downloading");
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
    policy: settings.autoTranslate,
    override: force ? "on" : session.override,
    lang,
    target: settings.target,
    country: session.country,
    supported,
  });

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
  await translateInto(bubble, text, lang!, pair, force, session.country);
}

function handleSystemNote(node: HTMLElement) {
  const text = node.textContent ?? "";
  if (isPeerLeftNote(text)) {
    updatePill();
    return;
  }
  if (!isMatchNote(text)) return;
  const country = countryFromText(text);
  resetSession(country);
}

function handleNode(node: HTMLElement) {
  if (node.classList.contains("sys")) {
    handleSystemNote(node);
    return;
  }
  if (!node.classList.contains("msg")) return;
  if (sideOf(node) !== "them") return;
  void handleMessage(node);
}

function start(thread: HTMLElement) {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const added of record.addedNodes) {
        if (added instanceof HTMLElement) handleNode(added);
      }
      for (const removed of record.removedNodes) {
        if (removed instanceof HTMLElement && removed.classList.contains("msg")) {
          // Session ended or the site cleared the thread; state is reset by the next match note.
        }
      }
    }
  });
  observer.observe(thread, { childList: true, subtree: false });

  const next = document.querySelector<HTMLElement>("#nextBtn");
  next?.addEventListener("click", () => resetSession(), { capture: true });

  document.querySelectorAll<HTMLElement>(".msg.them").forEach((row) => void handleMessage(row));
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, reply) => {
  const msg = message as { type?: string; value?: unknown };
  if (msg?.type === "ts:state") {
    reply({ override: session.override, country: session.country, target: settings?.target });
    return true;
  }
  if (msg?.type === "ts:override" && typeof msg.value === "string") {
    session.override = msg.value === "on" || msg.value === "off" ? msg.value : "auto";
    updatePill();
    reply({ ok: true });
    return true;
  }
  return false;
});

chrome.storage.onChanged.addListener(() => {
  void loadSettings().then((next) => {
    settings = next;
    updatePill();
  });
});

async function init() {
  const thread = findThread();
  if (!thread) return;
  settings = await loadSettings();
  document.body.append(pill.host);
  updatePill();
  start(thread);
  void findInput(); // composer presence is part of the canary; no behaviour yet
  const probe = await engine.availability({ from: "ja", to: settings.target });
  if (probe === "unavailable") {
    updatePill("This browser has no on-device translator. Chrome 138+ on desktop is required.");
  }
}

void init();
