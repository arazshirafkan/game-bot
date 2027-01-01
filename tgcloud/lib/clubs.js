/*
 * What players do together outside of a game: the public chat of each language, chats between friends, groups with
 * a chat of their own, open voice rooms, and knock-out tournaments.
 *
 * Chats are kept in `messages` next to those of the rooms: room = l:<language>, d:<low id>:<high id>, g:<group>.
 * The Mini App names them l, d:<the friend's code>, g:<group>; channelOf() checks that the player may be there.
 * There is no scheduler: a tournament moves on when one of its games ends or when somebody looks at it (refresh).
 */
import { db } from 'sdk';
import { sql } from 'sdk/db';
import { cleanText } from './chat.js';
import { CHAT_PHRASES, CLUB_ICONS, CLUB_MAX, CLUBS_EACH, COINS, GAME_SEATS, LOUNGE_MIN_GAMES, NICK_MAX, RANKED_GAMES, TOURNEY_SIZES, TOURNEY_WAIT_SEC } from './config.js';
import { fail } from './endpoint.js';
import { t as tr } from './i18n/index.js';
import { botInfo, openButton, payloadFor } from './links.js';
import { ensureRoom, loadRoom, MODS, newRoomId, seatOf, view } from './rooms.js';
import { addCoins, blocked, byCode, isFriend, lookOf, profileOf, shownName, strangersOf, weekOf } from './social.js';
import { getUser } from './store.js';
import { esc, send } from './tg.js';

/* ---------- chats ---------- */

const pairRoom = (a, b) => `d:${Math.min(a, b)}:${Math.max(a, b)}`;

async function memberOf(club, userId) {
  return !!(await db.get(sql`SELECT 1 AS x FROM club_members WHERE club = ${club} AND user_id = ${userId}`));
}
/* The chat's name in `messages`, or a refusal. */
async function channelOf(ch, env) {
  const me = env.user.user_id;
  const [kind, id] = String(ch || '').split(':');
  if (kind === 'l') return { room: `l:${env.user.lang}`, kind };
  if (kind === 'g' && /^[A-Z2-9]{8}$/.test(id || '') && await memberOf(id, me)) return { room: `g:${id}`, kind };
  if (kind === 'd') {
    const other = await byCode(id);
    if (!other || !(await isFriend(me, Number(other.user_id)))) throw fail('NOT_FRIENDS');
    return { room: pairRoom(me, Number(other.user_id)), kind, other };
  }
  throw fail('BAD_CHAT');
}

/* The chat after message `after` (0: the last ones), oldest first. People one has blocked aren't in it. */
async function read(room, after, me) {
  const rows = await db.all(sql`SELECT m.id, m.user_id, m.name, m.text, m.phrase, m.at, p.code, p.look FROM messages m LEFT JOIN profiles p ON p.user_id = m.user_id
    WHERE m.room = ${room} AND m.id > ${after} AND m.user_id NOT IN (SELECT target_id FROM blocks WHERE user_id = ${me}) ORDER BY m.id DESC LIMIT 60`);
  return rows.reverse().map((m) => ({
    id: Number(m.id), me: Number(m.user_id) === me, name: m.name, seat: 0, text: m.text, phrase: Number(m.phrase), at: Number(m.at), code: m.code, look: lookOf(m),
  }));
}
const whole = (x) => (Number.isInteger(x) && x >= 0 ? x : 0);
export async function readChat(input, env) {
  const c = await channelOf(input.ch, env);
  return { chat: await read(c.room, whole(input.after), env.user.user_id) };
}

/* Links, names of chats and phone numbers don't belong in a public chat. */
const PRIVATE = /https?:|www\.|t\.me|@\w|\.(com|ir|ru|org|net|me|link)\b|(?:[\d۰-۹٠-٩][\s().-]*){8,}/i;

