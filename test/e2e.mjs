// End-to-end tests of the server side: the real handlers and endpoints (tgcloud/) run against a local
// emulation of the platform's sdk (server/sdk/: SQLite via node:sqlite) and a strict mock Bot API
// (test/mock-telegram.mjs). Endpoints are called the way the platform calls them: (input, { initData }).
// Run: npm run test:e2e
import assert from 'node:assert/strict';
import { createMockTelegram } from './mock-telegram.mjs';
import { rawDatabase, setupDatabase } from '../server/sdk/db.mjs';
import * as schema from '../tgcloud/schema.js';
import { APP_URL, BEST_GAMES, GAMES, ROOM_GAMES } from '../tgcloud/lib/config.js';
import * as bgRules from '../tgcloud/lib/games/backgammon.js';
import * as hokmRules from '../tgcloud/lib/games/hokm.js';
import { playSolo } from './solo-bots.mjs';
import * as fusionRules from '../tgcloud/lib/games/fusion.js';
import * as chessRules from '../tgcloud/lib/games/chess.js';
import * as duels from '../tgcloud/lib/games/duels.js';
import * as ludoRules from '../tgcloud/lib/games/ludo.js';
import * as reversiRules from '../tgcloud/lib/games/reversi.js';

const BOT_ID = 7100000001;
const OWNER = 5557901897;

const mock = createMockTelegram({ botId: BOT_ID });
process.env.TG_MOCK_URL = `http://127.0.0.1:${await mock.listen()}`;
setupDatabase(schema);

// The three default channels: the bot is admin in two; @wangerBots is "broken" until fixed below.
mock.addChannel({ id: -1001, username: 'HIDE_i_SEEK', title: 'Hide' });
mock.addChannel({ id: -1002, username: 'Nepenthw_ir', title: 'Nepenthe' });
mock.addChannel({ id: -1003, username: 'wangerBots', title: 'Wanger', botAdmin: false });

let seed = 99;
Math.random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
for (const name of ['TextEncoder', 'TextDecoder', 'URL', 'URLSearchParams', 'Blob', 'FormData', 'Headers', 'Request', 'Response', 'fetch',
  'setTimeout', 'setInterval', 'setImmediate', 'structuredClone', 'atob', 'btoa', 'crypto', 'Buffer', 'Intl']) delete globalThis[name];

const H = {};
for (const h of ['message', 'callback_query', 'inline_query', 'chosen_inline_result', 'my_chat_member', 'channel_post']) H[h] = (await import(`../tgcloud/handlers/${h}.js`)).default;
const { HUB_CHAT } = await import('../tgcloud/lib/mother.js');
/** A post in the mother bot's hub channel (lib/mother.js): not in a handler's trace, kept out of its calls. */
const isHub = (c) => Number(c.params && c.params.chat_id) === HUB_CHAT;
const E = {};
for (const e of ['boot', 'setLanguage', 'checkJoin', 'createRoom', 'joinRoom', 'getState', 'move', 'roomAction', 'leaderboard', 'profile', 'codeword', 'fusion', 'broadcastTick', 'prepareInvite', 'chat', 'social']) {
  E[e] = (await import(`../tgcloud/endpoints/${e}.js`)).default;
}

const errors = [];
console.error = (...a) => errors.push(a.map((x) => (x && x.stack) || String(x)).join(' '));
console.warn = () => {};
let clock = Date.UTC(2026, 9, 30, 9, 0);
Date.now = () => clock;
const tick = (sec) => { clock += sec * 1000; };

const person = (id, first_name, language_code = 'en') => ({ id, is_bot: false, first_name, language_code });
const U = {
  owner: person(OWNER, 'Owner'),
  ali: person(800000001, 'علی', 'fa'),
  bea: person(800000002, 'Béa', 'fr'),
  ivan: person(800000003, 'Иван', 'ru'),
  dan: person(800000004, 'Dan <b>'),
  eve: person(800000005, 'Eve'),
};
const join = (u, ...chans) => { for (const c of chans) mock.state.channels.get(c).members.add(u.id); };

let seq = 1;
let msgId = 1;
async function run(handler, payload) {
  const start = mock.state.calls.length;
  const r = await handler(payload, { update: { update_id: seq++ } });
  assert.ok(r && Array.isArray(r.trace), 'no trace');
  assert.equal(r.error, undefined, `handler error: ${r.error}`);
  const calls = mock.state.calls.slice(start).filter((c) => !isHub(c));
  assert.deepEqual(r.trace.map((e) => e.m), calls.map((c) => c.method), 'trace differs from calls');
  return calls;
}
async function dm(u, text, extra = {}) {
  mock.state.started.add(u.id);
  const id = msgId++;
  mock.userMessage(u.id, id, { text, plain: text });
  return run(H.message, { message_id: id, from: u, chat: { id: u.id, type: 'private' }, date: 0, text, ...extra });
}
async function press(u, data, msg) {
  const calls = await run(H.callback_query, { id: `cb${seq++}`, from: u, chat_instance: 'x', data, message: mock.messageObject(u.id, msg) });
  const answers = calls.filter((c) => c.method === 'answerCallbackQuery');
  assert.equal(answers.length, 1, `answered ${answers.length} times: ${data}`);
  return { calls, toast: answers[0].params.text || '' };
}
/** Calls an endpoint as user `u` (optionally from chat `chat`). { result } or { code, params }. */
async function api(name, u, input = {}, chat) {
  try {
    return { result: await E[name](input, { initData: { user: u, ...(chat ? { chat_instance: chat, chat_type: 'group' } : {}), auth_date: 1 } }) };
  } catch (e) {
    if (e && e.parameters) return { code: e.parameters.code, params: e.parameters };
    throw e;
  }
}
const ok = (r) => {
  assert.equal(r.code, undefined, `endpoint refused: ${r.code}`);
  return r.result;
};
const sent = (calls, m = 'sendMessage') => calls.filter((c) => c.method === m);
/** The button of an inline result (by game) / of a message. */
const resultOf = (answer, game) => answer.params.results.find((r) => r.id.split('.')[0] === game);
const urlOf = (answer, game) => resultOf(answer, game).reply_markup.inline_keyboard[0][0].url;
const buttonOf = (call) => call.params.reply_markup.inline_keyboard[0][0];
const row = (q, ...p) => rawDatabase().prepare(q).get(...p);
const stat = (u, g) => row('SELECT * FROM stats WHERE user_id = ? AND game = ?', u.id, g);

const outcome = [];
async function scenario(name, fn) {
  try {
    await fn();
    outcome.push({ ok: true });
    console.log(`✔ ${name}`);
  } catch (err) {
    outcome.push({ ok: false });
    console.log(`✘ ${name}\n   ${String(err.stack || err).split('\n').slice(0, 7).join('\n   ')}`);
  }
}

// ---------- forced join, languages ----------

await scenario('first /start: language from language_code; the join screen lists the missing channels; the owner is warned about the broken one', async () => {
  const calls = await dm(U.bea, '/start');
  const [msg] = sent(calls);
  assert.match(msg.params.text, /Rejoignez nos chaînes/);
  const urls = msg.params.reply_markup.inline_keyboard.flat().map((b) => b.url || b.callback_data);
  assert.deepEqual(urls, ['https://t.me/HIDE_i_SEEK', 'https://t.me/Nepenthw_ir', 'jc']); // the broken channel is skipped
  assert.equal(row('SELECT lang FROM users WHERE user_id = ?', U.bea.id).lang, 'fr');
  assert.equal(sent(calls).filter((c) => c.params.chat_id === OWNER).length, 0, 'the owner has not started the bot yet');
  await dm(U.owner, '/start'); // owner: exempt, gets the welcome
  rawDatabase().prepare('UPDATE channels SET warned_at = 0').run();
  const again = await dm(U.bea, '/start');
  const warn = sent(again).filter((c) => c.params.chat_id === OWNER);
  assert.equal(warn.length, 1);
  assert.match(warn[0].params.text, /Wanger|wangerBots/);
  assert.equal(sent(await dm(U.bea, '/start')).filter((c) => c.params.chat_id === OWNER).length, 0, 'warned once per interval');
});

await scenario('"I\'ve joined": still missing → alert; joined → welcome with Play, friends and language buttons; cached afterwards', async () => {
  const s = sent(await dm(U.bea, '/start'))[0];
  const m1 = await press(U.bea, 'jc', s.result.result.message_id);
  assert.match(m1.toast, /pas encore/);
  join(U.bea, -1001, -1002);
  const m2 = await press(U.bea, 'jc', s.result.result.message_id);
  assert.match(m2.toast, /Merci/);
  const welcome = mock.get(U.bea.id, s.result.result.message_id);
  assert.match(welcome.plain, /Bienvenue/);
  const kb = welcome.markup.inline_keyboard.flat();
  assert.ok(APP_URL ? kb.some((b) => b.web_app && b.web_app.url === APP_URL) : kb.some((b) => b.url === 'https://t.me/game_test_bot'), 'Play opens the Mini App');
  assert.ok(kb.some((b) => b.switch_inline_query === ''));
  const checks = (await dm(U.bea, '/start')).filter((c) => c.method === 'getChatMember');
  assert.equal(checks.length, 0, 'membership is cached');
  tick(9 * 60);
  assert.ok((await dm(U.bea, '/start')).some((c) => c.method === 'getChatMember'), 'checked again after the cache expires');
});

await scenario('/language: switching to Persian changes the bot text', async () => {
  join(U.ivan, -1001, -1002);
  const s = sent(await dm(U.ivan, '/language'))[0];
  assert.equal(s.params.reply_markup.inline_keyboard.flat().length, 4);
  const p = await press(U.ivan, 'lg:fa', s.result.result.message_id);
  assert.match(p.toast, /فارسی/);
  assert.match(mock.get(U.ivan.id, s.result.result.message_id).plain, /خوش آمدی/);
  assert.equal(row('SELECT lang, lang_set FROM users WHERE user_id = ?', U.ivan.id).lang_set, 1);
  const b = ok(await api('setLanguage', U.ivan, { lang: 'ru' }));
  assert.equal(b.lang, 'ru');
  assert.equal((await api('setLanguage', U.ivan, { lang: 'de' })).code, 'BAD_LANG');
});

await scenario('endpoints refuse users who haven\'t joined (with the channels to join); boot reports it', async () => {
  const r = await api('profile', U.eve);
  assert.equal(r.code, 'NOT_JOINED');
  assert.equal(r.params.channels.length, 2);
  const b = ok(await api('boot', U.eve));
  assert.equal(b.join.ok, false);
  assert.equal(b.me.lang, 'en');
  join(U.eve, -1001, -1002);
  assert.equal(ok(await api('checkJoin', U.eve)).ok, true);
  assert.ok(ok(await api('profile', U.eve)).games);
});

// ---------- inline mode ----------

let inlineTtt;
let tttRoom;
await scenario('inline: not joined → no games, a button to the bot; joined → every game with a valid link button', async () => {
  const no = await run(H.inline_query, { id: 'q1', from: U.dan, query: '', offset: '' });
  const a = no.find((c) => c.method === 'answerInlineQuery');
  assert.deepEqual(a.params.results, []);
  assert.equal(a.params.button.start_parameter, 'join');
  join(U.dan, -1001, -1002);
  join(U.ali, -1001, -1002);
  const ask = async (id, query, offset) => (await run(H.inline_query, { id, from: U.ali, query, offset })).find((c) => c.method === 'answerInlineQuery');
  const offered = [];
  for (let offset = '', i = 0; i < 9; i += 1) {
    const page = await ask(`q2p${i}`, '', offset);
    assert.ok(page.result.ok, JSON.stringify(page.result));
    offered.push(...page.params.results.map((r) => r.id.split('.')[0]));
    offset = page.params.next_offset;
    if (!offset) break;
  }
  assert.deepEqual(offered.slice().sort(), GAMES.slice().sort(), 'every game is offered, page by page');
  assert.deepEqual((await ask('q2s', 'Шахматы', '')).params.results.map((r) => r.id.split('.')[0]), ['chess'], 'found by its name in any language');
  const yes = await ask('q2', '', '');
  assert.match(resultOf(yes, 'ttt').title, /دوز/);
  if (APP_URL) assert.equal(resultOf(yes, 'bg').thumbnail_url, `${APP_URL}thumbs/bg.png`);
  const url = urlOf(yes, 'ttt');
  const m = /^https:\/\/t\.me\/game_test_bot\?start=t_([A-Za-z0-9]{12})$/.exec(url);
  assert.ok(m, url);
  tttRoom = m[1];
  assert.equal(urlOf(yes, 'codeword'), 'https://t.me/game_test_bot?start=c');
  inlineTtt = mock.chooseInline('q2', `ttt.${tttRoom}`);
  await run(H.chosen_inline_result, { result_id: `ttt.${tttRoom}`, from: U.ali, query: '', inline_message_id: inlineTtt });
  const r = row('SELECT * FROM rooms WHERE id = ?', tttRoom);
  assert.equal(r.inline_id, inlineTtt);
  assert.equal(r.creator, U.ali.id);
  assert.equal(r.lang, 'fa');
});

// ---------- tic-tac-toe ----------

