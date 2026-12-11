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

const originalText = new WeakMap<Text, string>();
const originalAttributes = new WeakMap<Element, Map<string, string>>();
const TRANSLATED_ATTRIBUTES = ["placeholder", "aria-label", "title"] as const;

/** Keep the English source of static text nodes before the first translation. */
export function captureStaticText(root: ParentNode): void {
  if (typeof document === "undefined") return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!originalText.has(node)) originalText.set(node, node.nodeValue ?? "");
  }
}

/** Keep the English source of static placeholder/aria/title values. */
export function captureStaticAttributes(root: ParentNode): void {
  if (typeof document === "undefined") return;
  for (const element of root.querySelectorAll<HTMLElement>("[placeholder], [aria-label], [title]")) {
    let stored = originalAttributes.get(element);
    if (!stored) {
      stored = new Map();
      originalAttributes.set(element, stored);
    }
    for (const attribute of TRANSLATED_ATTRIBUTES) {
      const value = element.getAttribute(attribute);
      if (value !== null && !stored.has(attribute)) stored.set(attribute, value);
    }
  }
}

/** Translate captured static text from its English source, in either direction. */
export function translateStaticText(root: ParentNode, language: UiLanguage): void {
  if (typeof document === "undefined") return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const node of nodes) {
    const raw = originalText.get(node);
    if (raw === undefined) continue;
    const key = raw.replace(/\s+/g, " ").trim();
    if (!key) continue;
    const leading = raw.match(/^\s*/)?.[0] ?? "";
    const trailing = raw.match(/\s*$/)?.[0] ?? "";
    const translated =
      language === "en" || !hasTranslation(language, key) ? key : tr(language, key);
    node.nodeValue = `${leading}${translated}${trailing}`;
  }
}

/** Translate captured static placeholder/aria/title values, in either direction. */
export function translateStaticAttributes(root: ParentNode, language: UiLanguage): void {
  if (typeof document === "undefined") return;
  for (const element of root.querySelectorAll<HTMLElement>("[placeholder], [aria-label], [title]")) {
    const stored = originalAttributes.get(element);
    if (!stored) continue;
    for (const attribute of TRANSLATED_ATTRIBUTES) {
      const original = stored.get(attribute);
      if (original === undefined) continue;
      const translated =
        language === "en" || !hasTranslation(language, original)
          ? original
          : tr(language, original);
      element.setAttribute(attribute, translated);
    }
  }
}