async function post(room, me, name, text, phrase, now) {
  const r = await db.run(sql`INSERT INTO messages (room, user_id, name, seat, text, phrase, at) VALUES (${room}, ${me}, ${name}, 0, ${text}, ${phrase}, ${now}) RETURNING id`);
  const id = Number(r.rows[0].id);
  if (id % 20 === 0) await db.run(sql`DELETE FROM messages WHERE room = ${room} AND id <= (SELECT id FROM messages WHERE room = ${room} ORDER BY id DESC LIMIT 1 OFFSET 200)`);
  return id;
}
/* input: { ch, text } or { ch, phrase }, `after` as in readChat */
export async function say(input, env) {
  const me = env.user.user_id;
  const c = await channelOf(input.ch, env);
  const phrase = Number.isInteger(input.phrase) && input.phrase >= 0 && input.phrase < CHAT_PHRASES ? input.phrase : -1;
  const text = phrase >= 0 ? '' : cleanText(input.text);
  if (phrase < 0 && !text) throw fail('EMPTY');
  const row = await profileOf(me);
  if (c.kind === 'l') {
    if (Number(row.muted_until) > env.now) throw fail('MUTED');
    if (Number(row.done) < LOUNGE_MIN_GAMES) throw fail('PLAY_FIRST');
    if (PRIVATE.test(text)) throw fail('NO_LINKS');
  }
  const recent = await db.get(sql`SELECT count(*) AS n, max(text) AS text FROM messages WHERE room = ${c.room} AND user_id = ${me} AND at > ${env.now - 10}`);
  if (Number(recent.n) >= 5 || (c.kind === 'l' && text && recent.text === text)) throw fail('SLOW_DOWN');
  const id = await post(c.room, me, shownName({ ...row, first_name: env.user.first_name }), text, phrase, env.now);
  return { chat: await read(c.room, Number.isInteger(input.after) ? input.after : id - 1, me) };
}

/* The chats of a player with their newest message: what the Mini App needs to show what is unread. */
export async function chatHeads(me, lang) {
  const clubs = await db.all(sql`SELECT c.id, c.name, c.icon, c.members, c.owner FROM club_members m JOIN clubs c ON c.id = m.club WHERE m.user_id = ${me} ORDER BY m.id LIMIT ${CLUBS_EACH}`);
  const mates = await db.all(sql`SELECT a.friend_id AS id, p.code FROM friends a JOIN friends b ON b.user_id = a.friend_id AND b.friend_id = a.user_id JOIN profiles p ON p.user_id = a.friend_id WHERE a.user_id = ${me} LIMIT 200`);
  const rooms = [[`l:${lang}`, 'l']].concat(clubs.map((c) => [`g:${c.id}`, `g:${c.id}`]), mates.map((f) => [pairRoom(me, Number(f.id)), `d:${f.code}`]));
  let names = null;
  for (const [r] of rooms) names = names ? sql`${names}, ${r}` : sql`${r}`;
  const last = await db.all(sql`SELECT m.room, m.id, m.user_id, m.name, m.text, m.phrase, m.at FROM messages m JOIN (SELECT max(id) AS id FROM messages WHERE room IN (${names}) GROUP BY room) x ON x.id = m.id`);
  const byRoom = {};
  for (const m of last) byRoom[m.room] = { id: Number(m.id), me: Number(m.user_id) === me, name: m.name, text: m.text, phrase: Number(m.phrase), at: Number(m.at) };
  return {
    heads: Object.fromEntries(rooms.filter(([r]) => byRoom[r]).map(([r, ch]) => [ch, byRoom[r]])),
    clubs: clubs.map((c) => ({ id: c.id, name: c.name, icon: c.icon, members: Number(c.members), mine: Number(c.owner) === me })),
  };
}

