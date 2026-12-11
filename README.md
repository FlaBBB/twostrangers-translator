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
  <img src="https://img.shields.io/badge/release-v0.2.0-2ea44f?style=flat-square" alt="Release v0.2.0" />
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
> This is an **unofficial community extension**. It is not made by, endorsed by, or affiliated with TwoStrangers. It only adds captions in your browser.

## What is this?

TwoStrangers connects you with people from all over the world. This extension adds a translated caption under each incoming message, so you can follow the conversation in the language you read.

The stranger's message stays as written. The translation appears underneath; nothing is replaced or attributed to them.

Translation happens locally. There is no account, and chat text is not sent to a translation server.

## Features

- **Translated captions** under incoming messages.
- **The original stays untouched.**
- **On-device translation** using either NLLB-200 or Bergamot.
- **Country-aware start rules** — captions can start On everywhere, only in selected countries, or everywhere except selected countries.
- **A draggable toolbar** with an On/Off switch, manual translator, and settings.
- **Manual translation bar** — set both languages, press Enter, then copy or insert the result.
- **One-message translation** with `+` when a message was skipped.
- **39 supported languages and writing variants.**
- **Interface in 8 languages** — English, Indonesian, Spanish, Brazilian Portuguese, Japanese, Korean, Simplified Chinese, and Arabic (RTL). Automatic follows your browser; you can override it.
- **Downloads you control** — nothing downloads during a chat.
- **No account, no telemetry, no chat-data server.**

## Screenshots

### Chat with captions

<p align="center">
  <img src="docs/chat.png" alt="TwoStrangers chat showing Japanese messages with English captions underneath and the floating toolbar" width="620" />
</p>

Japanese messages stay visible, with English captions inside incoming bubbles. The draggable toolbar sits at the bottom right and can be collapsed.

### First setup

<p align="center">
  <img src="docs/onboarding.png" alt="The first-run welcome screen with a language picker and a sample Japanese message with an English caption" width="620" />
</p>

A four-step guide appears before settings on first install. It asks for the guide language and the language you want to read, explains the download before it starts, and ends with a summary.

### Settings

<details>
<summary><strong>Open the settings screenshot</strong></summary>
<p align="center">
  <img src="docs/options.png" alt="Caption settings showing the ready state, caption language, when captions start, download and storage options, the toolbar switch, and the settings language" width="620" />
</p>
</details>

Settings keeps the same choices in plain language: **What you read**, **Download & storage**, **The toolbar**, and **Interface language**. Changes save immediately. The screenshots use sample data, not a real conversation.

## Compatibility

| Platform | Status |
|---|---|
| **Chrome / Chromium desktop 111+** | Supported and tested. |
| **Microsoft Edge** | Chromium-based and may work, but not tested or supported. |
| **Firefox** | Not supported. It would need a separate implementation. |
| **Safari** | Not supported. |

## Install

> [!TIP]
> **v0.2.0 is available.** Download the ZIP from the Releases page. The release includes a SHA-256 checksum.

### Install from the latest ZIP (recommended)

You do **not** need Bun, Node.js, a terminal, or the source code for this method.

