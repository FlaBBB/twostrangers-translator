# Caption Translator for TwoStrangers

Translated captions under each incoming message on [twostrangers.pages.dev](https://twostrangers.pages.dev). The original text is never changed, and nothing leaves the browser.

![Chat with translated captions](docs/chat.png)

## What it does

- Adds a small caption under each incoming message, in the language you read.
- Leaves the stranger's text exactly as written — no replacement, no rewriting.
- Lets you choose when captions appear on their own: always, only for certain countries, or all except them. Picking a language adds every country where it is main, as removable tags.
- Gives each chat a one-click override (`Auto → On → Off`) from a draggable toolbar that resets when you meet someone new.
- Opens a draggable translation bar: your language → the stranger's, both changeable, with copy and insert-into-chat.
- Adds `+` to a message that was skipped, to translate just that one; `!` when the language is outside the 39 that Chrome can translate on-device.
- Clicking the extension icon opens settings; there is no popup duplicating the in-chat controls.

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
| Toolbar (page, draggable) | Mounts on every page of the site; outside a chat it reads `No chat` until you are matched. Then `Auto` / `On` / `Off` for this chat, open the translation bar, open settings. Collapse it with the chevron; collapsed it shows the app icon, and both position and state are remembered. |
| Translation bar | Your language → theirs, swap, translate, copy, insert into the composer. |
| Options (icon click) | Target language, auto mode, one filterable field that adds a language's countries or a single country, removable tags, an on-demand language-pack download, a switch for the floating toolbar, setup card. No manual translator — that lives in the bar. |
| Caption | `JP Hello there` — the badge shows why it translated (country, or `•` forced). |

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
- `src/gate.ts` is pure: country rules + override + same-language + support → a decision with a reason.
- `src/options.ts` turns a language choice into its countries once; the stored rule is always the country list, so removing one tag never leaves a hidden language rule behind.
- `src/engine.ts` wraps Chrome's `Translator`/`LanguageDetector` behind an interface, serializes calls, caches per pair, and protects links/handles/code with sentinels before translating.
- `src/caption.ts` renders into an open shadow root with `dir="auto"`, `user-select: none`, and `overflow-anchor: none`.
- `src/toolbar.ts`, `src/bar.ts` and `src/drag.ts` are the on-page tools; both float, both remember where you put them.

## Supported languages

39 tags: Chrome's 38 base languages plus `zh-Hant`. See [`src/languages.ts`](src/languages.ts), which is also the single source of truth for the country picker and the reply-target default.

## Tests

```bash
bun run test        # unit: gate, masking, languages, session, dist integrity
bun run test:e2e    # browser E2E on a mock chat page, extension loaded
bun run test:live   # live site smoke test
bun run test:all    # all three
```

Current status: **52 unit, 55 browser, 8 live — all passing.** Details in [TEST-REPORT.md](TEST-REPORT.md).

The E2E suite loads the real extension into Chromium and drives a local replica of the site (`test/site/`), with a deterministic engine enabled by a page-local flag. Run the replica by hand:

```bash
bun run site   # builds the dev variant, serves http://127.0.0.1:4173
```

Load `dist/` unpacked, open the replica, and use the **Test** strip to simulate a stranger. Chrome 151 stable ignores `--load-extension`; the suite uses Playwright's bundled Chromium and `TS_CHROME` can point at another binary.

## Project layout

```
src/
  adapter.ts     selectors + canary
  caption.ts     shadow-DOM caption
  content.ts     observer, session, wiring
  engine.ts      Translator/LanguageDetector + fake engine for tests
  bar.ts         draggable translator (my language → theirs)
  gate.ts        pure decision logic
  languages.ts   the 39 tags, their main countries, expansion
  mask.ts        protected spans (URLs, handles, code)
  toolbar.ts     draggable 3-button control
  drag.ts        shared pointer drag + position memory
  options.*      auto mode, picker, country tags
  background.ts  opens setup on install
test/
  unit/          bun tests
  site/          local replica of the chat and landing pages
  e2e/           browser suite, live smoke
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

## Toolbar missing?

1. `chrome://extensions` → the card is **enabled**; click **Reload** after every build (the build no longer deletes `dist/`, so Chrome keeps it loaded).
2. Details → **Site access** → "On all sites".
3. Refresh the tab: Chrome injects content scripts only into pages loaded after the extension reloaded.
4. Settings (extension icon) shows a line at the bottom: *"Toolbar active on twostrangers.pages.dev · just now"*. If it says "not seen yet", the script never ran in any tab.

Not affiliated with TwoStrangers.

## License

MIT