/* Tells a friend to come to the room: in the chat between the two, and from the bot when it may write to them. */
export async function inviteFriend(input, env) {
  const me = env.user.user_id;
  const other = await byCode(input.code);
  const room = await loadRoom(input.room);
  if (!other || !(await isFriend(me, Number(other.user_id)))) throw fail('NOT_FRIENDS');
  if (!room || !['waiting', 'playing'].includes(room.status)) throw fail('NO_ROOM');
  const to = pairRoom(me, Number(other.user_id));
  const payload = payloadFor(room.game, room.id);
  const old = await db.get(sql`SELECT 1 AS x FROM messages WHERE room = ${to} AND user_id = ${me} AND phrase = -2 AND text = ${payload} AND at > ${env.now - 120}`);
  if (old) return { ok: true };
  const name = shownName({ ...(await profileOf(me)), first_name: env.user.first_name });
  await post(to, me, name, payload, -2, env.now); /* phrase -2: an invitation, the text is its start payload */
  if (Number(other.started) && !Number(other.blocked)) {
    const text = tr(other.lang, 'friend_invites', { name: esc(name), game: tr(other.lang, `game_${room.game}`) });
    await send(env.tg, Number(other.user_id), text, [[openButton(await botInfo(env.tg), tr(other.lang, 'inline_play'), payload)]], 'friend-invite');
  }
  return { ok: true };
}

/* ---------- groups ---------- */

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const shownClub = (c) => ({ id: c.id, name: c.name, icon: c.icon, members: Number(c.members), open: Number(c.open) === 1 });

export async function newClub(input, env) {
  const me = env.user.user_id;
  const name = Array.from(cleanText(input.name)).slice(0, NICK_MAX + 10).join('').trim();
  if (Array.from(name).length < 2 || PRIVATE.test(name)) throw fail('BAD_NAME');
  const icon = CLUB_ICONS.includes(input.icon) ? input.icon : CLUB_ICONS[0];
  const n = await db.get(sql`SELECT count(*) AS n FROM club_members WHERE user_id = ${me}`);
  if (Number(n.n) >= CLUBS_EACH) throw fail('TOO_MANY');
  const id = Array.from({ length: 8 }, () => CODE[Math.floor(Math.random() * CODE.length)]).join('');
  await db.run(sql`INSERT INTO clubs (id, name, icon, owner, open, lang, members, created_at) VALUES (${id}, ${name}, ${icon}, ${me}, ${input.open === false ? 0 : 1}, ${env.user.lang}, 1, ${env.now})`);
  await db.run(sql`INSERT INTO club_members (club, user_id, at) VALUES (${id}, ${me}, ${env.now})`);
  return { id };
}
const count = (id) => db.run(sql`UPDATE clubs SET members = (SELECT count(*) FROM club_members WHERE club = ${id}) WHERE id = ${id}`);
export async function joinClub(input, env) {
  const me = env.user.user_id;
  const id = String(input.id || '').trim().toUpperCase();
  const c = /^[A-Z2-9]{8}$/.test(id) ? await db.get(sql`SELECT * FROM clubs WHERE id = ${id}`) : null;
  if (!c) throw fail('NO_CLUB');
  if (Number(c.members) >= CLUB_MAX) throw fail('CLUB_FULL');
  if (await blocked(me, Number(c.owner))) throw fail('BLOCKED');
  const n = await db.get(sql`SELECT count(*) AS n FROM club_members WHERE user_id = ${me}`);
  if (Number(n.n) >= CLUBS_EACH) throw fail('TOO_MANY');
  await db.run(sql`INSERT INTO club_members (club, user_id, at) VALUES (${id}, ${me}, ${env.now}) ON CONFLICT DO NOTHING`);
  await count(id);
  return { id };
}
/* Out of the group; `code`: the owner puts someone else out. The last one out closes it; the eldest member becomes the owner. */
export async function leaveClub(input, env) {
  const me = env.user.user_id;
  const c = await db.get(sql`SELECT * FROM clubs WHERE id = ${String(input.id || '')}`);
  if (!c || !(await memberOf(c.id, me))) throw fail('NO_CLUB');
  let who = me;
  if (input.code) {
    const other = await byCode(input.code);
    if (!other || Number(c.owner) !== me || Number(other.user_id) === me) throw fail('NOT_CREATOR');
    who = Number(other.user_id);
  }
  await db.run(sql`DELETE FROM club_members WHERE club = ${c.id} AND user_id = ${who}`);
  await count(c.id);
  const next = await db.get(sql`SELECT user_id FROM club_members WHERE club = ${c.id} ORDER BY id LIMIT 1`);
  if (!next) {
    await db.run(sql`DELETE FROM clubs WHERE id = ${c.id}`);
    await db.run(sql`DELETE FROM messages WHERE room = ${`g:${c.id}`}`);
  } else if (Number(c.owner) === who) await db.run(sql`UPDATE clubs SET owner = ${next.user_id} WHERE id = ${c.id}`);
  return { ok: true };
}
export async function clubPage(input, env) {
  const me = env.user.user_id;
  const c = await db.get(sql`SELECT * FROM clubs WHERE id = ${String(input.id || '')}`);
  if (!c || !(await memberOf(c.id, me))) throw fail('NO_CLUB');
  const rows = await db.all(sql`SELECT p.*, u.first_name, u.last_seen, COALESCE(w.pts, 0) AS pts FROM club_members m JOIN profiles p ON p.user_id = m.user_id LEFT JOIN users u ON u.user_id = m.user_id
    LEFT JOIN weeks w ON w.user_id = m.user_id AND w.week = ${weekOf(env.now)} WHERE m.club = ${c.id} ORDER BY pts DESC, m.id LIMIT ${CLUB_MAX}`);
  return { ...shownClub(c), mine: Number(c.owner) === me, pts: rows.reduce((s, r) => s + Number(r.pts), 0), people: rows.map((r) => ({ pts: Number(r.pts), code: r.code, name: shownName(r), look: lookOf(r), owner: Number(r.user_id) === Number(c.owner), me: Number(r.user_id) === me })) };
}
/* Groups anyone may join: those in my language first, then the biggest. */
export async function openClubs(env) {
  const rows = await db.all(sql`SELECT * FROM clubs WHERE open = 1 AND members < ${CLUB_MAX} AND id NOT IN (SELECT club FROM club_members WHERE user_id = ${env.user.user_id})
    ORDER BY lang = ${env.user.lang} DESC, members DESC LIMIT 30`);
  return rows.map(shownClub);
}