await scenario('tic-tac-toe: two players join from the link, turns are enforced, the win is recorded and the inline message shows it', async () => {
  const a = ok(await api('joinRoom', U.ali, { room: tttRoom, game: 'ttt' }, 'chatA'));
  assert.equal(a.status, 'waiting');
  assert.equal(a.you, 0);
  const b = ok(await api('joinRoom', U.dan, { room: tttRoom, game: 'ttt' }, 'chatA'));
  assert.equal(b.status, 'playing');
  assert.equal(b.you, 1);
  assert.match(mock.getInline(inlineTtt).plain, /در حال بازی/);
  const c = ok(await api('joinRoom', U.eve, { room: tttRoom, game: 'ttt' }, 'chatA'));
  assert.equal(c.you, -1, 'a third person watches');
  assert.deepEqual(await api('getState', U.ali, { room: tttRoom, since: b.ver }), { result: { same: true, ver: b.ver, eyes: 1 } }, 'and the players see that someone does');
  assert.equal((await api('move', U.dan, { room: tttRoom, ver: b.ver, action: { type: 'mark', cell: 0 } })).code, 'NOT_YOUR_TURN');
  let v = b.ver;
  for (const [u, cell] of [[U.ali, 0], [U.dan, 3], [U.ali, 1], [U.dan, 4]]) v = ok(await api('move', u, { room: tttRoom, ver: v, action: { type: 'mark', cell } })).ver;
  assert.equal((await api('move', U.ali, { room: tttRoom, ver: v - 1, action: { type: 'mark', cell: 2 } })).code, 'STALE');
  const end = ok(await api('move', U.ali, { room: tttRoom, ver: v, action: { type: 'mark', cell: 2 } }));
  assert.equal(end.status, 'finished');
  assert.deepEqual(end.result.winners, [0]);
  assert.deepEqual([stat(U.ali, 'ttt').wins, stat(U.ali, 'ttt').score, stat(U.dan, 'ttt').losses], [1, 3, 1]);
  assert.equal(row('SELECT score FROM chat_stats WHERE chat = ? AND user_id = ?', 'chatA', U.ali.id).score, 3);
  const inline = mock.getInline(inlineTtt);
  assert.match(inline.plain, /علی برد/);
  assert.match(inline.markup.inline_keyboard[0][0].url, new RegExp(`start=t_${tttRoom}$`));
  const r1 = ok(await api('roomAction', U.dan, { room: tttRoom, action: 'rematch' }));
  assert.equal(r1.status, 'finished');
  assert.deepEqual([r1.rematch.votes, r1.rematch.needed], [1, 2]);
  const r2 = ok(await api('roomAction', U.ali, { room: tttRoom, action: 'rematch' }));
  assert.equal(r2.status, 'playing');
  assert.equal(r2.state.turn, 1, 'the rematch is opened by the other player');
  assert.deepEqual(r2.state.score, [1, 0, 0]);
});

await scenario('turn timers: a timeout plays for the player; three in a row forfeit the game', async () => {
  let s = ok(await api('getState', U.ali, { room: tttRoom }));
  assert.ok(s.left > 40);
  assert.equal(s.state.turn, 1, "Dan's turn, and Dan has gone quiet");
  for (let round = 1; round <= 3 && s.status === 'playing'; round += 1) {
    tick(48);
    s = ok(await api('getState', U.ali, { room: tttRoom }));
    if (round < 3 && s.status === 'playing') {
      assert.equal(s.state.b.replace(/\./g, '').length, 2 * round - 1, 'one mark was made for the late player');
      s = ok(await api('move', U.ali, { room: tttRoom, ver: s.ver, action: { type: 'mark', cell: s.state.b.indexOf('.') } }));
    }
  }
  assert.equal(s.status, 'finished');
  if (s.result.forfeit !== undefined) {
    assert.equal(s.result.forfeit, 1);
    assert.deepEqual(s.result.winners, [0]);
  }
  assert.equal(JSON.parse(row('SELECT meta FROM rooms WHERE id = ?', tttRoom).meta).timeouts[0], 0, 'Ali, who played in time, has no timeouts');
});

await scenario('invitation, the way people use it: the inviter only sends it, the friend opens it first — the inviter is already seated, is messaged, and the game starts when they open it', async () => {
  await dm(U.bea, '/start'); // the inviter has a private chat with the bot
  const q = (await run(H.inline_query, { id: 'q-inv', from: U.bea, query: '', offset: '' })).find((c) => c.method === 'answerInlineQuery');
  const url = urlOf(q, 'ttt');
  const room = /start=t_([A-Za-z0-9]{12})$/.exec(url)[1];
  const reserved = row('SELECT * FROM rooms WHERE id = ?', room);
  assert.ok(reserved, 'the room exists as soon as the invitation is offered (no inline feedback needed)');
  assert.deepEqual(JSON.parse(reserved.seats)[0], { id: U.bea.id, name: 'Béa', here: false, at: Math.floor(clock / 1000) });
  // Bea sends it and does NOT tap it. Ivan taps it:
  const before = mock.state.calls.length;
  const f = ok(await api('joinRoom', U.ivan, { room, game: 'ttt' }, 'chatI'));
  assert.equal(f.status, 'waiting');
  assert.equal(f.you, 1);
  assert.deepEqual(f.seats.map((x) => x && x.here), [false, true]);
  const ping = mock.state.calls.slice(before).filter((c) => c.method === 'sendMessage' && c.params.chat_id === U.bea.id);
  assert.equal(ping.length, 1, 'the inviter is told someone is waiting');
  assert.match(ping[0].params.text, /Иван/);
  assert.match(ping[0].params.text, /vous attend/);
  assert.deepEqual(buttonOf(ping[0]).web_app, { url: `${APP_URL}?sp=t_${room}` }, 'a button that opens the room directly');
  const again = mock.state.calls.length;
  ok(await api('joinRoom', U.ivan, { room, game: 'ttt' }, 'chatI'));
  assert.equal(mock.state.calls.slice(again).filter((c) => c.method === 'sendMessage' && !isHub(c)).length, 0, 'told once');
  const g = ok(await api('joinRoom', U.bea, { room, game: 'ttt' }, 'chatI'));
  assert.equal(g.status, 'playing');
  assert.equal(g.you, 0);
  assert.equal(ok(await api('getState', U.ivan, { room })).status, 'playing');
});

await scenario('zero setup (no Main Mini App): the invitation link lands in the bot chat, /start <payload> answers with a button that opens that room; both players end up playing', async () => {
  assert.equal(mock.bot.has_main_web_app, undefined, 'this bot has no Main Mini App, like the real one');
  await dm(U.ali, '/start'); // the inviter has started the bot, so it can message them
  const q = (await run(H.inline_query, { id: 'q-zero', from: U.ali, query: '', offset: '' })).find((c) => c.method === 'answerInlineQuery');
  const url = urlOf(q, 'bg');
  const payload = /^https:\/\/t\.me\/game_test_bot\?start=(b_[A-Za-z0-9]{12})$/.exec(url)[1];
  // Dan taps the button: Telegram opens the bot chat and sends /start <payload>
  const s = sent(await dm(U.dan, `/start ${payload}`));
  assert.equal(s.length, 1);
  assert.match(s[0].params.text, /علی<\/b> invited you to play <b>Backgammon/);
  assert.deepEqual(buttonOf(s[0]).web_app, { url: `${APP_URL}?sp=${payload}` });
  // Dan opens the Mini App from that button: the room is the one in the link, the inviter is seated
  const room = payload.slice(2);
  const before = mock.state.calls.length;
  const d = ok(await api('joinRoom', U.dan, { room, game: 'bg' }));
  assert.deepEqual([d.status, d.you, d.seats[0].name, d.seats[0].here], ['waiting', 1, 'علی', false]);
  const ping = mock.state.calls.slice(before).find((c) => c.method === 'sendMessage' && c.params.chat_id === U.ali.id);
  assert.match(ping.params.text, /منتظر توست/);
  assert.deepEqual(buttonOf(ping).web_app, { url: `${APP_URL}?sp=${payload}` });
  const a = ok(await api('joinRoom', U.ali, { room, game: 'bg' }));
  assert.equal(a.status, 'playing');
  assert.equal(ok(await api('getState', U.dan, { room })).status, 'playing');
  // a solo game's link works the same way
  const solo = sent(await dm(U.dan, '/start c'));
  assert.deepEqual(buttonOf(solo[0]).web_app, { url: `${APP_URL}?sp=c` });
  assert.match(sent(await dm(U.dan, '/start nonsense'))[0].params.text, /Welcome/, 'an unknown payload is a plain /start');
});

await scenario('an invited user who hasn\'t joined the channels: the join screen keeps the invitation, and "I\'ve joined" leads to the room', async () => {
  const newbie = person(800000009, 'Zed');
  const s = sent(await dm(newbie, '/start t_AbCdEfGh1234'))[0];
  assert.match(s.params.text, /Join our channels/);
  const kb = s.params.reply_markup.inline_keyboard.flat();
  assert.equal(kb[kb.length - 1].callback_data, 'jc:t_AbCdEfGh1234');
  join(newbie, ...[...mock.state.channels.keys()]);
  await press(newbie, 'jc:t_AbCdEfGh1234', s.result.result.message_id);
  const opened = mock.get(newbie.id, s.result.result.message_id);
  assert.match(opened.plain, /Tic-tac-toe/);
  assert.deepEqual(opened.markup.inline_keyboard[0][0].web_app, { url: `${APP_URL}?sp=t_AbCdEfGh1234` });
});

await scenario('the bot sets itself up (menu button, commands) once; when a Main Mini App appears, links switch to the one-tap form', async () => {
  assert.equal(mock.state.menuButtons.get('default').web_app.url, APP_URL);
  assert.deepEqual([...mock.state.commands.keys()].sort(), ['default', 'fa', 'fr', 'ru']);
  assert.equal(mock.state.calls.filter((c) => c.method === 'setMyCommands').length, 4, 'only once');
  assert.equal(mock.state.menuButtons.get(U.bea.id).text, 'Jouer', 'the menu button in a user\'s chat is in their language');
  mock.bot.has_main_web_app = true;
  tick(601);
  const q = (await run(H.inline_query, { id: 'q-main', from: U.ali, query: '', offset: '' })).find((c) => c.method === 'answerInlineQuery');
  assert.match(urlOf(q, 'ttt'), /^https:\/\/t\.me\/game_test_bot\?startapp=t_[A-Za-z0-9]{12}$/);
  delete mock.bot.has_main_web_app;
  tick(601);
  const back = (await run(H.inline_query, { id: 'q-main2', from: U.ali, query: '', offset: '' })).find((c) => c.method === 'answerInlineQuery');
  assert.match(urlOf(back, 'ttt'), /\?start=t_/);
});

await scenario('"Invite friends" in the lobby: the invitation card is prepared for Telegram\'s share dialog, with the room\'s link', async () => {
  const r = ok(await api('createRoom', U.dan, { game: 'bg' }));
  const p = ok(await api('prepareInvite', U.dan, { room: r.id }));
  assert.match(p.id, /^prep\d+$/);
  assert.equal(p.link, `https://t.me/game_test_bot?start=b_${r.id}`);
  assert.match(p.text, /Backgammon/);
  const prepared = mock.state.prepared.find((x) => x.id === p.id);
  assert.equal(prepared.user, U.dan.id);
  assert.equal(prepared.result.reply_markup.inline_keyboard[0][0].url, p.link);
  assert.match(prepared.result.input_message_content.message_text, /Dan &lt;b&gt;/, 'the name is escaped in the card');
  assert.equal((await api('prepareInvite', U.dan, { room: 'NoSuchRoom12' })).code, 'NO_ROOM');
});

await scenario('a reservation nobody opens is released after 3 minutes; lobby actions pass to the player who is there', async () => {
  const q = (await run(H.inline_query, { id: 'q-inv2', from: U.bea, query: '', offset: '' })).find((c) => c.method === 'answerInlineQuery');
  const hokmRoom = /start=h_([A-Za-z0-9]{12})$/.exec(urlOf(q, 'hokm'))[1];
  const a = ok(await api('joinRoom', U.ivan, { room: hokmRoom, game: 'hokm' }));
  assert.equal(a.you, 1);
  assert.equal(a.creator, true, 'the inviter is away, so the friend runs the lobby');
  tick(181);
  const b = ok(await api('joinRoom', U.dan, { room: hokmRoom, game: 'hokm' }));
  assert.equal(b.seats[0] && b.seats[0].me, true, 'the stale reservation was released and taken');
  const s = ok(await api('roomAction', U.ivan, { room: hokmRoom, action: 'bots' }));
  assert.equal(s.status, 'playing');
  assert.deepEqual(s.seats.map((x) => !!(x && x.bot)), [false, false, true, true]);
});

// ---------- backgammon ----------

await scenario('backgammon: match length chosen by the creator, server dice, legal turns only, illegal ones refused', async () => {
  const a = ok(await api('createRoom', U.bea, { game: 'bg' }, 'chatB'));
  assert.equal(a.status, 'waiting');
  assert.equal((await api('roomAction', U.ivan, { room: a.id, action: 'opts', target: 5 })).code, 'NOT_CREATOR');
  ok(await api('roomAction', U.bea, { room: a.id, action: 'opts', target: 5 }));
  assert.equal((await api('roomAction', U.bea, { room: a.id, action: 'opts', target: 7 })).code, 'BAD_OPTS');
  let s = ok(await api('joinRoom', U.ivan, { room: a.id, game: 'bg' }, 'chatB'));
  assert.equal(s.status, 'playing');
  assert.equal(s.state.target, 5);
  assert.equal(s.state.phase, 'move');
  const players = [U.bea, U.ivan];
  for (let turn = 0; turn < 12; turn += 1) {
    const u = players[s.state.turn];
    if (s.state.phase === 'roll') {
      assert.equal((await api('move', players[1 - s.state.turn], { room: a.id, ver: s.ver, action: { type: 'roll' } })).code, 'NOT_YOUR_TURN');
      s = ok(await api('move', u, { room: a.id, ver: s.ver, action: { type: 'roll' } }));
      continue;
    }
    const need = bgRules.movesRequired(s.state);
    if (turn === 0) {
      assert.equal((await api('move', u, { room: a.id, ver: s.ver, action: { type: 'move', moves: [{ f: 1, t: 'off', d: 6 }] } })).code, 'ILLEGAL_MOVE');
    }
    const moves = [];
    let st = s.state;
    for (let i = 0; i < need; i += 1) {
      const opts = bgRules.nextMoves(st, []);
      moves.push(opts[0]);
      st = bgRules.applyMove(st, opts[0]);
    }
    s = ok(await api('move', u, { room: a.id, ver: s.ver, action: { type: 'move', moves } }));
    assert.equal(s.state.dice.length, 0);
  }
  assert.ok(s.state.log.some((e) => e.type === 'roll'));
});

