# Development

> [Back to README](../README.md) · [Architecture](ARCHITECTURE.md) · [Test report](../TEST-REPORT.md)

## Requirements

- [Bun](https://bun.sh)
- Chromium or Chrome **111+** on desktop
- Playwright's Chromium for browser tests (`bun run browsers`)

The project has no backend, database, or build service. Everything runs from `dist/`.

## Setup

```bash
bun install
bun run build
```

`bun run build` writes `dist/` and copies the Bergamot WASM worker and onnxruntime-web files. Load `dist/` with **Load unpacked** at `chrome://extensions` (Developer mode on).

The unpacked extension is around **90 MB** before model downloads. Downloaded models and language packs go into Cache Storage, not into the repository.

## Scripts

| Command | What it does |
|---|---|
| `bun run build` | Bundle pages, content scripts, background worker, offscreen runtime; copy WASM/ORT assets. |
| `bun run test` | Build and run the unit suite (`test/unit`). |
| `bun run test:e2e` | Build and run the browser E2E suite on a local replica (`test/site`). |
| `bun run browsers` | Install the Playwright Chromium revision expected by this checkout. |
| `bun run test:live` | Smoke-test the live site with a fresh profile. |
| `bun run test:all` | Unit, browser E2E, and live smoke. |
| `bun run site` | Dev build plus a local replica at `http://127.0.0.1:4173`. |
| `bun run shot` | Build and regenerate `docs/chat.png` and `docs/options.png`. |
| `bun run shot:social` | Render `design/github-social-preview.png` at 1280×640. |
| `bun run zip` | Package `dist/` as `twostrangers-translator.zip`. |

Current expected status: **104 unit, 102 browser, 8 live**. The detailed matrix and latest results are in [TEST-REPORT.md](../TEST-REPORT.md).

## Testing notes

The E2E suite loads the real extension into Chromium and drives a replica of the site. A page-local flag swaps in `FakeEngine`:

```js
localStorage.setItem("ts:fake", JSON.stringify({ downloadable: true }));
```

That hook lets tests exercise downloaded/not-downloaded states, missing packs, and engine switching without fetching hundreds of megabytes. Keep `FakeEngine` and the `ts:fake` hook intact when changing the client engine layer.

Chrome 151 stable ignores `--load-extension`; the suite uses Playwright's bundled Chromium. Point `TS_CHROME` at another Chromium binary when needed. Run `bun run browsers` after installing dependencies so the browser revision matches the Playwright package.

The live suite uses a fresh profile and may encounter the site's normal bot/rate-limit responses. Treat a network challenge as an environment issue, not an extension failure.

## Debugging

1. After changing source, run `bun run build`.
2. Reload the unpacked extension at `chrome://extensions`.
3. Refresh the TwoStrangers tab — content scripts only inject into pages loaded after the extension reloads.
4. For background errors, open the service worker inspector from `chrome://extensions`.
5. For engine/download errors, inspect the offscreen document and the extension's Cache Storage.
6. If the toolbar does not mount, check the site's current markup against `src/adapter.ts` and the `tsLastSeen` value in `chrome.storage.local`.

Models and packs are only fetched by explicit download actions. Do not add a fallback network fetch to `translate()`; the pre-download gate is a product requirement, not an optimization.

## Project layout

```
src/
  adapter.ts     selectors + canary for both chat layouts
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
  toolbar.ts     draggable On/Off, bar, settings control
  drag.ts        shared pointer drag + position memory
  options.*      settings UI and download manager
  pool.ts        bounded worker pool for parallel downloads
  queue.ts       serial async queue
  background.ts  offscreen singleton, storage proxy, message router
  manifest.json  MV3 permissions, CSP, download hosts
build.mjs        bundles iife pages + offscreen, copies WASM assets
test/
  unit/          Bun tests
  site/          local replica of the chat and landing pages
  e2e/           browser suite and live smoke
scripts/         screenshot generator and dev server
```

## Release checklist

1. `bun run test:all`
2. `bun run shot`
3. `bun run shot:social`
4. `bun run build`
5. `bun run zip`
6. Check `dist/content.js` contains no `fetch`/WebSocket/ML runtime (the dist test does this).
7. Update [TEST-REPORT.md](../TEST-REPORT.md), [CHANGELOG.md](../CHANGELOG.md), and the version in `package.json` / `src/manifest.json` when cutting a release.

The repository has a release workflow at `.github/workflows/release.yml`. It runs on tags matching `v*.*.*` and will:

1. verify that the tag, `package.json`, and `src/manifest.json` versions agree;
2. run the unit and browser E2E suites;
3. build `dist/`;
4. create `twostrangers-translator-vX.Y.Z.zip` with `manifest.json` at the archive root;
5. create a SHA-256 checksum; and
6. attach both files to a GitHub Release.

The workflow does not run live-site tests because the live smoke test depends on the third-party site and can be affected by bot protection.

### Publishing the first release

After the documentation and release workflow are reviewed and pushed:

```bash
git tag v0.1.0
git push origin v0.1.0
```

The tag must be created only after the version in `package.json` and `src/manifest.json` is `0.1.0`. Do not create the tag or publish a release until the repository is ready for users. The GitHub Release is created by the workflow; it is not created manually.

Once the release exists, update the README warning in the Install section and change the pre-release badge to the released version. The release ZIP is the beginner installation path; source builds remain for developers.

## User documentation

- [FAQ](FAQ.md)
- [Troubleshooting](TROUBLESHOOTING.md)
- [Architecture](ARCHITECTURE.md)
- [Test report](../TEST-REPORT.md)

Beginner docs should stay free of build commands and internal terminology. Put implementation details here or in the architecture guide instead.

## Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md). Site adapter changes should be isolated to `src/adapter.ts`; engine changes must preserve the offscreen boundary and the no-silent-download rule.
