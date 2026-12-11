import { createEngine, type Availability } from "./engine";
import {
  captureStaticAttributes,
  captureStaticText,
  tr,
  translateStaticAttributes,
  translateStaticText,
} from "./i18n";
import {
  LANGUAGES,
  bergamotBothDirectionsFor,
  countriesForLanguage,
  countryName,
  flagOf,
  languageName,
  langsForCountry,
  targetsFor,
} from "./languages";
import {
  UI_LANGUAGES,
  normalizeUiLanguage,
  resolveUiLanguage,
  uiDirection,
  type UiLanguage,
} from "./locale";
import { formatBytes, isEngineReadyForTarget, type DownloadedState } from "./readiness";
import { loadSettings, writeSettings, type EngineKind, type NllbModel, type Settings } from "./settings";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const onboarding = byId<HTMLElement>("onboarding");
const settingsView = byId<HTMLElement>("settingsPage");
const settingsHeading = byId<HTMLElement>("settingsHeading");
const onboardSteps = [...document.querySelectorAll<HTMLElement>(".onboard-step")];
const onboardProgressFill = byId<HTMLElement>("onboardProgressFill");
const onboardStepLabel = byId<HTMLElement>("onboardStepLabel");
const uiSelect = byId<HTMLSelectElement>("uiLanguage");
const uiOnboard = byId<HTMLSelectElement>("uiLanguageOnboard");
const targetSelect = byId<HTMLSelectElement>("target");
const ruleInput = byId<HTMLInputElement>("ruleInput");
const ruleList = byId<HTMLElement>("ruleList");
const rulePicker = byId<HTMLElement>("rulePicker");
const ruleHead = byId<HTMLElement>("ruleHead");
const tags = byId<HTMLElement>("tags");
const tagCount = byId<HTMLElement>("tagCount");
const clearAll = byId<HTMLButtonElement>("clearAll");
const modeNote = byId<HTMLParagraphElement>("modeNote");
const modeInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=mode]")];
const engineInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=engine]")];
const modelInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=tfModel]")];

const readiness = byId<HTMLElement>("readiness");
const readinessTitle = byId<HTMLElement>("readinessTitle");
const readinessText = byId<HTMLElement>("readinessText");
const downloadMissing = byId<HTMLButtonElement>("downloadMissing");
const testTranslation = byId<HTMLButtonElement>("testTranslation");
const testOut = byId<HTMLElement>("testOut");
const packRows = byId<HTMLElement>("packRows");
const packCount = byId<HTMLElement>("packCount");
const packStatus = byId<HTMLParagraphElement>("packStatus");
const clearCache = byId<HTMLButtonElement>("clearCache");
const packProgressWrap = byId<HTMLElement>("packProgressWrap");
const packProgress = byId<HTMLElement>("packProgress");
const bergamotPanel = byId<HTMLElement>("bergamotPanel");
const runtimePanel = byId<HTMLElement>("runtimePanel");
const gpuBadge = byId<HTMLElement>("gpuBadge");
const tfModelSub = byId<HTMLElement>("tfModelSub");
const tfModelNote = byId<HTMLElement>("tfModelNote");
const tfDownload = byId<HTMLButtonElement>("tfDownload");
const tfDelete = byId<HTMLButtonElement>("tfDelete");
const tfDevice = byId<HTMLElement>("tfDevice");
const tfProgressWrap = byId<HTMLElement>("tfProgressWrap");
const tfProgress = byId<HTMLElement>("tfProgress");
const tfStatus = byId<HTMLParagraphElement>("tfStatus");

const welcomeWord = byId<HTMLElement>("welcomeWord");
const onboardLangSearch = byId<HTMLInputElement>("onboardLangSearch");
const onboardLangList = byId<HTMLElement>("onboardLangList");
const onboardLangCount = byId<HTMLElement>("onboardLangCount");
const onboardDemoOriginal = byId<HTMLElement>("onboardDemoOriginal");
const onboardDemoCaption = byId<HTMLElement>("onboardDemoCaption");
const welcomeDemoOriginal = byId<HTMLElement>("welcomeDemoOriginal");
const welcomeDemoCaption = byId<HTMLElement>("welcomeDemoCaption");
const onboardSize = byId<HTMLElement>("onboardSize");
const onboardSizeNote = byId<HTMLElement>("onboardSizeNote");
const onboardEngineNote = byId<HTMLElement>("onboardEngineNote");
const onboardFactWhat = byId<HTMLElement>("onboardFactWhat");
const onboardSmallerNote = byId<HTMLElement>("onboardSmallerNote");
const onboardDownloadBtn = byId<HTMLButtonElement>("onboardDownloadBtn");
const onboardDownloadLater = byId<HTMLButtonElement>("onboardDownloadLater");
const onboardProgressWrap = byId<HTMLElement>("onboardProgressWrap");
const onboardProgress = byId<HTMLElement>("onboardProgress");
const onboardProgressText = byId<HTMLElement>("onboardProgressText");
const onboardDownloadError = byId<HTMLElement>("onboardDownloadError");
const onboardNext3 = byId<HTMLButtonElement>("onboardNext3");
const doneLede = byId<HTMLElement>("doneLede");
const doneLanguage = byId<HTMLElement>("doneLanguage");
const doneDownload = byId<HTMLElement>("doneDownload");
const skipOnboarding = byId<HTMLButtonElement>("skipOnboarding");

const engine = createEngine();
let settings: Settings;
let uiLanguage: UiLanguage = "en";
let downloaded: DownloadedState = {
  bergamot: { dirs: [] },
  transformers: { downloaded: false },
};
let supportedDirs: string[] = [];
let gpu = false;
let busy = false;
let onboardDownloading = false;

let packBytes: Record<string, number> = {};

const t = (key: string, values?: Record<string, string | number>) => tr(uiLanguage, key, values);

type CountryItem = { code: string; name: string; search: string };
let countries: CountryItem[] = [];

type DownloadResult = { ok: boolean; error?: string };

