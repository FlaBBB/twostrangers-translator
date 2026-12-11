<p align="center">
  <img src="design/icon-512.png" alt="Caption Translator for TwoStrangers icon" width="88" />
</p>

<h1 align="center">Caption Translator for TwoStrangers</h1>

<p align="center">
  <strong>Understand anyone. Keep every message original.</strong><br />
  Translated captions underneath incoming chats — made locally in your browser.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2ea44f?style=flat-square" alt="MIT license" /></a>
  <a href="https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3"><img src="https://img.shields.io/badge/manifest-v3-1f6feb?style=flat-square" alt="Manifest V3" /></a>
  <img src="https://img.shields.io/badge/chrome-111%2B-4285F4?style=flat-square" alt="Chrome 111+" />
  <img src="https://img.shields.io/badge/privacy-on--device-0f6b5f?style=flat-square" alt="On-device translation" />
  <img src="https://img.shields.io/badge/release-v0.1.0-2ea44f?style=flat-square" alt="Release v0.1.0" />
</p>

<p align="center">
  <a href="#what-is-this">What is it?</a> ·
  <a href="#install">Install</a> ·
  <a href="#first-time-setup">First setup</a> ·
  <a href="#how-to-use">How to use</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#documentation">Documentation</a>
</p>

> [!NOTE]
> This is an **unofficial community extension**. It is not made by, endorsed by, or affiliated with TwoStrangers. It only adds captions to the website in your own browser.

## What is this?

TwoStrangers connects you with people from all over the world. This extension adds a small translated caption underneath each incoming message, so you can follow the conversation in the language you read.

The stranger's message stays exactly as it was written. The translation appears underneath it. Nothing is replaced, rewritten, or presented as the other person's words.

Translation happens locally in your browser. You do not create an account, and your chat text is not sent to a translation server.

## Features

- **Translated captions** under incoming messages.
- **The original stays untouched** — no edits to the stranger's message.
- **On-device translation** using either NLLB-200 or Bergamot.
- **Country-aware start rules** — captions can start On everywhere, only in selected countries, or everywhere except selected countries.
- **A draggable toolbar** with an On/Off switch, manual translator, and settings.
- **Manual translation bar** — set both languages, press Enter to translate, then copy or insert the result into the chat box.
- **One-message translation** with `+` when a message was skipped.
- **39 supported languages and writing variants**, including languages written in non-Latin scripts.
- **Interface in 8 languages** — English, Indonesian, Spanish, Brazilian Portuguese, Japanese, Korean, Simplified Chinese, and Arabic (RTL). Automatic follows your browser, and you can override it in settings.
- **Downloads you control** — nothing downloads during a chat; you press the download button.
- **No account, no telemetry, no chat-data server.**

## Screenshots

### Chat with captions

<p align="center">
  <img src="docs/chat.png" alt="TwoStrangers chat showing Japanese messages with English captions underneath and the floating toolbar" width="620" />
</p>

The original Japanese messages remain visible. English captions appear inside each incoming bubble, and the floating toolbar sits at the bottom right. The toolbar is draggable and can be collapsed.

### First setup

<p align="center">
  <img src="docs/onboarding.png" alt="The first-run welcome screen with a language picker and a sample Japanese message with an English caption" width="620" />
</p>

A four-step guide appears before the settings page on first install. It asks for the language of the guide, the language you want to read, explains the download before it starts, and finishes with a summary.

### Settings

<details>
<summary><strong>Open the settings screenshot</strong></summary>
<p align="center">
  <img src="docs/options.png" alt="Caption settings showing the ready state, caption language, when captions start, download and storage options, the toolbar switch, and the settings language" width="620" />
</p>
</details>

The settings page keeps the same choices in plain language: **What you read**, **Download & storage**, **The toolbar**, and **Interface language**. Everything saves as you change it. The screenshots use sample data from the local test page, not a real conversation.

## Compatibility

| Platform | Status |
|---|---|
| **Chrome / Chromium desktop 111+** | Supported and tested. |
| **Microsoft Edge** | Not officially tested. It is Chromium-based and may work, but this project does not promise Edge support. |
| **Firefox** | Not supported. It would need a separate implementation. |
| **Safari** | Not supported. |

