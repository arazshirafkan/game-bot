import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { decryptBackup, encryptBackup } from '../server/offsite-backup.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'game-bot-backup-'));
const source = path.join(dir, 'source.db');
const encryptedPath = path.join(dir, 'snapshot.db.enc');
const restored = path.join(dir, 'restored.db');
const key = crypto.randomBytes(32);

try {
  const db = new DatabaseSync(source);
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL);
    CREATE TABLE rooms (id INTEGER PRIMARY KEY, game TEXT NOT NULL, state TEXT NOT NULL);
    INSERT INTO users (username) VALUES ('backup-test-user');
    INSERT INTO rooms (game, state) VALUES ('chess', '{"turn":"white","moves":12}');
  `);
  db.close();

  const encrypted = encryptBackup(fs.readFileSync(source), key);
  fs.writeFileSync(encryptedPath, encrypted, { mode: 0o600 });
  const plaintext = decryptBackup(fs.readFileSync(encryptedPath), key);
  fs.writeFileSync(restored, plaintext, { flag: 'wx', mode: 0o600 });
  fs.chmodSync(restored, 0o600);

  const check = new DatabaseSync(restored, { readOnly: true });
  assert.equal(check.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.equal(check.prepare('SELECT username FROM users WHERE id = 1').get().username, 'backup-test-user');
  assert.equal(check.prepare('SELECT game FROM rooms WHERE id = 1').get().game, 'chess');
  check.close();

  assert.equal(fs.statSync(restored).mode & 0o777, 0o600);
  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] ^= 0x01;
  assert.throws(() => decryptBackup(tampered, key), /authenticate|Unsupported state|unable to authenticate/i);

  console.log('SQLite encrypted backup round-trip: integrity ok, user and room rows preserved, mode 0600, tampering rejected.');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