function rebuildCountries(): void {
  countries = [...new Set(Object.values(LANGUAGES).flatMap((meta) => meta.countries))]
    .map((code) => {
      const name = countryName(code, uiLanguage);
      const search = [
        countryName(code, "en"),
        name,
        ...langsForCountry(code).flatMap((lang) => [languageName(lang, "en"), languageName(lang, uiLanguage)]),
      ]
        .join(" ")
        .toLowerCase();
      return { code, name, search };
    })
    .sort((a, b) => a.name.localeCompare(b.name, uiLanguage));
}

function fillSelect(select: HTMLSelectElement, entries: { value: string; label: string }[], value: string): void {
  select.innerHTML = "";
  for (const entry of entries) {
    const option = document.createElement("option");
    option.value = entry.value;
    option.textContent = entry.label;
    option.selected = entry.value === value;
    select.append(option);
  }
}

function uiLanguageEntries(): { value: string; label: string }[] {
  return [
    { value: "auto", label: t("Automatic (browser)") },
    ...UI_LANGUAGES.map((entry) => ({ value: entry.value as string, label: entry.native })),
  ];
}

function fillUiLanguage(): void {
  const entries = uiLanguageEntries();
  fillSelect(uiSelect, entries, settings.uiLanguage);
  fillSelect(uiOnboard, entries, settings.uiLanguage);
}

function targetItems(): { code: string; label: string }[] {
  return targetsFor(uiLanguage).sort((a, b) =>
    languageName(a.code, uiLanguage).localeCompare(languageName(b.code, uiLanguage), uiLanguage),
  );
}

function fillTarget(): void {
  targetSelect.innerHTML = "";
  for (const { code, label } of targetItems()) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = label;
    option.selected = code === settings.target;
    targetSelect.append(option);
  }
}

function applyLocale(capture = false): void {
  uiLanguage = resolveUiLanguage(settings.uiLanguage);
  document.documentElement.lang = uiLanguage;
  document.documentElement.dir = uiDirection(uiLanguage);
  if (capture) {
    captureStaticText(document.body);
    captureStaticAttributes(document.body);
  }
  translateStaticText(document.body, uiLanguage);
  translateStaticAttributes(document.body, uiLanguage);
}

function currentOnboardStep(): number {
  const step = onboardSteps.find((element) => !element.hidden);
  return Number(step?.dataset.step ?? 1);
}

/** Re-render every localized surface in place instead of reloading the page. */
async function applyUiLanguage(): Promise<void> {
  applyLocale();
  rebuildCountries();
  fillUiLanguage();
  fillTarget();
  closeList();
  ruleInput.value = "";
  onboardLangSearch.value = "";
  render();
  renderOnboardLanguages();
  updateOnboardPreview();
  renderPacks();
  renderTransformers();
  packStatus.classList.add("hide");
  packStatus.textContent = "";
  onboardDownloadError.hidden = true;
  testOut.className = "output muted hide";
  testOut.textContent = "";
  updateDoneSummary();
  syncOnboardDownload();
  await renderReadiness();
  void renderInjection();
  onboardStepLabel.textContent = t("Step {n} of 4", { n: currentOnboardStep() });
}

async function changeUiLanguage(value: string): Promise<void> {
  const next = normalizeUiLanguage(value);
  if (next === settings.uiLanguage) {
    fillUiLanguage();
    return;
  }
  settings = { ...settings, uiLanguage: next };
  await writeSettings(settings);
  await applyUiLanguage();
}

function persist() {
  void writeSettings(settings);
}

function setView(view: "onboarding" | "settings"): void {
  document.body.dataset.view = view;
  onboarding.hidden = view !== "onboarding";
  settingsView.hidden = view !== "settings";
  if (view === "settings" && new URLSearchParams(location.search).has("welcome")) {
    history.replaceState(null, "", location.pathname + location.hash);
  }
}

/* ---------------- onboarding ---------------- */

const GREETINGS = [
  "Welcome",
  "Hola",
  "Bienvenue",
  "Willkommen",
  "Ciao",
  "Olá",
  "こんにちは",
  "안녕하세요",
  "你好",
  "مرحبًا",
  "Halo",
];
let greetingIndex = 0;
let lastGreetingAt = 0;
let greetingTimer = 0;

function cycleGreeting(): void {
  const now = performance.now();
  if (now - lastGreetingAt < 320) return;
  lastGreetingAt = now;
  greetingIndex = (greetingIndex + 1) % GREETINGS.length;
  const next = GREETINGS[greetingIndex]!;
  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    welcomeWord.textContent = next;
    return;
  }
  welcomeWord.classList.remove("swapping");
  void welcomeWord.offsetWidth;
  welcomeWord.classList.add("swapping");
  window.clearTimeout(greetingTimer);
  greetingTimer = window.setTimeout(() => {
    welcomeWord.textContent = next;
  }, 105);
}

function showStep(step: number): void {
  for (const element of onboardSteps) {
    element.hidden = Number(element.dataset.step) !== step;
  }
  onboardProgressFill.style.width = `${step * 25}%`;
  for (const label of document.querySelectorAll<HTMLElement>(".progress-steps li")) {
    const labelStep = Number(label.dataset.stepLabel);
    label.classList.toggle("done", labelStep < step);
    if (labelStep === step) label.setAttribute("aria-current", "step");
    else label.removeAttribute("aria-current");
  }
  onboardStepLabel.textContent = t("Step {n} of 4", { n: step });
  const heading = onboardSteps.find((element) => Number(element.dataset.step) === step)?.querySelector("h1");
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  requestAnimationFrame(() => heading?.focus({ preventScroll: true }));
  if (step === 2) {
    renderOnboardLanguages();
    updateOnboardPreview();
  }
  if (step === 3) syncOnboardDownload();
  if (step === 4) updateDoneSummary();
}

function setTarget(code: string): void {
  settings = { ...settings, target: code };
  persist();
  fillTarget();
  updateOnboardPreview();
  updateDoneSummary();
  void refreshDownloads();
}