/* This week's table of the groups: the points their members have won together in the league. */
export async function clubTable(env) {
  const rows = await db.all(sql`SELECT c.*, SUM(w.pts) AS pts, EXISTS (SELECT 1 FROM club_members x WHERE x.club = c.id AND x.user_id = ${env.user.user_id}) AS mine
    FROM weeks w JOIN club_members m ON m.user_id = w.user_id JOIN clubs c ON c.id = m.club WHERE w.week = ${weekOf(env.now)} GROUP BY c.id ORDER BY pts DESC LIMIT 20`);
  return rows.map((c) => ({ id: c.id, name: c.name, icon: c.icon, members: Number(c.members), pts: Number(c.pts), mine: Number(c.mine) === 1 }));
}

/* ---------- games that are being played ---------- */

const named = (room, skip = 0) => room.seats.filter((s) => s && s.id !== skip).map((s) => ({ name: s.name, bot: !!s.bot && !s.guest, code: s.code || null, look: s.look || null }));
/* My own games that aren't over: those where it is my turn first. */
export async function myGames(env) {
  const me = env.user.user_id;
  const rows = await db.all(sql`SELECT id FROM rooms WHERE status IN ('waiting', 'playing') AND game <> 'talk' AND seats LIKE ${`%"id":${me},%`} ORDER BY updated_at DESC LIMIT 20`);
  const out = [];
  for (const { id } of rows) {
    const room = await loadRoom(id);
    if (!room || seatOf(room, me) < 0 || (room.status === 'waiting' && (room.opts.match || room.seats[seatOf(room, me)].here === false))) continue;
    const mod = MODS[room.game];
    const slow = room.opts.pace === 'slow';
    /* an ordinary game that stands still has been given up */
    if (!slow && room.updatedAt < env.now - 600) continue;
    const open = room.status === 'playing' ? (mod.waiting ? mod.waiting(room.state) : [mod.turn(room.state)]) : [];
    out.push({ id, game: room.game, status: room.status, slow, turn: open.includes(seatOf(room, me)), left: room.deadline ? Math.max(0, room.deadline - env.now) : 0, others: named(room, me) });
  }
  return out.sort((a, b) => b.turn - a.turn);
}
/*
 * Games one may look at now: those of friends, and those between people who found each other by "find players" or in a
 * tournament. Who doesn't want to be seen online isn't shown here either.
 */
