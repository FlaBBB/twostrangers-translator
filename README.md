# Caption Translator for TwoStrangers

Translated captions under each incoming message on [twostrangers.pages.dev](https://twostrangers.pages.dev). The original text is never changed, and chat messages never leave the browser.

Translation runs fully on-device through one of two local engines:

- **Transformers.js** (default, recommended) — NLLB-200 distilled 600M. Better quality; runs on CPU, faster with WebGPU. A warmed pipeline after download and on every chat page makes the first translation immediate. A **1.3B higher-quality model** is an opt-in upgrade in settings for machines with more memory or a real GPU; 600M stays the default.
- **Bergamot** (fallback) — small MarianNMT language packs for very low-end machines where NLLB is too heavy.

![Chat with translated captions](docs/chat.png)

## What it does

- Works with both chat layouts the site ships: the legacy `/chat` shell and the newer full-page `.chat-page` chat.
- Adds a small caption under each incoming message, in the language you read.
- Leaves the stranger's text exactly as written — no replacement, no rewriting.
- Lets you choose the start state for new chats: On everywhere, only for certain countries, or all except them. Picking a language adds every country where it is main, as removable tags. Those rules also decide which language packs the one-click download fetches.
- Starts each chat On or Off from your country rules; the draggable toolbar then toggles only On ↔ Off. A blacklisted country starts Off and can be turned On for that chat; a foreign country such as Japan starts On when your language is English.
- Opens a draggable translation bar: your language → the stranger's, both changeable, with copy and insert-into-chat.
- Adds `+` to a message that was skipped, to translate just that one; `!` when the language is outside the 39 supported tags.
- Clicking the extension icon opens settings; there is no popup duplicating the in-chat controls.

## Mandatory pre-download

Nothing downloads during a chat. The first run is:

1. Open settings.
2. Pick an engine.
3. Choose a model: **600M** (default) or **1.3B** (higher quality, ~1.7 GB, best with WebGPU). For Bergamot, choose which messages to translate — everything, only some countries, or all except some — then download both directions for every language those rules allow in one click.
4. Press the explicit download button for the model or packs. Directions Bergamot has no release for are shown as unavailable and skipped.

Until that download exists:

- the toolbar shows **Download model** (or **Download packs**) and opens settings;
- captions say the model/pack is missing and offer a direct download;
- the translation bar refuses to translate and shows the same shortcut.

Models are fetched only by an explicit button in settings, the toolbar, the bar, or a caption, never by translation code.

## What it does not do

- No account, no server, no telemetry, no chat logs. Chat text is translated in-process.
- No automatic model downloads during a conversation.
- No voice, no romanization, no dictionary.
- No Firefox, no Safari, no mobile (Chrome Android has no extensions).

## Install (unpacked)

```bash
bun install
bun run build          # writes dist/ (includes WASM runtimes and ort assets)
```

1. Open `chrome://extensions` in Chromium/Chrome **111+** on desktop.
2. Enable **Developer mode**.
3. **Load unpacked** → select `dist/`.
4. Open the extension options and download the NLLB 600M model (default), or choose the 1.3B model if the machine has more memory/a GPU. Switch to Bergamot and download packs if NLLB is too heavy.
5. Open [twostrangers.pages.dev/chat](https://twostrangers.pages.dev/chat).

`dist/` ships ~5 MB of Bergamot WASM and ~85 MB of onnxruntime-web assets, so the unpacked folder is around 90 MB before any downloaded model.

Existing v4 settings migrate to Transformers.js once; pick Bergamot in the engine list to switch back. Existing v5 settings move to v6 with Transformers.js/Bergamot unchanged and **600M** selected; 1.3B is never selected automatically.

The extension is not published to the Chrome Web Store.

## Use

| Surface | What it does |
|---|---|
| Toolbar (page, draggable) | Mounts on every page of the site. Shows `On` / `Off` for this chat; the start state comes from the country rules, then the button toggles only On ↔ Off. Opens the translation bar and settings. When packs are missing it reads **Download packs** and points at settings. Collapse it with the chevron; collapsed it shows the app icon, and both position and state are remembered. |
| Translation bar | Your language → theirs, swap, translate, copy, insert into the composer. The target follows the stranger's country/language on open and when the match changes; a stale saved language cannot pin the wrong target. If the pair's pack is not downloaded it explains that and links to settings instead of starting a download. |
| Options (icon click) | Engine choice (NLLB default, Bergamot fallback), model choice (600M default / 1.3B quality), readiness line, caption rules that scope the packs, one-click download of both directions for every allowed pack, with progress, Clear cache, Transformers.js model manager with WebGPU badge, target language, country picker, toolbar switch. |
| Caption | `JP Hello there` — the badge shows why it translated (country, or `•` forced). Missing packs render a red notice plus **Open Settings**. |

## How it works

```mermaid
flowchart LR
  msg[".msg.them .bubble"] --> obs[MutationObserver on #thread]
  ws["site socket: matched / waiting / next / left"] --> sess[session + country]
  sess --> gate{decide}
  obs --> gate
  gate --> det[script + ELD detector]
  det --> eng[OffscreenEngine]
  eng --> bg[service worker router]
  bg --> off[offscreen document]
  off --> ber[Bergamot WASM worker]
  off --> nllb[Transformers.js NLLB]
  ber --> cap[caption in shadow DOM]
  nllb --> cap
  opts[options downloads] --> bg
  bg --> cache[Cache Storage packs/model]
  cache --> off
```

- `src/adapter.ts` owns every selector for both the legacy `/chat` shell and the newer `.chat-page` UI. If the site renames a class, this is the only file to touch.
- `src/gate.ts` is pure: country rules + override + same-language + support → a decision with a reason.
- `src/injected.ts` runs in the page's main world at document start, mirrors only the site's matchmaking control frames (`matched`, `waiting`, `next`, `stop`, `peer-left`) to the content script, and buffers them until it is listening. `src/signal.ts` parses them; `matched` carries the country and makes the toolbar ready even if the DOM thread mounts late or changes its id.
- `src/detector.ts` combines deterministic script detection with `eld/small`, restricted to the 39 supported languages.
- `src/engine.ts` is the client side: `OffscreenEngine` proxies over `chrome.runtime`, `FakeEngine` powers the E2E suite, and the pre-download gate lives here.
- `src/offscreen.ts` hosts both engines: Mozilla's registry, gzip decompression, SHA-256 verification, Cache Storage packs, Bergamot's WASM worker, and the NLLB pipeline. It never sees chat text outside the process.
- `src/readiness.ts` is the shared definition of "is this engine ready for this target", used by settings and the toolbar.
- `src/caption.ts` renders into an open shadow root with `dir="auto"`, `user-select: none`, and `overflow-anchor: none`.
- `src/toolbar.ts`, `src/bar.ts` and `src/drag.ts` are the on-page tools; both float, both remember where you put them.

### Bergamot

Mozilla's [translation model registry](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json) is the source of truth. Each direction picks the release entry preferring `base-memory` → `base` → `tiny`. Files (model, shortlist, vocab) are downloaded as `.gz`, decompressed with `DecompressionStream`, hash-checked, and stored decompressed in Cache Storage (`ts-bergamot-v1`). The WASM worker is shipped in `dist/bergamot/` and loaded from the extension URL. The download set is both directions for every language the caption rules allow; directions without a release are listed as one-way or unavailable, and skipped so they never block the rest of the batch.

Pairs without English pivot through it (`ja → en → id`) and therefore need two packs. Traditional Chinese maps to Bergamot's `zh_hant`.

### Transformers.js

Two models, one active pipeline:

- `Xenova/nllb-200-distilled-600M` — default, ~912 MB q8 in the browser cache. Uses `q4f16` when WebGPU is available and `q8` on CPU/WASM.
- `nssim516/nllb-200-distilled-1.3B-ONNX` — opt-in, ~1.7 GB q8. Better average quality on FLORES-200; best with WebGPU and 8 GB+ free memory. It is never selected or downloaded automatically.

Both use the same Transformers.js translation pipeline. The selected model is kept loaded and primed with a short inference. Chat pages, a matched session, and opening the translation bar request a background warm-up, so the first real translation does not pay model setup. If the selected model is not cached, warm-up is a no-op. The disk cache can hold both models, but only one pipeline is resident; switching models or engines disposes the old one. The probe also creates a device; if ORT still rejects the adapter, the engine switches to WASM and the adapter rejection is not surfaced as an extension error. `onnxruntime-web` files are shipped in `dist/ort/` and wired through `env.backends.onnx.wasm.wasmPaths`. The model lives in the browser's `transformers-cache`; translation verifies the selected model's files before starting.

### Offscreen constraints

Offscreen documents in Chromium expose only a partial `chrome.runtime` (no `chrome.storage`, no `getManifest`). Pack metadata and download state therefore live in `chrome.storage.local` through the service worker, which proxies `ts:store:get` / `ts:store:set`. The worker also pings the offscreen document until its module has registered a listener before forwarding any engine request.

## Supported languages

39 tags: 38 base languages plus `zh-Hant`. Bergamot publishes a release for every target language and most source directions; where a needed direction has no release (for example Croatian→English), the pack is shown as unavailable and skipped instead of blocking the batch. NLLB covers all 39 through FLORES-200 codes. See [`src/languages.ts`](src/languages.ts), the single source of truth for the country picker, the reply-target default, Bergamot pivot logic, and FLORES codes.

## Tests

```bash
bun run test        # unit: gate, masking, languages, detector, readiness, dist integrity
bun run test:e2e    # browser E2E on a replica chat page, real extension
bun run test:live   # live site smoke test
bun run test:all    # all three
```

Current status: **104 unit, 102 browser, 8 live — all passing.** Details in [TEST-REPORT.md](TEST-REPORT.md).

The E2E suite loads the real extension into Chromium and drives a local replica of the site (`test/site/`). A page-local `ts:fake` flag swaps in a deterministic engine, including "downloadable / not downloaded" modes for the gate. Run the replica by hand:

```bash
bun run site   # builds the dev variant, serves http://127.0.0.1:4173
```

Chrome 151 stable ignores `--load-extension`; the suite uses Playwright's bundled Chromium and `TS_CHROME` can point at another binary.

## Project layout

```
src/
  adapter.ts     selectors + canary
  caption.ts     shadow-DOM caption (+ Open Settings action)
  content.ts     observer, session, readiness, wiring
  detector.ts    script detection + eld/small
  injected.ts    main-world WebSocket control-frame hook
  signal.ts      matched/waiting/next/stop/peer-left parsing
  engine.ts      OffscreenEngine client, FakeEngine, pre-download gate
  offscreen.ts   Bergamot + Transformers.js runtimes, registry, Cache Storage
  readiness.ts   downloaded-state parsing and target readiness
  bar.ts         draggable translator (my language → theirs)
  gate.ts        pure decision logic
  languages.ts   the 39 tags, countries, Bergamot dirs, FLORES codes
  mask.ts        protected spans (URLs, handles, code)
  toolbar.ts     draggable 3-button control
  drag.ts        shared pointer drag + position memory
  options.*      engine cards, download manager, auto mode, country tags
  pool.ts        bounded worker pool for parallel downloads
  queue.ts       serial async queue
  background.ts  offscreen singleton, storage proxy, message router
  manifest.json  MV3 permissions, CSP, download hosts
build.mjs        bundles iife pages + offscreen, copies WASM assets
test/
  unit/          bun tests
  site/          local replica of the chat and landing pages
  e2e/           browser suite, live smoke
scripts/         screenshot generator
```

## Privacy

- `permissions: ["storage", "offscreen"]`.
- Host access: the chat origin, `storage.googleapis.com` (Mozilla models), `huggingface.co` and `*.hf.co` (NLLB weights). Those three download hosts are used only by user-pressed download buttons.
- `content.js` contains no `fetch`, `XMLHttpRequest`, WebSocket, dynamic import, or ML runtime; enforced by a test over the built bundle.
- Download code exists only in `offscreen.js`. Chat text goes content → service worker → offscreen and back, all inside the extension.
- The main-world hook sees only matchmaking control frames; chat text never travels over that socket and is not copied by the hook.
- Country and language names come from `Intl.DisplayNames`.
