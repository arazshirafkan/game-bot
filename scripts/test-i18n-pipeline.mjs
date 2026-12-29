import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const run = (script, args = []) => execFileSync(process.execPath, [script, ...args], { stdio: 'pipe' });
const code = 'es';
const path = 'translations/' + code + '.json';
mkdirSync('translations', { recursive: true });
try { rmSync(path, { force: true }); } catch {}
try {
  run('scripts/export-locale-template.mjs', [code]);
  const template = JSON.parse(readFileSync(path, 'utf8'));
  for (const entry of Object.values(template.keys)) entry.translation = entry.source;
  writeFileSync(path, JSON.stringify(template, null, 2) + String.fromCharCode(10));
  run('scripts/apply-locale-template.mjs', [code, '--dry-run']);
  console.log('Single-locale translation template export/import validation passed.');
} finally {
  rmSync(path, { force: true });
}

const batch = ['es', 'zh', 'hi', 'ar', 'bn', 'pt', 'ja', 'pa', 'de', 'ko', 'vi', 'tr', 'ta', 'ur', 'sw', 'id', 'it', 'nl', 'uk', 'pl'];
const generated = [];
try {
  run('scripts/export-locale-batch.mjs');
  for (const locale of batch) {
    const file = 'translations/' + locale + '.json';
    const value = JSON.parse(readFileSync(file, 'utf8'));
    if (value.locale.code !== locale) throw new Error('Wrong locale metadata in ' + file);
    if (Object.keys(value.keys).length !== 946) throw new Error('Unexpected source key count in ' + file);
    if (Object.values(value.keys).some((entry) => entry.translation !== '')) {
      throw new Error('A source template must not be mistaken for a completed translation: ' + file);
    }
    generated.push(file);
  }
  console.log('20-locale template batch validation passed (templates only; no locale was enabled).');
} finally {
  for (const file of generated) rmSync(file, { force: true });
}
