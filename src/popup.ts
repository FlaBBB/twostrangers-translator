import { TARGETS } from "./languages";
import { loadSettings, saveSettings, type Settings } from "./settings";

const target = document.getElementById("target") as HTMLSelectElement;
const entriesNote = document.getElementById("entries") as HTMLParagraphElement;
const sessionNote = document.getElementById("session") as HTMLParagraphElement;
const engineNote = document.getElementById("engine") as HTMLSpanElement;
const overrideButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-override]")];
const modeInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=mode]")];

let settings: Settings;

function renderEntriesNote() {
  const { mode, countries } = settings.autoTranslate;
  const count = countries.length;
  entriesNote.textContent =
    mode === "always"
      ? "Every language translates automatically."
      : count === 0
        ? mode === "only"
          ? "Nothing translates automatically yet — pick languages in settings."
          : "Nothing is excluded."
        : `${count} ${count === 1 ? "selection" : "selections"} in the list.`;
}

function markOverride(value: string) {
  for (const button of overrideButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.override === value));
  }
}

async function activeTab(): Promise<chrome.tabs.Tab | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ?? null;
}

async function syncSession() {
  const tab = await activeTab();
  if (!tab?.id || !tab.url?.startsWith("https://twostrangers.pages.dev/")) {
    sessionNote.textContent = "Open a chat on twostrangers.pages.dev to control it here.";
    for (const button of overrideButtons) button.disabled = true;
    return;
  }
  for (const button of overrideButtons) button.disabled = false;
  try {
    const state = (await chrome.tabs.sendMessage(tab.id, { type: "ts:state" })) as
      | { override?: string; country?: string | null }
      | undefined;
    markOverride(state?.override ?? "auto");
    sessionNote.textContent = state?.country
      ? `Stranger from ${state.country} · captions ${state.override ?? "auto"}.`
      : "Waiting for a match in this tab.";
  } catch {
    sessionNote.textContent = "Reload the chat tab to enable captions.";
  }
}

async function save(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  await saveSettings(patch);
  renderEntriesNote();
}

async function init() {
  settings = await loadSettings();
  target.innerHTML = "";
  for (const { code, label } of TARGETS) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = label;
    option.selected = code === settings.target;
    target.append(option);
  }
  for (const input of modeInputs) input.checked = input.value === settings.autoTranslate.mode;
  renderEntriesNote();
  markOverride("auto");
  void syncSession();
}

target.addEventListener("change", () => void save({ target: target.value }));
for (const input of modeInputs) {
  input.addEventListener("change", () => {
    if (!input.checked) return;
    void save({
      autoTranslate: { ...settings.autoTranslate, mode: input.value as Settings["autoTranslate"]["mode"] },
    });
  });
}
for (const button of overrideButtons) {
  button.addEventListener("click", async () => {
    const value = button.dataset.override ?? "auto";
    const tab = await activeTab();
    if (!tab?.id) return;
    await chrome.tabs.sendMessage(tab.id, { type: "ts:override", value }).catch(() => undefined);
    markOverride(value);
  });
}
document.getElementById("lists")?.addEventListener("click", (event) => {
  event.preventDefault();
  void chrome.runtime.openOptionsPage();
});
document.getElementById("setup")?.addEventListener("click", (event) => {
  event.preventDefault();
  void chrome.tabs.create({ url: chrome.runtime.getURL("options.html?welcome=1") });
});

if (!("Translator" in self)) {
  engineNote.textContent = "browser unsupported";
  engineNote.title = "Chrome 138+ on desktop is required for on-device translation.";
}

void init();
