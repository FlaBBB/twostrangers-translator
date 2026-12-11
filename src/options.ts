import { createEngine, type Availability } from "./engine";
import {
  LANGUAGES,
  TARGETS,
  bergamotBothDirectionsFor,
  countriesForLanguage,
  countryName,
  flagOf,
  langsForCountry,
} from "./languages";
import { formatBytes, isEngineReadyForTarget, type DownloadedState } from "./readiness";
import { loadSettings, writeSettings, type EngineKind, type NllbModel, type Settings } from "./settings";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const welcome = byId<HTMLElement>("welcome");
const targetSelect = byId<HTMLSelectElement>("target");
const ruleInput = byId<HTMLInputElement>("ruleInput");
const ruleList = byId<HTMLElement>("ruleList");
const rulePicker = byId<HTMLElement>("rulePicker");
const countryDetails = byId<HTMLDetailsElement>("countryDetails");
const countrySummary = byId<HTMLElement>("countrySummary");
const tags = byId<HTMLElement>("tags");
const clearAll = byId<HTMLButtonElement>("clearAll");
const modeNote = byId<HTMLParagraphElement>("modeNote");
const modeInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=mode]")];
const engineInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=engine]")];
const modelInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=tfModel]")];

const readiness = byId<HTMLElement>("readiness");
const readinessTitle = byId<HTMLElement>("readinessTitle");
const readinessText = byId<HTMLElement>("readinessText");
const engineName = byId<HTMLElement>("engineName");
const engineMeta = byId<HTMLElement>("engineMeta");
const engineActions = byId<HTMLElement>("engineActions");
const downloadMissing = byId<HTMLButtonElement>("downloadMissing");
const testTranslation = byId<HTMLButtonElement>("testTranslation");
const testOut = byId<HTMLElement>("testOut");
const packFeedback = byId<HTMLElement>("packFeedback");
const tfFeedback = byId<HTMLElement>("tfFeedback");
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

const engine = createEngine();
let settings: Settings;
let downloaded: DownloadedState = {
  bergamot: { dirs: [] },
  transformers: { downloaded: false },
};
let supportedDirs: string[] = [];
let gpu = false;
let busy = false;

let packBytes: Record<string, number> = {};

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

/* ---------------- countries / auto rules (unchanged behaviour) ---------------- */

type Item = { value: string; label: string; group: "Languages" | "Countries" };
let current: Item[] = [];
let active = -1;
let listOpen = false;

function languageSuffix(code: string): string {
  const names = langsForCountry(code).map((lang) => LANGUAGES[lang]?.en ?? lang);
  return names.length > 0 ? names.join(", ") : "—";
}

function setMode(mode: Settings["autoTranslate"]["mode"]) {
  settings = { ...settings, autoTranslate: { ...settings.autoTranslate, mode } };
  persist();
  render();
  if (mode !== "always" && settings.autoTranslate.countries.length === 0) {
    countryDetails.open = true;
  }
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
  clearAll.hidden = chosen.length === 0;
  countrySummary.textContent =
    chosen.length === 0
      ? settings.autoTranslate.mode === "except"
        ? "Choose excluded countries"
        : "Choose countries"
      : `Edit ${settings.autoTranslate.mode === "except" ? "excluded countries" : "countries"} · ${chosen.length} selected`;
}

function renderNote() {
  const { mode, countries } = settings.autoTranslate;
  if (mode === "always") {
    modeNote.textContent = "Start On everywhere.";
    return;
  }
  if (mode === "only") {
    modeNote.textContent =
      countries.length === 0
        ? "Choose at least one country below."
        : "Start On only in listed countries.";
    return;
  }
  modeNote.textContent =
    countries.length === 0
      ? "Start On everywhere."
      : "Start On except in listed countries.";
}

function renderEngineSummary() {
  if (settings.engine === "bergamot") {
    engineName.textContent = "Bergamot";
    engineMeta.textContent = "Language packs · about 15–40 MB per language";
    return;
  }
  const high = settings.model === "1.3b";
  engineName.textContent = "NLLB-200";
  engineMeta.textContent = high
    ? "Transformers.js · Higher quality 1.3B · about 1.7 GB"
    : "Transformers.js · Standard 600M · about 900 MB";
}

function syncEngineActions() {
  const noDownload =
    settings.engine === "transformers"
      ? downloaded.transformers.downloaded
      : scopeState().available === 0 || scopeState().missing.length === 0;
  engineActions.classList.toggle("hide", noDownload);
}

