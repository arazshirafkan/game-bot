/*
 * Card games about getting rid of cards, or of the wrong card: Big Two, Bluff, Odd Queen, Durak, President and
 * Sevens, and Go Fish (which collects instead). Pure; see cards.js for the shared parts.
 *
 * Big Two: thirteen cards each. Singles, pairs, triples and five-card hands (straight, flush, full house, four
 *   and one, straight flush) are beaten by a higher one of the same size. Two is the highest rank, then ace;
 *   suits D < C < H < S. The lowest card starts and must be in the first play. Whoever passes sits out until
 *   the round is over. The first without cards wins.
 * Bluff: everyone lays one to four cards face down and says they are the rank that is due (ace, two, three …).
 *   Anyone may call the bluff until the next player lays: whoever was wrong takes the pile. The first to be
 *   out of cards, once the next player lets it pass, wins (after thirty plays each: the one with the fewest).
 * Odd Queen (the old game of the queen left over): one queen is missing. Pairs go away; in turn everyone draws
 *   a hidden card from the next player. Whoever is left with the queen loses.
 * Go Fish: ask someone for a rank you hold. They hand over all they have and you go again; else you draw from
 *   the pond (a lucky catch of the rank you asked for also goes again). Four of a kind make a book; most win.
 * Durak: 36 cards, six each, the card under the stock names the trump. The attacker lays cards of one rank; the
 *   next player beats each with a higher one of its suit or a trump, or takes everything. Anyone but the
 *   defender may add cards of a rank on the table. Hands are filled up to six. The last with cards loses.
 * President: one to four cards of a rank are beaten by as many of a higher one (two is the highest). Four hands;
 *   the first out scores most, and gets the two best cards of the last one for the next hand.
 * Sevens: the seven of diamonds starts; every suit is built from its seven down to the ace and up to the king.
 *   Whoever can't play is passed over. Three hands; each card left costs a point, the fewest win.
 */
import { anySeat, byRank, deck, hideHands, leaders, newDeck, nextSeat, perSeat, rankOf, rules, seatsOf, suitOf, without } from './cards.js';
import { clone, logEvent, randInt, shuffle } from './util.js';

const SEATS = 4;

/* ---------- Big Two ---------- */

const SUIT2 = { D: 0, C: 1, H: 2, S: 3 };
const rank2 = (c) => (rankOf(c) === 2 ? 15 : rankOf(c));
export const power = (c) => rank2(c) * 4 + SUIT2[suitOf(c)];
export const sort2 = (cards) => cards.slice().sort((a, b) => power(a) - power(b));

/* { size, kind, v } of a set of cards, or null if they aren't a play. kind orders the five-card hands. */
export function combo(cards) {
  const c = sort2(cards);
  const n = c.length;
  const ranks = c.map(rank2);
  const top = power(c[n - 1]);
  if (n === 0) return null;
  if (n <= 3) return ranks.every((r) => r === ranks[0]) ? { size: n, kind: 0, v: top } : null;
  if (n !== 5) return null;
  const flush = c.every((x) => suitOf(x) === suitOf(c[0]));
  const straight = ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1) && ranks[4] < 15;
  const groups = {};
  for (const r of ranks) groups[r] = (groups[r] || 0) + 1;
  const most = Math.max(...Object.values(groups));
  const main = Number(Object.keys(groups).find((r) => groups[r] === most));
  if (straight && flush) return { size: 5, kind: 5, v: top };
  if (most === 4) return { size: 5, kind: 4, v: main * 4 };
  if (most === 3 && Object.keys(groups).length === 2) return { size: 5, kind: 3, v: main * 4 };
  if (flush) return { size: 5, kind: 2, v: SUIT2[suitOf(c[0])] * 100 + top };
  if (straight) return { size: 5, kind: 1, v: top };
  return null;
}
export const beats = (a, b) => !b || (a.size === b.size && (a.kind > b.kind || (a.kind === b.kind && a.v > b.v)));

