// Every selector lives here. The site is actively developed, so the adapter is
// the only file that should change when a class name moves.

export const SELECTORS = {
  thread: "#thread",
  message: ".msg",
  bubble: ".bubble",
  system: ".sys",
  time: ".time",
  next: "#nextBtn",
  input: "#input",
  composer: "#composer",
} as const;

export function findThread(root: ParentNode = document): HTMLElement | null {
  return root.querySelector<HTMLElement>(SELECTORS.thread);
}

export function findMessages(thread: ParentNode): HTMLElement[] {
  return [...thread.querySelectorAll<HTMLElement>(SELECTORS.message)];
}

export function sideOf(row: Element): "me" | "them" | null {
  if (row.classList.contains("me")) return "me";
  if (row.classList.contains("them")) return "them";
  return null;
}

export function bubbleOf(row: Element): HTMLElement | null {
  return row.querySelector<HTMLElement>(SELECTORS.bubble);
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

export function findInput(root: ParentNode = document): HTMLTextAreaElement | null {
  return root.querySelector<HTMLTextAreaElement>(SELECTORS.input);
}
