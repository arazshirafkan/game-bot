/*
 * Races and battles that run on a clock, and an adventure for a group. Pure. act() gets the seconds since the
 * start as its fifth argument (lib/rooms.js); bots say { type: 'auto' } once and then play in tick().
 *
 * Pair race (pairs, 2–4): everybody has the same pile of tiles; two alike that are both free (nothing on top, one
 *   side open) go away. First to clear the pile wins. When no pair is left the rest is mixed.
 * Bubble battle (clash, 2–4): the bubble shooter of solitaire.js, each in a field of one's own; a big burst sends
 *   rows to a rival. Who is pushed over the line is out.
 * Falling stacks (stacks, 2–4): columns of three coloured stones fall; three or more alike in any direction go, what
 *   falls after that may go on. Long chains throw rocks at a rival. Who has no room left is out.
 * Bounce race (bounce, 2–4): tap to jump upwards; a bar lets a ball through only where it has the ball's colour,
 *   and the colour changes after each. A wrong touch costs a moment. The client sends its taps, and the server
 *   plays them again in whole numbers, never faster than the clock.
 * March (march, 2): five lanes; strength grows with time and pays for troops. Where two meet the heavier pushes the
 *   lighter back; who gets through hurts the other camp, and the light ones hurt most. flow() moves it all in quarters
 *   of a second, so that the client can go on between two answers of the server.
 * Quest (quest, 2–5): a group against the dungeon. Everyone chooses a hero, the way is voted on, in a fight all choose
 *   at the same moment and twenty-sided dice decide. Won together if somebody is standing at the end.
 */
import { leaders, perSeat, rules, seatsOf } from './cards.js';
import { bubbleRow, SOLO, B } from './solitaire.js';
import { clone, logEvent, randInt, seeded, shuffle } from './util.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const whole = (x) => Number.isInteger(x);

/* What the races have in common: seats that play by themselves, and the end. `g`: the field of each seat. */
function race(f) {
  const at = (s, seat, sec, rng) => { s.at[seat] = sec + f.pace[0] + rng() * (f.pace[1] - f.pace[0]); };
  const game = rules({
    SEATS: 4,
    MIN_SEATS: 2,
    BOT_FILL: f.bots || 2,
    TURN_SEC: f.sec,
    LOOSE: true,
    create(opts, rng = Math.random) {
      const active = seatsOf(opts, 4, 2);
      const seed = randInt(1e9, rng);
      const s = { active, seed, g: perSeat(4, active, () => f.start(seed)), out: [], auto: perSeat(4, active, () => 0), at: perSeat(4, active, () => 0), pts: perSeat(4, active, () => 0), turn: -1, w: null, log: [], seq: 0 };
      for (const i of active) s.pts[i] = f.points(s.g[i]);
      logEvent(s, { type: 'start' });
      return s;
    },
    clock: () => 'play',
    waiting: (s) => (s.w ? [] : s.active.filter((i) => !s.auto[i] && !s.out.includes(i))),
    act(state, seat, a, rng = Math.random, sec = 0) {
      if (state.w) return { error: 'GAME_OVER' };
      if (state.out.includes(seat)) return { error: 'NOT_NOW' };
      const s = clone(state);
      if (a?.type === 'auto') { s.auto[seat] = 1; at(s, seat, sec, rng); return { state: s }; }
      const error = f.play(s, seat, a, sec);
      if (error) return { error };
      s.at[seat] = sec;
      f.settle(s, seat);
      return { state: s };
    },
    tick(state, sec, rng = Math.random) {
      if (state.w) return null;
      const s = clone(state);
      let changed = false;
      for (let k = 0; k < 60 && !s.w; k += 1) {
        const seat = s.active.find((i) => !s.out.includes(i) && (s.auto[i] ? s.at[i] <= sec : f.idle && sec - s.at[i] > f.idle));
        if (seat === undefined) break;
        f.bot(s, seat, !s.auto[seat], rng);
        if (s.auto[seat]) at(s, seat, s.at[seat], rng);
        else s.at[seat] = sec;
        f.settle(s, seat);
        changed = true;
      }
      return changed ? s : null;
    },
    expire(state) {
      if (state.w) return null;
      const s = clone(state);
      s.w = leaders(s.pts, s.active.filter((i) => !s.out.includes(i)));
      return s;
    },
    auto: () => ({ type: 'auto' }),
    view(state, seat) {
      const s = clone(state);
      delete s.seed;
      delete s.at;
      s.g = state.g.map((g, i) => (g && i === seat ? f.own(g) : g && f.other(g)));
      return s;
    },
    ...f.more,
  });
  return game;
}
const note = (s, ev) => { logEvent(s, ev); s.log = s.log.slice(-16); };

/* ---------- pair race ---------- */