Only desktop Chrome/Chromium is part of the supported test target. Do not install this on a browser where you are not comfortable enabling Developer Mode.

## Install

> [!TIP]
> **v0.1.0 is available.** Download the ZIP from the Releases page. The release also includes a SHA-256 checksum for advanced users.

### Install from the latest ZIP (recommended)

You do **not** need Bun, Node.js, a terminal, or the source code for this method.

1. Open the [latest GitHub Release](https://github.com/FlaBBB/twostrangers-translator/releases/latest).
2. Download the latest `twostrangers-translator-vX.Y.Z.zip` file.
3. Extract the ZIP into a normal folder. Do not select the ZIP file itself; extract it first.
4. Open `chrome://extensions` in Chrome.
5. Turn on **Developer mode** in the top-right corner.
6. Click **Load unpacked**.
7. Select the extracted folder that contains `manifest.json` — usually the extracted folder itself, not its parent.
8. Open [twostrangers.pages.dev/chat](https://twostrangers.pages.dev/chat). Refresh the page if it was already open.

Developer Mode is required because the extension is not distributed through the Chrome Web Store. If Chrome says the folder is invalid, check that `manifest.json` is directly inside the folder you selected.

### Build from source

<details id="build-from-source">
<summary><strong>For developers: build the unpacked extension</strong></summary>

Requirements: [Bun](https://bun.sh) and desktop Chrome/Chromium 111+.

```bash
bun install
bun run build
```

Then load the generated `dist/` folder with **Load unpacked**. This is the same folder contents used by the release ZIP.

See [DEVELOPMENT.md](docs/DEVELOPMENT.md) for tests, the local replica, and release instructions.

</details>

## First-time setup

1. Install the extension and open it. The four-step guide opens automatically; if it does not, click the extension icon and choose **Setup guide**.
2. **Welcome.** Choose the language for the guide. Hover the greeting to see it change language, then press **Continue**.
3. **What do you want to read?** Choose the language you want captions in. The preview shows the original message above your caption.
4. **Download.** Read the size and what it is for before anything starts. Press **Download now**, or choose **Download later** and download it from Settings. Nothing downloads during a chat.
5. **Done.** Press **Open TwoStrangers**, or **Review settings** to change something first.
6. In Settings, **What you read** controls the caption language and when captions start:
   - **Everywhere** — captions start on in every chat.
   - **Only some countries** — captions stay off unless the chat is from a country you choose.
   - **Everywhere except some countries** — captions start on, but stay off for countries you choose.
   Add a language to include every country where it is spoken, or add one country. Each country appears as a removable tag.
7. **Download & storage** holds the recommended model and the lightweight language packs. **The toolbar** switches the floating toolbar on or off. **Interface language** changes this settings page only.
8. Open TwoStrangers. The floating toolbar appears on the site; its On/Off state starts from your rules for the current chat.

Settings save immediately. Nothing downloads just because a chat starts. When something is missing, the status card and the toolbar point to the download action.

### Which engine should I choose?

Both options are local translation engines. NLLB-200 is a single, larger translation model; Bergamot uses small language-specific packs and produces more literal wording, closer to word-for-word.

| Settings label | Download | Best for | Notes |
|---|---:|---|---|
| **Recommended** — Standard (600M) | ~900 MB | Most people; good quality. | NLLB-200 through Transformers.js. Runs on CPU; WebGPU can make it faster. |
| **Recommended** — Higher quality (1.3B) | ~1.7 GB | Better quality if you have more memory. | Best with WebGPU and plenty of free memory. Never selected automatically. |
| **Lightweight** — Bergamot | ~15–40 MB per direction | Low-end machines or limited storage. | Smaller and lighter, but more literal and closer to word-for-word, with more mistakes. Not every direction has a pack; unavailable directions are marked and skipped. |

Bergamot's download size can be lower than NLLB, but it may need two directions for pairs that pivot through English. Language availability varies by direction. NLLB covers all 39 supported languages and writing variants.

WebGPU is an optional browser acceleration feature. Without it, the models run on the CPU and may be slower.

### Why is the first translation slow?

The first translation may take longer while the local model loads and warms up. The extension requests a warm-up on chat pages and after a model download. Later translations are usually faster. The exact time depends on your computer, browser, and chosen engine.

## How to use

### The toolbar

The draggable toolbar appears on TwoStrangers pages.

- **On / Off** switches captions for the current chat.
- The **translation bar** button opens a manual translator.
- The **settings** button opens this options page.
- Drag the toolbar to move it. Use the chevron to collapse it to the small app icon.

The start state comes from your country rules. Once you switch it manually, that choice stays for the current chat. A new match starts from the rules again.

### Captions and the `+` button

Captions appear underneath incoming messages. If a message is skipped because of your rules, hover or inspect the message and use `+` to translate that one message anyway. A `!` marker means the detected language is outside the supported set.

### Translation bar

Open the translation bar to:

- choose your language and the stranger's language;
- swap them with **Swap**;
- type a message and press Enter (Shift+Enter adds a new line);
- copy the translation, or press **Insert** to put it in the chat box.

<p align="center">
  <img src="docs/translator.png" alt="Manual translator with from and to language selectors, a Swap button, a message box, an Enter shortcut hint, a Translate button, and an empty translation result" width="348" />
</p>

The target language follows the stranger's country or detected language when the bar opens. You can change it manually.

### Country rules

The country rules decide how a new chat starts, not what the stranger is allowed to say. A blacklisted country starts with captions Off; turn them On for that chat from the toolbar. A foreign country such as Japan starts On when your language is English. The original message is never removed either way.

### Turn it off or remove it

- Switch the toolbar to **Off** for the current chat.
- Turn off **Show the floating toolbar** in settings if you do not want the toolbar on the page.
- Remove the extension from `chrome://extensions` if you no longer want it.
- Removing the extension also removes its local settings and downloaded model/pack cache.

## FAQ

**Is this extension free?**  
Yes. There is no account, subscription, or payment inside the extension.

**Do I need an account?**  
No. The extension does not create an account or log in to TwoStrangers for you.

**Does it send my chat messages to an external translation server?**  
No. The message is translated in your browser. There is no translation backend. Model downloads contact the model hosts, but chat text is not part of those requests.

**Does it work offline?**  
Translation can run without a network after the required model or language packs are downloaded. TwoStrangers itself needs the internet, and the first model/pack download needs the internet. Do not treat the whole browser or the whole site as offline.

**Can I change the extension's interface language?**  
Yes. Choose **Interface language** at the bottom of settings: Automatic (browser), English, Indonesian, Spanish, Brazilian Portuguese, Japanese, Korean, Simplified Chinese, or Arabic. This setting is separate from **Captions appear in** under **What you read**, which controls the language of captions.

**Why do I have to download a model?**  
The translation engine runs on your computer. The model contains the language knowledge, so it must be stored locally before translation can start.

**Why is the first download so large?**  
NLLB-200 600M is about 900 MB. It covers all 39 supported languages and writing variants and gives better quality than the small Bergamot packs. The optional 1.3B model is about 1.7 GB. Bergamot packs are much smaller but are downloaded per direction, do not cover every direction, and produce more literal wording with more mistakes.

**Which engine should I choose?**  
Start with the default **Transformers.js 600M** if you have about 1 GB of free disk space and want good quality. Choose **1.3B** only if you have more memory and want the larger model. Choose **Bergamot** on a low-memory or low-storage machine, accepting more literal wording, more mistakes, and that some directions may be unavailable.

**Why is a message not translated?**  
Common reasons:
- the message is already in your language;
- your country rule starts captions Off for this chat;
- you switched the toolbar Off;
- the detected language is unsupported;
- the model or required pack has not been downloaded;
- TwoStrangers changed its page layout and the extension needs an update.

**Does it replace the original message?**  
No. The caption is separate. The original text remains in the bubble.

**Does it work on mobile?**  
No. It is a desktop Chrome/Chromium extension.

**Is this an official TwoStrangers extension?**  
No. It is an independent community project and is not affiliated with the site.

**Why does Chrome require Developer Mode?**  
The extension is not currently distributed through the Chrome Web Store. Chrome requires Developer Mode to load an unpacked extension ZIP. Developer Mode is not needed after a store listing exists; this project does not have one yet.

**How do I remove the extension?**  
Open `chrome://extensions`, find **Caption Translator for TwoStrangers**, and choose **Remove**. You can also delete the extracted folder afterward.

**Does it work in Edge?**  
Edge is Chromium-based and may load the same ZIP, but it has not been officially tested. Only Chrome/Chromium desktop 111+ is supported. Firefox, Safari, and mobile browsers do not work.

More answers: [docs/FAQ.md](docs/FAQ.md).

## Troubleshooting

**The extension does not appear on the site.**  
Check that it is enabled in `chrome://extensions`, that you are on `twostrangers.pages.dev`, and that the page was loaded after the extension was installed. Refresh the page.

**Chrome says the folder is invalid.**  
Select the extracted folder that directly contains `manifest.json`, not the ZIP file and not its parent folder.

**Translation does not start.**  
Check the toolbar state and the readiness line in settings. Download the required model or pack. A missing model is intentionally not downloaded silently.

**The model download fails.**  
Check your connection and free disk space, then retry from settings. Model downloads come from Google Cloud Storage or Hugging Face. If one engine is unavailable, try the other.

**A language is not translated.**  
NLLB covers all 39 supported languages and writing variants. Bergamot may not have a release for every direction; the settings screen marks unavailable directions. `!` means the detected language is outside the supported set.

**The settings page is in the wrong language.**  
Set **Interface language** to **Automatic (browser)** or pick a language explicitly. This setting only changes this settings page; **Captions appear in** controls captions.

**Captions disappear or the page looks broken after a TwoStrangers update.**  
The site can change its markup. Refresh once; if it still fails, check for an updated release or open an issue with the browser version and a screenshot that does not contain a private conversation.

More help: [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md). For bugs, use the [bug report form](https://github.com/FlaBBB/twostrangers-translator/issues/new?template=bug_report.yml).

## Privacy

- Chat message text is processed locally in your browser.
- There is no translation server, account system, analytics, or telemetry.
- The original message remains visible and unchanged.
- Models and language packs are downloaded only when you press a download button.
- Model downloads contact `storage.googleapis.com` and Hugging Face. Those hosts receive normal request information such as your IP address and browser user agent; they do not receive your chat text.
- Country and language names come from your browser's locale data.

The site itself still uses the network and has its own privacy policy. This extension does not make the entire browser session offline.

Technical privacy details: [SECURITY.md](SECURITY.md) · [Architecture](docs/ARCHITECTURE.md).

## Documentation

| Document | What it covers |
|---|---|
| [FAQ](docs/FAQ.md) | Longer answers for users. |
| [Troubleshooting](docs/TROUBLESHOOTING.md) | Step-by-step fixes for common problems. |
| [Architecture](docs/ARCHITECTURE.md) | How the captions, gate, engines, and storage fit together. |
| [Development](docs/DEVELOPMENT.md) | Local setup, tests, build, and release workflow. |
| [Test report](TEST-REPORT.md) | What the automated suites cover and the latest results. |
| [Contributing](CONTRIBUTING.md) | How to propose a change and what to keep intact. |
| [Security](SECURITY.md) | Privacy model and private vulnerability reporting. |
| [Changelog](CHANGELOG.md) | Version history. |
| [License](LICENSE) | MIT. |

## Project status

**v0.1.0 is released.** The ZIP and SHA-256 checksum are available on [GitHub Releases](https://github.com/FlaBBB/twostrangers-translator/releases/latest). The extension is not on the Chrome Web Store. The site is third-party and its layout can change; the extension does not claim to be official.

If you want to help, start with [CONTRIBUTING.md](CONTRIBUTING.md). If you find a privacy or security problem, use [SECURITY.md](SECURITY.md) instead of a public issue.

## Credits

- [TwoStrangers](https://twostrangers.pages.dev/) for the chat experience. This project is independent and not affiliated with the site.
- Mozilla's [Bergamot](https://browser.mt/) and the [Mozilla translations model registry](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json).
- Hugging Face [Transformers.js](https://huggingface.co/docs/transformers.js) and the NLLB-200 ONNX models.
- [`eld`](https://www.npmjs.com/package/eld) for lightweight language detection.

## License

[MIT](LICENSE) © 2026

<p align="center">
  <sub>Unofficial extension · Not affiliated with TwoStrangers · Use at your own discretion.</sub>
</p>
