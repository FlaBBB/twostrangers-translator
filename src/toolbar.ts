import { makeDraggable } from "./drag";
import type { CaptionMode } from "./gate";
import { tr } from "./i18n";
import { uiDirection, type UiLanguage } from "./locale";

export type ToolbarState = {
  mode: CaptionMode;
  target: string;
  country: string | null;
  ready: boolean;
  setup: boolean;
  barOpen: boolean;
  error?: string;
  notice?: string;
  noticeShort?: string;
};

export type ToolbarHandlers = {
  onCycle(): void;
  onToggleBar(): void;
  onOpenSettings(): void;
};

const ICONS = {
  gear:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 13.5a7.7 7.7 0 0 0 0-3l2-1.5-2-3.5-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 3h-4l-.4 2.5a7.6 7.6 0 0 0-2.6 1.5l-2.4-1-2 3.5 2 1.5a7.7 7.7 0 0 0 0 3l-2 1.5 2 3.5 2.4-1a7.6 7.6 0 0 0 2.6 1.5L10 21h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.5-2-1.5Z"/></svg>',
  grip:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6" cy="4" r="1"/><circle cx="10" cy="4" r="1"/><circle cx="6" cy="8" r="1"/><circle cx="10" cy="8" r="1"/><circle cx="6" cy="12" r="1"/><circle cx="10" cy="12" r="1"/></svg>',
  collapse:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
};

const STYLE = `
:host {
  all: initial;
  position: fixed;
  right: 18px;
  bottom: 96px;
  z-index: 2147483647;
  --ink: #221b13;
  --paper: #fffdf8;
  --muted: #6e6255;
  --line: rgba(34, 27, 19, 0.16);
  --accent: #0f6b5f;
  --accent-ink: #ffffff;
  --danger: #b42318;
}
.bar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--paper);
  color: var(--ink);
  box-shadow: 0 6px 24px rgba(34, 27, 19, 0.14), 0 1px 2px rgba(34, 27, 19, 0.08);
  font: 500 12px/1 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  user-select: none;
}
button { all: unset; box-sizing: border-box; cursor: pointer; }
.grip {
  display: grid; place-items: center;
  width: 22px; height: 32px; border-radius: 8px;
  color: var(--muted); cursor: grab; opacity: 0.7;
  touch-action: none;
}
.grip:active { cursor: grabbing; }
.grip svg { width: 14px; height: 14px; fill: currentColor; }
.state {
  display: flex; align-items: center; gap: 7px;
  height: 32px; padding: 0 10px 0 8px; border-radius: 9px;
}
.state:hover, .icon:hover, .action:hover { background: rgba(34, 27, 19, 0.06); }
.state:active, .icon:active, .action:active { transform: scale(0.97); }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }
.dot.off { background: #9a8d7d; }
.dot.err { background: var(--danger); }
.label { letter-spacing: 0.01em; }
.target { color: var(--muted); font-variant-numeric: tabular-nums; letter-spacing: 0.04em; }
.icon {
  display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px;
  color: var(--ink);
}
.icon[aria-pressed="true"] { background: rgba(15, 107, 95, 0.1); color: var(--accent); }
.action {
  height: 32px; padding: 0 9px; border-radius: 9px;
  color: var(--accent); font-weight: 650; font-size: 12px; letter-spacing: 0.01em;
}
.action[aria-pressed="true"] { background: rgba(15, 107, 95, 0.12); }
.icon svg, .state svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.icon svg path, .icon svg rect, .state svg path, .state svg rect { vector-effect: non-scaling-stroke; }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.setup {
  height: 26px; margin-left: 2px; padding: 0 10px; border-radius: 8px;
  background: var(--accent); color: var(--accent-ink);
  font-weight: 600; font-size: 11px; letter-spacing: 0.01em;
}
.setup[hidden] { display: none !important; }
.collapse { color: var(--muted); }
.collapse:hover { color: var(--ink); }
.bar[data-collapsed="1"] { padding: 3px; border-radius: 50%; }
.bar[data-collapsed="1"] .grip,
.bar[data-collapsed="1"] .state,
.bar[data-collapsed="1"] .action,
.bar[data-collapsed="1"] .icon:not(.collapse),
.bar[data-collapsed="1"] .setup { display: none; }
.collapse .logo { display: none; width: 26px; height: 26px; border-radius: 7px; }
.bar[data-collapsed="1"] .collapse { color: var(--ink); width: 38px; height: 38px; }
.bar[data-collapsed="1"] .collapse svg { display: none; }
.bar[data-collapsed="1"] .collapse .logo { display: block; }
[data-dragging="1"] { cursor: grabbing; }
@media (prefers-reduced-motion: no-preference) {
  .state, .icon, .action, .setup { transition: background 140ms ease-out, transform 140ms ease-out; }
}
`;

