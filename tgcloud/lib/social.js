/*
 * People: what a player shows of themself (name, face, colours), coins that are only earned and only buy looks,
 * the quests of the day, badges, friends, who is blocked or reported, and the rating of the month.
 * rooms.js and solo.js tell it when a game is over; the endpoint is endpoints/social.js (with lib/clubs.js:
 * chats, groups, tournaments).
 *
 * Nobody's Telegram id leaves the server: a player is known to others by `code`, eight letters and digits.
 * Coins change in one statement that also checks that there are enough, so two taps can't spend them twice.
 */
import { db } from 'sdk';
import { sql } from 'sdk/db';
import { BADGES, CATEGORIES, COINS, DAILY_COINS, FREE_ITEMS, INVITES_PAID, itemOf, LEAGUE, levelOf, NICK_MAX, ONLINE_SEC, QUESTS, RATING, REPORT_REASONS, SHOP } from './config.js';
import { nowSec } from './store.js';

export const dayOf = (t) => Math.floor(t / 86400); /* days since 1970, UTC */
/* The season a moment is in, as YYYYMM (UTC). */
export function seasonOf(t) {
  const d = new Date(t * 1000);
  return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1;
}
export const seasonLeft = (t) => {
  const d = new Date(t * 1000);
  return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000) - t;
};

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 8 }, () => CODE[Math.floor(Math.random() * CODE.length)]).join('');
export const validCode = (c) => typeof c === 'string' && /^[A-Z2-9]{8}$/.test(c);

/* ---------- a player's own row ---------- */

