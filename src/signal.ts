/** One of the control frames the site's matchmaking socket sends. */
export type Signal =
  | { type: "matched" | "peer-country"; country: string | null }
  | { type: "waiting" | "next" | "stop" | "peer-left" | "busy" };

type Control = "waiting" | "next" | "stop" | "peer-left" | "busy";
const CONTROL = new Set<Control>(["waiting", "next", "stop", "peer-left", "busy"]);

function extractCountry(data: { country?: { code?: unknown }; code?: unknown }): string | null {
  const value = data.country?.code ?? data.code;
  const code = typeof value === "string" ? value.toUpperCase() : "";
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

/** Parses only the site's control frames; chat text never travels here. */
export function parseSignal(raw: unknown): Signal | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as { t?: unknown; country?: { code?: unknown }; code?: unknown };
  if (typeof data.t !== "string") return null;

  if (data.t === "matched" || data.t === "peer-country") {
    return { type: data.t, country: extractCountry(data) };
  }

  if (CONTROL.has(data.t as Control)) return { type: data.t as Control };
  return null;
}
