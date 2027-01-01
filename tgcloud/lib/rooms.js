/*
 * Multiplayer rooms (every game in ROOM_GAMES). The server is the authority: the Mini App
 * sends intended moves, the rules in lib/games/* validate them, and every write checks `ver`
 * (compare-and-set), so two players acting at once can't both change the same version.
 *
 * There is no scheduler, so time is handled when a request comes in: advance() plays the bot seats,
 * applies turn timeouts (the server moves for a player who ran out of time; MAX_TIMEOUTS in a row
 * forfeits), and finishes the game. getState() is what the Mini App polls.
 * Life of a room: waiting (seats filling) → playing → finished (rematch → playing again);
 * a game idle for ROOM_IDLE_TTL becomes expired; old rooms are swept when a new one is created.
 *
 * Invitations: the inline results reserve a room per game with the inviter already in seat 0
 * (here: false — they haven't opened it yet). A friend who opens the link takes the next seat, and
 * the inviter gets a private message ("… is waiting for you"). The game starts once every seat is
 * taken by someone who has opened the room; a reservation nobody opens is released after RESERVE_TTL.
 * Lobby actions (options, bots) belong to the creator if present, else to the first present player.
 *
 * What is chosen before the game (room.opts):
 *   size    how many play (GAME_SEATS says what is possible); the other seats stay closed (slotsOf)
 *   voice   players can talk to each other; fixed once a second person is there
 *   match   found by "find players" (lib/play.js findMatch): only people who chose the same game, size and
 *           voice meet in it. Who stops asking for MATCH_GONE_SEC loses the seat, and when nobody comes, computer
 *           players with ordinary names (guest: true) take the free seats and move at a human pace (meta.botAt).
 *           The lobby says that this can happen, and the result sheet says so when it did (`practice`).
 *
 *   ranked  with match: a duel of two real people that moves their rating of the month (lib/social.js); nobody stands in
 *   cup     a match of this tournament (lib/clubs.js): only the two in meta.who can take a seat
 *   open    (voice rooms) listed for everyone
 *   pace    fast, calm or slow (config.js: PACES): the time for a move; slow: a day, and the room waits for days
 * `meta.tape` records a game with nothing hidden (TAPED_GAMES): the first state and every move with the seed of its dice.
 * From it a move is taken back, and the game can be watched again (social.js keeps it as `tapes`).
 * A game with OPEN (the voice room `talk`) runs from the first person on: others come and go while it does.
 *
 * What a rule module may add for games that aren't strictly one turn after another:
 *   waiting(state)            the seats that may act now (several at once)
 *   LOOSE                     moves don't need the latest version (many players act at the same moment)
 *   clock(state)              the deadline only moves when this key changes (a round, a phase of the night)
 *   turnSec(state)            how long the current clock runs, if not TURN_SEC
 *   expire(state, rng)        what happens when the clock runs out, as a whole (null: seat by seat)
 *   tick(state, sec, rng)     called on every request, `sec` seconds into the clock (bots that take their time)
 *   act(…, sec)                gets the same seconds as a fifth argument (games/arcade.js)
 *   outcome().coop            all play together against the game: it counts as soon as two people were there
 *   BOT_FILL                  how many players "fill with bots" makes, if fewer than SEATS
 *   chatOk(state, seat, text) false while this player may not write that in the room's chat
 */
import { db } from 'sdk';
import { sql } from 'sdk/db';
import * as bg from './games/backgammon.js';
import * as checkers from './games/checkers.js';
import * as chess from './games/chess.js';
import { dots, four, mancala, rps, ttt } from './games/duels.js';
import * as domino from './games/domino.js';
import * as haft from './games/haft.js';
import * as hokm from './games/hokm.js';
import * as ludo from './games/ludo.js';
import { snakes } from './games/ludo.js';
import * as mines from './games/mines.js';
import * as reversi from './games/reversi.js';
import * as sea from './games/sea.js';
import * as yacht from './games/yacht.js';
import { clone, logEvent, seeded } from './games/util.js';
import { crib, gin, pasur, scat, truco } from './games/collect.js';
import { blackjack, poker } from './games/poker.js';
import { big2, bluff, durak, fish, maid, president, sevens } from './games/shed.js';
import { baloot, hearts, predict, shelem, spades } from './games/tricks.js';
import { archery, cups, darts, hoops, penalty, skee } from './games/aim.js';
import { bowling, golf } from './games/lanes.js';
import { carrom, cut, flick, nine, pool, slide } from './games/pool.js';
import { bounce, clash, march, pairs, quest, stacks } from './games/arcade.js';
import { arena, tanks } from './games/tanks.js';
import { five, flood, go, mill, polys, walls } from './games/boards.js';
import { estate } from './games/estate.js';
import { gems, legion, realm } from './games/war.js';
import { letters, quartet, wordhunt } from './games/wordplay.js';
import { draw, relay } from './games/draw.js';
import { bac, bingo, blanks, island, quips, trivia } from './games/party.js';
import { council, oddword, wolf } from './games/secret.js';
import { ASKS_MAX, DRAW_OFFERS, GAME_SEATS, GRACE_SEC, HOKM_BOTS_AFTER_SEC, MATCH_GONE_SEC, MATCH_WAIT_SEC, MAX_TIMEOUTS, PACE_GAMES, PACES, POINTS, RANKED_GAMES, RESERVE_TTL, ROOM_IDLE_TTL, ROOM_KEEP_TTL, ROOM_WAIT_TTL, SLOW_IDLE_TTL, SLOW_SEC, SLOW_WAIT_TTL, TAKE_BACKS, TALK_GONE_SEC, TALK_KEEP_SEC, TAPE_MAX, TAPE_TTL, TAPED_GAMES } from './config.js';
import { afterGame, keepGame } from './social.js';
import { bumpCounter, nowSec, recordResult } from './store.js';

