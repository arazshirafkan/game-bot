/*
 * Games on a plain board. Pure.
 *
 * Go (2, nine by nine): surround. Black starts, white gets 6.5 points; stones without liberties are taken; no
 *   suicide, and a position may not come back at once (ko). After two passes the board is counted: stones,
 *   and empty points that only one colour reaches. Stones that can't live are found by playing the position to
 *   the end many times.
 * Corners (2 to 4): each has 21 pieces of one to five squares. The first goes to your own corner; every next
 *   piece must touch one of yours at a corner and may never touch one along an edge. Who can't go on, stops.
 *   Every square laid is a point, all pieces laid 15 more. 14 squares wide for two, 20 for more.
 * Nine men's morris (2): put nine men on the 24 points, then move along the lines. Three in a line take a man.
 * Walls and ways (2 to 4): be the first on the other side; a turn is a step or a wall, and a wall may never
 *   close the last way of anyone.
 * Five in a row (2): a stone each in turn on 13 lines; the first line of five wins.
 * Colour spill (2): every tile has one of six colours. A turn gives your own area a new colour, and the tiles of that
 *   colour beside it join it; your own and the rival's colour can't be chosen. More tiles in the end win.
 */
import { leaders, nextSeat, perSeat, rules, seatsOf } from './cards.js';
import { clone, logEvent, randInt, shuffle } from './util.js';

/* ---------- go ---------- */

export const W = 9;
const CELLS = W * W;
const NEAR = Array.from({ length: CELLS }, (_, i) => {
  const x = i % W;
  const y = Math.floor(i / W);
  return [x > 0 && i - 1, x < W - 1 && i + 1, y > 0 && i - W, y < W - 1 && i + W].filter((c) => c !== false);
});
const KOMI = 6.5;

/* The group of a stone and whether it has a liberty (stops at the first one when `quick`). */
function group(b, at, quick) {
  const c = b[at];
  const seen = [at];
  const libs = new Set();
  for (let k = 0; k < seen.length; k += 1) {
    for (const n of NEAR[seen[k]]) {
      if (b[n] === -1) { libs.add(n); if (quick) return { libs }; } else if (b[n] === c && !seen.includes(n)) seen.push(n);
    }
  }
  return { stones: seen, libs };
}
/* Puts a stone on the board (an array of -1, 0, 1): how many it takes, or -1 when it isn't allowed. */
function put(b, at, c) {
  b[at] = c;
  let taken = 0;
  let last = -1;
  for (const n of NEAR[at]) {
    if (b[n] !== 1 - c) continue;
    const g = group(b, n, true);
    if (g.libs.size) continue;
    for (const s of group(b, n).stones) { b[s] = -1; taken += 1; last = s; }
  }
  if (!taken && !group(b, at, true).libs.size) { b[at] = -1; return { taken: -1, last }; }
  return { taken, last };
}
const parse = (s) => Array.from(s, (c) => (c === '.' ? -1 : Number(c)));
const text = (b) => b.map((c) => (c < 0 ? '.' : c)).join('');
/* An eye of one's own: never fill it. */
const eye = (b, at, c) => NEAR[at].every((n) => b[n] === c) && [-W - 1, -W + 1, W - 1, W + 1].filter((d) => { const x = (at % W) + (Math.abs(d) === W + 1 ? Math.sign(d) : -Math.sign(d)); return x >= 0 && x < W && b[at + d] === 1 - c; }).length < 2;

/* Who owns each point when only one colour reaches it: [black, white] points; owner per point. */
export function area(b) {
  const owner = b.slice();
  const seen = new Set();
  for (let i = 0; i < CELLS; i += 1) {
    if (b[i] !== -1 || seen.has(i)) continue;
    const region = [i];
    const touch = new Set();
    seen.add(i);
    for (let k = 0; k < region.length; k += 1) for (const n of NEAR[region[k]]) {
      if (b[n] === -1) { if (!seen.has(n)) { seen.add(n); region.push(n); } } else touch.add(b[n]);
    }
    const o = touch.size === 1 ? [...touch][0] : -1;
    for (const c of region) owner[c] = o;
  }
  return owner;
}
/* Plays at random to the end. */
function playout(b, c, rng) {
  let passes = 0;
  let ko = -1;
  for (let k = 0; k < 130 && passes < 2; k += 1) {
    const from = randInt(CELLS, rng);
    let moved = false;
    for (let j = 0; j < CELLS; j += 1) {
      const at = (from + j * 7) % CELLS;
      if (b[at] !== -1 || at === ko || eye(b, at, c)) continue;
      const r = put(b, at, c);
      if (r.taken < 0) continue;
      ko = r.taken === 1 ? r.last : -1;
      moved = true;
      break;
    }
    passes = moved ? 0 : passes + 1;
    c = 1 - c;
  }
  return area(b);
}
/* Takes away the stones that nearly always die when the position is played out. */
export function settle(b, rng, n = 50) {
  const own = Array(CELLS).fill(0);
  for (let k = 0; k < n; k += 1) playout(b.slice(), k % 2, rng).forEach((o, i) => { own[i] += o === b[i] ? 1 : 0; });
  const dead = [];
  const seen = new Set();
  for (let i = 0; i < CELLS; i += 1) {
    if (b[i] < 0 || seen.has(i)) continue;
    const { stones } = group(b, i);
    stones.forEach((s) => seen.add(s));
    if (stones.reduce((a, s) => a + own[s], 0) / stones.length < n * 0.3) dead.push(...stones);
  }
  return dead;
}

