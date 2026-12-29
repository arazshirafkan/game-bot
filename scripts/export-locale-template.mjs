import { mkdirSync, writeFileSync } from 'node:fs';
import { DICTS, LANGUAGE_BY_CODE, LANGS } from '../tgcloud/lib/i18n/index.js';

const code = String(process.argv[2] || '').trim().toLowerCase();
if (!code) throw new Error('Usage: npm run i18n:template -- <locale-code>');
const language = LANGUAGE_BY_CODE[code];
if (!language) throw new Error('Locale is not in the 100-language catalogue: ' + code);
if (LANGS.includes(code)) throw new Error('Locale already has an active dictionary: ' + code);
const placeholders = (value) => [...String(value).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
const template = {
  schema_version: 1,
  locale: { code, native_name: language.nativeName, direction: language.direction },
  source_locale: 'en',
  keys: Object.fromEntries(Object.entries(DICTS.en).map(([key, source]) => [key, { source, translation: '', placeholders: placeholders(source) }])),
};
mkdirSync('translations', { recursive: true });
const path = 'translations/' + code + '.json';
writeFileSync(path, JSON.stringify(template, null, 2) + String.fromCharCode(10), { flag: 'wx' });
console.log('Created ' + path + ' with ' + Object.keys(template.keys).length + ' source strings.');