/* A voice room: no game, only people who talk; a tap sends a little picture to everyone. */
const SMILES = 8;
const talk = {
  SEATS: 8, TURN_SEC: 0, OPEN: true, LOOSE: true, LEAVER_BECOMES_BOT: true,
  create: () => ({ turn: -1, log: [], seq: 0 }),
  turn: () => -1,
  waiting: () => [],
  act(state, seat, a) {
    if (a?.type !== 'smile' || !Number.isInteger(a.i) || a.i < 0 || a.i >= SMILES) return { error: 'BAD_ACTION' };
    const s = clone(state);
    logEvent(s, { type: 'smile', seat, i: a.i });
    return { state: s };
  },
  auto: () => null,
  outcome: () => null,
  rematch: (s) => s,
  view: (s) => s,
};

export const MODS = {
  ttt, bg, hokm, ludo, chess, reversi, dots, rps, haft, checkers, domino, sea, four, mancala, yacht, mines,
  hearts, spades, shelem, big2, bluff, maid, fish, gin, pasur, crib, truco, poker,
  durak, president, sevens, blackjack, predict, scat,
  nine, cut, flick, baloot, quartet, quips, pairs, clash, stacks, bounce, march, quest,
  pool, darts, bowling, golf, penalty, hoops, carrom, archery, tanks, arena, cups, skee, slide,
  letters, wordhunt, estate, realm, gems, polys, go, legion,
  draw, trivia, bingo, blanks, island, wolf, council,
  snakes, mill, walls, five, flood, oddword, bac, relay, talk,
};

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export function newRoomId(rng = Math.random) {
  let s = '';
  for (let i = 0; i < 12; i += 1) s += ID_CHARS[Math.floor(rng() * ID_CHARS.length)];
  return s;
}
export const validRoomId = (id) => typeof id === 'string' && /^[A-Za-z0-9]{12}$/.test(id);

export class RoomError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function parse(row) {
  if (!row) return null;
  const room = {
    id: row.id, game: row.game, status: row.status, creator: Number(row.creator), seats: JSON.parse(row.seats),
    state: row.state ? JSON.parse(row.state) : null, opts: JSON.parse(row.opts), meta: JSON.parse(row.meta), ver: Number(row.ver),
    chat: row.chat || null, inlineId: row.inline_id || null, lang: row.lang, deadline: Number(row.deadline),
    msgs: Number(row.msgs || 0), createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
  };
  /* a Hokm game begun before two and three could play */
  if (room.game === 'hokm' && room.state && !room.state.active) Object.assign(room.state, { active: [0, 1, 2, 3], stock: [], seen: [null, null, null, null] });
  return room;
}

export async function loadRoom(id) {
  if (!validRoomId(id)) return null;
  return parse(await db.get(sql`SELECT * FROM rooms WHERE id = ${id}`));
}

/* The choices made before a game, checked. `match` rooms are found by comparing this text, so the order is fixed. */
export function roomOpts(game, { size, voice, match, ranked, open, pace } = {}) {
  const [min, max] = GAME_SEATS[game];
  const out = {};
  if (game === 'talk') return { voice: true, ...(open === true ? { open: true } : {}) };
  if (ranked === true) {
    if (!match || !RANKED_GAMES.includes(game)) throw new RoomError('BAD_OPTS');
    return { match: true, ranked: true, size: 2 };
  }
  if (match) out.match = true;
  if (size !== undefined || match) {
    const n = size === undefined ? max : size;
    if (!Number.isInteger(n) || n < min || n > max) throw new RoomError('BAD_OPTS');
    out.size = n;
  }
  if (voice === true) out.voice = true;
  if (pace !== undefined && pace !== null && pace !== 'normal') {
    /* strangers who look for a game are there now: nobody waits a day for them */
    if (!Object.hasOwn(PACES, pace) || !PACE_GAMES.includes(game) || (match && pace === 'slow')) throw new RoomError('BAD_OPTS');
    out.pace = pace;
    if (pace === 'slow') delete out.voice;
  }
  return out;
}

/* The seats people can take: all of the game's, or as many as were chosen (two in Ludo sit across). */
export function slotsOf(room) {
  const all = MODS[room.game].SEATS;
  const n = room.opts.size && room.opts.size < all ? room.opts.size : all;
  if (room.game === 'ludo' && n === 2) return [0, 2];
  return Array.from({ length: n }, (_, i) => i);
}

/* The waiting rooms of people who look for exactly these opponents, oldest first. */
export async function matchRooms(game, opts, t) {
  const rows = await db.all(sql`SELECT id, created_at, seats FROM rooms WHERE status = 'waiting' AND updated_at > ${t - MATCH_GONE_SEC}
    AND game = ${game} AND opts = ${JSON.stringify(opts)} ORDER BY created_at, id LIMIT 5`);
  return rows.map((r) => ({ id: r.id, createdAt: Number(r.created_at), people: JSON.parse(r.seats).filter((s) => s && !s.bot).map((s) => s.id) }));
}