// ---------- hokm ----------

await scenario('practice against bots, chosen before the game: it starts at once, without a lobby, in every game', async () => {
  for (const game of ROOM_GAMES) {
    const r = ok(await api('createRoom', U.ali, { game, bots: true }));
    assert.equal(r.status, 'playing', game);
    assert.ok(r.seats.filter(Boolean).every((s) => s.me || s.bot), game);
    ok(await api('roomAction', U.ali, { room: r.id, action: 'leave' }));
  }
  assert.equal(ok(await api('createRoom', U.ali, { game: 'chess', bots: true, match: true })).status, 'waiting', 'not while looking for people');
});

await scenario('hokm: bots only after the wait, by the creator; hands are hidden; follow suit is enforced; a full match is recorded', async () => {
  const a = ok(await api('createRoom', U.ali, { game: 'hokm' }));
  ok(await api('joinRoom', U.dan, { room: a.id, game: 'hokm' }));
  assert.equal((await api('roomAction', U.ali, { room: a.id, action: 'bots' })).code, 'TOO_EARLY');
  assert.ok(ok(await api('getState', U.ali, { room: a.id })).botsIn > 0);
  ok(await api('roomAction', U.dan, { room: a.id, action: 'seat', seat: 3 })); // Dan picks another seat, still on the other team
  tick(61);
  assert.equal((await api('roomAction', U.dan, { room: a.id, action: 'bots' })).code, 'NOT_CREATOR');
  let s = ok(await api('roomAction', U.ali, { room: a.id, action: 'bots' }));
  assert.equal(s.status, 'playing');
  assert.deepEqual(s.seats.map((x) => !!(x && x.bot)), [false, true, true, false]);
  const spect = ok(await api('getState', U.eve, { room: a.id }));
  assert.ok(spect.state.hands.every((h) => h.length === 0), 'a spectator sees no hand');
  assert.equal(s.state.hands.filter((h) => h.length).length, 1, 'only your own hand');
  const users = { 0: U.ali, 3: U.dan }; // a human in each team: the match counts
  let followChecked = false;
  for (let i = 0; i < 2000 && s.status === 'playing'; i += 1) {
    const seat = s.state.turn;
    const u = users[seat];
    const mine = ok(await api('getState', u, { room: a.id }));
    if (mine.status !== 'playing') { s = mine; break; }
    const full = JSON.parse(row('SELECT state FROM rooms WHERE id = ?', a.id).state);
    if (!followChecked && full.phase === 'play' && full.trick.length) {
      const led = full.trick[0].card[0];
      const hand = full.hands[seat];
      const off = hand.find((c) => c[0] !== led);
      if (off && hand.some((c) => c[0] === led)) {
        assert.equal((await api('move', u, { room: a.id, ver: mine.ver, action: { type: 'play', card: off } })).code, 'MUST_FOLLOW_SUIT');
        followChecked = true;
      }
    }
    s = ok(await api('move', u, { room: a.id, ver: mine.ver, action: hokmRules.auto(full, seat) }));
  }
  assert.equal(s.status, 'finished');
  assert.ok(followChecked, 'a follow-suit refusal was exercised');
  const winners = s.result.winners;
  assert.equal(stat(U.ali, 'hokm').played, 1);
  assert.equal(stat(U.ali, 'hokm').wins, winners.includes(0) ? 1 : 0);
  assert.equal(stat(U.dan, 'hokm').wins, winners.includes(3) ? 1 : 0);
});

await scenario('play with a bot: any game starts at once against a bot; it is practice — no stats, no points', async () => {
  const before = stat(U.eve, 'ttt');
  const r = ok(await api('createRoom', U.eve, { game: 'ttt' }));
  let s = ok(await api('roomAction', U.eve, { room: r.id, action: 'bots' }));
  assert.equal(s.status, 'playing');
  assert.deepEqual(s.seats.map((x) => x.bot), [false, true]);
  for (let i = 0; i < 6 && s.status === 'playing'; i += 1) {
    assert.equal(s.state.turn, 0, 'the bot has already answered');
    s = ok(await api('move', U.eve, { room: r.id, ver: s.ver, action: { type: 'mark', cell: s.state.b.indexOf('.') } }));
  }
  assert.equal(s.status, 'finished');
  assert.deepEqual(stat(U.eve, 'ttt'), before, 'nothing recorded against a bot');
  assert.ok(row("SELECT n FROM counters WHERE key = 'played_ttt'").n >= 1, 'the game is still counted for the owner\'s stats');
  const again = ok(await api('roomAction', U.eve, { room: r.id, action: 'rematch' }));
  assert.equal(again.status, 'playing', 'a rematch needs only the human');
  const bg = ok(await api('createRoom', U.eve, { game: 'bg' }));
  const b = ok(await api('roomAction', U.eve, { room: bg.id, action: 'bots' }));
  assert.equal(b.status, 'playing');
  assert.equal(b.state.turn, 0, 'whoever won the opening roll, it is the human\'s turn again (the bot has played)');
});

// ---------- size, voice, looking for players ----------

await scenario('a room for friends: size and voice; seats are limited; voice is fixed once somebody came', async () => {
  for (const bad of [{ size: 5 }, { size: 1 }, { size: '3' }]) assert.equal((await api('createRoom', U.eve, { game: 'ludo', ...bad })).code, 'BAD_OPTS');
  const r = ok(await api('createRoom', U.eve, { game: 'hokm', size: 3, voice: true }));
  assert.deepEqual([r.slots, r.opts], [[0, 1, 2], { size: 3, voice: true }]);
  let s = ok(await api('roomAction', U.eve, { room: r.id, action: 'opts', voice: false }));
  assert.ok(!s.opts.voice);
  s = ok(await api('roomAction', U.eve, { room: r.id, action: 'opts', voice: true }));
  ok(await api('joinRoom', U.dan, { room: r.id, game: 'hokm' }));
  assert.equal((await api('roomAction', U.eve, { room: r.id, action: 'opts', voice: false })).code, 'VOICE_FIXED');
  assert.ok((await api('roomAction', U.dan, { room: r.id, action: 'opts', size: 2 })).code, 'only the leader');
  s = ok(await api('joinRoom', U.bea, { room: r.id, game: 'hokm' }));
  assert.equal(s.status, 'playing');
  assert.deepEqual(s.state.active, [0, 1, 2]);
  assert.equal((await api('roomAction', U.eve, { room: r.id, action: 'opts', voice: false })).code !== undefined, true, 'never during the game');
  assert.equal(ok(await api('getState', U.eve, { room: r.id, since: -1 })).opts.voice, true);
});

await scenario('looking for players: only the same size and voice meet, the game starts by itself and counts', async () => {
  const find = async (u, o) => ok(await api('createRoom', u, { game: 'ttt', match: true, ...o }));
  const a = await find(U.eve, { voice: false });
  const b = await find(U.dan, { voice: true });
  assert.notEqual(a.id, b.id, 'voice off and voice on never meet');
  const ludo2 = await api('createRoom', U.ivan, { game: 'ludo', size: 2, match: true });
  const ludo3 = await api('createRoom', U.bea, { game: 'ludo', size: 3, match: true });
  if (ludo2.result && ludo3.result) assert.notEqual(ludo2.result.id, ludo3.result.id);
  assert.equal((await api('roomAction', U.eve, { room: a.id, action: 'bots' })).code !== undefined, true);
  const c = await find(U.ali, { voice: false });
  assert.equal(c.id, a.id);
  assert.equal(c.status, 'playing');
  assert.deepEqual(c.seats.map((x) => x.bot), [false, false]);
  const d = await find(U.bea, { voice: true });
  assert.equal(d.id, b.id);
});

await scenario('looking for players: two who open a room at the same moment still meet; who is gone loses the seat', async () => {
  const a = ok(await api('createRoom', U.eve, { game: 'four', match: true }));
  tick(1);
  const raw = rawDatabase();
  /* as if Dan had looked before Eve's room was there */
  raw.prepare("UPDATE rooms SET status = 'hidden' WHERE id = ?").run(a.id);
  const b = ok(await api('createRoom', U.dan, { game: 'four', match: true }));
  raw.prepare("UPDATE rooms SET status = 'waiting' WHERE id = ?").run(a.id);
  assert.notEqual(a.id, b.id);
  assert.equal(ok(await api('getState', U.dan, { room: b.id, since: -1 })).moved, a.id);
  const s = ok(await api('getState', U.dan, { room: a.id, since: -1 }));
  assert.equal(s.status, 'playing');
  assert.ok(s.you >= 0);
  const g = ok(await api('createRoom', U.eve, { game: 'snakes', size: 3, match: true }));
  tick(2);
  assert.equal(ok(await api('createRoom', U.dan, { game: 'snakes', size: 3, match: true })).id, g.id);
  for (let i = 0; i < 5; i += 1) { tick(4); ok(await api('getState', U.dan, { room: g.id, since: -1 })); }
  const left = ok(await api('getState', U.dan, { room: g.id, since: -1 }));
  assert.equal(left.seats.filter((x) => x && x.name === 'Eve').length, 0);
});

await scenario('looking for players: when nobody comes, computer players with ordinary names fill in; no points', async () => {
  const before = stat(U.eve, 'four') || null;
  const r = ok(await api('createRoom', U.eve, { game: 'four', match: true }));
  let s = r;
  for (let i = 0; i < 40 && s.status === 'waiting'; i += 1) { tick(1); s = ok(await api('getState', U.eve, { room: r.id, since: -1 })); }
  assert.equal(s.status, 'playing');
  const other = s.seats[1 - s.you];
  assert.ok(other.name.length > 1 && !other.bot, 'shown like anyone');
  let waited = false;
  for (let i = 0; i < 300 && s.status === 'playing'; i += 1) {
    if (s.state.turn === s.you) {
      const a = (await import('../tgcloud/lib/rooms.js')).MODS.four.auto(s.state, s.you, Math.random);
      s = ok(await api('move', U.eve, { room: r.id, ver: s.ver, action: a }));
      if (s.status === 'playing' && s.state.turn !== s.you) waited = true;
    } else { tick(1); s = ok(await api('getState', U.eve, { room: r.id, since: -1 })); }
  }
  assert.equal(s.status, 'finished');
  assert.ok(waited, 'it takes a moment to think');
  assert.equal(s.practice, true, 'the result sheet says so');
  assert.deepEqual(stat(U.eve, 'four') || null, before, 'nothing recorded');
});

await scenario('voice: only people in a running voice room pass messages, each to the right seat', async () => {
  const r = ok(await api('createRoom', U.eve, { game: 'ttt', voice: true }));
  assert.equal((await api('chat', U.eve, { room: r.id, signal: { to: -1, body: 'x' } })).code, 'NO_VOICE', 'not before the game');
  ok(await api('joinRoom', U.dan, { room: r.id, game: 'ttt' }));
  const talk = ok(await api('getState', U.dan, { room: r.id, since: -1 })).talk;
  assert.ok(Number.isInteger(talk.sig) && talk.ice.length);
  const say = (u, to, body) => api('chat', u, { room: r.id, signal: { to, body } });
  ok(await say(U.eve, -1, 'hi'));
  ok(await say(U.eve, 1, 'offer'));
  const got = ok(await api('getState', U.dan, { room: r.id, since: -1, sig: talk.sig })).signals;
  assert.deepEqual(got.map((x) => [x.from, x.body]), [[0, 'hi'], [0, 'offer']]);
  assert.deepEqual(ok(await api('getState', U.eve, { room: r.id, since: -1, sig: talk.sig })).signals, [], 'not one\'s own');
  const outsider = ok(await api('getState', U.bea, { room: r.id, since: -1, sig: 0 }));
  assert.ok(!outsider.signals && !outsider.talk);
  assert.equal((await say(U.bea, -1, 'x')).code, 'NOT_SEATED');
  assert.equal((await say(U.eve, 0, 'x')).code, 'BAD_ACTION');
  assert.equal((await say(U.eve, 1, 'x'.repeat(13000))).code, 'BAD_ACTION');
  let code;
  for (let i = 0; i < 45 && !code; i += 1) code = (await say(U.eve, 1, 'x')).code;
  assert.equal(code, 'SLOW_DOWN');
  const quiet = ok(await api('createRoom', U.eve, { game: 'ttt' }));
  ok(await api('joinRoom', U.dan, { room: quiet.id, game: 'ttt' }));
  assert.ok(!ok(await api('getState', U.eve, { room: quiet.id, since: -1, sig: 0 })).signals);
  assert.equal((await api('chat', U.eve, { room: quiet.id, signal: { to: 1, body: 'x' } })).code, 'NO_VOICE');
});

// ---------- the newer games ----------