function updateOnboardPreview(): void {
  const target = settings.target;
  const englishSource = target === "en";
  const original = englishSource ? "こんにちは、はじめまして" : "Hi, nice to meet you";
  const caption = englishSource
    ? "Hi, nice to meet you"
    : (SAMPLES[target] ?? SAMPLES.en ?? "Hi, nice to meet you");
  const originalLang = englishSource ? "ja" : "en";
  for (const element of [welcomeDemoOriginal, onboardDemoOriginal]) {
    element.textContent = original;
    element.lang = originalLang;
    element.dir = "auto";
  }
  for (const element of [welcomeDemoCaption, onboardDemoCaption]) {
    element.textContent = caption;
    element.lang = target;
    element.dir = "auto";
  }
}

function renderOnboardLanguages(): void {
  const query = onboardLangSearch.value.trim().toLowerCase();
  const items = targetItems();
  onboardLangList.innerHTML = "";
  let shown = 0;
  let selectedRow: HTMLElement | null = null;

  for (const { code } of items) {
    const meta = LANGUAGES[code];
    if (!meta) continue;
    const native = meta.native;
    const localized = languageName(code, uiLanguage);
    const search = [native, localized, code].join(" ").toLowerCase();
    if (query && !search.includes(query)) continue;
    shown += 1;
    const row = document.createElement("label");
    row.className = "lang-option";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "onboardTarget";
    input.value = code;
    input.checked = code === settings.target;
    input.addEventListener("change", () => {
      if (input.checked) setTarget(code);
    });
    const copy = document.createElement("span");
    copy.className = "lang-copy";
    const nativeName = document.createElement("span");
    nativeName.className = "lang-native";
    nativeName.textContent = native;
    nativeName.lang = code;
    const englishName = document.createElement("span");
    englishName.className = "lang-en";
    englishName.textContent = localized;
    copy.append(nativeName);
    if (localized && localized !== native) copy.append(englishName);
    row.append(input, copy);
    onboardLangList.append(row);
    if (input.checked) selectedRow = row;
  }

  if (shown === 0) {
    const empty = document.createElement("p");
    empty.className = "lang-empty";
    empty.textContent = query
      ? t("No language matches “{query}”.", { query })
      : t("No languages available.");
    onboardLangList.append(empty);
  }
  onboardLangCount.textContent = query
    ? t("Languages: {n}", { n: shown })
    : t("Languages: {n}", { n: items.length });

  if (selectedRow) {
    const row = selectedRow;
    requestAnimationFrame(() => {
      const top = row.offsetTop;
      const bottom = top + row.offsetHeight;
      if (top < onboardLangList.scrollTop || bottom > onboardLangList.scrollTop + onboardLangList.clientHeight) {
        onboardLangList.scrollTop = Math.max(0, top - 1);
      }
    });
  }
}

function isOnboardReady(): boolean {
  return settings.engine === "transformers"
    ? downloaded.transformers.downloaded
    : scopeState().ready;
}

function syncOnboardDownload(): void {
  const transformers = settings.engine === "transformers";
  const ready = isOnboardReady();
  if (transformers) {
    const size = settings.model === "1.3b" ? "1.7 GB" : "900 MB";
    onboardSize.textContent = t("About {size}", { size });
    onboardSizeNote.textContent = t("one-time download");
    onboardEngineNote.textContent = t("Recommended engine · one model for every language.");
    onboardFactWhat.textContent = t("What it is: the translation model for all 39 languages.");
    onboardSmallerNote.hidden = false;
    onboardDownloadBtn.textContent = t("Download now (about {size})", { size });
  } else {
    onboardSize.textContent = t("15–40 MB");
    onboardSizeNote.textContent = t("per language pack");
    onboardEngineNote.textContent = t("Lightweight engine · one small pack per language.");
    onboardFactWhat.textContent = t("What it is: small language packs for the languages you choose.");
    onboardSmallerNote.hidden = true;
    onboardDownloadBtn.textContent = t("Download language packs");
  }
  onboardDownloadBtn.hidden = ready;
  onboardDownloadBtn.disabled = onboardDownloading;
  onboardNext3.hidden = !ready;
  onboardNext3.disabled = false;
  onboardDownloadLater.hidden = ready;
  onboardDownloadLater.disabled = onboardDownloading;
  if (onboardDownloading) return;
  if (ready) {
    onboardProgressWrap.hidden = true;
    onboardProgressText.textContent = t("Downloaded. Captions are ready.");
    onboardDownloadError.hidden = true;
  } else if (!onboardDownloadError.hidden) {
    onboardProgressWrap.hidden = true;
  } else {
    onboardProgressWrap.hidden = true;
    onboardProgressText.textContent = "";
  }
}

async function startOnboardDownload(): Promise<void> {
  if (onboardDownloading || busy) return;
  onboardDownloading = true;
  onboardDownloadError.hidden = true;
  onboardProgressWrap.hidden = false;
  setProgress(onboardProgress, 0);
  onboardProgressText.textContent = t("Downloading… 0%");
  onboardDownloadBtn.disabled = true;
  onboardDownloadLater.disabled = true;
  try {
    let result: DownloadResult;
    if (settings.engine === "transformers") {
      result = await downloadTfModel((progress) => {
        setProgress(onboardProgress, progress);
        onboardProgressText.textContent =
          progress >= 0.99
            ? t("Warming up model…")
            : t("Downloading… {pct}%", { pct: Math.round(progress * 100) });
      });
    } else {
      const { missing } = scopeState();
      if (missing.length === 0) {
        result = { ok: true };
      } else {
        result = await downloadDirs(missing, (progress) => {
          setProgress(onboardProgress, progress);
          onboardProgressText.textContent = t("Downloading… {pct}%", {
            pct: Math.round(progress * 100),
          });
        });
      }
    }
    if (!result.ok) throw new Error(result.error || t("Download failed. Check your connection and try again."));
    if (isOnboardReady()) {
      onboardProgressText.textContent = t("Downloaded. Captions are ready.");
      onboardProgressWrap.hidden = true;
    } else {
      onboardProgressText.textContent = t("The download finished, but captions are not ready yet.");
    }
  } catch (error) {
    onboardProgressWrap.hidden = true;
    onboardProgressText.textContent = "";
    onboardDownloadError.textContent =
      error instanceof Error ? error.message : t("Download failed. Check your connection and try again.");
    onboardDownloadError.hidden = false;
  } finally {
    onboardDownloading = false;
    onboardDownloadBtn.disabled = false;
    onboardDownloadLater.disabled = false;
    syncOnboardDownload();
  }
}

