export type EntryUnit = "country" | "language";
export type Entry = { v: string; u: EntryUnit };
export type AutoMode = "always" | "only" | "except";
export type AutoPolicy = { mode: AutoMode; entries: Entry[] };
export type Override = "auto" | "on" | "off";

export type Decision =
  | { translate: true; reason: "forced" | "auto" }
  | { translate: false; reason: "override-off" | "same-language" | "not-auto" | "unsupported" | "no-language" };

export function baseLang(tag: string): string {
  const t = tag.toLowerCase();
  if (t.startsWith("zh")) return "zh";
  return t.split("-")[0] ?? t;
}

export function entryHits(e: Entry, lang: string | null, country: string | null): boolean {
  if (e.u === "country") {
    return !!country && e.v.toUpperCase() === country.toUpperCase();
  }
  if (!lang) return false;
  const want = e.v.toLowerCase();
  const got = lang.toLowerCase();
  return want === got || baseLang(want) === baseLang(got);
}

export function policyHits(policy: AutoPolicy, lang: string | null, country: string | null): boolean {
  return policy.entries.some((e) => entryHits(e, lang, country));
}

export function autoAllows(policy: AutoPolicy, lang: string | null, country: string | null): boolean {
  switch (policy.mode) {
    case "always":
      return true;
    case "only":
      return policyHits(policy, lang, country);
    case "except":
      return !policyHits(policy, lang, country);
  }
}

/**
 * The policy is a default, never a wall: the session override can turn captions
 * on or off for this chat, and the one-shot action bypasses both.
 */
export function decide(args: {
  policy: AutoPolicy;
  override: Override;
  lang: string | null;
  target: string;
  country: string | null;
  supported: boolean;
}): Decision {
  const { policy, override, lang, target, country, supported } = args;
  if (!lang) return { translate: false, reason: "no-language" };
  if (sameLang(lang, target)) return { translate: false, reason: "same-language" };
  if (!supported) return { translate: false, reason: "unsupported" };
  if (override === "off") return { translate: false, reason: "override-off" };
  if (override === "on") return { translate: true, reason: "forced" };
  return autoAllows(policy, lang, country)
    ? { translate: true, reason: "auto" }
    : { translate: false, reason: "not-auto" };
}

function sameLang(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x === y) return true;
  if (x.startsWith("zh") || y.startsWith("zh")) return false;
  return baseLang(x) === baseLang(y);
}
