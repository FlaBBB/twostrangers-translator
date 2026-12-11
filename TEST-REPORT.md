# Test report

Date: 2026-12-11. Build: `dist/` from `bun run build`.

## Environment

| Item | Value |
|---|---|
| OS | Fedora, Linux 7.1.8 |
| Node / Bun | Node 24.18, Bun 1.4.5 |
| Chrome (API probe) | Google Chrome 151.0.7922.173 |
| Chromium (extension tests) | Playwright bundled `chromium-1234`, headless, via `xvfb-run` |
| Playwright | 1.65.2 |

Chrome 151 stable ignores `--load-extension`, so extension-loading tests use Playwright's Chromium. `test:e2e` accepts `TS_CHROME` to point at another binary.

## Results

| Suite | Command | Result |
|---|---|---|
| Unit | `bun run test` | **52 passed** |
| Browser E2E | `bun run test:e2e` | **55 passed** |
| Live smoke | `bun run test:live` | **8 passed** |

### Unit coverage

- `gate`: country matching, case folding, unknown country, `always` / `only` / `except`, empty lists, override in both directions, same-language vs unsupported ordering, zh variants.
- `gate` + `languages`: a language expands to its main countries (English → US/GB/AU/CA/NZ, not JP; Japanese → JP only; unknown → none).
- `mask`: URLs, emails, handles, inline code, multiple spans, dropped and duplicated sentinels fail closed.
- `languages`: 39 entries, every entry has names and ISO countries, `baseLang`/`sameLang`/`replyTargetFor`.
- `session`: flag-emoji country parsing, match and peer-left notes, fresh session state.
- `dist`: MV3, no `action.default_popup` and `openOptionsPage` in the worker, `minimum_chrome_version >= 138`, permissions exactly `storage`, one host, every referenced file exists, no `fetch`/`XHR`/`WebSocket`/`sendBeacon`, no `eval`/`Function`/dynamic `import`, bundle under 200 KB.

### E2E coverage (local replica, real extension)

1. `/chat` redirects to the age gate without `ts_age_ok`; the landing CTA sets it and reaches the chat.
1b. The toolbar mounts outside a chat (landing/gate), shows `No chat`, and its state button is disabled; it enables once the chat mounts.
2. Toolbar injects; setup is hidden once onboarded; it states the current mode.
3. Japanese message → caption, country badge, original untouched.
4. Same-language and emoji-only messages get no caption.
5. URLs survive translation; captions carry `dir="auto"`; captions are not selectable.
6. `only JP` blocks a Korean connection; the `+` action translates one message without changing session state.
7. `except KR` suppresses Korean and leaves Japanese alone (country rules, not message-language rules).
8. Toolbar override (`Auto → On`) forces a caption; `Next` resets it to `Auto`.
9. Unsupported language shows `!`, never a caption; own messages are never captioned.
10. Translation bar defaults to my language → the stranger's, translates, inserts into the composer, closes with ×; Escape leaves it open.
11. The toolbar drags and remembers its position (`ts:toolbar.pos`).
11b. The toolbar collapses to the app icon, the icon loads from the extension, it stays collapsed after a reload, and expands again.
11c. The settings switch hides the toolbar live and restores it.
12. Options: no Add button, no manual translator; the field opens a list (upward when the field is low), typing filters it, a language adds its countries as tags, a tag removes with `×`, a single country can be added; the pack button downloads a downloadable pair to "Ready"; the footer reports where the toolbar was last active.
13. No console errors across the run.

### Live coverage

1. `Translator` and `LanguageDetector` are exposed on the live origin.
2. `Translator.availability({ja→en}) === "downloadable"`.
3. `/chat` loads after the real age flag (`localStorage.ts_age_ok`).
4. No Cloudflare challenge in a real browser.
5. `#thread` exists.
6. The extension injects the toolbar on the live page.
7. No page errors.

## Findings from the live translator API

Probed directly in Chrome 151 on the live origin with a real click:

| Attempt | Result |
|---|---|
| `Translator.create()` first, no probe | `NotSupportedError: Unable to create translator for the given source and target language.` |
| `availability()` then `create()` | `downloadable` → `progress 0` → `progress 1` → created → translated |

Two consequences are in the code:

