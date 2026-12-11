import { baseLang } from "./languages";

export type AutoMode = "always" | "only" | "except";
export type Override = "auto" | "on" | "off";
export type CaptionMode = Exclude<Override, "auto">;

/**
 * A language is a shortcut, not a rule: choosing it expands into the countries
 * where it is main, and the stored rule is always the country list.
 */
export type AutoConfig = {
  mode: AutoMode;
  countries: string[];
};

export type Decision =
  | { translate: true; reason: "forced" | "auto" }
  | {
      translate: false;
      reason: "override-off" | "same-language" | "not-auto" | "unsupported" | "no-language";
    };

export function configHits(config: AutoConfig, country: string | null): boolean {
  if (!country) return false;
  return config.countries.includes(country.toUpperCase());
}

export function autoAllows(config: AutoConfig, country: string | null): boolean {
  switch (config.mode) {
    case "always":
      return true;
    case "only":
      return configHits(config, country);
    case "except":
      return !configHits(config, country);
  }
}

function sameLang(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x === y) return true;
  if (x.startsWith("zh") || y.startsWith("zh")) return false;
  return baseLang(x) === baseLang(y);
}

/** Resolve the session's initial On/Off from the country rules. */
export function initialMode(args: {
  config: AutoConfig;
  country: string | null;
  lang: string | null;
  target: string;
  supported: boolean;
}): CaptionMode {
  if (!args.lang) return autoAllows(args.config, args.country) ? "on" : "off";
  return decide({ ...args, override: "auto" }).translate ? "on" : "off";
}

/**
 * The auto config is a default, never a wall: the session override can turn
 * captions on or off for one chat, and the one-shot action bypasses both.
 */
export function decide(args: {
  config: AutoConfig;
  override: Override;
  lang: string | null;
  target: string;
  country: string | null;
  supported: boolean;
}): Decision {
  const { config, override, lang, target, country, supported } = args;
  if (!lang) return { translate: false, reason: "no-language" };
  if (sameLang(lang, target)) return { translate: false, reason: "same-language" };
  if (!supported) return { translate: false, reason: "unsupported" };
  if (override === "off") return { translate: false, reason: "override-off" };
  if (override === "on") return { translate: true, reason: "forced" };
  return autoAllows(config, country)
    ? { translate: true, reason: "auto" }
    : { translate: false, reason: "not-auto" };
}