export const PILE = [[0, 0, 6, 7], [1, 1, 4, 5], [2, 2, 2, 3]].flatMap(([ox, oy, w, h], z) => range(w * h).map((i) => [ox + (i % w), oy + Math.floor(i / w), z]));
const cellAt = (x, y, z) => PILE.findIndex((p) => p[0] === x && p[1] === y && p[2] === z);
const NEAR = PILE.map(([x, y, z]) => [cellAt(x, y, z + 1), cellAt(x - 1, y, z), cellAt(x + 1, y, z)]);
export const KINDS = 17;
/* Is the tile on place p free, when `on` are the places with a tile? */
export const isFree = (on, p) => { const [up, l, r] = NEAR[p]; return !(up >= 0 && on.has(up)) && !(l >= 0 && on.has(l) && r >= 0 && on.has(r)); };
/* Gives kinds to places so that the pile can be cleared: takes free pairs away and makes each a pair. */
function dealPile(places, kinds, rng) {
  for (let tries = 0; tries < 40; tries += 1) {
    const on = new Set(places);
    const pairs = shuffle(kinds, rng);
    const out = [];
    while (pairs.length) {
      const free = shuffle([...on].filter((p) => isFree(on, p)), rng);
      if (free.length < 2) break;
      const k = pairs.pop();
      for (const p of free.slice(0, 2)) { on.delete(p); out.push([p, k]); }
    }
    if (!pairs.length) return out.sort((a, b) => a[0] - b[0]);
  }
  /* what is left stands on itself: laid out flat, which can always be cleared */
  return dealPile(range(places.length), kinds, rng);
}
export function freePairs(t) {
  const on = new Set(t.map((x) => x[0]));
  const free = t.filter(([p]) => isFree(on, p));
  return free.flatMap((a, i) => free.slice(i + 1).filter((b) => b[1] === a[1]).map((b) => [a[0], b[0]]));
}
export const pairs = race({
  sec: 300,
  pace: [3, 6.4],
  start: (seed) => ({ t: dealPile(range(PILE.length), range(PILE.length / 2).map((i) => i % KINDS), seeded(seed)), mix: 0 }),
  points: (g) => PILE.length - g.t.length,
  play(s, seat, a) {
    if (a?.type !== 'take' || !Array.isArray(a.pairs) || !a.pairs.length || a.pairs.length > 34) return 'BAD_ACTION';
    const g = s.g[seat];
    for (const p of a.pairs) {
      const on = new Set(g.t.map((x) => x[0]));
      const two = Array.isArray(p) && p.length === 2 && p[0] !== p[1] ? p.map((q) => g.t.find((x) => x[0] === q)) : [];
      if (two.length !== 2 || !two[0] || !two[1] || two[0][1] !== two[1][1] || !two.every((x) => isFree(on, x[0]))) return 'BAD_ACTION';
      g.t = g.t.filter((x) => !two.includes(x));
      if (g.t.length && !freePairs(g.t).length) {
        g.mix += 1;
        g.t = dealPile(g.t.map((x) => x[0]), g.t.map((x) => x[1]).sort((x, y) => x - y).filter((_, i) => i % 2), seeded(s.seed + g.mix + g.t.length * 100));
        note(s, { type: 'mix', seat });
      }
    }
    return '';
  },
  bot(s, seat) { s.g[seat].t = s.g[seat].t.slice(2); },
  settle(s, seat) { s.pts[seat] = pairs.PILE_SIZE - s.g[seat].t.length; if (!s.g[seat].t.length) s.w = [seat]; },
  own: (g) => clone(g),
  other: () => ({}),
  more: { PILE_SIZE: PILE.length },
});

/* ---------- the two battles ---------- */

/* Field games: `play(g, m)` changes the field and says { send, over }, or null for a move that isn't possible. */
const battle = (f) => race({
  sec: 300,
  pace: f.pace,
  idle: 14,
  start: (seed) => { const g = { seed, k: 0, pending: 0, score: 0, ...f.start(seeded(seed)) }; return g; },
  points: () => 0,
  play(s, seat, a) {
    if (a?.type !== 'go' || !whole(a.m)) return 'BAD_ACTION';
    return strike(f, s, seat, a.m) ? '' : 'BAD_ACTION';
  },
  bot(s, seat, asleep, rng) { strike(f, s, seat, f.choose(s.g[seat], asleep, rng)); },
  settle(s) {
    const left = s.active.filter((i) => !s.out.includes(i));
    if (left.length === 1) s.w = left;
  },
  own: (g) => { const c = clone(g); delete c.seed; return c; },
  other: (g) => ({ board: g.board, shift: g.shift, pending: g.pending, score: g.score }),
  more: {},
});
function strike(f, s, seat, m) {
  const g = s.g[seat];
  const r = f.play(g, m, seeded(g.seed + 7919 * (g.k + 1)));
  if (!r) return false;
  g.k += 1;
  s.pts[seat] = g.score;
  /* what one sends first takes away what was on its way to oneself */
  const back = Math.min(g.pending, r.send);
  g.pending -= back;
  const send = r.send - back;
  const rivals = s.active.filter((i) => i !== seat && !s.out.includes(i));
  if (send > 0 && rivals.length) {
    const to = rivals[g.k % rivals.length];
    s.g[to].pending += send;
    note(s, { type: 'hit', seat, to, count: send });
  }
  if (r.over) { s.out.push(seat); note(s, { type: 'out', seat }); }
  return true;
}

