// Runs test/games-ui.mjs for every newer game and test/solo-ui.mjs for the solo games, a few processes at a time (each has its own database and clock).
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { BEST_GAMES, ROOM_GAMES } = await import('../tgcloud/lib/config.js');
const OLD = 16; /* the first games have their own scenarios in test/ui.mjs */
const games = process.env.GAME ? process.env.GAME.split(',') : ROOM_GAMES.slice(OLD).concat(BEST_GAMES.slice(1));
const lanes = Number(process.env.LANES || 4);
const timeoutMs = Number(process.env.GAME_TIMEOUT_MS || 180000);
let failed = 0;

const run = (game) => new Promise((done) => {
  console.log('[start] ' + game);
  const p = spawn(process.execPath, ['--no-warnings', '--import', './server/sdk/register.mjs', BEST_GAMES.includes(game) ? 'test/solo-ui.mjs' : 'test/games-ui.mjs'], { cwd: ROOT, env: { ...process.env, GAME: game } });
  let out = '';
  let timedOut = false;
  let spawnError = false;
  let settled = false;
  const finish = () => { if (!settled) { settled = true; done(); } };
  const timer = setTimeout(() => {
    timedOut = true;
    p.kill('SIGTERM');
    const force = setTimeout(() => p.kill('SIGKILL'), 5000);
    force.unref?.();
  }, timeoutMs);
  timer.unref?.();
  for (const stream of [p.stdout, p.stderr]) stream.on('data', (data) => { out += data; });
  p.on('error', (error) => {
    spawnError = true;
    clearTimeout(timer);
    failed += 1;
    console.error('[error] ' + game + ': ' + error.message);
    finish();
  });
  p.on('close', (code) => {
    clearTimeout(timer);
    if (spawnError) return finish();
    if (timedOut || code) {
      failed += 1;
      console.error((timedOut ? '[timeout] ' + game + ' after ' + timeoutMs + 'ms' : '[fail] ' + game + ' (exit ' + code + ')'));
      console.error(out.slice(-12000));
    } else {
      console.log('[pass] ' + game);
      console.log(out.split('\n').filter((line) => line.trim() && line.startsWith('✔')).join('\n'));
    }
    finish();
  });
});
await Promise.all(Array.from({ length: lanes }, async () => {
  while (games.length) await run(games.shift());
}));
console.log(failed ? failed + ' games failed or timed out' : 'every game passed');
process.exit(failed ? 1 : 0);
