/*
 * The chat of a room: everyone with a seat can write, from the lobby to long after the game. Messages are
 * kept apart from the room's state, so writing never gets in the way of a move: a message only raises
 * rooms.msgs (the newest message's id), which the polling call compares with what the player has.
 * A game may silence a player for a while (chatOk in the rules): the dead in Werewolf, whoever is drawing.
 */
import { db } from 'sdk';
import { sql } from 'sdk/db';
import { CHAT_KEEP, CHAT_MAX, CHAT_PHRASES, VOICE_SIGNAL_MAX } from './config.js';
import { fail } from './endpoint.js';
import { loadRoom, MODS, seatOf, validRoomId } from './rooms.js';

const BURST = 5; /* at most this many messages … */
const BURST_SEC = 8; /* … in this many seconds */

/* One line of plain text: no control characters, no direction overrides (they could garble other lines). */
export function cleanText(s) {
  const text = String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/[\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/ {2,}/g, ' ').trim();
  return Array.from(text).slice(0, CHAT_MAX).join('');
}

/* Messages after `id`, oldest first (at most the last 60); not those of people the reader has blocked. */
export async function messagesAfter(room, id, userId) {
  const rows = await db.all(sql`SELECT id, user_id, name, seat, text, phrase, at FROM messages WHERE room = ${room} AND id > ${id}
    AND user_id NOT IN (SELECT target_id FROM blocks WHERE user_id = ${userId}) ORDER BY id DESC LIMIT 60`);
  return rows.reverse().map((m) => ({
    id: Number(m.id), me: Number(m.user_id) === userId, name: m.name, seat: Number(m.seat), text: m.text, phrase: Number(m.phrase), at: Number(m.at),
  }));
}

/* ---------- voice ---------- */

const canTalk = (room) => !!room.opts.voice && ['playing', 'finished'].includes(room.status);

/* The id of the newest signal: a device that comes in starts after it. */
export async function lastSignal(room) {
  if (!canTalk(room)) return 0;
  const r = await db.get(sql`SELECT max(id) AS id FROM voice_signals WHERE room = ${room.id}`);
  return Number((r && r.id) || 0);
}
export async function signalsAfter(room, id, seat) {
  if (!canTalk(room) || seat < 0) return [];
  const rows = await db.all(sql`SELECT id, from_seat, body FROM voice_signals WHERE room = ${room.id} AND id > ${id}
    AND (to_seat = ${seat} OR (to_seat = -1 AND from_seat <> ${seat})) ORDER BY id LIMIT 30`);
  return rows.map((r) => ({ id: Number(r.id), from: Number(r.from_seat), body: r.body }));
}
/* input.signal: { to: a seat or -1, body }. Only between the people of a running game with voice. */
async function postSignal(room, seat, signal, now) {
  if (!canTalk(room)) throw fail('NO_VOICE');
  const { to, body } = signal;
  if (!Number.isInteger(to) || to < -1 || to >= room.seats.length || to === seat || typeof body !== 'string' || !body || body.length > VOICE_SIGNAL_MAX) throw fail('BAD_ACTION');
  const recent = await db.get(sql`SELECT count(*) AS n FROM voice_signals WHERE room = ${room.id} AND from_seat = ${seat} AND at > ${now - 10}`);
  if (Number(recent.n) >= 40) throw fail('SLOW_DOWN');
  await db.run(sql`INSERT INTO voice_signals (room, from_seat, to_seat, body, at) VALUES (${room.id}, ${seat}, ${to}, ${body}, ${now})`);
  return { ok: true };
}

/* input: { room, text } or { room, phrase }, and `after`: the id of the newest message the player has */
export async function postMessage(input, env) {
  if (!validRoomId(input.room)) throw fail('BAD_ROOM');
  const room = await loadRoom(input.room);
  if (!room || room.status === 'expired') throw fail('NO_ROOM');
  const userId = env.user.user_id;
  const seat = seatOf(room, userId);
  if (seat < 0) throw fail('NOT_SEATED');
  if (input.signal && typeof input.signal === 'object') return postSignal(room, seat, input.signal, env.now);
  const phrase = Number.isInteger(input.phrase) && input.phrase >= 0 && input.phrase < CHAT_PHRASES ? input.phrase : -1;
  const text = phrase >= 0 ? '' : cleanText(input.text);
  if (phrase < 0 && !text) throw fail('EMPTY');
  const mod = MODS[room.game];
  if (room.status === 'playing' && mod.chatOk && !mod.chatOk(room.state, seat, text)) throw fail('CHAT_CLOSED');
  const recent = await db.get(sql`SELECT count(*) AS n FROM messages WHERE room = ${room.id} AND user_id = ${userId} AND at > ${env.now - BURST_SEC}`);
  if (Number(recent.n) >= BURST) throw fail('SLOW_DOWN');
  const r = await db.run(sql`INSERT INTO messages (room, user_id, name, seat, text, phrase, at)
    VALUES (${room.id}, ${userId}, ${room.seats[seat].name}, ${seat}, ${text}, ${phrase}, ${env.now}) RETURNING id`);
  const id = Number(r.rows[0].id);
  await db.run(sql`UPDATE rooms SET msgs = max(msgs, ${id}) WHERE id = ${room.id}`);
  if (id % 10 === 0) {
    await db.run(sql`DELETE FROM messages WHERE room = ${room.id} AND id <= (SELECT id FROM messages WHERE room = ${room.id} ORDER BY id DESC LIMIT 1 OFFSET ${CHAT_KEEP})`);
  }
  return { chat: await messagesAfter(room.id, Number.isInteger(input.after) ? input.after : id - 1, userId) };
}
