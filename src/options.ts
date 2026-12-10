import { RealEngine } from "./engine";
import type { Entry } from "./gate";
import { LANGUAGES, TARGETS, countryName, flagOf, langsForCountry } from "./languages";
import { loadSettings, saveSettings, type Settings } from "./settings";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const welcome = byId<HTMLElement>("welcome");
const targetSelect = byId<HTMLSelectElement>("target");
const search = byId<HTMLInputElement>("search");
const pick = byId<HTMLSelectElement>("pick");
const chips = byId<HTMLElement>("chips");
const modeNote = byId<HTMLParagraphElement>("modeNote");
const unitButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-unit]")];
const modeInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=mode]")];

const manualText = byId<HTMLTextAreaElement>("manualText");
const manualFrom = byId<HTMLSelectElement>("manualFrom");
const manualTo = byId<HTMLSelectElement>("manualTo");
const manualOut = byId<HTMLPreElement>("manualOut");

const engine = new RealEngine();
let settings: Settings;
let unit: "country" | "language" = "country";

const COUNTRIES: { code: string; label: string }[] = [
  ...new Set(Object.values(LANGUAGES).flatMap((meta) => meta.countries)),
]
  .map((code) => ({ code, label: `${flagOf(code)} ${countryName(code)}` }))
  .sort((a, b) => a.label.localeCompare(b.label));

function fillTarget(select: HTMLSelectElement, selected: string) {
  select.innerHTML = "";
  for (const { code, label } of TARGETS) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = label;
    option.selected = code === selected;
    select.append(option);
  }
}

function entryLabel(entry: Entry): string {
  return entry.u === "country"
    ? `${flagOf(entry.v)} ${countryName(entry.v)}`
    : `${LANGUAGES[entry.v]?.native ?? entry.v} · ${LANGUAGES[entry.v]?.en ?? ""}`;
}

function renderChips() {
  chips.innerHTML = "";
  for (const [index, entry] of settings.autoTranslate.entries.entries()) {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.append(document.createTextNode(entryLabel(entry)));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${entryLabel(entry)}`);
    remove.addEventListener("click", () => {
      const next = settings.autoTranslate.entries.filter((_, i) => i !== index);
      void save({ autoTranslate: { ...settings.autoTranslate, entries: next } });
    });
    chip.append(remove);
    chips.append(chip);
  }

  const mode = settings.autoTranslate.mode;
  const count = settings.autoTranslate.entries.length;
  modeNote.textContent =
    mode === "always"
      ? "Every language translates automatically."
      : mode === "only" && count === 0
        ? "Nothing translates automatically yet — add at least one entry, or the toggle on the page is the only way in."
        : mode === "except" && count === 0
          ? "Nothing is excluded, so everything translates automatically."
          : `${count} ${count === 1 ? "entry" : "entries"}. The page toggle can still override this for one chat.`;
}

function fillPick() {
  const query = search.value.trim().toLowerCase();
  const options = unit === "country" ? COUNTRIES : TARGETS.map(({ code, label }) => ({ code, label }));
  pick.innerHTML = "";

  const matches = options.filter(({ code, label }) => {
    if (!query) return true;
    return (
      label.toLowerCase().includes(query) ||
      code.toLowerCase().includes(query) ||
      (unit === "country" && langsForCountry(code).some((lang) => LANGUAGES[lang]?.native.toLowerCase().includes(query)))
    );
  });

  for (const { code, label } of matches) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = label;
    pick.append(option);
  }
  if (matches.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No matches";
    pick.append(option);
  }
}

async function save(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  await saveSettings(patch);
  renderChips();
}

function renderMode() {
  for (const input of modeInputs) input.checked = input.value === settings.autoTranslate.mode;
}

async function init() {
  settings = await loadSettings();
  fillTarget(targetSelect, settings.target);
  renderMode();
  renderChips();
  fillPick();

  fillTarget(manualTo, settings.target);
  const auto = document.createElement("option");
  auto.value = "auto";
  auto.textContent = "Detect automatically";
  manualFrom.append(auto);
  for (const { code, label } of TARGETS) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = label;
    manualFrom.append(option);
  }

  const wantsWelcome = new URLSearchParams(location.search).has("welcome") || !settings.onboarded;
  welcome.classList.toggle("hide", !wantsWelcome);
}

function addEntry() {
  const value = pick.value;
  if (!value) return;
  const entry: Entry = { v: value, u: unit };
  const exists = settings.autoTranslate.entries.some((e) => e.v === entry.v && e.u === entry.u);
  if (exists) return;
  void save({ autoTranslate: { ...settings.autoTranslate, entries: [...settings.autoTranslate.entries, entry] } });
}

targetSelect.addEventListener("change", () => {
  void save({ target: targetSelect.value });
  fillTarget(manualTo, targetSelect.value);
});
for (const input of modeInputs) {
  input.addEventListener("change", () => {
    if (!input.checked) return;
    void save({ autoTranslate: { ...settings.autoTranslate, mode: input.value as Settings["autoTranslate"]["mode"] } });
  });
}
for (const button of unitButtons) {
  button.addEventListener("click", () => {
    unit = button.dataset.unit === "language" ? "language" : "country";
    for (const other of unitButtons) other.setAttribute("aria-pressed", String(other === button));
    fillPick();
  });
}
search.addEventListener("input", fillPick);
byId<HTMLButtonElement>("add").addEventListener("click", addEntry);

byId<HTMLButtonElement>("try").addEventListener("click", async () => {
  const out = byId<HTMLPreElement>("tryOut");
  out.textContent = "Downloading language pack…";
  const pair = { from: "ja", to: settings.target };
  try {
    await engine.prepare(pair, (p) => {
      out.textContent = `Downloading language pack… ${Math.round(p * 100)}%`;
    });
    out.textContent = await engine.translate(pair, "こんにちは、元気ですか？");
  } catch {
    out.textContent = "This browser can't translate on-device. Chrome 138+ on desktop is required.";
  }
});

byId<HTMLButtonElement>("finish").addEventListener("click", async () => {
  await save({ onboarded: true });
  await chrome.tabs.create({ url: "https://twostrangers.pages.dev/chat" });
  window.close();
});

byId<HTMLButtonElement>("translate").addEventListener("click", async () => {
  const text = manualText.value.trim();
  if (!text) return;
  manualOut.textContent = "…";
  const requested = manualFrom.value;
  const detection = requested === "auto" ? await engine.detect(text) : { lang: requested, conf: 1 };
  if (!detection) {
    manualOut.textContent = "Couldn't detect the language — pick one above.";
    return;
  }
  try {
    manualOut.textContent = await engine.translate({ from: detection.lang, to: manualTo.value }, text);
  } catch {
    manualOut.textContent = "Translation failed. Check the language pair and try again.";
  }
});

byId<HTMLButtonElement>("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(manualOut.textContent ?? "");
});

void init();