1. Open the [latest GitHub Release](https://github.com/FlaBBB/twostrangers-translator/releases/latest).
2. Download the latest `twostrangers-translator-vX.Y.Z.zip`.
3. Open `chrome://extensions` in Chrome.
4. Turn on **Developer mode** in the top-right corner.
5. Load the extension:
   - Drag the ZIP onto the page, or
   - Extract the ZIP to a folder, click **Load unpacked**, and select the folder containing `manifest.json`, not its parent.
6. Open [twostrangers.pages.dev/chat](https://twostrangers.pages.dev/chat). Refresh the page if it was already open.

Developer Mode is required because the extension is not distributed through the Chrome Web Store.

### Build from source

<details id="build-from-source">
<summary><strong>For developers: build the unpacked extension</strong></summary>

Requirements: [Bun](https://bun.sh) and desktop Chrome/Chromium 111+.

```bash
bun install
bun run build
```

Then load the generated `dist/` folder with **Load unpacked**.

See [DEVELOPMENT.md](docs/DEVELOPMENT.md) for tests, the local replica, and release instructions.

</details>

## First-time setup

1. Install the extension and open it. The four-step guide opens automatically; if it does not, click the extension icon and choose **Setup guide**.
2. **Welcome.** Choose the language for the guide, then press **Continue**.
3. **What do you want to read?** Choose the language you want captions in.
4. **Download.** Check the size, then press **Download now**, or choose **Download later** and download from Settings. Nothing downloads during a chat.
5. **Done.** Press **Open TwoStrangers**, or **Review settings** to change something first.
6. In Settings, **What you read** controls the caption language and when captions start:
   - **Everywhere** — captions start on in every chat.
   - **Only some countries** — captions stay off unless the chat is from a country you choose.
   - **Everywhere except some countries** — captions start on, but stay off for countries you choose.
   Add a language to include every country where it is spoken, or add one country.
7. **Download & storage** holds the recommended model and the lightweight language packs. **The toolbar** switches the floating toolbar on or off. **Interface language** changes the settings page only.
8. Open TwoStrangers. The toolbar's On/Off state starts from your rules for the current chat.

Settings save immediately. If something is missing, settings and the toolbar show what to download.

### Which engine should I choose?

Both run locally.

| Settings label | Download | Best for | Notes |
|---|---:|---|---|
| **Recommended** — Standard (600M) | ~900 MB | Most people; good quality. | NLLB-200 through Transformers.js. Runs on CPU; WebGPU can make it faster. |
| **Recommended** — Higher quality (1.3B) | ~1.7 GB | Better quality if you have more memory. | Best with WebGPU and plenty of free memory. Never selected automatically. |
| **Lightweight** — Bergamot | ~15–40 MB per direction | Low-end machines or limited storage. | More literal and closer to word-for-word, with more mistakes. Not every direction has a pack; unavailable directions are marked and skipped. |

Bergamot sometimes needs two packs per pair; NLLB covers all 39 supported languages and writing variants.

WebGPU is optional acceleration. Without it, models run on the CPU and may be slower.

### Why is the first translation slow?

The first translation is slower while the model loads and warms up. Later translations are usually faster; the exact time depends on your computer, browser, and engine.

## How to use

### The toolbar

The toolbar appears on TwoStrangers pages.

- **On / Off** switches captions for the current chat.
- The **Translate** button opens the manual translator.
- The **settings** button opens the settings page.
- Drag it to move; use the chevron to collapse it to the app icon.

The start state comes from your country rules. A manual switch lasts for the current chat; each new match follows the rules again.

### Captions and the `+` button

Captions appear underneath incoming messages. If a message is skipped by your rules, hover it and use `+` to translate that one message. A `!` marker means the detected language is outside the supported set.

### Translation bar

Open the translation bar to:

- choose your language and the stranger's language;
- swap them with the **Swap** button;
- type a message and press Enter (Shift+Enter adds a new line);
- copy the translation, or press **Insert** to put it in the chat box.

<p align="center">
  <img src="docs/translator.png" alt="Manual translator with from and to language selectors, a Swap button, a message box, an Enter shortcut hint, a Translate button, and an empty translation result" width="348" />
</p>

The target language follows the stranger's country or detected language when the bar opens.

### Country rules

Country rules set how a new chat starts. A blacklisted country starts Off; turn captions On for that chat from the toolbar. A foreign country such as Japan starts On when your language is English.

### Turn it off or remove it

- Switch the toolbar to **Off** for the current chat.
- Turn off **Show the floating toolbar** in settings if you do not want the toolbar on the page.
- Remove the extension from `chrome://extensions` if you no longer want it.
- Removing the extension also removes its local settings and downloaded model/pack cache.

## FAQ

**Is this extension free?**  
Yes. There is no subscription or payment.

**Do I need an account?**  
No. It does not create an account or log in to TwoStrangers.

**Does it send my chat messages to an external translation server?**  
No. Translation runs in your browser; there is no translation server. Model downloads contact the model hosts, but never include chat text.

**Does it work offline?**  
Translation works offline once the model or packs are downloaded. TwoStrangers itself needs the internet.

**Can I change the extension's interface language?**  
Yes. Choose **Interface language** at the bottom of settings: Automatic (browser), English, Indonesian, Spanish, Brazilian Portuguese, Japanese, Korean, Simplified Chinese, or Arabic. It is separate from **Captions appear in**, which controls captions.

**Why do I have to download a model?**  
Translation runs on your computer. The model must be stored locally before it can start.

**Why is the first download so large?**  
NLLB-200 600M is about 900 MB and covers all 39 supported languages and writing variants. The optional 1.3B model is about 1.7 GB. Bergamot packs are smaller, downloaded per direction, and more literal, with more mistakes and some unavailable directions.

**Which engine should I choose?**  
Start with **Recommended — Standard (600M)** if you have about 1 GB free. Choose **Higher quality (1.3B)** only with more memory. Choose **Lightweight** on a low-memory or low-storage machine; it is more literal, makes more mistakes, and some directions may be unavailable.

**Why is a message not translated?**  
Common reasons:
- the message is already in your language;
- your country rule starts captions Off for this chat;
- you switched the toolbar Off;
- the detected language is unsupported;
- the model or required pack has not been downloaded;
- TwoStrangers changed its page layout and the extension needs an update.

**Does it replace the original message?**  
No. The original text stays in the bubble.

**Does it work on mobile?**  
No. It is a desktop Chrome/Chromium extension.

**Is this an official TwoStrangers extension?**  
No. It is an independent community project and is not affiliated with the site.

**Why does Chrome require Developer Mode?**  
The extension is not distributed through the Chrome Web Store, so Chrome requires Developer Mode to load it.

**How do I remove the extension?**  
Open `chrome://extensions`, find **Caption Translator for TwoStrangers**, and choose **Remove**.

**Does it work in Edge?**  
Edge is Chromium-based and may load the same ZIP, but it is not supported.

More answers: [docs/FAQ.md](docs/FAQ.md).

## Troubleshooting

**The extension does not appear on the site.**  
Check that it is enabled in `chrome://extensions`, that you are on `twostrangers.pages.dev`, and that the page was loaded after the extension was installed. Refresh the page.

**Chrome says the folder is invalid.**  
Select the folder that directly contains `manifest.json`.

**Translation does not start.**  
Check the toolbar state and the readiness line in settings. Download the required model or pack. Models never download without your action.

**The model download fails.**  
Check your connection and free disk space, then retry from settings. Model downloads come from Google Cloud Storage or Hugging Face. If one engine is unavailable, try the other.

**A language is not translated.**  
NLLB covers all 39 supported languages and writing variants. Bergamot may not have a release for every direction; the settings screen marks unavailable directions. `!` means the detected language is outside the supported set.

**The settings page is in the wrong language.**  
Set **Interface language** to **Automatic (browser)** or pick a language explicitly. This setting only changes this settings page; **Captions appear in** controls captions.

**Captions disappear or the page looks broken after a TwoStrangers update.**  
The site can change its markup. Refresh once; if it still fails, check for an updated release or open an issue with your browser version and a screenshot with no private chat.

More help: [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md). For bugs, use the [bug report form](https://github.com/FlaBBB/twostrangers-translator/issues/new?template=bug_report.yml).

## Privacy

- Chat message text is processed locally in your browser.
- There is no translation server, account system, analytics, or telemetry.
- Models and language packs are downloaded only when you press a download button.
- Model downloads contact `storage.googleapis.com` and Hugging Face. Those hosts receive normal request information such as your IP address and browser user agent; they do not receive your chat text.
- Country and language names come from your browser's locale data.

The site itself uses the network and has its own privacy policy.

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

**v0.2.0 is released** on [GitHub Releases](https://github.com/FlaBBB/twostrangers-translator/releases/latest). The extension is not on the Chrome Web Store. The site is third-party and its layout can change.

If you want to help, start with [CONTRIBUTING.md](CONTRIBUTING.md). If you find a privacy or security problem, use [SECURITY.md](SECURITY.md) instead of a public issue.

## Credits

- [TwoStrangers](https://twostrangers.pages.dev/) for the chat experience. This project is independent and not affiliated with the site.
- Mozilla's [Bergamot](https://browser.mt/) and the [Mozilla translations model registry](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json).
- Hugging Face [Transformers.js](https://huggingface.co/docs/transformers.js) and the NLLB-200 ONNX models.
- [`eld`](https://www.npmjs.com/package/eld) for lightweight language detection.

## License

[MIT](LICENSE) © 2026

<p align="center">
  <sub>Unofficial extension · Not affiliated with TwoStrangers</sub>
</p>
