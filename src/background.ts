import { detectLocally } from "./detector";
import type { DetectHint } from "./engine";

const OFFSCREEN_URL = "offscreen.html";

type OffscreenApi = typeof chrome.offscreen & { hasDocument?: () => Promise<boolean> };

let creating: Promise<void> | null = null;
let ensuring: Promise<void> | null = null;
let offscreenReady = false;
const downloadTabs = new Map<number, number>();

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** createDocument resolves before the page's module registers its listener. */
async function pingOffscreen(): Promise<boolean> {
  try {
    const reply = (await chrome.runtime.sendMessage({
      target: "ts-offscreen",
      type: "ts:engine:ping",
    })) as { ok?: boolean } | undefined;
    return reply?.ok === true;
  } catch {
    return false;
  }
}

async function waitForOffscreen(): Promise<void> {
  if (await pingOffscreen()) return;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    await sleep(100);
    if (await pingOffscreen()) return;
  }
  throw new Error("The local translation engine did not start.");
}

async function hasOffscreenDocument(): Promise<boolean> {
  const contexts = chrome.runtime.getContexts
    ? await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] })
    : [];
  return (
    contexts.length > 0 ||
    Boolean(!chrome.runtime.getContexts && (await (chrome.offscreen as OffscreenApi).hasDocument?.()))
  );
}

/** One offscreen document for every caller; parallel requests share the lock. */
async function ensureOffscreen(): Promise<void> {
  const documentExists = await hasOffscreenDocument();
  if (!documentExists) offscreenReady = false;
  if (offscreenReady) return;

  ensuring ??= (async () => {
    if (!(await hasOffscreenDocument())) {
      creating ??= chrome.offscreen
        .createDocument({
          url: OFFSCREEN_URL,
          reasons: [chrome.offscreen.Reason.WORKERS],
          justification: "Run the local translation engines on downloaded models.",
        })
        .catch((error: unknown) => {
          if (!String(error).includes("Only a single offscreen")) throw error;
        })
        .finally(() => {
          creating = null;
        });
      await creating;
    }
    await waitForOffscreen();
    offscreenReady = true;
  })().finally(() => {
    ensuring = null;
  });

  await ensuring;
}

async function forwardToOffscreen(msg: Record<string, unknown>): Promise<unknown> {
  await ensureOffscreen();
  try {
    return await chrome.runtime.sendMessage({ ...msg, target: "ts-offscreen" });
  } catch (error) {
    const text = String(error);
    if (/Receiving end does not exist|Could not establish connection|message port closed/i.test(text)) {
      offscreenReady = false;
      await ensureOffscreen();
      return chrome.runtime.sendMessage({ ...msg, target: "ts-offscreen" });
    }
    throw error;
  }
}

const FORWARD = new Set([
  "ts:engine:translate",
  "ts:engine:download",
  "ts:engine:delete",
  "ts:engine:status",
  "ts:engine:model-status",
  "ts:engine:registry",
  "ts:engine:unload",
  "ts:engine:warm",
  "ts:engine:webgpu",
]);

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("options.html?welcome=1") });
  }
});

chrome.action.onClicked.addListener(() => {
  void chrome.runtime.openOptionsPage();
});

chrome.runtime.onMessage.addListener((message: unknown, sender, reply) => {
  const msg = message as { type?: string; target?: string; id?: number };
  if (msg?.target === "ts-offscreen") return false;

  if (msg?.type === "ts:engine:progress" && typeof msg.id === "number") {
    const tabId = downloadTabs.get(msg.id);
    if (typeof tabId === "number") {
      void chrome.tabs.sendMessage(tabId, message).catch(() => undefined);
    }
    return false;
  }

  if (msg?.type === "ts:open-settings") {
    void chrome.runtime.openOptionsPage();
    reply({ ok: true });
    return true;
  }

  // Run detection in the service worker so ONNX compilation/inference in the
  // offscreen document can never block or time out language detection.
  if (msg?.type === "ts:engine:detect") {
    const text = String((message as { text?: unknown }).text ?? "");
    const hint = (message as { hint?: DetectHint }).hint;
    reply({ ok: true, value: detectLocally(text, hint) });
    return true;
  }

  // Offscreen documents get only a partial chrome.runtime; storage lives here.
  if (msg?.type === "ts:store:get") {
    const keys = Array.isArray((message as { keys?: unknown }).keys)
      ? (message as { keys: string[] }).keys
      : [];
    void chrome.storage.local.get(keys).then((value) => reply({ ok: true, value }));
    return true;
  }
  if (msg?.type === "ts:store:set") {
    const values = (message as { values?: Record<string, unknown> }).values ?? {};
    void chrome.storage.local.set(values).then(() => reply({ ok: true }));
    return true;
  }

  if (!msg?.type || !FORWARD.has(msg.type)) return false;

  const downloadId =
    msg.type === "ts:engine:download" && typeof msg.id === "number" && typeof sender.tab?.id === "number"
      ? msg.id
      : null;
  if (downloadId !== null && typeof sender.tab?.id === "number") {
    downloadTabs.set(downloadId, sender.tab.id);
  }

  void forwardToOffscreen(message as Record<string, unknown>)
    .then(reply)
    .catch((error: unknown) => reply({ ok: false, error: { message: String(error) } }))
    .finally(() => {
      if (downloadId !== null) downloadTabs.delete(downloadId);
    });
  return true;
});