const list = (s) => { try { const v = JSON.parse(s || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const object = (s) => { try { const v = JSON.parse(s || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };

/* The player's row, made when it is first needed. */
export async function profileOf(userId) {
  let row = await db.get(sql`SELECT * FROM profiles WHERE user_id = ${userId}`);
  for (let i = 0; !row && i < 5; i += 1) {
    await db.run(sql`INSERT INTO profiles (user_id, code, coins, created_at) VALUES (${userId}, ${newCode()}, ${COINS.start}, ${nowSec()}) ON CONFLICT DO NOTHING`);
    row = await db.get(sql`SELECT * FROM profiles WHERE user_id = ${userId}`);
  }
  return row;
}
export async function byCode(code) {
  if (!validCode(code)) return null;
  return db.get(sql`SELECT p.*, u.first_name, u.last_seen, u.started, u.blocked, u.lang FROM profiles p LEFT JOIN users u ON u.user_id = p.user_id WHERE p.code = ${code}`);
}
/* What others see next to a name: { face, frame, bubble } (only what is set). */
export function lookOf(row) {
  const look = object(row && row.look);
  const out = {};
  for (const slot of ['face', 'frame', 'bubble']) if (look[slot]) out[slot] = look[slot];
  return out;
}
export const shownName = (row) => String((row && (row.nick || row.first_name)) || 'Player').slice(0, 32);
/* The Telegram user as they sit down in a room: with the name and the looks they chose here. */
export async function asSeat(from, userId) {
  const p = await profileOf(userId);
  return { ...from, first_name: p.nick || from.first_name, code: p.code, look: lookOf(p) };
}

/* ---------- coins, daily quests ---------- */

export async function addCoins(userId, n) {
  await profileOf(userId);
  await db.run(sql`UPDATE profiles SET coins = coins + ${n} WHERE user_id = ${userId}`);
}

/* The three quests of a player's day: the same ones all day, different from player to player. */
export function questsFor(userId, day) {
  const pool = QUESTS.map((q) => q.id);
  let h = (userId % 1000003) * 31 + day * 7919;
  const out = [];
  while (out.length < 3) {
    h = (h * 48271 + 11) % 2147483647;
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  return out;
}
function today(row, day) {
  const d = object(row.daily);
  return d.day === day ? d : { day, n: {}, got: [] };
}
export function dailyView(row, t) {
  const day = dayOf(t);
  const d = today(row, day);
  const streak = Number(row.streak_day) >= day - 1 ? Number(row.streak) : 0;
  return {
    left: (day + 1) * 86400 - t,
    gift: Number(row.streak_day) === day ? 0 : DAILY_COINS[Math.min(streak, DAILY_COINS.length - 1)],
    streak,
    quests: questsFor(Number(row.user_id), day).map((id) => {
      const q = QUESTS.find((x) => x.id === id);
      return { id, need: q.need, coins: q.coins, n: Math.min(q.need, d.n[id] || 0), got: d.got.includes(id) };
    }),
  };
}
/* Once a day; coming back every day makes it grow. Gives the coins, or 0 when today's are taken. */
export async function takeDaily(userId, t) {
  const day = dayOf(t);
  const row = await profileOf(userId);
  const { gift, streak } = dailyView(row, t);
  if (!gift) return 0;
  const r = await db.run(sql`UPDATE profiles SET coins = coins + ${gift}, streak = ${streak + 1}, best_streak = MAX(best_streak, ${streak + 1}), streak_day = ${day}
    WHERE user_id = ${userId} AND streak_day <> ${day}`);
  return r.rowsAffected ? gift : 0;
}
export async function claimQuest(userId, id, t) {
  const row = await profileOf(userId);
  const q = dailyView(row, t).quests.find((x) => x.id === id);
  if (!q || q.got || q.n < q.need) return 0;
  const d = today(row, dayOf(t));
  d.got.push(id);
  const r = await db.run(sql`UPDATE profiles SET coins = coins + ${q.coins}, daily = ${JSON.stringify(d)} WHERE user_id = ${userId} AND daily = ${row.daily}`);
  return r.rowsAffected ? q.coins : 0;
}

/* One finished game: towards the quests, the level and the coins. what: { game, won, people (real opponents), solo }. Gives the coins won. */
export async function countGame(userId, { game, won = false, people = false, solo = false }, t) {
  for (let i = 0; i < 3; i += 1) {
    const row = await profileOf(userId);
    const d = today(row, dayOf(t));
    const hit = {
      play: true, win: won, people, solo,
      card: CATEGORIES.card.includes(game), board: CATEGORIES.board.includes(game), sport: CATEGORIES.sport.includes(game), word: CATEGORIES.word.includes(game), battle: CATEGORIES.battle.includes(game),
    };
    for (const q of QUESTS) if (hit[q.what]) d.n[q.id] = Math.min(q.need, (d.n[q.id] || 0) + 1);
    const coins = people ? (won ? COINS.win : COINS.game) : 0;
    const r = await db.run(sql`UPDATE profiles SET daily = ${JSON.stringify(d)}, done = done + 1, xp = xp + ${solo ? 5 : won ? 20 : 10}, coins = coins + ${coins}
      WHERE user_id = ${userId} AND daily = ${row.daily}`);
    if (r.rowsAffected) {
      await addWeek(userId, (solo ? 1 : won ? 4 : 2) * (people ? 3 : 1), t);
      if (Number(row.ref) && !Number(row.ref_paid)) await payInvite(userId, Number(row.ref));
      return coins;
    }
  }
  return 0;
}

/* ---------- who brought whom ---------- */

const NEWCOMER_SEC = 86400;
/* A newcomer came by `other`'s invitation: the inviter asks to be friends; the coins come with the newcomer's first game. */
export async function cameBy(user, other, t) {
  const me = Number(user.user_id);
  if (me === other || t - Number(user.first_seen) > NEWCOMER_SEC || await blocked(me, other)) return false;
  await profileOf(me);
  const inviter = await db.get(sql`SELECT first_seen FROM users WHERE user_id = ${other}`);
  if (!inviter || Number(inviter.first_seen) > Number(user.first_seen)) return false;
  const r = await db.run(sql`UPDATE profiles SET ref = ${other} WHERE user_id = ${me} AND ref = 0 AND done = 0`);
  if (!r.rowsAffected) return false;
  await befriend(other, me, t);
  return true;
}
async function payInvite(me, other) {
  const r = await db.run(sql`UPDATE profiles SET ref_paid = 1, coins = coins + ${COINS.welcome} WHERE user_id = ${me} AND ref_paid = 0`);
  if (!r.rowsAffected) return;
  const n = await db.get(sql`SELECT count(*) AS n FROM profiles WHERE ref = ${other} AND ref_paid = 1`);
  if (Number(n.n) <= INVITES_PAID) await addCoins(other, COINS.invite);
}

/* ---------- the league of the week ---------- */

export const weekOf = (t) => Math.floor((Math.floor(t / 86400) + 3) / 7); /* from Monday, UTC */
const weekLeft = (t) => ((weekOf(t) + 1) * 7 - 3) * 86400 - t;
const inPack = (w) => sql`week = ${w.week} AND tier = ${w.tier} AND pack = ${w.pack} AND pts > 0`;

/* The player's last week before this one, settled (once: the coins come with it). Gives { tier, rank, n, next, coins, fresh } or null. */
async function settleWeek(userId, t) {
  const w = await db.get(sql`SELECT * FROM weeks WHERE user_id = ${userId} AND week < ${weekOf(t)} ORDER BY week DESC LIMIT 1`);
  if (!w) return null;
  const n = Number((await db.get(sql`SELECT count(*) AS n FROM weeks WHERE ${inPack(w)}`)).n);
  const rank = Number((await db.get(sql`SELECT count(*) AS n FROM weeks WHERE ${inPack(w)} AND pts > ${w.pts}`)).n) + 1;
  const tier = Number(w.tier);
  let next = tier;
  if (rank <= LEAGUE.up && Number(w.pts) >= LEAGUE.least * (tier + 1)) next = Math.min(LEAGUE.tiers.length - 1, tier + 1);
  else if (n >= LEAGUE.small && rank > n - LEAGUE.down) next = Math.max(0, tier - 1);
  const coins = n >= 3 && rank <= 3 ? COINS.league[rank - 1] : 0;
  let fresh = false;
  if (!Number(w.done)) {
    fresh = (await db.run(sql`UPDATE weeks SET done = 1 WHERE id = ${w.id} AND done = 0`)).rowsAffected > 0;
    if (fresh && coins) await addCoins(userId, coins);
  }
  /* who stayed away for weeks comes back a little lower */
  return { tier, rank, n, next: Math.max(0, next - Math.max(0, weekOf(t) - Number(w.week) - 1)), coins, fresh };
}
async function addWeek(userId, pts, t) {
  const week = weekOf(t);
  const r = await db.run(sql`UPDATE weeks SET pts = pts + ${pts}, at = ${t} WHERE user_id = ${userId} AND week = ${week}`);
  if (r.rowsAffected) return;
  const last = await settleWeek(userId, t);
  const tier = last ? last.next : 0;
  const n = Number((await db.get(sql`SELECT count(*) AS n FROM weeks WHERE week = ${week} AND tier = ${tier}`)).n);
  await db.run(sql`INSERT INTO weeks (user_id, week, tier, pack, pts, at) VALUES (${userId}, ${week}, ${tier}, ${Math.floor(n / LEAGUE.pack)}, ${pts}, ${t})
    ON CONFLICT(user_id, week) DO UPDATE SET pts = weeks.pts + excluded.pts`);
}
/* The player's pack of this week, and how the last one ended (`last`, with `fresh` when they hadn't seen it). */
export async function leaguePage(userId, t) {
  const week = weekOf(t);
  const last = await settleWeek(userId, t);
  const mine = await db.get(sql`SELECT * FROM weeks WHERE user_id = ${userId} AND week = ${week}`);
  const rows = mine ? await db.all(sql`SELECT w.user_id, w.pts, p.code, p.nick, p.look, u.first_name FROM weeks w LEFT JOIN profiles p ON p.user_id = w.user_id LEFT JOIN users u ON u.user_id = w.user_id
    WHERE w.week = ${week} AND w.tier = ${mine.tier} AND w.pack = ${mine.pack} ORDER BY w.pts DESC, w.at LIMIT ${LEAGUE.pack + 10}`) : [];
  const tier = mine ? Number(mine.tier) : last ? last.next : 0;
  return {
    tier, need: LEAGUE.least * (tier + 1), left: weekLeft(t), last,
    rows: rows.map((r) => ({ code: r.code, name: shownName(r), look: lookOf(r), pts: Number(r.pts), me: Number(r.user_id) === userId })),
  };
}

/* ---------- the last games, and who won against whom ---------- */

/*
 * A finished game goes into the list of everyone who played (`hs`: their seats); `tape`: its recording. `people`: it
 * counted, so the two sides' record against each other changes too. Gives the recording's id (0: there is none).
 */
export async function keepGame({ game, seats, hs, result, tape, people }, t) {
  const shown = seats.map((s) => (s ? { name: s.name, code: s.code || null, look: s.look || null, bot: !!s.bot && !s.guest } : null));
  let id = 0;
  if (tape && tape.acts.length && hs.length) {
    const r = await db.run(sql`INSERT INTO tapes (game, seats, result, tape, at) VALUES (${game}, ${JSON.stringify(shown)}, ${JSON.stringify(result)}, ${JSON.stringify(tape)}, ${t}) RETURNING id`);
    id = Number(r.rows[0].id);
  }
  const won = (i) => result.winners.includes(i);
  for (const i of hs) {
    const others = shown.filter((s, k) => s && k !== i).map((s) => ({ name: s.name, code: s.code, bot: s.bot }));
    await db.run(sql`INSERT INTO history (user_id, game, res, others, seat, tape, at) VALUES (${seats[i].id}, ${game}, ${result.draw ? 2 : won(i) ? 1 : 0}, ${JSON.stringify(others)}, ${i}, ${id}, ${t})`);
    if (!people || result.coop) continue;
    for (const j of hs) {
      if (j === i || (!result.draw && won(i) === won(j))) continue;
      const [w, l, d] = result.draw ? [0, 0, 1] : won(i) ? [1, 0, 0] : [0, 1, 0];
      await db.run(sql`INSERT INTO rivals (user_id, other_id, wins, losses, draws) VALUES (${seats[i].id}, ${seats[j].id}, ${w}, ${l}, ${d})
        ON CONFLICT(user_id, other_id) DO UPDATE SET wins = wins + excluded.wins, losses = losses + excluded.losses, draws = draws + excluded.draws`);
    }
  }
  return id;
}
export async function historyOf(userId) {
  const rows = await db.all(sql`SELECT * FROM history WHERE user_id = ${userId} ORDER BY id DESC LIMIT 40`);
  return rows.map((r) => ({ id: Number(r.id), game: r.game, res: Number(r.res), others: list(r.others), tape: Number(r.tape), at: Number(r.at) }));
}
/* A recording, for someone who played in it. */
export async function tapeOf(userId, id) {
  const h = Number.isInteger(id) && id > 0 ? await db.get(sql`SELECT seat FROM history WHERE user_id = ${userId} AND tape = ${id} LIMIT 1`) : null;
  const r = h ? await db.get(sql`SELECT * FROM tapes WHERE id = ${id}`) : null;
  if (!r) return null;
  return { game: r.game, seat: Number(h.seat), seats: JSON.parse(r.seats), result: JSON.parse(r.result), tape: JSON.parse(r.tape), at: Number(r.at) };
}
/* My games against one other player: { wins, losses, draws } */
export async function against(me, other) {
  const r = await db.get(sql`SELECT wins, losses, draws FROM rivals WHERE user_id = ${me} AND other_id = ${other}`);
  return r ? { wins: Number(r.wins), losses: Number(r.losses), draws: Number(r.draws) } : null;
}

/* ---------- looks ---------- */

/* { ok } or { code } */
export async function buy(userId, id) {
  const it = itemOf(id);
  if (!it) return { code: 'BAD_ITEM' };
  const row = await profileOf(userId);
  const items = list(row.items);
  if (!it.price || items.includes(id)) return { code: 'HAVE_IT' };
  const r = await db.run(sql`UPDATE profiles SET coins = coins - ${it.price}, items = ${JSON.stringify(items.concat([id]))}
    WHERE user_id = ${userId} AND coins >= ${it.price} AND items = ${row.items}`);
  return r.rowsAffected ? { ok: true } : { code: 'NO_COINS' };
}
/* Pays for an item and puts it among a friend's things. */
export async function give(userId, target, id) {
  const it = itemOf(id);
  if (!it || !it.price) return { code: 'BAD_ITEM' };
  const have = list(target.items);
  if (have.includes(id)) return { code: 'THEY_HAVE_IT' };
  const paid = await db.run(sql`UPDATE profiles SET coins = coins - ${it.price} WHERE user_id = ${userId} AND coins >= ${it.price}`);
  if (!paid.rowsAffected) return { code: 'NO_COINS' };
  const r = await db.run(sql`UPDATE profiles SET items = ${JSON.stringify(have.concat([id]))} WHERE user_id = ${target.user_id} AND items = ${target.items}`);
  if (r.rowsAffected) return { ok: true };
  await db.run(sql`UPDATE profiles SET coins = coins + ${it.price} WHERE user_id = ${userId}`); /* their things changed at the same moment */
  return { code: 'BUSY' };
}
export async function wear(userId, slot, id) {
  if (!SHOP[slot]) return { code: 'BAD_ITEM' };
  const row = await profileOf(userId);
  const look = object(row.look);
  if (!id) delete look[slot];
  else {
    const it = itemOf(id);
    if (!it || it.slot !== slot) return { code: 'BAD_ITEM' };
    if (!FREE_ITEMS.includes(id) && !list(row.items).includes(id)) return { code: 'NOT_YOURS' };
    look[slot] = id;
  }
  await db.run(sql`UPDATE profiles SET look = ${JSON.stringify(look)} WHERE user_id = ${userId}`);
  return { ok: true };
}
/* A name for this app; empty: the Telegram name again. `clean` is chat.js's cleanText. */
export async function rename(userId, text, clean) {
  const nick = Array.from(clean(text)).slice(0, NICK_MAX).join('').trim();
  if (nick && (Array.from(nick).length < 2 || !/[\p{L}\p{N}]/u.test(nick))) return { code: 'BAD_NAME' };
  if (/https?:|www\.|t\.me|@/i.test(nick)) return { code: 'BAD_NAME' };
  await profileOf(userId);
  await db.run(sql`UPDATE profiles SET nick = ${nick || null} WHERE user_id = ${userId}`);
  return { ok: true };
}

/* ---------- friends ---------- */

/* One row means "asked"; a row in each direction: friends. */
export async function isFriend(a, b) {
  const r = await db.get(sql`SELECT count(*) AS n FROM friends WHERE (user_id = ${a} AND friend_id = ${b}) OR (user_id = ${b} AND friend_id = ${a})`);
  return Number(r.n) === 2;
}
/* none, asked (by me), asks (me), friends */
export async function bond(me, other) {
  const rows = await db.all(sql`SELECT user_id FROM friends WHERE (user_id = ${me} AND friend_id = ${other}) OR (user_id = ${other} AND friend_id = ${me}) LIMIT 2`);
  if (rows.length === 2) return 'friends';
  return rows.length ? (Number(rows[0].user_id) === me ? 'asked' : 'asks') : 'none';
}
export async function befriend(me, other, t) {
  if (me === other) return { code: 'BAD_PLAYER' };
  if (await blocked(me, other)) return { code: 'BLOCKED' };
  const n = await db.get(sql`SELECT count(*) AS n FROM friends WHERE user_id = ${me}`);
  if (Number(n.n) >= 200) return { code: 'TOO_MANY' };
  const r = await db.run(sql`INSERT INTO friends (user_id, friend_id, at) VALUES (${me}, ${other}, ${t}) ON CONFLICT DO NOTHING`);
  return { bond: await bond(me, other), fresh: r.rowsAffected > 0 };
}
/* Takes back a request, says no to one, or ends a friendship. */
export async function unfriend(me, other) {
  await db.run(sql`DELETE FROM friends WHERE (user_id = ${me} AND friend_id = ${other}) OR (user_id = ${other} AND friend_id = ${me})`);
}
const person = (r, t) => ({ code: r.code, name: shownName(r), look: lookOf(r), level: levelOf(Number(r.xp)), online: Number(r.show_online) === 1 && Number(r.last_seen) > t - ONLINE_SEC });
/* { friends: [{ …, room, at }], asks: who wants to be my friend } */
export async function friendsOf(me, t) {
  const rows = await db.all(sql`SELECT p.*, u.first_name, u.last_seen, f.user_id AS asker, EXISTS (SELECT 1 FROM friends b WHERE b.user_id = ${me} AND b.friend_id = f.user_id) AS mine
    FROM friends f JOIN profiles p ON p.user_id = f.user_id LEFT JOIN users u ON u.user_id = f.user_id
    WHERE f.friend_id = ${me} ORDER BY u.last_seen DESC LIMIT 200`);
  const friends = rows.filter((r) => Number(r.mine));
  return { friends: friends.map((r) => { const p = person(r, t); return { ...p, room: p.online ? r.room || null : null }; }), asks: rows.filter((r) => !Number(r.mine)).map((r) => person(r, t)) };
}
/* Where a player is now (a start payload), for their friends' list. */
export const setRoom = (userId, payload) => db.run(sql`UPDATE profiles SET room = ${payload} WHERE user_id = ${userId}`);

/* ---------- keeping the peace ---------- */

/* Whether either of the two has blocked the other. */
export async function blocked(a, b) {
  return !!(await db.get(sql`SELECT 1 AS x FROM blocks WHERE (user_id = ${a} AND target_id = ${b}) OR (user_id = ${b} AND target_id = ${a}) LIMIT 1`));
}
/* Everyone this player has blocked or is blocked by: they never meet. */
export async function strangersOf(me) {
  const rows = await db.all(sql`SELECT target_id AS id FROM blocks WHERE user_id = ${me} UNION SELECT user_id FROM blocks WHERE target_id = ${me} LIMIT 1000`);
  return new Set(rows.map((r) => Number(r.id)));
}
export async function setBlock(me, other, on, t) {
  if (me === other) return;
  if (!on) {
    await db.run(sql`DELETE FROM blocks WHERE user_id = ${me} AND target_id = ${other}`);
    return;
  }
  await unfriend(me, other);
  await db.run(sql`INSERT INTO blocks (user_id, target_id, at) VALUES (${me}, ${other}, ${t}) ON CONFLICT DO NOTHING`);
}
export async function blockList(me) {
  const rows = await db.all(sql`SELECT p.*, u.first_name, u.last_seen FROM blocks b JOIN profiles p ON p.user_id = b.target_id LEFT JOIN users u ON u.user_id = p.user_id WHERE b.user_id = ${me} ORDER BY b.id DESC LIMIT 200`);
  return rows.map((r) => ({ code: r.code, name: shownName(r), look: lookOf(r) }));
}
const MUTE_AT = 3; /* different people who report someone within a day … */
const MUTE_SEC = 12 * 3600; /* … silence them in the public chats this long, until the owner has looked */
/* One report per pair and day. The last things they wrote go with it. */
export async function report(me, other, reason, t) {
  if (me === other || !REPORT_REASONS.includes(reason)) return { code: 'BAD_ACTION' };
  const old = await db.get(sql`SELECT 1 AS x FROM reports WHERE user_id = ${me} AND target_id = ${other} AND at > ${t - 86400} LIMIT 1`);
  if (old) return { ok: true };
  const said = await db.all(sql`SELECT text FROM messages WHERE user_id = ${other} AND at > ${t - 86400} AND text <> '' AND substr(room, 1, 2) <> 'd:' ORDER BY id DESC LIMIT 4`);
  await db.run(sql`INSERT INTO reports (user_id, target_id, reason, note, at) VALUES (${me}, ${other}, ${reason}, ${said.reverse().map((m) => m.text).join(' | ').slice(0, 600)}, ${t})`);
  const n = await db.get(sql`SELECT count(DISTINCT user_id) AS n FROM reports WHERE target_id = ${other} AND done = 0 AND at > ${t - 86400}`);
  if (Number(n.n) >= MUTE_AT) {
    await profileOf(other);
    await db.run(sql`UPDATE profiles SET muted_until = MAX(muted_until, ${t + MUTE_SEC}) WHERE user_id = ${other}`);
  }
  return { ok: true };
}
export async function openReports(limit = 6) {
  return db.all(sql`SELECT r.target_id, count(*) AS n, group_concat(DISTINCT r.reason) AS reasons, max(r.id) AS id, max(r.note) AS note, u.first_name, p.nick, p.code, p.muted_until
    FROM reports r LEFT JOIN users u ON u.user_id = r.target_id LEFT JOIN profiles p ON p.user_id = r.target_id
    WHERE r.done = 0 GROUP BY r.target_id ORDER BY id DESC LIMIT ${limit}`);
}
/* The owner has looked: `mute` seconds of silence in the public chats, or none. */
export async function settleReports(target, mute, t) {
  await db.run(sql`UPDATE reports SET done = 1 WHERE target_id = ${target} AND done = 0`);
  await profileOf(target);
  await db.run(sql`UPDATE profiles SET muted_until = ${mute ? t + mute : 0} WHERE user_id = ${target}`);
}

/* ---------- the rating of the month ---------- */

const expected = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));
/* How many points the winner takes from the loser; a draw moves the better one down. */
export function eloChange(a, b, score) {
  return Math.round(RATING.k * (score - expected(a, b)));
}
async function ratingRow(userId, game, season) {
  await db.run(sql`INSERT INTO ratings (user_id, game, season, rating) VALUES (${userId}, ${game}, ${season}, ${RATING.start}) ON CONFLICT DO NOTHING`);
  const r = await db.get(sql`SELECT rating FROM ratings WHERE user_id = ${userId} AND game = ${game} AND season = ${season}`);
  return Number(r.rating);
}
/* A rated duel: score 1 (a won), 0, or 0.5. Gives the two changes; 0 once the same two have met RATING.pairs times in a day. */
export async function rate(game, a, b, score, t) {
  const season = seasonOf(t);
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const met = await db.get(sql`SELECT count(*) AS n FROM duels WHERE a = ${lo} AND b = ${hi} AND at > ${t - 86400}`);
  const [ra, rb] = [await ratingRow(a, game, season), await ratingRow(b, game, season)];
  const free = Number(met.n) < RATING.pairs;
  const d = free ? eloChange(ra, rb, score) : 0;
  await db.run(sql`INSERT INTO duels (game, a, b, winner, at) VALUES (${game}, ${lo}, ${hi}, ${score === 0.5 ? 0 : score === 1 ? a : b}, ${t})`);
  for (const [u, x, won] of [[a, d, score === 1], [b, -d, score === 0]]) {
    await db.run(sql`UPDATE ratings SET rating = MAX(${RATING.floor}, rating + ${x}), played = played + 1, wins = wins + ${won ? 1 : 0}, updated_at = ${t} WHERE user_id = ${u} AND game = ${game} AND season = ${season}`);
  }
  return [d, -d];
}
export async function ratedTop(game, userId, t) {
  const season = seasonOf(t);
  const top = await db.all(sql`SELECT r.user_id, r.rating AS score, r.wins, r.played, u.first_name, p.nick, p.look, p.code FROM ratings r
    LEFT JOIN users u ON u.user_id = r.user_id LEFT JOIN profiles p ON p.user_id = r.user_id
    WHERE r.game = ${game} AND r.season = ${season} AND r.played > 0 ORDER BY r.rating DESC, r.wins DESC, r.user_id LIMIT 20`);
  const me = await db.get(sql`SELECT rating, played FROM ratings WHERE user_id = ${userId} AND game = ${game} AND season = ${season}`);
  const rank = me && Number(me.played) ? Number((await db.get(sql`SELECT count(*) AS n FROM ratings WHERE game = ${game} AND season = ${season} AND played > 0 AND rating > ${me.rating}`)).n) + 1 : 0;
  return { top, me: me ? Number(me.rating) : 0, rank, season, left: seasonLeft(t) };
}
/*
 * The seasons that ended since the player was last here: whoever finished among the first three of a game (with at
 * least RATING.least games) keeps that as an honour and gets coins. Done when the player comes, as nothing runs by itself.
 */
export async function settleSeasons(userId, t) {
  const row = await profileOf(userId);
  const now = seasonOf(t);
  if (Number(row.season) === now) return [];
  const mine = await db.all(sql`SELECT game, season, rating FROM ratings WHERE user_id = ${userId} AND season < ${now} AND season >= ${Number(row.season)} AND played >= ${RATING.least} LIMIT 60`);
  const won = [];
  for (const r of mine) {
    const above = await db.get(sql`SELECT count(*) AS n FROM ratings WHERE game = ${r.game} AND season = ${r.season} AND played >= ${RATING.least} AND rating > ${r.rating}`);
    if (Number(above.n) < 3) won.push({ s: Number(r.season), g: r.game, r: Number(above.n) + 1 });
  }
  const coins = won.reduce((s, h) => s + COINS.season[h.r - 1], 0);
  const done = await db.run(sql`UPDATE profiles SET season = ${now}, honors = ${JSON.stringify(list(row.honors).concat(won).slice(-30))}, coins = coins + ${coins} WHERE user_id = ${userId} AND season = ${row.season}`);
  return done.rowsAffected ? won : [];
}

/* ---------- after a game in a room ---------- */

/*
 * seats: [{ id, seat }] of the people who played; `people`: real opponents on both sides. Gives what each seat
 * gained, for the result sheet: { <seat>: { coins, rating } }.
 */
export async function afterGame({ game, ranked, seats, winners, draw, people }, t) {
  const gain = {};
  for (const { id, seat } of seats) gain[seat] = { coins: await countGame(id, { game, won: winners.includes(seat), people }, t) };
  if (ranked && people && seats.length === 2) {
    const [a, b] = seats;
    const d = await rate(game, a.id, b.id, draw ? 0.5 : winners.includes(a.seat) ? 1 : 0, t);
    gain[a.seat].rating = d[0];
    gain[b.seat].rating = d[1];
  }
  return gain;
}

/* ---------- what a player's page shows ---------- */

/* Counted from what is there, so nothing can be missed or given twice. */
async function tally(row) {
  const s = await db.get(sql`SELECT COALESCE(SUM(wins), 0) AS wins, count(*) AS kinds FROM stats WHERE user_id = ${row.user_id}`);
  const f = await db.get(sql`SELECT count(*) AS n FROM friends a JOIN friends b ON b.user_id = a.friend_id AND b.friend_id = a.user_id WHERE a.user_id = ${row.user_id}`);
  const c = await db.get(sql`SELECT wins FROM stats WHERE user_id = ${row.user_id} AND game = 'codeword'`);
  return { done: Number(row.done), wins: Number(s.wins), kinds: Number(s.kinds), friends: Number(f.n), streak: Number(row.best_streak), words: c ? Number(c.wins) : 0, cups: Number(row.cups), level: levelOf(Number(row.xp)), honors: list(row.honors).length };
}
export async function pageOf(row, t) {
  const n = await tally(row);
  const best = await db.all(sql`SELECT game, played, wins FROM stats WHERE user_id = ${row.user_id} ORDER BY wins DESC, played DESC LIMIT 5`);
  const rated = await db.all(sql`SELECT game, rating, played, wins FROM ratings WHERE user_id = ${row.user_id} AND season = ${seasonOf(t)} AND played > 0 ORDER BY rating DESC LIMIT 5`);
  return {
    ...person(row, t), xp: Number(row.xp), done: n.done, wins: n.wins, friends: n.friends, since: Number(row.created_at),
    badges: BADGES.map((b) => ({ id: b.id, icon: b.icon, n: Math.min(n[b.what], b.need), need: b.need })),
    honors: list(row.honors),
    games: best.map((r) => ({ game: r.game, played: Number(r.played), wins: Number(r.wins) })),
    rated: rated.map((r) => ({ game: r.game, rating: Number(r.rating), played: Number(r.played), wins: Number(r.wins) })),
  };
}
/* My own: also the purse, what I own and the quests. */
export async function myPage(userId, t) {
  const won = await settleSeasons(userId, t);
  await profileOf(userId);
  const row = await db.get(sql`SELECT p.*, u.first_name, u.last_seen FROM profiles p LEFT JOIN users u ON u.user_id = p.user_id WHERE p.user_id = ${userId}`);
  return {
    ...(await pageOf(row, t)), nick: row.nick || '', coins: Number(row.coins), items: list(row.items), look: object(row.look),
    daily: dailyView(row, t), showOnline: Number(row.show_online) === 1, calls: Number(row.calls) === 1,
    invited: Number((await db.get(sql`SELECT count(*) AS n FROM profiles WHERE ref = ${userId} AND ref_paid = 1`)).n), muted: Math.max(0, Number(row.muted_until) - t), won,
  };
}
export const setCalls = (userId, on) => db.run(sql`UPDATE profiles SET calls = ${on ? 1 : 0} WHERE user_id = ${userId}`);
export const setOnline = (userId, on) => db.run(sql`UPDATE profiles SET show_online = ${on ? 1 : 0} WHERE user_id = ${userId}`);