/* Every play a hand holds, by size (the five-card ones: a few of each kind, enough for a bot and for hints). */
export function plays(hand) {
  const c = sort2(hand);
  const by = {};
  for (const x of c) (by[rank2(x)] = by[rank2(x)] || []).push(x);
  const out = c.map((x) => [x]);
  const ranks = Object.keys(by).map(Number).sort((a, b) => a - b);
  for (const r of ranks) {
    const g = by[r];
    for (let i = 0; i < g.length; i += 1) for (let j = i + 1; j < g.length; j += 1) out.push([g[i], g[j]]);
    if (g.length >= 3) out.push(g.slice(0, 3));
    if (g.length === 4) {
      const kick = c.find((x) => rank2(x) !== r);
      if (kick) out.push([...g, kick]);
    }
  }
  for (const r of ranks) {
    if (by[r].length < 3) continue;
    for (const q of ranks) if (q !== r && by[q].length >= 2) out.push([...by[r].slice(0, 3), ...by[q].slice(0, 2)]);
  }
  for (const s of Object.keys(SUIT2)) {
    const f = c.filter((x) => suitOf(x) === s);
    for (let i = 0; i + 5 <= f.length; i += 1) out.push(f.slice(i, i + 5));
    if (f.length > 5) out.push([...f.slice(0, 4), f[f.length - 1]]);
  }
  for (const r of ranks) {
    if (r > 10) continue;
    const run = [0, 1, 2, 3, 4].map((i) => by[r + i]);
    if (!run.every(Boolean)) continue;
    out.push(run.map((g) => g[0]));
    out.push([...run.slice(0, 4).map((g) => g[0]), run[4][run[4].length - 1]]);
    for (const s of Object.keys(SUIT2)) {
      const same = run.map((g) => g.find((x) => suitOf(x) === s));
      if (same.every(Boolean)) out.push(same);
    }
  }
  return out;
}

export const big2 = rules({
  SEATS,
  MIN_SEATS: 2,
  TURN_SEC: 45,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, SEATS, 2);
    const d = newDeck(rng);
    const hands = perSeat(SEATS, active, () => sort2(d.splice(0, 13)));
    const low = sort2(active.flatMap((s) => hands[s]))[0];
    const s = { active, hands, low, table: null, passed: [], w: null, log: [], seq: 0 };
    s.turn = active.find((x) => hands[x].includes(low));
    logEvent(s, { type: 'start', seat: s.turn });
    return s;
  },
  act(state, seat, a) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (!a) return { error: 'BAD_ACTION' };
    if (a.type === 'pass') {
      if (!state.table) return { error: 'YOU_LEAD' };
      const s = clone(state);
      s.passed.push(seat);
      logEvent(s, { type: 'pass', seat });
      s.turn = nextSeat(s.active, seat, 1, (x) => !s.passed.includes(x));
      if (s.turn === s.table.seat) {
        s.table = null;
        s.passed = [];
        logEvent(s, { type: 'clear', seat: s.turn });
      }
      return { state: s };
    }
    const cards = a.type === 'play' && Array.isArray(a.cards) ? [...new Set(a.cards)] : [];
    if (!cards.length || !cards.every((c) => state.hands[seat].includes(c))) return { error: 'NOT_YOUR_CARD' };
    const k = combo(cards);
    if (!k) return { error: 'NOT_A_PLAY' };
    if (state.low && !cards.includes(state.low)) return { error: 'LOWEST_FIRST' };
    if (state.table && !beats(k, state.table)) return { error: 'TOO_LOW' };
    const s = clone(state);
    s.low = null;
    s.hands[seat] = without(s.hands[seat], cards);
    s.table = { seat, cards: sort2(cards), ...k };
    logEvent(s, { type: 'play', seat, cards: s.table.cards });
    if (!s.hands[seat].length) {
      s.w = [seat];
      s.turn = -1;
      logEvent(s, { type: 'end', w: seat });
      return { state: s };
    }
    s.turn = nextSeat(s.active, seat, 1, (x) => !s.passed.includes(x));
    return { state: s };
  },
  auto(s, seat) {
    const hand = s.hands[seat];
    let list = plays(hand).map((c) => ({ c, k: combo(c) })).filter((x) => x.k);
    if (s.low) list = list.filter((x) => x.c.includes(s.low));
    if (s.table) list = list.filter((x) => beats(x.k, s.table));
    if (!list.length) return { type: 'pass' };
    const danger = s.active.some((x) => x !== seat && s.hands[x].length <= 3);
    /* many low cards at once are best; twos and aces are kept, unless someone is nearly out */
    const cost = (x) => x.c.reduce((n, c) => n + rank2(c) + (rank2(c) >= 14 && !danger ? 9 : 0), 0) / x.c.length - x.c.length * (s.table ? 0 : 4)
      + (x.c.length < 3 && hand.filter((c) => rank2(c) === rank2(x.c[0])).length > x.c.length ? 4 : 0) + x.k.kind;
    list.sort((a, b) => cost(a) - cost(b));
    if (danger && !s.table) list.sort((a, b) => b.c.length - a.c.length || b.k.v - a.k.v);
    const best = list[0];
    if (s.table && !danger && hand.length > 5 && best.c.some((c) => rank2(c) === 15) && best.c.length < 5) return { type: 'pass' };
    return { type: 'play', cards: best.c };
  },
  view: (state, seat) => hideHands(clone(state), seat),
});

