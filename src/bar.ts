import { makeDraggable } from "./drag";
import type { EngineManager } from "./engine";
import { TARGETS } from "./languages";

export type BarDefaults = { from: string; to: string; peer?: boolean };

export type BarOptions = {
  engine: EngineManager;
  getDefaults(): BarDefaults;
  onInsert(text: string): void;
  onVisibility?(open: boolean): void;
  onOpenSettings?(): void;
  onDownloaded?(): void;
};

const STYLE = `
:host {
  all: initial;
  position: fixed;
  right: 18px;
  bottom: 148px;
  z-index: 2147483646;
  --ink: #221b13;
  --paper: #fffdf8;
  --surface: #ffffff;
  --muted: #6e6255;
  --line: rgba(34, 27, 19, 0.16);
  --accent: #0f6b5f;
  --accent-ink: #ffffff;
  --danger: #b42318;
}
* { box-sizing: border-box; }
.panel {
  width: 348px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--paper);
  color: var(--ink);
  box-shadow: 0 18px 48px rgba(34, 27, 19, 0.18), 0 2px 6px rgba(34, 27, 19, 0.08);
  font: 400 13px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  overflow: hidden;
  display: none;
}
.panel.open { display: block; }
.head {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 10px 10px 14px;
  border-bottom: 1px solid var(--line);
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.head:active { cursor: grabbing; }
.title { font-weight: 600; font-size: 13px; letter-spacing: 0.01em; }

.close {
  all: unset; display: grid; place-items: center; width: 26px; height: 26px;
  margin-left: auto;
  border-radius: 7px; cursor: pointer; color: var(--muted);
}
.close:hover { background: rgba(34, 27, 19, 0.07); color: var(--ink); }
.close:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.close svg { width: 14px; height: 14px; stroke: currentColor; stroke-width: 1.8; fill: none; stroke-linecap: round; }
.body { padding: 12px 14px 14px; }
.row { display: flex; align-items: end; gap: 8px; }
.field { flex: 1; min-width: 0; }
.field > span { display: block; color: var(--muted); font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; margin-bottom: 4px; }
select, textarea {
  width: 100%; font: inherit; color: var(--ink); background: var(--surface);
  border: 1px solid var(--line); border-radius: 9px; padding: 7px 9px;
}
select:focus-visible, textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; border-color: transparent; }
.swap {
  all: unset; display: grid; place-items: center; width: 34px; height: 34px;
  border: 1px solid var(--line); border-radius: 9px; cursor: pointer; color: var(--muted);
  background: var(--surface);
}
.swap:hover { color: var(--ink); background: rgba(34, 27, 19, 0.05); }
.swap:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.swap svg { width: 16px; height: 16px; stroke: currentColor; stroke-width: 1.7; fill: none; stroke-linecap: round; stroke-linejoin: round; }
textarea { margin-top: 10px; min-height: 68px; resize: vertical; }
.actions { display: flex; gap: 8px; margin-top: 10px; }
.primary {
  all: unset; flex: 1; height: 34px; border-radius: 9px; cursor: pointer;
  background: var(--accent); color: var(--accent-ink);
  font-weight: 600; font-size: 12.5px; text-align: center;
}
.primary:hover { background: #0c5a50; }
.primary:active { transform: translateY(1px); }
.primary:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.primary[disabled] { opacity: 0.55; cursor: default; transform: none; }
.ghost {
  all: unset; height: 34px; padding: 0 12px; border-radius: 9px; cursor: pointer;
  border: 1px solid var(--line); color: var(--ink); font-size: 12.5px;
  display: grid; place-items: center;
}
.ghost:hover { background: rgba(34, 27, 19, 0.05); }
.ghost:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.result {
  margin-top: 10px; min-height: 44px; padding: 9px 10px;
  border-radius: 9px; border: 1px solid var(--line);
  background: #fffaf0; color: var(--ink);
  white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px;
}
.warn {
  margin-top: 10px; padding: 10px;
  border: 1px solid rgba(180, 120, 20, 0.4); background: #fff8ec;
  border-radius: 9px; color: #7a4b00; font-size: 12.5px;
}
[hidden] { display: none !important; }
.warn[hidden] { display: none !important; }
.warn-text { margin: 0; }
.warn-actions { display: flex; gap: 8px; margin-top: 8px; }
.warn .primary { flex: 0 0 auto; height: 30px; padding: 0 14px; font-size: 12px; }
.warn .ghost { height: 30px; padding: 0 12px; font-size: 12px; }
.result.empty { color: var(--muted); }
.result.error { color: var(--danger); border-color: rgba(180, 35, 24, 0.35); background: #fff6f5; }
.result-actions { display: flex; gap: 8px; margin-top: 8px; }
.result-actions[hidden] { display: none !important; }
@media (prefers-reduced-motion: no-preference) {
  .primary, .ghost, .swap, .close { transition: background 140ms ease-out, color 140ms ease-out, transform 100ms ease-out; }
}
`;

const ICON_SWAP =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8h11l-3-3M17 16H6l3 3"/></svg>';
const ICON_CLOSE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

