import assert from 'node:assert/strict';
import en from '../tgcloud/lib/i18n/en.js';
import fa from '../tgcloud/lib/i18n/fa.js';
import fr from '../tgcloud/lib/i18n/fr.js';
import ru from '../tgcloud/lib/i18n/ru.js';
import { LANGS, LANGUAGE_CATALOG, isRtl, num, pickLang } from '../tgcloud/lib/i18n/index.js';

assert.equal(LANGUAGE_CATALOG.length, 100, 'the target locale catalogue must contain exactly 100 languages');
assert.equal(new Set(LANGUAGE_CATALOG.map((x) => x.code)).size, 100, 'locale codes must be unique');
assert.ok(LANGUAGE_CATALOG.every((x) => x.nativeName && ['ltr', 'rtl'].includes(x.direction)), 'every locale needs a native name and text direction');
assert.deepEqual(LANGS.slice().sort(), ['en', 'fa', 'fr', 'ru']);
assert.equal(pickLang('fa-IR'), 'fa');
assert.equal(pickLang('fr_FR'), 'fr');
assert.equal(pickLang('es-MX'), 'en', 'untranslated locales must safely fall back to English');
assert.equal(isRtl('fa-IR'), true);
assert.equal(isRtl('ar-EG'), true);
assert.equal(isRtl('ur-PK'), true);
assert.equal(isRtl('ku-Arab'), true);
assert.equal(isRtl('ku-Latn'), false);
assert.equal(isRtl('pa-Arab'), true);
assert.equal(isRtl('pa-Guru'), false);
assert.equal(isRtl('en-US'), false);
assert.equal(num('fa', 1203), '۱۲۰۳');
assert.equal(num('ar', 1203), '١٢٠٣');

const dictionaries = { en, fa, fr, ru };
const keys = Object.keys(en).sort();
const placeholders = (value) => [...String(value).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
for (const [locale, dictionary] of Object.entries(dictionaries)) {
  assert.deepEqual(Object.keys(dictionary).sort(), keys, `${locale}: translation keys must match English exactly`);
  for (const key of keys) assert.deepEqual(placeholders(dictionary[key]), placeholders(en[key]), `${locale}.${key}: placeholder contract differs`);
}

console.log(`✔ locale catalogue: 100 languages; complete dictionaries: ${LANGS.length}/100; RTL metadata, regional tags, digit shaping and translation key parity pass`);
