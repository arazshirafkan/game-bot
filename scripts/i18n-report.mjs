import fs from 'node:fs';
import path from 'node:path';
import { DICTS, LANGUAGE_CATALOG, LANGS } from '../tgcloud/lib/i18n/index.js';

const sourceKeys = Object.keys(DICTS.en);
const completed = LANGUAGE_CATALOG.filter(({ code }) => LANGS.includes(code));
const pending = LANGUAGE_CATALOG.filter(({ code }) => !LANGS.includes(code));
const report = {
  generated_at: new Date().toISOString(),
  total_target_languages: LANGUAGE_CATALOG.length,
  fully_translated_languages: completed.length,
  remaining_languages: pending.length,
  source_string_count: sourceKeys.length,
  completed: completed.map(({ code, nativeName, direction }) => ({ code, native_name: nativeName, direction, translated_strings: Object.keys(DICTS[code]).length })),
  pending: pending.map(({ code, nativeName, direction }) => ({ code, native_name: nativeName, direction })),
  release_policy: 'A language is complete only when its full dictionary is present, key and placeholder parity pass, and native-speaker review plus UI checks are complete.',
};
const dir = path.join('test', 'output', 'reports');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'i18n-coverage.json'), JSON.stringify(report, null, 2) + '\n');
const lines = [
  '# Translation coverage',
  '',
  `- Target languages: **${report.total_target_languages}**`,
  `- Complete dictionaries: **${report.fully_translated_languages}**`,
  `- Remaining dictionaries: **${report.remaining_languages}**`,
  `- English source strings per locale: **${report.source_string_count}**`,
  '',
  '## Complete',
  ...completed.map(({ code, nativeName }) => `- ${nativeName} (${code})`),
  '',
  '## Not yet translated',
  ...pending.map(({ code, nativeName }) => `- ${nativeName} (${code})`),
  '',
  report.release_policy,
];
fs.writeFileSync(path.join(dir, 'i18n-coverage.md'), lines.join('\n') + '\n');
console.log(`i18n coverage report: ${completed.length}/${LANGUAGE_CATALOG.length} complete; ${pending.length} remaining; ${sourceKeys.length} source strings.`);