export function createToolbar(handlers: ToolbarHandlers, initialLanguage: UiLanguage = "en") {
  let language = initialLanguage;
  const host = document.createElement("div");
  host.className = "ts-toolbar";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;

  const bar = document.createElement("div");
  bar.className = "bar";

  const grip = document.createElement("span");
  grip.className = "grip";
  grip.setAttribute("aria-hidden", "true");
  grip.innerHTML = ICONS.grip;

  const state = document.createElement("button");
  state.className = "state";
  state.type = "button";
  const dot = document.createElement("span");
  dot.className = "dot";
  const label = document.createElement("span");
  label.className = "label";
  const target = document.createElement("span");
  target.className = "target";
  state.append(dot, label, target);

  const openBar = document.createElement("button");
  openBar.className = "action";
  openBar.type = "button";
  openBar.textContent = "Translate";
  openBar.setAttribute("aria-pressed", "false");

  const settings = document.createElement("button");
  settings.className = "icon";
  settings.type = "button";
  settings.innerHTML = ICONS.gear;

  const setup = document.createElement("button");
  setup.className = "setup";
  setup.type = "button";
  setup.hidden = true;

  const collapse = document.createElement("button");
  collapse.className = "icon collapse";
  collapse.type = "button";
  collapse.innerHTML = ICONS.collapse;
  const logo = document.createElement("img");
  logo.className = "logo";
  logo.src = chrome.runtime.getURL("icons/icon-32.png");
  logo.alt = "";
  logo.width = 26;
  logo.height = 26;
  collapse.append(logo);

  bar.append(grip, state, openBar, settings, setup, collapse);
  root.append(style, bar);
  host.append();

  state.addEventListener("click", () => {
    if (noticeActive) handlers.onOpenSettings();
    else handlers.onCycle();
  });
  openBar.addEventListener("click", handlers.onToggleBar);
  settings.addEventListener("click", handlers.onOpenSettings);
  setup.addEventListener("click", handlers.onOpenSettings);

  const gripDrag = makeDraggable(host, grip, "ts:toolbar.pos");
  makeDraggable(host, collapse, "ts:toolbar.pos");

  let collapsed = false;
  try {
    collapsed = localStorage.getItem("ts:toolbar.collapsed") === "1";
  } catch {
    /* ignore */
  }

  function applyStatic() {
    host.dir = uiDirection(language);
    grip.title = tr(language, "Drag to move");
    openBar.textContent = tr(language, "Translate");
    openBar.title = tr(language, "Translate a message");
    openBar.setAttribute("aria-label", tr(language, "Open translation bar"));
    settings.title = tr(language, "Settings");
    settings.setAttribute("aria-label", tr(language, "Open settings"));
    setup.textContent = tr(language, "Set up");
    collapse.title = tr(language, collapsed ? "Show toolbar" : "Hide toolbar");
    collapse.setAttribute("aria-label", tr(language, collapsed ? "Show toolbar" : "Hide toolbar"));
    collapse.setAttribute("aria-expanded", String(!collapsed));
  }

  function applyCollapsed(reclamp = false) {
    bar.dataset.collapsed = collapsed ? "1" : "0";
    applyStatic();
    if (reclamp && !collapsed) requestAnimationFrame(gripDrag.refresh);
  }

  collapse.addEventListener("click", () => {
    collapsed = !collapsed;
    try {
      localStorage.setItem("ts:toolbar.collapsed", collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
    applyCollapsed(true);
  });

  applyCollapsed();

  let noticeActive = false;
  let lastState: ToolbarState | null = null;

  function update(next: ToolbarState) {
    lastState = next;
    const modeLabel = next.mode === "on" ? tr(language, "On") : tr(language, "Off");
    noticeActive = Boolean(next.notice);
    if (noticeActive) {
      state.disabled = false;
      label.textContent = next.noticeShort ?? tr(language, "Download packs");
      target.textContent = "";
      state.title = next.notice!;
      dot.className = "dot err";
      state.setAttribute("aria-pressed", "false");
    } else {
      state.disabled = !next.ready;
      label.textContent = next.ready ? modeLabel : tr(language, "No chat");
      target.textContent = next.ready ? next.target.toUpperCase() : "";
      dot.className = `dot${next.error ? " err" : !next.ready || next.mode === "off" ? " off" : ""}`;
      const where = next.country ? ` · ${next.country}` : "";
      state.title = next.error
        ? next.error
        : next.ready
          ? tr(language, "Captions: {mode}{where}. Click to switch On ↔ Off.", { mode: modeLabel, where })
          : tr(language, "Open a chat to turn captions on.");
      state.setAttribute("aria-pressed", String(next.ready && next.mode === "on"));
    }
    state.setAttribute("aria-label", state.title);
    setup.hidden = !next.setup;
    openBar.setAttribute("aria-pressed", String(next.barOpen));
    openBar.title = next.barOpen
      ? tr(language, "Close translator")
      : tr(language, "Translate a message");
    openBar.setAttribute(
      "aria-label",
      next.barOpen ? tr(language, "Close translator") : tr(language, "Open translation bar"),
    );
  }

  applyStatic();

  return {
    host,
    update,
    setLanguage(next: UiLanguage) {
      language = next;
      applyStatic();
      if (lastState) update(lastState);
    },
  };
}
