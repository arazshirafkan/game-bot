// The game bot on your own server: the Telegram bot, the Mini App and the website in one process, on the
// same code and database (npm start; settings: .env.example; guide: README.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEnv } from './env.mjs';
import { uploadOffsiteBackup } from './offsite-backup.mjs';
import { callApi, configureApi } from './sdk/api.mjs';
import { rawDatabase, setupDatabase } from './sdk/db.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stamp = () => new Date().toISOString();
const log = { info: (m) => process.stdout.write(`${stamp()} ${m}\n`), error: (m) => process.stderr.write(`${stamp()} ERROR ${m}\n`) };

async function modules(dir) {
  const out = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'tgcloud', dir))) {
    if (f.endsWith('.js')) out[f.slice(0, -3)] = (await import(`../tgcloud/${dir}/${f}`)).default;
  }
  return out;
}

/** A daily local snapshot; the last seven are kept. */
function backup(dataDir) {
  const dir = path.join(dataDir, 'backup');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
  const file = path.join(dir, `game-${stamp().slice(0, 10)}.db`);
  if (!fs.existsSync(file)) rawDatabase().prepare('VACUUM INTO ?').run(file);
  const old = fs.readdirSync(dir).filter((f) => /^game-[\d-]+\.db$/.test(f)).sort().slice(0, -7);
  for (const f of old) {
    fs.unlinkSync(path.join(dir, f));
    try { fs.unlinkSync(path.join(dir, `${f}.uploaded`)); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  return file;
}

async function main() {
  process.umask(0o077);
  const { settings, problems } = readEnv();
  if (problems.length) {
    for (const p of problems) log.error(p);
    process.exitCode = 1;
    return;
  }
  const { cleanUp } = await import('./accounts.mjs');
  const { createServer, loadSite } = await import('./http.mjs');
  const { startPolling } = await import('./telegram.mjs');
  const { configure } = await import('../tgcloud/lib/config.js');
  const { currentBroadcast, sendBatch } = await import('../tgcloud/lib/broadcast.js');
  const { reportIfFinished } = await import('../tgcloud/lib/admin.js');
  const { getUser } = await import('../tgcloud/lib/store.js');
  const { createCtx } = await import('../tgcloud/lib/tg.js');
  const config = await import('../tgcloud/lib/config.js');

  configure({ ownerId: settings.ownerId, appUrl: `${settings.origin}/` });
  configureApi({ root: settings.apiRoot, token: settings.token });
  const site = loadSite(path.join(ROOT, 'dist'));
  fs.mkdirSync(settings.dataDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(settings.dataDir, 0o700);
  setupDatabase([await import('../tgcloud/schema.js'), await import('./schema.mjs')], path.join(settings.dataDir, 'game.db'));
  fs.chmodSync(path.join(settings.dataDir, 'game.db'), 0o600);

  const me = await callApi('getMe');
  const server = createServer({ settings, endpoints: await modules('endpoints'), site, botUrl: () => `https://t.me/${me.username}`, log });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(settings.port, settings.host, resolve);
  });
  log.info(`website: ${settings.origin} (listening on ${settings.host}:${settings.port})`);

  /* One program at a time receives a bot's updates. Taking the bot from Telegram Serverless is a decision. */
  let polling = null;
  const hook = await callApi('getWebhookInfo');
  if (hook.url && !settings.takeover) {
    log.error(`@${me.username} still runs at ${new URL(hook.url).host}, so only the website is served here. To move the bot to this server, set BOT_TAKEOVER=yes and restart.`);
  } else {
    if (hook.url) await callApi('deleteWebhook', { drop_pending_updates: false });
    polling = startPolling(await modules('handlers'), { log });
    log.info(`bot: @${me.username}`);
  }

  /* What Telegram Serverless has no timer for: a running broadcast goes on by itself. */
  let sending = false;
  const broadcast = setInterval(async () => {
    if (sending) return;
    sending = true;
    try {
      const b = await currentBroadcast();
      if (b && b.status === 'running') {
        const ctx = createCtx();
        const owner = await getUser(config.OWNER_ID);
        await reportIfFinished(ctx, owner ? owner.lang : 'en', await sendBatch(ctx, Number(b.id)));
      }
    } catch (err) {
      log.error(`broadcast: ${(err && err.stack) || err}`);
    } finally {
      sending = false;
    }
  }, 1500);
  let housekeepingBusy = false;
  const housekeeping = async () => {
    if (housekeepingBusy) return;
    housekeepingBusy = true;
    try {
      cleanUp();
      server.sweep();
      const file = backup(settings.dataDir);
      if (settings.backupS3) {
        const marker = `${file}.uploaded`;
        if (!fs.existsSync(marker)) {
          try {
            const result = await uploadOffsiteBackup(file, settings.backupS3);
            fs.writeFileSync(marker, JSON.stringify({ key: result.key, etag: result.etag, bytes: result.bytes, uploadedAt: stamp() }), { mode: 0o600 });
            fs.chmodSync(marker, 0o600);
            log.info(`offsite backup: ${result.key} (${result.bytes} encrypted bytes)`);
          } catch (err) {
            /* Keep serving. The missing marker makes the next hourly pass retry the upload. */
            log.error(`offsite backup: ${(err && err.message) || err}`);
          }
        }
      }
    } catch (err) {
      log.error(`housekeeping: ${(err && err.stack) || err}`);
    } finally {
      housekeepingBusy = false;
    }
  };
  void housekeeping();

  const hourly = setInterval(() => { void housekeeping(); }, 3600 * 1000);

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    log.info('stopping');
    clearInterval(broadcast);
    clearInterval(hourly);
    server.close();
    if (polling) await polling.stop();
    server.closeAllConnections();
    rawDatabase().close();
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((err) => {
  log.error((err && err.message) || err);
  process.exitCode = 1;
  setTimeout(() => process.exit(1), 200);
});