const SLOW = '%"pace":"slow"%';
const isSlow = (room) => room.opts.pace === 'slow';
/* Deletes or closes a few old rooms (called when a room is created). */
async function sweep(t) {
  await db.run(sql`DELETE FROM rooms WHERE id IN (SELECT id FROM rooms WHERE status = 'waiting' AND updated_at < ${t - ROOM_WAIT_TTL} AND (opts NOT LIKE ${SLOW} OR updated_at < ${t - SLOW_WAIT_TTL}) LIMIT 20)`);
  await db.run(sql`DELETE FROM rooms WHERE id IN (SELECT id FROM rooms WHERE status IN ('finished', 'expired') AND updated_at < ${t - ROOM_KEEP_TTL} LIMIT 20)`);
  await db.run(sql`DELETE FROM voice_signals WHERE id IN (SELECT id FROM voice_signals WHERE at < ${t - 600} LIMIT 200)`);
  await db.run(sql`DELETE FROM messages WHERE id IN (SELECT id FROM messages WHERE at < ${t - ROOM_KEEP_TTL} AND substr(room, 2, 1) <> ':' LIMIT 200)`);
  await db.run(sql`DELETE FROM messages WHERE id IN (SELECT id FROM messages WHERE at < ${t - TALK_KEEP_SEC} LIMIT 50)`);
  await db.run(sql`UPDATE rooms SET status = 'expired', ver = ver + 1 WHERE id IN (SELECT id FROM rooms WHERE status = 'playing' AND updated_at < ${t - ROOM_IDLE_TTL} AND (opts NOT LIKE ${SLOW} OR updated_at < ${t - SLOW_IDLE_TTL}) LIMIT 20)`);
  await db.run(sql`DELETE FROM tapes WHERE id IN (SELECT id FROM tapes WHERE at < ${t - TAPE_TTL} LIMIT 20)`);
  await db.run(sql`DELETE FROM history WHERE id IN (SELECT id FROM history WHERE at < ${t - TAPE_TTL} LIMIT 50)`);
  await db.run(sql`DELETE FROM weeks WHERE id IN (SELECT id FROM weeks WHERE at < ${t - 70 * 86400} LIMIT 50)`);
}

/*
 * Creates the room if it doesn't exist yet (ids come from inline results, so the first one to use
 * an id creates it). Gives the room either way; an existing room gets the inline message id if it
 * had none.
 */
export async function ensureRoom({ id, game, creator = 0, chat = null, inlineId = null, lang = 'en', opts = {} }) {
  if (!validRoomId(id) || !MODS[game]) throw new RoomError('BAD_ROOM');
  const t = nowSec();
  await sweep(t);
  const seats = JSON.stringify(new Array(MODS[game].SEATS).fill(null));
  await db.run(sql`INSERT INTO rooms (id, game, status, creator, seats, opts, meta, chat, inline_id, lang, created_at, updated_at)
    VALUES (${id}, ${game}, 'waiting', ${creator}, ${seats}, ${JSON.stringify(opts)}, '{}', ${chat}, ${inlineId}, ${lang}, ${t}, ${t})
    ON CONFLICT(id) DO NOTHING`);
  if (inlineId) await db.run(sql`UPDATE rooms SET inline_id = ${inlineId} WHERE id = ${id} AND inline_id IS NULL`);
  const room = await loadRoom(id);
  if (room.game !== game) throw new RoomError('BAD_ROOM');
  return room;
}

/*
 * Inline results: one room per game, with the inviter reserved in seat 0 (one INSERT for all of
 * them). The sweep runs on a fraction of the calls: inline queries come at every keystroke.
 */
export async function reserveRooms(list, inviter, lang) {
  const t = nowSec();
  if (Math.random() < 0.25) await sweep(t);
  /* invitations nobody ever opened (one row per game per inline query) don't pile up */
  await db.run(sql`DELETE FROM rooms WHERE id IN (SELECT id FROM rooms WHERE status = 'waiting' AND ver = 0 AND updated_at < ${t - 1800} LIMIT 200)`);
  let values = null;
  for (const { id, game } of list) {
    const seats = new Array(MODS[game].SEATS).fill(null);
    seats[0] = { id: inviter.id, name: inviter.name, here: false, at: t };
    const v = sql`(${id}, ${game}, 'waiting', ${inviter.id}, ${JSON.stringify(seats)}, '{}', '{}', ${lang}, ${t}, ${t})`;
    values = values ? sql`${values}, ${v}` : v;
  }
  if (!values) return;
  await db.run(sql`INSERT INTO rooms (id, game, status, creator, seats, opts, meta, lang, created_at, updated_at)
    VALUES ${values} ON CONFLICT(id) DO NOTHING`);
}

/* Writes the room if nobody changed it since it was read; false = someone was faster. */
async function save(room) {
  const t = nowSec();
  const r = await db.run(sql`UPDATE rooms SET status = ${room.status}, creator = ${room.creator}, seats = ${JSON.stringify(room.seats)},
    state = ${room.state ? JSON.stringify(room.state) : null}, opts = ${JSON.stringify(room.opts)}, meta = ${JSON.stringify(room.meta)},
    chat = ${room.chat}, deadline = ${room.deadline}, ver = ver + 1, updated_at = ${t}
    WHERE id = ${room.id} AND ver = ${room.ver}`);
  if (!r.rowsAffected) return false;
  room.ver += 1;
  room.updatedAt = t;
  return true;
}

export const seatOf = (room, userId) => room.seats.findIndex((s) => s && !s.bot && s.id === userId);
const humans = (room) => room.seats.map((s, i) => (s && !s.bot ? i : -1)).filter((i) => i >= 0);
/* A seat whose player has opened the room (bots always have). Seats saved before `here` existed count as here. */
const present = (s) => !!s && (s.bot || s.here !== false);
const ready = (room) => slotsOf(room).every((i) => present(room.seats[i]));