export const go = rules({
  SEATS: 2,
  TURN_SEC: 60,
  create(_opts, rng = Math.random) {
    const s = { active: [0, 1], black: randInt(2, rng), board: '.'.repeat(CELLS), prev: '', taken: [0, 0], passes: 0, moves: 0, last: -1, w: null, log: [], seq: 0 };
    s.turn = s.black;
    logEvent(s, { type: 'start', seat: s.turn });
    return s;
  },
  act(state, seat, a, rng = Math.random) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    const s = clone(state);
    if (a?.type === 'put' && Number.isInteger(a.at) && a.at >= 0 && a.at < CELLS) {
      const b = parse(s.board);
      if (b[a.at] !== -1) return { error: 'OCCUPIED' };
      const r = put(b, a.at, seat);
      if (r.taken < 0) return { error: 'NO_LIBERTIES' };
      if (text(b) === s.prev) return { error: 'KO' };
      s.prev = s.board;
      s.board = text(b);
      s.taken[seat] += r.taken;
      s.passes = 0;
      s.last = a.at;
      logEvent(s, { type: 'put', seat, at: a.at, taken: r.taken });
    } else if (a?.type === 'pass') {
      s.passes += 1;
      s.last = -1;
      s.prev = '';
      logEvent(s, { type: 'pass', seat });
    } else return { error: 'BAD_ACTION' };
    s.log = s.log.slice(-10);
    s.moves += 1;
    s.turn = 1 - seat;
    if (s.passes >= 2 || s.moves >= 200) {
      const b = parse(s.board);
      s.dead = settle(b, rng);
      for (const i of s.dead) b[i] = -1;
      const own = area(b);
      s.owner = text(own);
      s.pts = [0, 1].map((c) => own.filter((o) => o === c).length + (c === s.black ? 0 : KOMI));
      s.w = leaders(s.pts, s.active);
      s.turn = -1;
      logEvent(s, { type: 'end' });
    }
    return { state: s };
  },
  /* Tries the most promising points with random games. */
  auto(s, seat, rng = Math.random) {
    const b = parse(s.board);
    const list = [];
    const libs = {};
    const libsOf = (i) => (libs[i] === undefined ? (libs[i] = group(b, i).libs.size) : libs[i]);
    for (let at = 0; at < CELLS; at += 1) {
      if (b[at] !== -1 || eye(b, at, seat)) continue;
      const c = b.slice();
      const r = put(c, at, seat);
      if (r.taken < 0 || text(c) === s.prev) continue;
      const x = at % W;
      const y = Math.floor(at / W);
      const edge = Math.min(x, y, W - 1 - x, W - 1 - y);
      let v = rng() * 2 + [-2, 0.4, 2, 1.4, 1][edge] + r.taken * 4;
      for (const n of NEAR[at]) {
        if (b[n] === 1 - seat) v += libsOf(n) === 2 ? 3 : 1;
        if (b[n] === seat) v += libsOf(n) === 1 ? 6 : 0.4;
      }
      if (group(c, at).libs.size === 1) v -= 5;
      if (s.last >= 0 && Math.abs((s.last % W) - x) + Math.abs(Math.floor(s.last / W) - y) <= 2) v += 1.6;
      list.push({ at, v, c });
    }
    list.sort((p, q) => q.v - p.v);
    const score = (own) => own.reduce((a, o) => a + (o === seat ? 1 : o === 1 - seat ? -1 : 0), 0) + (seat === s.black ? -KOMI : KOMI);
    let best = null;
    for (const m of list.slice(0, 12)) {
      let sum = 0;
      for (let k = 0; k < 14; k += 1) { const d = score(playout(m.c.slice(), 1 - seat, rng)); sum += Math.sign(d) * 14 + d * 0.4; }
      const v = sum / 14 + m.v * 0.35;
      if (!best || v > best.v) best = { at: m.at, v };
    }
    if (!best) return { type: 'pass' };
    /* passing when nothing more can be won: the other has passed and the count is good, or only own ground is left */
    if (s.moves > 24) {
      const own = Array(CELLS).fill(0);
      for (let k = 0; k < 24; k += 1) playout(b.slice(), seat, rng).forEach((o, i) => { own[i] += o === seat ? 1 : o === 1 - seat ? -1 : 0; });
      const lead = own.reduce((a, o) => a + (o > 14 ? 1 : o < -14 ? -1 : 0), 0) + (seat === s.black ? -KOMI : KOMI);
      const open = own.filter((o, i) => b[i] === -1 && Math.abs(o) < 17).length;
      if (!open || (s.passes && lead > 2) || s.moves > 130) return { type: 'pass' };
      if (Math.abs(own[best.at]) >= 22) {
        const other = list.find((m) => Math.abs(own[m.at]) < 18);
        if (!other) return { type: 'pass' };
        return { type: 'put', at: other.at };
      }
    }
    return { type: 'put', at: best.at };
  },
  view: (s) => clone(s),
});