function updateDoneSummary(): void {
  const language = languageName(settings.target, uiLanguage);
  doneLanguage.textContent = language;
  doneLede.textContent = t(
    "Captions will appear under incoming messages in {language}. The stranger's words stay untouched.",
    { language },
  );
  doneDownload.textContent = isOnboardReady() ? t("Ready") : t("Download later");
}

async function completeSetup(openChat: boolean): Promise<void> {
  settings = { ...settings, onboarded: true };
  await writeSettings(settings);
  if (openChat) {
    await chrome.tabs.create({ url: "https://twostrangers.pages.dev/chat" });
    window.close();
    return;
  }
  setView("settings");
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  requestAnimationFrame(() => settingsHeading.focus({ preventScroll: true }));
}

function openSetupGuide(): void {
  const url = new URL(location.href);
  url.searchParams.set("welcome", "1");
  history.replaceState(null, "", url);
  setView("onboarding");
  showStep(1);
}

/* ---------------- countries / auto rules ---------------- */

type Item = { value: string; label: string; group: "Languages" | "Countries" };
let current: Item[] = [];
let active = -1;
let listOpen = false;

function languageSuffix(code: string): string {
  const names = langsForCountry(code).map((lang) => languageName(lang, uiLanguage));
  return names.length > 0 ? names.join(", ") : "—";
}

function setMode(mode: Settings["autoTranslate"]["mode"]) {
  settings = { ...settings, autoTranslate: { ...settings.autoTranslate, mode } };
  persist();
  render();
  renderPacks();
  void renderReadiness();
}

function addLanguage(code: string) {
  const add = countriesForLanguage(code);
  if (add.length === 0) return;
  const next = new Set(settings.autoTranslate.countries);
  for (const country of add) next.add(country);
  settings = { ...settings, autoTranslate: { ...settings.autoTranslate, countries: [...next] } };
  persist();
  render();
  renderPacks();
  void renderReadiness();
}

function addCountry(code: string) {
  if (settings.autoTranslate.countries.includes(code)) return;
  settings = {
    ...settings,
    autoTranslate: {
      ...settings.autoTranslate,
      countries: [...settings.autoTranslate.countries, code],
    },
  };
  persist();
  render();
  renderPacks();
  void renderReadiness();
}

function removeCountry(code: string) {
  settings = {
    ...settings,
    autoTranslate: {
      ...settings.autoTranslate,
      countries: settings.autoTranslate.countries.filter((entry) => entry !== code),
    },
  };
  persist();
  render();
  renderPacks();
  void renderReadiness();
}

function matches(query: string, label: string, extra = ""): boolean {
  if (!query) return true;
  return label.toLowerCase().includes(query) || extra.includes(query);
}

function buildItems(): Item[] {
  const query = ruleInput.value.trim().toLowerCase();
  const chosen = new Set(settings.autoTranslate.countries);
  const items: Item[] = [];

  for (const { code, label } of targetItems()) {
    const meta = LANGUAGES[code];
    if (!meta) continue;
    const remaining = meta.countries.filter((country) => !chosen.has(country));
    if (remaining.length === 0) continue;
    const count = t(remaining.length === 1 ? "{n} country" : "{n} countries", { n: remaining.length });
    const optionLabel = `${label} — ${count}`;
    const countryNames = remaining.map((country) => countryName(country, uiLanguage)).join(" ");
    if (!matches(query, optionLabel, countryNames.toLowerCase())) continue;
    items.push({ value: `lang:${code}`, label: optionLabel, group: "Languages" });
  }

  for (const country of countries) {
    if (chosen.has(country.code)) continue;
    const optionLabel = `${flagOf(country.code)} ${country.name} — ${languageSuffix(country.code)}`;
    if (!matches(query, optionLabel, country.search)) continue;
    items.push({ value: `country:${country.code}`, label: optionLabel, group: "Countries" });
  }

  return items;
}

function setActive(index: number) {
  active = index;
  const options = [...ruleList.querySelectorAll<HTMLElement>(".combo-opt")];
  for (const [i, option] of options.entries()) {
    option.setAttribute("aria-selected", String(i === active));
  }
  const currentOption = options[active];
  if (currentOption) {
    ruleInput.setAttribute("aria-activedescendant", currentOption.id);
    currentOption.scrollIntoView({ block: "nearest" });
  } else {
    ruleInput.removeAttribute("aria-activedescendant");
  }
}

function renderList() {
  current = buildItems();
  active = current.length > 0 ? 0 : -1;
  ruleList.innerHTML = "";

  if (current.length === 0) {
    const empty = document.createElement("div");
    empty.className = "combo-empty";
    empty.textContent = ruleInput.value.trim()
      ? t("Nothing matches “{query}”.", { query: ruleInput.value.trim() })
      : t("Everything is already added.");
    ruleList.append(empty);
    ruleInput.removeAttribute("aria-activedescendant");
    return;
  }

  let group = "";
  for (const [index, item] of current.entries()) {
    if (item.group !== group) {
      group = item.group;
      const header = document.createElement("div");
      header.className = "combo-group";
      header.textContent = t(group);
      ruleList.append(header);
    }
    const option = document.createElement("div");
    option.className = "combo-opt";
    option.id = `rule-opt-${index}`;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(index === active));
    option.textContent = item.label;
    option.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      choose(item);
    });
    ruleList.append(option);
  }
  setActive(active);
}

function openList() {
  listOpen = true;
  const rect = rulePicker.getBoundingClientRect();
  const above = rect.top - 16;
  const below = window.innerHeight - rect.bottom - 16;
  const up = above >= 180;
  ruleList.classList.toggle("up", up);
  ruleList.style.maxHeight = `${Math.max(140, Math.min(320, up ? above : below))}px`;
  ruleList.hidden = false;
  ruleInput.setAttribute("aria-expanded", "true");
  renderList();
}

function closeList() {
  listOpen = false;
  ruleList.hidden = true;
  ruleInput.setAttribute("aria-expanded", "false");
  ruleInput.removeAttribute("aria-activedescendant");
}

