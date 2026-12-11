# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Existing Chrome Manifest V3 extension: TypeScript bundled with Bun, static `options.html` and `ui.css`, no framework. The options surface is a desktop Chrome extension page.

## Users

People who have just installed the extension from a TwoStrangers chat and are not technical. They want to read a stranger's incoming messages in their own language without learning translation engines, model sizes, or browser internals.

## Product Purpose

Adds a translated caption under each incoming TwoStrangers message while leaving the stranger's original words untouched. Translation runs on the user's computer. Success means the user can choose a reading language, understand the one-time download, and see captions working with no account and no chat upload.

## Positioning

A local-first caption layer for one live chat product: the original message stays visible and authoritative, the download is explicit and explained before it starts, and no conversation text is sent to a translation server. It is an unofficial community extension, not affiliated with TwoStrangers.

## Operating Context

- Desktop Chrome or Chromium 111+; installed unpacked from a ZIP.
- The options page opens after install, from the extension icon, or from the toolbar's settings button.
- The chat page carries a draggable toolbar with an On/Off switch and a manual translation bar.
- Captions can start everywhere, only in selected countries, or everywhere except selected countries.
- Downloads are user-triggered; nothing downloads during a chat.
- The interface is available in English, Indonesian, Spanish, Brazilian Portuguese, Japanese, Korean, Simplified Chinese, and Arabic (RTL).

## Capabilities and Constraints

- 39 supported languages and writing variants, including non-Latin scripts.
- Two local engines: Transformers.js with NLLB-200 (600M default, about 900 MB; 1.3B optional, about 1.7 GB) and Bergamot with small per-direction packs (about 15–40 MB each).
- Translation state is checked from local storage; the options page reports whether the active engine is ready.
- The model and runtime assets ship locally; the extension never fetches executable code.
- The options page must work with Chrome extension APIs available only inside the extension context.
- No product analytics, accounts, or chat-data server exist.

## Brand Commitments

The existing name is "Caption Translator for TwoStrangers" (short brand: "Captions"). The existing icon, warm paper ground, dark ink, and green accent are the incumbent identity. The product is explicitly unofficial and unaffiliated with TwoStrangers. Do not invent endorsements, reviews, customer names, or user counts.

## Evidence on Hand

- `README.md` documents installation, first setup, engines, supported languages, toolbar behavior, privacy, FAQ, and troubleshooting.
- `docs/chat.png` and `docs/options.png` are existing product screenshots built from the local test site and extension.
- `src/options.html`, `src/options.ts`, and `src/ui.css` are the current options surface.
- `test/e2e/run.mjs` exercises the options and chat paths with a local TwoStrangers chat replica.
- There are no real client photographs, testimonials, or customer logos. Do not fabricate them.

## Product Principles

1. The stranger's words are never rewritten or replaced.
2. Explain the commitment before asking for it: size, purpose, and privacy before a download.
3. Give a non-technical user one obvious next action per step; keep advanced engine detail available but out of the way.
4. Keep every translation and every download local and explicit.
5. Show the product, not a dashboard about the product: a real chat bubble, a real caption, real controls.

## Accessibility & Inclusion

Keyboard-reachable controls, visible focus, labeled form fields, real button semantics, and a skip link. The interface supports Arabic RTL. No specific external accessibility standard was confirmed; follow standard web accessibility practice for a settings surface.