/* ---------- corners ---------- */

/* The 21 pieces, as rows of squares. */
export const PIECES = ['#', '##', '###', '#./##', '####', '##/##', '#../###', '.#./###', '.##/##.', '#####', '#.../####', '##./###', '.##/##./.#.', '..##/###.', '#.#/###', '#../###/#..', '#../#../###', '##./.##/..#', '.#./###/.#.', '.#../####', '##./.#./.##'].map((p) => p.split('/').flatMap((r, y) => Array.from(r).flatMap((c, x) => (c === '#' ? [[x, y]] : []))));
/* A piece turned `o` times (0 to 7: four turns, and four more of its mirror image), moved to the corner. */
export function shape(p, o) {
  const c = PIECES[p].map(([x, y]) => { let q = o >= 4 ? [-x, y] : [x, y]; for (let k = 0; k < o % 4; k += 1) q = [-q[1], q[0]]; return q; });
  const [mx, my] = [Math.min(...c.map((q) => q[0])), Math.min(...c.map((q) => q[1]))];
  return c.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
const TURNS = PIECES.map((_, p) => {
  const seen = new Set();
  return [0, 1, 2, 3, 4, 5, 6, 7].filter((o) => { const k = JSON.stringify(shape(p, o)); if (seen.has(k)) return false; seen.add(k); return true; });
});
export const sizeFor = (players) => (players === 2 ? 14 : 20);
/* where each player starts */
export const startOf = (s, seat) => {
  const i = s.active.indexOf(seat);
  const e = s.size - 1;
  return s.active.length === 2 ? [[4, 4], [9, 9]][i] : [[0, 0], [e, 0], [e, e], [0, e]][i];
};
const cell = (s, x, y) => (x < 0 || y < 0 || x >= s.size || y >= s.size ? '' : s.board[y * s.size + x]);
/* '' when the piece may go there, else why not */
export function fits(s, seat, p, o, x, y) {
  const me = String(seat);
  const squares = shape(p, o).map(([a, b]) => [a + x, b + y]);
  let corner = false;
  const [sx, sy] = startOf(s, seat);
  const first = s.hands[seat].length === PIECES.length;
  for (const [a, b] of squares) {
    if (cell(s, a, b) !== '.') return 'NO_ROOM_THERE';
    if (cell(s, a - 1, b) === me || cell(s, a + 1, b) === me || cell(s, a, b - 1) === me || cell(s, a, b + 1) === me) return 'EDGES_TOUCH';
    if (first ? a === sx && b === sy : cell(s, a - 1, b - 1) === me || cell(s, a + 1, b - 1) === me || cell(s, a - 1, b + 1) === me || cell(s, a + 1, b + 1) === me) corner = true;
  }
  return corner ? '' : first ? 'START_ON_THE_MARK' : 'TOUCH_A_CORNER';
}
/* The squares where a corner may be used: empty, touching a corner of the player's but no edge. */
export function anchors(s, seat) {
  if (s.hands[seat].length === PIECES.length) return [startOf(s, seat)];
  const me = String(seat);
  const out = [];
  for (let y = 0; y < s.size; y += 1) for (let x = 0; x < s.size; x += 1) {
    if (cell(s, x, y) !== '.' || cell(s, x - 1, y) === me || cell(s, x + 1, y) === me || cell(s, x, y - 1) === me || cell(s, x, y + 1) === me) continue;
    if (cell(s, x - 1, y - 1) === me || cell(s, x + 1, y - 1) === me || cell(s, x - 1, y + 1) === me || cell(s, x + 1, y + 1) === me) out.push([x, y]);
  }
  return out;
}
/* Ways to go on: every one, or the first `max`. */
export function placings(s, seat, max = 1e9, order = null) {
  const at = anchors(s, seat);
  const out = [];
  for (const p of order || s.hands[seat].slice().sort((a, b) => b - a)) {
    for (const o of TURNS[p]) {
      const sh = shape(p, o);
      for (const [ax, ay] of at) for (const [dx, dy] of sh) {
        if (fits(s, seat, p, o, ax - dx, ay - dy) === '') out.push({ p, o, x: ax - dx, y: ay - dy });
        if (out.length >= max) return out;
      }
    }
  }
  return out;
}

export const polys = rules({
  SEATS: 4,
  MIN_SEATS: 2,
  TURN_SEC: 75,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, 4, 2);
    const size = sizeFor(active.length);
    const s = { active, size, board: '.'.repeat(size * size), hands: perSeat(4, active, () => PIECES.map((_, i) => i)), out: perSeat(4, active, () => 0), pts: perSeat(4, active, () => 0), last: [], turn: active[randInt(active.length, rng)], w: null, log: [], seq: 0 };
    logEvent(s, { type: 'start', seat: s.turn });
    return s;
  },
  act(state, seat, a) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (!a || a.type !== 'lay' || !state.hands[seat].includes(a.p) || !(a.o >= 0 && a.o < 8) || !Number.isInteger(a.o) || !Number.isInteger(a.x) || !Number.isInteger(a.y)) return { error: 'BAD_ACTION' };
    const why = fits(state, seat, a.p, a.o, a.x, a.y);
    if (why) return { error: why };
    const s = clone(state);
    const b = Array.from(s.board);
    s.last = shape(a.p, a.o).map(([x, y]) => (y + a.y) * s.size + x + a.x);
    for (const c of s.last) b[c] = String(seat);
    s.board = b.join('');
    s.hands[seat] = s.hands[seat].filter((p) => p !== a.p);
    s.pts[seat] += s.last.length + (s.hands[seat].length ? 0 : 15);
    logEvent(s, { type: 'lay', seat, p: a.p, cells: s.last });
    s.log = s.log.slice(-10);
    /* the next one who can still lay something */
    s.turn = -1;
    for (let k = 1; k <= s.active.length; k += 1) {
      const x = nextSeat(s.active, seat, k);
      if (s.out[x]) continue;
      if (s.hands[x].length && placings(s, x, 1).length) { s.turn = x; break; }
      s.out[x] = 1;
      logEvent(s, { type: 'out', seat: x });
    }
    if (s.turn < 0) s.w = leaders(s.pts, s.active);
    return { state: s };
  },
  auto(s, seat, rng = Math.random) {
    /* big pieces first; the way that opens the most corners and goes towards the middle */
    const hand = shuffle(s.hands[seat], rng).sort((a, b) => PIECES[b].length - PIECES[a].length);
    const ways = placings(s, seat, 160, hand);
    const mid = (s.size - 1) / 2;
    let best = null;
    for (const m of shuffle(ways, rng).slice(0, 26)) {
      const b = Array.from(s.board);
      const cells = shape(m.p, m.o).map(([x, y]) => [x + m.x, y + m.y]);
      for (const [x, y] of cells) b[y * s.size + x] = String(seat);
      const t = { ...s, board: b.join(''), hands: s.hands.map((h, i) => (i === seat ? h.filter((p) => p !== m.p) : h)) };
      const far = Math.min(...cells.map(([x, y]) => Math.abs(x - mid) + Math.abs(y - mid)));
      const v = PIECES[m.p].length * 3 + anchors(t, seat).length * 0.8 - far * 0.35 + rng();
      if (!best || v > best.v) best = { ...m, v };
    }
    return { type: 'lay', p: best.p, o: best.o, x: best.x, y: best.y };
  },
  view: (s) => clone(s),
});

