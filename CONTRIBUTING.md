# Contributing

> [Back to README](README.md) · [Development](docs/DEVELOPMENT.md) · [Architecture](docs/ARCHITECTURE.md)

Thanks for taking a look. This is a small, privacy-first extension; the constraints below are part of the product, not just implementation details.

## Before you start

- For a site-layout fix, start with `src/adapter.ts`. If a selector changed, that should be the only production file that needs it.
- For an engine or download change, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first. Translation runs only in the offscreen document, and downloads are only allowed from explicit user actions.
- For a larger feature, open an issue or a discussion first. This keeps the toolbar, bar, captions, and settings from growing three different versions of the same action.

## Privacy rules

- Never add telemetry, analytics, accounts, remote logging, or a translation backend.
- Never send chat text to a network service.
- Never add a silent model download to `translate()`, `prepare()`, or a background path. Missing downloads must surface an action instead.
- Do not put real chat text in fixtures, screenshots, commit messages, or issue reports.
- Keep `content.js` free of `fetch`, `XMLHttpRequest`, WebSocket, dynamic imports, and ML runtimes. The dist test enforces this.

## Local development

```bash
bun install
bun run build
bun run test
bun run test:e2e
```

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for loading the unpacked extension, the local replica, debugging notes, and the release checklist.

## Tests

- Add or update a unit test for pure logic changes (`src/gate.ts`, `src/languages.ts`, `src/readiness.ts`, `src/mask.ts`, `src/detector.ts`, `src/settings.ts`).
- Keep `FakeEngine` and the `ts:fake` E2E hook working. They make downloaded/not-downloaded states deterministic without real model downloads.
- Run the narrow suite for your change, then the full `bun run test:all` before opening a pull request.
- Update [TEST-REPORT.md](TEST-REPORT.md) only when the test matrix or counts materially change.

## Code style

- TypeScript, Bun, no additional framework unless it solves a real problem here.
- Prefer small pure functions for decision logic and explicit state over hidden globals.
- Keep user-facing copy plain and short. The toolbar and captions are glanceable UI.
- If a site layout changes, add a fixture or an E2E check for both the legacy `/chat` shell and the `.chat-page` layout when relevant.
- Do not add a second selector convention outside `src/adapter.ts`.

## Pull requests

A useful PR includes:

1. What changed and why.
2. The user-visible behavior before/after.
3. The tests run and their result.
4. Screenshots for visible toolbar, caption, bar, or settings changes.
5. Any site/engine limitation the change cannot remove.

Keep commits focused. A site adapter fix, an engine change, and a settings redesign should not share a pull request unless they are dependent.

## License

By contributing, you agree that your contribution is licensed under the project's [MIT License](LICENSE).