/* ---------- Bluff ---------- */

const PLAYS_EACH = 30; /* after so many plays each, whoever holds the fewest cards wins */
const dueNext = (r) => (r === 14 ? 2 : r + 1);

export const bluff = rules({
  SEATS: 6,
  MIN_SEATS: 2,
  BOT_FILL: 4,
  TURN_SEC: 40,
  LOOSE: true,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, 6, 2);
    let d = newDeck(rng);
    /* two players: half a deck, so that a call is a gamble */
    if (active.length === 2) d = d.slice(0, 30);
    const hands = perSeat(6, active, () => []);
    d.forEach((c, i) => hands[active[i % active.length]].push(c));
    for (const x of active) hands[x].sort(byRank);
    const s = { active, hands, pile: [], last: null, due: 14, plays: 0, turn: anySeat(active, rng), w: null, log: [], seq: 0 };
    logEvent(s, { type: 'start', seat: s.turn });
    return s;
  },
  act(state, seat, a) {
    if (state.w) return { error: 'GAME_OVER' };
    if (!state.active.includes(seat) || !a) return { error: 'BAD_ACTION' };
    if (a.type === 'call') {
      if (!state.last || state.last.seat === seat) return { error: 'NOTHING_TO_CALL' };
      const s = clone(state);
      const { seat: by, cards, rank } = s.last;
      const honest = cards.every((c) => rankOf(c) === rank);
      const taker = honest ? seat : by;
      logEvent(s, { type: 'call', seat, by, honest, cards, taker, count: s.pile.length });
      s.hands[taker] = s.hands[taker].concat(s.pile).sort(byRank);
      s.pile = [];
      s.last = null;
      if (honest && !s.hands[by].length) return { state: bluffEnd(s, by) };
      s.turn = honest ? by : seat;
      return { state: s };
    }
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    const s = clone(state);
    if (s.last && !s.hands[s.last.seat].length) {
      /* nobody called the last cards of that player: letting them pass ends the game */
      if (a.type !== 'pass') return { error: 'BAD_ACTION' };
      return { state: bluffEnd(s, s.last.seat) };
    }
    const cards = a.type === 'play' && Array.isArray(a.cards) ? [...new Set(a.cards)] : [];
    if (!cards.length || cards.length > 4 || !cards.every((c) => s.hands[seat].includes(c))) return { error: 'NOT_YOUR_CARD' };
    s.hands[seat] = without(s.hands[seat], cards);
    s.pile.push(...cards);
    s.last = { seat, cards, rank: s.due };
    logEvent(s, { type: 'play', seat, count: cards.length, rank: s.due });
    s.due = dueNext(s.due);
    s.turn = nextSeat(s.active, seat);
    s.plays += 1;
    if (s.plays >= PLAYS_EACH * s.active.length) {
      const held = s.hands.map((h) => (h ? h.length : 0));
      const best = leaders(held, s.active, true);
      return { state: bluffEnd(s, best[0], best) };
    }
    return { state: s };
  },
  auto(s, seat, rng) {
    const hand = s.hands[seat];
    if (s.last && s.last.seat !== seat) {
      const { rank, cards, seat: by } = s.last;
      const mine = hand.filter((c) => rankOf(c) === rank).length;
      const sure = mine + cards.length > 4;
      const chance = !s.hands[by].length ? 0.85 : (cards.length - 1) * 0.16 + mine * 0.13 + (s.pile.length < 4 ? 0.05 : 0);
      if (sure || rng() < chance) return { type: 'call' };
      if (!s.hands[by].length) return { type: 'pass' };
    }
    const real = hand.filter((c) => rankOf(c) === s.due);
    if (real.length) return { type: 'play', cards: real.slice(0, 4) };
    /* a lie: cards whose turn comes latest */
    const wait = (c) => (rankOf(c) - s.due + 13) % 13;
    const n = hand.length > 6 && rng() < 0.3 ? 2 : 1;
    return { type: 'play', cards: hand.slice().sort((a, b) => wait(b) - wait(a)).slice(0, n) };
  },
  view(state, seat) {
    const v = hideHands(clone(state), seat);
    v.pile = state.pile.length;
    if (v.last) v.last = { seat: state.last.seat, rank: state.last.rank, count: state.last.cards.length };
    return v;
  },
});
function bluffEnd(s, w, all = [w]) {
  s.w = all;
  s.turn = -1;
  logEvent(s, { type: 'end', w });
  return s;
}