/* ---------- nine men's morris ---------- */

/* The points: three squares inside each other, eight points each, from the top left corner clockwise. */
export const MILL_AT = [3, 2, 1].flatMap((r) => [[-r, -r], [0, -r], [r, -r], [r, 0], [r, r], [0, r], [-r, r], [-r, 0]]).map(([x, y]) => [x + 3, y + 3]);
export const MILL_NEAR = Array.from({ length: 24 }, (_, i) => {
  const ring = Math.floor(i / 8) * 8;
  const k = i % 8;
  return [ring + ((k + 1) % 8), ring + ((k + 7) % 8), k % 2 && i >= 8 && i - 8, k % 2 && i < 16 && i + 8].filter((x) => x !== false);
});
const LINES = [0, 8, 16].flatMap((r) => [[0, 1, 2], [2, 3, 4], [4, 5, 6], [6, 7, 0]].map((l) => l.map((x) => x + r))).concat([1, 3, 5, 7].map((k) => [k, k + 8, k + 16]));
const LINES_AT = Array.from({ length: 24 }, (_, i) => LINES.filter((l) => l.includes(i)));
const inMill = (b, at) => LINES_AT[at].some((l) => l.every((x) => b[x] === b[at]));
const menOf = (b, c) => b.reduce((n, x) => n + (x === c), 0);
/* The men of `c` that may be taken: those outside a line, or any if all stand in one. */
export function takeable(b, c) {
  const mine = b.map((x, i) => (x === c ? i : -1)).filter((i) => i >= 0);
  const loose = mine.filter((i) => !inMill(b, i));
  return loose.length ? loose : mine;
}
/* The moves of `seat`, without the taking: [{ from, to }], from -1 while men are still in hand. */
export function millMoves(s, seat) {
  const free = s.board.map((x, i) => (x === -1 ? i : -1)).filter((i) => i >= 0);
  if (s.hand[seat] > 0) return free.map((to) => ({ from: -1, to }));
  const fly = menOf(s.board, seat) === 3;
  return s.board.flatMap((x, from) => (x === seat ? (fly ? free : MILL_NEAR[from].filter((to) => s.board[to] === -1)).map((to) => ({ from, to })) : []));
}
/* For the bot: every whole move of `c` on { board, hand }, the taking included. */
function millTurns(s, c) {
  const out = [];
  for (const { from, to } of millMoves(s, c)) {
    const b = s.board.slice();
    if (from >= 0) b[from] = -1;
    b[to] = c;
    const hand = s.hand.slice();
    if (from < 0) hand[c] -= 1;
    if (!inMill(b, to)) { out.push({ from, to, take: -1, s: { board: b, hand } }); continue; }
    for (const take of takeable(b, 1 - c)) { const d = b.slice(); d[take] = -1; out.push({ from, to, take, s: { board: d, hand } }); }
  }
  return out;
}
function millWorth(s, c) {
  const side = (x) => {
    const b = s.board;
    let v = (menOf(b, x) + s.hand[x]) * 100;
    for (const l of LINES) { const own = l.filter((i) => b[i] === x).length; if (own === 3) v += 12; else if (own === 2 && l.some((i) => b[i] === -1)) v += 9; }
    for (let i = 0; i < 24; i += 1) if (b[i] === x) v += MILL_NEAR[i].reduce((n, j) => n + (b[j] === -1 ? 2 : 0), 0) + MILL_NEAR[i].length;
    return v;
  };
  return side(c) - side(1 - c);
}
function millSearch(s, c, depth, alpha, beta) {
  if (menOf(s.board, c) + s.hand[c] < 3) return -9000 - depth;
  const turns = depth ? millTurns(s, c) : millMoves(s, c);
  if (!turns.length) return -9000 - depth;
  if (!depth) return millWorth(s, c);
  let best = -Infinity;
  for (const m of turns.sort((a, b) => b.take - a.take)) {
    best = Math.max(best, -millSearch(m.s, 1 - c, depth - 1, -beta, -Math.max(alpha, best)));
    if (best >= beta) break;
  }
  return best;
}
const QUIET = 60; /* so many moves without a new man or a taken one: a draw */

