import type { UiLanguage } from "./locale";
import ar from "./i18n/ar";
import es from "./i18n/es";
import id from "./i18n/id";
import ja from "./i18n/ja";
import ko from "./i18n/ko";
import ptBR from "./i18n/ptBR";
import zhCN from "./i18n/zhCN";

type Dictionary = Record<string, string>;
type Values = Record<string, string | number>;

/* Batch 1 dictionaries. The English source string is the key, so a missing
   translation falls back to readable English rather than a developer key. */
const DICTIONARIES: Record<Exclude<UiLanguage, "en">, Dictionary> = {
  id,
  es,
  "pt-BR": ptBR,
  ja,
  ko,
  "zh-CN": zhCN,
  ar,
};

export function hasTranslation(language: UiLanguage, key: string): boolean {
  if (language === "en") return false;
  return Object.prototype.hasOwnProperty.call(DICTIONARIES[language], key);
}

export function tr(language: UiLanguage, key: string, values: Values = {}): string {
  const template =
    language === "en" ? key : DICTIONARIES[language][key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : `{${name}}`,
  );
}

/** Translate exact static text nodes without touching generated/dynamic content. */
export function translateStaticText(root: ParentNode, language: UiLanguage): void {
  if (language === "en" || typeof document === "undefined") return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const node of nodes) {
    const raw = node.nodeValue ?? "";
    const key = raw.replace(/\s+/g, " ").trim();
    if (!key || !hasTranslation(language, key)) continue;
    const leading = raw.match(/^\s*/)?.[0] ?? "";
    const trailing = raw.match(/\s*$/)?.[0] ?? "";
    node.nodeValue = `${leading}${tr(language, key)}${trailing}`;
  }
}

/** Translate static placeholder/aria/title values in the options page. */
export function translateStaticAttributes(root: ParentNode, language: UiLanguage): void {
  if (language === "en" || typeof document === "undefined") return;
  for (const element of root.querySelectorAll<HTMLElement>("[placeholder], [aria-label], [title]")) {
    for (const attribute of ["placeholder", "aria-label", "title"]) {
      const value = element.getAttribute(attribute);
      if (!value || !hasTranslation(language, value)) continue;
      element.setAttribute(attribute, tr(language, value));
    }
  }
}
