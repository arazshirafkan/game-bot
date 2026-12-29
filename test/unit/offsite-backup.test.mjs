import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decryptBackup, encryptBackup, putS3Object, uploadOffsiteBackup } from '../../server/offsite-backup.mjs';
import { readEnv } from '../../server/env.mjs';

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const hmac = (key, value) => crypto.createHmac('sha256', key).update(value).digest();
const signatureFor = ({ body, host, canonicalUri, accessKey, secretKey, region, now }) => {
  const payloadHash = hash(body);
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = dateStamp + '/' + region + '/s3/aws4_request';
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
  const canonicalHeaders =
    'content-type:application/octet-stream\n' +
    'host:' + host + '\n' +
    'x-amz-content-sha256:' + payloadHash + '\n' +
    'x-amz-date:' + amzDate + '\n';
  const canonicalRequest = ['PUT', canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, hash(canonicalRequest)].join('\n');
  const kDate = hmac(Buffer.from('AWS4' + secretKey), dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  return {
    amzDate,
    authorization: 'AWS4-HMAC-SHA256 Credential=' + accessKey + '/' + scope + ', SignedHeaders=' + signedHeaders + ', Signature=' + hmac(kSigning, stringToSign).toString('hex'),
  };
};

test('encrypted backups round-trip and reject tampering', () => {
  const key = crypto.randomBytes(32);
  const original = Buffer.from('SQLite backup bytes\0with binary data');
  const encrypted = encryptBackup(original, key);
  assert.notDeepEqual(encrypted, original);
  assert.deepEqual(decryptBackup(encrypted, key), original);
  const changed = Buffer.from(encrypted);
  changed[changed.length - 1] ^= 1;
  assert.throws(() => decryptBackup(changed, key));
  assert.throws(() => decryptBackup(encrypted, Buffer.alloc(31)));
});

test('S3 upload signs the exact canonical request and refuses insecure endpoints', async () => {
  const now = new Date('2026-12-29T08:54:22.123Z');
  const body = Buffer.from('already encrypted');
  const host = 'account.r2.cloudflarestorage.com';
  const canonicalUri = '/game-bot-backups/archive/game-2026-12-29.db.enc';
  let request;
  const result = await putS3Object({
    endpoint: 'https://' + host,
    bucket: 'game-bot-backups',
    key: 'archive/game-2026-12-29.db.enc',
    accessKey: 'ACCESS123',
    secretKey: 'secret-value',
    region: 'auto',
    body,
    now,
    fetchImpl: async (url, options) => {
      request = { url, ...options };
      return { ok: true, status: 200, headers: { get: (name) => name === 'etag' ? '"etag-value"' : null } };
    },
  });
  const expected = signatureFor({ body, host, canonicalUri, accessKey: 'ACCESS123', secretKey: 'secret-value', region: 'auto', now });
  assert.equal(request.url, 'https://' + host + canonicalUri);
  assert.equal(request.method, 'PUT');
  assert.equal(request.redirect, 'error');
  assert.equal(request.headers['x-amz-date'], '20261229T085422Z');
  assert.equal(request.headers.authorization, expected.authorization);
  assert.equal(result.key, 'archive/game-2026-12-29.db.enc');
  assert.equal(result.etag, '"etag-value"');
  assert.equal(result.bytes, body.length);
  await assert.rejects(() => putS3Object({
    endpoint: 'http://' + host, bucket: 'game-bot-backups', key: 'backup.db.enc',
    accessKey: 'ACCESS123', secretKey: 'secret-value', body,
    fetchImpl: async () => { throw new Error('must not send credentials over HTTP'); },
  }), /Invalid S3-compatible backup endpoint/);
  await assert.rejects(() => putS3Object({
    endpoint: 'https://' + host, bucket: 'game-bot-backups', key: '../backup.db.enc',
    accessKey: 'ACCESS123', secretKey: 'secret-value', body,
    fetchImpl: async () => { throw new Error('must reject unsafe object keys'); },
  }), /Invalid S3-compatible backup object key/);
});

test('daily database snapshots are encrypted before upload and use stable date keys', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'game-bot-backup-'));
  const file = path.join(dir, 'game-2026-12-29.db');
  const original = Buffer.from('test database snapshot');
  const encryptionKey = crypto.randomBytes(32);
  fs.writeFileSync(file, original);
  let request;
  try {
    const result = await uploadOffsiteBackup(file, {
      endpoint: 'https://account.r2.cloudflarestorage.com',
      bucket: 'game-bot-backups',
      accessKey: 'ACCESS123',
      secretKey: 'secret-value',
      region: 'auto',
      prefix: 'archive/daily',
      encryptionKey,
    }, {
      now: new Date('2026-12-29T08:54:22.123Z'),
      fetchImpl: async (url, options) => {
        request = { url, ...options };
        return { ok: true, status: 200, headers: { get: () => null } };
      },
    });
    assert.equal(result.key, 'archive/daily/game-2026-12-29.db.enc');
    assert.deepEqual(decryptBackup(request.body, encryptionKey), original);
    assert.equal(result.bytes, request.body.length);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  await assert.rejects(() => uploadOffsiteBackup('/tmp/not-a-daily-backup.db', {}, {}), /Unexpected local backup filename/);
});

test('optional S3 backup settings are all-or-nothing and normalize the prefix', () => {
  const base = {
    BOT_TOKEN: '123456:' + 'A'.repeat(40),
    PUBLIC_URL: 'https://games.example.com',
    GOOGLE_CLIENT_ID: 'client-id',
    GOOGLE_CLIENT_SECRET: 'client-secret',
    BACKUP_S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
    BACKUP_S3_BUCKET: 'game-bot-backups',
    BACKUP_S3_ACCESS_KEY_ID: 'ACCESS123',
    BACKUP_S3_SECRET_ACCESS_KEY: 'secret-value',
    BACKUP_ENCRYPTION_KEY: 'ab'.repeat(32),
    BACKUP_S3_PREFIX: '/archive/daily/',
  };
  const { settings, problems } = readEnv(base);
  assert.deepEqual(problems, []);
  assert.equal(settings.backupS3.prefix, 'archive/daily');
  assert.equal(settings.backupS3.encryptionKey.length, 32);
  const incomplete = readEnv({ ...base, BACKUP_S3_SECRET_ACCESS_KEY: '' });
  assert.ok(incomplete.problems.some((problem) => problem.includes('BACKUP_S3_SECRET_ACCESS_KEY')));
  const unsafePrefix = readEnv({ ...base, BACKUP_S3_PREFIX: 'archive//daily' });
  assert.ok(unsafePrefix.problems.some((problem) => problem.includes('BACKUP_S3_PREFIX')));
});
