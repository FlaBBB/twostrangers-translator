# Troubleshooting

> [Back to README](../README.md) · [FAQ](FAQ.md) · [Report a bug](https://github.com/FlaBBB/twostrangers-translator/issues/new?template=bug_report.yml)

Start with the quick checks below. They cover most installation and caption problems without requiring source code.

## Quick check

1. Are you using **desktop Chrome/Chromium 111 or newer**?
2. Is the extension enabled at `chrome://extensions`?
3. Was the TwoStrangers tab loaded **after** the extension was installed or reloaded?
4. Is the readiness line in settings green, or does it ask for a model/language pack?
5. Is the toolbar On or Off for the current chat?
6. Does your caption start rule allow the stranger's country?

If a download is involved, also check free disk space and your internet connection.

## The interface is in the wrong language

- Open settings and change **Interface language** to **Automatic (browser)** or to the language you want.
- This only changes this settings page. The language of translated captions is controlled separately by **Captions appear in** under **What you read**.
- Arabic uses a right-to-left layout; long menu labels can wrap, but the controls remain usable.

## Installation problems

### The extension does not appear on the site

- Open `chrome://extensions` and make sure **Caption Translator for TwoStrangers** is enabled.
- Refresh the TwoStrangers tab. Chrome does not inject content scripts into pages that were already open before the extension was loaded.
- Confirm you are on `https://twostrangers.pages.dev/`.
- If the site is showing an age gate, complete it first.
- If the toolbar is hidden, check **Show the floating toolbar** in settings.

### Chrome says the extension folder is invalid

Select the extracted folder that **directly contains `manifest.json`**. Common mistakes:

- selecting the downloaded `.zip` file instead of the extracted folder;
- selecting the parent of the extension folder;
- selecting an empty folder or the wrong version.

Extract the ZIP again if the folder contents look incomplete.

### `Load unpacked` is unavailable

Turn on **Developer mode** in the top-right corner of `chrome://extensions`. It is required because this project is not currently published on the Chrome Web Store.

### The extension was removed or disabled after a browser restart

Open `chrome://extensions` and check whether it was disabled or removed. Re-enable it, or load the extracted folder again. Keep the folder in a stable location; moving or deleting it can break an unpacked extension.

## Captions and translation

### The toolbar appears, but a message has no caption

Check in this order:

1. **Toolbar state** — switch it to On for the current chat.
2. **Language** — if the stranger is already writing your language, no translation is needed.
3. **Country rule** — the chat may have started Off because of **Only some countries** or **Everywhere except some countries**.
4. **Model or pack** — the status card must say **Captions are ready**. Translation is intentionally disabled until the required download exists.
5. **Unsupported language** — a `!` marker means the detected language is outside the 39 supported languages and writing variants.
6. **Site layout** — refresh once and check for a newer release.

Use `+` on a skipped message to translate that single message without changing the chat state.

### A message has a blank, delayed, or failed caption

- The first translation after loading a model can take longer while the engine warms up.
- Large models and low-memory machines take longer.
- Retry once after waiting.
- If the error keeps happening, try the smaller 600M model or Bergamot, then report the exact error text without sharing private chat content.

### Translation quality is poor

This is machine translation. It can miss slang, regional expressions, and context. The optional 1.3B model may help on some pairs, but it is larger and slower. Try changing the target language or using the manual translation bar for a specific phrase.

### A language is marked unsupported

NLLB covers all 39 supported languages and writing variants. Bergamot only has packs for some directions, and its wording is more literal and closer to word-for-word. The settings page marks unavailable and one-way directions. Switch to **Recommended** (Transformers.js) if you need a language that Bergamot does not cover or want more natural wording.

### The wrong language is detected

Short messages such as "ok", names, or mixed-language sentences are difficult. Use the translation bar to choose the pair manually. Country rules can still control whether automatic captions start On.

### Captions disappeared after pressing Next or meeting someone new

A new chat starts from your country rules. If the previous chat was switched On manually, that choice does not carry to the next chat. Switch the toolbar On again if you want captions for the new match.

## Download problems

### The download does not start

- Open settings and click the download button again.
- Check your internet connection.
- Make sure there is enough free disk space: roughly 900 MB for NLLB 600M, about 1.7 GB for 1.3B, or less for a few Bergamot directions.
- Do not press the same download repeatedly; watch the progress line.
- If one model host is blocked on your network, try the other engine.

### The download fails partway through

Retry from settings. A partial download is not considered ready. The extension verifies files before marking the engine ready. If the failure repeats, note the error message and report it.

### The download button is missing

The selected engine may already be ready, or the current country rules may leave no language packs to download. Check the readiness line and the pack summary. Switch to Transformers.js if Bergamot shows no available directions.

### I want my disk space back

- For NLLB, use **Clear model cache** in settings.
- For Bergamot, use **Clear cache**.
- Removing the extension removes its local settings and downloaded cache. You can also delete the extracted extension folder afterward.

## Site and compatibility problems

### The extension stopped working after TwoStrangers changed its layout

TwoStrangers is a third-party site. Its HTML can change without notice. Refresh the page, check for a newer extension release, and report the issue with:

- browser name and version;
- extension version;
- translation engine;
- what the toolbar/captions do;
- a screenshot or description that does **not** reveal a private conversation.

### Edge, Firefox, Safari, or mobile

Only desktop Chrome/Chromium 111+ is supported. Edge is Chromium-based but not officially tested. Firefox needs a different implementation and is not supported. Safari and mobile browsers are not supported.

### Does it work offline?

Translation can run without a network after the model or packs are downloaded. TwoStrangers itself and the first download need the internet. The extension does not make the whole site offline.

## Reset or remove

### Reset settings

Open settings and change **Captions appear in**, **When captions start**, or **Show the floating toolbar**. Settings save immediately.

### Remove the extension

1. Open `chrome://extensions`.
2. Find **Caption Translator for TwoStrangers**.
3. Click **Remove**.
4. Delete the extracted folder if you no longer need it.

Downloaded models and local settings live in the extension's browser storage and are removed with it.

## Still stuck?

Open a [bug report](https://github.com/FlaBBB/twostrangers-translator/issues/new?template=bug_report.yml). Include the information above.

> [!IMPORTANT]
> Never post a real private chat, personal information, or a screenshot containing someone else's conversation. Use a synthetic example instead.

For a security or privacy issue, follow [SECURITY.md](../SECURITY.md) instead of opening a public issue.
