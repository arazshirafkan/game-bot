import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { DICTS, LANGS, LANGUAGE_BY_CODE } from '../tgcloud/lib/i18n/index.js';

const code = String(process.argv[2] || '').trim().toLowerCase();
if (!code) throw new Error('Usage: npm run i18n:apply -- <locale-code>');
const language = LANGUAGE_BY_CODE[code];
if (!language) throw new Error('Locale is not in the 100-language catalogue: ' + code);
if (LANGS.includes(code)) throw new Error('Locale already has an active dictionary: ' + code);
const dryRun = process.argv.includes('--dry-run');
const path = 'translations/' + code + '.json';
const template = JSON.parse(readFileSync(path, 'utf8'));
assert.equal(template.schema_version, 1, 'unsupported translation template version');
assert.equal(template.locale?.code, code, 'locale code mismatch');
const source = DICTS.en;
const sourceKeys = Object.keys(source).sort();
assert.deepEqual(Object.keys(template.keys || {}).sort(), sourceKeys, 'translation keys must match English exactly');
const placeholders = (value) => [...String(value).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
const tags = (value) => [...String(value).matchAll(/<\/?[a-z][^>]*>/gi)].map((match) => match[0].replace(/\s+/g, ' ').trim());
const dictionary = {};
let unchangedSourceCount = 0;
for (const key of sourceKeys) {
  const entry = template.keys[key];
  assert.equal(entry.source, source[key], key + ': source string changed; regenerate the template');
  assert.equal(typeof entry.translation, 'string', key + ': translation must be a string');
  assert.ok(entry.translation.trim(), key + ': translation is empty');
  if (entry.translation.trim() === String(source[key]).trim()) unchangedSourceCount += 1;
  assert.deepEqual(placeholders(entry.translation), placeholders(source[key]), key + ': placeholder contract differs');
  assert.deepEqual(tags(entry.translation), tags(source[key]), key + ': HTML tag structure differs');
  dictionary[key] = entry.translation;
}
const maxUnchangedSourceCount = Math.floor(sourceKeys.length * 0.2);
assert.ok(unchangedSourceCount <= maxUnchangedSourceCount,
  'translation appears to be mostly English source text: ' + unchangedSourceCount + '/' + sourceKeys.length + ' entries are unchanged (maximum ' + maxUnchangedSourceCount + ')');
const entry = '  ' + code + ': ' + JSON.stringify(dictionary, null, 2).replace(/^/gm, '  ').trimStart() + ',\n';
const bundlePath = 'tgcloud/lib/i18n/locales.js';
const bundle = readFileSync(bundlePath, 'utf8');
const marker = /\n\}\);\s*$/;
assert.ok(marker.test(bundle), 'locale bundle ending not found');
if (!dryRun) writeFileSync(bundlePath, bundle.replace(marker, '\n' + entry + '});\n'));
console.log((dryRun ? 'Validated ' : 'Added ') + code + ' with ' + sourceKeys.length + ' strings. Run npm run check:i18n and the full CI suite before release.');
