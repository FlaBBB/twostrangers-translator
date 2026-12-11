// Every selector lives here. The site is actively developed, so the adapter is
// the only file that should change when a class name moves.

export const SELECTORS = {
  // Old /chat shell and the newer full-page chat on the landing page.
  thread: "#thread, .chat-shell .thread, main.thread, .chat-page, main.chat",
  message: ".msg",
  bubble: ".bubble",
  system: ".sys, .msg--end",
  peer: ".chat-page .bar .peer, .bar .peer, .peer",
  time: ".time",
  next: "#nextBtn, .chat-actions .btn, .btn-next",
  input: "#input, #composer textarea, .composer__input, .composer input",
  composer: "#composer, .composer",
} as const;

export function findThread(root: ParentNode = document): HTMLElement | null {
  return root.querySelector<HTMLElement>(SELECTORS.thread);
}

export function findMessages(thread: ParentNode): HTMLElement[] {
  return [...thread.querySelectorAll<HTMLElement>(SELECTORS.message)];
}

export function sideOf(row: Element): "me" | "them" | null {
  if (row.classList.contains("me") || row.classList.contains("msg--me")) return "me";
  if (row.classList.contains("them") || row.classList.contains("msg--them")) return "them";
  return null;
}

export function bubbleOf(row: Element): HTMLElement | null {
  // The newer UI puts the text directly in the .msg element.
  return row.querySelector<HTMLElement>(SELECTORS.bubble) ?? (row as HTMLElement);
}

export function systemTextOf(node: Element): string | null {
  return node.classList.contains("sys") ? (node.textContent ?? "") : null;
}

/** Canary: is the page still shaped the way the adapter expects? */
export function looksLikeChat(root: ParentNode = document): boolean {
  const thread = findThread(root);
  if (!thread) return false;
  return thread.childElementCount === 0 || thread.querySelector(SELECTORS.message) !== null;
}

export function findInput(
  root: ParentNode = document,
): HTMLInputElement | HTMLTextAreaElement | null {
  return root.querySelector<HTMLInputElement | HTMLTextAreaElement>(SELECTORS.input);
}