/* Who may set options / call bots: the creator if they are seated and here, else whoever arrived first. */
export function leader(room) {
  const c = room.seats.find((s) => s && !s.bot && s.id === room.creator);
  if (c && present(c)) return c.id;
  const here = room.seats.filter((s) => s && !s.bot && present(s)).sort((a, b) => (a.at || 0) - (b.at || 0));
  return here.length ? here[0].id : 0;
}

/* Releases reservations nobody opened within RESERVE_TTL. */
function dropStale(room, t) {
  let changed = false;
  room.seats = room.seats.map((s) => {
    if (s && !s.bot && s.here === false && t - (s.at || room.createdAt) > RESERVE_TTL) {
      changed = true;
      return null;
    }
    return s;
  });
  return changed;
}

/* ---------- rooms of people who look for opponents ---------- */

/* First names for the players that stand in when nobody comes. */
const GUESTS = {
  fa: 'سارا علی مریم رضا نگار امیر حسین زهرا محمد الهام پویا نازنین آرش مهسا سینا پریسا کیان هستی بهنام یلدا فرهاد رویا میلاد شیدا امید مینا سعید ترانه نیما لیلا بابک غزل Sara Amir Nazi Mehdi Parsa Ayda'.split(' '),
  en: 'Emma Liam Olivia Noah Mia Lucas Ella James Zoe Adam Lily Oscar Ruby Ethan Nora Max Chloe Leo Ivy Ryan Alice Tom Maya Jack Anna Ben Kate Sam Lena Dan'.split(' '),
  fr: 'Camille Hugo Manon Louis Inès Théo Chloé Nathan Jade Lucas Léa Arthur Emma Jules Zoé Antoine Clara Paul Sarah Maxime Julie Romain Lucie Karim Élise'.split(' '),
  ru: 'Анна Иван Мария Дима Катя Саша Оля Максим Лена Артём Настя Никита Юля Сергей Даша Илья Вика Роман Полина Денис Ира Павел Соня Костя Таня'.split(' '),
};
const pause = (rng) => 1 + Math.floor(rng() * 3); /* seconds a stand-in thinks */

function seatGuest(room, seat, t, rng) {
  const taken = room.seats.filter(Boolean).map((s) => s.name);
  const names = (GUESTS[room.lang] || GUESTS.en).filter((x) => !taken.includes(x));
  room.seats[seat] = { id: -(seat + 1), name: names[Math.floor(rng() * names.length)], bot: true, guest: true, at: t };
}

/* A waiting `match` room as of now: who is gone loses the seat; a free seat is filled when its time has come. */
function matchTick(room, userId, t, rng) {
  if (room.status !== 'waiting' || !room.opts.match) return false;
  let changed = false;
  room.seats = room.seats.map((s) => {
    if (!s || s.bot) return s;
    if (s.id === userId) {
      if (t - (s.seen || 0) < 4) return s;
      changed = true;
      return { ...s, seen: t };
    }
    if (t - (s.seen || 0) <= MATCH_GONE_SEC) return s;
    changed = true;
    return null;
  });
  const free = slotsOf(room).find((i) => room.seats[i] === null);
  /* nobody stands in while someone may be gone: else the game would begin without them */
  const sure = room.seats.every((s) => !s || s.bot || t - (s.seen || 0) <= 6);
  if (free !== undefined && !room.opts.ranked && sure && humans(room).length && t >= (room.meta.fillAt || Infinity)) {
    seatGuest(room, free, t, rng);
    room.meta = { ...room.meta, fillAt: t + pause(rng) };
    changed = true;
  }
  if (changed && ready(room)) {
    start(room, rng, t);
    advance(room, t, rng);
  }
  return changed;
}

/* A running voice room: who hasn't asked for a while has gone; the last one out closes it. */
function openTick(room, userId, t) {
  let changed = false;
  room.seats = room.seats.map((s) => {
    if (!s) return s;
    if (s.id === userId) {
      if (t - s.seen < 8) return s;
      changed = true;
      return { ...s, seen: t };
    }
    if (t - s.seen <= TALK_GONE_SEC) return s;
    changed = true;
    return null;
  });
  if (!humans(room).length) {
    room.status = 'expired';
    return true;
  }
  return changed;
}

/* Starts the game for the seats that are taken (a game with MIN_SEATS may start with some empty). */
function start(room, rng, t) {
  const mod = MODS[room.game];
  const seats = room.seats.map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
  room.state = mod.create({ ...room.opts, seats, lang: room.lang }, rng);
  begin(room, mod, t);
}

function begin(room, mod, t) {
  room.status = 'playing';
  room.meta = { timeouts: new Array(mod.SEATS).fill(0), rematch: [], result: null, started: t, botAt: t + 3 };
  if (TAPED_GAMES.includes(room.game)) room.meta.tape = { first: room.state, acts: [] };
  setClock(room, mod, t);
}

function secsOf(room) {
  const mod = MODS[room.game];
  const sec = mod.turnSec && room.state ? mod.turnSec(room.state) : mod.TURN_SEC;
  if (isSlow(room)) return SLOW_SEC;
  return room.opts.pace ? Math.max(8, Math.round(sec * PACES[room.opts.pace])) : sec;
}