export async function liveGames(env) {
  const me = env.user.user_id;
  const hidden = await strangersOf(me);
  const friends = new Set((await db.all(sql`SELECT a.friend_id AS id FROM friends a JOIN friends b ON b.user_id = a.friend_id AND b.friend_id = a.user_id WHERE a.user_id = ${me} LIMIT 200`)).map((r) => Number(r.id)));
  const rows = await db.all(sql`SELECT id FROM rooms WHERE status = 'playing' AND updated_at > ${env.now - 90} AND game <> 'talk' ORDER BY updated_at DESC LIMIT 60`);
  const out = [];
  for (const { id } of rows) {
    const room = await loadRoom(id);
    const people = room ? room.seats.filter((s) => s && !s.bot).map((s) => s.id) : [];
    if (!people.length || people.includes(me) || people.some((x) => hidden.has(x))) continue;
    const friend = people.some((x) => friends.has(x));
    if (!friend && !room.opts.match && !room.opts.cup) continue;
    const shy = await db.get(sql`SELECT 1 AS x FROM profiles WHERE show_online = 0 AND user_id IN (${people.reduce((q, x) => (q ? sql`${q}, ${x}` : sql`${x}`), null)}) LIMIT 1`);
    if (shy) continue;
    out.push({ id, game: room.game, friend, ranked: !!room.opts.ranked, cup: !!room.opts.cup, seats: named(room) });
    if (out.length >= 20) break;
  }
  return out.sort((a, b) => b.friend - a.friend);
}
/* How many look at a room without playing in it. */
export async function watchers(room, env) {
  const r = await db.get(sql`SELECT count(*) AS n FROM profiles p JOIN users u ON u.user_id = p.user_id WHERE p.room = ${payloadFor(room.game, room.id)} AND u.last_seen > ${env.now - 20}
    AND p.user_id NOT IN (${room.seats.reduce((q, s) => sql`${q}, ${s ? s.id : 0}`, sql`0`)})`);
  return Number(r.n);
}

/* ---------- open voice rooms ---------- */

export async function talkRooms(env) {
  const rows = await db.all(sql`SELECT id FROM rooms WHERE status = 'playing' AND updated_at > ${env.now - 60} AND game = 'talk' ORDER BY lang = ${env.user.lang} DESC, created_at DESC LIMIT 20`);
  const out = [];
  for (const { id } of rows) {
    const room = await loadRoom(id);
    if (room && room.opts.open) out.push({ id, seats: view(room, env.user.user_id, env.now).seats.filter(Boolean).map((s) => ({ name: s.name, look: s.look, code: s.code })), size: room.seats.length });
  }
  return out.filter((r) => r.seats.length);
}

/* ---------- tournaments ---------- */

