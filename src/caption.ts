import type { Decision } from "./gate";

export type CaptionState = "loading" | "done" | "error";

export type CaptionAction = { label: string; onClick(): void };

export type Caption = {
  host: HTMLElement;
  setText(text: string, state: CaptionState, note?: string, action?: CaptionAction): void;
};

const STYLE = `
:host { all: initial; display: block; overflow-anchor: none; }
.wrap {
  display: block;
  margin-top: 6px;
  padding-top: 5px;
  border-top: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  font: 400 0.82em/1.4 inherit;
  color: inherit;
  opacity: 0.86;
  unicode-bidi: plaintext;
  user-select: none;
  -webkit-user-select: none;
  cursor: default;
}
.row { display: flex; gap: 6px; align-items: baseline; }
.badge {
  flex: none;
  font: 600 0.72em/1.4 ui-monospace, Menlo, monospace;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  opacity: 0.7;
}
.text { min-width: 0; overflow-wrap: anywhere; }
.text.loading { opacity: 0.5; }
.text.error { color: #b42318; }
.action {
  all: unset;
  flex: none;
  cursor: pointer;
  font-size: 0.78em;
  font-weight: 600;
  text-decoration: underline;
  opacity: 0.85;
}
.action:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.action[hidden] { display: none !important; }
.retry:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
`;

let seq = 0;

export function createCaption(badge: string): Caption {
  const host = document.createElement("div");
  host.className = "ts-caption-host";
  host.dataset.ts = String(++seq);
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;
  const wrap = document.createElement("div");
  wrap.className = "wrap";
  wrap.setAttribute("part", "caption");
  const row = document.createElement("div");
  row.className = "row";
  const badgeEl = document.createElement("span");
  badgeEl.className = "badge";
  badgeEl.textContent = badge;
  const textEl = document.createElement("span");
  textEl.className = "text";
  textEl.dir = "auto";
  const actionEl = document.createElement("button");
  actionEl.className = "action";
  actionEl.type = "button";
  actionEl.hidden = true;
  row.append(badgeEl, textEl, actionEl);
  wrap.append(row);
  root.append(style, wrap);

  function setText(text: string, state: CaptionState, note?: string, action?: CaptionAction) {
    textEl.className = `text ${state}`;
    textEl.textContent = text;
    if (note) textEl.title = note;
    else textEl.removeAttribute("title");
    actionEl.hidden = !action;
    actionEl.textContent = action?.label ?? "";
    actionEl.onclick = action ? () => action.onClick() : null;
  }

  return { host, setText };
}

export function badgeFor(decision: Extract<Decision, { translate: true }>, lang: string, country: string | null): string {
  if (decision.reason === "forced") return "•";
  return country && decision.reason === "auto" ? country : lang.toUpperCase().slice(0, 3);
}