function choose(item: Item) {
  if (item.value.startsWith("lang:")) addLanguage(item.value.slice(5));
  else if (item.value.startsWith("country:")) addCountry(item.value.slice(8));
  ruleInput.value = "";
  closeList();
  ruleInput.focus();
}

function renderTags() {
  const chosen = [...settings.autoTranslate.countries].sort((a, b) =>
    countryName(a, uiLanguage).localeCompare(countryName(b, uiLanguage), uiLanguage),
  );
  tags.innerHTML = "";
  for (const code of chosen) {
    const tag = document.createElement("span");
    tag.className = "tag";
    const name = document.createElement("span");
    name.className = "tag-name";
    name.textContent = `${flagOf(code)} ${countryName(code, uiLanguage)}`;
    const language = document.createElement("span");
    language.className = "tag-lang";
    language.textContent = languageSuffix(code);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", t("Remove {country}", { country: countryName(code, uiLanguage) }));
    const close = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    close.setAttribute("viewBox", "0 0 24 24");
    close.setAttribute("aria-hidden", "true");
    const closePath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    closePath.setAttribute("d", "M6 6l12 12M18 6L6 18");
    close.append(closePath);
    remove.append(close);
    remove.addEventListener("click", () => removeCountry(code));
    tag.append(name, language, remove);
    tags.append(tag);
  }
  tagCount.textContent =
    chosen.length === 0
      ? t("No countries yet.")
      : t("Countries: {n}", { n: chosen.length });
  clearAll.hidden = chosen.length === 0;
}

function renderNote() {
  const { mode, countries } = settings.autoTranslate;
  if (mode === "always") {
    modeNote.textContent = t("Captions start on in every chat. The toolbar can still switch them off.");
    return;
  }
  if (mode === "only") {
    modeNote.textContent =
      countries.length === 0
        ? t("Captions start off until you add a country.")
        : t("Captions start on only in the countries below.");
    return;
  }
  modeNote.textContent =
    countries.length === 0
      ? t("Nothing is excluded, so captions start on everywhere.")
      : t("Captions start on everywhere except the countries below.");
}

function render() {
  for (const input of modeInputs) input.checked = input.value === settings.autoTranslate.mode;
  const limited = settings.autoTranslate.mode !== "always";
  ruleHead.classList.toggle("hide", !limited);
  rulePicker.classList.toggle("hide", !limited);
  tags.classList.toggle("hide", !limited);
  document.querySelector(".tags-foot")?.classList.toggle("hide", !limited);
  if (!limited) closeList();
  else if (listOpen) renderList();
  renderTags();
  renderNote();
  for (const input of engineInputs) input.checked = input.value === settings.engine;
  for (const input of modelInputs) input.checked = input.value === settings.model;
  bergamotPanel.classList.toggle("hide", settings.engine !== "bergamot");
  runtimePanel.classList.toggle("hide", settings.engine !== "transformers");
}

/* ---------------- downloads ---------------- */

/** Every language the current caption rules allow, excluding the target. */
function scopedLanguages(): string[] {
  const target = settings.target;
  const all = Object.keys(LANGUAGES).filter((lang) => lang !== target);
  const { mode, countries } = settings.autoTranslate;
  if (mode === "always") return all;
  const inCountries = new Set<string>();
  for (const country of countries) {
    for (const lang of langsForCountry(country)) inCountries.add(lang);
  }
  return mode === "only"
    ? all.filter((lang) => inCountries.has(lang))
    : all.filter((lang) => !inCountries.has(lang));
}

function dirsForLanguage(lang: string): string[] {
  return bergamotBothDirectionsFor({ from: lang, to: settings.target });
}

function isSupportedDir(dir: string): boolean {
  return supportedDirs.length === 0 || supportedDirs.includes(dir);
}

function scopeState() {
  const scope = scopedLanguages();
  const required = new Set<string>();
  let available = 0;
  for (const lang of scope) {
    const supported = dirsForLanguage(lang).filter(isSupportedDir);
    if (supported.length === 0) continue;
    available += 1;
    for (const dir of supported) required.add(dir);
  }
  const requiredDirs = [...required];
  const missing = requiredDirs.filter((dir) => !downloaded.bergamot.dirs.includes(dir));
  return {
    scope,
    required: requiredDirs,
    missing,
    available,
    ready: available > 0 && missing.length === 0,
  };
}

function setProgress(element: HTMLElement, value: number) {
  element.style.width = `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`;
}

function showProgress(wrap: HTMLElement, bar: HTMLElement, value: number) {
  wrap.classList.remove("hide");
  wrap.hidden = false;
  setProgress(bar, value);
}

async function downloadDirs(
  dirs: string[],
  onProgress?: (progress: number) => void,
): Promise<DownloadResult> {
  if (busy || dirs.length === 0) return { ok: dirs.length === 0 };
  busy = true;
  uiSelect.disabled = true;
  uiOnboard.disabled = true;
  downloadMissing.disabled = true;
  clearCache.disabled = true;
  for (const input of engineInputs) input.disabled = true;
  downloadMissing.textContent = t("Downloading…");
  packStatus.classList.add("hide");
  showProgress(packProgressWrap, packProgress, 0);
  let failure = "";
  try {
    await engine.downloadDirs(dirs, (progress) => {
      showProgress(packProgressWrap, packProgress, progress);
      packStatus.className = "sub";
      packStatus.textContent = t("Downloading packs… {pct}%", { pct: Math.round(progress * 100) });
      packStatus.classList.remove("hide");
      onProgress?.(progress);
    });
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  } finally {
    busy = false;
    uiSelect.disabled = false;
    uiOnboard.disabled = false;
    downloadMissing.disabled = false;
    clearCache.disabled = false;
    for (const input of engineInputs) input.disabled = false;
  }
  await refreshDownloads();
  packProgressWrap.classList.add("hide");
  packProgressWrap.hidden = true;
  setProgress(packProgress, 0);
  if (failure) {
    packStatus.className = "sub status-error";
    packStatus.textContent = failure;
    packStatus.classList.remove("hide");
  } else {
    packStatus.classList.add("hide");
    packStatus.textContent = "";
  }
  return failure ? { ok: false, error: failure } : { ok: true };
}

