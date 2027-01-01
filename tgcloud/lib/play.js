/*
 * The room endpoints' logic (createRoom, joinRoom, getState, move, roomAction): thin layers over
 * rooms.js that also edit the inline invitation when a game starts, ends or closes.
 * getState is the polling endpoint: { same: true } when nothing changed since `since`, plus the room's new
 * chat messages after the one the player has (`chat`: its id).
 */
import { lastSignal, messagesAfter, signalsAfter } from './chat.js';
import { ROOM_GAMES, TALK_ROOM, VOICE_SERVERS } from './config.js';
import { fail } from './endpoint.js';
import { t } from './i18n/index.js';
import { updateInvite } from './invite.js';
import { article } from './inline.js';
import { botInfo, gameLink, openButton, payloadFor } from './links.js';
import { cupGameOver, watchers } from './clubs.js';
import { asSeat, blocked, cameBy, profileOf, setRoom, strangersOf } from './social.js';
import { getUser } from './store.js';
import { esc, send, tryCall } from './tg.js';
import { actionChange, ensureRoom, joinChange, loadRoom, matchRooms, moveChange, mutate, newRoomId, roomOpts, RoomError, seatOf, tickChange, validRoomId, view } from './rooms.js';

async function after(env, res) {
  if (res.started || res.finished || res.expired) await updateInvite(env.tg, res.room);
  if (res.finished && res.room.opts.cup) await cupGameOver(res.room, env);
  if (res.next && res.next.length && res.room.opts.pace === 'slow') await callToMove(env, res);
}

/* A slow game: the bot tells those whose turn it has become, unless they are looking at it or don't want to hear it. */
async function callToMove(env, res) {
  const { room } = res;
  const payload = payloadFor(room.game, room.id);
  const info = await botInfo(env.tg);
  for (const id of res.next) {
    if (id === env.user.user_id) continue;
    const u = await getUser(id);
    if (!u || !u.started || u.blocked) continue;
    const p = await profileOf(id);
    if (!Number(p.calls) || (p.room === payload && Number(u.last_seen) > env.now - 15)) continue;
    const names = room.seats.filter((s) => s && s.id !== id).map((s) => (s.bot && !s.guest ? '🤖' : esc(s.name))).join(', ');
    await send(env.tg, id, t(u.lang, 'your_turn', { game: t(u.lang, `game_${room.game}`), names }), [[openButton(info, t(u.lang, 'inline_play'), payload)]], 'your-turn');
  }
}

const isRoomGame = (game) => ROOM_GAMES.includes(game) || game === TALK_ROOM;

/*
 * Takes a seat in the room of someone who looks for the same kind of game: the room, or null if there is none.
 * `before`: only rooms older than this one of mine, so that two who search at the same moment don't swap rooms.
 */
async function findMatch(game, opts, env, before = null) {
  const found = await matchRooms(game, opts, env.now);
  if (!found.length) return null;
  const strangers = await strangersOf(env.user.user_id);
  const who = await asSeat(env.from, env.user.user_id);
  for (const r of found) {
    if (r.people.some((id) => strangers.has(id))) continue;
    if (before && !(r.createdAt < before.createdAt || (r.createdAt === before.createdAt && r.id < before.id))) break;
    const res = await mutate(r.id, joinChange(who, env.chat, Math.random, env.now)).catch((err) => {
      if (err instanceof RoomError) return null; /* gone or too busy: the next one */
      throw err;
    });
    if (res && seatOf(res.room, env.user.user_id) >= 0) return res.room;
  }
  return null;
}

/* input: { game, size, voice, match, ranked }. `match`: play with whoever looks for the same; without it: a room for friends. */
export async function createRoom(input, env) {
  if (!isRoomGame(input.game)) throw fail('BAD_GAME');
  const opts = roomOpts(input.game, input);
  const found = opts.match ? await findMatch(input.game, opts, env) : null;
  if (found) {
    await setRoom(env.user.user_id, payloadFor(found.game, found.id));
    return view(found, env.user.user_id, env.now);
  }
  const id = newRoomId();
  await ensureRoom({ id, game: input.game, creator: env.user.user_id, chat: opts.match ? null : env.chat, lang: env.user.lang, opts });
  let res = await mutate(id, joinChange(await asSeat(env.from, env.user.user_id), opts.match ? null : env.chat, Math.random, env.now));
  if (input.bots === true && !opts.match && res.room.status === 'waiting') res = await mutate(id, actionChange(env.user.user_id, { action: 'bots' }, Math.random, env.now, true));
  await setRoom(env.user.user_id, payloadFor(res.room.game, id));
  return view(res.room, env.user.user_id, env.now);
}

