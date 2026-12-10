import { RealEngine } from "./engine";
import {
  LANGUAGES,
  TARGETS,
  countriesForLanguage,
  countryName,
  flagOf,
  langsForCountry,
} from "./languages";
import { loadSettings, writeSettings, type Settings } from "./settings";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const welcome = byId<HTMLElement>("welcome");
const targetSelect = byId<HTMLSelectElement>("target");
const ruleSearch = byId<HTMLInputElement>("ruleSearch");
const rulePick = byId<HTMLSelectElement>("rulePick");
const rulePicker = byId<HTMLElement>("rulePicker");
const ruleHead = byId<HTMLElement>("ruleHead");
const tags = byId<HTMLElement>("tags");
const tagCount = byId<HTMLElement>("tagCount");
const clearAll = byId<HTMLButtonElement>("clearAll");
const modeNote = byId<HTMLParagraphElement>("modeNote");
const modeInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=mode]")];

const engine = new RealEngine();
let settings: Settings;

const COUNTRIES: { code: string; name: string; search: string }[] = [
  ...new Set(Object.values(LANGUAGES).flatMap((meta) => meta.countries)),
]
  .map((code) => ({
    code,
    name: countryName(code),
    search: `${countryName(code)} ${langsForCountry(code)
      .map((lang) => LANGUAGES[lang]?.native ?? "")
      .join(" ")}`.toLowerCase(),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const PLACEHOLDER = "Choose a language or country…";

function languagesOfCountry(code: string): string[] {
  return langsForCountry(code).map((lang) => LANGUAGES[lang]?.en ?? lang);
}

function languageSuffix(code: string): string {
  const names = languagesOfCountry(code);
  return names.length > 0 ? names.join(", ") : "—";
}

function fillTarget() {
  targetSelect.innerHTML = "";
  for (const { code, label } of TARGETS) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = label;
    option.selected = code === settings.target;
    targetSelect.append(option);
  }
}

function persist() {
  void writeSettings(settings);
}

function setMode(mode: Settings["autoTranslate"]["mode"]) {
  settings = { ...settings, autoTranslate: { ...settings.autoTranslate, mode } };
  persist();
  render();
}

function addLanguage(code: string) {
  const add = countriesForLanguage(code);
  if (add.length === 0) return;
  const next = new Set(settings.autoTranslate.countries);
  for (const country of add) next.add(country);
  settings = {
    ...settings,
    autoTranslate: { ...settings.autoTranslate, countries: [...next] },
  };
  persist();
  render();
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
}

function buildPicker() {
  const query = ruleSearch.value.trim().toLowerCase();
  const chosen = new Set(settings.autoTranslate.countries);
  rulePick.innerHTML = "";

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = PLACEHOLDER;
  rulePick.append(placeholder);

  const languageGroup = document.createElement("optgroup");
  languageGroup.label = "Languages";
  for (const { code } of TARGETS) {
    const meta = LANGUAGES[code]!;
    const remaining = meta.countries.filter((country) => !chosen.has(country));
    if (remaining.length === 0) continue;
    if (
      query &&
      !meta.native.toLowerCase().includes(query) &&
      !meta.en.toLowerCase().includes(query) &&
      !remaining.some((country) => countryName(country).toLowerCase().includes(query))
    ) {
      continue;
    }
    const option = document.createElement("option");
    option.value = `lang:${code}`;
    option.textContent = `${meta.native} · ${meta.en} — ${remaining.length} ${remaining.length === 1 ? "country" : "countries"}`;
    languageGroup.append(option);
  }
  if (languageGroup.childElementCount > 0) rulePick.append(languageGroup);

  const countryGroup = document.createElement("optgroup");
  countryGroup.label = "Countries";
  for (const country of COUNTRIES) {
    if (chosen.has(country.code)) continue;
    if (query && !country.search.includes(query) && !country.code.toLowerCase().includes(query)) {
      continue;
    }
    const option = document.createElement("option");
    option.value = `country:${country.code}`;
    option.textContent = `${flagOf(country.code)} ${country.name} — ${languageSuffix(country.code)}`;
    countryGroup.append(option);
  }
  if (countryGroup.childElementCount > 0) rulePick.append(countryGroup);

  rulePick.disabled = rulePick.options.length <= 1;
}

function renderTags() {
  const chosen = [...settings.autoTranslate.countries].sort((a, b) =>
    countryName(a).localeCompare(countryName(b)),
  );
  tags.innerHTML = "";
  for (const code of chosen) {
    const tag = document.createElement("span");
    tag.className = "tag";
    const name = document.createElement("span");
    name.className = "tag-name";
    name.textContent = `${flagOf(code)} ${countryName(code)}`;
    const language = document.createElement("span");
    language.className = "tag-lang";
    language.textContent = languageSuffix(code);
    tag.append(name, language);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${countryName(code)}`);
    remove.addEventListener("click", () => removeCountry(code));
    tag.append(remove);
    tags.append(tag);
  }
  tagCount.textContent =
    chosen.length === 0
      ? "No countries yet."
      : `${chosen.length} ${chosen.length === 1 ? "country" : "countries"}`;
  clearAll.hidden = chosen.length === 0;
}

function renderNote() {
  const { mode, countries } = settings.autoTranslate;
  if (mode === "always") {
    modeNote.textContent = "Every language translates. Choose “Only these” or “All except these” to limit it.";
    return;
  }
  if (mode === "only") {
    modeNote.textContent =
      countries.length === 0
        ? "Nothing translates automatically yet — add a language or country below, or use the toolbar in a chat."
        : `Only messages from ${countries.length} ${countries.length === 1 ? "country" : "countries"} translate automatically. The toolbar can still force one chat.`;
    return;
  }
  modeNote.textContent =
    countries.length === 0
      ? "Nothing is excluded, so everything translates automatically."
      : `Everything except ${countries.length} ${countries.length === 1 ? "country" : "countries"} translates automatically.`;
}

function render() {
  for (const input of modeInputs) input.checked = input.value === settings.autoTranslate.mode;
  const limited = settings.autoTranslate.mode !== "always";
  ruleHead.classList.toggle("hide", !limited);
  rulePicker.classList.toggle("hide", !limited);
  tags.classList.toggle("hide", !limited);
  document.querySelector(".tags-foot")?.classList.toggle("hide", !limited);
  if (limited) {
    buildPicker();
    renderTags();
  }
  renderNote();
}

async function init() {
  settings = await loadSettings();
  fillTarget();

  welcome.classList.toggle(
    "hide",
    !(new URLSearchParams(location.search).has("welcome") || !settings.onboarded),
  );

  targetSelect.addEventListener("change", () => {
    settings = { ...settings, target: targetSelect.value };
    persist();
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
  ruleSearch.addEventListener("input", buildPicker);
  rulePick.addEventListener("change", () => {
    const value = rulePick.value;
    rulePick.value = "";
    if (value.startsWith("lang:")) addLanguage(value.slice(5));
    else if (value.startsWith("country:")) addCountry(value.slice(8));
  });
  clearAll.addEventListener("click", () => {
    settings = { ...settings, autoTranslate: { ...settings.autoTranslate, countries: [] } };
    persist();
    render();
  });

  byId<HTMLButtonElement>("try").addEventListener("click", async () => {
    const output = byId<HTMLParagraphElement>("tryOut");
    output.className = "output muted";
    output.textContent = "Preparing the language pack…";
    try {
      const pair = { from: "ja", to: settings.target };
      await engine.prepare(pair, (progress) => {
        output.textContent = `Downloading language pack… ${Math.round(progress * 100)}%`;
      });
      output.className = "output";
      output.textContent = await engine.translate(pair, "こんにちは、元気ですか？");
    } catch {
      output.className = "output error";
      output.textContent =
        "This browser can't translate on-device. Chrome 138+ on desktop is required.";
    }
  });

  byId<HTMLButtonElement>("finish").addEventListener("click", async () => {
    settings = { ...settings, onboarded: true };
    await writeSettings(settings);
    await chrome.tabs.create({ url: "https://twostrangers.pages.dev/chat" });
    window.close();
  });

  render();
}

void init();
