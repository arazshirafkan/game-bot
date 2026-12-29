// The own server's settings, from environment variables (.env.example explains each one). Every problem
// is reported at once, and none of the messages contains a secret.
import path from 'node:path';

export function readEnv(env = process.env) {
  const problems = [];
  const need = (name, hint) => {
    const v = String(env[name] || '').trim();
    if (!v) problems.push(`${name} is missing: ${hint}`);
    return v;
  };
  const int = (name, fallback) => {
    const v = String(env[name] || '').trim();
    if (!v) return fallback;
    if (!/^\d+$/.test(v)) problems.push(`${name} must be a number`);
    return Number(v);
  };

  const token = need('BOT_TOKEN', 'the bot token from @BotFather');
  if (token && !/^\d+:[A-Za-z0-9_-]{30,}$/.test(token)) problems.push('BOT_TOKEN does not look like a bot token (123456:ABC…)');

  let publicUrl = null;
  const raw = need('PUBLIC_URL', 'the address of the website, like https://games.example.com');
  if (raw) {
    try {
      publicUrl = new URL(raw);
      const local = ['localhost', '127.0.0.1'].includes(publicUrl.hostname);
      if (publicUrl.protocol !== 'https:' && !(local && publicUrl.protocol === 'http:')) problems.push('PUBLIC_URL must start with https:// (Telegram and Google need it)');
      if (publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash) problems.push('PUBLIC_URL must be the address alone, without a path');
    } catch {
      problems.push('PUBLIC_URL is not an address');
    }
  }

  const google = {
    clientId: need('GOOGLE_CLIENT_ID', 'from Google Cloud → APIs & Services → Credentials (sign-in is mandatory)'),
    clientSecret: need('GOOGLE_CLIENT_SECRET', 'next to the client id'),
    /* Google's own addresses (accounts.google.com/.well-known/openid-configuration); the tests use a stand-in */
    authUrl: env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
    certsUrl: env.GOOGLE_CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs',
  };

  const backupNames = ['BACKUP_S3_ENDPOINT', 'BACKUP_S3_BUCKET', 'BACKUP_S3_ACCESS_KEY_ID', 'BACKUP_S3_SECRET_ACCESS_KEY', 'BACKUP_ENCRYPTION_KEY'];
  const backupEnabled = backupNames.some((name) => String(env[name] || '').trim());
  let backupS3 = null;
  if (backupEnabled) {
    const endpointRaw = need('BACKUP_S3_ENDPOINT', 'HTTPS endpoint of an S3-compatible bucket, such as Cloudflare R2');
    const bucket = need('BACKUP_S3_BUCKET', 'the private bucket reserved for encrypted database backups');
    const accessKey = need('BACKUP_S3_ACCESS_KEY_ID', 'the S3 access key with write access to the backup bucket');
    const secretKey = need('BACKUP_S3_SECRET_ACCESS_KEY', 'the matching S3 secret key');
    const encryptionRaw = need('BACKUP_ENCRYPTION_KEY', 'a private 32-byte key encoded as 64 hexadecimal characters');
    const region = String(env.BACKUP_S3_REGION || 'auto').trim();
    const prefix = String(env.BACKUP_S3_PREFIX || 'game-bot').trim().replace(/^\/+|\/+$/g, '');
    let endpoint = '';
    try {
      const parsed = new URL(endpointRaw);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
        problems.push('BACKUP_S3_ENDPOINT must be an HTTPS origin without credentials, path, or query');
      } else endpoint = parsed.origin;
    } catch {
      problems.push('BACKUP_S3_ENDPOINT is not a valid HTTPS address');
    }
    if (bucket && !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) problems.push('BACKUP_S3_BUCKET must be a valid 3–63 character bucket name');
    if (region && !/^[a-z0-9-]+$/.test(region)) problems.push('BACKUP_S3_REGION must contain lowercase letters, numbers, or hyphens');
    if (prefix && (!/^[A-Za-z0-9._/-]+$/.test(prefix) || prefix.split('/').some((part) => !part || part === '.' || part === '..'))) {
      problems.push('BACKUP_S3_PREFIX contains an unsafe path');
    }
    if (encryptionRaw && !/^[a-fA-F0-9]{64}$/.test(encryptionRaw)) problems.push('BACKUP_ENCRYPTION_KEY must be exactly 64 hexadecimal characters');
    backupS3 = {
      endpoint, bucket, accessKey, secretKey, region: region || 'auto', prefix,
      encryptionKey: /^[a-fA-F0-9]{64}$/.test(encryptionRaw) ? Buffer.from(encryptionRaw, 'hex') : null,
    };
  }

  const out = {
    token,
    google,
    backupS3,
    origin: publicUrl ? publicUrl.origin : '',
    secure: !!publicUrl && publicUrl.protocol === 'https:',
    ownerId: int('OWNER_ID', 0),
    port: int('PORT', 8080),
    host: env.HOST || '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR || 'data'),
    apiRoot: env.TELEGRAM_API_ROOT || 'https://api.telegram.org',
    contact: String(env.CONTACT || '').trim(),
    trustProxy: env.TRUST_PROXY === '1',
    takeover: env.BOT_TAKEOVER === 'yes',
  };
  return { settings: out, problems };
}
