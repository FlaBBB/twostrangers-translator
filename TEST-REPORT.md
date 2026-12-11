# Test report

> [Back to README](README.md) · [Architecture](docs/ARCHITECTURE.md) · [Development](docs/DEVELOPMENT.md)

Latest local verification run for the built extension.

Date: 2026-12-12. Build: `dist/` from `bun run build`.

## Environment

| Item | Value |
|---|---|
| OS | Fedora, Linux 7.1.8 |
| Node / Bun | Node 24.18, Bun 1.4.5 |
| Chromium (extension tests) | Playwright bundled `chromium-1234`, headless, via `xvfb-run` |
| Playwright | 1.65.2 |

Chrome 151 stable ignores `--load-extension`, so extension-loading tests use Playwright's Chromium. `test:e2e` accepts `TS_CHROME` to point at another binary.

## Results

| Suite | Command | Result |
|---|---|---|
| Unit | `bun run test` | **114 passed** |
| Browser E2E | `bun run test:e2e` | **124 passed** |
| Live smoke | `bun run test:live` | **8 passed** |

### Unit coverage

- `gate`: country matching, case folding, unknown country, `always` / `only` / `except`, empty lists, override in both directions, same-language vs unsupported ordering, zh variants.
- `languages`: 39 entries; country expansion; `baseLang`/`sameLang`/`replyTargetFor`; every tag has a unique FLORES-200 code; `floresCode` exact values (`zh-Hant → zho_Hant`, `no → nob_Latn`); Bergamot directions (`ja→en`, `en→ja`, pivoted `ja→id = ja-en, en-id`, `zh-Hant→ja = zh_hant-en, en-ja`); two-way unions (`ja↔en = ja-en, en-ja`; pivoted `ja↔id = ja-en, en-id, id-en, en-ja`).
- `pool`: bounded parallelism peaks at the limit, processes every item, and handles a limit larger than the list.
- `signal`: matched frames read nested and top-level country codes, invalid codes become null, waiting/next/stop/peer-left pass, unknown or non-JSON payloads are ignored.
- `detector`: Spanish, English and French phrases via ELD; Japanese, Russian and Arabic via script; short noise (`ok`, `haha`) returns null; Nepali stays out of the subset.
- `readiness`: storage sanitization, target readiness with direct and pivoted packs, `zh-Hant` mapping, per-model 600M/1.3B state, legacy top-level fallback, byte formatting.
- `settings`: Transformers.js and 600M are the defaults at version 7; v3 and v4 data migrate to them; a v5 Bergamot choice stays; v6 gains automatic interface language; an explicit UI language stays, an invalid one becomes automatic; an explicit 1.3B choice stays; invalid engines/models sanitize; save writes version 7.
- `locale`: browser-locale mapping to the eight Batch 1 interface languages, manual override, unknown/invalid values, and RTL direction.
- `i18n`: English interpolation, Indonesian/Japanese/Arabic dynamic keys, fallback for unknown keys and placeholders, and English bypassing dictionaries.
- `engine` (fake): pre-download gate throws `PackNotDownloadedError`; explicit download unlocks; pivoted pairs require both directions; the 600M and 1.3B gates are independent; available engines translate immediately.
- `mask`: URLs, emails, handles, inline code, multiple spans, dropped and duplicated sentinels fail closed.
- `session`: flag-emoji country parsing, match and peer-left notes, fresh session state.
- `dist`: MV3, Chromium 109+; permissions exactly `storage` + `offscreen`; four download hosts; CSP `script-src 'self' 'wasm-unsafe-eval'`; offscreen page/js; Bergamot worker files; all eight ORT WASM/loader files; both NLLB model IDs in the offscreen bundle; `content.js` free of `fetch`/XHR/WebSocket/dynamic import/ML runtime; downloads only in `offscreen.js`; bundles under 6 MB.

### E2E coverage (local replica, real extension)