/* ---------- Odd Queen ---------- */

const pairsOut = (hand) => {
  const by = {};
  for (const c of hand) (by[rankOf(c)] = by[rankOf(c)] || []).push(c);
  const gone = [];
  for (const g of Object.values(by)) gone.push(...g.slice(0, g.length - (g.length % 2)));
  return { hand: without(hand, gone), gone };
};

export const maid = rules({
  SEATS: 6,
  MIN_SEATS: 2,
  BOT_FILL: 4,
  TURN_SEC: 25,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, 6, 2);
    const d = shuffle(without(deck(), ['C12']), rng);
    const hands = perSeat(6, active, () => []);
    d.forEach((c, i) => hands[active[i % active.length]].push(c));
    const s = { active, hands, turn: anySeat(active, rng), w: null, loser: null, log: [], seq: 0 };
    for (const x of active) s.hands[x] = shuffle(pairsOut(s.hands[x]).hand, rng);
    logEvent(s, { type: 'start', seat: s.turn });
    maidTurn(s, s.turn);
    return s;
  },
  /* who the player to move draws from */
  target: (s) => nextSeat(s.active, s.turn, 1, (x) => s.hands[x].length > 0),
  act(state, seat, a, rng = Math.random) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    const from = maid.target(state);
    if (!a || a.type !== 'draw' || !Number.isInteger(a.i) || a.i < 0 || a.i >= state.hands[from].length) return { error: 'BAD_ACTION' };
    const s = clone(state);
    const [card] = s.hands[from].splice(a.i, 1);
    const { hand, gone } = pairsOut(s.hands[seat].concat([card]));
    s.hands[seat] = shuffle(hand, rng);
    logEvent(s, { type: 'draw', seat, from, i: a.i, pair: gone });
    if (gone.length) s.last = gone;
    for (const x of [from, seat]) if (!s.hands[x].length) logEvent(s, { type: 'safe', seat: x });
    maidTurn(s, nextSeat(s.active, seat));
    return { state: s };
  },
  auto: (s, seat, rng) => ({ type: 'draw', i: randInt(s.hands[maid.target(s)].length, rng) }),
  view(state, seat) {
    const v = hideHands(clone(state), seat);
    if (state.w) v.queen = state.active.flatMap((x) => state.hands[x])[0];
    return v;
  },
});
/* Moves the turn on to someone who still has cards; ends the game when only the queen is left. */
function maidTurn(s, seat) {
  const has = s.active.filter((x) => s.hands[x].length);
  if (has.length === 1) {
    s.loser = has[0];
    s.w = s.active.filter((x) => x !== has[0]);
    s.turn = -1;
    logEvent(s, { type: 'end', loser: has[0] });
    return;
  }
  s.turn = s.hands[seat].length ? seat : nextSeat(s.active, seat, 1, (x) => s.hands[x].length > 0);
}

/* ---------- Go Fish ---------- */

function books(s, seat) {
  for (let r = 2; r <= 14; r += 1) {
    const four = s.hands[seat].filter((c) => rankOf(c) === r);
    if (four.length < 4) continue;
    s.hands[seat] = without(s.hands[seat], four);
    s.pts[seat] += 1;
    s.books[seat].push(r);
    for (const x of s.active) s.known[x] = s.known[x].filter((k) => k !== r);
    logEvent(s, { type: 'book', seat, rank: r });
  }
}
function fishTurn(s, seat) {
  let x = seat;
  for (let i = 0; i < s.active.length; i += 1) {
    if (!s.hands[x].length && s.pond.length) {
      s.hands[x] = s.pond.splice(0, 5).sort(byRank);
      logEvent(s, { type: 'refill', seat: x, count: s.hands[x].length });
      books(s, x);
    }
    if (s.hands[x].length && s.active.some((y) => y !== x && (s.hands[y].length || s.pond.length))) {
      s.turn = x;
      return;
    }
    x = nextSeat(s.active, x);
  }
  s.turn = -1;
  s.w = leaders(s.pts, s.active);
  logEvent(s, { type: 'end' });
}

