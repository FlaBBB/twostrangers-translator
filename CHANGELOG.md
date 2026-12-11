# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses semantic version tags.

> [Back to README](README.md) · [Development](docs/DEVELOPMENT.md)

## [0.2.0] - 2026-12-12

### Added

- Beginner-friendly installation and first-use documentation.
- FAQ and troubleshooting guides.
- GitHub issue forms for bug reports and feature requests.
- Release workflow that tests, packages, checksums, and attaches the extension ZIP to a version tag.
- GitHub social preview artwork.
- Changelog.
- Interface language selector with English, Indonesian, Spanish, Brazilian Portuguese, Japanese, Korean, Simplified Chinese, and Arabic (RTL); automatic follows the browser locale.
- Interface and caption languages are separate settings.
- Four-step first-run guide: welcome and setup language, reading language with a live caption preview, a download explanation with size and purpose, and a done summary.
- Replays the first-run guide from **Setup guide** in settings.
- New onboarding and settings copy translated into all eight interface languages.

### Changed

- Settings reorganized into three plain-language areas: **What you read**, **Download & storage**, and **The toolbar**, with **Interface language** moved to the end.
- One recommended engine path is shown first; the lightweight option and higher-quality model are explained by outcome, size, and machine fit instead of engine jargon.
- Readiness copy now says what is missing and what to do next instead of "translation is off".
- Caption start choices renamed **Everywhere**, **Only some countries**, and **Everywhere except some countries**.
- The Lightweight (Bergamot) option now states its quality tradeoff: more literal wording, closer to word-for-word, with more mistakes than Recommended.
- The toolbar uses a labelled **Translate** action and a conventional settings gear in place of the ambiguous panel and filter icons.
- The manual translator translates on Enter (Shift+Enter adds a line), has an icon-only **Swap** button between equally sized language selectors, shows full language names, and offers a shorter **Insert** action.
- **Test translation** now reports how many milliseconds the sample took on this computer.
- Interface and setup language changes re-render in place instead of reloading the page.
- Larger controls, visible focus states, no pre-animation hidden content, and desktop-first layout; motion respects reduced motion.

## [0.1.0] - 2026-12-11

Initial public GitHub release, distributed as a ZIP on GitHub Releases. The extension is not listed on the Chrome Web Store.

### Added

- On-device translated captions under incoming TwoStrangers messages, without replacing the original text.
- Transformers.js NLLB-200 support with the 600M model as the default and the 1.3B model as an optional higher-quality download.
- Bergamot language-pack fallback for low-memory and low-storage machines.
- 39 supported languages and writing variants, including non-Latin scripts and Traditional Chinese.
- Country-aware caption start rules and a two-state On/Off chat toolbar.
- Draggable translation bar with language swap, copy, and insert-into-chat.
- One-message translation action for skipped messages.
- Explicit model/pack downloads with readiness checks; no translation-time model downloads.
- Support for the site's legacy chat shell and newer full-page chat layout.
- Local settings, download-state checks, and cache clearing.
- Unit, browser E2E, and live smoke tests.
- Privacy checks that keep chat text and ML runtimes out of the content-script bundle.

### Known limitations

- Chrome/Chromium desktop only; Firefox, Safari, and mobile browsers are not supported.
- No Chrome Web Store listing yet; the GitHub ZIP is the current installation path.
- 1.3B quality is opt-in and never selected automatically.
- Bergamot language availability varies by direction.
