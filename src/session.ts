import type { CaptionMode } from "./gate";

export type Session = {
  id: number;
  country: string | null;
  override: CaptionMode;
  manual: boolean;
  peerLang: string | null;
};

let nextId = 1;

export function createSession(): Session {
  return {
    id: nextId++,
    country: null,
    override: "on",
    manual: false,
    peerLang: null,
  };
}

/** Any regional-indicator pair in a system note is the stranger's country. */
export function countryFromText(text: string): string | null {
  const match = text.match(/\p{Regional_Indicator}{2}/u);
  if (!match) return null;
  const code = [...match[0]]
    .map((ch) => String.fromCharCode(ch.codePointAt(0)! - 0x1f1e6 + 65))
    .join("");
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

export function isMatchNote(text: string): boolean {
  return (
    /connected\.\s*say hi/i.test(text) ||
    /stranger from/i.test(text) ||
    /connected to a stranger in/i.test(text)
  );
}

export function isPeerLeftNote(text: string): boolean {
  return /stranger left/i.test(text);
}