export const fish = rules({
  SEATS,
  MIN_SEATS: 2,
  TURN_SEC: 40,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, SEATS, 2);
    const pond = newDeck(rng);
    const hands = perSeat(SEATS, active, () => pond.splice(0, active.length < 4 ? 7 : 5).sort(byRank));
    const s = { active, hands, pond, pts: perSeat(SEATS, active, () => 0), books: perSeat(SEATS, active, () => []), known: perSeat(SEATS, active, () => []), turn: anySeat(active, rng), w: null, log: [], seq: 0 };
    logEvent(s, { type: 'start', seat: s.turn });
    for (const x of active) books(s, x);
    fishTurn(s, s.turn);
    return s;
  },
  act(state, seat, a) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (!a || a.type !== 'ask' || a.seat === seat || !state.active.includes(a.seat) || !Number.isInteger(a.rank)) return { error: 'BAD_ACTION' };
    if (!state.hands[seat].some((c) => rankOf(c) === a.rank)) return { error: 'NOT_YOUR_CARD' };
    const s = clone(state);
    const got = s.hands[a.seat].filter((c) => rankOf(c) === a.rank);
    if (!s.known[seat].includes(a.rank)) s.known[seat].push(a.rank);
    s.known[a.seat] = s.known[a.seat].filter((r) => r !== a.rank);
    logEvent(s, { type: 'ask', seat, to: a.seat, rank: a.rank, count: got.length });
    let again = got.length > 0;
    if (again) {
      s.hands[a.seat] = without(s.hands[a.seat], got);
      s.hands[seat] = s.hands[seat].concat(got).sort(byRank);
    } else if (s.pond.length) {
      const c = s.pond.shift();
      s.hands[seat] = s.hands[seat].concat([c]).sort(byRank);
      again = rankOf(c) === a.rank;
      logEvent(s, { type: 'fish', seat, lucky: again });
    }
    books(s, seat);
    fishTurn(s, again ? seat : nextSeat(s.active, seat));
    return { state: s };
  },
  auto(s, seat, rng) {
    const ranks = [...new Set(s.hands[seat].map(rankOf))];
    const others = s.active.filter((x) => x !== seat && s.hands[x].length);
    for (const x of others) {
      const r = ranks.find((k) => s.known[x].includes(k));
      if (r) return { type: 'ask', seat: x, rank: r };
    }
    const n = (r) => s.hands[seat].filter((c) => rankOf(c) === r).length + rng();
    const rank = ranks.sort((a, b) => n(b) - n(a))[rng() < 0.7 ? 0 : randInt(ranks.length, rng)];
    const to = others.length ? others[randInt(others.length, rng)] : s.active.find((x) => x !== seat);
    return { type: 'ask', seat: to, rank };
  },
  view(state, seat) {
    const v = hideHands(clone(state), seat);
    v.pond = state.pond.length;
    delete v.known;
    return v;
  },
});

/* ---------- Durak ---------- */

const BOUTS = 90; /* cards could go round for ever: then whoever holds the most loses */
const holds = (s) => (x) => s.hands[x].length > 0;
/* Does card `c` beat card `a`? */
export const covers = (c, a, trump) => (suitOf(c) === suitOf(a) ? rankOf(c) > rankOf(a) : suitOf(c) === trump);
const ranksOn = (table) => table.flatMap((p) => [p.c, p.d]).filter(Boolean).map(rankOf);
/* The cards of `hand` that may be added to what lies on the table. */
export const addable = (hand, table) => (table.length ? hand.filter((c) => ranksOn(table).includes(rankOf(c))) : hand.slice());

function bout(s, attacker) {
  s.attacker = attacker;
  s.defender = nextSeat(s.active, attacker, 1, holds(s));
  s.table = [];
  s.done = [];
  s.most = Math.min(6, s.hands[s.defender].length);
  s.turn = attacker;
  s.bouts += 1;
}
/* Everything is beaten: whoever can still add a card is asked, the attacker first. */
function askMore(s) {
  let x = s.attacker;
  for (let i = 0; s.table.length < s.most && i < s.active.length; i += 1) {
    if (x !== s.defender && !s.done.includes(x) && addable(s.hands[x], s.table).length) {
      s.turn = x;
      return;
    }
    x = nextSeat(s.active, x);
  }
  logEvent(s, { type: 'beaten', seat: s.defender });
  boutEnd(s, false);
}
function boutEnd(s, took) {
  const had = s.active.filter((x) => !s.safe.includes(x));
  const order = s.active.map((_, i) => nextSeat(s.active, s.attacker, i)).filter((x) => x !== s.defender).concat([s.defender]);
  for (const x of order) if (had.includes(x)) s.hands[x] = s.hands[x].concat(s.deck.splice(0, Math.max(0, 6 - s.hands[x].length)));
  for (const x of had) {
    if (s.hands[x].length) continue;
    s.safe.push(x);
    logEvent(s, { type: 'safe', seat: x });
  }
  const left = s.active.filter(holds(s));
  s.table = [];
  if (left.length <= 1 || s.bouts >= BOUTS) {
    const most = leaders(s.hands.map((h) => (h ? h.length : 0)), s.active);
    s.loser = left.length && most.length === 1 ? most[0] : null;
    s.w = s.loser === null ? s.active.slice() : s.active.filter((x) => x !== s.loser);
    s.turn = -1;
    logEvent(s, { type: 'end', loser: s.loser });
    return;
  }
  bout(s, !took && s.hands[s.defender].length ? s.defender : nextSeat(s.active, s.defender, 1, holds(s)));
}

