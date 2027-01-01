/*
 * Five short duels for two seats: tic-tac-toe, rock-paper-scissors, dots and boxes, four in a row, mancala. Pure.
 * Each is exported as one rule object, with the constants and helpers its board and the tests use.
 */
import { clone, logEvent, randInt } from './util.js';

/* ---------- tic-tac-toe ---------- */

/*
 * Tic-tac-toe for two seats. Seat 0 is ❌, seat 1 is ⭕; who moves first alternates every round
 * (rematch). Pure: the room layer stores the state and enforces timers.
 *
 * state: b board (9 chars . X O), turn seat to move (-1 when the round is over), first the seat
 * that opened this round, w winner seat / 'draw' / null, line winning cells, score [wins0, wins1,
 * draws], round, log / seq events for the client's animations.
 * action: { type: 'mark', cell: 0-8 }
 */

const TTT_SEATS = 2;
const TTT_TURN_SEC = 45;
const TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const TTT_MARK = ['X', 'O'];

function tttWinLine(b) {
  for (const l of TTT_LINES) {
    if (b[l[0]] !== '.' && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return l;
  }
  return null;
}

function tttRound(first, score, n) {
  return { b: '.........', turn: first, first, w: null, line: null, score, round: n, log: [], seq: 0 };
}

function tttCreate() {
  return tttRound(0, [0, 0, 0], 1);
}

function tttTurn(state) {
  return state.turn;
}

function tttAct(state, seat, action) {
  if (state.w !== null) return { error: 'GAME_OVER' };
  if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
  if (!action || action.type !== 'mark') return { error: 'BAD_ACTION' };
  const cell = action.cell;
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) return { error: 'BAD_ACTION' };
  if (state.b[cell] !== '.') return { error: 'CELL_TAKEN' };
  const s = clone(state);
  s.b = s.b.slice(0, cell) + TTT_MARK[seat] + s.b.slice(cell + 1);
  logEvent(s, { type: 'mark', seat, cell });
  const line = tttWinLine(s.b);
  if (line) {
    s.w = seat;
    s.line = line;
    s.turn = -1;
    s.score[seat] += 1;
    logEvent(s, { type: 'win', seat, line });
  } else if (!s.b.includes('.')) {
    s.w = 'draw';
    s.turn = -1;
    s.score[2] += 1;
    logEvent(s, { type: 'draw' });
  } else {
    s.turn = 1 - seat;
  }
  return { state: s };
}

/*
 * The bot's move (also made for a player who ran out of time): win if it can, else block, else the
 * centre, a corner, anything — and one move in five is random, so it can be beaten.
 */
function tttAuto(state, seat, rng) {
  const free = [];
  for (let i = 0; i < 9; i += 1) if (state.b[i] === '.') free.push(i);
  const completes = (mark) => free.find((i) => tttWinLine(state.b.slice(0, i) + mark + state.b.slice(i + 1)));
  let cell = completes(TTT_MARK[seat]);
  if (cell === undefined && rng() < 0.2) cell = free[randInt(free.length, rng)];
  if (cell === undefined) cell = completes(TTT_MARK[1 - seat]);
  if (cell === undefined && state.b[4] === '.') cell = 4;
  if (cell === undefined) {
    const corners = free.filter((i) => i === 0 || i === 2 || i === 6 || i === 8);
    const pool = corners.length ? corners : free;
    cell = pool[randInt(pool.length, rng)];
  }
  return { type: 'mark', cell };
}

/* null while playing; else { winners: [seat], draw } for this round. */
function tttOutcome(state) {
  if (state.w === null) return null;
  return state.w === 'draw' ? { winners: [], draw: true } : { winners: [state.w], draw: false };
}

function tttRematch(state) {
  return tttRound(1 - state.first, state.score.slice(), state.round + 1);
}

function tttView(state) {
  return state;
}

export const ttt = {
  SEATS: TTT_SEATS,
  TURN_SEC: TTT_TURN_SEC,
  winLine: tttWinLine,
  create: tttCreate,
  turn: tttTurn,
  act: tttAct,
  auto: tttAuto,
  outcome: tttOutcome,
  rematch: tttRematch,
  view: tttView,
};

/* ---------- rock, paper, scissors ---------- */

