import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const code = 'es';
const path = 'translations/' + code + '.json';
mkdirSync('translations', { recursive: true });
try { rmSync(path, { force: true }); } catch {}
try {
  execFileSync(process.execPath, ['scripts/export-locale-template.mjs', code], { stdio: 'pipe' });
  const template = JSON.parse(readFileSync(path, 'utf8'));
  for (const entry of Object.values(template.keys)) entry.translation = entry.source;
  writeFileSync(path, JSON.stringify(template, null, 2) + '\n');
  execFileSync(process.execPath, ['scripts/apply-locale-template.mjs', code, '--dry-run'], { stdio: 'pipe' });
  console.log('Translation template export/import validation passed.');
} finally {
  rmSync(path, { force: true });
}