async function downloadTfModel(onProgress?: (progress: number) => void): Promise<DownloadResult> {
  if (busy) return { ok: false, error: t("Another download is already running.") };
  busy = true;
  uiSelect.disabled = true;
  uiOnboard.disabled = true;
  tfDownload.disabled = true;
  tfDelete.disabled = true;
  for (const input of modelInputs) input.disabled = true;
  for (const input of engineInputs) input.disabled = true;
  tfStatus.classList.add("hide");
  showProgress(tfProgressWrap, tfProgress, 0);
  let failure = "";
  try {
    await engine.downloadModel((progress) => {
      showProgress(tfProgressWrap, tfProgress, progress);
      tfStatus.className = "sub";
      const pct = Math.round(progress * 100);
      tfStatus.textContent =
        progress >= 0.99 ? t("Warming up model…") : t("Downloading model… {pct}%", { pct });
      tfStatus.classList.remove("hide");
      onProgress?.(progress);
    });
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  } finally {
    busy = false;
    uiSelect.disabled = false;
    uiOnboard.disabled = false;
    tfDownload.disabled = false;
    tfDelete.disabled = false;
    for (const input of modelInputs) input.disabled = false;
    for (const input of engineInputs) input.disabled = false;
  }
  await refreshDownloads();
  tfProgressWrap.classList.add("hide");
  tfProgressWrap.hidden = true;
  setProgress(tfProgress, 0);
  if (failure) {
    tfStatus.className = "sub status-error";
    tfStatus.textContent = failure;
    tfStatus.classList.remove("hide");
  } else {
    tfStatus.classList.add("hide");
    tfStatus.textContent = "";
  }
  return failure ? { ok: false, error: failure } : { ok: true };
}

async function downloadEverythingMissing(): Promise<DownloadResult> {
  if (busy) return { ok: false, error: t("Another download is already running.") };
  if (settings.engine === "transformers") {
    return await downloadTfModel();
  }
  const { missing } = scopeState();
  if (missing.length > 0) return await downloadDirs(missing);
  return { ok: true };
}

function renderPacks() {
  const { scope, required, missing } = scopeState();
  packRows.innerHTML = "";
  const ordered = [...scope].sort((a, b) =>
    (LANGUAGES[a]?.en ?? a).localeCompare(LANGUAGES[b]?.en ?? b),
  );

  if (ordered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "pack-empty";
    empty.textContent =
      settings.autoTranslate.mode === "only"
        ? t("Nothing to download yet. Add a country in What you read to choose languages.")
        : t("Nothing to download: your rules exclude every language.");
    packRows.append(empty);
    packCount.textContent = t("No languages");
  } else {
    const grid = document.createElement("div");
    grid.className = "pack-grid";
    for (const lang of ordered) {
      const meta = LANGUAGES[lang];
      if (!meta) continue;
      const dirs = dirsForLanguage(lang);
      const supported = dirs.filter(isSupportedDir);
      const installed = supported.length > 0 && supported.every((dir) => downloaded.bergamot.dirs.includes(dir));
      const partial = supported.length > 0 && supported.length < dirs.length;
      const bytes = supported.reduce((sum, dir) => sum + (packBytes[dir] ?? 0), 0);
      const chip = document.createElement("div");
      chip.className = `pack-chip${
        supported.length === 0 ? " bad" : partial ? " partial" : installed ? " ready" : ""
      }`;
      chip.title = `${meta.native} · ${dirs.join(", ")} · ${
        supported.length === 0
          ? t("Not available")
          : partial
            ? t("One-way only")
            : installed
              ? t("Ready")
              : t("Not downloaded")
      }`;
      const dot = document.createElement("span");
      dot.className = "pack-dot";
      dot.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.className = "pack-name";
      name.textContent = languageName(lang, uiLanguage);
      const tail = document.createElement("span");
      tail.className = "pack-tail";
      tail.textContent =
        supported.length === 0
          ? t("Unavailable")
          : partial
            ? t("One-way")
            : installed
              ? bytes > 0
                ? formatBytes(bytes)
                : t("Ready")
              : "";
      chip.append(dot, name, tail);
      grid.append(chip);
    }
    packRows.append(grid);
    packCount.textContent = t("Packs: {done}/{total}", {
      done: required.length - missing.length,
      total: required.length,
    });
  }

  downloadMissing.classList.toggle("hide", ordered.length === 0 || missing.length === 0);
  downloadMissing.textContent = t("Download packs ({n})", { n: missing.length });
  clearCache.hidden = downloaded.bergamot.dirs.length === 0;
}

function renderTransformers() {
  const tf = downloaded.transformers;
  const device = tf.device ?? "wasm";
  const high = settings.model === "1.3b";
  tfStatus.classList.add("hide");
  tfStatus.textContent = "";
  tfDownload.hidden = tf.downloaded;
  tfDelete.hidden = !tf.downloaded;
  tfDevice.hidden = !tf.downloaded;
  tfDevice.textContent =
    device === "webgpu"
      ? t("Running on the graphics card")
      : t("Running on the processor");
  tfModelSub.textContent = high
    ? t("About 1.7 GB. Better wording; use it if your computer has room.")
    : t("About 900 MB. Good for most chats.");
  tfDownload.textContent = high ? t("Download higher-quality model") : t("Download standard model");
  tfModelNote.textContent = gpu
    ? high
      ? t("Your graphics card can handle this. It uses more memory and loads more slowly.")
      : t("Your graphics card is available. Standard stays faster.")
    : high
      ? t("No graphics acceleration here. The higher-quality model will be slow; Standard is safer.")
      : t("This computer will use its processor. Standard is the right choice.");
  tfModelNote.className = `engine-note${!gpu && high ? " warn" : ""}`;
  gpuBadge.textContent = gpu
    ? t("Faster with WebGPU.")
    : t("Uses your processor, so captions may be slower.");
  gpuBadge.className = `engine-note${gpu ? "" : " warn"}`;
}