const parseCup = (r) => r && { ...r, id: Number(r.id), size: Number(r.size), creator: Number(r.creator), ver: Number(r.ver), created: Number(r.created_at), players: JSON.parse(r.players), tree: JSON.parse(r.tree) };
const loadCup = async (id) => parseCup(await db.get(sql`SELECT * FROM tourneys WHERE id = ${id}`));
async function saveCup(c, now) {
  const r = await db.run(sql`UPDATE tourneys SET status = ${c.status}, players = ${JSON.stringify(c.players)}, tree = ${JSON.stringify(c.tree)}, ver = ver + 1, updated_at = ${now} WHERE id = ${c.id} AND ver = ${c.ver}`);
  return r.rowsAffected > 0;
}
/* The room of a match: only these two may sit down in it. */
async function openMatch(c, m, env) {
  m.room = newRoomId();
  m.at = env.now;
  await ensureRoom({ id: m.room, game: c.game, lang: c.lang, opts: { size: GAME_SEATS[c.game][0], cup: c.id } });
  await db.run(sql`UPDATE rooms SET meta = ${JSON.stringify({ who: [c.players[m.a], c.players[m.b]] })} WHERE id = ${m.room}`);
}
async function callPlayers(c, m, env) {
  for (const id of [c.players[m.a], c.players[m.b]]) {
    const u = await getUser(id);
    if (!u || !Number(u.started) || Number(u.blocked)) continue;
    await send(env.tg, id, tr(u.lang, 'cup_ready', { game: tr(u.lang, `game_${c.game}`) }), [[openButton(await botInfo(env.tg), tr(u.lang, 'inline_play'), payloadFor(c.game, m.room))]], 'cup-ready');
  }
}
/* Brings the tournament up to date with its games: the one place where it moves on. */
async function refresh(c, env) {
  if (!c || c.status !== 'playing') return c;
  const fresh = [];
  let changed = false;
  const round = c.tree[c.tree.length - 1];
  for (const m of round) {
    if (m.w !== undefined) continue;
    const room = m.room ? await loadRoom(m.room) : null;
    const seatOfPlayer = (i) => (room ? room.seats.findIndex((s) => s && s.id === c.players[i]) : -1);
    if (room && room.status === 'finished') {
      const res = room.meta.result;
      if (res.draw || !res.winners.length) {
        await openMatch(c, m, env); /* once more */
        fresh.push(m);
      } else m.w = res.winners.includes(seatOfPlayer(m.a)) ? m.a : m.b;
      changed = true;
    } else if (!room || room.status === 'expired' || (room.status === 'waiting' && env.now > m.at + TOURNEY_WAIT_SEC)) {
      /* not there in time: the other one goes on; nobody came: the first */
      m.w = seatOfPlayer(m.b) >= 0 && seatOfPlayer(m.a) < 0 ? m.b : m.a;
      changed = true;
    }
  }
  const winners = round.map((m) => m.w);
  let champion = -1;
  if (winners.every((w) => w !== undefined)) {
    changed = true;
    if (winners.length === 1) {
      c.status = 'done';
      [champion] = winners;
    } else {
      const next = [];
      for (let i = 0; i < winners.length; i += 2) next.push({ a: winners[i], b: winners[i + 1] });
      for (const m of next) await openMatch(c, m, env);
      fresh.push(...next);
      c.tree.push(next);
    }
  }
  if (!changed) return c;
  if (!(await saveCup(c, env.now))) return loadCup(c.id); /* somebody else brought it up to date */
  for (const m of fresh) await callPlayers(c, m, env);
  if (champion >= 0) {
    const last = c.tree[c.tree.length - 1][0];
    await addCoins(c.players[champion], COINS.cup * c.size);
    await db.run(sql`UPDATE profiles SET cups = cups + 1 WHERE user_id = ${c.players[champion]}`);
    await addCoins(c.players[last.a === champion ? last.b : last.a], Math.floor((COINS.cup * c.size) / 3));
  }
  return c;
}
/* A game of a tournament is over (called by play.js). */
export async function cupGameOver(room, env) {
  await refresh(await loadCup(room.opts.cup), env);
}

