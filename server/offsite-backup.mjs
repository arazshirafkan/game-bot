import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MAGIC = Buffer.from('WGBK1');

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const hmac = (key, value) => crypto.createHmac('sha256', key).update(value).digest();
const awsEncode = (value) => encodeURIComponent(String(value)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

export function encryptBackup(value, key) {
  const data = Buffer.from(value);
  const secret = Buffer.from(key);
  if (secret.length !== 32) throw new Error('Backup encryption key must be 32 bytes');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secret, iv);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), encrypted]);
}

export function decryptBackup(value, key) {
  const data = Buffer.from(value);
  const secret = Buffer.from(key);
  if (secret.length !== 32) throw new Error('Backup encryption key must be 32 bytes');
  if (data.length < MAGIC.length + 28 || !data.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Unknown or truncated encrypted backup');
  }
  const iv = data.subarray(MAGIC.length, MAGIC.length + 12);
  const tag = data.subarray(MAGIC.length + 12, MAGIC.length + 28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', secret, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data.subarray(MAGIC.length + 28)), decipher.final()]);
}

export async function putS3Object({
  endpoint, bucket, key, accessKey, secretKey, region = 'auto', body,
  fetchImpl = fetch, now = new Date(), timeoutMs = 15000,
}) {
  const base = new URL(endpoint);
  if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
    throw new Error('Invalid S3-compatible backup endpoint');
  }
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(String(bucket))) {
    throw new Error('Invalid S3-compatible backup bucket');
  }
  const keyParts = String(key).split('/');
  if (!keyParts.length || keyParts.some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Invalid S3-compatible backup object key');
  }
  if (!/^[a-z0-9-]+$/.test(String(region))) throw new Error('Invalid S3-compatible backup region');

  const host = base.host;
  const canonicalUri = '/' + awsEncode(bucket) + '/' + keyParts.map(awsEncode).join('/');
  const url = base.origin + canonicalUri;
  const payload = Buffer.from(body);
  const payloadHash = hash(payload);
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
  const signature = hmac(kSigning, stringToSign).toString('hex');
  const headers = {
    authorization: 'AWS4-HMAC-SHA256 Credential=' + accessKey + '/' + scope + ', SignedHeaders=' + signedHeaders + ', Signature=' + signature,
    'content-type': 'application/octet-stream',
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  const response = await fetchImpl(url, {
    method: 'PUT',
    headers,
    body: payload,
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error('Offsite backup upload failed (HTTP ' + response.status + ')');
  return { key, etag: response.headers.get('etag') || '', bytes: payload.length };
}

export async function uploadOffsiteBackup(file, config, options = {}) {
  if (!config) return null;
  const name = path.basename(file);
  const match = /^game-(\d{4}-\d{2}-\d{2})\.db$/.exec(name);
  if (!match) throw new Error('Unexpected local backup filename');
  const date = match[1];
  const objectKey = [config.prefix, 'game-' + date + '.db.enc'].filter(Boolean).join('/');
  const encrypted = encryptBackup(fs.readFileSync(file), config.encryptionKey);
  return putS3Object({
    endpoint: config.endpoint,
    bucket: config.bucket,
    key: objectKey,
    accessKey: config.accessKey,
    secretKey: config.secretKey,
    region: config.region,
    body: encrypted,
    ...options,
  });
}