1. `/chat` redirects to the age gate without `ts_age_ok`; the landing CTA sets it and reaches the chat.
1b. The toolbar mounts outside a chat, shows `No chat`, and its state button is disabled; it enables once the chat mounts.
2. Toolbar injects; setup is hidden once onboarded; it states the current mode.
2b. **Mandatory pre-download gate:** with a downloadable engine and no packs, the toolbar says `Download packs`; a Japanese message gets a `language pack not downloaded` caption with an in-place **Download** action that downloads and then translates the message; the translation bar offers **Download pack** / **Open Settings** and translates the pair in place after downloading.
3. Japanese message → caption, country badge, original untouched.
4. Same-language and emoji-only messages get no caption.
5. URLs survive translation; captions carry `dir="auto"`; captions are not selectable.
6. `only JP` blocks a Korean connection; the `+` action translates one message without changing session state.
7. `except KR` suppresses Korean and leaves Japanese alone (country rules, not message-language rules).
8. The toolbar has only On/Off. A blacklisted/excluded country starts Off; an allowed foreign country starts On; toggling Off→On translates skipped messages and On→Off→On never shows Auto; `Next` re-resolves the start state.
9. Unsupported language shows `!`, never a caption; own messages are never captioned.
9b. A late-mounted thread is adopted, a thread without `#thread` is found via its shell class, a `matched` signal readies the toolbar and carries `KR`, and the late thread receives captions.
9c. **The newer full-page chat** (`.chat-page`, `.msg--them`, direct message text, no `.bubble`) is detected; its first and later messages receive captions, and the peer banner sets the `PY` country badge.
10. Translation bar defaults to my language → the stranger's, follows an unambiguous peer country even when `ts:bar.langs` or a detected peer language says otherwise, refreshes an already-open bar when the match changes, translates, inserts into the composer, closes with ×; Escape leaves it open.
11. The toolbar drags and remembers its position (`ts:toolbar.pos`).
11b. The toolbar collapses to the app icon, the icon loads from the extension, it stays collapsed after a reload, and expands again.
11c. The settings switch hides the toolbar live and restores it.
12. Options: interface language selector (Indonesian translation and LTR, Arabic RTL, back to English); both engine cards; warning before any download; WebGPU requirement copy and live badge; packs listed as not downloaded; one bulk **Download N packs** (both directions) flips the banner to `Ready`; **Test translation** runs locally; switching to Transformers.js shows the model warning and a fake model download flips it to `Ready` with a device badge; the **600M default / 1.3B higher-quality** choice is independent, persists, and each has its own download gate; switching back restores Bergamot; multiline settings copy is localized, not only short labels. Changing the caption rules to Only Japan narrows the pack list to one language and two packs; Clear cache makes both directions missing again; unavailable directions do not block the batch. Country picker still opens upward, filters while typing, adds a language's countries as tags, removes tags with ×, and adds a single country.
13. No console or page errors across the run.
14. Onboarding reopens from **Setup guide**, keeps its place after an interface-language change, and continues to the next step; the toolbar exposes a labelled **Translate** action, an icon-only **Swap** control with matching heights, and an Enter shortcut hint.

## Manual real-engine validation

Beyond the fake-engine suites, the real Bergamot path was exercised in Playwright Chromium with the unpacked extension:

