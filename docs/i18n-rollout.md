# Internationalization and the 100-language rollout

## Current truth

- The target catalogue contains 100 language codes, native display names and default text directions in `tgcloud/lib/i18n/index.js`.
- Four locales currently have complete dictionaries and are enabled in the product: English (`en`), Persian (`fa`), French (`fr`) and Russian (`ru`).
- The remaining 96 catalogue entries are planned locales, not completed translations. They must not be selectable as if they were translated.
- Unknown or incomplete locales safely fall back to English.

## Shared translation contract

`DICTS.en` inside `tgcloud/lib/i18n/locales.js` is the source dictionary. The same keys are consumed by the Telegram bot, Mini App and standalone website. All locale dictionaries are grouped in the single module `tgcloud/lib/i18n/locales.js`; do not create one JavaScript module per language because the serverless platform has a strict module-count ceiling. Each enabled locale must:

1. Contain exactly the same keys as English.
2. Preserve every placeholder, such as `{name}`, `{n}` and `{game}`.
3. Preserve required HTML tags in bot messages and never interpolate unescaped user input.
4. Use natural, locally reviewed wording for game rules, button labels, error states, help, notifications and bot messages.
5. Avoid hard-coded text in UI components; use `t(key)` and the shared dictionary.

## Adding a locale

1. Confirm the ISO language code and the writing script. Some languages have more than one script; direction must be script-aware (for example `ku-Arab` versus `ku-Latn`, or `pa-Arab` versus `pa-Guru`).
2. Generate a translator-ready JSON file with `npm run i18n:template -- <locale-code>` (for example `es`). It includes all 946 English source strings and their placeholders.
3. Have the full translation completed and reviewed by a fluent speaker. Keep placeholders and HTML tags intact.
4. Apply the completed file with `npm run i18n:apply -- <locale-code>`. The importer checks key parity, empty strings, placeholders and HTML tag structure, then adds the locale to the single shared bundle.
5. `LANGS` is derived from the bundled dictionaries, so a locale becomes selectable only after it is applied. The 100-entry metadata catalogue remains unchanged.
6. Add script-appropriate font fallbacks where necessary. Prefer system font stacks for broad script coverage; do not ship a huge font bundle without measuring it.
7. Run `npm run check:i18n`, `npm test`, `npm run build`, `npm run test:site` and `npm run test:ui`.
8. Review the language in its native script at narrow mobile and wide desktop sizes, including dialogs, long game names, numbers, dates, mixed-direction usernames and chat.
9. Have a fluent reviewer approve the wording before enabling the locale.

## Direction and formatting

- `isRtl` reads the language metadata and honors explicit BCP 47 script subtags.
- The root document receives the selected `lang` and `dir` attributes.
- The shared serverless dictionary layer intentionally avoids `Intl`; the browser layer uses `Intl.NumberFormat` and `Intl.DateTimeFormat` for locale-aware display.
- Persian and Arabic digit shaping is handled in the shared helper for server-side messages.
- The UI includes script-aware system font fallbacks. Device-level font availability still needs real-device review.

## Coverage evidence

Run `npm run i18n:report` to generate `test/output/reports/i18n-coverage.json` and `test/output/reports/i18n-coverage.md`. CI uploads these files as a 30-day artifact so the exact complete/pending language list is reviewable for each run.

## Release gate

A locale is complete only when all product surfaces are translated and tested. A catalogue entry, machine-generated draft or English fallback is not a completed language. The report counts only dictionaries actually present in the shared bundle; it never counts catalogue entries or fallback text as completed translations.