/*
 * Rock, paper, scissors for two seats: both choose in secret, then both are shown. Rock beats
 * scissors, scissors beat paper, paper beats rock; the same choice replays the round. First to
 * `target` (3) rounds wins. Pure.
 *
 * Both players act at the same time, so this module has waiting(state) (who still has to choose)
 * besides turn(state), and view() hides a choice until the round is revealed.
 *
 * state: picks [a, b] (null / r / p / s), score [0, 1], round, target, w winner seat or null,
 * last { picks, winner (-1: a tie), round } the round just revealed, log / seq.
 * action: { type: 'pick', pick: 'r' | 'p' | 's' }
 */

const RPS_SEATS = 2;
const RPS_TURN_SEC = 20;
const RPS_TARGET = 3;
const RPS_PICKS = ['r', 'p', 's'];
const RPS_BEATS = { r: 's', s: 'p', p: 'r' };

function rpsCreate() {
  return { picks: [null, null], score: [0, 0], round: 1, target: RPS_TARGET, w: null, last: null, log: [], seq: 0 };
}

function rpsWaiting(state) {
  if (state.w !== null) return [];
  return [0, 1].filter((s) => state.picks[s] === null);
}

function rpsTurn(state) {
  const w = rpsWaiting(state);
  return w.length ? w[0] : -1;
}

function rpsAct(state, seat, action) {
  if (state.w !== null) return { error: 'GAME_OVER' };
  if (seat !== 0 && seat !== 1) return { error: 'NOT_YOUR_TURN' };
  if (!action || action.type !== 'pick' || !RPS_PICKS.includes(action.pick)) return { error: 'BAD_ACTION' };
  if (state.picks[seat] !== null) return { error: 'ALREADY_PICKED' };
  const s = clone(state);
  s.picks[seat] = action.pick;
  logEvent(s, { type: 'pick', seat });
  const [a, b] = s.picks;
  if (a === null || b === null) return { state: s };
  const winner = a === b ? -1 : (RPS_BEATS[a] === b ? 0 : 1);
  if (winner >= 0) s.score[winner] += 1;
  s.last = { picks: [a, b], winner, round: s.round };
  logEvent(s, { type: 'reveal', picks: [a, b], winner, round: s.round, score: s.score.slice() });
  s.picks = [null, null];
  s.round += 1;
  if (winner >= 0 && s.score[winner] >= s.target) {
    s.w = winner;
    logEvent(s, { type: 'end', w: winner });
  }
  return { state: s };
}

function rpsAuto(state, seat, rng) {
  return { type: 'pick', pick: RPS_PICKS[randInt(3, rng)] };
}

function rpsOutcome(state) {
  return state.w === null ? null : { winners: [state.w], draw: false };
}

function rpsRematch() {
  return rpsCreate();
}

/*
 * What `seat` may see: their own choice, and only whether the other has chosen ('?').
 * `turn` is who the viewer is waiting for: themselves if they haven't chosen, else the other seat.
 */
function rpsView(state, seat) {
  const v = clone(state);
  v.picks = state.picks.map((p, i) => (p === null ? null : (i === seat ? p : '?')));
  const w = rpsWaiting(state);
  v.turn = w.includes(seat) ? seat : (w.length ? w[0] : -1);
  return v;
}

export const rps = {
  SEATS: RPS_SEATS,
  TURN_SEC: RPS_TURN_SEC,
  TARGET: RPS_TARGET,
  PICKS: RPS_PICKS,
  create: rpsCreate,
  waiting: rpsWaiting,
  turn: rpsTurn,
  act: rpsAct,
  auto: rpsAuto,
  outcome: rpsOutcome,
  rematch: rpsRematch,
  view: rpsView,
};

/* ---------- dots and boxes ---------- */

/*
 * Dots and boxes for two seats on a grid of N×N boxes. Pure.
 *
 * Players take turns drawing one line between two neighbouring dots. Whoever draws the fourth side
 * of a box owns it and must move again. When every box is owned, the most boxes win (N is odd, so
 * there is no draw).
 *
 * Lines: h[r * N + c] is the horizontal line above box (r, c) (r = 0..N: N + 1 rows of lines);
 * v[r * (N + 1) + c] is the vertical line left of box (r, c) (c = 0..N). '0' free, '1' drawn.
 * state: h, v, own (N×N chars: . 0 1), turn (-1 when over), first, count [boxes0, boxes1],
 * last { o, i } the line just drawn, w winner seat or null, score [wins0, wins1], round, log / seq.
 * action: { type: 'line', o: 'h' | 'v', i }
 */