export const mill = rules({
  SEATS: 2,
  TURN_SEC: 45,
  LEAVER_BECOMES_BOT: false,
  create(_opts, rng = Math.random) {
    const s = { active: [0, 1], board: Array(24).fill(-1), hand: [9, 9], lost: [0, 0], turn: randInt(2, rng), take: false, last: [], quiet: 0, w: null, log: [], seq: 0 };
    logEvent(s, { type: 'start', seat: s.turn });
    return s;
  },
  act(state, seat, a) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    const s = clone(state);
    if (s.take) {
      if (a?.type !== 'take' || !Number.isInteger(a.at) || s.board[a.at] !== 1 - seat) return { error: 'TAKE_ONE' };
      if (!takeable(s.board, 1 - seat).includes(a.at)) return { error: 'IN_A_MILL' };
      s.board[a.at] = -1;
      s.lost[1 - seat] += 1;
      s.take = false;
      s.quiet = 0;
      logEvent(s, { type: 'take', seat, at: a.at });
    } else {
      const from = s.hand[seat] > 0 ? -1 : a?.from;
      if (a?.type !== 'go' || !millMoves(s, seat).some((m) => m.from === from && m.to === a.to)) return { error: 'ILLEGAL_MOVE' };
      if (from >= 0) s.board[from] = -1; else s.hand[seat] -= 1;
      s.board[a.to] = seat;
      s.last = from >= 0 ? [from, a.to] : [a.to];
      s.quiet = from >= 0 ? s.quiet + 1 : 0;
      const line = inMill(s.board, a.to);
      logEvent(s, { type: 'go', seat, from, to: a.to, mill: line });
      if (line) { s.take = true; return { state: s }; }
    }
    s.turn = 1 - seat;
    if (menOf(s.board, s.turn) + s.hand[s.turn] < 3 || !millMoves(s, s.turn).length) s.w = [seat];
    else if (s.quiet >= QUIET) s.w = [0, 1];
    if (s.w) { s.turn = -1; logEvent(s, { type: 'end', w: s.w }); }
    return { state: s };
  },
  auto(state, seat, rng = Math.random) {
    /* the man to take was decided together with the move; here it is simply the best one */
    const pick = (list, worth) => list.map((x) => ({ x, v: worth(x) + rng() * 3 })).reduce((p, q) => (q.v > p.v ? q : p)).x;
    if (state.take) return { type: 'take', at: pick(takeable(state.board, 1 - seat), (at) => { const b = state.board.slice(); b[at] = -1; return -millSearch({ board: b, hand: state.hand }, 1 - seat, 1, -1e9, 1e9); }) };
    const turns = millTurns(state, seat);
    const m = pick(turns, (x) => -millSearch(x.s, 1 - seat, turns.length > 30 ? 1 : 2, -1e9, 1e9));
    return m.from < 0 ? { type: 'go', to: m.to } : { type: 'go', from: m.from, to: m.to };
  },
  view: (s) => s,
});

