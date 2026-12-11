<p align="center">
  <img src="design/icon-512.png" alt="Caption Translator icon" width="88" />
</p>

<h1 align="center">Caption Translator for TwoStrangers</h1>

<p align="center">
  <strong>Translated captions for cross-language chats — under the message, never instead of it.</strong><br />
  TwoStrangers chats stay exactly as written. Translation runs locally in your browser.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2ea44f?style=flat-square" alt="MIT license" /></a>
  <a href="https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3"><img src="https://img.shields.io/badge/manifest-v3-1f6feb?style=flat-square" alt="Manifest V3" /></a>
  <a href="https://developer.chrome.com/docs/extensions/reference/api/offscreen"><img src="https://img.shields.io/badge/chrome-111%2B-4285F4?style=flat-square" alt="Chrome 111+" /></a>
  <a href="#privacy"><img src="https://img.shields.io/badge/privacy-on--device-0f6b5f?style=flat-square" alt="On-device privacy" /></a>
  <a href="TEST-REPORT.md"><img src="https://img.shields.io/badge/tests-104%20unit%20%C2%B7%20102%20e2e%20%C2%B7%208%20live-success?style=flat-square" alt="Test status" /></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#usage">Usage</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="#development">Development</a> ·
  <a href="SECURITY.md">Security</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="docs/chat.png"><img src="docs/chat.png" alt="TwoStrangers chat with Japanese translated into English captions" width="620" /></a>
</p>

<p align="center">
  <sub>The stranger's message stays untouched. A separate caption appears underneath in your language.</sub>
</p>

---

## Why this exists

TwoStrangers pairs you with people from everywhere. Translation should help you follow the conversation without rewriting the other person's words, inventing a different voice, or sending the chat to a server.

This extension keeps the original message visible and adds a compact caption underneath. It works on the site's two chat layouts, follows the match country, and lets you choose when captions start.

## Highlights

- **Local translation.** NLLB-200 through Transformers.js by default; Bergamot language packs as a tiny fallback. No account, server, telemetry, or chat logs.
- **The original stays original.** Captions are rendered separately in a shadow root with `dir="auto"`; the site's text is never replaced.
- **Country-aware rules.** Start captions everywhere, only in selected countries, or everywhere except selected countries. Picking a language adds every country where it is the main language as removable tags.
- **Two-state toolbar.** A new chat starts On or Off from the rules; the draggable toolbar then toggles only On ↔ Off. You can always force a caption on a skipped message with `+`.
- **Translate on demand.** Open the draggable bar for manual translation, copy, and insert-into-chat. The bar follows the stranger's country or detected language, not a stale saved value.
- **39 language tags.** 38 base languages plus Traditional Chinese; the country picker, FLORES-200 codes, and Bergamot pivot logic share one source of truth.
- **No surprise downloads.** Models and packs are fetched only by an explicit button. Missing downloads are shown in the toolbar, caption, and translation bar with a direct path to fix them.

## Install

> [!NOTE]
> This is a source build, not a Chrome Web Store listing. It targets desktop Chromium 111+ and is not available for Firefox, Safari, or mobile browsers.

### Requirements

