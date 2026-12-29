import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { LANGUAGE_BY_CODE, LANGS } from '../tgcloud/lib/i18n/index.js';

const targets = ['es', 'zh', 'hi', 'ar', 'bn', 'pt', 'ja', 'pa', 'de', 'ko', 'vi', 'tr', 'ta', 'ur', 'sw', 'id', 'it', 'nl', 'uk', 'pl'];
const failed = [];
for (const code of targets) {
  if (!LANGUAGE_BY_CODE[code]) { failed.push(code + ': not in language catalogue'); continue; }
  if (LANGS.includes(code)) { console.log('Already active; skipped ' + code); continue; }
  const path = 'translations/' + code + '.json';
  if (existsSync(path)) { console.log('Existing template preserved: ' + path); continue; }
  const result = spawnSync(process.execPath, ['scripts/export-locale-template.mjs', code], { stdio: 'inherit' });
  if (result.status !== 0) failed.push(code + ': export failed');
}
if (failed.length) { console.error(failed.join('\n')); process.exitCode = 1; }
else console.log('Exported or preserved 20 locale templates. These are source templates, not translations; do not enable them until translated and reviewed.');