export const clash = battle({
  pace: [2.3, 4],
  start(rng) {
    const g = { rng, shift: 0, rows: 0, board: range(B.ROWS).map(() => Array(B.COLS).fill(0)), miss: 0, over: false };
    for (let i = 0; i < 5; i += 1) bubbleRow(g);
    const hue = () => 1 + randInt(4, rng);
    Object.assign(g, { now: hue(), next: hue() });
    delete g.rng;
    return g;
  },
  play(g, m, rng) {
    g.rng = rng;
    const e = SOLO.bubble.play(g, m);
    if (!e) { delete g.rng; return null; }
    let over = g.over;
    const gone = e.type === 'shot' ? e.pop.length + e.fall.length : 0;
    if (e.type === 'shot' && !gone && g.pending) {
      /* the rows a rival has sent come down after a miss, two at a time */
      const n = Math.min(2, g.pending);
      for (let i = 0; i < n; i += 1) bubbleRow(g);
      g.pending -= n;
      if (g.board[B.ROWS - 1].some(Boolean)) over = true;
    }
    g.over = over;
    delete g.rng;
    return { send: gone >= 13 ? 3 : gone >= 9 ? 2 : gone >= 6 ? 1 : 0, over };
  },
  choose(g, asleep, rng) {
    if (asleep) return 180;
    let best = null;
    for (let i = 0; i < 14; i += 1) {
      const m = 30 + randInt(301, rng);
      const c = clone(g);
      c.rng = seeded(1);
      const e = SOLO.bubble.play(c, m);
      if (!e) continue;
      const v = e.pop.length + e.fall.length * 1.5 - e.at[0] * 0.3 + rng() * 2;
      if (!best || v > best.v) best = { v, m };
    }
    return best ? best.m : 180;
  },
});

export const ST = { COLS: 6, ROWS: 13, ROCK: 9, HUES: 5 };
const idx = (r, c) => r * ST.COLS + c;
const inside = (r, c) => r >= 0 && r < ST.ROWS && c >= 0 && c < ST.COLS;
const room = (b, c) => { let r = 0; while (r < ST.ROWS && !b[idx(r, c)]) r += 1; return r; };
/* Everything in a line of three or more, and the rocks beside it. */
function lined(b) {
  const gone = new Set();
  for (let r = 0; r < ST.ROWS; r += 1) for (let c = 0; c < ST.COLS; c += 1) {
    const v = b[idx(r, c)];
    if (!v || v === ST.ROCK) continue;
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const line = [];
      for (let k = 0; inside(r + dr * k, c + dc * k) && b[idx(r + dr * k, c + dc * k)] === v; k += 1) line.push(idx(r + dr * k, c + dc * k));
      if (line.length >= 3) line.forEach((i) => gone.add(i));
    }
  }
  for (const i of [...gone]) for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const [r, c] = [Math.floor(i / ST.COLS) + dr, (i % ST.COLS) + dc];
    if (inside(r, c) && b[idx(r, c)] === ST.ROCK) gone.add(idx(r, c));
  }
  return [...gone];
}
function sink(b) {
  for (let c = 0; c < ST.COLS; c += 1) {
    const col = range(ST.ROWS).map((r) => b[idx(r, c)]).filter(Boolean);
    range(ST.ROWS).forEach((r) => { b[idx(r, c)] = col[r - (ST.ROWS - col.length)] || 0; });
  }
}
/* m = column × 3 + turns. Puts the three stones down and lets everything go that goes: { steps, chain, gone } or null. */
export function dropStack(g, m) {
  const c = Math.floor(m / 3);
  if (!whole(m) || m < 0 || m >= ST.COLS * 3 || room(g.board, c) < 3) return null;
  const p = range(3).map((i) => g.now[(i + (m % 3)) % 3]);
  const r = room(g.board, c);
  p.forEach((v, i) => { g.board[idx(r - 3 + i, c)] = v; });
  const steps = [{ board: g.board.slice(), gone: [] }];
  let chain = 0;
  let gone = 0;
  for (let hit = lined(g.board); hit.length; hit = lined(g.board)) {
    chain += 1;
    gone += hit.length;
    g.score += hit.length * 10 * chain;
    steps[steps.length - 1].gone = hit;
    for (const i of hit) g.board[i] = 0;
    sink(g.board);
    steps.push({ board: g.board.slice(), gone: [] });
  }
  return { steps, chain, gone };
}
const piece = (rng) => range(3).map(() => 1 + randInt(ST.HUES, rng));
export const stacks = battle({
  pace: [1.9, 3.4],
  start: (rng) => ({ board: Array(ST.COLS * ST.ROWS).fill(0), now: piece(rng), next: piece(rng) }),
  play(g, m, rng) {
    const e = dropStack(g, m);
    if (!e) return null;
    if (!e.gone && g.pending) {
      const n = Math.min(ST.COLS, g.pending);
      g.pending -= n;
      const from = randInt(ST.COLS, rng);
      for (let i = 0; i < n; i += 1) { const c = (from + i) % ST.COLS; const r = room(g.board, c) - 1; if (r >= 0) g.board[idx(r, c)] = ST.ROCK; }
    }
    g.now = g.next;
    g.next = piece(rng);
    return { send: Math.max(0, Math.floor((e.gone - 3) / 2)) + Math.max(0, e.chain - 1) * 3, over: !range(ST.COLS).some((c) => room(g.board, c) >= 3) };
  },
  choose(g, asleep, rng) {
    let best = null;
    for (let m = 0; m < ST.COLS * 3; m += 1) {
      const c = { board: g.board.slice(), now: g.now, score: 0 };
      const e = dropStack(c, m);
      if (!e) continue;
      const tall = range(ST.COLS).map((x) => ST.ROWS - room(c.board, x));
      const v = (asleep ? 0 : e.gone * 2 + e.chain) - Math.max(...tall) * 0.8 - tall.reduce((a, b) => a + b, 0) * 0.1 + rng() * 2.4;
      if (!best || v > best.v) best = { v, m };
    }
    return best ? best.m : 0;
  },
});

