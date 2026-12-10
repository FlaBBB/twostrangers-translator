# Caption Translator for TwoStrangers

Translated captions under each incoming message on [twostrangers.pages.dev](https://twostrangers.pages.dev). The original text is never changed, and nothing leaves the browser.

![Chat with translated captions](docs/chat.png)

## What it does

- Adds a small caption under each incoming message, in the language you read.
- Leaves the stranger's text exactly as written — no replacement, no rewriting.
- Lets you choose when captions appear on their own: always, only for certain countries/languages, or all except them.
- Gives each chat a one-click override (`Auto → On → Off`) that resets when you meet someone new.
- Adds `+` to a message that was skipped, to translate just that one; `!` when the language is outside the 39 that Chrome can translate on-device.
- Ships a popup for quick settings and an options page with the rule editor, presets, and a manual translator.

## What it does not do

- No account, no server, no telemetry, no chat logs.
- No network requests at all: translation runs in Chrome's built-in on-device model.
- No voice, no romanization, no dictionary.
- No Firefox, no Safari, no mobile (Chrome Android has no extensions).

## Install (unpacked)

```bash
bun install
bun run build          # writes dist/
```

1. Open `chrome://extensions` in Chrome 138+ on desktop.
2. Enable **Developer mode**.
3. **Load unpacked** → select `dist/`.
4. Open [twostrangers.pages.dev/chat](https://twostrangers.pages.dev/chat). The first translation downloads a language pack; the setup page has a **Try a translation** button that does it with a click.

The extension is not published to the Chrome Web Store.

## Use

| Surface | What it does |
|---|---|
| Pill (page, bottom right) | `Auto` / `On` / `Off` for this chat only. Click to cycle. `Finish setup` appears until onboarding is done. |
| Popup | Target language, auto mode, this-chat override, links. |
| Options | Rule editor (country/language chips), presets, manual translator, setup card. |
| Caption | `JP Hello there` — the badge shows why it translated (country, language, or `•` forced). |

## How it works

```mermaid
flowchart LR
  note[".sys note: Stranger from"] --> sess[session: country + override]
  msg[".msg.them .bubble"] --> obs[MutationObserver on #thread]
  sess --> gate{decide}
  obs --> gate
  gate -- translate --> det[LanguageDetector]
  det --> q[queue + cache]
  q --> tr[Translator]
  tr --> cap[caption in shadow DOM]
  gate -- skip --> aff["+ one-shot / ! unsupported"]
```

- `src/adapter.ts` owns every selector. If the site renames a class, this is the only file to touch.
- `src/gate.ts` is pure: policy + override + same-language + support → a decision with a reason.
- `src/engine.ts` wraps Chrome's `Translator`/`LanguageDetector` behind an interface, serializes calls, caches per pair, and protects links/handles/code with sentinels before translating.
- `src/caption.ts` renders into an open shadow root with `dir="auto"`, `user-select: none`, and `overflow-anchor: none`.

## Supported languages

39 tags: Chrome's 38 base languages plus `zh-Hant`. See [`src/languages.ts`](src/languages.ts), which is also the single source of truth for the country picker and the reply-target default.

## Tests

```bash
bun run test        # unit: gate, masking, languages, session, dist integrity
bun run test:e2e    # browser E2E on a mock chat page, extension loaded
bun run test:live   # live site smoke test
bun run test:all    # all three
```

Current status: **42 unit, 26 browser, 7 live — all passing.** Details in [TEST-REPORT.md](TEST-REPORT.md).

The E2E suite loads the real extension into Chromium and drives a mock page that mirrors the live DOM (`test/e2e/mock.html`), with a deterministic engine enabled by a page-local flag. Chrome 151 stable ignores `--load-extension`; the suite uses Playwright's bundled Chromium and `TS_CHROME` can point at another binary.

## Project layout

```
src/
  adapter.ts     selectors + canary
  caption.ts     shadow-DOM caption
  content.ts     observer, session, wiring
  engine.ts      Translator/LanguageDetector + fake engine for tests
  gate.ts        pure decision logic
  languages.ts   the 39 tags and their main countries
  mask.ts        protected spans (URLs, handles, code)
  pill.ts        on-page control
  popup.*        quick settings
  options.*      rules, presets, manual tool
  background.ts  opens setup on install
test/
  unit/          bun tests
  e2e/           mock page, browser suite, live smoke
scripts/         screenshot generator
```

## Privacy

- `permissions: ["storage"]`, one host: `https://twostrangers.pages.dev/*`.
- No `fetch`, no `XMLHttpRequest`, no WebSocket, no remote code — enforced by a test over the built bundle.
- Country and language names come from `Intl.DisplayNames`; language packs are downloaded by Chrome, not by this extension.

## Known limits

- The 39-language ceiling is real: Nepali, Urdu, Tagalog and others get `!`, not a caption.
- Chat text from strangers is untrusted; everything is rendered with `textContent`.
- The site is under active development; selector drift is handled with a canary and a visible error state, not silently.
- The first use of a language pair needs a user gesture to download the pack.

Not affiliated with TwoStrangers.

## License

MIT