/* A move, made and recorded: a recorded one gets its chance from a seed, so it can be made again. Gives what the rules say. */
function play(room, seat, action, rng, t) {
  const mod = MODS[room.game];
  const sec = t - (room.meta.clockAt || t);
  const { tape } = room.meta;
  if (!tape) return mod.act(room.state, seat, action, rng, sec);
  const seed = Math.floor(rng() * 2147483647);
  const dice = seeded(seed);
  let used = false;
  const r = mod.act(room.state, seat, action, () => { used = true; return dice(); }, sec);
  if (!r.error) {
    if (tape.acts.length >= TAPE_MAX) delete room.meta.tape;
    else tape.acts.push(used ? [seat, action, seed] : [seat, action]);
  }
  return r;
}
/* The state after the first `n` moves of a tape. */
export function rewind(game, tape, n = tape.acts.length) {
  let state = tape.first;
  for (const [seat, action, seed] of tape.acts.slice(0, n)) {
    const r = MODS[game].act(state, seat, action, seeded(seed || 0), 0);
    if (r.error) throw new Error(`tape of ${game}: ${r.error}`);
    state = r.state;
  }
  return state;
}

/* After every change of the state: a new turn gets its full time; a game with a clock keeps it until the clock changes. */
function setClock(room, mod, t) {
  if (mod.clock) {
    const key = mod.clock(room.state);
    if (key === room.meta.clock) return;
    room.meta.clock = key;
  }
  room.meta.clockAt = t;
  room.deadline = t + secsOf(room);
}

function finish(room, result) {
  room.status = 'finished';
  room.deadline = 0;
  room.meta.result = result;
  room.meta.rematch = [];
  room.meta.recorded = false;
}

/*
 * `seat` leaves or times out once too often. In a game for several players (LEAVER_BECOMES_BOT) a
 * bot takes over and the others play on — unless nobody human is left, then the room closes.
 * Otherwise the other side wins.
 */
function forfeit(room, seat) {
  const mod = MODS[room.game];
  if (mod.OPEN) {
    room.seats[seat] = null;
    if (!humans(room).length) room.status = 'expired';
    return;
  }
  if (mod.LEAVER_BECOMES_BOT || (room.game === 'hokm' && room.state.active.length === 3)) {
    room.seats[seat] = { id: -(seat + 1), name: room.seats[seat].name, bot: true, left: true };
    room.meta.timeouts[seat] = 0;
    if (!humans(room).length) {
      room.status = 'expired';
      room.deadline = 0;
    }
    return;
  }
  const winners = room.game === 'hokm' && room.state.active.length === 4
    ? [0, 1, 2, 3].filter((i) => i % 2 !== seat % 2)
    : [1 - seat];
  finish(room, { winners, draw: false, forfeit: seat });
}

/*
 * Bots, timeouts and the end of the game, as of now. Mutates `room`; true if anything changed.
 * A game where several players act at once (waiting(state): rock-paper-scissors) is handled seat
 * by seat: bots first, then — once the deadline has passed — whoever still hasn't acted.
 */
export function advance(room, t, rng = Math.random) {
  if (room.status !== 'playing') return false;
  const mod = MODS[room.game];
  let changed = false;
  /* a stand-in doesn't want a draw */
  if (room.meta.ask && t >= room.meta.ask.at + 3 && room.seats.some((s, i) => s && s.guest && i !== room.meta.ask.seat)) {
    answerAsk(room, false, t);
    changed = true;
  }
  if (mod.tick) {
    const s = mod.tick(room.state, t - (room.meta.clockAt || t), rng);
    if (s) {
      room.state = s;
      setClock(room, mod, t);
      changed = true;
    }
  }
  for (let i = 0; i < 400; i += 1) {
    const out = mod.outcome(room.state);
    if (out) {
      finish(room, out);
      return true;
    }
    const late = room.deadline && t > room.deadline + GRACE_SEC;
    const next = late && mod.expire ? mod.expire(room.state, rng) : null;
    if (next) {
      room.state = next;
      setClock(room, mod, t);
      changed = true;
      continue;
    }
    const seats = mod.waiting ? mod.waiting(room.state) : [mod.turn(room.state)].filter((x) => x >= 0);
    if (!seats.length) break;
    /* a bot moves at once, a stand-in when it has thought for a moment (or the time is up) */
    let seat = seats.find((x) => room.seats[x] && room.seats[x].bot && (!room.seats[x].guest || late || t >= room.meta.botAt));
    if (seat !== undefined && room.seats[seat].guest) room.meta.botAt = Math.max(room.meta.botAt || 0, t - 60) + pause(rng);
    if (seat === undefined) {
      if (!late) break;
      room.meta.botAt = t + pause(rng);
      seat = seats.find((x) => !(room.seats[x] && room.seats[x].bot));
      room.meta.timeouts[seat] = (room.meta.timeouts[seat] || 0) + 1;
      if (room.meta.timeouts[seat] >= MAX_TIMEOUTS) {
        forfeit(room, seat);
        if (room.status !== 'playing') return true;
        changed = true;
        continue; /* a bot sits there now */
      }
    }
    const r = play(room, seat, mod.auto(room.state, seat, rng), rng, t);
    if (r.error) {
      console.error(`advance: ${room.game} auto action refused: ${r.error}`);
      break;
    }
    room.state = r.state;
    setClock(room, mod, t);
    changed = true;
  }
  return changed;
}

/*
 * Stats, counters and leaderboard points for a finished game (once: only the save that finished it
 * calls this). A game counts for the players only if people played against people: a win needs a
 * human on the losing side too (so beating bots is practice, and gives no points).
 */
function isRated(room) {
  const res = room.meta.result;
  const hs = humans(room);
  if (res.coop) return hs.length >= 2;
  return res.draw ? hs.length >= 2 : res.winners.some((i) => hs.includes(i)) && hs.some((i) => !res.winners.includes(i));
}