export const durak = rules({
  SEATS,
  MIN_SEATS: 2,
  TURN_SEC: 40,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, SEATS, 2);
    const d = shuffle(deck().filter((c) => rankOf(c) >= 6), rng);
    const hands = perSeat(SEATS, active, () => d.splice(0, 6));
    const up = d[d.length - 1];
    const s = { active, hands, deck: d, up, trump: suitOf(up), safe: [], bouts: 0, w: null, loser: null, log: [], seq: 0 };
    /* the lowest trump attacks first */
    const lowest = (x) => Math.min(99, ...hands[x].filter((c) => suitOf(c) === s.trump).map(rankOf));
    const first = active.slice().sort((a, b) => lowest(a) - lowest(b))[0];
    logEvent(s, { type: 'start', seat: first });
    bout(s, first);
    return s;
  },
  act(state, seat, a) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (!a) return { error: 'BAD_ACTION' };
    const s = clone(state);
    const open = s.table.find((p) => !p.d);
    if (seat === s.defender) {
      if (a.type === 'take') {
        const all = s.table.flatMap((p) => [p.c, p.d]).filter(Boolean);
        s.hands[seat].push(...all);
        logEvent(s, { type: 'take', seat, count: all.length });
        boutEnd(s, true);
        return { state: s };
      }
      if (a.type !== 'cover' || !s.hands[seat].includes(a.card)) return { error: 'NOT_YOUR_CARD' };
      if (!covers(a.card, open.c, s.trump)) return { error: 'TOO_LOW' };
      open.d = a.card;
      s.hands[seat] = without(s.hands[seat], [a.card]);
      logEvent(s, { type: 'cover', seat, card: a.card });
      if (!s.table.some((p) => !p.d)) askMore(s);
      return { state: s };
    }
    if (a.type === 'pass') {
      if (!s.table.length) return { error: 'YOU_LEAD' };
      s.done.push(seat);
      logEvent(s, { type: 'pass', seat });
      askMore(s);
      return { state: s };
    }
    const cards = a.type === 'attack' && Array.isArray(a.cards) ? [...new Set(a.cards)] : [];
    if (!cards.length || !cards.every((c) => s.hands[seat].includes(c))) return { error: 'NOT_YOUR_CARD' };
    const ok = s.table.length ? addable(cards, s.table).length === cards.length : cards.every((c) => rankOf(c) === rankOf(cards[0]));
    if (!ok) return { error: 'NOT_A_PLAY' };
    if (s.table.length + cards.length > s.most) return { error: 'TOO_MANY' };
    s.hands[seat] = without(s.hands[seat], cards);
    s.table.push(...cards.map((c) => ({ c, d: null })));
    s.done = [];
    s.turn = s.defender;
    logEvent(s, { type: 'attack', seat, cards });
    return { state: s };
  },
  auto(s, seat) {
    const value = (c) => rankOf(c) + (suitOf(c) === s.trump ? 20 : 0);
    const hand = s.hands[seat].slice().sort((a, b) => value(a) - value(b));
    if (seat === s.defender) {
      let rest = hand;
      let first = null;
      for (const p of s.table.filter((x) => !x.d)) {
        const c = rest.find((x) => covers(x, p.c, s.trump));
        /* the best trumps are kept while there is a stock */
        if (!c || (s.deck.length > 8 && value(c) >= 32 && s.table.length < 3)) return { type: 'take' };
        first = first || c;
        rest = without(rest, [c]);
      }
      return { type: 'cover', card: first };
    }
    const space = s.most - s.table.length;
    if (!s.table.length) {
      const same = hand.filter((c) => rankOf(c) === rankOf(hand[0]) && (c === hand[0] || suitOf(c) !== s.trump));
      return { type: 'attack', cards: same.slice(0, space) };
    }
    const more = addable(hand, s.table).filter((c) => !s.deck.length || (suitOf(c) !== s.trump && rankOf(c) < 13));
    return more.length ? { type: 'attack', cards: more.slice(0, space) } : { type: 'pass' };
  },
  view(state, seat) {
    const v = hideHands(clone(state), seat);
    v.deck = state.deck.length;
    return v;
  },
});