export function createBar(options: BarOptions) {
  const host = document.createElement("div");
  host.className = "ts-bar";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;

  const panel = document.createElement("section");
  panel.className = "panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Translate a message");

  const head = document.createElement("header");
  head.className = "head";
  const title = document.createElement("span");
  title.className = "title";
  title.textContent = "Translate";
  const close = document.createElement("button");
  close.className = "close";
  close.type = "button";
  close.innerHTML = ICON_CLOSE;
  close.setAttribute("aria-label", "Close translator");
  head.append(title, close);

  const body = document.createElement("div");
  body.className = "body";

  const langRow = document.createElement("div");
  langRow.className = "row";
  const fromField = document.createElement("label");
  fromField.className = "field";
  const fromLabel = document.createElement("span");
  fromLabel.textContent = "From";
  const fromSelect = document.createElement("select");
  fromSelect.setAttribute("aria-label", "Translate from");
  const toField = document.createElement("label");
  toField.className = "field";
  const toLabel = document.createElement("span");
  toLabel.textContent = "To";
  const toSelect = document.createElement("select");
  toSelect.setAttribute("aria-label", "Translate to");
  const swap = document.createElement("button");
  swap.className = "swap";
  swap.type = "button";
  swap.innerHTML = ICON_SWAP;
  swap.setAttribute("aria-label", "Swap languages");
  fromField.append(fromLabel, fromSelect);
  toField.append(toLabel, toSelect);
  langRow.append(fromField, swap, toField);

  const text = document.createElement("textarea");
  text.placeholder = "Type or paste a message";
  text.setAttribute("aria-label", "Text to translate");

  const actions = document.createElement("div");
  actions.className = "actions";
  const go = document.createElement("button");
  go.className = "primary";
  go.type = "button";
  go.textContent = "Translate";
  actions.append(go);

  const packWarn = document.createElement("div");
  packWarn.className = "warn";
  packWarn.hidden = true;
  packWarn.setAttribute("role", "status");
  const packText = document.createElement("p");
  packText.className = "warn-text";
  const packActions = document.createElement("div");
  packActions.className = "warn-actions";
  const packDownload = document.createElement("button");
  packDownload.className = "primary";
  packDownload.type = "button";
  packDownload.textContent = "Download";
  const packSettings = document.createElement("button");
  packSettings.className = "ghost";
  packSettings.type = "button";
  packSettings.textContent = "Open Settings";
  packActions.append(packDownload, packSettings);
  packWarn.append(packText, packActions);

  const result = document.createElement("div");
  result.className = "result empty";
  result.setAttribute("aria-live", "polite");
  result.textContent = "The translation appears here.";

  const resultActions = document.createElement("div");
  resultActions.className = "result-actions";
  resultActions.hidden = true;
  const copy = document.createElement("button");
  copy.className = "ghost";
  copy.type = "button";
  copy.textContent = "Copy";
  const insert = document.createElement("button");
  insert.className = "ghost";
  insert.type = "button";
  insert.textContent = "Insert into chat";
  resultActions.append(copy, insert);

  body.append(langRow, text, actions, packWarn, result, resultActions);
  panel.append(head, body);
  root.append(style, panel);

  makeDraggable(host, head, "ts:bar.pos");

  for (const select of [fromSelect, toSelect]) {
    select.innerHTML = "";
    for (const { code, label } of TARGETS) {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = label;
      select.append(option);
    }
  }

  host.style.display = "none";

  function readStored(): BarDefaults | null {
    try {
      return JSON.parse(localStorage.getItem("ts:bar.langs") ?? "null") as BarDefaults | null;
    } catch {
      return null;
    }
  }

  let lastResult = "";
  let open = false;

  const isValid = (code: string) => TARGETS.some((entry) => entry.code === code);

  let pendingPair: { from: string; to: string } | null = null;

  function setPackWarning(message: string | null, downloadable = false) {
    packWarn.hidden = !message;
    packText.textContent = message ?? "";
    packDownload.hidden = !downloadable;
    packDownload.disabled = false;
    packSettings.disabled = false;
  }

  function applyDefaults(force = false) {
    const stored = readStored();
    const defaults = options.getDefaults();
    const usePeerTarget = defaults.peer === true;
    let from = stored?.from ?? defaults.from;
    // Once a stranger is known, their language wins over a target persisted
    // from an earlier session. Manual changes still hold while the bar is open.
    let to =
      usePeerTarget && (force || !open)
        ? defaults.to
        : (stored?.to ?? defaults.to);
    if (!isValid(from)) from = isValid(defaults.from) ? defaults.from : "en";
    if (!isValid(to) || to === from) to = from === "en" ? "ja" : "en";
    if (force || !open) {
      fromSelect.value = from;
      toSelect.value = to;
    }
  }

  function setResult(value: string, state: "empty" | "done" | "error") {
    lastResult = state === "done" ? value : "";
    result.hidden = false;
    result.textContent = value;
    result.className = `result ${state === "done" ? "" : state}`;
    resultActions.hidden = state !== "done";
  }

  function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    const { promise: timeout, reject } = Promise.withResolvers<T>();
    const timer = setTimeout(() => reject(new Error(message)), ms);
    return Promise.race([promise.finally(() => clearTimeout(timer)), timeout]);
  }

  async function run() {
    const value = text.value.trim();
    if (!value) {
      setResult("Type something first.", "error");
      return;
    }
    const target = toSelect.value;
    go.disabled = true;
    go.textContent = "Translating…";
    try {
      const source =
        fromSelect.value === "auto"
          ? ((await options.engine.detect(value))?.lang ?? null)
          : fromSelect.value;
      if (!source) throw new Error("detect");

      const pair = { from: source, to: target };
      const availability = await options.engine.availability(pair);
      if (availability !== "available") {
        pendingPair = pair;
        result.hidden = true;
        resultActions.hidden = true;
        const isModel = options.engine.kind === "transformers";
        if (availability === "unavailable") {
          setPackWarning(
            `No released ${isModel ? "model" : "pack"} for ${source} → ${target}. Swap the languages or choose another pair.`,
          );
        } else {
          packDownload.textContent = isModel
            ? options.engine.model === "1.3b"
              ? "Download 1.3B model"
              : "Download model"
            : "Download pack";
          setPackWarning(
            `${isModel ? "The NLLB model isn't" : "The language pack isn't"} downloaded for ${source} → ${target}.`,
            true,
          );
        }
        return;
      }
      pendingPair = null;
      setPackWarning(null);

      const translated = await withTimeout(
        options.engine.translate(pair, value),
        120_000,
        "translate",
      );
      setResult(translated, "done");
    } catch (error) {
      const msg = String(error);
      if (msg.includes("not downloaded") || msg.includes("MODEL_NOT_CACHED")) {
        result.hidden = true;
        const isModel = options.engine.kind === "transformers";
        setPackWarning(
          isModel
            ? "The NLLB model isn't downloaded for this pair."
            : "The language pack isn't downloaded for this pair.",
          true,
        );
        packDownload.textContent = isModel
          ? options.engine.model === "1.3b"
            ? "Download 1.3B model"
            : "Download model"
          : "Download pack";
      } else if (error instanceof Error && error.message === "translate") {
        setResult("Translation timed out — the local model may still be loading. Try again.", "error");
      } else {
        setResult("Couldn't translate this pair. Try another language.", "error");
      }
    } finally {
      go.disabled = false;
      go.textContent = "Translate";
    }
  }

  function show() {
    open = true;
    host.style.display = "block";
    panel.classList.add("open");
    options.onVisibility?.(true);
    applyDefaults(true);
    text.focus();
  }

  function hide() {
    if (!open) return;
    open = false;
    panel.classList.remove("open");
    host.style.display = "none";
    options.onVisibility?.(false);
  }

  close.addEventListener("click", hide);
  swap.addEventListener("click", () => {
    const from = fromSelect.value;
    const to = toSelect.value;
    if (from !== "auto") fromSelect.value = to;
    toSelect.value = from === "auto" ? toSelect.value : from;
    persistLangs();
  });
  fromSelect.addEventListener("change", () => {
    pendingPair = null;
    setPackWarning(null);
    result.hidden = false;
    persistLangs();
  });
  toSelect.addEventListener("change", () => {
    pendingPair = null;
    setPackWarning(null);
    result.hidden = false;
    persistLangs();
  });
  text.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") void run();
  });
  go.addEventListener("click", () => void run());
  packSettings.addEventListener("click", () => options.onOpenSettings?.());
  packDownload.addEventListener("click", async () => {
    if (!pendingPair) return;
    const pair = pendingPair;
    packDownload.disabled = true;
    packSettings.disabled = true;
    packText.textContent = "Downloading… 0%";
    try {
      await withTimeout(
        options.engine.prepare(pair, (progress) => {
          packText.textContent = `Downloading… ${Math.round(progress * 100)}%`;
        }),
        900_000,
        "download",
      );
      pendingPair = null;
      setPackWarning(null);
      options.onDownloaded?.();
      await run();
    } catch {
      packDownload.disabled = false;
      packSettings.disabled = false;
      packText.textContent = "Download failed. Check your connection or open Settings.";
    }
  });
  copy.addEventListener("click", () => {
    if (lastResult) void navigator.clipboard.writeText(lastResult);
    copy.textContent = "Copied";
    setTimeout(() => (copy.textContent = "Copy"), 1200);
  });
  insert.addEventListener("click", () => {
    if (!lastResult) return;
    options.onInsert(lastResult);
    insert.textContent = "Inserted";
    setTimeout(() => (insert.textContent = "Insert into chat"), 1200);
  });

  function persistLangs() {
    try {
      localStorage.setItem(
        "ts:bar.langs",
        JSON.stringify({ from: fromSelect.value, to: toSelect.value }),
      );
    } catch {
      /* ignore */
    }
  }

  return {
    host,
    open: show,
    close: hide,
    toggle() {
      if (open) hide();
      else show();
    },
    isOpen: () => open,
    update(force = false) {
      if (!open || force) applyDefaults(force);
    },
  };
}