async function renderReadiness() {
  const kind = settings.engine;
  const target = settings.target;

  if (kind === "transformers") {
    let availability: Availability;
    try {
      availability = await engine.availability({ from: target === "en" ? "ja" : "en", to: target });
    } catch {
      availability = "downloadable";
    }
    if (kind !== settings.engine || target !== settings.target) return;
    const ready =
      isEngineReadyForTarget("transformers", target, downloaded) || availability === "available";
    readiness.className = `status-line ${ready ? "ok" : "off"}`;
    testTranslation.classList.toggle("hide", !ready);
    readinessTitle.textContent = ready ? t("Captions are ready") : t("One download left");
    readinessText.textContent = ready
      ? t("Everything is downloaded. Translation works on this computer.")
      : settings.model === "1.3b"
        ? t("Download the higher-quality model to turn captions on.")
        : t("Download the model to turn captions on. It stays on this computer.");
    updateDoneSummary();
    syncOnboardDownload();
    return;
  }

  const { scope, missing, available } = scopeState();
  const empty = scope.length === 0;
  const ready = !empty && available > 0 && missing.length === 0;
  readiness.className = `status-line ${ready ? "ok" : "off"}`;
  testTranslation.classList.toggle("hide", !ready);

  if (empty) {
    readinessTitle.textContent = t("No languages selected");
    readinessText.textContent = t("Add a country in What you read, or choose Everywhere.");
  } else if (available === 0) {
    readinessTitle.textContent = t("Not available for these languages");
    readinessText.textContent = t("Try the recommended engine, or change the countries.");
  } else if (ready) {
    readinessTitle.textContent = t("Captions are ready");
    readinessText.textContent = t("Every language you chose has its pack.");
  } else {
    readinessTitle.textContent = t("Language packs needed");
    readinessText.textContent = t("Download the language packs for the countries you chose.");
  }
  updateDoneSummary();
  syncOnboardDownload();
}

async function refreshDownloads() {
  downloaded = await engine.downloaded();
  gpu = await engine.webgpu();
  const storedPacks = (await chrome.storage.local.get("tsBergamotPacks")) as {
    tsBergamotPacks?: Record<string, { bytes?: number }>;
  };
  packBytes = Object.fromEntries(
    Object.entries(storedPacks.tsBergamotPacks ?? {}).map(([dir, meta]) => [dir, meta?.bytes ?? 0]),
  );
  if (supportedDirs.length === 0) {
    try {
      supportedDirs = await engine.listDirs();
    } catch {
      supportedDirs = [];
    }
  }
  renderPacks();
  renderTransformers();
  await renderReadiness();
}

/* ---------------- engines ---------------- */

async function chooseEngine(kind: EngineKind) {
  if (busy) {
    render();
    return;
  }
  if (settings.engine === kind) return;
  settings = { ...settings, engine: kind };
  persist();
  engine.setKind(kind);
  render();
  await engine.unload();
  await refreshDownloads();
}

async function chooseModel(model: NllbModel) {
  if (busy) {
    render();
    return;
  }
  if (settings.model === model) return;
  settings = { ...settings, model };
  persist();
  engine.setModel(model);
  render();
  await engine.unload();
  await refreshDownloads();
}

function bindEngineInputs() {
  for (const input of engineInputs) {
    input.addEventListener("change", () => {
      if (input.checked) void chooseEngine(input.value as EngineKind);
    });
  }
}

function bindModelInputs() {
  for (const input of modelInputs) {
    input.addEventListener("change", () => {
      if (input.checked) void chooseModel(input.value as NllbModel);
    });
  }
}

/* ---------------- page ---------------- */

const SAMPLES: Record<string, string> = {
  ar: "مرحبًا، سعيد بلقائك",
  bg: "Здравей, приятно ми е да се запознаем",
  bn: "হ্যালো, আপনার সাথে পরিচিত হতে পেরে ভালো লাগলো",
  cs: "Ahoj, rád tě poznávám",
  da: "Hej, rart at møde dig",
  de: "Hallo, schön dich kennenzulernen",
  el: "Γεια σου, χαίρομαι που σε γνωρίζω",
  en: "Hi, nice to meet you",
  es: "Hola, encantado de conocerte",
  fi: "Hei, hauska tutustua",
  fr: "Bonjour, ravi de te rencontrer",
  he: "שלום, נעים להכיר",
  hi: "नमस्ते, आपसे मिलकर खुशी हुई",
  hr: "Bok, drago mi je upoznati te",
  hu: "Szia, örülök, hogy megismerhetlek",
  id: "Hai, senang bertemu denganmu",
  it: "Ciao, piacere di conoscerti",
  ja: "こんにちは、はじめまして",
  kn: "ನಮಸ್ಕಾರ, ನಿಮ್ಮನ್ನು ಭೇಟಿಯಾಗಲು ಸಂತೋಷವಾಗಿದೆ",
  ko: "안녕하세요, 만나서 반가워요",
  lt: "Labas, malonu susipažinti",
  mr: "नमस्कार, तुम्हाला भेटून आनंद झाला",
  nl: "Hallo, leuk je te ontmoeten",
  no: "Hei, hyggelig å møte deg",
  pl: "Cześć, miło cię poznać",
  pt: "Olá, prazer em conhecer você",
  ro: "Bună, mă bucur să te cunosc",
  ru: "Привет, приятно познакомиться",
  sk: "Ahoj, rád ťa spoznávam",
  sl: "Živjo, lepo te je spoznati",
  sv: "Hej, trevligt att träffas",
  ta: "வணக்கம், உங்களைச் சந்தித்ததில் மகிழ்ச்சி",
  te: "హాయ్, మిమ్మల్ని కలవడం సంతోషం",
  th: "สวัสดี ยินดีที่ได้รู้จัก",
  tr: "Merhaba, tanıştığımıza memnun oldum",
  uk: "Привіт, приємно познайомитися",
  vi: "Xin chào, rất vui được gặp bạn",
  zh: "你好，很高兴认识你",
  "zh-Hant": "你好，很高興認識你",
};

function testPair(): { from: string; to: string } {
  const scope = scopedLanguages();
  const preferred = ["ja", "zh", "ar", "en", "es", "fr", "de", "pt", "ru", "ko", "hi"];
  const from = preferred.find((lang) => scope.includes(lang)) ?? scope[0] ?? "ja";
  return { from, to: settings.target };
}