| Step | Observed |
|---|---|
| Registry fetch from `storage.googleapis.com` in the offscreen document | 112 released directions; `ja-en` selected (`base-memory`, Release) |
| Download `ja-en` (model + shortlist + vocab, gzip) | 54.8 MB installed; progress 12 → 96%; hash-verified; `Ready — translations active locally` |
| WASM worker init + model load in offscreen | succeeded under MV3 CSP with `wasm-unsafe-eval` |
| `ts:engine:translate` ja→en for `こんにちは` | `hello` |
| Full chat caption path, no fakes (`?real=1` replica) | toolbar `On`, caption `hello`, original untouched |
| Real batch containing an unavailable direction (Japan + Croatia) | Croatian shown as `One-way`; scope required `ja-en`, `en-ja`, `en-hr`; **Download 3 packs** ran three directions in parallel and finished in **22 s**; `3/3 packs`, `Translations ready`, no error toast, **Clear cache** visible |
| Live matchmaking bridge | `window.__tsWsHooked === true`; a `matched`/KR signal sets `data-ts-signal=matched` and `data-ts-country=KR` |
| Per-model cache selection with the real 600M cache | 600M showed **Translations ready**; the 1.3B option showed **Translation is off** and **Download 1.3B model**; switching back to 600M was ready again |
| 1.3B model download, pipeline, and translation (CPU/WASM) | 1.65 GB downloaded from 1% to 99% in about 185 s; `Ready`; `こんにちは、元気ですか？` → `Hey, how are you?` |
| 1.3B remains opt-in | The stored choice is independent; selecting it while 600M is cached shows its own download gate, and 600M stays ready |
| Newer full-page chat markup | Live bundle inspected (`.chat-page`, `.msg--me/them`, direct text, `.composer__input`); an E2E replica of that markup mounts the toolbar and captions both initial and later messages |
| NLLB warm-up on a chat page (cached profile) | pipeline warm completed 8.1 s after mount; the next translation took 2.2 s (`Hey, how are you?`) |
| Arabic interface (real options page) | `lang=ar`, `dir=rtl`; interface, footer privacy copy, and engine/model blocks localized; layout remains usable |

Two issues were found and fixed during this validation:

- The offscreen document in Chromium exposes only a partial `chrome.runtime` (no `chrome.storage`, no `getManifest`). Pack metadata and download state now go through `ts:store:get`/`ts:store:set` handled by the service worker.
- `createDocument()` resolves before the page's module registers its listener. The service worker now pings `ts:engine:ping` until ready (or fails with a clear error) before forwarding any request.

The Bergamot worker also requires `texts: [{ text }]`, not bare strings; a bare string produced `Cannot pass non-string to std::string`. This is covered by the live probe.

### Transformers.js

The real NLLB path was exercised in the same Chromium with the unpacked extension:

| Step | Observed |
|---|---|
| Download `Xenova/nllb-200-distilled-600M` (`q8`, CPU path) | 912 MB cached in `transformers-cache`; progress 3 → 99%; `Ready — model cached · 912 MB` |
| Pipeline creation from cache with remote resolution enabled | succeeded; the fetch guard rejected no file because everything was cached |
| `ts:engine:translate` ja→en for `こんにちは` | `Hey, how are you?` on the first try after cache load |

Two fixes came out of this run:

- `env.allowLocalModels` and `env.allowRemoteModels` both false makes the library refuse to build a pipeline even when files are cached. Remote resolution stays enabled, but `env.fetch` is wrapped so that it rejects with `MODEL_NOT_CACHED` outside an explicit download. Translation therefore cannot silently fetch weights.
- The translation pipeline is a callable, not an object with `.run()`. The offscreen client now calls it directly.

The pipeline stays resident after warm-up by design; switching to Bergamot unloads it. Warm-up on this host can be slow under memory pressure (an isolated cold pipeline load took 47.8 s with swap exhausted), but the chat-page warm path completed in 8.1 s and the first translation afterward took 2.2 s. Opening the translation bar and a matched session also trigger the same warm-up.

`q4f16` on WebGPU remains unmeasured (no WebGPU adapter in headless Chromium); the file exists in the model repo and is selected when the adapter probe can create a device. If ORT still rejects the adapter, the engine switches to WASM, persists `device: wasm`, and the adapter rejection is suppressed instead of appearing as an extension error.

## Not covered

- Chrome Web Store submission or policy review.
- Mobile browsers (no extensions).
- Firefox/Safari.
- NLLB quality or speed on a real GPU (WebGPU path); the real 1.3B run used CPU/WASM.
- Direct 600M-vs-1.3B quality comparison on the user's chat pairs; the 1.3B pipeline was validated for load and translation only.
- Non-`ja-en` Bergamot packs beyond the registry metadata.