async function cupView(c, env) {
  const me = env.user.user_id;
  const people = [];
  for (const id of c.players) {
    const r = await db.get(sql`SELECT p.*, u.first_name FROM profiles p LEFT JOIN users u ON u.user_id = p.user_id WHERE p.user_id = ${id}`);
    people.push({ name: shownName(r), code: r ? r.code : null, look: lookOf(r), me: id === me });
  }
  const mine = c.players.indexOf(me);
  const match = c.status === 'playing' && mine >= 0 ? c.tree[c.tree.length - 1].find((m) => m.w === undefined && (m.a === mine || m.b === mine)) : null;
  return {
    id: c.id, game: c.game, size: c.size, status: c.status, people, creator: c.creator === me, in: mine >= 0, prize: COINS.cup * c.size,
    tree: c.tree.map((round) => round.map((m) => ({ a: m.a, b: m.b, w: m.w === undefined ? null : m.w, left: m.w === undefined ? Math.max(0, m.at + TOURNEY_WAIT_SEC - env.now) : 0 }))),
    play: match ? match.room : null,
  };
}
export async function newCup(input, env) {
  const me = env.user.user_id;
  if (!RANKED_GAMES.includes(input.game)) throw fail('BAD_GAME');
  if (!TOURNEY_SIZES.includes(input.size)) throw fail('BAD_OPTS');
  await db.run(sql`UPDATE tourneys SET status = 'closed', ver = ver + 1 WHERE id IN (SELECT id FROM tourneys WHERE status = 'open' AND updated_at < ${env.now - 86400} LIMIT 20)`);
  const old = await db.get(sql`SELECT count(*) AS n FROM tourneys WHERE creator = ${me} AND status = 'open'`);
  if (Number(old.n) >= 2) throw fail('TOO_MANY');
  const r = await db.run(sql`INSERT INTO tourneys (game, size, creator, players, lang, created_at, updated_at) VALUES (${input.game}, ${input.size}, ${me}, ${JSON.stringify([me])}, ${env.user.lang}, ${env.now}, ${env.now}) RETURNING id`);
  return cupView(await loadCup(Number(r.rows[0].id)), env);
}
/* in: true takes a place (the last one starts the tournament), false gives it back while it hasn't begun. */
export async function enterCup(input, env) {
  const me = env.user.user_id;
  for (let i = 0; i < 3; i += 1) {
    const c = await loadCup(whole(input.id));
    if (!c) throw fail('NO_CUP');
    const at = c.players.indexOf(me);
    if ((at >= 0) === (input.in !== false)) return cupView(await refresh(c, env), env);
    if (c.status !== 'open') throw fail('CUP_BEGUN');
    if (at >= 0) {
      c.players.splice(at, 1);
      if (!c.players.length) c.status = 'closed';
    } else c.players.push(me);
    await profileOf(me);
    if (c.players.length === c.size) {
      for (let k = c.players.length - 1; k > 0; k -= 1) {
        const j = Math.floor(Math.random() * (k + 1));
        [c.players[k], c.players[j]] = [c.players[j], c.players[k]];
      }
      c.status = 'playing';
      c.tree = [Array.from({ length: c.size / 2 }, (_, k) => ({ a: k * 2, b: k * 2 + 1 }))];
      for (const m of c.tree[0]) await openMatch(c, m, env);
    }
    if (await saveCup(c, env.now)) {
      if (c.status === 'playing') for (const m of c.tree[0]) await callPlayers(c, m, env);
      return cupView(c, env);
    }
  }
  throw fail('BUSY');
}
export async function cupPage(input, env) {
  const c = await refresh(await loadCup(whole(input.id)), env);
  if (!c) throw fail('NO_CUP');
  return cupView(c, env);
}
/* Mine first, then those one can still enter, then the last ones played. */
export async function cups(env) {
  const me = env.user.user_id;
  const rows = await db.all(sql`SELECT * FROM tourneys WHERE status <> 'closed' AND updated_at > ${env.now - 3 * 86400} ORDER BY id DESC LIMIT 60`);
  const all = rows.map(parseCup).map((c) => ({ id: c.id, game: c.game, size: c.size, n: c.players.length, status: c.status, in: c.players.includes(me) }));
  const order = (c) => (c.in && c.status !== 'done' ? 0 : c.status === 'open' ? 1 : c.status === 'playing' ? 2 : 3);
  return all.sort((a, b) => order(a) - order(b) || b.id - a.id).slice(0, 30);
}
