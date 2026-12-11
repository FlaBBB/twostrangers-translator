# Security and privacy

> [Back to README](README.md) · [Architecture](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md)

Caption Translator for TwoStrangers is a client-side extension. The intended privacy property is simple: **chat text stays inside the extension process and is never sent to a server**.

## Reporting a vulnerability

Please do not open a public issue for a security or privacy bug.

Use the repository host's private vulnerability reporting if available (on GitHub: **Security → Report a vulnerability**). If private reporting is unavailable, contact the maintainer through the repository's listed contact channel and avoid including another person's chat content.

Useful reports include:

- the extension and browser versions;
- whether the issue reproduces on the local replica or only the live site;
- the smallest reproduction that does not contain real chat text;
- which data crossed which boundary (page, content script, service worker, offscreen document, network).

## In scope

- Chat text leaving the browser through this extension.
- A network request triggered by translation rather than an explicit download action.
- Download URL, integrity, or cache validation weaknesses.
- CSP/permissions bypasses or extension-page XSS.
- Selector or page-hook behavior that copies chat content into the main world.
- Model/pack downloads that can be silently started or redirected to an untrusted origin.

## Out of scope

- TwoStrangers' own server, account, or content behavior.
- Model quality or translation accuracy.
- Third-party model licenses or availability.
- Chrome Web Store policy because this project is not published there.
- Site markup changes that break mounting without a security impact; these belong in a normal issue.

## Privacy model

- No account, backend, analytics, or telemetry.
- Permissions: `storage`, `offscreen`.
- Host permissions: the chat origin plus `storage.googleapis.com`, `huggingface.co`, and `*.hf.co`.
- Model hosts are contacted only from explicit download buttons in settings, the toolbar, the bar, or a caption.
- `content.js` is tested to contain no `fetch`, `XMLHttpRequest`, WebSocket, dynamic import, or ML runtime.
- Download code exists only in the offscreen document.
- The page's main-world hook mirrors only matchmaking control frames; chat messages are not copied by the hook.

Architecture details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
