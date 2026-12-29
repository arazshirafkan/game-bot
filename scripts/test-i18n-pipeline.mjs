import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const run = (script, args = []) => execFileSync(process.execPath, [script, ...args], { stdio: 'pipe' });
const batch = ['es', 'zh', 'hi', 'ar', 'bn', 'pt', 'ja', 'pa', 'de', 'ko', 'vi', 'tr', 'ta', 'ur', 'sw', 'id', 'it', 'nl', 'uk', 'pl'];
const paths = [...new Set(['translations/es.json', ...batch.map((locale) => 'translations/' + locale + '.json')])];
const originals = new Map(paths.filter((path) => existsSync(path)).map((path) => [path, readFileSync(path)]));
mkdirSync('translations', { recursive: true });

try {
  // Isolate this test from any real translator work already present in the checkout.
  for (const path of paths) rmSync(path, { force: true });

  const code = 'es';
  const path = 'translations/' + code + '.json';
  run('scripts/export-locale-template.mjs', [code]);
  const template = JSON.parse(readFileSync(path, 'utf8'));
  for (const entry of Object.values(template.keys)) entry.translation = entry.source;
  writeFileSync(path, JSON.stringify(template, null, 2) + String.fromCharCode(10));
  let englishCopyRejected = false;
  try { run('scripts/apply-locale-template.mjs', [code, '--dry-run']); }
  catch { englishCopyRejected = true; }
  if (!englishCopyRejected) throw new Error('The locale importer accepted an English-copy dictionary.');

  for (const entry of Object.values(template.keys)) entry.translation = '[ES] ' + entry.source;
  writeFileSync(path, JSON.stringify(template, null, 2) + String.fromCharCode(10));
  run('scripts/apply-locale-template.mjs', [code, '--dry-run']);
  console.log('Single-locale pipeline passed: English-copy rejection, key parity, placeholders and HTML structure.');

  // The batch exporter intentionally preserves existing files; remove this test fixture first.
  rmSync(path, { force: true });
  run('scripts/export-locale-batch.mjs');
  for (const locale of batch) {
    const file = 'translations/' + locale + '.json';
    const value = JSON.parse(readFileSync(file, 'utf8'));
    if (value.locale.code !== locale) throw new Error('Wrong locale metadata in ' + file);
    if (Object.keys(value.keys).length !== 946) throw new Error('Unexpected source key count in ' + file);
    if (Object.values(value.keys).some((entry) => entry.translation !== '')) {
      throw new Error('A source template must not be mistaken for a completed translation: ' + file);
    }
  }
  console.log('20-locale template batch validation passed (templates only; no locale was enabled).');
} finally {
  for (const path of paths) rmSync(path, { force: true });
  for (const [path, bytes] of originals) writeFileSync(path, bytes);
}