/* ---------- walls and ways ---------- */

/*
 * Nine by nine squares. A wall is two squares long and starts at one of the 8 × 8 crossings (row * 8 + column):
 * `h` lies between two rows, `v` between two columns. Seats start in the middle of their side: bottom, top, left, right.
 */
export const FENCES = { 2: 10, 3: 7, 4: 5 };
const LONGEST_WALK = 400; /* moves; then whoever is nearest wins */
const SIDE = [(c) => c < 9, (c) => c >= 72, (c) => c % 9 === 8, (c) => c % 9 === 0];
export const homeOf = (seat, cell) => SIDE[seat](cell);
/* May one step from cell a to its neighbour b? */
function openWay(s, a, b) {
  const [r, c] = [Math.floor(Math.min(a, b) / 9), Math.min(a, b) % 9];
  const wall = (list, y, x) => y >= 0 && y < 8 && x >= 0 && x < 8 && list.includes(y * 8 + x);
  return Math.abs(a - b) === 9 ? !wall(s.h, r, c) && !wall(s.h, r, c - 1) : !wall(s.v, r, c) && !wall(s.v, r - 1, c);
}
const beside = (c) => [c >= 9 && c - 9, c % 9 < 8 && c + 1, c < 72 && c + 9, c % 9 > 0 && c - 1].filter((x) => x !== false);
/* Where a pawn can go: one step, over a neighbour, or past it to the side when the way over is closed. */
export function wallSteps(s, seat) {
  const at = s.pos[seat];
  const taken = (c) => s.active.some((x) => x !== seat && s.pos[x] === c);
  const out = new Set();
  for (const n of beside(at)) {
    if (!openWay(s, at, n)) continue;
    if (!taken(n)) { out.add(n); continue; }
    const over = n + (n - at);
    if (beside(n).includes(over) && openWay(s, n, over) && !taken(over)) { out.add(over); continue; }
    for (const m of beside(n)) if (m !== at && m !== over && openWay(s, n, m) && !taken(m)) out.add(m);
  }
  return [...out];
}
/* Steps to the far side for each cell, going backwards from it (other pawns don't count): an array of 81. */
function distances(s, seat) {
  const d = Array(81).fill(-1);
  const q = [];
  for (let c = 0; c < 81; c += 1) if (homeOf(seat, c)) { d[c] = 0; q.push(c); }
  for (let k = 0; k < q.length; k += 1) for (const n of beside(q[k])) if (d[n] < 0 && openWay(s, q[k], n)) { d[n] = d[q[k]] + 1; q.push(n); }
  return d;
}
export const wayLeft = (s, seat) => distances(s, seat)[s.pos[seat]];
/* Why a wall can't stand there, or ''. */
export function wallFits(s, dir, at) {
  const [r, c] = [Math.floor(at / 8), at % 8];
  const own = dir === 'h' ? s.h : s.v;
  if (s.h.includes(at) || s.v.includes(at)) return 'WALL_TAKEN';
  if (dir === 'h' ? (c > 0 && own.includes(at - 1)) || (c < 7 && own.includes(at + 1)) : (r > 0 && own.includes(at - 8)) || (r < 7 && own.includes(at + 8))) return 'WALL_TAKEN';
  const t = { ...s, [dir]: own.concat([at]) };
  return s.active.every((x) => wayLeft(t, x) >= 0) ? '' : 'WALL_CLOSES';
}

