const OFFSCREEN_URL = "offscreen.html";

type OffscreenApi = typeof chrome.offscreen & { hasDocument?: () => Promise<boolean> };

let creating: Promise<void> | null = null;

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
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await sleep(100);
    if (await pingOffscreen()) return;
  }
  throw new Error("The local translation engine did not start.");
}

/** One offscreen document for every caller; parallel requests share the lock. */
async function ensureOffscreen(): Promise<void> {
  const contexts = chrome.runtime.getContexts
    ? await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] })
    : [];
  const documentExists =
    contexts.length > 0 ||
    (!chrome.runtime.getContexts && (await (chrome.offscreen as OffscreenApi).hasDocument?.()));

  if (!documentExists) {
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

  // Always wait: an existing document may still be evaluating its module.
  await waitForOffscreen();
}

const FORWARD = new Set([
  "ts:engine:translate",
  "ts:engine:detect",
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

chrome.runtime.onMessage.addListener((message: unknown, _sender, reply) => {
  const msg = message as { type?: string; target?: string };
  if (msg?.target === "ts-offscreen") return false;

  if (msg?.type === "ts:open-settings") {
    void chrome.runtime.openOptionsPage();
    reply({ ok: true });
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

  void ensureOffscreen()
    .then(() => chrome.runtime.sendMessage({ ...msg, target: "ts-offscreen" }))
    .then(reply)
    .catch((error: unknown) => reply({ ok: false, error: { message: String(error) } }));
  return true;
});
