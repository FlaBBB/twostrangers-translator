import type { Override } from "./gate";

export type PillState = {
  mode: Override;
  target: string;
  country: string | null;
  setup: boolean;
  error?: string;
};

export type PillHandlers = {
  onCycle(): void;
  onSetup(): void;
};

const STYLE = `
:host { all: initial; position: fixed; right: 16px; bottom: 88px; z-index: 2147483646; }
.bar {
  display: flex; align-items: center; gap: 4px;
  font: 500 12px/1 ui-sans-serif, system-ui, -apple-system, sans-serif;
  background: #fff8ea; color: #2b2117;
  border: 1px solid rgba(43, 33, 23, 0.16);
  border-radius: 999px; padding: 3px;
  box-shadow: 0 2px 10px rgba(43, 33, 23, 0.12);
  direction: ltr;
}
button { all: unset; cursor: pointer; border-radius: 999px; }
button[hidden] { display: none !important; }
button:focus-visible { outline: 2px solid #2b2117; outline-offset: 2px; }
.main { display: flex; align-items: center; gap: 6px; padding: 5px 9px; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: #15803d; }
.dot.off { background: #9ca3af; }
.dot.err { background: #b42318; }
.label { white-space: nowrap; }
.sub { opacity: 0.55; font-variant-numeric: tabular-nums; }
.setup { padding: 5px 9px; background: #2b2117; color: #fff8ea; }
.hint { max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;

export function createPill(handlers: PillHandlers) {
  const host = document.createElement("div");
  host.className = "ts-pill";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;

  const bar = document.createElement("div");
  bar.className = "bar";
  const main = document.createElement("button");
  main.className = "main";
  main.type = "button";
  const dot = document.createElement("span");
  dot.className = "dot";
  const label = document.createElement("span");
  label.className = "label";
  const sub = document.createElement("span");
  sub.className = "sub";
  main.append(dot, label, sub);

  const setup = document.createElement("button");
  setup.className = "setup";
  setup.type = "button";
  setup.textContent = "Finish setup";
  setup.hidden = true;

  bar.append(main, setup);
  root.append(style, bar);
  main.addEventListener("click", handlers.onCycle);
  setup.addEventListener("click", handlers.onSetup);

  function update(state: PillState) {
    const modeLabel = { auto: "Auto", on: "On", off: "Off" }[state.mode];
    label.textContent = modeLabel;
    sub.textContent = state.country ? `${state.country} → ${state.target.toUpperCase()}` : `→ ${state.target.toUpperCase()}`;
    setup.hidden = !state.setup;
    dot.className = `dot${state.error ? " err" : state.mode === "off" ? " off" : ""}`;
    main.title = state.error
      ? state.error
      : `Captions for this chat: ${modeLabel}. Click to change (Auto → On → Off).`;
  }

  return { host, update };
}
