/** One of the control frames the site's matchmaking socket sends. */
export type Signal =
  | { type: "matched"; country: string | null }
  | { type: "waiting" | "next" | "stop" | "peer-left" };

type Control = "waiting" | "next" | "stop" | "peer-left";
const CONTROL = new Set<Control>(["waiting", "next", "stop", "peer-left"]);

/** Parses only the site's control frames; chat text never travels here. */
export function parseSignal(raw: unknown): Signal | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as { t?: unknown; country?: { code?: unknown }; code?: unknown };
  if (typeof data.t !== "string") return null;

  if (data.t === "matched") {
    const value = data.country?.code ?? data.code;
    const code = typeof value === "string" ? value.toUpperCase() : "";
    return { type: "matched", country: /^[A-Z]{2}$/.test(code) ? code : null };
  }

  if (CONTROL.has(data.t as Control)) return { type: data.t as Control };
  return null;
}
