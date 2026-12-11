// Runs in the page's main world at document_start, before the site's chat
// script. It mirrors the matchmaking socket's control frames to the content
// script; chat text is never part of these frames.
import { parseSignal } from "./signal";

(() => {
  const Native = window.WebSocket;
  if (!Native) return;

  const MAX_EVENTS = 40;
  const buffered: unknown[] = [];
  let replayed = false;

  const post = (data: unknown) => {
    try {
      window.postMessage({ __ts_ws: data }, location.origin);
    } catch {
      /* the page may be tearing down */
    }
  };

  const record = (data: unknown) => {
    if (!parseSignal(data)) return;
    buffered.push(data);
    if (buffered.length > MAX_EVENTS) buffered.shift();
    post(data);
  };

  class HookedWebSocket extends Native {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols as string | string[] | undefined);
      this.addEventListener("message", (event) => {
        if (typeof event.data !== "string") return;
        try {
          record(JSON.parse(event.data));
        } catch {
          /* not a control frame */
        }
      });
    }
  }

  window.WebSocket = HookedWebSocket as unknown as typeof WebSocket;
  (window as unknown as { __tsWsHooked?: boolean }).__tsWsHooked = true;

  window.addEventListener("message", (event) => {
    if (event.source !== window || replayed) return;
    if (!(event.data as { __ts_ws_hello?: unknown } | null)?.__ts_ws_hello) return;
    replayed = true;
    // The content script may have started after the socket's first frames.
    for (const data of buffered) post(data);
  });
})();