export const walls = rules({
  SEATS: 4,
  MIN_SEATS: 2,
  TURN_SEC: 45,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, 4, 2);
    const s = { active, pos: perSeat(4, active, (i) => [76, 4, 36, 44][i]), left: perSeat(4, active, () => FENCES[active.length]), h: [], v: [], turn: active[randInt(active.length, rng)], moves: 0, last: null, w: null, log: [], seq: 0 };
    logEvent(s, { type: 'start', seat: s.turn });
    return s;
  },
  act(state, seat, a) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    const s = clone(state);
    if (a?.type === 'step' && Number.isInteger(a.to)) {
      if (!wallSteps(s, seat).includes(a.to)) return { error: 'ILLEGAL_MOVE' };
      logEvent(s, { type: 'step', seat, from: s.pos[seat], to: a.to });
      s.pos[seat] = a.to;
      s.last = null;
      if (homeOf(seat, a.to)) s.w = [seat];
    } else if (a?.type === 'wall' && ['h', 'v'].includes(a.dir) && Number.isInteger(a.at) && a.at >= 0 && a.at < 64) {
      if (!s.left[seat]) return { error: 'NO_WALLS' };
      const error = wallFits(s, a.dir, a.at);
      if (error) return { error };
      s[a.dir].push(a.at);
      s.left[seat] -= 1;
      s.last = { dir: a.dir, at: a.at, seat };
      logEvent(s, { type: 'wall', seat, dir: a.dir, at: a.at });
    } else if (a?.type === 'stay' && !wallSteps(s, seat).length) logEvent(s, { type: 'stay', seat }); /* shut in by pawns and walls */
    else return { error: 'BAD_ACTION' };
    s.moves += 1;
    if (!s.w && s.moves >= LONGEST_WALK) s.w = [leaders(perSeat(4, s.active, (i) => wayLeft(s, i)), s.active, true)[0]];
    if (s.w) { s.turn = -1; logEvent(s, { type: 'end', w: s.w }); } else s.turn = nextSeat(s.active, seat);
    return { state: s };
  },
  /* Runs the shortest way; when someone else is nearer, it looks for the wall that costs them most and it least. */
  auto(state, seat, rng = Math.random) {
    const steps = wallSteps(state, seat);
    const d = distances(state, seat);
    const mine = d[state.pos[seat]];
    const rival = state.active.filter((x) => x !== seat).map((x) => ({ x, way: wayLeft(state, x) })).reduce((a, b) => (b.way < a.way ? b : a));
    if (state.left[seat] && (!steps.length || (rival.way <= mine && rng() < 0.85) || rival.way <= 2)) {
      let best = null;
      const p = state.pos[rival.x];
      for (const dir of ['h', 'v']) {
        for (let at = 0; at < 64; at += 1) {
          /* only walls near the one to be stopped */
          if (Math.abs(Math.floor(at / 8) - Math.floor(p / 9)) > 3 || Math.abs((at % 8) - (p % 9)) > 3 || wallFits(state, dir, at)) continue;
          const t = { ...state, [dir]: state[dir].concat([at]) };
          const v = wayLeft(t, rival.x) - rival.way - (wayLeft(t, seat) - mine) * 1.2 + rng() * 0.3;
          if (!best || v > best.v) best = { v, dir, at };
        }
      }
      if (best && (best.v >= 0.8 || !steps.length)) return { type: 'wall', dir: best.dir, at: best.at };
    }
    if (!steps.length) return { type: 'stay' };
    return { type: 'step', to: steps.map((to) => ({ to, v: d[to] + rng() * 0.5 })).reduce((a, b) => (b.v < a.v ? b : a)).to };
  },
  view: (s) => s,
});

/* ---------- five in a row ---------- */

export const LN = 13;
const FIVES = [];
for (let y = 0; y < LN; y += 1) for (let x = 0; x < LN; x += 1) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) if (x + dx * 4 >= 0 && x + dx * 4 < LN && y + dy * 4 < LN) FIVES.push([0, 1, 2, 3, 4].map((k) => (y + dy * k) * LN + x + dx * k));
const FIVES_AT = Array.from({ length: LN * LN }, (_, i) => FIVES.filter((l) => l.includes(i)));
/* what a stone is worth in a window of five that holds so many own stones already, or so many of the other's */
const BUILD = [1, 14, 170, 2600, 1e7];
const STOP = [1, 11, 130, 2100, 1e6];

export const five = rules({
  SEATS: 2,
  TURN_SEC: 40,
  LEAVER_BECOMES_BOT: false,
  create(_opts, rng = Math.random) {
    const s = { active: [0, 1], board: '.'.repeat(LN * LN), black: randInt(2, rng), last: -1, line: null, w: null, log: [], seq: 0 };
    s.turn = s.black;
    logEvent(s, { type: 'start', seat: s.turn });
    return s;
  },
  act(state, seat, a) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (a?.type !== 'put' || !Number.isInteger(a.at) || state.board[a.at] !== '.') return { error: 'ILLEGAL_MOVE' };
    const s = clone(state);
    s.board = s.board.slice(0, a.at) + seat + s.board.slice(a.at + 1);
    s.last = a.at;
    logEvent(s, { type: 'put', seat, at: a.at });
    s.line = FIVES_AT[a.at].find((l) => l.every((i) => s.board[i] === String(seat))) || null;
    if (s.line) s.w = [seat];
    else if (!s.board.includes('.')) s.w = [0, 1];
    s.turn = s.w ? -1 : 1 - seat;
    return { state: s };
  },
  auto(s, seat, rng = Math.random) {
    const me = String(seat);
    if (s.last < 0) return { type: 'put', at: 6 * LN + 6 };
    let best = null;
    for (let i = 0; i < LN * LN; i += 1) {
      if (s.board[i] !== '.') continue;
      let v = 0;
      for (const l of FIVES_AT[i]) {
        let own = 0;
        let other = 0;
        for (const c of l) if (s.board[c] === me) own += 1; else if (s.board[c] !== '.') other += 1;
        if (!other) v += BUILD[own];
        if (!own) v += STOP[other];
      }
      v *= 0.92 + rng() * 0.16;
      if (!best || v > best.v) best = { v, at: i };
    }
    return { type: 'put', at: best.at };
  },
  view: (s) => s,
});