- [Bun](https://bun.sh) for the build and test scripts
- Chromium or Chrome **111+** on desktop
- Free disk space for the runtime plus the model you choose

### From a checkout

```bash
bun install
bun run build
```

`bun run build` writes `dist/`. The unpacked extension is around **90 MB** before any model download because it ships the Bergamot WASM worker and onnxruntime-web assets.

### Load it

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select `dist/`.
4. Open the extension settings.
5. Download the **NLLB-200 600M** model (default), or choose the **1.3B** model, or switch to Bergamot and download language packs.
6. Open [twostrangers.pages.dev/chat](https://twostrangers.pages.dev/chat).

> [!IMPORTANT]
> Translation is intentionally disabled until a model or the relevant language packs exist locally. Nothing downloads during a chat.

### What gets downloaded

| Engine | Default download | Size | Notes |
|---|---|---:|---|
| Transformers.js | `Xenova/nllb-200-distilled-600M` | ~900 MB | Best default; runs on CPU, faster with WebGPU. |
| Transformers.js | `nssim516/nllb-200-distilled-1.3B-ONNX` | ~1.7 GB | Optional higher quality; best with WebGPU and 8 GB+ free memory. Never selected automatically. |
| Bergamot | Mozilla language packs | ~15–40 MB per direction | Smallest memory footprint for low-end machines. Both directions are downloaded; non-English pairs pivot through English. |

The selected model is warmed in the background on chat pages and after a download, so the first real caption does not pay full model setup. Bergamot loads packs from Cache Storage on demand.

Existing v4/v5 settings migrate automatically. Bergamot remains available in the engine list, and the 1.3B model is never selected or downloaded without an explicit choice.

## Usage

| Surface | What it does |
|---|---|
| **Toolbar** | Draggable, mounts on every page. Shows `On`/`Off` for the current chat. Opens the translation bar and settings. Collapses to the app icon and remembers its position. |
| **Captions** | One caption under each incoming message. `+` translates a skipped message once; `!` marks a language outside the supported tags. Missing packs show an inline action. |
| **Translation bar** | Your language → the stranger's language, both changeable. Swap, translate, copy, or insert into the composer. |
| **Settings** | Language you read, caption start rule, country list, engine and model choice, downloads, cache clearing, and toolbar visibility. |

<details>
<summary><strong>Settings screenshot</strong></summary>
<p align="center">
  <a href="docs/options.png"><img src="docs/options.png" alt="Caption Translator settings with language, caption rules, engine, and downloads" width="520" /></a>
</p>
</details>

## How it works

```mermaid
flowchart LR
  chat[Chat page] --> content[Content script]
  content --> gate[Country + language gate]
  gate --> worker[Service worker]
  worker --> offscreen[Offscreen document]
  offscreen --> engines[Bergamot / NLLB]
  engines --> caption[Caption under the original]
  settings[Settings] --> worker
  worker --> cache[(Cache Storage)]
  cache --> offscreen
```

The content script observes the chat, detects the language locally, and decides whether a caption belongs there. Translation itself runs in an MV3 offscreen document so the chat page never loads a WASM/ONNX runtime. The service worker routes messages and keeps the offscreen document alive behind a singleton lock.

Everything after the matchmaking signal stays inside the extension. The main-world hook sees only the site's control frames (`matched`, `waiting`, `next`, `stop`, `peer-left`), never chat messages.

Deep dive: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — engine internals, storage, caching, and privacy boundaries.

## Languages

There are **39 supported tags**: 38 base languages plus `zh-Hant`. The country picker expands a language into the countries where it is a main language; the same map drives the reply-target default and Bergamot downloads.

NLLB covers all 39 through FLORES-200 codes. Bergamot publishes releases for most directions; a direction without a release is shown as **one-way** or **unavailable** and skipped so it cannot block the rest of the batch.

See [`src/languages.ts`](src/languages.ts) for the single source of truth.

## Privacy

> [!IMPORTANT]
> Chat text never leaves your browser. There is no backend, account, analytics endpoint, or telemetry.

- Permissions are limited to `storage` and `offscreen`.
- Host access is limited to the chat origin and the model hosts: `storage.googleapis.com`, `huggingface.co`, and `*.hf.co`.
- Model hosts are contacted only from user-pressed download buttons.
- `content.js` contains no `fetch`, `XMLHttpRequest`, WebSocket, dynamic import, or ML runtime; a build test enforces this.
- Download code lives only in `offscreen.js`. Chat text travels content → service worker → offscreen and back, all within the extension.
- The page hook copies only matchmaking control frames. Chat text is never sent over that socket.
- Language and country names come from `Intl.DisplayNames`.

Full policy: **[SECURITY.md](SECURITY.md)**.

## Development

```bash
bun install
bun run build        # dist/
bun run test         # unit tests over the built extension
bun run test:e2e     # browser E2E on a local site replica
bun run test:live    # smoke test against the live site
bun run test:all     # all of the above
```

Current status: **104 unit, 102 browser, 8 live — all passing.** See [TEST-REPORT.md](TEST-REPORT.md).

Useful scripts:

| Command | Purpose |
|---|---|
| `bun run site` | Build in dev mode and serve the local replica at `127.0.0.1:4173`. |
| `bun run shot` | Regenerate the screenshots in `docs/`. |
| `bun run zip` | Package `dist/` as a zip. |
| `bun run build` | Bundle pages, workers, and WASM/ORT assets into `dist/`. |

The E2E suite loads the real extension into Playwright Chromium and uses a page-local `ts:fake` engine for deterministic translations and download states. Chrome 151 stable ignores `--load-extension`; `TS_CHROME` can point the suite at another Chromium binary.

Setup details, debugging notes, and the full source map live in **[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)**.

## Project status

Early project (`0.1.0`), built against the live TwoStrangers UI. The site is not owned by this project and its markup can change. All site selectors are isolated in [`src/adapter.ts`](src/adapter.ts); that is the only file to repair when a layout change breaks mounting.

Not in scope: voice, romanization, a dictionary, Firefox/Safari, mobile browsers, or a hosted translation service.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before changing the site adapter or the download gate, and keep chat data out of logs, fixtures, and screenshots.

For security-sensitive reports, use [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Credits

- [TwoStrangers](https://twostrangers.pages.dev/) for the chat experience. This extension is independent and not affiliated with the site.
- Mozilla's [Bergamot](https://browser.mt/) / [translations model registry](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json) and [`@mkljczk/bergamot-translator`](https://www.npmjs.com/package/@mkljczk/bergamot-translator).
- Hugging Face [Transformers.js](https://huggingface.co/docs/transformers.js) and the NLLB-200 ONNX models.
- [`eld`](https://www.npmjs.com/package/eld) for lightweight language detection.

## License

[MIT](LICENSE) © 2026

<p align="center">
  <sub>Not affiliated with TwoStrangers. Use at your own discretion.</sub>
</p>