/* ---------- bounce race ---------- */

export const BO = { GATES: 14, GAP: 4200, R: 260, HALF: 170, JUMP: 128, PULL: 6, WIDE: 1000, SLIP: 40 };
/* The course of a seed: bars [{ y, speed, off, gate }] and the ball's colour before each gate. */
export function course(seed) {
  const rng = seeded(seed);
  const bars = [];
  const hues = [randInt(4, rng)];
  for (let i = 0; i < BO.GATES; i += 1) {
    const y = BO.GAP * (i + 1);
    const speed = (11 + randInt(8, rng)) * (rng() < 0.5 ? 1 : -1);
    const off = randInt(4000, rng);
    bars.push({ y, speed, off, gate: i });
    /* a double one: the second follows the first by the time a ball needs from one to the other */
    if (i > 2 && i % 3 === 0) bars.push({ y: y + 1100, speed, off: off - speed * 16, gate: i });
    hues.push((hues[i] + 1 + randInt(3, rng)) % 4);
  }
  return { bars, hues, top: BO.GAP * (BO.GATES + 0.55) };
}
/* the height at which one stands after passing gate i - 1 */
export const floorOf = (i) => (i ? Math.round(BO.GAP * (i + 0.52)) : 0);
export const hueAt = (bar, t) => Math.floor((((bar.off + bar.speed * t) % 4000) + 4000) % 4000 / BO.WIDE);
export function hop(g, c, tap) {
  g.t += 1;
  if (g.slip > 0) { g.slip -= 1; return; }
  if (tap) g.v = BO.JUMP;
  g.v = Math.max(-170, g.v - BO.PULL);
  g.y += g.v;
  const floor = floorOf(g.i);
  if (g.y <= floor) { g.y = floor; g.v = 0; }
  for (const b of c.bars) {
    if (b.gate !== g.i || g.y + BO.R <= b.y - BO.HALF || g.y - BO.R >= b.y + BO.HALF) continue;
    if (hueAt(b, g.t) !== c.hues[g.i]) { g.y = floor; g.v = 0; g.slip = BO.SLIP; g.miss += 1; return; }
  }
  if (g.y >= floorOf(g.i + 1)) { g.i += 1; }
}
export const bounce = race({
  sec: 180,
  pace: [3.2, 7],
  start: () => ({ t: 0, y: 0, v: 0, i: 0, slip: 0, miss: 0 }),
  points: () => 0,
  play(s, seat, a, sec) {
    const g = s.g[seat];
    if (a?.type !== 'run' || !whole(a.to) || a.to <= g.t || a.to > g.t + 1200 || !Array.isArray(a.taps) || a.taps.length > 400 || !a.taps.every(whole)) return 'BAD_ACTION';
    if (a.to > (sec + 4) * 60) return 'TOO_FAST';
    const c = course(s.seed);
    const taps = new Set(a.taps);
    while (g.t < a.to && g.i < BO.GATES) hop(g, c, taps.has(g.t + 1));
    return '';
  },
  bot(s, seat) { const g = s.g[seat]; g.i += 1; g.y = floorOf(g.i); },
  settle(s, seat) {
    const i = s.g[seat].i;
    if (i > s.pts[seat]) { s.pts[seat] = i; note(s, { type: 'gate', seat, i }); }
    if (i >= BO.GATES) s.w = [seat];
  },
  own: (g) => clone(g),
  other: (g) => ({ y: g.y, i: g.i }),
  more: {},
});
/* the course is the same for all and nothing to hide */
const bounceView = bounce.view;
bounce.view = (s, seat) => ({ ...bounceView(s, seat), course: s.seed });

/* ---------- march ---------- */