/* ---------- colour spill ---------- */

export const SP = { W: 8, H: 7, COLOURS: 6 };
const TILES = SP.W * SP.H;
const SIDES = Array.from({ length: TILES }, (_, i) => [i % SP.W > 0 && i - 1, i % SP.W < SP.W - 1 && i + 1, i >= SP.W && i - SP.W, i < TILES - SP.W && i + SP.W].filter((x) => x !== false));
const IDLE = 6; /* turns without a new tile: then the game is over */
/* The tiles that `seat` wins with colour `c`. */
export function spilled(s, seat, c) {
  const own = s.owner.map((o, i) => (o === seat ? i : -1)).filter((i) => i >= 0);
  const won = new Set();
  for (let k = 0; k < own.length; k += 1) for (const x of SIDES[own[k]]) if (s.owner[x] < 0 && s.tiles[x] === c && !won.has(x)) { won.add(x); own.push(x); }
  return [...won];
}
export const shutOut = (s) => [0, 1].map((x) => s.tiles[s.owner.indexOf(x)]);

export const flood = rules({
  SEATS: 2,
  TURN_SEC: 30,
  LEAVER_BECOMES_BOT: false,
  create(_opts, rng = Math.random) {
    const tiles = [];
    /* no two neighbours alike, and the two corners differ */
    for (let i = 0; i < TILES; i += 1) { do tiles[i] = randInt(SP.COLOURS, rng); while ((i % SP.W && tiles[i - 1] === tiles[i]) || (i >= SP.W && tiles[i - SP.W] === tiles[i]) || (i === TILES - SP.W && tiles[i] === tiles[SP.W - 1])); }
    const s = { active: [0, 1], tiles, owner: Array(TILES).fill(-1), pts: [1, 1], turn: randInt(2, rng), idle: 0, fresh: [], w: null, log: [], seq: 0 };
    s.owner[TILES - SP.W] = 0;
    s.owner[SP.W - 1] = 1;
    logEvent(s, { type: 'start', seat: s.turn });
    return s;
  },
  act(state, seat, a) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (a?.type !== 'spill' || !Number.isInteger(a.c) || a.c < 0 || a.c >= SP.COLOURS) return { error: 'BAD_ACTION' };
    if (shutOut(state).includes(a.c)) return { error: 'COLOUR_TAKEN' };
    const s = clone(state);
    s.fresh = spilled(s, seat, a.c);
    for (const i of s.fresh) s.owner[i] = seat;
    for (let i = 0; i < TILES; i += 1) if (s.owner[i] === seat) s.tiles[i] = a.c;
    s.pts[seat] += s.fresh.length;
    s.idle = s.fresh.length ? 0 : s.idle + 1;
    logEvent(s, { type: 'spill', seat, c: a.c, got: s.fresh.length });
    /* nobody can catch up with more than half */
    if (s.pts[seat] * 2 > TILES || s.pts[0] + s.pts[1] === TILES || s.idle >= IDLE) s.w = leaders(s.pts, s.active);
    s.turn = s.w ? -1 : 1 - seat;
    return { state: s };
  },
  auto(s, seat, rng = Math.random) {
    const free = [0, 1, 2, 3, 4, 5].filter((c) => !shutOut(s).includes(c));
    const after = (t, x, c) => { const o = t.owner.slice(); const q = t.tiles.slice(); for (const i of spilled(t, x, c)) o[i] = x; o.forEach((k, i) => { if (k === x) q[i] = c; }); return { owner: o, tiles: q }; };
    const gain = (t, x) => Math.max(0, ...[0, 1, 2, 3, 4, 5].filter((c) => !shutOut(t).includes(c)).map((c) => spilled(t, x, c).length));
    /* what it wins now, what that opens up, and what is left for the other */
    const worth = (c) => { const t = after(s, seat, c); return spilled(s, seat, c).length * 1.5 + gain(t, seat) * 0.6 - gain(t, 1 - seat) * 0.8 + rng(); };
    return { type: 'spill', c: free.map((c) => ({ c, v: worth(c) })).reduce((p, q) => (q.v > p.v ? q : p)).c };
  },
  view: (s) => s,
});