async function record(room) {
  const res = room.meta.result;
  if (!res) return;
  const hs = humans(room);
  if (isRated(room)) {
    for (const i of hs) {
      const won = res.winners.includes(i);
      const add = { played: 1, wins: won ? 1 : 0, losses: !won && !res.draw ? 1 : 0, draws: res.draw ? 1 : 0, score: won ? POINTS.win : (res.draw ? POINTS.draw : 0) };
      await recordResult(room.seats[i].id, room.game, add, room.chat);
    }
  }
  await bumpCounter(`played_${room.game}`);
  /* quests, coins and the rating; what each one gained is added to the room for the result sheet */
  const people = isRated(room);
  room.meta.gain = await afterGame({
    game: room.game, ranked: !!room.opts.ranked, winners: res.winners, draw: res.draw, people,
    seats: hs.filter((i) => res.forfeit !== i || people).map((i) => ({ id: room.seats[i].id, seat: i })),
  }, nowSec());
  /* the list of the last games, and the recording */
  room.meta.tapeId = await keepGame({ game: room.game, seats: room.seats, hs, result: res, tape: room.meta.tape, people }, nowSec());
  delete room.meta.tape;
  await save(room);
}

/*
 * Applies `change` (a function that mutates the room and gives true if it changed it) with up to
 * three tries against concurrent writers. Gives { room, changed, finished } — finished: this call
 * finished the game (stats were recorded).
 */
export async function mutate(id, change) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const room = await loadRoom(id);
    if (!room) throw new RoomError('NO_ROOM');
    const before = room.status;
    const moved = before === 'playing' ? toMove(room) : [];
    if (!change(room)) return { room, changed: false, finished: false };
    if (await save(room)) {
      const finished = before !== 'finished' && room.status === 'finished';
      if (finished) await record(room);
      const next = room.status === 'playing' ? toMove(room).filter((id) => !moved.includes(id)) : [];
      return { room, changed: true, next, finished, started: before === 'waiting' && room.status === 'playing', expired: before !== 'expired' && room.status === 'expired' };
    }
  }
  throw new RoomError('BUSY');
}

/* The people who are to move now (ids). */
function toMove(room) {
  const mod = MODS[room.game];
  return (mod.waiting ? mod.waiting(room.state) : [mod.turn(room.state)]).map((i) => room.seats[i]).filter((s) => s && !s.bot).map((s) => s.id);
}

/* ---------- a draw, or the last move back, when the other one agrees ---------- */

/* What `seat` may ask for now. */
function asksOf(room, seat) {
  const other = room.seats[1 - seat];
  const out = { draw: false, back: false };
  if (room.status !== 'playing' || seat < 0 || !other || room.opts.cup || room.meta.ask || slotsOf(room).length !== 2) return out;
  const left = (what) => ((room.meta.asked || {})[what + seat] || 0) < ASKS_MAX;
  const { tape } = room.meta;
  const plain = other.bot && !other.guest;
  out.draw = !plain && DRAW_OFFERS.includes(room.game) && left('draw') && (!tape || tape.acts.length > 1);
  /* a computer player gives every move back, as often as one likes */
  out.back = !room.opts.match && TAKE_BACKS.includes(room.game) && !!tape && tape.acts.some((a) => a[0] === seat) && (plain || left('back'));
  return out;
}
function takeBack(room, seat, t) {
  const { tape } = room.meta;
  let n = tape.acts.length - 1;
  while (n >= 0 && tape.acts[n][0] !== seat) n -= 1;
  tape.acts = tape.acts.slice(0, n);
  room.state = rewind(room.game, tape);
  room.meta.back = (room.meta.back || 0) + 1;
  setClock(room, MODS[room.game], t);
}
function answerAsk(room, yes, t) {
  const { seat, what } = room.meta.ask;
  delete room.meta.ask;
  room.meta.said = { seat, what, yes, n: ((room.meta.said || {}).n || 0) + 1 };
  if (!yes) return;
  if (what === 'draw') finish(room, { winners: [], draw: true, agreed: true });
  else takeBack(room, seat, t);
}

/* The view a user gets: seats, their seat, the game state as their seat may see it, timers. */
export function view(room, userId, t) {
  const mod = MODS[room.game];
  const seat = seatOf(room, userId);
  const meta = room.meta || {};
  const out = {
    id: room.id, game: room.game, status: room.status, ver: room.ver, you: seat, creator: leader(room) === userId,
    seats: room.seats.map((s) => (s ? { name: s.name, bot: !!s.bot && !s.guest, me: !s.bot && s.id === userId, here: present(s), code: s.code || null, look: s.look || null } : null)),
    slots: slotsOf(room),
    opts: room.opts, left: room.deadline ? Math.max(0, room.deadline - t) : 0,
    turnSec: secsOf(room), open: room.status === 'playing' && mod.waiting ? mod.waiting(room.state) : null,
    result: meta.result || null, practice: room.status === 'finished' && !!meta.result && !isRated(room), inChat: !!room.chat,
    rematch: { votes: (meta.rematch || []).length, needed: humans(room).length, mine: (meta.rematch || []).includes(userId) },
    state: room.state ? mod.view(room.state, seat) : null,
    gain: (room.status === 'finished' && seat >= 0 && meta.gain && meta.gain[seat]) || null,
  };
  if (room.status === 'playing' && seat >= 0) {
    out.can = asksOf(room, seat);
    if (meta.ask) out.ask = { what: meta.ask.what, mine: meta.ask.seat === seat };
    if (meta.said) out.said = { what: meta.said.what, yes: meta.said.yes, mine: meta.said.seat === seat, n: meta.said.n };
  }
  out.back = meta.back || 0;
  if (room.status === 'finished') out.tape = meta.tapeId || 0;
  if (room.status === 'waiting') {
    const here = room.seats.filter(present).length;
    out.botsIn = room.game === 'hokm' && slotsOf(room).length === 4 ? Math.max(0, room.createdAt + HOKM_BOTS_AFTER_SEC - t) : 0;
    out.canStart = !!mod.MIN_SEATS && here >= mod.MIN_SEATS && here < slotsOf(room).length && !room.opts.match;
  }
  return out;
}

