# Architecture

> [Back to README](../README.md) · [Development notes](DEVELOPMENT.md) · [Security](../SECURITY.md)

Caption Translator is a Manifest V3 extension with one rule above everything else: **chat text never leaves the browser**.

The chat page gets a small content script and a main-world matchmaking hook. Translation runs in an offscreen document so the chat page never loads the ML runtimes and the service worker stays a lightweight router.

## Runtime path

```mermaid
flowchart LR
  msg[".msg.them .bubble"] --> obs[MutationObserver on the thread]
  ws["site socket: matched / waiting / next / stop / peer-left"] --> sess[session + country]
  sess --> gate{decide}
  obs --> gate
  gate --> det[script detection + ELD]
  det --> eng[OffscreenEngine client]
  eng --> bg[service worker]
  bg --> off[offscreen document]
  off --> ber[Bergamot WASM worker]
  off --> nllb[Transformers.js NLLB]
  ber --> cap[caption shadow root]
  nllb --> cap
  opts[settings downloads] --> bg
  bg --> cache[(Cache Storage)]
  cache --> off
```

1. `src/injected.ts` runs at `document_start` in the page's main world and mirrors only the site's matchmaking control frames to the content script. `src/signal.ts` parses them and buffers them until the content listener is ready. `matched` carries the country even when the chat DOM mounts late.
2. `src/content.ts` mounts the toolbar, observes the active thread, learns the peer language, and asks the pure gate whether a message should get a caption.
3. `src/detector.ts` detects script families locally and uses `eld/small` restricted to the 39 supported languages for Latin and ambiguous text.
4. Translation is proxied through `src/engine.ts` to the service worker and then the offscreen document. `src/offscreen.ts` owns both engine runtimes.
5. `src/caption.ts` renders the result in an open shadow root with `dir="auto"`, `user-select: none`, and `overflow-anchor: none`.

## Modules

| File | Responsibility |
|---|---|
| `src/adapter.ts` | Every selector and canary for the legacy `/chat` shell and the newer `.chat-page` UI. The single repair point for site markup changes. |
| `src/content.ts` | Thread observer, session state, readiness, captions, toolbar/bar wiring. |
| `src/injected.ts` | Main-world WebSocket hook for matchmaking control frames. |
| `src/signal.ts` | Parsing `matched`, `waiting`, `next`, `stop`, and `peer-left`. |
| `src/detector.ts` | Script detection plus `eld/small`, restricted to supported languages. |
| `src/gate.ts` | Pure decision logic: country rules, override, same-language, support. |
| `src/session.ts` | Per-chat state: country, peer language, On/Off, manual override. |
| `src/engine.ts` | `OffscreenEngine` client, `FakeEngine` for E2E, pre-download gate, `PackNotDownloadedError`. |
| `src/readiness.ts` | Shared downloaded-state parsing and "is this engine ready for this target". |
| `src/offscreen.ts` | Bergamot registry/downloads/WASM, Transformers.js pipeline, Cache Storage, offscreen message handlers. |
| `src/mask.ts` | Protects URLs, handles, emails, and inline code with sentinels that survive translation. |
| `src/languages.ts` | 39 tags, country expansion, Bergamot directions, FLORES-200 codes. |
| `src/bar.ts` | Draggable manual translator. |
| `src/toolbar.ts` | Draggable On/Off, translation bar, and settings control. |
| `src/drag.ts` | Shared pointer drag and position memory. |
| `src/pool.ts` | Bounded parallel download pool. |
| `src/queue.ts` | Serial async queue for runtime operations. |
| `src/background.ts` | Offscreen singleton, storage proxy, message router, download-state sync. |
| `src/settings.ts` | Typed settings, migration, defaults. |
| `src/options.*` | Settings UI: language, caption start rule, country picker, engine/model manager, downloads, toolbar switch. |
| `build.mjs` | Bundles pages/content/offscreen and copies Bergamot/ORT assets into `dist/`. |

## The caption gate

`src/gate.ts` is pure and returns both a decision and a reason:

```
country rules → allow/deny
session On/Off override
same language as the reader
language supported by the selected engine
```

The returned reason is visible in the caption badge (`country`, `forced`, `same-language`, `not-auto`, `unsupported`, etc.). A message that is skipped stays clickable through `+`; a forced caption does not change the session's toolbar state.

At session start, `initialMode` resolves the toolbar's On/Off state from the country rules. The user can then toggle On/Off manually; a manual choice sticks for that chat. A new match, a peer-country update, or a settings change re-resolves the start state only before the user has taken manual control.