function render() {
  for (const input of modeInputs) input.checked = input.value === settings.autoTranslate.mode;
  const limited = settings.autoTranslate.mode !== "always";
  countryDetails.classList.toggle("hide", !limited);
  if (!limited) closeList();
  else if (listOpen) renderList();
  renderTags();
  renderNote();
  for (const input of engineInputs) input.checked = input.value === settings.engine;
  for (const input of modelInputs) input.checked = input.value === settings.model;
  bergamotPanel.classList.toggle("hide", settings.engine !== "bergamot");
  runtimePanel.classList.toggle("hide", settings.engine !== "transformers");
  packFeedback.classList.toggle("hide", settings.engine !== "bergamot");
  tfFeedback.classList.toggle("hide", settings.engine !== "transformers");
  tfDownload.hidden = settings.engine !== "transformers" || downloaded.transformers.downloaded;
  if (settings.engine !== "bergamot") downloadMissing.classList.add("hide");
  renderEngineSummary();
  syncEngineActions();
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
  setProgress(bar, value);
}

async function downloadDirs(dirs: string[]): Promise<void> {
  if (busy || dirs.length === 0) return;
  busy = true;
  downloadMissing.disabled = true;
  clearCache.disabled = true;
  for (const input of engineInputs) input.disabled = true;
  const label = `${dirs.length} pack${dirs.length === 1 ? "" : "s"}`;
  downloadMissing.textContent = "Downloading…";
  packStatus.classList.add("hide");
  showProgress(packProgressWrap, packProgress, 0);
  let failure = "";
  try {
    await engine.downloadDirs(dirs, (progress) => {
      showProgress(packProgressWrap, packProgress, progress);
      packStatus.className = "sub";
      packStatus.textContent = `Downloading ${label}… ${Math.round(progress * 100)}%`;
      packStatus.classList.remove("hide");
    });
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  } finally {
    busy = false;
    downloadMissing.disabled = false;
    clearCache.disabled = false;
    for (const input of engineInputs) input.disabled = false;
  }
  await refreshDownloads();
  packProgressWrap.classList.add("hide");
  setProgress(packProgress, 0);
  if (failure) {
    packStatus.className = "sub status-error";
    packStatus.textContent = failure;
    packStatus.classList.remove("hide");
  } else {
    packStatus.classList.add("hide");
    packStatus.textContent = "";
  }
}

async function downloadTfModel(): Promise<void> {
  if (busy) return;
  busy = true;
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
        progress >= 0.99 ? "Warming up model…" : `Downloading model… ${pct}%`;
      tfStatus.classList.remove("hide");
    });
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  } finally {
    busy = false;
    tfDownload.disabled = false;
    tfDelete.disabled = false;
    for (const input of modelInputs) input.disabled = false;
    for (const input of engineInputs) input.disabled = false;
  }
  await refreshDownloads();
  tfProgressWrap.classList.add("hide");
  setProgress(tfProgress, 0);
  if (failure) {
    tfStatus.className = "sub status-error";
    tfStatus.textContent = failure;
    tfStatus.classList.remove("hide");
  } else {
    tfStatus.classList.add("hide");
    tfStatus.textContent = "";
  }
}