/* ---------- what players do ---------- */

export const playerName = (u) => String(u.first_name || u.username || 'Player').slice(0, 32);
/* The seat of a person who is here; `user` may carry the looks they chose (asSeat in social.js). */
const seated = (user, t) => ({ id: user.id, name: playerName(user), here: true, at: t, ...(user.code ? { code: user.code, look: user.look } : {}) });
const nameOf = playerName;

/*
 * Opening a room: a reserved player becomes "here"; anyone else takes a free seat (in a waiting
 * room). `out.ping` lists reserved players who haven't opened it yet, to be told someone is waiting
 * (each once). Starts the game when every seat is taken by someone here.
 */
export function joinChange(user, chat, rng, t, out = {}) {
  return (room) => {
    delete out.ping;
    let changed = matchTick(room, user.id, t, rng);
    const mine = seatOf(room, user.id);
    if (mine >= 0) {
      if (room.seats[mine].here === false) {
        room.seats[mine] = seated(user, t);
        changed = true;
      }
    } else if (MODS[room.game].OPEN && ['waiting', 'playing'].includes(room.status)) {
      if (room.status === 'playing') openTick(room, 0, t);
      const free = slotsOf(room).find((i) => room.seats[i] === null);
      if (free !== undefined) {
        room.status = room.state ? 'playing' : 'waiting';
        room.seats[free] = { ...seated(user, t), seen: t };
        if (room.status === 'waiting') start(room, rng, t);
      }
      changed = true;
    } else if (room.status === 'waiting' && (room.meta.who ? !room.meta.who.includes(user.id) : (room.meta.out || []).includes(user.id))) {
      if (!room.meta.who) throw new RoomError('PUT_OUT');
    } else if (room.status === 'waiting') {
      if (dropStale(room, t)) changed = true;
      const free = slotsOf(room).find((i) => room.seats[i] === null);
      if (free !== undefined) {
        room.seats[free] = seated(user, t);
        if (room.opts.match) {
          room.seats[free].seen = t;
          room.meta = { ...room.meta, fillAt: t + MATCH_WAIT_SEC + Math.floor(rng() * 5) };
        }
        if (!room.creator) room.creator = user.id;
        const pinged = room.meta.pinged || [];
        const absent = room.seats.filter((s) => s && !s.bot && s.here === false && !pinged.includes(s.id)).map((s) => s.id);
        if (absent.length) {
          room.meta = { ...room.meta, pinged: pinged.concat(absent) };
          out.ping = absent;
          out.by = nameOf(user);
        }
        changed = true;
      }
    }
    if (chat && !room.chat && seatOf(room, user.id) >= 0) {
      room.chat = chat;
      changed = true;
    }
    if (changed && room.status === 'waiting' && ready(room)) {
      start(room, rng, t);
      advance(room, t, rng);
    }
    return changed;
  };
}

export function moveChange(userId, action, clientVer, rng, t, out) {
  return (room) => {
    const seat = seatOf(room, userId);
    if (seat < 0) throw new RoomError('NOT_SEATED');
    const mod = MODS[room.game];
    if (clientVer !== undefined && clientVer !== room.ver && !mod.LOOSE) throw new RoomError('STALE');
    if (advance(room, t, rng) && !(mod.LOOSE && room.status === 'playing')) {
      /* a timeout or a bot moved first: save that, and let the player see it before moving */
      out.stale = true;
      return true;
    }
    if (room.status !== 'playing') throw new RoomError('NOT_PLAYING');
    const r = play(room, seat, action, rng, t);
    if (r.error) {
      out.error = r.error;
      throw new RoomError(r.error);
    }
    room.state = r.state;
    delete room.meta.ask;
    room.meta.timeouts[seat] = 0;
    room.meta.botAt = t + pause(rng);
    setClock(room, mod, t);
    advance(room, t, rng);
    return true;
  };
}

export function tickChange(rng, t, userId = 0) {
  return (room) => {
    if (room.status === 'waiting') return matchTick(room, userId, t, rng);
    if (room.status === 'playing' && MODS[room.game].OPEN) return openTick(room, userId, t);
    if (room.status === 'playing' && room.updatedAt < t - (isSlow(room) ? SLOW_IDLE_TTL : ROOM_IDLE_TTL)) {
      room.status = 'expired';
      room.deadline = 0;
      return true;
    }
    return advance(room, t, rng);
  };
}