const DOTS_SEATS = 2;
const DOTS_TURN_SEC = 45;
const DOTS_N = 5;
const DOTS_H_LINES = (DOTS_N + 1) * DOTS_N;
const DOTS_V_LINES = DOTS_N * (DOTS_N + 1);

/* The boxes [r, c] a line belongs to (one or two). */
function dotsBoxesOf(o, i) {
  const out = [];
  if (o === 'h') {
    const r = Math.floor(i / DOTS_N);
    const c = i % DOTS_N;
    if (r > 0) out.push([r - 1, c]);
    if (r < DOTS_N) out.push([r, c]);
  } else {
    const r = Math.floor(i / (DOTS_N + 1));
    const c = i % (DOTS_N + 1);
    if (c > 0) out.push([r, c - 1]);
    if (c < DOTS_N) out.push([r, c]);
  }
  return out;
}

/* How many sides of box (r, c) are drawn. */
function dotsSides(state, r, c) {
  return Number(state.h[r * DOTS_N + c]) + Number(state.h[(r + 1) * DOTS_N + c]) + Number(state.v[r * (DOTS_N + 1) + c]) + Number(state.v[r * (DOTS_N + 1) + c + 1]);
}

function dotsRound(first, score, n) {
  return { h: '0'.repeat(DOTS_H_LINES), v: '0'.repeat(DOTS_V_LINES), own: '.'.repeat(DOTS_N * DOTS_N), turn: first, first, count: [0, 0], last: null, w: null, score, round: n, log: [], seq: 0 };
}

function dotsCreate() {
  return dotsRound(0, [0, 0], 1);
}

function dotsTurn(state) {
  return state.turn;
}

const dotsValid = (a) => a && a.type === 'line' && (a.o === 'h' || a.o === 'v') && Number.isInteger(a.i) && a.i >= 0 && a.i < (a.o === 'h' ? DOTS_H_LINES : DOTS_V_LINES);

function dotsAct(state, seat, action) {
  if (state.w !== null) return { error: 'GAME_OVER' };
  if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
  if (!dotsValid(action)) return { error: 'BAD_ACTION' };
  const { o, i } = action;
  if (state[o][i] !== '0') return { error: 'LINE_TAKEN' };
  const s = clone(state);
  s[o] = s[o].slice(0, i) + '1' + s[o].slice(i + 1);
  s.last = { o, i };
  const won = [];
  for (const [r, c] of dotsBoxesOf(o, i)) {
    if (dotsSides(s, r, c) === 4) {
      const k = r * DOTS_N + c;
      s.own = s.own.slice(0, k) + String(seat) + s.own.slice(k + 1);
      won.push(k);
    }
  }
  s.count[seat] += won.length;
  logEvent(s, { type: 'line', seat, o, i, boxes: won });
  if (s.count[0] + s.count[1] === DOTS_N * DOTS_N) {
    s.turn = -1;
    s.w = s.count[0] > s.count[1] ? 0 : 1;
    s.score[s.w] += 1;
    logEvent(s, { type: 'end', w: s.w, count: s.count });
  } else if (!won.length) {
    s.turn = 1 - seat;
  }
  return { state: s };
}

/* The bot: take a box if one can be closed, else a line that gives nothing away, else anything. */
function dotsAuto(state, seat, rng) {
  const free = [];
  for (let i = 0; i < DOTS_H_LINES; i += 1) if (state.h[i] === '0') free.push({ o: 'h', i });
  for (let i = 0; i < DOTS_V_LINES; i += 1) if (state.v[i] === '0') free.push({ o: 'v', i });
  const after = (m) => dotsBoxesOf(m.o, m.i).map(([r, c]) => dotsSides(state, r, c) + 1);
  const closing = free.filter((m) => after(m).includes(4));
  const safe = free.filter((m) => !after(m).includes(3));
  const pool = closing.length ? closing : (safe.length ? safe : free);
  const pick = pool[randInt(pool.length, rng)];
  return { type: 'line', o: pick.o, i: pick.i };
}

function dotsOutcome(state) {
  return state.w === null ? null : { winners: [state.w], draw: false };
}

function dotsRematch(state) {
  return dotsRound(1 - state.first, state.score.slice(), state.round + 1);
}