const sq = (name) => (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

await scenario('chess: two players, illegal moves refused, checkmate ends the game and counts', async () => {
  const r = ok(await api('createRoom', U.ali, { game: 'chess' }));
  let s = ok(await api('joinRoom', U.bea, { room: r.id, game: 'chess' }));
  assert.equal(s.status, 'playing');
  assert.equal(s.turnSec, 180);
  const mv = async (u, m) => api('move', u, { room: r.id, ver: s.ver, action: { type: 'move', from: sq(m.slice(0, 2)), to: sq(m.slice(2, 4)) } });
  assert.equal((await mv(U.bea, 'e7e5')).code, 'NOT_YOUR_TURN');
  assert.equal((await mv(U.ali, 'e2e5')).code, 'ILLEGAL_MOVE');
  for (const [u, m] of [[U.ali, 'f2f3'], [U.bea, 'e7e5'], [U.ali, 'g2g4'], [U.bea, 'd8h4']]) s = ok(await mv(u, m));
  assert.equal(s.status, 'finished');
  assert.equal(s.state.result, 'mate');
  assert.deepEqual(s.result.winners, [1]);
  assert.deepEqual([stat(U.bea, 'chess').wins, stat(U.bea, 'chess').score, stat(U.ali, 'chess').losses], [1, 3, 1]);
});

await scenario('ludo: starts with two of four seats, the server rolls, a player who leaves is replaced by a bot and the game goes on to a winner', async () => {
  const r = ok(await api('createRoom', U.ali, { game: 'ludo' }));
  assert.equal(r.canStart, false);
  assert.equal((await api('roomAction', U.ali, { room: r.id, action: 'start' })).code, 'NEED_PLAYERS');
  const j = ok(await api('joinRoom', U.dan, { room: r.id, game: 'ludo' }));
  assert.equal(j.status, 'waiting', 'four seats: it does not start by itself with two');
  assert.equal((await api('roomAction', U.dan, { room: r.id, action: 'start' })).code, 'NOT_CREATOR');
  let s = ok(await api('roomAction', U.ali, { room: r.id, action: 'start' }));
  assert.equal(s.status, 'playing');
  assert.deepEqual(s.state.active, [0, 1]);
  assert.deepEqual(s.seats.map((x) => !!x), [true, true, false, false]);
  const users = { 0: U.ali, 1: U.dan };
  assert.equal((await api('move', users[1 - s.state.turn], { room: r.id, ver: s.ver, action: { type: 'roll' } })).code, 'NOT_YOUR_TURN');
  for (let i = 0; i < 12; i += 1) {
    const full = JSON.parse(row('SELECT state FROM rooms WHERE id = ?', r.id).state);
    s = ok(await api('move', users[full.turn], { room: r.id, ver: s.ver, action: ludoRules.auto(full, full.turn, Math.random) }));
  }
  assert.ok(s.state.log.some((e) => e.type === 'roll'));
  // Dan leaves: a bot takes his seat, the game continues, Ali plays on to the end
  ok(await api('roomAction', U.dan, { room: r.id, action: 'leave' }));
  s = ok(await api('getState', U.ali, { room: r.id }));
  assert.equal(s.status, 'playing');
  assert.deepEqual([s.seats[1].bot, s.seats[1].name], [true, 'Dan <b>']);
  assert.equal(ok(await api('getState', U.dan, { room: r.id })).you, -1);
  for (let i = 0; i < 4000 && s.status === 'playing'; i += 1) {
    const full = JSON.parse(row('SELECT state FROM rooms WHERE id = ?', r.id).state);
    assert.equal(full.turn, 0, 'the bot never keeps the turn');
    s = ok(await api('move', U.ali, { room: r.id, ver: s.ver, action: ludoRules.auto(full, 0, Math.random) }));
  }
  assert.equal(s.status, 'finished');
  assert.equal(stat(U.ali, 'ludo'), undefined, 'the opponent had become a bot: no points');
});

await scenario('rock paper scissors: both choose at once, a choice stays hidden until both are in, and a silent player is played for after the timer', async () => {
  const r = ok(await api('createRoom', U.ali, { game: 'rps' }));
  let s = ok(await api('joinRoom', U.bea, { room: r.id, game: 'rps' }));
  assert.equal(s.status, 'playing');
  const a = ok(await api('move', U.ali, { room: r.id, action: { type: 'pick', pick: 'r' } }));
  assert.deepEqual(a.state.picks, ['r', null]);
  const seenByBea = ok(await api('getState', U.bea, { room: r.id }));
  assert.deepEqual(seenByBea.state.picks, ['?', null]);
  assert.equal(seenByBea.state.turn, 1, 'it is Béa the game waits for');
  assert.equal((await api('move', U.ali, { room: r.id, action: { type: 'pick', pick: 'p' } })).code, 'ALREADY_PICKED');
  s = ok(await api('move', U.bea, { room: r.id, action: { type: 'pick', pick: 's' } }));
  assert.deepEqual([s.state.last.picks, s.state.last.winner, s.state.score], [['r', 's'], 0, [1, 0]]);
  // Béa goes quiet: Ali picks, the timer picks for her
  ok(await api('move', U.ali, { room: r.id, action: { type: 'pick', pick: 'r' } }));
  tick(23);
  s = ok(await api('getState', U.ali, { room: r.id }));
  assert.equal(s.state.round, 3, 'the round was completed for the silent player');
  assert.equal(JSON.parse(row('SELECT meta FROM rooms WHERE id = ?', r.id).meta).timeouts[1], 1);
});

await scenario('reversi and dots & boxes: a full game against the bot through the endpoints', async () => {
  for (const [game, rules] of [['reversi', reversiRules], ['dots', duels.dots]]) {
    const r = ok(await api('createRoom', U.eve, { game }));
    let s = ok(await api('roomAction', U.eve, { room: r.id, action: 'bots' }));
    for (let i = 0; i < 80 && s.status === 'playing'; i += 1) {
      assert.equal(s.state.turn, 0, `${game}: the bot has moved`);
      s = ok(await api('move', U.eve, { room: r.id, ver: s.ver, action: rules.auto(s.state, 0, Math.random) }));
    }
    assert.equal(s.status, 'finished', game);
    assert.ok(s.result.winners.length === 1 || s.result.draw);
  }
  assert.ok(chessRules.legalMoves(chessRules.create()).length === 20);
});

/** What a player's view of a room must never contain (given the full state in the database). */
function assertSecret(game, full, view, seat) {
  if (game === 'domino' || game === 'haft') {
    view.state.hands.forEach((h, i) => { if (i !== seat) assert.equal(h, null, `${game}: another hand is visible`); });
    assert.equal(typeof view.state.stock, 'number', `${game}: the stock is visible`);
  }
  if (game === 'mines') {
    assert.equal(view.state.mines, undefined);
    if (full.w === null) assert.ok(!view.state.open.includes('*'));
  }
  if (game === 'sea' && full.phase !== 'over') {
    const shown = (view.state.fleet[1 - seat] || []).length;
    assert.equal(shown, (full.fleet[1 - seat] || []).filter((x) => x.sunk).length, 'an enemy ship afloat is visible');
  }
}

await scenario('the eight games of the second wave: two people play each to its end through the endpoints; nothing hidden is ever sent; the result counts', async () => {
  const users = { 0: U.ali, 1: U.bea };
  for (const game of ['haft', 'checkers', 'domino', 'sea', 'four', 'mancala', 'yacht', 'mines']) {
    const rules = duels[game] || await import(`../tgcloud/lib/games/${game}.js`);
    const before = [stat(U.ali, game), stat(U.bea, game)].map((x) => (x ? x.played : 0));
    const r = ok(await api('createRoom', U.ali, { game }));
    let s = ok(await api('joinRoom', U.bea, { room: r.id, game }));
    if (s.status === 'waiting') s = ok(await api('roomAction', U.ali, { room: r.id, action: 'start' }));
    assert.equal(s.status, 'playing', game);
    let moves = 0;
    for (; moves < 3000 && s.status === 'playing'; moves += 1) {
      const full = JSON.parse(row('SELECT state FROM rooms WHERE id = ?', r.id).state);
      const seat = rules.turn(full);
      const action = rules.auto(full, seat, Math.random);
      if (moves < 3 && !rules.waiting) assert.equal((await api('move', users[1 - seat], { room: r.id, action })).code, 'NOT_YOUR_TURN', game);
      s = ok(await api('move', users[seat], { room: r.id, action }));
      const now = JSON.parse(row('SELECT state FROM rooms WHERE id = ?', r.id).state);
      if (moves % 5 === 0 || s.status !== 'playing') {
        assertSecret(game, now, s, seat);
        assertSecret(game, now, ok(await api('getState', users[1 - seat], { room: r.id })), 1 - seat);
      }
      assert.ok(JSON.stringify(now).length < 9000, `${game}: the state stays small`);
    }
    assert.equal(s.status, 'finished', `${game} after ${moves} moves`);
    assert.deepEqual([stat(U.ali, game), stat(U.bea, game)].map((x) => x.played), before.map((x) => x + 1), game);
    if (!s.result.draw) assert.equal(stat(users[s.result.winners[0]], game).wins, 1);
    const again = ok(await api('roomAction', U.ali, { room: r.id, action: 'rematch' }));
    assert.equal(again.status, 'finished', 'the rematch waits for the other player');
    assert.equal(ok(await api('roomAction', U.bea, { room: r.id, action: 'rematch' })).status, 'playing', `${game}: rematch`);
  }
  assert.ok(Object.keys(ok(await api('profile', U.ali)).games).length >= 10, 'the profile lists every game played');
});

await scenario('the new games against bots, and a silent player: the timer moves for them', async () => {
  for (const game of ['haft', 'checkers', 'domino', 'sea', 'four', 'mancala', 'yacht', 'mines']) {
    const rules = duels[game] || await import(`../tgcloud/lib/games/${game}.js`);
    const r = ok(await api('createRoom', U.eve, { game }));
    let s = ok(await api('roomAction', U.eve, { room: r.id, action: 'bots' }));
    for (let i = 0; i < 400 && s.status === 'playing'; i += 1) {
      const full = JSON.parse(row('SELECT state FROM rooms WHERE id = ?', r.id).state);
      assert.equal(rules.turn(full), 0, `${game}: it is the human's turn again`);
      if (i === 1) {
        tick(rules.TURN_SEC + 5);
        const t = ok(await api('getState', U.eve, { room: r.id }));
        assert.ok(t.ver > s.ver, `${game}: the timer moved`);
        s = t;
        continue;
      }
      s = ok(await api('move', U.eve, { room: r.id, action: rules.auto(full, 0, Math.random) }));
    }
    assert.equal(s.status, 'finished', game);
    assert.equal(stat(U.eve, game), undefined, `${game}: practice is not recorded`);
  }
});

// ---------- codeword ----------

await scenario('codeword: daily word per language; non-words and short words refused; solving scores; free play gives new words', async () => {
  const st = ok(await api('codeword', U.bea, { action: 'state', mode: 'daily', lang: 'fr' }));
  assert.equal(st.answer, null);
  assert.equal(st.status, 'play');
  assert.equal((await api('codeword', U.bea, { action: 'guess', mode: 'daily', lang: 'fr', word: 'abc' })).code, 'BAD_WORD');
  assert.equal((await api('codeword', U.bea, { action: 'guess', mode: 'daily', lang: 'fr', word: 'zzzzz' })).code, 'NOT_A_WORD');
  const answer = row("SELECT answer FROM codeword WHERE user_id = ? AND mode = 'daily'", U.bea.id).answer;
  const other = ok(await api('codeword', U.ivan, { action: 'state', mode: 'daily', lang: 'fr' }));
  assert.equal(row("SELECT answer FROM codeword WHERE user_id = ? AND mode = 'daily' AND lang = 'fr'", U.ivan.id).answer, answer, 'same daily word');
  assert.equal(other.guesses.length, 0);
  const g1 = ok(await api('codeword', U.bea, { action: 'guess', mode: 'daily', lang: 'fr', word: 'MONDE' }));
  assert.equal(g1.guesses.length, 1);
  assert.ok('exact' in g1.guesses[0] && 'near' in g1.guesses[0]);
  const won = ok(await api('codeword', U.bea, { action: 'guess', mode: 'daily', lang: 'fr', word: answer }));
  assert.equal(won.status, 'won');
  assert.equal(won.answer, answer);
  assert.equal(stat(U.bea, 'codeword').score, 9);
  assert.equal((await api('codeword', U.bea, { action: 'guess', mode: 'daily', lang: 'fr', word: answer })).code, 'GAME_OVER');
  const f1 = ok(await api('codeword', U.bea, { action: 'state', mode: 'free', lang: 'en' }));
  assert.equal(f1.mode, 'free');
  const before = row("SELECT answer FROM codeword WHERE user_id = ? AND mode = 'free'", U.bea.id).answer;
  ok(await api('codeword', U.bea, { action: 'new', mode: 'free', lang: 'en' }));
  const after = row("SELECT answer FROM codeword WHERE user_id = ? AND mode = 'free'", U.bea.id).answer;
  assert.notEqual(before, after);
  const fa = ok(await api('codeword', U.ali, { action: 'state', mode: 'daily', lang: 'fa' }));
  assert.equal(fa.lang, 'fa');
});

// ---------- fusion ----------

await scenario('fusion: the server replays the moves; too fast, tampered or reused runs are refused; the best score is kept', async () => {
  const { run: runId, seed: s } = ok(await api('fusion', U.dan, { action: 'start' }));
  const g = fusionRules.start(s);
  const moves = [];
  while (!g.over) {
    const free = g.board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    const cell = free[moves.length % free.length];
    fusionRules.place(g, cell);
    moves.push(cell);
  }
  assert.equal((await api('fusion', U.dan, { action: 'submit', run: runId, moves })).code, 'TOO_FAST');
  tick(moves.length);
  assert.equal((await api('fusion', U.dan, { action: 'submit', run: runId, moves: moves.concat([0]) })).code, 'ILLEGAL_MOVE');
  const r = ok(await api('fusion', U.dan, { action: 'submit', run: runId, moves }));
  assert.equal(r.score, g.score);
  assert.equal(r.best, g.score);
  assert.equal((await api('fusion', U.dan, { action: 'submit', run: runId, moves })).code, 'NO_RUN');
  assert.equal((await api('fusion', U.ali, { action: 'submit', run: runId, moves })).code, 'NO_RUN', "someone else's run");
  const second = ok(await api('fusion', U.dan, { action: 'start' }));
  tick(10);
  ok(await api('fusion', U.dan, { action: 'submit', run: second.run, moves: [12] }));
  assert.equal(stat(U.dan, 'fusion').score, g.score, 'a lower score keeps the best');
});

await scenario('the other solo games: a run belongs to its game; days later it still counts, once', async () => {
  assert.equal((await api('fusion', U.dan, { action: 'start', game: 'chess' })).code, 'BAD_ACTION');
  for (const game of BEST_GAMES.slice(1)) {
    const { run: runId, seed } = ok(await api('fusion', U.dan, { action: 'start', game }));
    const { g, moves } = playSolo(game, seed, Math.random, game === 'hop' ? 20000 : 1500);
    if (!g.over) continue;
    assert.equal((await api('fusion', U.dan, { action: 'submit', run: runId, moves })).code, 'TOO_FAST', game);
    tick(5 * 86400);
    ok(await api('fusion', U.ali, { action: 'start', game }));
    assert.equal(ok(await api('fusion', U.dan, { action: 'submit', run: runId, moves })).score, g.score, game);
    assert.equal((await api('fusion', U.dan, { action: 'submit', run: runId, moves })).code, 'NO_RUN');
    assert.equal(stat(U.dan, game).score, g.score);
    assert.equal(ok(await api('leaderboard', U.dan, { game, scope: 'global' })).me, g.score);
  }
});

// ---------- leaderboards, profile ----------

await scenario('leaderboards: global and per chat, with the caller\'s rank; profile stats', async () => {
  const g = ok(await api('leaderboard', U.ali, { game: 'ttt', scope: 'global' }));
  assert.equal(g.top[0].name, 'علی');
  assert.ok(g.top[0].me);
  assert.equal(g.rank, 1);
  const c = ok(await api('leaderboard', U.dan, { game: 'ttt', scope: 'chat' }, 'chatA'));
  assert.equal(c.scope, 'chat');
  assert.ok(c.top.length >= 1);
  const none = ok(await api('leaderboard', U.dan, { game: 'ttt', scope: 'chat' }));
  assert.equal(none.scope, 'global', 'no chat context → global');
  const p = ok(await api('profile', U.ali));
  assert.ok(p.games.ttt.played >= 1);
});

// ---------- owner panel ----------

await scenario('/admin: silence for everyone else; the owner gets the panel and the stats', async () => {
  assert.equal((await dm(U.dan, '/admin')).filter((c) => c.method === 'sendMessage').length, 0);
  const p = sent(await dm(U.owner, '/admin'))[0];
  assert.match(p.params.text, /Owner panel/);
  const st = await press(U.owner, 'ad:st', p.result.result.message_id);
  assert.ok(st.calls.some((c) => c.method === 'editMessageText' && /Users: \d+/.test(c.params.text)));
  const forged = await press(U.dan, 'ad:st', sent(await dm(U.dan, '/start'))[0].result.result.message_id);
  assert.equal(forged.calls.filter((c) => c.method === 'editMessageText').length, 0);
});

await scenario('channels: add by @username (bot must be admin), by forward; refuse an 11th; remove; turn forced join off', async () => {
  const p = sent(await dm(U.owner, '/admin'))[0].result.result.message_id;
  await press(U.owner, 'ad:ca', p);
  mock.addChannel({ id: -1004, username: 'newchan', title: 'New', botAdmin: false });
  assert.match(sent(await dm(U.owner, '@newchan'))[0].params.text, /isn't an admin/);
  mock.state.channels.get(-1004).botAdmin = true;
  assert.match(sent(await dm(U.owner, 'https://t.me/newchan'))[0].params.text, /Added New/);
  await press(U.owner, 'ad:ca', p);
  mock.addChannel({ id: -1005, title: 'Private one' });
  const fwd = sent(await dm(U.owner, 'post', { forward_origin: { type: 'channel', chat: { id: -1005, type: 'channel', title: 'Private one' }, message_id: 1, date: 0 } }))[0];
  assert.match(fwd.params.text, /Added Private one/);
  assert.equal(row('SELECT link FROM channels WHERE chat_id = -1005').link, 'https://t.me/+invite1005');
  for (let i = 6; i <= 10; i += 1) {
    mock.addChannel({ id: -1000 - i, username: `c${i}chan`, title: `C${i}` });
    await press(U.owner, 'ad:ca', p);
    await dm(U.owner, `@c${i}chan`);
  }
  assert.equal(row('SELECT count(*) AS n FROM channels').n, 10);
  const full = await press(U.owner, 'ad:ca', p);
  assert.ok(full.calls.some((c) => c.method === 'editMessageText' && /limit is 10/.test(c.params.text)));
  const id = row("SELECT id FROM channels WHERE username = 'c10chan'").id;
  await press(U.owner, `ad:cr:${id}`, p);
  await press(U.owner, `ad:cy:${id}`, p);
  assert.equal(row('SELECT count(*) AS n FROM channels').n, 9);
  assert.equal((await api('profile', U.eve)).code, 'NOT_JOINED', 'new channels apply at once (the cache is per channel list)');
  await press(U.owner, 'ad:ct', p);
  assert.ok(ok(await api('profile', U.eve)).games, 'forced join off');
  await press(U.owner, 'ad:ct', p);
});

await scenario('chat: players of a room talk before, during and after the game; strangers cannot; plain text only, not too fast', async () => {
  const id = 'ChatRoomAAA1';
  for (const c of mock.state.channels.values()) for (const u of [U.ali, U.bea]) c.members.add(u.id);
  ok(await api('joinRoom', U.ali, { room: id, game: 'ttt' }));
  const first = ok(await api('chat', U.ali, { room: id, text: '  سلام\n\u202Eدوست <b>من</b>\u0000 ', after: 0 })).chat;
  assert.deepEqual(first.map((m) => [m.me, m.name, m.text, m.phrase]), [[true, 'علی', 'سلام دوست <b>من</b>', -1]]);
  assert.equal((await api('chat', U.bea, { room: id, text: 'hi' })).code, 'NOT_SEATED');
  assert.equal((await api('chat', U.ali, { room: id, text: ' \n ' })).code, 'EMPTY');
  assert.equal((await api('chat', U.ali, { room: 'NoSuchRoom12', text: 'x' })).code, 'NO_ROOM');
  const v = ok(await api('joinRoom', U.bea, { room: id, game: 'ttt' }));
  assert.equal(v.status, 'playing');
  const same = ok(await api('getState', U.bea, { room: id, since: v.ver, chat: 0 }));
  assert.equal(same.same, true, 'writing does not change the version of the game');
  assert.deepEqual(same.chat.map((m) => [m.me, m.name]), [[false, 'علی']]);
  assert.equal(ok(await api('getState', U.bea, { room: id, since: v.ver, chat: same.chat[0].id })).chat, undefined);
  ok(await api('chat', U.bea, { room: id, phrase: 1 }));
  assert.equal(ok(await api('chat', U.bea, { room: id, text: '🙂'.repeat(300) })).chat[0].text, '🙂'.repeat(200));
  ok(await api('roomAction', U.bea, { room: id, action: 'leave' }));
  const end = ok(await api('getState', U.ali, { room: id, since: -1, chat: same.chat[0].id }));
  assert.equal(end.status, 'finished');
  assert.deepEqual(end.chat.map((m) => m.phrase), [1, -1]);
  for (let i = 0; i < 3; i += 1) ok(await api('chat', U.bea, { room: id, text: `after ${i}` }));
  assert.equal((await api('chat', U.bea, { room: id, text: 'too much' })).code, 'SLOW_DOWN');
});

await scenario('broadcast: preview, confirm, batches of 25 with a 429 pause and resume, blocked users marked, final report, owner-only tick', async () => {
  rawDatabase().prepare("UPDATE settings SET value = '0' WHERE key = 'join'").run();
  for (let i = 0; i < 60; i += 1) {
    const id = 810000000 + i;
    rawDatabase().prepare('INSERT INTO users (user_id, first_name, started, first_seen, last_seen) VALUES (?, ?, 1, 0, 0)').run(id, `u${i}`);
    if (i % 10 !== 3) mock.state.started.add(id);
    if (i === 7) mock.state.blocked.add(id);
  }
  const p = sent(await dm(U.owner, '/admin'))[0].result.result.message_id;
  await press(U.owner, 'ad:bc', p);
  const input = await dm(U.owner, 'Big news!', { reply_markup: { inline_keyboard: [[{ text: 'Open', url: 'https://example.org' }]] } });
  const preview = input.find((c) => c.method === 'copyMessage');
  assert.equal(preview.params.reply_markup.inline_keyboard[0][0].url, 'https://example.org');
  const confirm = sent(input)[0];
  const total = Number(/\d+/.exec(confirm.params.text)[0]);
  mock.state.copies = 0;
  mock.state.floodAfter = 30; // Telegram says "too many requests" after 30 more copies
  const bcId = /bc:ok:(\d+)/.exec(JSON.stringify(confirm.params.reply_markup))[1];
  const first = await press(U.owner, `bc:ok:${bcId}`, confirm.result.result.message_id);
  assert.equal(first.calls.filter((c) => c.method === 'copyMessage').length, 25);
  assert.equal((await api('broadcastTick', U.dan, { action: 'tick' })).code, 'OWNER_ONLY');
  tick(1);
  let r = ok(await api('broadcastTick', U.owner, { action: 'tick' }));
  assert.ok(r.sent > 0 && r.sent < 25, `stopped at the 429 (${r.sent})`);
  assert.ok(mock.state.calls.some((c) => c.method === 'copyMessage' && c.result.error_code === 429));
  tick(1);
  assert.equal(ok(await api('broadcastTick', U.owner, { action: 'tick' })).sent, 0, 'paused for retry_after');
  for (let i = 0; i < 10 && r.broadcast.status === 'running'; i += 1) {
    tick(4);
    r = ok(await api('broadcastTick', U.owner, { action: 'tick' }));
  }
  assert.equal(r.broadcast.status, 'done');
  assert.equal(r.broadcast.done, total);
  assert.equal(r.broadcast.blocked, 7, '1 blocked + 6 who never started the bot');
  const ids = mock.state.calls.filter((c) => c.method === 'copyMessage' && c.result.ok && c.params.chat_id !== OWNER).map((c) => c.params.chat_id);
  assert.equal(new Set(ids).size, ids.length, 'nobody got it twice');
  assert.equal(row('SELECT blocked FROM users WHERE user_id = 810000007').blocked, 1);
  assert.ok(mock.state.calls.some((c) => c.method === 'sendMessage' && /Broadcast finished/.test(c.params.text || '')));
  rawDatabase().prepare("UPDATE settings SET value = '1' WHERE key = 'join'").run();
});

await scenario('my_chat_member: blocking the bot is recorded, unblocking clears it', async () => {
  await run(H.my_chat_member, { chat: { id: U.eve.id, type: 'private' }, from: U.eve, date: 0, old_chat_member: { status: 'member' }, new_chat_member: { status: 'kicked' } });
  assert.equal(row('SELECT blocked FROM users WHERE user_id = ?', U.eve.id).blocked, 1);
  await run(H.my_chat_member, { chat: { id: U.eve.id, type: 'private' }, from: U.eve, date: 0, old_chat_member: { status: 'kicked' }, new_chat_member: { status: 'member' } });
  assert.equal(row('SELECT blocked FROM users WHERE user_id = ?', U.eve.id).blocked, 0);
});

// ---------- the mother bot's hub (lib/mother.js) ----------

/** The hub posts so far (from index `from` of mock.state.calls), as parsed "#wg1 {json}" documents. */
function hubDocs(from = 0) {
  return mock.state.calls.slice(from).filter((c) => c.method === 'sendMessage' && isHub(c)).map((c) => {
    assert.ok(String(c.params.text).startsWith('#wg1 '), c.params.text);
    return JSON.parse(c.params.text.slice(5));
  });
}
let hubPostId = 1;
const channelPost = (chat, text) => run(H.channel_post, { message_id: hubPostId++, chat, date: 0, text });
/** A post the mother bot makes in the hub channel. */
const motherPost = (k, d, to = 'games') => channelPost({ id: HUB_CHAT, type: 'channel', title: 'Bot hub' },
  `#wg1 ${JSON.stringify({ b: 'mother', k, to, t: Math.floor(clock / 1000), d })}`);
const HUB_MSG = 'Back at 18:00 <maybe> & soon';
const inlineAnswer = async (u) => (await run(H.inline_query, { id: `hq${seq++}`, from: u, query: '', offset: '' })).find((c) => c.method === 'answerInlineQuery').params;

await scenario('mother hub: hello on the first update; activity (new users, invitations, Mini App visits) and blocked users in two-minute batches', async () => {
  const all = hubDocs();
  assert.deepEqual([all[0].b, all[0].to, all[0].k], ['games', 'mother', 'hello']);
  assert.ok(all.some((d) => d.k === 'hb' && d.d.v), 'a heartbeat with the client version');

  tick(121);
  let from = mock.state.calls.length;
  await dm(U.ali, '/start');
  assert.ok(hubDocs(from).find((d) => d.k === 'use').d.u.some(([id, n, fresh]) => id === U.ali.id && n >= 1 && fresh === 0));
  const blk = hubDocs().filter((d) => d.k === 'blk').flatMap((d) => d.d.u);
  assert.ok(blk.includes(810000007) && blk.includes(U.eve.id), `the broadcast's 403 and my_chat_member: ${blk}`);

  const neo = person(800000099, 'Neo');
  from = mock.state.calls.length;
  await dm(neo, '/start'); /* a brand-new user (the join screen is still an answer) */
  const ans = await inlineAnswer(U.owner); /* the owner: never stopped by the forced join */
  const ttt = resultOf({ params: ans }, 'ttt');
  await run(H.chosen_inline_result, { result_id: ttt.id, from: U.owner, query: '', inline_message_id: mock.chooseInline(ans.inline_query_id, ttt.id) });
  ok(await api('boot', U.bea)); /* the Mini App opened */
  assert.deepEqual(hubDocs(from), [], 'within two minutes nothing more is posted');
  tick(121);
  await dm(U.ivan, '/start');
  const use = hubDocs(from).find((d) => d.k === 'use').d.u;
  for (const [id, fresh] of [[neo.id, 1], [OWNER, 0], [U.bea.id, 0], [U.ivan.id, 0]]) {
    assert.ok(use.some((x) => x[0] === id && x[1] === 1 && x[2] === fresh), `${id} in ${JSON.stringify(use)}`);
  }
});

await scenario('mother hub: maintenance stops messages, buttons and inline mode in each language, never the owner; the Mini App keeps working', async () => {
  let from = mock.state.calls.length;
  await motherPost('cfg', { v: 2, mode: 'closed', msg: HUB_MSG });
  assert.deepEqual(hubDocs(from).map((d) => [d.k, d.d.v]), [['ack', 2]]);

  const closed = sent(await dm(U.bea, '/start'));
  assert.deepEqual(closed.map((c) => c.params.text), ['🔧 Back at 18:00 &lt;maybe&gt; &amp; soon'], 'only the notice, HTML-escaped');
  const tap = await press(U.bea, 'lg', closed[0].result.result.message_id);
  assert.equal(tap.toast, `🔧 ${HUB_MSG}`);
  assert.equal(tap.calls.find((c) => c.method === 'answerCallbackQuery').params.show_alert, true);
  const inl = await inlineAnswer(U.bea);
  assert.deepEqual([inl.results, inl.button], [[], { text: `🔧 ${HUB_MSG}`, start_parameter: 'help' }]);
  assert.equal(ok(await api('boot', U.bea)).me.id, U.bea.id, 'the Mini App is not gated');
  assert.match(sent(await dm(U.owner, '/start')).at(-1).params.text, /Welcome|Bienvenue|خوش|Добро/, 'the owner passes');

  await motherPost('cfg', { v: 3, mode: 'off' }, 'music');
  assert.match(sent(await dm(U.bea, '/start'))[0].params.text, /^🔧 Back at/, 'a post for another bot changes nothing');

  await motherPost('cfg', { v: 4, mode: 'closed' }); /* no words of the team's own: ours, in each language */
  assert.equal(sent(await dm(U.bea, '/start'))[0].params.text, '🔧 Le bot est en maintenance et mise à jour pour un moment. Revenez un peu plus tard.');
  assert.match(sent(await dm(U.ivan, '/start'))[0].params.text, /^🔧 Бот временно недоступен/);
  assert.equal(sent(await dm(U.ali, '/start'))[0].params.text, '🔧 ربات برای تعمیر و به‌روزرسانی موقتاً در دسترس نیست. کمی بعد دوباره سر بزن.');

  from = mock.state.calls.length;
  await motherPost('cfg', { v: 5, mode: 'off' });
  assert.deepEqual(hubDocs(from).map((d) => [d.k, d.d.v]), [['ack', 5]]);
  assert.doesNotMatch(sent(await dm(U.bea, '/start'))[0].params.text, /^🔧/);
});

await scenario('mother hub: a ban stops that user (never the owner) until it is lifted; slow mode holds back quick repeats', async () => {
  const ban = '⛔ Ваш доступ к этому боту ограничен.';
  await motherPost('ban', { u: [U.ivan.id, OWNER], until: 0 });
  const stopped = sent(await dm(U.ivan, '/start'));
  assert.equal(stopped[0].params.text, ban);
  assert.equal((await press(U.ivan, 'lg', stopped[0].result.result.message_id)).toast, ban);
  assert.equal((await inlineAnswer(U.ivan)).button.text, ban);
  assert.doesNotMatch(sent(await dm(U.owner, '/start')).at(-1).params.text, /⛔/);
  await motherPost('unban', { u: [U.ivan.id, OWNER] });
  assert.notEqual(sent(await dm(U.ivan, '/start'))[0].params.text, ban);

  const slow = '⏳ ربات الان شلوغ است؛ ۳۰ ثانیه دیگر دوباره امتحان کن.';
  await motherPost('cfg', { v: 6, mode: 'slow', slow: 30 });
  tick(31);
  assert.notEqual(sent(await dm(U.ali, '/start'))[0].params.text, slow);
  assert.equal(sent(await dm(U.ali, '/start'))[0].params.text, slow);
  rawDatabase().prepare("UPDATE settings SET value = '0' WHERE key = 'join'").run(); /* forced join aside for this check */
  assert.ok((await inlineAnswer(U.ali)).results.length > 0, 'inline queries are never slowed down (one per keystroke)');
  rawDatabase().prepare("UPDATE settings SET value = '1' WHERE key = 'join'").run();
  await dm(U.owner, '/start');
  assert.doesNotMatch(sent(await dm(U.owner, '/start')).at(-1).params.text, /^⏳/, 'the owner is never slowed down');
  await motherPost('cfg', { v: 7, mode: 'off' });
  assert.notEqual(sent(await dm(U.ali, '/start'))[0].params.text, slow);
});

await scenario('mother hub: a handler error and an endpoint failure are reported in the next batch', async () => {
  const before = errors.length;
  rawDatabase().prepare('ALTER TABLE rooms RENAME TO rooms_hidden').run();
  rawDatabase().prepare('ALTER TABLE stats RENAME TO stats_hidden').run();
  try {
    const r = await H.inline_query({ id: `hq${seq++}`, from: U.owner, query: '', offset: '' }, { update: { update_id: seq++ } });
    assert.match(String(r.error), /no such table: rooms/);
    await assert.rejects(api('profile', U.owner), /no such table: stats/);
  } finally {
    rawDatabase().prepare('ALTER TABLE rooms_hidden RENAME TO rooms').run();
    rawDatabase().prepare('ALTER TABLE stats_hidden RENAME TO stats').run();
  }
  assert.match(errors.splice(before).join('\n'), /no such table: rooms/);
  tick(121);
  const from = mock.state.calls.length;
  await dm(U.bea, '/start');
  const e = hubDocs(from).find((d) => d.k === 'err');
  assert.ok(e, 'an err batch');
  assert.ok(e.d.e.some(([sig, text, n]) => /^handlers\/inline_query: /.test(sig) && /no such table: rooms/.test(text) && n === 1), JSON.stringify(e));
  assert.ok(e.d.e.some(([sig, text, n]) => /^endpoints: /.test(sig) && /no such table: stats/.test(text) && n === 1), JSON.stringify(e));
});

await scenario('mother hub: posts from other channels, from other bots or without the prefix change nothing', async () => {
  const before = rawDatabase().prepare('SELECT key, value FROM mother_hub ORDER BY key').all();
  const from = mock.state.calls.length;
  await channelPost({ id: -1001, type: 'channel', title: 'Hide' }, '#wg1 {"b":"mother","k":"cfg","to":"games","d":{"mode":"closed"}}');
  await channelPost({ id: HUB_CHAT, type: 'channel' }, 'hello everyone');
  await channelPost({ id: HUB_CHAT, type: 'channel' }, '#wg1 {"b":"music","k":"cfg","to":"games","d":{"mode":"closed"}}');
  await channelPost({ id: HUB_CHAT, type: 'channel' }, '#wg1 not json');
  assert.deepEqual(rawDatabase().prepare('SELECT key, value FROM mother_hub ORDER BY key').all(), before);
  assert.deepEqual(hubDocs(from), []);
  assert.doesNotMatch(sent(await dm(U.bea, '/start'))[0].params.text, /^🔧/);
});

// ---------- people: ratings, friends, groups, tournaments, coins, blocking ----------

const soc = (u, what, input = {}) => api('social', u, { do: what, ...input });
const pg = {};
rawDatabase().prepare("INSERT INTO settings (key, value) VALUES ('join', '0') ON CONFLICT(key) DO UPDATE SET value = '0'").run();

await scenario('ranked: only real people, a duel moves the rating of the month; the same two count five times a day; the season ends with an honour', async () => {
  assert.equal((await api('createRoom', U.ali, { game: 'rps', match: true, ranked: true })).code, 'BAD_OPTS');
  const a = ok(await api('createRoom', U.ali, { game: 'ttt', match: true, ranked: true }));
  for (let i = 0; i < 10; i += 1) { tick(4); ok(await api('getState', U.ali, { room: a.id, since: -1 })); }
  assert.equal(ok(await api('getState', U.ali, { room: a.id, since: -1 })).status, 'waiting', 'nobody stands in');
  const b = ok(await api('createRoom', U.bea, { game: 'ttt', match: true, ranked: true }));
  assert.equal(b.id, a.id);
  const end = ok(await api('roomAction', U.bea, { room: a.id, action: 'leave' }));
  assert.equal(end.gain.rating, -16);
  const mineNow = ok(await api('getState', U.ali, { room: a.id, since: -1 }));
  assert.equal(mineNow.gain.rating, 16);
  assert.ok(mineNow.gain.coins > end.gain.coins);
  const top = ok(await api('leaderboard', U.bea, { game: 'ttt', scope: 'season' }));
  assert.deepEqual(top.top.map((r) => r.score), [1016, 984]);
  assert.equal(top.rank, 2);
  assert.ok(top.left > 0 && top.left < 32 * 86400);
  assert.ok(!JSON.stringify(top).includes(String(U.ali.id)), 'no Telegram ids');
  for (let i = 0; i < 6; i += 1) {
    const r = ok(await api('createRoom', U.ali, { game: 'ttt', match: true, ranked: true }));
    ok(await api('createRoom', U.bea, { game: 'ttt', match: true, ranked: true }));
    const e = ok(await api('roomAction', U.bea, { room: r.id, action: 'leave' }));
    assert.equal(e.gain.rating === 0 || Object.is(e.gain.rating, -0), i >= 4, `game ${i + 2}`);
  }
  const was = clock;
  const d = new Date(clock);
  const month = d.getUTCFullYear() * 100 + d.getUTCMonth() + 1;
  clock = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 2);
  const me = ok(await soc(U.ali, 'me'));
  assert.deepEqual(me.won, [{ s: month, g: 'ttt', r: 1 }]);
  assert.ok(me.badges.find((x) => x.id === 'season').n >= 1);
  assert.deepEqual(ok(await soc(U.ali, 'me')).won, [], 'once');
  assert.equal(ok(await api('leaderboard', U.ali, { game: 'ttt', scope: 'season' })).top.length, 0, 'a new season starts empty');
  clock = was;
});

await scenario('friends: asked and accepted by code, chat between the two, an invitation to a room also from the bot', async () => {
  for (const k of ['ali', 'bea', 'dan', 'eve', 'ivan']) pg[k] = ok(await soc(U[k], 'me'));
  assert.match(pg.ali.code, /^[A-Z2-9]{8}$/);
  assert.equal((await soc(U.ali, 'read', { ch: `d:${pg.dan.code}` })).code, 'NOT_FRIENDS');
  assert.equal(ok(await soc(U.ali, 'friend', { code: pg.dan.code })).bond, 'asked');
  assert.equal(ok(await soc(U.dan, 'friends')).asks[0].code, pg.ali.code);
  assert.equal(ok(await soc(U.dan, 'player', { code: pg.ali.code })).bond, 'asks');
  assert.equal(ok(await soc(U.dan, 'friend', { code: pg.ali.code })).bond, 'friends');
  ok(await soc(U.dan, 'say', { ch: `d:${pg.ali.code}`, text: 'hello' }));
  const r = ok(await api('createRoom', U.dan, { game: 'ttt' }));
  await dm(U.ali, '/start');
  const before = mock.state.calls.length;
  ok(await soc(U.dan, 'invite', { code: pg.ali.code, room: r.id }));
  const msgs = mock.state.calls.slice(before).filter((c) => c.method === 'sendMessage' && c.params.chat_id === U.ali.id);
  assert.equal(msgs.length, 1);
  assert.ok(buttonOf(msgs[0]).web_app.url.endsWith(`sp=t_${r.id}`));
  const chat = ok(await soc(U.ali, 'read', { ch: `d:${pg.dan.code}` })).chat;
  assert.deepEqual(chat.map((m) => [m.text, m.phrase, m.me]), [['hello', -1, false], [`t_${r.id}`, -2, false]]);
  const f = ok(await soc(U.ali, 'friends'));
  assert.equal(f.friends[0].code, pg.dan.code);
  assert.equal(f.friends[0].online, true);
  assert.equal(f.friends[0].room, `t_${r.id}`);
  assert.equal(f.heads[`d:${pg.dan.code}`].phrase, -2);
  ok(await soc(U.dan, 'online', { on: false }));
  assert.equal(ok(await soc(U.ali, 'friends')).friends[0].online, false);
  ok(await soc(U.dan, 'online', { on: true }));
  ok(await api('roomAction', U.dan, { room: r.id, action: 'leave' }));
});

await scenario('blocking: no messages, no common rooms, no matches; reports silence in the public chat and reach the owner', async () => {
  ok(await soc(U.ali, 'say', { ch: 'l', text: 'salam' }));
  assert.equal((await soc(U.ali, 'say', { ch: 'l', text: 'come to t.me/x' })).code, 'NO_LINKS');
  assert.equal((await soc(U.ali, 'say', { ch: 'l', text: '0912 345 67 89' })).code, 'NO_LINKS');
  assert.equal((await soc(U.ali, 'say', { ch: 'l', text: 'salam' })).code, 'SLOW_DOWN');
  ok(await soc(U.dan, 'say', { ch: 'l', text: 'rude words' }));
  ok(await soc(U.eve, 'block', { code: pg.dan.code }));
  assert.ok(!ok(await soc(U.eve, 'read', { ch: 'l' })).chat.some((m) => m.text === 'rude words'));
  assert.ok(ok(await soc(U.bea, 'read', { ch: 'l' })).chat.every((m) => m.text !== 'rude words'), 'another language has its own chat');
  const r = ok(await api('createRoom', U.eve, { game: 'ttt' }));
  assert.equal((await api('joinRoom', U.dan, { room: r.id, game: 'ttt' })).code, 'BLOCKED');
  const m = ok(await api('createRoom', U.eve, { game: 'ttt', match: true }));
  assert.notEqual(ok(await api('createRoom', U.dan, { game: 'ttt', match: true })).id, m.id);
  assert.equal((await soc(U.dan, 'friend', { code: pg.eve.code })).code, 'BLOCKED');
  assert.equal(ok(await soc(U.eve, 'blocks')).list[0].code, pg.dan.code);
  for (const u of [U.eve, U.ali, U.ivan]) ok(await soc(u, 'report', { code: pg.dan.code, reason: 'rude' }));
  assert.equal((await soc(U.dan, 'say', { ch: 'l', text: 'hm' })).code, 'MUTED');
  const s = sent(await dm(U.owner, '/admin'))[0];
  const shown = await press(U.owner, 'ad:rp', s.result.result.message_id);
  const text = mock.get(U.owner.id, s.result.result.message_id).plain;
  assert.match(text, /Dan <b>/);
  assert.match(text, /rude words/);
  await press(U.owner, `ad:rn:${U.dan.id}`, s.result.result.message_id);
  ok(await soc(U.dan, 'say', { ch: 'l', text: 'sorry' }));
  assert.ok(shown.calls.length);
  ok(await soc(U.eve, 'block', { code: pg.dan.code, on: false }));
});

await scenario('coins: the gift of the day grows, quests pay once, looks are bought, worn and given; never more than there is', async () => {
  const d = ok(await soc(U.ivan, 'daily'));
  assert.equal(d.coins, 10);
  assert.equal(ok(await soc(U.ivan, 'daily')).coins, 0);
  const was = clock;
  tick(86400);
  assert.equal(ok(await soc(U.ivan, 'daily')).coins, 15);
  tick(3 * 86400);
  assert.equal(ok(await soc(U.ivan, 'daily')).coins, 10, 'a missed day starts again');
  clock = was;
  rawDatabase().prepare('UPDATE profiles SET coins = 100, daily = ? WHERE user_id = ?').run('{}', U.ivan.id);
  assert.equal((await soc(U.ivan, 'wear', { slot: 'face', id: 'cat' })).code, undefined);
  assert.equal((await soc(U.ivan, 'wear', { slot: 'face', id: 'owl' })).code, undefined);
  assert.equal((await soc(U.ivan, 'wear', { slot: 'face', id: 'tiger' })).code, 'NOT_YOURS');
  assert.equal(ok(await soc(U.ivan, 'buy', { id: 'tiger' })).coins, 40);
  assert.equal((await soc(U.ivan, 'buy', { id: 'tiger' })).code, 'HAVE_IT');
  assert.equal((await soc(U.ivan, 'buy', { id: 'lion' })).code, 'NO_COINS');
  assert.equal(ok(await soc(U.ivan, 'wear', { slot: 'face', id: 'tiger' })).look.face, 'tiger');
  assert.equal((await soc(U.ivan, 'gift', { code: pg.ali.code, id: 'silver' })).code, 'NOT_FRIENDS');
  ok(await soc(U.ivan, 'friend', { code: pg.ali.code }));
  ok(await soc(U.ali, 'friend', { code: pg.ivan.code }));
  assert.equal(ok(await soc(U.ivan, 'gift', { code: pg.ali.code, id: 'silver' })).coins, 0);
  assert.ok(ok(await soc(U.ali, 'me')).items.includes('silver'));
  const quests = ok(await soc(U.ivan, 'me')).daily.quests;
  assert.equal(quests.length, 3);
  assert.equal(ok(await soc(U.ivan, 'quest', { id: quests[0].id })).coins, 0, 'not done yet');
  const day = Math.floor(clock / 86400000);
  rawDatabase().prepare('UPDATE profiles SET daily = ? WHERE user_id = ?').run(JSON.stringify({ day, n: { [quests[0].id]: 9 }, got: [] }), U.ivan.id);
  assert.equal(ok(await soc(U.ivan, 'quest', { id: quests[0].id })).coins, quests[0].coins);
  assert.equal(ok(await soc(U.ivan, 'quest', { id: quests[0].id })).coins, 0, 'once');
  assert.equal((await soc(U.ivan, 'name', { name: 'see t.me/me' })).code, 'BAD_NAME');
  ok(await soc(U.ivan, 'name', { name: '  Ваня 7 ' }));
  const r = ok(await api('createRoom', U.ivan, { game: 'ttt' }));
  assert.equal(r.seats[0].name, 'Ваня 7');
  assert.equal(r.seats[0].look.face, 'tiger');
  ok(await api('roomAction', U.ivan, { room: r.id, action: 'leave' }));
});

await scenario('groups: made, found, joined, a chat of their own; the owner puts someone out; the last one closes it', async () => {
  const { id } = ok(await soc(U.ali, 'clubNew', { name: 'شطرنج بازها', icon: '♟' }));
  assert.ok(ok(await soc(U.bea, 'clubs')).list.some((c) => c.id === id));
  assert.equal((await soc(U.bea, 'read', { ch: `g:${id}` })).code, 'BAD_CHAT');
  ok(await soc(U.bea, 'clubJoin', { id }));
  ok(await soc(U.bea, 'say', { ch: `g:${id}`, text: 'salut' }));
  assert.equal(ok(await soc(U.ali, 'read', { ch: `g:${id}` })).chat[0].text, 'salut');
  assert.equal(ok(await soc(U.ali, 'club', { id })).people.length, 2);
  assert.equal((await soc(U.bea, 'clubLeave', { id, code: pg.ali.code })).code, 'NOT_CREATOR');
  ok(await soc(U.ali, 'clubLeave', { id, code: pg.bea.code }));
  assert.equal((await soc(U.bea, 'club', { id })).code, 'NO_CLUB');
  ok(await soc(U.ali, 'clubLeave', { id }));
  assert.equal(row('SELECT count(*) AS n FROM clubs').n, 0);
});

await scenario('a voice room: starts with one, others come and go, it is listed, and closes when the last one is gone', async () => {
  const r = ok(await api('createRoom', U.ali, { game: 'talk', open: true }));
  assert.equal(r.status, 'playing');
  assert.equal(r.opts.voice, true);
  assert.equal(ok(await soc(U.bea, 'talks')).list[0].id, r.id);
  const b = ok(await api('joinRoom', U.bea, { room: r.id, game: 'talk' }));
  assert.equal(b.you, 1);
  ok(await api('chat', U.bea, { room: r.id, signal: { to: 0, body: 'hi' } }));
  ok(await api('move', U.bea, { room: r.id, ver: b.ver, action: { type: 'smile', i: 2 } }));
  ok(await api('roomAction', U.bea, { room: r.id, action: 'leave' }));
  tick(5);
  assert.equal(ok(await api('getState', U.ali, { room: r.id, since: -1 })).seats.filter(Boolean).length, 1);
  tick(40);
  assert.equal(ok(await api('getState', U.bea, { room: r.id, since: -1 })).status, 'expired');
  assert.equal(ok(await soc(U.bea, 'talks')).list.length, 0);
});

await scenario('tournament: four enter, two matches that only the players can sit in, a final, a prize; who does not come is out', async () => {
  const c = ok(await soc(U.ali, 'cupNew', { game: 'ttt', size: 4 }));
  ok(await soc(U.bea, 'cupIn', { id: c.id }));
  ok(await soc(U.bea, 'cupIn', { id: c.id, in: false }));
  for (const u of [U.bea, U.dan]) ok(await soc(u, 'cupIn', { id: c.id }));
  assert.equal(ok(await soc(U.eve, 'cups')).list.find((x) => x.id === c.id).n, 3);
  const full = ok(await soc(U.eve, 'cupIn', { id: c.id }));
  assert.equal(full.status, 'playing');
  assert.equal((await soc(U.ivan, 'cupIn', { id: c.id })).code, 'CUP_BEGUN');
  const four = [U.ali, U.bea, U.dan, U.eve];
  const byRoom = {};
  for (const u of four) { const v = ok(await soc(u, 'cup', { id: c.id })); (byRoom[v.play] ||= []).push(u); }
  const rooms = Object.entries(byRoom);
  assert.deepEqual(rooms.map(([, p]) => p.length), [2, 2]);
  assert.equal(ok(await api('joinRoom', U.ivan, { room: rooms[0][0], game: 'ttt' })).you, -1);
  assert.equal((await api('roomAction', rooms[0][1][0], { room: rooms[0][0], action: 'bots' })).code !== undefined, true);
  /* one match is played, in the other only one comes */
  for (const u of rooms[0][1]) ok(await api('joinRoom', u, { room: rooms[0][0], game: 'ttt' }));
  ok(await api('roomAction', rooms[0][1][0], { room: rooms[0][0], action: 'leave' }));
  ok(await api('joinRoom', rooms[1][1][0], { room: rooms[1][0], game: 'ttt' }));
  assert.equal(ok(await soc(U.ali, 'cup', { id: c.id })).tree.length, 1);
  tick(601);
  const fin = ok(await soc(U.ali, 'cup', { id: c.id }));
  assert.equal(fin.tree.length, 2);
  const two = [rooms[0][1][1], rooms[1][1][0]];
  const last = ok(await soc(two[0], 'cup', { id: c.id })).play;
  assert.equal(ok(await soc(two[1], 'cup', { id: c.id })).play, last);
  for (const u of two) ok(await api('joinRoom', u, { room: last, game: 'ttt' }));
  const coins = ok(await soc(two[0], 'me')).coins;
  ok(await api('roomAction', two[1], { room: last, action: 'leave' }));
  const done = ok(await soc(U.ali, 'cup', { id: c.id }));
  assert.equal(done.status, 'done');
  const winner = ok(await soc(two[0], 'me'));
  assert.ok(winner.coins >= coins + 60);
  assert.ok(winner.badges.find((x) => x.id === 'cup').n === 1);
});

await scenario('the host sends someone out of the lobby; news from the owner', async () => {
  const r = ok(await api('createRoom', U.ali, { game: 'ludo' }));
  ok(await api('joinRoom', U.eve, { room: r.id, game: 'ludo' }));
  assert.equal((await api('roomAction', U.eve, { room: r.id, action: 'out', seat: 0 })).code, 'NOT_CREATOR');
  ok(await api('roomAction', U.ali, { room: r.id, action: 'out', seat: 1 }));
  assert.equal((await api('joinRoom', U.eve, { room: r.id, game: 'ludo' })).code, 'PUT_OUT');
  const s = sent(await dm(U.owner, '/admin'))[0];
  await press(U.owner, 'ad:nw', s.result.result.message_id);
  await dm(U.owner, 'New games are here');
  assert.equal(ok(await soc(U.eve, 'news')).news.text, 'New games are here');
});

// ---------- what the time for a move can be, games that are kept, the league ----------

const playTo = async (room, game, users, limit = 400) => {
  const { MODS } = await import('../tgcloud/lib/rooms.js');
  let v = ok(await api('getState', users[0], { room }));
  for (let i = 0; i < limit && v.status === 'playing'; i += 1) {
    const u = users[v.state.turn] || users[0];
    const mine = ok(await api('getState', u, { room }));
    const action = MODS[game].auto(JSON.parse(row('SELECT state FROM rooms WHERE id = ?', room).state), mine.you, Math.random);
    v = ok(await api('move', u, { room, ver: mine.ver, action }));
  }
  return v;
};

await scenario('a day per move: the room waits for days, the bot says whose turn it is (not to someone who is looking, nor when switched off), and it stands in "your games"', async () => {
  assert.equal((await api('createRoom', U.dan, { game: 'chess', pace: 'slow', match: true })).code, 'BAD_OPTS', 'nobody waits a day for a stranger');
  assert.equal((await api('createRoom', U.dan, { game: 'quest', pace: 'fast' })).code, 'BAD_OPTS', 'a game with a clock of its own');
  const fast = ok(await api('createRoom', U.dan, { game: 'chess', pace: 'fast' }));
  const calm = ok(await api('createRoom', U.dan, { game: 'chess', pace: 'calm' }));
  assert.ok(fast.turnSec < calm.turnSec / 4);
  await dm(U.dan, '/start');
  await dm(U.bea, '/start');
  const room = ok(await api('createRoom', U.dan, { game: 'chess', pace: 'slow' })).id;
  tick(86400);
  ok(await api('createRoom', U.eve, { game: 'ttt' })); // old rooms are swept now
  let v = ok(await api('joinRoom', U.bea, { room, game: 'chess' }));
  assert.equal(v.status, 'playing');
  assert.equal(v.turnSec, 86400);
  const who = [U.dan, U.bea];
  let mover = v.state.turn;
  const move = async (from, to) => {
    const start = mock.state.calls.length;
    const s = ok(await api('getState', who[mover], { room }));
    v = ok(await api('move', who[mover], { room, ver: s.ver, action: { type: 'move', from, to } }));
    mover = 1 - mover;
    return sent(mock.state.calls.slice(start)).filter((c) => c.params.chat_id === who[mover].id);
  };
  tick(3600);
  const told = await move(52, 36);
  assert.equal(told.length, 1);
  assert.match(told[0].params.text, mover === 0 ? /your turn/ : /à vous de jouer/);
  assert.match(buttonOf(told[0]).web_app.url, new RegExp(`sp=s_${room}$`));
  const list = ok(await api('social', who[mover], { do: 'games' })).list;
  assert.deepEqual([list[0].id, list[0].turn, list[0].slow], [room, true, true]);
  ok(await api('getState', who[1 - mover], { room }));
  assert.equal((await move(12, 28)).length, 0, 'the other one is looking');
  ok(await api('social', who[1 - mover], { do: 'calls', on: false }));
  tick(3600);
  assert.equal((await move(62, 45)).length, 0, 'switched off');
  ok(await api('social', who[mover], { do: 'calls', on: true }));
  tick(86400 + 60);
  const late = ok(await api('getState', who[1 - mover], { room }));
  assert.equal(late.state.turn, 1 - mover, 'after a day without a move the computer makes one');
  assert.equal(late.status, 'playing');
  ok(await api('roomAction', who[0], { room, action: 'leave' }));
});

await scenario('a move taken back, a draw agreed on: only when the other one says yes, never against strangers; a computer player gives moves back at once', async () => {
  let v = ok(await api('createRoom', U.dan, { game: 'four' }));
  const room = v.id;
  ok(await api('joinRoom', U.eve, { room, game: 'four' }));
  const who = [U.dan, U.eve];
  const state = () => api('getState', U.dan, { room }).then(ok);
  const drop = async (col) => { const s = await state(); return ok(await api('move', who[s.state.turn], { room, ver: s.ver, action: { type: 'drop', col } })); };
  v = await state();
  const first = v.state.turn;
  const before = JSON.stringify(v.state.b || v.state.board);
  assert.equal(v.can.back, false, 'there is nothing to take back');
  await drop(3);
  assert.equal((await api('roomAction', who[1 - first], { room, action: 'ask', what: 'back' })).code, 'BAD_ACTION');
  ok(await api('roomAction', who[first], { room, action: 'ask', what: 'back' }));
  assert.equal((await api('roomAction', who[first], { room, action: 'answer', yes: true })).code, 'BAD_ACTION', 'not one\'s own question');
  assert.deepEqual(ok(await api('getState', who[1 - first], { room })).ask, { what: 'back', mine: false });
  v = ok(await api('roomAction', who[1 - first], { room, action: 'answer', yes: true }));
  assert.equal(v.state.turn, first);
  assert.equal(JSON.stringify(v.state.b || v.state.board), before);
  assert.equal(v.back, 1);
  await drop(2);
  await drop(2);
  ok(await api('roomAction', U.eve, { room, action: 'ask', what: 'draw' }));
  v = ok(await api('roomAction', U.dan, { room, action: 'answer', yes: false }));
  assert.deepEqual([v.status, v.said.yes, v.ask], ['playing', false, undefined]);
  ok(await api('roomAction', U.eve, { room, action: 'ask', what: 'draw' }));
  v = ok(await api('roomAction', U.dan, { room, action: 'answer', yes: true }));
  assert.deepEqual([v.status, v.result.draw, v.result.agreed], ['finished', true, true]);
  assert.equal(ok(await api('social', U.dan, { do: 'player', code: v.seats[1].code })).versus.draws, 1);

  const bot = ok(await api('createRoom', U.dan, { game: 'four' })).id;
  v = ok(await api('roomAction', U.dan, { room: bot, action: 'bots' }));
  const at = v.state.seq;
  v = ok(await api('move', U.dan, { room: bot, ver: v.ver, action: { type: 'drop', col: 0 } }));
  assert.equal(v.can.draw, false);
  v = ok(await api('roomAction', U.dan, { room: bot, action: 'ask', what: 'back' }));
  assert.deepEqual([v.state.seq, v.state.turn], [at, 0]);
  ok(await api('roomAction', U.dan, { room: bot, action: 'leave' }));
});

await scenario('the last games: every game with nothing hidden is recorded and gives the same end when it is played again; only its players see it', async () => {
  const { TAPED_GAMES, TAKE_BACKS, DRAW_OFFERS } = await import('../tgcloud/lib/config.js');
  const { MODS, rewind } = await import('../tgcloud/lib/rooms.js');
  for (const g of TAKE_BACKS.concat(DRAW_OFFERS)) assert.ok(TAPED_GAMES.includes(g), g);
  for (const game of ['chess', 'bg', 'ludo', 'go', 'pool']) {
    const room = ok(await api('createRoom', U.dan, { game, size: 2 })).id;
    ok(await api('joinRoom', U.eve, { room, game }));
    const seats = game === 'ludo' ? [U.dan, null, U.eve] : [U.dan, U.eve];
    const v = await playTo(room, game, seats, 900);
    const list = ok(await api('social', U.eve, { do: 'history' })).list;
    if (v.status !== 'finished') { ok(await api('roomAction', U.dan, { room, action: 'leave' })); continue; }
    assert.equal(list[0].game, game);
    assert.equal(list[0].others[0].name, 'Dan <b>');
    assert.ok(v.tape > 0 && list[0].tape === v.tape, `${game} was recorded`);
    const r = ok(await api('social', U.eve, { do: 'tape', id: v.tape }));
    const end = rewind(game, r.tape);
    assert.deepEqual(MODS[game].outcome(end).winners, r.result.winners, game);
    assert.deepEqual(end, JSON.parse(row('SELECT state FROM rooms WHERE id = ?', room).state), `${game}: the same end`);
    assert.equal((await api('social', U.ali, { do: 'tape', id: v.tape })).code, 'NO_TAPE');
    assert.equal(JSON.parse(row('SELECT meta FROM rooms WHERE id = ?', room).meta).tape, undefined, 'the room keeps no second copy');
  }
});

await scenario('watching: games of friends and of people who found each other are listed, others are not; a watcher sees the board and has no seat', async () => {
  const a = ok(await api('createRoom', U.dan, { game: 'dots', match: true, size: 2 }));
  ok(await api('createRoom', U.eve, { game: 'dots', match: true, size: 2 }));
  const own = ok(await api('createRoom', U.ivan, { game: 'dots' })).id;
  ok(await api('roomAction', U.ivan, { room: own, action: 'bots' }));
  const live = ok(await api('social', U.bea, { do: 'live' })).list;
  assert.ok(live.some((r) => r.id === a.id && r.seats.length === 2));
  assert.ok(!live.some((r) => r.id === own), 'a stranger\'s game with the computer is nobody else\'s business');
  const w = ok(await api('joinRoom', U.bea, { room: a.id, game: 'dots' }));
  assert.equal(w.you, -1);
  assert.equal(ok(await api('getState', U.dan, { room: a.id })).eyes, 1);
  ok(await api('social', U.dan, { do: 'online', on: false }));
  assert.ok(!ok(await api('social', U.bea, { do: 'live' })).list.some((r) => r.id === a.id), 'who is not shown online is not shown here');
  ok(await api('social', U.dan, { do: 'online', on: true }));
  for (const [u, room] of [[U.dan, a.id], [U.ivan, own]]) ok(await api('roomAction', u, { room, action: 'leave' }));
});

await scenario('the league: points for every game, three times as many with people; the week ends, the first move up with coins; groups have a table too', async () => {
  const { weekOf } = await import('../tgcloud/lib/social.js');
  const { LEAGUE } = await import('../tgcloud/lib/config.js');
  const now = () => Math.floor(clock / 1000);
  tick(7 * 86400);
  const game = async (x, y) => {
    const room = ok(await api('createRoom', x, { game: 'rps' })).id;
    ok(await api('joinRoom', y, { room, game: 'rps' }));
    ok(await api('roomAction', y, { room, action: 'leave' }));
  };
  const week = weekOf(now());
  await game(U.dan, U.eve);
  await game(U.dan, U.ivan);
  const p = ok(await api('social', U.dan, { do: 'league' }));
  assert.deepEqual([p.rows[0].me, p.rows[0].pts], [true, 24]);
  assert.ok(p.left > 0 && p.left <= 7 * 86400);
  const club = ok(await api('social', U.dan, { do: 'clubNew', name: 'Weekly', icon: '🎲' })).id;
  assert.deepEqual(ok(await api('social', U.dan, { do: 'league' })).clubs.map((c) => [c.id, c.pts, c.mine]), [[club, 24, true]]);
  assert.equal(ok(await api('social', U.dan, { do: 'club', id: club })).people[0].pts, 24);
  const { tier } = p;
  assert.equal(p.need, LEAGUE.least * (tier + 1));
  rawDatabase().prepare('UPDATE weeks SET pts = ? WHERE user_id = ? AND week = ?').run(p.need, U.dan.id, week);
  rawDatabase().prepare('UPDATE weeks SET tier = ?, pack = 0 WHERE week = ?').run(tier, week);
  const coins = ok(await api('social', U.dan, { do: 'me' })).coins;
  tick(7 * 86400);
  const next = ok(await api('social', U.dan, { do: 'league' }));
  assert.deepEqual([next.last.rank, next.last.next, next.last.fresh, next.tier], [1, tier + 1, true, tier + 1], 'enough points for the next tier');
  assert.equal(ok(await api('social', U.dan, { do: 'league' })).last.fresh, false, 'the coins come once');
  assert.ok(ok(await api('social', U.dan, { do: 'me' })).coins >= coins + 100);
  assert.equal(weekOf(now()), week + 1);
});

await scenario('bringing a friend: the link leads a newcomer in, both get coins with the first finished game, once; who was here before does not count', async () => {
  const code = ok(await api('social', U.dan, { do: 'me' })).code;
  const fresh = person(800000777, 'Nia');
  join(fresh, -1001, -1002);
  const before = ok(await api('social', U.dan, { do: 'me' })).coins;
  await dm(fresh, `/start i_${code}`);
  assert.equal(ok(await api('social', fresh, { do: 'cameBy', code })).ok, false, 'counted once');
  assert.equal(ok(await api('social', U.eve, { do: 'cameBy', code })).ok, false, 'an old acquaintance');
  assert.ok(ok(await api('social', fresh, { do: 'friends' })).asks.some((x) => x.code === code), 'the inviter asks to be friends');
  assert.equal(ok(await api('social', U.dan, { do: 'me' })).coins, before);
  for (let i = 0; i < 2; i += 1) {
    const room = ok(await api('createRoom', fresh, { game: 'rps' })).id;
    ok(await api('roomAction', fresh, { room, action: 'bots' }));
    for (let k = 0, v = ok(await api('getState', fresh, { room })); k < 40 && v.status === 'playing'; k += 1) v = ok(await api('move', fresh, { room, ver: v.ver, action: { type: 'pick', pick: 'rps'[k % 3] } }));
    assert.equal(row('SELECT status FROM rooms WHERE id = ?', room).status, 'finished');
  }
  assert.equal(ok(await api('social', U.dan, { do: 'me' })).coins, before + 100);
  assert.equal(ok(await api('social', U.dan, { do: 'me' })).invited, 1);
});

await scenario('the challenge of the day: one game and seed for everybody, one try, a table', async () => {
  const c = ok(await api('social', U.dan, { do: 'challenge' }));
  assert.equal(c.state, 'new');
  const a = ok(await api('fusion', U.dan, { action: 'start', day: true }));
  assert.deepEqual(ok(await api('fusion', U.dan, { action: 'start', day: true })), a, 'the same try goes on');
  const b = ok(await api('fusion', U.eve, { action: 'start', day: true }));
  assert.deepEqual([a.seed, a.game], [b.seed, b.game]);
  assert.equal(a.game, c.game);
  const { moves } = playSolo(c.game, a.seed, Math.random, c.game === 'hop' ? 3000 : 60);
  tick(80000 - ((Math.floor(clock / 1000)) % 86400) > 0 ? 3600 : 10);
  const s = await api('fusion', U.dan, { action: 'submit', run: a.run, moves });
  if (!s.code) {
    assert.equal((await api('fusion', U.dan, { action: 'start', day: true })).code, 'TRIED');
    const d = ok(await api('social', U.dan, { do: 'challenge' }));
    assert.deepEqual([d.state, d.score, d.rank, d.n], ['done', s.result.score, 1, 1]);
  } else assert.fail(s.code);
  tick(86400);
  assert.equal(ok(await api('social', U.dan, { do: 'challenge' })).state, 'new');
});

await scenario('every refused Bot API call was an expected one; no unexpected console.error', async () => {
  const refused = mock.state.calls.filter((c) => !c.result.ok).map((c) => `${c.method}: ${c.result.description}`);
  const expected = [/editMessageText: Bad Request: message is not modified/, /getChatMember: Bad Request: member list is inaccessible/, /copyMessage: Forbidden/, /copyMessage: Too Many Requests/, /sendMessage: Forbidden: bot can't initiate/];
  assert.deepEqual(refused.filter((r) => !expected.some((re) => re.test(r))), []);
  assert.deepEqual(errors, []);
});

await mock.close();
const failed = outcome.filter((o) => !o.ok).length;
console.log(`\n${outcome.length - failed}/${outcome.length} scenarios passed; ${mock.state.calls.length} Bot API calls`);
process.exit(failed ? 1 : 0);
