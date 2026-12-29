import fs from 'node:fs';
import { decryptBackup } from '../server/offsite-backup.mjs';

const [input, output] = process.argv.slice(2);
const rawKey = String(process.env.BACKUP_ENCRYPTION_KEY || '');
if (!/^[a-fA-F0-9]{64}$/.test(rawKey)) {
  process.stderr.write('Set BACKUP_ENCRYPTION_KEY to the original 64-character hexadecimal key.\\n');
  process.exit(2);
}
if (!input || !output) {
  process.stderr.write('Usage: BACKUP_ENCRYPTION_KEY=<64-hex-key> node scripts/decrypt-backup.mjs <backup.db.enc> <restored.db>\\n');
  process.exit(2);
}
try {
  const plaintext = decryptBackup(fs.readFileSync(input), Buffer.from(rawKey, 'hex'));
  fs.writeFileSync(output, plaintext, { flag: 'wx', mode: 0o600 });
  fs.chmodSync(output, 0o600);
  process.stdout.write(`Decrypted backup written to ${output}. Verify it before restoring.\\n`);
} catch (err) {
  process.stderr.write(`Could not decrypt backup: ${(err && err.message) || err}\\n`);
  process.exitCode = 1;
}