function dotsView(state) {
  return state;
}

export const dots = {
  SEATS: DOTS_SEATS,
  TURN_SEC: DOTS_TURN_SEC,
  N: DOTS_N,
  H_LINES: DOTS_H_LINES,
  V_LINES: DOTS_V_LINES,
  boxesOf: dotsBoxesOf,
  sides: dotsSides,
  create: dotsCreate,
  turn: dotsTurn,
  act: dotsAct,
  auto: dotsAuto,
  outcome: dotsOutcome,
  rematch: dotsRematch,
  view: dotsView,
};

/* ---------- four in a row ---------- */

/*
 * Four in a row for two seats on a 7×6 standing grid. Pure.
 *
 * A disc dropped into a column falls to its lowest free cell; four of one's own in a line (across,
 * down or diagonal) win, a full grid is a draw. "Rematch" lets the other player begin.
 *
 * Cells are 0..41 (row * 7 + column), row 0 on top.
 * state: b 42 chars (. 0 1), turn (-1 when over), first, last cell or -1, line the winning cells or
 * null, w winner seat, 'draw' or null, score [wins0, wins1, draws], round, log / seq.
 * action: { type: 'drop', col: 0-6 }
 */

const FOUR_SEATS = 2;
const FOUR_TURN_SEC = 45;
const FOUR_COLS = 7;
const FOUR_ROWS = 6;

/* All 69 lines of four cells. */
const FOUR_LINES = (() => {
  const out = [];
  for (let r = 0; r < FOUR_ROWS; r += 1) {
    for (let c = 0; c < FOUR_COLS; c += 1) {
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const r3 = r + dr * 3;
        const c3 = c + dc * 3;
        if (r3 >= FOUR_ROWS || c3 < 0 || c3 >= FOUR_COLS) continue;
        out.push([0, 1, 2, 3].map((k) => (r + dr * k) * FOUR_COLS + c + dc * k));
      }
    }
  }
  return out;
})();

/* The cell a disc dropped into `col` lands on, or -1 when the column is full. */
function fourLanding(b, col) {
  for (let r = FOUR_ROWS - 1; r >= 0; r -= 1) if (b[r * FOUR_COLS + col] === '.') return r * FOUR_COLS + col;
  return -1;
}

function fourWinLine(b, cell) {
  return FOUR_LINES.find((l) => l.includes(cell) && l.every((x) => b[x] === b[cell])) || null;
}

function fourRound(first, score, n) {
  return { b: '.'.repeat(FOUR_COLS * FOUR_ROWS), turn: first, first, last: -1, line: null, w: null, score, round: n, log: [], seq: 0 };
}

const fourCreate = () => fourRound(0, [0, 0, 0], 1);
const fourTurn = (state) => state.turn;

function fourAct(state, seat, action) {
  if (state.w !== null) return { error: 'GAME_OVER' };
  if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
  if (!action || action.type !== 'drop' || !Number.isInteger(action.col) || action.col < 0 || action.col >= FOUR_COLS) return { error: 'BAD_ACTION' };
  const cell = fourLanding(state.b, action.col);
  if (cell < 0) return { error: 'COLUMN_FULL' };
  const s = clone(state);
  s.b = s.b.slice(0, cell) + String(seat) + s.b.slice(cell + 1);
  s.last = cell;
  logEvent(s, { type: 'drop', seat, cell });
  s.line = fourWinLine(s.b, cell);
  if (s.line) s.w = seat;
  else if (!s.b.includes('.')) s.w = 'draw';
  if (s.w !== null) {
    s.turn = -1;
    s.score[s.w === 'draw' ? 2 : seat] += 1;
    logEvent(s, { type: 'end', w: s.w });
  } else {
    s.turn = 1 - seat;
  }
  return { state: s };
}

/* ---------- the bot: a five-move look-ahead, centre columns first ---------- */

const FOUR_ORDER = [3, 2, 4, 1, 5, 0, 6];
const FOUR_WEIGHT = [0, 1, 6, 28];

function fourEvaluate(b, seat) {
  const me = String(seat);
  let v = 0;
  for (const l of FOUR_LINES) {
    let mine = 0;
    let theirs = 0;
    for (const x of l) {
      if (b[x] === me) mine += 1;
      else if (b[x] !== '.') theirs += 1;
    }
    if (mine && !theirs) v += FOUR_WEIGHT[mine];
    else if (theirs && !mine) v -= FOUR_WEIGHT[theirs];
  }
  return v;
}