/* kind: [weight, harm, cost]; 5 and 6 are spells: thunder clears what the rival has in a lane, wind speeds up one's own */
export const TROOPS = [[1, 7, 2], [2, 5, 3], [4, 3, 4], [6, 2, 5], [8, 1, 6], [0, 0, 5], [0, 0, 3]];
export const MA = { LANES: 5, LONG: 1000, SIZE: 90, STEP: 21, HP: 30, FULL: 40, Q: 4 };
/* strength is counted in quarters: 40 is 10 */
export const powerOf = (s, seat) => s.power[seat];
function marchKind(rng) { const r = rng(); return r < 0.24 ? 0 : r < 0.46 ? 1 : r < 0.66 ? 2 : r < 0.8 ? 3 : r < 0.88 ? 4 : r < 0.94 ? 5 : 6; }
/* One quarter of a second. u: [id, seat, lane, kind, pos (from one's own camp, 0 to LONG), wind until step] */
function stepMarch(s, hits) {
  s.step += 1;
  for (const i of [0, 1]) if (s.power[i] < MA.FULL) s.power[i] = Math.min(MA.FULL, s.power[i] + (s.step > 360 ? 2 : 1) * (s.step % 2 || s.step > 180 ? 1 : 0));
  for (let lane = 0; lane < MA.LANES; lane += 1) {
    const mine = [0, 1].map((i) => s.u.filter((u) => u[1] === i && u[2] === lane).sort((a, b) => b[4] - a[4]));
    const [a, b] = mine;
    /* who touches whom: the front ones, and those standing right behind them */
    const touch = a.length && b.length && a[0][4] + b[0][4] >= MA.LONG - MA.SIZE;
    const chain = (l) => { let k = 1; while (k < l.length && l[k - 1][4] - l[k][4] <= MA.SIZE + 2) k += 1; return k; };
    const held = touch ? [chain(a), chain(b)] : [0, 0];
    if (touch) {
      const [wa, wb] = [a.slice(0, held[0]), b.slice(0, held[1])].map((l) => l.reduce((n, u) => n + TROOPS[u[3]][0], 0));
      const d = wa === wb ? 0 : Math.min(MA.STEP, 6 + Math.abs(wa - wb) * 3) * (wa > wb ? 1 : -1);
      for (const u of a.slice(0, held[0])) u[4] += d;
      for (const u of b.slice(0, held[1])) u[4] -= d;
    }
    mine.forEach((l, i) => l.forEach((u, k) => {
      if (k < held[i]) return;
      const top = k ? l[k - 1][4] - MA.SIZE : MA.LONG;
      u[4] = Math.max(u[4], Math.min(top, u[4] + (u[5] > s.step ? MA.STEP * 2 : MA.STEP)));
    }));
  }
  /* through: the other camp is hurt; pushed back behind one's own line: gone */
  for (const u of s.u) {
    if (u[4] >= MA.LONG) { s.hp[1 - u[1]] = Math.max(0, s.hp[1 - u[1]] - TROOPS[u[3]][1]); hits.push({ type: 'through', seat: u[1], lane: u[2], harm: TROOPS[u[3]][1] }); }
  }
  s.u = s.u.filter((u) => u[4] < MA.LONG && u[4] > -MA.SIZE);
}
export function flow(s, step) {
  const hits = [];
  while (s.step < step && s.hp[0] > 0 && s.hp[1] > 0) stepMarch(s, hits);
  return hits;
}
/* what the client shows between two answers */
export function ahead(s, sec) { const c = { step: s.step, power: s.power.slice(), hp: s.hp.slice(), u: s.u.map((u) => u.slice()) }; flow(c, Math.min(Math.floor(sec * MA.Q), s.step + 40)); return c; }
function endMarch(s, hits) {
  for (const h of hits) note(s, h);
  if (s.hp[0] <= 0 || s.hp[1] <= 0) s.w = s.hp[0] <= 0 && s.hp[1] <= 0 ? [0, 1] : [s.hp[0] > 0 ? 0 : 1];
}
function place(s, seat, i, lane, rng) {
  const kind = s.cards[seat][i];
  s.power[seat] -= TROOPS[kind][2] * 4;
  if (kind === 5) s.u = s.u.filter((u) => u[1] === seat || u[2] !== lane);
  else if (kind === 6) s.u.forEach((u) => { if (u[1] === seat && u[2] === lane) u[5] = s.step + 24; });
  else s.u.push([(s.ids += 1), seat, lane, kind, 0, 0]);
  note(s, { type: 'send', seat, lane, kind });
  s.cards[seat][i] = s.cards[seat][4];
  s.cards[seat][4] = marchKind(rng);
}
export const march = rules({
  SEATS: 2,
  LEAVER_BECOMES_BOT: false,
  TURN_SEC: 180,
  LOOSE: true,
  create(opts, rng = Math.random) {
    const hand = () => shuffle([0, 1, 2], rng).concat([marchKind(rng), marchKind(rng)]);
    const s = { active: [0, 1], step: 0, power: [16, 16], hp: [MA.HP, MA.HP], u: [], ids: 0, cards: [hand(), hand()], auto: [0, 0], at: [0, 0], turn: -1, w: null, log: [], seq: 0 };
    logEvent(s, { type: 'start' });
    return s;
  },
  clock: () => 'play',
  waiting: (s) => (s.w ? [] : [0, 1].filter((i) => !s.auto[i])),
  act(state, seat, a, rng = Math.random, sec = 0) {
    if (state.w) return { error: 'GAME_OVER' };
    const s = clone(state);
    if (a?.type === 'auto') { s.auto[seat] = 1; s.at[seat] = sec + 1 + rng(); return { state: s }; }
    if (a?.type !== 'send' || !whole(a.i) || a.i < 0 || a.i > 3 || !whole(a.lane) || a.lane < 0 || a.lane >= MA.LANES) return { error: 'BAD_ACTION' };
    endMarch(s, flow(s, Math.floor(sec * MA.Q)));
    if (s.w) return { state: s };
    if (TROOPS[s.cards[seat][a.i]][2] * 4 > s.power[seat]) return { error: 'NO_POWER' };
    const first = s.u.filter((u) => u[1] === seat && u[2] === a.lane).some((u) => u[4] < MA.SIZE);
    if (first && s.cards[seat][a.i] < 5) return { error: 'LANE_FULL' };
    place(s, seat, a.i, a.lane, rng);
    return { state: s };
  },
  tick(state, sec, rng = Math.random) {
    if (state.w) return null;
    const s = clone(state);
    let changed = false;
    for (let k = 0; k < 80 && !s.w; k += 1) {
      const bot = [0, 1].filter((i) => s.auto[i] && s.at[i] <= sec).sort((x, y) => s.at[x] - s.at[y])[0];
      const hits = flow(s, Math.floor((bot === undefined ? sec : Math.max(s.at[bot], s.step / MA.Q)) * MA.Q));
      endMarch(s, hits);
      if (hits.length || s.w) changed = true;
      if (bot === undefined || s.w) break;
      changed = true;
      s.at[bot] += 1.5 + rng() * 2.2;
      const can = range(4).filter((i) => TROOPS[s.cards[bot][i]][2] * 4 <= s.power[bot]);
      if (!can.length) continue;
      /* where the rival is heaviest, or an open lane with something light */
      const load = range(MA.LANES).map((l) => s.u.filter((u) => u[2] === l).reduce((n, u) => n + TROOPS[u[3]][0] * (u[1] === bot ? -1 : 1) * (u[1] === bot ? 1 : 1 + u[4] / MA.LONG), 0));
      let best = null;
      for (const i of can) for (let l = 0; l < MA.LANES; l += 1) {
        const kind = s.cards[bot][i];
        if (kind < 5 && s.u.some((u) => u[1] === bot && u[2] === l && u[4] < MA.SIZE)) continue;
        const w = TROOPS[kind][0];
        const v = (kind === 5 ? load[l] - 7 : kind === 6 ? -3 : load[l] > 0 ? (w > load[l] ? 6 : w / 2) + load[l] / 2 : TROOPS[kind][1] - (load[l] < 0 ? 2 : 0)) + rng() * 3;
        if (!best || v > best.v) best = { v, i, l };
      }
      if (best && best.v > 0) place(s, bot, best.i, best.l, rng);
    }
    return changed ? s : null;
  },
  expire(state) {
    if (state.w) return null;
    const s = clone(state);
    endMarch(s, flow(s, march.TURN_SEC * MA.Q));
    if (!s.w) s.w = leaders(s.hp, [0, 1]);
    return s;
  },
  auto: () => ({ type: 'auto' }),
  view(state, seat) {
    const s = clone(state);
    delete s.at;
    s.cards = state.cards.map((c, i) => (i === seat ? c : null));
    s.power = state.power.map((p, i) => (i === seat ? p : 0));
    return s;
  },
});