async function testCurrentPair() {
  const pair = testPair();
  testOut.classList.remove("hide", "error");
  testOut.className = "output";
  testOut.textContent = t("Translating a sample…");
  testTranslation.disabled = true;
  const sample = SAMPLES[pair.from] ?? "Hello there";
  const started = performance.now();
  try {
    const result = await engine.translate(pair, sample);
    const elapsed = Math.round(performance.now() - started);
    testOut.textContent = `${sample} → ${result}`;
    const time = document.createElement("span");
    time.className = "test-time";
    time.textContent = `${elapsed} ms`;
    testOut.append(" ", time);
  } catch (error) {
    testOut.className = "output error";
    testOut.textContent =
      error instanceof Error ? error.message : t("The local engine could not translate this sample.");
  } finally {
    testTranslation.disabled = false;
  }
}

function relative(at: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (seconds < 45) return t("just now");
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t("{n} min ago", { n: minutes });
  const hours = Math.round(minutes / 60);
  return t("{n} h ago", { n: hours });
}

async function renderInjection() {
  const injection = byId<HTMLElement>("injection");
  const stored = (await chrome.storage.local.get("tsLastSeen")) as {
    tsLastSeen?: { host?: string; at?: number };
  };
  const seen = stored.tsLastSeen;
  if (seen?.host && seen.at) {
    injection.textContent = t("Last seen on {host} · {time}.", {
      host: seen.host,
      time: relative(seen.at),
    });
    return;
  }
  injection.textContent = t("Not seen yet. Open TwoStrangers and refresh the page after installing.");
}

async function init() {
  settings = await loadSettings();
  applyLocale(true);
  rebuildCountries();
  fillUiLanguage();
  fillTarget();
  updateOnboardPreview();
  engine.setKind(settings.engine);
  engine.setModel(settings.model);
  void renderInjection();

  const forceWelcome = new URLSearchParams(location.search).has("welcome");
  const showOnboarding = forceWelcome || !settings.onboarded;
  setView(showOnboarding ? "onboarding" : "settings");
  if (showOnboarding) showStep(1);

  uiSelect.addEventListener("change", () => void changeUiLanguage(uiSelect.value));
  uiOnboard.addEventListener("change", () => void changeUiLanguage(uiOnboard.value));

  welcomeWord.addEventListener("pointerenter", cycleGreeting);
  welcomeWord.addEventListener("pointerdown", cycleGreeting);
  welcomeWord.addEventListener("animationend", () => welcomeWord.classList.remove("swapping"));

  byId<HTMLButtonElement>("onboardNext1").addEventListener("click", () => showStep(2));
  skipOnboarding.addEventListener("click", async () => {
    settings = { ...settings, onboarded: true };
    await writeSettings(settings);
    setView("settings");
    requestAnimationFrame(() => settingsHeading.focus({ preventScroll: true }));
  });
  byId<HTMLButtonElement>("onboardBack2").addEventListener("click", () => showStep(1));
  byId<HTMLButtonElement>("onboardNext2").addEventListener("click", () => showStep(3));
  byId<HTMLButtonElement>("onboardBack3").addEventListener("click", () => showStep(2));
  onboardNext3.addEventListener("click", () => showStep(4));
  onboardLangSearch.addEventListener("input", renderOnboardLanguages);
  onboardDownloadBtn.addEventListener("click", () => void startOnboardDownload());
  onboardDownloadLater.addEventListener("click", () => showStep(4));
  byId<HTMLButtonElement>("finish").addEventListener("click", () => void completeSetup(true));
  byId<HTMLButtonElement>("reviewSettings").addEventListener("click", () => void completeSetup(false));
  byId<HTMLButtonElement>("setupGuide").addEventListener("click", openSetupGuide);

  targetSelect.addEventListener("change", () => {
    setTarget(targetSelect.value);
  });

  const showToolbar = byId<HTMLInputElement>("showToolbar");
  showToolbar.checked = settings.showToolbar;
  showToolbar.addEventListener("change", () => {
    settings = { ...settings, showToolbar: showToolbar.checked };
    persist();
  });

  for (const input of modeInputs) {
    input.addEventListener("change", () => {
      if (input.checked) setMode(input.value as Settings["autoTranslate"]["mode"]);
    });
  }

  ruleInput.addEventListener("focus", () => {
    if (settings.autoTranslate.mode !== "always") openList();
  });
  ruleInput.addEventListener("click", () => {
    if (settings.autoTranslate.mode !== "always") openList();
  });
  ruleInput.addEventListener("input", () => {
    if (!listOpen) openList();
    else renderList();
  });
  ruleInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeList();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!listOpen) openList();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const next = Math.min(Math.max(active + delta, 0), current.length - 1);
      setActive(next);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const item = current[active];
      if (item) choose(item);
      return;
    }
    if (event.key === "Tab") closeList();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!listOpen) return;
    if (!rulePicker.contains(event.target as Node)) closeList();
  });

  clearAll.addEventListener("click", () => {
    settings = { ...settings, autoTranslate: { ...settings.autoTranslate, countries: [] } };
    persist();
    render();
    renderPacks();
    void renderReadiness();
  });

  downloadMissing.addEventListener("click", () => void downloadEverythingMissing());
  clearCache.addEventListener("click", async () => {
    if (downloaded.bergamot.dirs.length === 0) return;
    if (!window.confirm(t("Clear all downloaded language packs? They can be downloaded again."))) return;
    await engine.deleteDirs(downloaded.bergamot.dirs);
    await refreshDownloads();
  });
  testTranslation.addEventListener("click", () => void testCurrentPair());
  tfDownload.addEventListener("click", () => void downloadTfModel());
  tfDelete.addEventListener("click", async () => {
    if (!window.confirm(t("Remove the downloaded model? You can download it again."))) return;
    await engine.deleteModel();
    await refreshDownloads();
  });

  chrome.storage.onChanged.addListener(() => {
    if (!busy) void refreshDownloads();
  });

  bindEngineInputs();
  bindModelInputs();
  engine.setModel(settings.model);
  gpu = await engine.webgpu();
  render();
  renderTransformers();
  await refreshDownloads();
  render();
  syncOnboardDownload();
  updateDoneSummary();
}

void init();