- The engine always calls `availability()` before `create()` and retries once on `NotSupportedError`. Unit tests pin the call order (`availability, create` and the retry sequence).
- Packs are fetched by Chrome itself (component updater), so **they never appear in the page's Network panel**. The settings copy says so; a 15 s watchdog replaces silence with an explanation, and `create()` has a 90 s deadline.

## Findings from the live site

- `/chat` client-side redirects to `/?gate=1` unless `localStorage.ts_age_ok` is set (`chat.js` checks it at boot). The live test sets that key on the landing page first.
- `permissions-policy` on the live response is `geolocation=(), microphone=(), camera=()` — no `translator` directive, so the default `self` allowlist applies and the API is available to the page.
- The landing page's own copy claims 100M+ views / 60k+ CCU and links a pump.fun token; unrelated to the extension but relevant to the site's stability risk.

## Bugs found while testing (fixed)

| Bug | Symptom | Fix |
|---|---|---|
| Gate order | A same-language message was reported `unsupported`, showing `!` instead of nothing | Check `sameLang` before `supported` |
| `all: unset` vs `[hidden]` | The setup button stayed visible after onboarding | `button[hidden] { display: none !important; }` |
| Empty reply target | An unsupported peer language (`ne`) produced an empty `to` select in the bar | `replyTargetFor` only returns supported codes; the bar falls back when invalid or equal to `from` |
| Card grid for rules | A wall of 39 cards, no fast add | Select bar that adds on selection; countries render as removable tags |
| Duplicate language labels | “English · English” in every picker | Single label helper: native name unless it equals the English name |
| Popup fieldset | Default bordered fieldset with a legend cutting the border | Reset the fieldset, stacked radio rows |
| Screen clipping | Fixed-position UI cut by element screenshots | Viewport screenshots at the target width |
| Missing toolbar | The toolbar only mounted when `#thread` existed, so the landing/gate looked broken | Mount on every page; a body observer attaches the chat when it appears; state reads `No chat` and is disabled until then |
| Overlapping tools | The open bar sat above the toolbar and swallowed its clicks | Toolbar z-index above the bar; the closed bar is `display:none` |
| Invisible launcher | The collapse rule hid every `.icon`, including the collapse button itself | Exclude `.collapse` from the hide rule |
| Redundant popup | The action popup duplicated the toolbar and added a click | Removed the popup; the icon opens settings |
| Two-step add | Search field plus select plus Add button | One combobox: click opens the list, typing filters, selection adds immediately |
| Unstyled field | The combobox rendered at browser default width and border | Text inputs joined the shared control styles |
| List opened downward | The list ran off the bottom of the viewport near the page end | Opens upward when there is room above; height clamped to available space |
| Dead settings button | `chrome.runtime.openOptionsPage` is not available in a content script, so the click did nothing | The toolbar messages the worker, which opens the options page |
| Stuck on Translating… | A downloadable language pack made `translate()` wait forever with no progress and no timeout | Availability check, `prepare()` with download progress, 60 s translate timeout, 180 s download timeout |
| Blocked queue | A hung `Translator.create()` blocked every later translation | `create()` is raced with a 90 s deadline and the cache entry is dropped on failure |
| Dead close button | The drag handle captured the pointer, so clicks on × never reached it | Drag ignores controls inside the handle, except the handle itself |
| False "isn't available" | `Translator.availability` was called with `{from,to}` instead of `{sourceLanguage,targetLanguage}`; every probe threw and was reported as unavailable | One `chromePair()` mapper for availability and create, unit-tested; live probe confirms en→ja and ja→en are downloadable |
| Rebuild broke the loaded extension | `dist/` was deleted and recreated on every build, so Chrome marked the unpacked extension broken until a manual reload | Build writes in place and removes only generated files |
| Silent injection failure | No way to tell whether the content script ran | Content writes a heartbeat; settings shows "Toolbar active on … · just now" |

## Not verified

- **Real model download and translation in the browser.** The E2E suite uses a deterministic in-page fake engine so the pipeline is testable without downloading a pack. Live evidence stops at `availability() === "downloadable"`. The first real translation still needs a manual click-through.
- Chrome Web Store submission and review.
- Firefox, Safari, mobile.
- Long-running behaviour across many matches (no soak test).

## Reproduce

```bash
bun install
bun run test        # unit
bun run test:e2e    # browser tests, needs xvfb on headless Linux
bun run test:live   # live site, needs network
bun run site        # local replica for manual testing (dev build)
```