/* ---------- quest ---------- */

/* hp, magic, what is added to hit, harm of a blow [dice, sides], armour */
export const HEROES = {
  knight: { hp: 34, mp: 6, hit: 4, harm: [1, 8], guard: 14, skill: 'sweep', cost: 2 },
  ranger: { hp: 26, mp: 8, hit: 6, harm: [1, 8], guard: 12, skill: 'volley', cost: 3 },
  mage: { hp: 20, mp: 14, hit: 3, harm: [1, 6], guard: 10, skill: 'fire', cost: 3 },
  healer: { hp: 24, mp: 12, hit: 3, harm: [1, 6], guard: 12, skill: 'heal', cost: 3 },
  rogue: { hp: 24, mp: 8, hit: 7, harm: [1, 6], guard: 13, skill: 'stab', cost: 2 },
};
/* hp per hero, to hit, harm, armour */
export const FOES = { slime: [5, 3, 4, 9], bat: [4, 6, 3, 13], goblin: [7, 5, 5, 11], ghost: [8, 6, 6, 13], troll: [14, 5, 8, 11], spider: [9, 7, 6, 12], dragon: [30, 7, 9, 13] };
const FLOORS = [['slime', 'bat'], ['goblin', 'bat'], ['spider', 'goblin'], ['ghost', 'troll'], ['troll', 'spider'], ['dragon']];
export const PATHS = ['fight', 'camp', 'chest', 'bridge'];
const roll = (rng, sides) => 1 + randInt(sides, rng);
const standing = (s) => s.active.filter((i) => s.h[i] && s.h[i].hp > 0);