## Detection

- Script families (`ja`, `ko`, `zh`, `ar`, `he`, `th`, `hi`, `bn`, `ta`, `te`, `kn`, `el`, `ru`) are detected deterministically from the message.
- Latin and ambiguous messages use `eld/small` with `setLanguageSubset` limited to the 39 supported tags, so short chat text cannot be classified as an obscure unsupported language.
- The session's country and peer language are passed as hints; a short message still has to meet the reliability threshold.
- English chat noise and very short tokens (`ok`, `haha`, `hiiii`, repeated letters) are filtered instead of producing a language.

Detection is local and synchronous for script detection; nothing about a message is sent anywhere to classify it.

## Engines

### Bergamot

Mozilla's [translation model registry](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json) is the source of truth. Each direction selects the release entry preferring `base-memory` → `base` → `tiny`.

- Files (`model`, `shortlist`, `vocab`) download as `.gz`, are decompressed with `DecompressionStream`, hash-checked, and stored decompressed in Cache Storage (`ts-bergamot-v1`).
- The WASM worker ships in `dist/bergamot/` and loads from `chrome.runtime.getURL`, never a remote CDN.
- The download set is both directions for every language the caption rules allow. Directions without a release are marked one-way/unavailable and skipped.
- Pairs without English pivot through it: `ja → en → id` requires `ja-en` and `en-id`. Traditional Chinese maps to Bergamot's `zh_hant`.
- Downloads are bounded-parallel and files are verified before being marked ready.

### Transformers.js

Two NLLB-200 models share one pipeline:

- `Xenova/nllb-200-distilled-600M` — default, ~912 MB q8 in the browser cache. Uses `q4f16` when WebGPU is available and `q8` on CPU/WASM.
- `nssim516/nllb-200-distilled-1.3B-ONNX` — opt-in, ~1.7 GB q8. Better average quality on FLORES-200; best with WebGPU and 8 GB+ free memory. Never selected or downloaded automatically.

The selected model stays loaded and is primed with a short inference. Chat pages, a matched session, and opening the translation bar request a background warm-up, so the first real translation does not pay model setup. If the selected model is not cached, warm-up is a no-op.

The disk cache can hold both models, but only one pipeline is resident; switching models or engines disposes the old one. `onnxruntime-web` files ship in `dist/ort/` and are wired through `env.backends.onnx.wasm.wasmPaths`. The model lives in the browser's `transformers-cache`; translation verifies the selected model files before starting.

The WebGPU probe creates a device. If ORT still rejects an adapter, the engine falls back to WASM and the adapter rejection is not surfaced as an extension error.

## Pre-download gate

The same readiness definition is used by settings, the toolbar, the bar, and captions.

- `availability(pair)` returns `available`, `downloadable`, `downloading`, or `unavailable`.
- `translate()` verifies the local pack/model first. If it is missing, it throws `PackNotDownloadedError` **without making a network request**.
- Settings, captions, and the bar render an explicit download action instead of starting a download behind the user's back.
- Download buttons are the only code path that fetches model hosts.

This keeps a translation stream from suddenly downloading hundreds of megabytes during a conversation.

## Offscreen constraints

Offscreen documents in Chromium expose only a partial `chrome.runtime` (no `chrome.storage`, no `getManifest`). Pack metadata and download state therefore live in `chrome.storage.local` through the service worker, which proxies `ts:store:get` / `ts:store:set`.

The service worker also pings the offscreen document until its module has registered a listener before forwarding engine requests. An in-flight promise lock prevents duplicate offscreen documents from racing during startup.

## Privacy boundaries

- `content.js` contains no `fetch`, `XMLHttpRequest`, WebSocket, dynamic import, or ML runtime. The build test enforces this on the shipped bundle.
- Download code exists only in `offscreen.js`.
- The main-world hook sees only matchmaking control frames; chat text never travels over that socket.
- Permissions: `storage`, `offscreen`.
- Host permissions: the chat origin, `storage.googleapis.com`, `huggingface.co`, `*.hf.co`.
- Country and language names come from the browser's `Intl.DisplayNames`.

## Supported languages

39 tags: 38 base languages plus `zh-Hant`. [`src/languages.ts`](../src/languages.ts) is the single source of truth for country expansion, reply-target defaults, Bergamot directions, and FLORES-200 codes.

Bergamot model availability differs by direction; NLLB covers all 39 through FLORES-200. See [README § Languages](../README.md#languages).
