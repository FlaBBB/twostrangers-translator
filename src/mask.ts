// Protect the parts a translator must not touch: links, emails, @handles, code.
// X0X survives both NLLB and Bergamot in real inference. If one goes missing
// or is duplicated we refuse the translation instead of emitting mangled text.

const SENTINEL = (i: number) => `X${i}X`;
const SENTINEL_RE = /X\s*(\d+)\s*X/gi;

type Pattern = RegExp;

const PATTERNS: Pattern[] = [
  /https?:\/\/[^\s<>"'`]+/g,
  /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g,
  /(^|[\s(])@[A-Za-z0-9_]{2,}/g,
  /`[^`\n]+`/g,
];

export type Masked = { text: string; slots: string[] };

export function mask(input: string): Masked {
  let text = input;
  const slots: string[] = [];

  for (const re of PATTERNS) {
    text = text.replace(re, (match, prefix?: string) => {
      const keep = prefix && prefix.length === 1 ? prefix : "";
      const value = keep ? match.slice(1) : match;
      const index = slots.push(value) - 1;
      return `${keep}${SENTINEL(index)}`;
    });
  }

  return { text, slots };
}

/**
 * Restore protected spans. Returns ok:false when any sentinel is missing or
 * duplicated, which means the model dropped or invented one.
 */
export function unmask(masked: string, slots: string[]): { text: string; ok: boolean } {
  if (slots.length === 0) return { text: masked, ok: true };
  const seen = new Set<number>();
  let ok = true;

  const text = masked.replace(SENTINEL_RE, (_m, digits: string) => {
    const i = Number(digits);
    if (!Number.isInteger(i) || i < 0 || i >= slots.length || seen.has(i)) {
      ok = false;
      return "";
    }
    seen.add(i);
    return slots[i]!;
  });

  if (seen.size !== slots.length) ok = false;
  if (/X\s*\d+\s*X/i.test(text)) ok = false;

  return { text: ok ? text : masked, ok };
}

export function hasLetters(input: string): boolean {
  return /\p{L}/u.test(input);
}