/* ---------- President ---------- */

export const PRES_HANDS = 4;
const SWAP = 2; /* cards the last one gives up, and gets back the worst for */

/* { size, v } of cards that are all of one rank, else null. */
export const sameRank = (cards) => (cards.length && cards.every((c) => rank2(c) === rank2(cards[0])) ? { size: cards.length, v: rank2(cards[0]) } : null);
export const outranks = (k, table) => !table || (k.size === table.size && k.v > table.v);

function presidentDeal(s, rng) {
  s.hands = perSeat(6, s.active, () => []);
  newDeck(rng).forEach((c, i) => s.hands[s.active[i % s.active.length]].push(c));
  for (const x of s.active) s.hands[x] = sort2(s.hands[x]);
  logEvent(s, { type: 'deal', hand: s.hand });
  if (s.done.length) {
    const top = s.done[0];
    const last = s.done[s.done.length - 1];
    const best = s.hands[last].slice(-SWAP);
    const worst = s.hands[top].slice(0, SWAP);
    s.hands[last] = sort2(without(s.hands[last], best).concat(worst));
    s.hands[top] = sort2(without(s.hands[top], worst).concat(best));
    s.turn = top;
    logEvent(s, { type: 'swap', seat: top, from: last });
  } else s.turn = anySeat(s.active, rng);
  s.table = null;
  s.passed = [];
  s.done = [];
}
/* On to whoever may still beat the table; if nobody, its owner (or the next one with cards) leads. */
function presidentNext(s, seat) {
  const can = (x) => s.hands[x].length > 0 && !s.passed.includes(x) && x !== s.table.seat;
  if (s.active.some(can)) {
    s.turn = nextSeat(s.active, seat, 1, can);
    return;
  }
  const own = s.table.seat;
  s.turn = s.hands[own].length ? own : nextSeat(s.active, own, 1, holds(s));
  s.table = null;
  s.passed = [];
  logEvent(s, { type: 'clear', seat: s.turn });
}

export const president = rules({
  SEATS: 6,
  MIN_SEATS: 3,
  BOT_FILL: 4,
  TURN_SEC: 40,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, 6, 3);
    const s = { active, pts: perSeat(6, active, () => 0), hand: 1, done: [], w: null, log: [], seq: 0 };
    presidentDeal(s, rng);
    return s;
  },
  act(state, seat, a, rng = Math.random) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (!a) return { error: 'BAD_ACTION' };
    const s = clone(state);
    if (a.type === 'pass') {
      if (!s.table) return { error: 'YOU_LEAD' };
      s.passed.push(seat);
      logEvent(s, { type: 'pass', seat });
      presidentNext(s, seat);
      return { state: s };
    }
    const cards = a.type === 'play' && Array.isArray(a.cards) ? [...new Set(a.cards)] : [];
    if (!cards.length || !cards.every((c) => s.hands[seat].includes(c))) return { error: 'NOT_YOUR_CARD' };
    const k = sameRank(cards);
    if (!k) return { error: 'NOT_A_PLAY' };
    if (!outranks(k, s.table)) return { error: 'TOO_LOW' };
    s.hands[seat] = without(s.hands[seat], cards);
    s.table = { seat, cards: sort2(cards), ...k };
    logEvent(s, { type: 'play', seat, cards: s.table.cards });
    if (!s.hands[seat].length) {
      s.done.push(seat);
      logEvent(s, { type: 'out', seat, place: s.done.length });
      const left = s.active.filter(holds(s));
      if (left.length === 1) {
        s.done.push(left[0]);
        const add = perSeat(6, s.active, (x) => s.active.length - 1 - s.done.indexOf(x));
        for (const x of s.active) s.pts[x] += add[x];
        logEvent(s, { type: 'hand', add, done: s.done.slice() });
        if (s.hand >= PRES_HANDS) {
          s.w = leaders(s.pts, s.active);
          s.turn = -1;
          s.table = null;
          return { state: s };
        }
        s.hand += 1;
        presidentDeal(s, rng);
        return { state: s };
      }
    }
    presidentNext(s, seat);
    return { state: s };
  },
  auto(s, seat) {
    const hand = sort2(s.hands[seat]);
    const sets = [...new Set(hand.map(rank2))].map((r) => hand.filter((c) => rank2(c) === r));
    if (!s.table) return { type: 'play', cards: sets[0] };
    const can = sets.filter((g) => g.length >= s.table.size && rank2(g[0]) > s.table.v);
    /* whole sets first: a pair is broken up only when nothing else goes */
    const g = can.find((x) => x.length === s.table.size) || can[0];
    const late = hand.length <= 6 || s.active.some((x) => x !== seat && s.hands[x].length && s.hands[x].length <= 3);
    if (!g || (!late && (rank2(g[0]) >= 15 || (g.length > s.table.size && rank2(g[0]) >= 13)))) return { type: 'pass' };
    return { type: 'play', cards: g.slice(0, s.table.size) };
  },
  view: (state, seat) => hideHands(clone(state), seat),
});

