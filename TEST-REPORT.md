# Test report

Date: 2026-12-10. Build: `dist/` from `bun run build`.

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
| Unit | `bun run test` | **42 passed**, 385 assertions |
| Browser E2E | `bun run test:e2e` | **26 passed** |
| Live smoke | `bun run test:live` | **7 passed** |

### Unit coverage

- `gate`: `always` / `only` / `except`, empty lists, case-insensitive countries, zh variants, override in both directions, same-language vs unsupported ordering.
- `mask`: URLs, emails, handles, inline code, multiple spans, dropped and duplicated sentinels fail closed.
- `languages`: 39 entries, every entry has names and ISO countries, `baseLang`/`sameLang`/`replyTargetFor`.
- `session`: flag-emoji country parsing, match and peer-left notes, fresh session state.
- `dist`: MV3, `minimum_chrome_version >= 138`, permissions exactly `storage`, one host, every referenced file exists, no `fetch`/`XHR`/`WebSocket`/`sendBeacon`, no `eval`/`Function`/dynamic `import`, bundle under 200 KB.

### E2E coverage (mock chat page, real extension)

1. Caption appears for Japanese; badge shows the country.
2. Original bubble text is unchanged.
3. Same-language message gets no caption.
4. Emoji-only message gets no caption.
5. URL survives translation intact.
6. Caption carries `dir="auto"`.
7. Caption is not selectable, so copying a message cannot pick it up.
8. `only ja` blocks Korean automatically and offers `+`.
9. `+` translates one message without changing session state.
10. `except JP` suppresses captions for a JP match.
11. Pill override (`Auto → On`) forces captions.
12. `Next` resets the override and the policy applies again.
13. Unsupported language: no caption, `!` marker.
14. Own messages are never captioned.
15. No console errors.
16. Popup and options boot, list 39 languages, show the setup card and manual tool.
17. Onboarded users do not see `Finish setup`.

### Live coverage

1. `Translator` and `LanguageDetector` are exposed on the live origin.
2. `Translator.availability({ja→en}) === "downloadable"`.
3. `/chat` loads (status 200, title `Chat — TwoStrangers`).
4. No Cloudflare challenge in a real browser.
5. `#thread` exists.
6. The extension injects the pill on the live page.
7. No page errors.

## Findings from the live site

- `/chat` client-side redirects to `/?gate=1` unless `localStorage.ts_age_ok` is set (`chat.js` checks it at boot). The live test sets that key after the landing page loads; the extension itself is unaffected.
- `permissions-policy` on the live response is `geolocation=(), microphone=(), camera=()` — no `translator` directive, so the default `self` allowlist applies and the API is available to the page.
- The landing page's own copy claims 100M+ views / 60k+ CCU and links a pump.fun token; this is unrelated to the extension but relevant to the site's stability risk.

## Bugs found while testing (fixed)

| Bug | Symptom | Fix |
|---|---|---|
| Gate order | A same-language message was reported `unsupported`, showing `!` instead of nothing | Check `sameLang` before `supported` in `decide()` |
| `all: unset` vs `[hidden]` | The setup button stayed visible after onboarding | `button[hidden] { display: none !important; }` in the pill's shadow CSS |
| Pill placement | Overlapped the composer; clipped in a 640 px screenshot | `bottom: 88px`; screenshots at 640 px viewport |
| Install-time settings write | Background worker rewrote defaults on install, racing user settings | Removed the write; onboarding reads defaults on demand |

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
```
