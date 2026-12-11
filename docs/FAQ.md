# Frequently asked questions

> [Back to README](../README.md) · [Troubleshooting](TROUBLESHOOTING.md) · [Privacy policy](../SECURITY.md)

## The basics

### What does this extension do?

It adds a translated caption underneath incoming messages on [TwoStrangers](https://twostrangers.pages.dev/), in the language you choose. The stranger's original message stays exactly as written.

### Is it free?

Yes. There is no account, subscription, or payment inside the extension.

### Is this an official TwoStrangers extension?

No. It is an independent community project. It is not made by, endorsed by, or affiliated with TwoStrangers.

### Do I need an account?

No. You do not create an account or enter a password for the extension.

### Does it work on my phone?

No. It is a desktop Chrome/Chromium extension. Android and iOS browsers do not install desktop extensions in the same way.

### Which browsers are supported?

Supported: **desktop Chrome/Chromium 111 and newer**.

Not officially tested: Microsoft Edge may load the same Chromium ZIP, but this project does not promise Edge support. Firefox needs a different implementation and is not supported. Safari and mobile browsers are not supported.

## Installation and setup

### Why do I need Developer Mode?

The extension is not published on the Chrome Web Store. Chrome requires Developer Mode to load an unpacked extension folder from a ZIP. Developer Mode is only needed for this manual installation method.

### Is there a prebuilt download?

Yes. Download the latest ZIP from [GitHub Releases](https://github.com/FlaBBB/twostrangers-translator/releases/latest). The latest release is `v0.2.0`; it includes the ZIP and a SHA-256 checksum file. The extension is not on the Chrome Web Store, so installation still uses Developer Mode.

### Can I use it without downloading a model?

You can open the toolbar, settings, translation bar, and country picker, but actual translation will remain off until a model or the required Bergamot packs exist locally. The extension deliberately does not download hundreds of megabytes without your click.

### Why must I download a translation model?

The translation engine runs on your computer. The model is the language knowledge it needs. It must be stored locally before the extension can translate without a translation server.

### Why is the first download large?

The default NLLB-200 600M model is roughly **900 MB**. It covers all 39 supported languages and writing variants and gives better quality than the small Bergamot packs. The optional 1.3B model is roughly **1.7 GB**. Bergamot packs are roughly **15–40 MB per direction** but may require two directions, do not cover every direction, and produce more literal wording, closer to word-for-word, with more mistakes.

### Which engine should I choose?

- **Transformers.js 600M** — the default. Best for most people with about 1 GB of free disk space.
- **Transformers.js 1.3B** — optional higher-quality model with a larger download and more memory use. Never selected automatically.
- **Bergamot** — smallest memory and disk footprint. Good for low-end or low-storage machines when more literal wording and more mistakes are acceptable. Language availability varies by direction.

### What happens during the first translation?

The model may need to load and warm up. The first translation can take longer than later ones. The settings page shows a readiness state and offers **Test translation** when the selected engine is ready; it reports how many milliseconds the sample took.

## Translation and privacy

### Does it send chat messages to a translation server?

No. Chat messages are processed locally inside the browser. There is no translation backend, account system, analytics, or telemetry.

### Does it work offline?

Translation itself can run without a network after the required model or language packs are downloaded. TwoStrangers itself needs the internet, and the initial model/pack download needs the internet. The extension does not make the whole site or browser offline.

### What external network requests does it make?

Model downloads contact `storage.googleapis.com` for Mozilla Bergamot packs and Hugging Face for NLLB model files. Those requests happen only when you press a download button. The download hosts receive normal request information such as your IP address and browser user agent; they do not receive chat text.

### Does it replace the stranger's message?

No. The caption is drawn separately under the original message. The site's message text is never replaced.

### Does it save my chats?

No chat log is sent to a server or written by the extension. Captions live in the page. Settings, toolbar position, and download metadata are stored locally in the browser. Removing the extension removes its local data and model cache.

### Does it translate my own messages?

The automatic captions are for incoming messages. The translation bar is a separate manual tool; it can translate text you type and insert the result into the chat composer.

## Languages and captions

### Which languages are supported?

There are 39 supported languages and writing variants:

Arabic, Bulgarian, Bengali, Czech, Danish, German, Greek, English, Spanish, Finnish, French, Hebrew, Hindi, Croatian, Hungarian, Indonesian, Italian, Japanese, Kannada, Korean, Lithuanian, Marathi, Dutch, Norwegian, Polish, Portuguese, Romanian, Russian, Slovak, Slovenian, Swedish, Tamil, Telugu, Thai, Turkish, Ukrainian, Vietnamese, Chinese (Simplified), and Chinese (Traditional).

NLLB covers all 39. Bergamot publishes packs for many directions, but not every one; the settings page marks directions as unavailable or one-way.

### What interface languages are available?

The extension's own interface can be English, Indonesian, Spanish, Brazilian Portuguese, Japanese, Korean, Simplified Chinese, or Arabic. **Interface language** defaults to **Automatic (browser)**; Arabic switches the layout to right-to-left.

This is separate from **Captions appear in** under **What you read**, which controls the language of translated captions. Changing the interface does not change the caption language or download any model.

### Why is a message not translated?

Common reasons:

- the detected language is already your language;
- the country rule starts captions Off for that chat;
- the toolbar is switched Off;
- the detected language is outside the supported languages;
- the selected model or required Bergamot direction has not been downloaded;
- the site changed its page layout and the extension needs an update.

### What does `!` mean?

The detected language is outside the supported set. You can still use the manual translation bar for a language pair if both languages are supported.

### What does `+` mean?

A message was skipped by the automatic rules. Press it to translate that one message without changing the current chat's On/Off state.

### Why did captions disappear?

Check the toolbar state first. A new match starts from your country rules; switching to another chat or pressing Next can change the start state. Also check whether the model or pack is missing, and refresh the page after an extension update.

## Removal and support

### How do I remove the extension?

Open `chrome://extensions`, find **Caption Translator for TwoStrangers**, and click **Remove**. You can delete the extracted folder afterward. Downloaded models and local settings are kept in the extension's browser storage and are removed with the extension.

### The page changed and the extension stopped working. What now?

TwoStrangers is a third-party site and its markup can change. Refresh once. If the toolbar or captions still do not appear, check for an updated release and open a [bug report](https://github.com/FlaBBB/twostrangers-translator/issues/new?template=bug_report.yml) with your browser version and a screenshot that does not contain a private conversation.

### Is this project open source?

Yes. The source is available under the [MIT License](../LICENSE). See [CONTRIBUTING.md](../CONTRIBUTING.md) if you want to help.