/* ---------- Sevens ---------- */

export const SEVENS_HANDS = 3;
const aceLow = (c) => (rankOf(c) === 14 ? 1 : rankOf(c));

function sevensLegal(s, seat) {
  const hand = s.hands[seat] || [];
  if (Object.values(s.rows).every((r) => !r)) return hand.filter((c) => c === 'D7');
  return hand.filter((c) => {
    const row = s.rows[suitOf(c)];
    const r = aceLow(c);
    return row ? r === row[0] - 1 || r === row[1] + 1 : r === 7;
  });
}
function sevensDeal(s, rng) {
  s.hands = perSeat(6, s.active, () => []);
  /* who gets a card more changes from hand to hand */
  newDeck(rng).forEach((c, i) => s.hands[s.active[(i + s.hand) % s.active.length]].push(c));
  s.rows = { S: null, H: null, C: null, D: null };
  s.turn = s.active.find((x) => s.hands[x].includes('D7'));
  logEvent(s, { type: 'deal', hand: s.hand, seat: s.turn });
}

export const sevens = rules({
  SEATS: 6,
  MIN_SEATS: 3,
  BOT_FILL: 4,
  TURN_SEC: 30,
  legal: sevensLegal,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, 6, 3);
    const s = { active, pts: perSeat(6, active, () => 0), hand: 1, w: null, log: [], seq: 0 };
    sevensDeal(s, rng);
    return s;
  },
  act(state, seat, a, rng = Math.random) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (!a || a.type !== 'play' || !state.hands[seat].includes(a.card)) return { error: 'NOT_YOUR_CARD' };
    if (!sevensLegal(state, seat).includes(a.card)) return { error: 'NOT_NOW' };
    const s = clone(state);
    const suit = suitOf(a.card);
    const r = aceLow(a.card);
    const row = s.rows[suit] || [7, 7];
    s.rows[suit] = [Math.min(row[0], r), Math.max(row[1], r)];
    s.hands[seat] = without(s.hands[seat], [a.card]);
    logEvent(s, { type: 'play', seat, card: a.card });
    if (!s.hands[seat].length) {
      const add = perSeat(6, s.active, (x) => s.hands[x].length);
      for (const x of s.active) s.pts[x] += add[x];
      logEvent(s, { type: 'hand', seat, add });
      if (s.hand >= SEVENS_HANDS) {
        s.w = leaders(s.pts, s.active, true);
        s.turn = -1;
        return { state: s };
      }
      s.hand += 1;
      sevensDeal(s, rng);
      return { state: s };
    }
    /* somebody always has the next card of an open suit, or a seven */
    let x = nextSeat(s.active, seat);
    while (!sevensLegal(s, x).length) {
      logEvent(s, { type: 'pass', seat: x });
      x = nextSeat(s.active, x);
    }
    s.turn = x;
    return { state: s };
  },
  auto(s, seat) {
    const hand = s.hands[seat];
    /* good: it opens the way for my own cards; bad: only for the others' */
    const gain = (c) => {
      const r = aceLow(c);
      const own = hand.filter((x) => x !== c && suitOf(x) === suitOf(c) && (r === 7 || (r < 7 ? aceLow(x) < r : aceLow(x) > r)));
      const helps = r === 7 ? 12 : r < 7 ? r - 1 : 13 - r;
      return own.reduce((n, x) => n + Math.abs(aceLow(x) - 7), 0) - (helps - own.length) * 0.8;
    };
    return { type: 'play', card: sevensLegal(s, seat).sort((a, b) => gain(b) - gain(a))[0] };
  },
  view: (state, seat) => hideHands(clone(state), seat),
});
