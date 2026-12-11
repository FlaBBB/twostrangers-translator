import { tr } from "./i18n";
import type { UiLanguage } from "./locale";

const STYLE = `
:host { all: initial; display: inline-block; margin-left: 6px; vertical-align: middle; }
button {
  all: unset; cursor: pointer;
  display: inline-flex; align-items: center; gap: 4px;
  font: 500 11px/1 ui-sans-serif, system-ui, sans-serif;
  padding: 3px 7px; border-radius: 999px;
  border: 1px dashed currentColor; opacity: 0.45;
}
button:hover { opacity: 0.85; }
button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; opacity: 0.9; }
`;

/** Small per-bubble action: translate just this message, or explain why it can't. */
export function createAffordance(kind: "once" | "unsupported", language: UiLanguage, onClick?: () => void) {
  const host = document.createElement("span");
  host.className = "ts-affordance";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;
  const button = document.createElement("button");
  button.type = "button";
  if (kind === "once") {
    button.textContent = "+";
    button.title = tr(language, "Translate this message only");
    button.setAttribute("aria-label", tr(language, "Translate this message only"));
    button.addEventListener("click", () => {
      host.remove();
      onClick?.();
    });
  } else {
    button.textContent = "!";
    button.title = tr(language, "This language is not available on-device");
    button.setAttribute("aria-label", tr(language, "Language not available on-device"));
    button.disabled = true;
  }
  root.append(style, button);
  return host;
}
