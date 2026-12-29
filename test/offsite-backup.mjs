import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { decryptBackup, encryptBackup, uploadOffsiteBackup } from '../server/offsite-backup.mjs';
import { readEnv } from '../server/env.mjs';

const key = Buffer.alloc(32, 0x5a);
const original = Buffer.from('SQLite database fixture: do not upload this plaintext');
const encrypted = encryptBackup(original, key);
assert.ok(!encrypted.includes(original));
assert.deepEqual(decryptBackup(encrypted, key), original);
assert.throws(() => decryptBackup(encrypted, Buffer.alloc(32, 0x11)));
assert.throws(() => decryptBackup(Buffer.from('not a backup'), key));

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'game-offsite-backup-'));
const file = path.join(root, 'game-2026-12-29.db');
fs.writeFileSync(file, original, { mode: 0o600 });
let request = null;
const receiver = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  request = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) };
  res.writeHead(200, { etag: '"test-etag"' });
  res.end();
});
await new Promise((resolve) => receiver.listen(0, '127.0.0.1', resolve));
try {
  const port = receiver.address().port;
  const result = await uploadOffsiteBackup(file, {
    endpoint: `http://127.0.0.1:${port}`,
    bucket: 'private-backups',
    accessKey: 'test-access-key',
    secretKey: 'test-secret-key',
    region: 'auto',
    prefix: 'game-bot',
    encryptionKey: key,
  }, { now: new Date('2026-12-29T12:00:00.000Z') });
  assert.equal(request.method, 'PUT');
  assert.equal(request.url, '/private-backups/game-bot/game-2026-12-29.db.enc');
  assert.match(request.headers.authorization, /^AWS4-HMAC-SHA256 Credential=test-access-key\//);
  assert.match(request.headers.authorization, /SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date/);
  assert.match(request.headers['x-amz-content-sha256'], /^[a-f0-9]{64}$/);
  assert.ok(!request.body.includes(original), 'remote body must never contain plaintext database bytes');
  assert.deepEqual(decryptBackup(request.body, key), original);
  assert.deepEqual(result, { key: 'game-bot/game-2026-12-29.db.enc', etag: '"test-etag"', bytes: request.body.length });
} finally {
  await new Promise((resolve) => receiver.close(resolve));
  fs.rmSync(root, { recursive: true, force: true });
}

const base = {
  BOT_TOKEN: `123456:${'A'.repeat(35)}`,
  PUBLIC_URL: 'https://games.example.com',
  GOOGLE_CLIENT_ID: 'client.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'secret',
};
const noRemote = readEnv(base);
assert.equal(noRemote.problems.length, 0);
assert.equal(noRemote.settings.backupS3, null);
const remote = readEnv({
  ...base,
  BACKUP_S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
  BACKUP_S3_BUCKET: 'game-bot-backups',
  BACKUP_S3_ACCESS_KEY_ID: 'access',
  BACKUP_S3_SECRET_ACCESS_KEY: 'secret',
  BACKUP_ENCRYPTION_KEY: key.toString('hex'),
});
assert.deepEqual(remote.problems, []);
assert.equal(remote.settings.backupS3.endpoint, 'https://account.r2.cloudflarestorage.com');
assert.equal(remote.settings.backupS3.encryptionKey.length, 32);
const partial = readEnv({ ...base, BACKUP_S3_BUCKET: 'game-bot-backups' });
assert.ok(partial.problems.some((p) => p.startsWith('BACKUP_S3_ENDPOINT is missing')));
const weakKey = readEnv({
  ...base,
  BACKUP_S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
  BACKUP_S3_BUCKET: 'game-bot-backups',
  BACKUP_S3_ACCESS_KEY_ID: 'access',
  BACKUP_S3_SECRET_ACCESS_KEY: 'secret',
  BACKUP_ENCRYPTION_KEY: 'short',
});
assert.ok(weakKey.problems.includes('BACKUP_ENCRYPTION_KEY must be exactly 64 hexadecimal characters'));

console.log('✔ offsite backups: AES-256-GCM encryption, S3 SigV4 upload, retry-ready object naming, and strict configuration');