function fourSearch(b, seat, depth, alpha, beta) {
  let best = -Infinity;
  for (const col of FOUR_ORDER) {
    const cell = fourLanding(b, col);
    if (cell < 0) continue;
    b[cell] = String(seat);
    const v = fourWinLine(b, cell) ? 10000 + depth : depth <= 0 ? fourEvaluate(b, seat) : -fourSearch(b, 1 - seat, depth - 1, -beta, -alpha);
    b[cell] = '.';
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best === -Infinity ? 0 : best;
}

function fourAuto(state, seat, rng) {
  const b = Array.from(state.b);
  let bestCol = -1;
  let bestV = -Infinity;
  for (const col of FOUR_ORDER) {
    const cell = fourLanding(b, col);
    if (cell < 0) continue;
    b[cell] = String(seat);
    const v = (fourWinLine(b, cell) ? 20000 : -fourSearch(b, 1 - seat, 3, -Infinity, Infinity)) + rng() * 3;
    b[cell] = '.';
    if (v > bestV) {
      bestV = v;
      bestCol = col;
    }
  }
  return { type: 'drop', col: bestCol };
}

function fourOutcome(state) {
  if (state.w === null) return null;
  return state.w === 'draw' ? { winners: [], draw: true } : { winners: [state.w], draw: false };
}

const fourRematch = (state) => fourRound(1 - state.first, state.score.slice(), state.round + 1);
const fourView = (state) => state;

export const four = {
  SEATS: FOUR_SEATS,
  TURN_SEC: FOUR_TURN_SEC,
  COLS: FOUR_COLS,
  ROWS: FOUR_ROWS,
  LINES: FOUR_LINES,
  landing: fourLanding,
  winLine: fourWinLine,
  create: fourCreate,
  turn: fourTurn,
  act: fourAct,
  auto: fourAuto,
  outcome: fourOutcome,
  rematch: fourRematch,
  view: fourView,
};

/* ---------- mancala ---------- */

/*
 * Mancala (the Kalah rules, six pits a side, four stones each) for two seats. Pure.
 *
 * Pick up one of your pits and sow its stones one by one counter-clockwise, into your own store but
 * never the opponent's. The last stone in your store gives another turn; the last stone in an empty
 * pit of yours captures it and everything in the pit opposite. When one side is empty the other
 * player keeps the stones on theirs, and the fuller store wins.
 *
 * pits: 14 numbers: 0-5 seat 0's pits, 6 their store, 7-12 seat 1's pits, 13 their store.
 * state: pits, turn (-1 when over), first, last pit played or -1, w winner seat, 'draw' or null,
 * score [wins0, wins1, draws], round, log / seq. action: { type: 'sow', pit }
 */

const MANCALA_SEATS = 2;
const MANCALA_TURN_SEC = 45;
const MANCALA_STORE = [6, 13];
const MANCALA_STONES = 4;

const mancalaPitsOf = (seat) => [0, 1, 2, 3, 4, 5].map((i) => i + seat * 7);
const mancalaOpposite = (pit) => 12 - pit;
const mancalaLegalPits = (pits, seat) => mancalaPitsOf(seat).filter((p) => pits[p] > 0);

/* Sows `pit` on `pits` (changed in place): { path, captured, from, again }. */
function mancalaSow(pits, seat, pit) {
  const path = [];
  let left = pits[pit];
  pits[pit] = 0;
  let at = pit;
  while (left > 0) {
    at = (at + 1) % 14;
    if (at === MANCALA_STORE[1 - seat]) continue;
    pits[at] += 1;
    path.push(at);
    left -= 1;
  }
  let captured = 0;
  if (mancalaPitsOf(seat).includes(at) && pits[at] === 1 && pits[mancalaOpposite(at)] > 0) {
    captured = pits[mancalaOpposite(at)] + 1;
    pits[mancalaOpposite(at)] = 0;
    pits[at] = 0;
    pits[MANCALA_STORE[seat]] += captured;
  }
  return { path, captured, end: at, again: at === MANCALA_STORE[seat] };
}

/* When a side is empty, the rest goes to its owner's store. True when the game is over. */
function mancalaSweep(pits) {
  const empty = [0, 1].some((s) => mancalaLegalPits(pits, s).length === 0);
  if (!empty) return false;
  for (const s of [0, 1]) {
    for (const p of mancalaPitsOf(s)) {
      pits[MANCALA_STORE[s]] += pits[p];
      pits[p] = 0;
    }
  }
  return true;
}

function mancalaRound(first, score, n) {
  const pits = Array.from({ length: 14 }, (_, i) => (MANCALA_STORE.includes(i) ? 0 : MANCALA_STONES));
  return { pits, turn: first, first, last: -1, w: null, score, round: n, log: [], seq: 0 };
}

const mancalaCreate = () => mancalaRound(0, [0, 0, 0], 1);
const mancalaTurn = (state) => state.turn;

function mancalaAct(state, seat, action) {
  if (state.w !== null) return { error: 'GAME_OVER' };
  if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
  if (!action || action.type !== 'sow' || !Number.isInteger(action.pit)) return { error: 'BAD_ACTION' };
  if (!mancalaLegalPits(state.pits, seat).includes(action.pit)) return { error: 'ILLEGAL_MOVE' };
  const s = clone(state);
  const before = s.pits.slice();
  const r = mancalaSow(s.pits, seat, action.pit);
  s.last = action.pit;
  logEvent(s, { type: 'sow', seat, pit: action.pit, before, path: r.path, captured: r.captured, end: r.end, again: r.again });
  if (mancalaSweep(s.pits)) {
    const [a, b] = [s.pits[MANCALA_STORE[0]], s.pits[MANCALA_STORE[1]]];
    s.w = a === b ? 'draw' : a > b ? 0 : 1;
    s.turn = -1;
    s.score[s.w === 'draw' ? 2 : s.w] += 1;
    logEvent(s, { type: 'end', w: s.w });
  } else if (!r.again) {
    s.turn = 1 - seat;
  }
  /* the replay data of old moves isn't needed: keep the log small */
  s.log = s.log.slice(-6);
  return { state: s };
}

function mancalaSearch(pits, seat, depth, alpha, beta) {
  const diff = pits[MANCALA_STORE[seat]] - pits[MANCALA_STORE[1 - seat]];
  if (depth <= 0) return diff;
  let best = -Infinity;
  for (const p of mancalaLegalPits(pits, seat)) {
    const np = pits.slice();
    const r = mancalaSow(np, seat, p);
    let v;
    if (mancalaSweep(np)) v = (np[MANCALA_STORE[seat]] - np[MANCALA_STORE[1 - seat]]) * 2;
    else if (r.again) v = mancalaSearch(np, seat, depth - 1, alpha, beta);
    else v = -mancalaSearch(np, 1 - seat, depth - 1, -beta, -alpha);
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function mancalaAuto(state, seat, rng) {
  let best = -1;
  let bestV = -Infinity;
  for (const p of mancalaLegalPits(state.pits, seat)) {
    const np = state.pits.slice();
    const r = mancalaSow(np, seat, p);
    let v;
    if (mancalaSweep(np)) v = (np[MANCALA_STORE[seat]] - np[MANCALA_STORE[1 - seat]]) * 2;
    else v = r.again ? mancalaSearch(np, seat, 4, -Infinity, Infinity) : -mancalaSearch(np, 1 - seat, 4, -Infinity, Infinity);
    v += rng() * 1.5;
    if (v > bestV) {
      bestV = v;
      best = p;
    }
  }
  return { type: 'sow', pit: best };
}

function mancalaOutcome(state) {
  if (state.w === null) return null;
  return state.w === 'draw' ? { winners: [], draw: true } : { winners: [state.w], draw: false };
}

const mancalaRematch = (state) => mancalaRound(1 - state.first, state.score.slice(), state.round + 1);
const mancalaView = (state) => state;

export const mancala = {
  SEATS: MANCALA_SEATS,
  TURN_SEC: MANCALA_TURN_SEC,
  STORE: MANCALA_STORE,
  STONES: MANCALA_STONES,
  pitsOf: mancalaPitsOf,
  opposite: mancalaOpposite,
  legalPits: mancalaLegalPits,
  create: mancalaCreate,
  turn: mancalaTurn,
  act: mancalaAct,
  auto: mancalaAuto,
  outcome: mancalaOutcome,
  rematch: mancalaRematch,
  view: mancalaView,
};