/* Someone who looks for opponents and sits alone moves to an older room that is looking too: its id, or null. */
async function moveTogether(room, env) {
  const me = env.user.user_id;
  if (room.status !== 'waiting' || !room.opts.match || seatOf(room, me) < 0 || room.seats.filter((s) => s && !s.bot).length > 1) return null;
  const to = await findMatch(room.game, room.opts, env, room);
  if (!to || to.id === room.id) return null;
  await mutate(room.id, actionChange(me, { action: 'leave' }, Math.random, env.now));
  return to.id;
}

/* Tells invited players who haven't opened the room yet that someone is waiting for them there. */
async function pingAbsent(env, room, out) {
  const info = await botInfo(env.tg);
  for (const id of out.ping) {
    const u = await getUser(id);
    if (!u || !u.started || u.blocked) continue;
    const text = t(u.lang, 'invite_ping', { name: esc(out.by), game: t(u.lang, `game_${room.game}`) });
    await send(env.tg, id, text, [[openButton(info, t(u.lang, 'inline_play'), payloadFor(room.game, room.id))]], 'invite-ping');
  }
}

export async function joinRoom(input, env) {
  if (!isRoomGame(input.game) || !validRoomId(input.room)) throw fail('BAD_ROOM');
  const me = env.user.user_id;
  const room = await ensureRoom({ id: input.room, game: input.game, chat: env.chat, lang: env.user.lang });
  if (seatOf(room, me) < 0 && room.creator && !room.opts.match && await blocked(me, room.creator)) throw fail('BLOCKED');
  const out = {};
  const res = await mutate(input.room, joinChange(await asSeat(env.from, me), env.chat, Math.random, env.now, out));
  await setRoom(me, payloadFor(res.room.game, res.room.id)); /* also of someone who only looks on */
  const host = res.room.creator;
  if (host && host !== me && !res.room.opts.match && !res.room.opts.cup) await cameBy(env.user, host, env.now);
  await after(env, res);
  if (res.changed && out.ping) await pingAbsent(env, res.room, out);
  return view(res.room, env.user.user_id, env.now);
}

/*
 * The lobby's "Invite friends": the invitation card (the same one inline mode sends) prepared for
 * this user with savePreparedInlineMessage, for the Mini App's shareMessage dialog. Also gives the
 * plain link, for clients where that dialog isn't available.
 */
export async function prepareInvite(input, env) {
  const room = await loadRoom(input.room);
  if (!room) throw fail('NO_ROOM');
  const info = await botInfo(env.tg);
  const link = gameLink(info, payloadFor(room.game, room.id));
  const result = article(env.user.lang, info, room.game, room.id, env.from);
  const prepared = await tryCall(env.tg, 'savePreparedInlineMessage', {
    user_id: env.user.user_id, result, allow_user_chats: true, allow_group_chats: true, allow_bot_chats: false, allow_channel_chats: false,
  }, 'prepare-invite');
  return { id: prepared ? prepared.id : null, link, text: t(env.user.lang, 'share_text', { game: t(env.user.lang, `game_${room.game}`) }) };
}

export async function getState(input, env) {
  const room = await loadRoom(input.room);
  if (!room) throw fail('NO_ROOM');
  const moved = await moveTogether(room, env);
  if (moved) return { moved };
  const me = env.user.user_id;
  const res = await mutate(room.id, tickChange(Math.random, env.now, me));
  await after(env, res);
  const same = Number.isInteger(input.since) && input.since === res.room.ver;
  const out = same ? { same: true, ver: res.room.ver } : view(res.room, env.user.user_id, env.now);
  const eyes = res.room.status === 'playing' ? await watchers(res.room, env) : 0;
  if (eyes) out.eyes = eyes;
  if (Number.isInteger(input.chat) && res.room.msgs > input.chat) out.chat = await messagesAfter(room.id, input.chat, env.user.user_id);
  /* voice: the way to the others' devices once the game runs, then their messages (`sig`: the last one seen) */
  if (res.room.opts.voice && seatOf(res.room, me) >= 0) {
    if (Number.isInteger(input.sig)) out.signals = await signalsAfter(res.room, input.sig, seatOf(res.room, me));
    else out.talk = { sig: await lastSignal(res.room), ice: VOICE_SERVERS };
  }
  return out;
}

export async function move(input, env) {
  if (!validRoomId(input.room) || !input.action || typeof input.action !== 'object') throw fail('BAD_ACTION');
  const out = {};
  const res = await mutate(input.room, moveChange(env.user.user_id, input.action, input.ver, Math.random, env.now, out));
  await after(env, res);
  const v = view(res.room, env.user.user_id, env.now);
  if (out.stale) throw fail('STALE', { room: v });
  return v;
}

export async function roomAction(input, env) {
  if (!validRoomId(input.room)) throw fail('BAD_ROOM');
  const res = await mutate(input.room, actionChange(env.user.user_id, input, Math.random, env.now));
  await after(env, res);
  return view(res.room, env.user.user_id, env.now);
}