async function downloadEverythingMissing(): Promise<void> {
  if (busy) return;
  if (settings.engine === "transformers") {
    await downloadTfModel();
    return;
  }
  const { missing } = scopeState();
  if (missing.length > 0) await downloadDirs(missing);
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
        ? "Nothing to download yet. Add countries above to choose languages."
        : "Nothing to download: your rules exclude every language.";
    packRows.append(empty);
    packCount.textContent = "No languages";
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
          ? "Not available"
          : partial
            ? "One-way only"
            : installed
              ? "Ready"
              : "Not downloaded"
      }`;
      const dot = document.createElement("span");
      dot.className = "pack-dot";
      dot.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.className = "pack-name";
      name.textContent = meta.en;
      const tail = document.createElement("span");
      tail.className = "pack-tail";
      tail.textContent =
        supported.length === 0
          ? "Unavailable"
          : partial
            ? "One-way"
            : installed
              ? bytes > 0
                ? formatBytes(bytes)
                : "Ready"
              : "";
      chip.append(dot, name, tail);
      grid.append(chip);
    }
    packRows.append(grid);
    packCount.textContent = `${required.length - missing.length}/${required.length} pack${
      required.length === 1 ? "" : "s"
    }`;
  }

  downloadMissing.classList.toggle(
    "hide",
    settings.engine !== "bergamot" || ordered.length === 0 || missing.length === 0,
  );
  downloadMissing.textContent = `Download ${missing.length} pack${missing.length === 1 ? "" : "s"}`;
  clearCache.hidden = downloaded.bergamot.dirs.length === 0;
  syncEngineActions();
}

function renderTransformers() {
  const tf = downloaded.transformers;
  const device = tf.device ?? "wasm";
  const high = settings.model === "1.3b";
  tfStatus.classList.add("hide");
  tfStatus.textContent = "";
  tfDownload.hidden = tf.downloaded || settings.engine !== "transformers";
  tfDelete.hidden = !tf.downloaded;
  tfDevice.hidden = !tf.downloaded;
  tfDevice.textContent = `Device: ${device === "webgpu" ? "WebGPU" : "CPU (WASM)"}`;
  tfModelSub.textContent = high
    ? "NLLB-200 distilled 1.3B · quantized ONNX. Better translations; larger download."
    : "NLLB-200 distilled 600M · quantized ONNX. The default; fastest.";
  tfDownload.textContent = high ? "Download 1.3B model" : "Download 600M model";
  tfModelNote.textContent = gpu
    ? high
      ? "WebGPU available — this is the quality pick; more memory and a slower first load."
      : "WebGPU available. Switch to 1.3B only if you want more quality; 600M stays faster."
    : high
      ? "No WebGPU — 1.3B works on CPU but is much slower. 600M is the safer default."
      : "No WebGPU — 600M is the right default for this machine.";
  tfModelNote.className = `engine-note${!gpu && high ? " warn" : ""}`;
  gpuBadge.textContent = gpu
    ? "WebGPU available."
    : "No WebGPU detected — CPU mode is active.";
  gpuBadge.className = `engine-note${gpu ? "" : " warn"}`;
  syncEngineActions();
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
    readinessTitle.textContent = ready ? "Ready to translate" : "Finish setup";
    readinessText.textContent = ready
      ? "Runs offline on this device."
      : settings.model === "1.3b"
        ? "Download the 1.3B model to start translating."
        : "Download the 600M model to start translating.";
    return;
  }

  const { scope, missing, available } = scopeState();
  const empty = scope.length === 0;
  const ready = !empty && available > 0 && missing.length === 0;
  readiness.className = `status-line ${ready ? "ok" : "off"}`;
  testTranslation.classList.toggle("hide", !ready);

  if (empty) {
    readinessTitle.textContent = "Choose languages";
    readinessText.textContent = "Add at least one country above, then download its packs.";
  } else if (available === 0) {
    readinessTitle.textContent = "No packs for these languages";
    readinessText.textContent = "Change the countries above, or use Transformers.js.";
  } else if (ready) {
    readinessTitle.textContent = "Ready to translate";
    readinessText.textContent = "Every allowed language has its pack.";
  } else {
    readinessTitle.textContent = "Finish setup";
    readinessText.textContent = `${missing.length} pack${missing.length === 1 ? "" : "s"} still to download.`;
  }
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
  ja: "こんにちは、元気ですか？",
  zh: "你好",
  ar: "مرحبا",
  en: "Hello there",
  es: "Hola",
  fr: "Bonjour",
  de: "Hallo",
  pt: "Olá",
  ru: "Привет",
  ko: "안녕하세요",
  hi: "नमस्ते",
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
  testOut.textContent = "Translating a sample…";
  const sample = SAMPLES[pair.from] ?? "Hello there";
  try {
    const result = await engine.translate(pair, sample);
    testOut.textContent = `${sample} → ${result}`;
  } catch (error) {
    testOut.className = "output error";
    testOut.textContent =
      error instanceof Error ? error.message : "The local engine could not translate this sample.";
  }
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
  engine.setKind(settings.engine);
  engine.setModel(settings.model);
  void renderInjection();
  fillTarget();

  welcome.classList.toggle(
    "hide",
    !(new URLSearchParams(location.search).has("welcome") || !settings.onboarded),
  );

  targetSelect.addEventListener("change", () => {
    settings = { ...settings, target: targetSelect.value };
    persist();
    void refreshDownloads();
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
  countryDetails.addEventListener("toggle", () => {
    if (!countryDetails.open) closeList();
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
    if (!window.confirm("Clear all downloaded language packs? They can be downloaded again.")) return;
    await engine.deleteDirs(downloaded.bergamot.dirs);
    await refreshDownloads();
  });
  testTranslation.addEventListener("click", () => void testCurrentPair());
  tfDownload.addEventListener("click", () => void downloadTfModel());
  tfDelete.addEventListener("click", async () => {
    await engine.deleteModel();
    await refreshDownloads();
  });

  chrome.storage.onChanged.addListener(() => {
    if (!busy) void refreshDownloads();
  });

  byId<HTMLButtonElement>("finish").addEventListener("click", async () => {
    settings = { ...settings, onboarded: true };
    await writeSettings(settings);
    await chrome.tabs.create({ url: "https://twostrangers.pages.dev/chat" });
    window.close();
  });

  bindEngineInputs();
  bindModelInputs();
  engine.setModel(settings.model);
  gpu = await engine.webgpu();
  render();
  renderTransformers();
  await refreshDownloads();
  render();
}

void init();
