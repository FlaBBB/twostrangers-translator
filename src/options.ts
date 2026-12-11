import { createEngine } from "./engine";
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
const ruleInput = byId<HTMLInputElement>("ruleInput");
const ruleList = byId<HTMLElement>("ruleList");
const rulePicker = byId<HTMLElement>("rulePicker");
const ruleHead = byId<HTMLElement>("ruleHead");
const tags = byId<HTMLElement>("tags");
const tagCount = byId<HTMLElement>("tagCount");
const clearAll = byId<HTMLButtonElement>("clearAll");
const modeNote = byId<HTMLParagraphElement>("modeNote");
const packFrom = byId<HTMLSelectElement>("packFrom");
const packDownload = byId<HTMLButtonElement>("packDownload");
const packStatus = byId<HTMLParagraphElement>("packStatus");
const modeInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=mode]")];

const engine = createEngine();
let settings: Settings;

const COUNTRIES: { code: string; name: string; search: string }[] = [
  ...new Set(Object.values(LANGUAGES).flatMap((meta) => meta.countries)),
]
  .map((code) => ({
    code,
    name: countryName(code),
    search: `${countryName(code)} ${langsForCountry(code)
      .map((lang) => LANGUAGES[lang]?.en ?? "")
      .join(" ")}`.toLowerCase(),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

type Item = { value: string; label: string; group: "Languages" | "Countries" };
let current: Item[] = [];
let active = -1;
let listOpen = false;

function fillPackFrom(defaultFrom: string) {
  packFrom.innerHTML = "";
  for (const { code, label } of TARGETS) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = label;
    option.selected = code === defaultFrom;
    packFrom.append(option);
  }
}

function packPair() {
  return { from: packFrom.value, to: settings.target };
}

async function refreshPackStatus() {
  const pair = packPair();
  packStatus.className = "sub";
  packStatus.textContent = "Checking…";
  const availability = await engine.availability(pair);
  if (packFrom.value === pair.from && settings.target === pair.to) {
    packStatus.textContent =
      availability === "available"
        ? "Ready — this pair is already installed."
        : availability === "unavailable"
          ? "This pair isn't available on this browser."
          : "Not downloaded yet.";
  }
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

function languageSuffix(code: string): string {
  const names = langsForCountry(code).map((lang) => LANGUAGES[lang]?.en ?? lang);
  return names.length > 0 ? names.join(", ") : "—";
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
  settings = { ...settings, autoTranslate: { ...settings.autoTranslate, countries: [...next] } };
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

function matches(query: string, label: string, extra = ""): boolean {
  if (!query) return true;
  return label.toLowerCase().includes(query) || extra.includes(query);
}

function buildItems(): Item[] {
  const query = ruleInput.value.trim().toLowerCase();
  const chosen = new Set(settings.autoTranslate.countries);
  const items: Item[] = [];

  for (const { code, label } of TARGETS) {
    const meta = LANGUAGES[code];
    if (!meta) continue;
    const remaining = meta.countries.filter((country) => !chosen.has(country));
    if (remaining.length === 0) continue;
    const optionLabel = `${label} — ${remaining.length} ${remaining.length === 1 ? "country" : "countries"}`;
    const countryNames = remaining.map((country) => countryName(country)).join(" ");
    if (!matches(query, optionLabel, countryNames.toLowerCase())) continue;
    items.push({ value: `lang:${code}`, label: optionLabel, group: "Languages" });
  }

  for (const country of COUNTRIES) {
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
      ? `Nothing matches “${ruleInput.value.trim()}”.`
      : "Everything is already added.";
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
      header.textContent = group;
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
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${countryName(code)}`);
    remove.addEventListener("click", () => removeCountry(code));
    tag.append(name, language, remove);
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
  if (!limited) closeList();
  else if (listOpen) renderList();
  renderTags();
  renderNote();
}

function relative(at: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} h ago`;
}

async function renderInjection() {
  const status = byId<HTMLParagraphElement>("injection");
  const stored = (await chrome.storage.local.get("tsLastSeen")) as {
    tsLastSeen?: { host?: string; at?: number };
  };
  const seen = stored.tsLastSeen;
  if (seen?.host && seen.at) {
    status.textContent = `Toolbar active on ${seen.host} · ${relative(seen.at)}.`;
    return;
  }
  status.textContent =
    "Toolbar not seen yet — after installing, refresh the site tab (Chrome only injects into pages loaded after the reload).";
}

async function init() {
  settings = await loadSettings();
  void renderInjection();
  fillTarget();

  welcome.classList.toggle(
    "hide",
    !(new URLSearchParams(location.search).has("welcome") || !settings.onboarded),
  );

  targetSelect.addEventListener("change", () => {
    settings = { ...settings, target: targetSelect.value };
    persist();
    void refreshPackStatus();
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
  });

  const stored = (await chrome.storage.local.get("tsLastPeerLang")) as { tsLastPeerLang?: string };
  const defaultFrom =
    stored.tsLastPeerLang && LANGUAGES[stored.tsLastPeerLang]
      ? stored.tsLastPeerLang
      : settings.target === "en"
        ? "ja"
        : "en";
  fillPackFrom(defaultFrom);
  packFrom.addEventListener("change", () => void refreshPackStatus());
  void refreshPackStatus();

  packDownload.addEventListener("click", async () => {
    const pair = packPair();
    const availability = await engine.availability(pair);
    if (availability === "unavailable") {
      packStatus.className = "sub";
      packStatus.textContent = "This pair isn't available on this browser.";
      return;
    }
    if (availability === "available") {
      packStatus.className = "sub";
      packStatus.textContent = "Already installed.";
      return;
    }

    packDownload.disabled = true;
    packDownload.textContent = "Downloading…";
    packStatus.className = "sub";
    packStatus.textContent = "Starting… Chrome fetches packs itself, so they don't appear in this page's Network panel.";
    let settled = false;
    const watchdog = setTimeout(() => {
      if (!settled) {
        packStatus.textContent =
          "Still waiting for Chrome… the pack download runs in the browser, not in this page.";
      }
    }, 15_000);
    try {
      await engine.prepare(pair, (progress) => {
        packStatus.textContent = `Downloading… ${Math.round(progress * 100)}%`;
      });
      const after = await engine.availability(pair);
      packStatus.textContent = after === "available" ? "Ready." : "Download didn't finish. Try again.";
    } catch {
      packStatus.textContent = "Download failed. Check your connection and try again.";
    } finally {
      settled = true;
      clearTimeout(watchdog);
      packDownload.disabled = false;
      packDownload.textContent = "Download pack";
    }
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