/* Lobby and end-of-game actions: leave, seat, opts, start, bots, rematch. */
/* `alone`: whoever chose to play against bots before the room was made waits for nobody. */
export function actionChange(userId, input, rng, t, alone = false) {
  return (room) => {
    const seat = seatOf(room, userId);
    const mod = MODS[room.game];
    switch (input.action) {
      case 'leave':
        if (seat < 0) return false;
        if (room.status === 'waiting') {
          room.seats[seat] = null;
          if (room.creator === userId) {
            const next = room.seats.find((s) => s && !s.bot && present(s));
            room.creator = next ? next.id : 0;
          }
          return true;
        }
        if (room.status === 'playing') {
          forfeit(room, seat);
          advance(room, t, rng);
          return true;
        }
        return false;
      case 'seat': {
        const to = input.seat;
        if (room.status !== 'waiting' || seat < 0 || !Number.isInteger(to) || !slotsOf(room).includes(to) || room.seats[to] !== null) throw new RoomError('BAD_SEAT');
        room.seats[to] = room.seats[seat];
        room.seats[seat] = null;
        return true;
      }
      case 'out': {
        /* whoever opened the room sends someone away; they can't come back to it */
        const s = room.seats[input.seat];
        if (room.status !== 'waiting' || room.opts.match || room.meta.who || leader(room) !== userId || !s || s.bot || s.id === userId) throw new RoomError('NOT_CREATOR');
        room.seats[input.seat] = null;
        room.meta = { ...room.meta, out: (room.meta.out || []).concat([s.id]) };
        return true;
      }
      case 'opts': {
        if (room.opts.cup) throw new RoomError('BAD_OPTS');
        if (room.status !== 'waiting' || leader(room) !== userId) throw new RoomError('NOT_CREATOR');
        if (room.opts.match) throw new RoomError('BAD_OPTS');
        if (input.voice !== undefined) {
          /* whoever is here came in knowing whether there is voice */
          if (humans(room).length > 1) throw new RoomError('VOICE_FIXED');
          if (!!room.opts.voice === (input.voice === true)) return false;
          if (isSlow(room)) throw new RoomError('BAD_OPTS');
          room.opts = { ...room.opts, voice: input.voice === true };
          return true;
        }
        if (input.pace !== undefined) {
          const { pace } = roomOpts(room.game, { pace: input.pace });
          if (room.opts.pace === pace) return false;
          room.opts = { ...room.opts, pace };
          if (!pace) delete room.opts.pace;
          if (pace === 'slow') delete room.opts.voice;
          return true;
        }
        if (input.size !== undefined) {
          const { size } = roomOpts(room.game, { size: input.size });
          const seated = room.seats.filter(Boolean);
          if (size < seated.length) throw new RoomError('BAD_OPTS');
          if (room.opts.size === size) return false;
          room.opts = { ...room.opts, size };
          /* who sat on a seat that is now closed moves to an open one */
          const slots = slotsOf(room);
          room.seats.forEach((s, i) => {
            if (!s || slots.includes(i)) return;
            room.seats[slots.find((k) => room.seats[k] === null)] = s;
            room.seats[i] = null;
          });
          if (ready(room) && size > 1) {
            start(room, rng, t);
            advance(room, t, rng);
          }
          return true;
        }
        if (room.game !== 'bg' || !bg.TARGETS.includes(input.target)) throw new RoomError('BAD_OPTS');
        if (room.opts.target === input.target) return false;
        room.opts = { ...room.opts, target: input.target };
        return true;
      }
      case 'start': {
        /* a game for 2 to N players: start with those who are here */
        if (room.status !== 'waiting' || !mod.MIN_SEATS || room.opts.match) throw new RoomError('BAD_ACTION');
        if (leader(room) !== userId || seat < 0) throw new RoomError('NOT_CREATOR');
        if (room.seats.filter(present).length < mod.MIN_SEATS) throw new RoomError('NEED_PLAYERS');
        room.seats = room.seats.map((s) => (present(s) ? s : null));
        start(room, rng, t);
        advance(room, t, rng);
        return true;
      }
      case 'bots': {
        /* bots take every seat nobody has opened; in Hokm only after the wait for real players */
        if (room.status !== 'waiting' || room.opts.match || room.opts.cup) throw new RoomError('BAD_ACTION');
        if (leader(room) !== userId || seat < 0) throw new RoomError('NOT_CREATOR');
        if (!alone && room.game === 'hokm' && slotsOf(room).length === 4 && t < room.createdAt + HOKM_BOTS_AFTER_SEC) throw new RoomError('TOO_EARLY');
        let k = 0;
        const wanted = Math.max(0, (room.opts.size || mod.BOT_FILL || mod.SEATS) - room.seats.filter(present).length);
        const slots = slotsOf(room);
        room.seats = room.seats.map((s, i) => {
          if (present(s)) return s; /* empty seats and reservations nobody opened get bots */
          if (k >= wanted || !slots.includes(i)) return null;
          k += 1;
          return { id: -k, name: String(k), bot: true };
        });
        start(room, rng, t);
        advance(room, t, rng);
        return true;
      }
      case 'ask': {
        if (advance(room, t, rng)) return true;
        if (!['draw', 'back'].includes(input.what) || !asksOf(room, seat)[input.what]) throw new RoomError('BAD_ACTION');
        room.meta.ask = { seat, what: input.what, at: t };
        room.meta.asked = { ...room.meta.asked, [input.what + seat]: ((room.meta.asked || {})[input.what + seat] || 0) + 1 };
        const other = room.seats[1 - seat];
        if (other.bot && !other.guest) {
          answerAsk(room, true, t);
          advance(room, t, rng);
        }
        return true;
      }
      case 'answer':
        if (room.status !== 'playing' || seat < 0 || !room.meta.ask || room.meta.ask.seat === seat) throw new RoomError('BAD_ACTION');
        answerAsk(room, input.yes === true, t);
        return true;
      case 'rematch': {
        if (room.status !== 'finished' || seat < 0 || room.opts.cup) throw new RoomError('NOT_FINISHED');
        const votes = room.meta.rematch || [];
        if (votes.includes(userId)) return false;
        room.meta.rematch = votes.concat([userId]);
        if (room.meta.rematch.length >= humans(room).length) {
          room.state = mod.rematch(room.state, rng);
          begin(room, mod, t);
          advance(room, t, rng);
        }
        return true;
      }
      default:
        throw new RoomError('BAD_ACTION');
    }
  };
}
