// Protect the parts a translator must not touch: links, emails, @handles, code.
// Sentinels are unlikely to be produced or reordered by an NMT model; if one
// goes missing we refuse the translation instead of emitting mangled text.

const SENTINEL = (i: number) => `⟦${i}⟧`;
const SENTINEL_RE = /⟦(\d+)⟧/g;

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
  if (/⟦|⟧/.test(text)) ok = false;

  return { text: ok ? text : masked, ok };
}

export function hasLetters(input: string): boolean {
  return /\p{L}/u.test(input);
}