function meet(s) {
  s.phase = 'fight';
  s.round = 1;
  const many = s.active.length;
  s.foes = FLOORS[s.floor].map((kind, i) => { const hp = Math.round(FOES[kind][0] * (0.55 + many * 0.5) * (1 + s.floor * 0.07)); return { id: i, kind, hp, max: hp }; });
  s.picks = perSeat(5, s.active, () => null);
  note(s, { type: 'meet', foes: s.foes.map((f) => f.kind) });
}
function crossroads(s, rng) {
  s.phase = 'way';
  s.ways = ['fight', ...shuffle(['camp', 'chest', 'bridge'], rng).slice(0, 1 + randInt(2, rng))];
  s.picks = perSeat(5, s.active, () => null);
}
function hurt(s, seat, x) { s.h[seat].hp = Math.max(0, s.h[seat].hp - x); if (!s.h[seat].hp) note(s, { type: 'down', seat }); }
function heal(s, seat, x) { s.h[seat].hp = Math.min(s.h[seat].max, s.h[seat].hp + x); }
function goOn(s, rng) {
  s.floor += 1;
  if (s.floor >= FLOORS.length) { s.w = s.active.slice(); s.phase = 'end'; return; }
  /* the fallen get up again with a little strength */
  for (const i of s.active) { if (!s.h[i].hp) s.h[i].hp = Math.ceil(s.h[i].max / 4); s.h[i].mp = Math.min(s.h[i].top, s.h[i].mp + 2); }
  if (s.floor === FLOORS.length - 1) meet(s);
  else crossroads(s, rng);
}
function chooseWay(s, rng) {
  const votes = s.ways.map((w) => s.active.filter((i) => s.picks[i] === w).length);
  const top = Math.max(...votes);
  const way = s.ways[shuffle(votes.map((v, i) => [v, i]).filter(([v]) => v === top), rng)[0][1]];
  const d = roll(rng, 20);
  note(s, { type: 'way', way, d });
  if (way === 'fight') { s.gold += 15; meet(s); return; }
  if (way === 'camp') for (const i of s.active) { heal(s, i, 9); s.h[i].mp = Math.min(s.h[i].top, s.h[i].mp + 4); }
  if (way === 'chest') {
    if (d >= 8) { s.gold += 25; for (const i of s.active) s.h[i].potions += 1; } else for (const i of standing(s)) hurt(s, i, Math.min(s.h[i].hp - 1, 5));
  }
  if (way === 'bridge' && d < 11) for (const i of standing(s)) hurt(s, i, Math.min(s.h[i].hp - 1, 7));
  if (way === 'bridge' && d >= 11) s.gold += 40;
  /* no fight: the next floor after all */
  goOn(s, rng);
}
/* Everyone has chosen: heroes first, then the monsters. */
function fight(s, rng) {
  const alive = () => s.foes.filter((f) => f.hp > 0);
  const blow = (seat, f, plus, [n, sides], more = 0) => {
    const d = roll(rng, 20);
    const ok = d === 20 || (d > 1 && d + plus >= FOES[f.kind][3]);
    let harm = 0;
    if (ok) { for (let k = 0; k < n * (d === 20 ? 2 : 1); k += 1) harm += roll(rng, sides); harm += 3 + more; f.hp = Math.max(0, f.hp - harm); }
    note(s, { type: 'blow', seat, foe: f.id, d, harm });
  };
  const guards = [];
  for (const seat of standing(s)) {
    const p = s.picks[seat];
    const h = s.h[seat];
    const k = HEROES[h.kind];
    const target = alive().find((f) => f.id === p.on) || alive()[0];
    if (p.do === 'guard') guards.push(seat);
    else if (p.do === 'potion') { h.potions -= 1; heal(s, seat, 12); note(s, { type: 'heal', seat, to: seat, x: 12 }); }
    else if (p.do === 'skill') {
      h.mp -= k.cost;
      note(s, { type: 'skill', seat, skill: k.skill });
      if (k.skill === 'heal') for (const i of s.active) { const x = 6 + roll(rng, 4); heal(s, i, x); note(s, { type: 'heal', seat, to: i, x }); }
      else if (!target) continue;
      else if (k.skill === 'stab') blow(seat, target, k.hit + 2, [2, 6], 2);
      else if (k.skill === 'sweep') for (const f of alive()) blow(seat, f, k.hit, [1, 8]);
      else if (k.skill === 'volley') for (let j = 0; j < 3; j += 1) { const f = alive()[j % Math.max(1, alive().length)]; if (f) blow(seat, f, k.hit, [1, 6]); }
      else for (const f of alive()) blow(seat, f, k.hit + 3, [2, 6]);
    } else if (target) blow(seat, target, k.hit, k.harm);
  }
  for (const f of alive()) {
    for (let j = 0; j < (f.kind === 'dragon' ? Math.max(1, Math.ceil(s.active.length / 2)) : 1); j += 1) {
      const up = standing(s);
      if (!up.length) break;
      /* those who guard draw the blows to themselves */
      const to = guards.filter((g) => up.includes(g)).length && rng() < 0.6 ? guards.filter((g) => up.includes(g))[0] : up[randInt(up.length, rng)];
      const d = roll(rng, 20);
      const ok = d === 20 || d + FOES[f.kind][1] >= HEROES[s.h[to].kind].guard + (guards.includes(to) ? 5 : 0);
      const x = ok ? Math.max(1, roll(rng, FOES[f.kind][2]) + Math.ceil(FOES[f.kind][2] / 4) + Math.floor(s.floor / 2)) : 0;
      note(s, { type: 'bite', foe: f.id, seat: to, d, harm: x });
      if (x) hurt(s, to, x);
    }
  }
  s.log = s.log.slice(-40);
  if (!standing(s).length) { s.w = []; s.phase = 'end'; return; }
  if (!alive().length) { s.gold += 10 * (s.floor + 1); note(s, { type: 'won', floor: s.floor }); goOn(s, rng); return; }
  s.round += 1;
  s.picks = perSeat(5, s.active, () => null);
}
export const quest = rules({
  SEATS: 5,
  MIN_SEATS: 2,
  BOT_FILL: 4,
  TURN_SEC: 30,
  LOOSE: true,
  FLOORS: FLOORS.length,
  create(opts) {
    const active = seatsOf(opts, 5, 2);
    const s = { active, phase: 'hero', floor: 0, round: 0, h: perSeat(5, active, () => null), picks: perSeat(5, active, () => null), foes: [], ways: [], gold: 0, turn: -1, w: null, log: [], seq: 0 };
    logEvent(s, { type: 'start' });
    return s;
  },
  outcome: (s) => (s.w ? { winners: s.w, draw: false, coop: true } : null),
  clock: (s) => `${s.phase}${s.floor}-${s.round}`,
  turnSec: (s) => (s.phase === 'hero' ? 40 : 30),
  waiting: (s) => (s.w ? [] : s.active.filter((i) => s.picks[i] === null && (s.phase !== 'fight' || s.h[i].hp > 0))),
  act(state, seat, a, rng = Math.random) {
    if (state.w) return { error: 'GAME_OVER' };
    if (!quest.waiting(state).includes(seat)) return { error: 'NOT_NOW' };
    const s = clone(state);
    if (s.phase === 'hero') {
      if (a?.type !== 'hero' || !Object.hasOwn(HEROES, String(a.kind))) return { error: 'BAD_ACTION' };
      const k = HEROES[a.kind];
      s.picks[seat] = a.kind;
      s.h[seat] = { kind: a.kind, hp: k.hp, max: k.hp, mp: k.mp, top: k.mp, potions: 1 };
      if (!quest.waiting(s).length) meet(s);
    } else if (s.phase === 'way') {
      if (a?.type !== 'way' || !s.ways.includes(a.way)) return { error: 'BAD_ACTION' };
      s.picks[seat] = a.way;
      if (!quest.waiting(s).length) chooseWay(s, rng);
    } else {
      const h = s.h[seat];
      if (a?.type !== 'do' || !['hit', 'skill', 'guard', 'potion'].includes(a.do)) return { error: 'BAD_ACTION' };
      if (a.do === 'skill' && h.mp < HEROES[h.kind].cost) return { error: 'NO_MAGIC' };
      if (a.do === 'potion' && !h.potions) return { error: 'BAD_ACTION' };
      s.picks[seat] = { do: a.do, on: whole(a.on) ? a.on : 0 };
      if (!quest.waiting(s).length) fight(s, rng);
    }
    return { state: s };
  },
  auto(s, seat, rng = Math.random) {
    if (s.phase === 'hero') {
      const taken = s.active.map((i) => s.picks[i]);
      const left = Object.keys(HEROES).filter((k) => !taken.includes(k));
      return { type: 'hero', kind: left[randInt(left.length, rng)] || 'knight' };
    }
    if (s.phase === 'way') return { type: 'way', way: s.ways[randInt(s.ways.length, rng)] };
    const h = s.h[seat];
    const k = HEROES[h.kind];
    const alive = s.foes.filter((f) => f.hp > 0);
    const weak = alive.reduce((a, b) => (b.hp < a.hp ? b : a));
    const low = standing(s).filter((i) => s.h[i].hp < s.h[i].max * 0.55).length + s.active.filter((i) => !s.h[i].hp).length;
    if (h.hp < h.max * 0.3 && h.potions) return { type: 'do', do: 'potion', on: 0 };
    if (h.mp >= k.cost && (h.kind === 'healer' ? low > 0 : h.kind === 'knight' ? alive.length > 1 : rng() < 0.7)) return { type: 'do', do: 'skill', on: weak.id };
    return { type: 'do', do: h.kind === 'knight' && rng() < 0.4 ? 'guard' : 'hit', on: weak.id };
  },
  view: (s) => clone(s),
});
