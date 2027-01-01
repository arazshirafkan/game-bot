/*
 * Texas hold'em for 2 to 6, with play chips only: nothing is bought, sold or won outside the game. Pure.
 *
 * Everyone starts with 1000 chips; the blinds begin at 10 / 20 and double every five hands. The game ends when
 * one player has everything, or after fifteen hands: the most chips win. Side pots are split properly; the
 * hands still in at the end are shown.
 *
 * state: chips [seat], bets [seat] this round, put [seat] in the whole hand, folded [seat], acted [seat],
 * board, hands, deck, phase (preflop, flop, turn, river, over), button, turn, top (the bet to match), raise
 * (the least a raise adds), hand, w, log / seq.
 * actions: { type: 'fold' } { type: 'call' } (or check) { type: 'raise', to } (all your chips: 'raise' to them)
 */
import { anySeat, hideHands, leaders, newDeck, nextSeat, perSeat, rankOf, rules, seatsOf, suitOf } from './cards.js';
import { clone, logEvent } from './util.js';

export const START = 1000;
export const HANDS = 15;
const BLINDS_UP = 5;

/* The value of the best five of these cards (5–7): higher is better. kind 0–8: high card … straight flush. */
export function rate(cards) {
  const n = {};
  for (const c of cards) n[rankOf(c)] = (n[rankOf(c)] || 0) + 1;
  const ranks = Object.keys(n).map(Number).sort((a, b) => n[b] - n[a] || b - a);
  const run = (set) => {
    for (let h = 14; h >= 5; h -= 1) if ([0, 1, 2, 3, 4].every((i) => set.has(h - i) || (h - i === 1 && set.has(14)))) return h;
    return 0;
  };
  const suit = ['S', 'H', 'D', 'C'].find((s) => cards.filter((c) => suitOf(c) === s).length >= 5);
  const all = new Set(ranks);
  const sorted = ranks.slice().sort((a, b) => b - a);
  const value = (kind, list) => ({ kind, v: list.slice(0, 5).reduce((x, r) => x * 15 + r, kind) * 15 ** (5 - Math.min(5, list.length)) });
  if (suit) {
    const f = cards.filter((c) => suitOf(c) === suit).map(rankOf).sort((a, b) => b - a);
    const h = run(new Set(f));
    if (h) return value(8, [h]);
    if (n[ranks[0]] < 4 && !(n[ranks[0]] === 3 && n[ranks[1]] >= 2)) return value(5, f.slice(0, 5));
  }
  if (n[ranks[0]] === 4) return value(7, [ranks[0], sorted.find((r) => r !== ranks[0])]);
  if (n[ranks[0]] === 3 && n[ranks[1]] >= 2) return value(6, [ranks[0], Math.max(...ranks.slice(1).filter((r) => n[r] >= 2))]);
  const h = run(all);
  if (h) return value(4, [h]);
  if (n[ranks[0]] === 3) return value(3, [ranks[0], ...sorted.filter((r) => r !== ranks[0]).slice(0, 2)]);
  if (n[ranks[0]] === 2 && n[ranks[1]] === 2) return value(2, [ranks[0], ranks[1], sorted.find((r) => r !== ranks[0] && r !== ranks[1])]);
  if (n[ranks[0]] === 2) return value(1, [ranks[0], ...sorted.filter((r) => r !== ranks[0]).slice(0, 3)]);
  return value(0, sorted.slice(0, 5));
}

const inHand = (s) => s.active.filter((x) => s.hands[x] && !s.folded[x]);
const pot = (s) => s.active.reduce((n, x) => n + s.put[x], 0);
export const blindOf = (hand) => 20 * 2 ** Math.floor((hand - 1) / BLINDS_UP);

function pay(s, seat, n) {
  const x = Math.min(n, s.chips[seat]);
  s.chips[seat] -= x;
  s.bets[seat] += x;
  s.put[seat] += x;
  return x;
}

function deal(s, rng) {
  const live = s.active.filter((x) => s.chips[x] > 0);
  const d = newDeck(rng);
  s.hands = perSeat(6, live, () => [d.pop(), d.pop()]);
  s.deck = d.slice(0, 5);
  s.board = [];
  s.bets = perSeat(6, s.active, () => 0);
  s.put = perSeat(6, s.active, () => 0);
  s.folded = perSeat(6, s.active, (x) => !live.includes(x));
  s.acted = perSeat(6, s.active, () => false);
  s.phase = 'preflop';
  const big = blindOf(s.hand);
  const has = (x) => live.includes(x);
  s.button = has(s.button) ? s.button : nextSeat(s.active, s.button, 1, has);
  const small = live.length === 2 ? s.button : nextSeat(s.active, s.button, 1, has);
  const bigSeat = nextSeat(s.active, small, 1, has);
  logEvent(s, { type: 'deal', hand: s.hand, button: s.button, small, big: bigSeat, blind: big });
  pay(s, small, big / 2);
  pay(s, bigSeat, big);
  s.top = big;
  s.raise = big;
  s.turn = bigSeat;
  step(s, rng);
}

/* Moves on to the next player who has to act, the next round, or the end of the hand. */
function step(s, rng) {
  for (;;) {
    const left = inHand(s);
    if (left.length === 1) {
      const won = pot(s);
      s.chips[left[0]] += won;
      logEvent(s, { type: 'win', wins: [{ seat: left[0], n: won }], shown: null, board: s.board });
      endHand(s, rng);
      return;
    }
    const able = left.filter((x) => s.chips[x] > 0);
    const must = (x) => !s.folded[x] && s.hands[x] && s.chips[x] > 0 && (!s.acted[x] || s.bets[x] < s.top);
    const waiting = able.filter(must);
    /* alone with chips and nothing to match: there is no one left to bet against */
    if (waiting.length && !(able.length === 1 && s.bets[able[0]] >= s.top)) {
      s.turn = nextSeat(s.active, s.turn, 1, must);
      return;
    }
    if (s.phase === 'river') {
      showdown(s, rng);
      return;
    }
    const more = s.phase === 'preflop' ? 3 : 1;
    s.board = s.deck.slice(0, s.board.length + more);
    s.phase = { preflop: 'flop', flop: 'turn', turn: 'river' }[s.phase];
    logEvent(s, { type: 'board', cards: s.board });
    for (const x of s.active) {
      s.bets[x] = 0;
      s.acted[x] = false;
    }
    s.top = 0;
    s.raise = blindOf(s.hand);
    s.turn = s.button;
  }
}

/* Splits the pot, side pots included, among the hands still in. */
function showdown(s, rng) {
  const left = inHand(s);
  const value = {};
  for (const x of left) value[x] = rate(s.hands[x].concat(s.board));
  const put = s.put.map((x) => x || 0);
  const wins = {};
  for (;;) {
    const paid = s.active.filter((x) => put[x] > 0);
    if (!paid.length) break;
    const level = Math.min(...paid.map((x) => put[x]));
    const n = level * paid.length;
    for (const x of paid) put[x] -= level;
    const can = left.filter((x) => paid.includes(x));
    const from = can.length ? can : left;
    const best = Math.max(...from.map((x) => value[x].v));
    const who = from.filter((x) => value[x].v === best);
    const each = Math.floor(n / who.length);
    who.forEach((x, i) => { wins[x] = (wins[x] || 0) + each + (i < n - each * who.length ? 1 : 0); });
  }
  for (const x of Object.keys(wins)) s.chips[x] += wins[x];
  logEvent(s, {
    type: 'win', board: s.board, wins: Object.keys(wins).map((x) => ({ seat: Number(x), n: wins[x], kind: value[x].kind })),
    shown: left.map((x) => ({ seat: x, cards: s.hands[x], kind: value[x].kind })),
  });
  endHand(s, rng);
}

function endHand(s, rng) {
  const live = s.active.filter((x) => s.chips[x] > 0);
  for (const x of s.active) if (!live.includes(x) && !s.out.includes(x)) {
    s.out.push(x);
    logEvent(s, { type: 'out', seat: x });
  }
  if (live.length === 1 || s.hand >= HANDS) {
    s.w = leaders(s.chips, s.active);
    s.turn = -1;
    s.phase = 'over';
    s.pts = s.chips;
    return;
  }
  s.hand += 1;
  s.button = nextSeat(s.active, s.button, 1, (x) => live.includes(x));
  deal(s, rng);
}

export const poker = rules({
  SEATS: 6,
  MIN_SEATS: 2,
  BOT_FILL: 4,
  TURN_SEC: 35,
  pot,
  create(opts, rng = Math.random) {
    const active = seatsOf(opts, 6, 2);
    const s = { active, chips: perSeat(6, active, () => START), hand: 1, button: anySeat(active, rng), out: [], w: null, log: [], seq: 0 };
    deal(s, rng);
    return s;
  },
  act(state, seat, a, rng = Math.random) {
    if (state.w) return { error: 'GAME_OVER' };
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (!a) return { error: 'BAD_ACTION' };
    const s = clone(state);
    const owed = s.top - s.bets[seat];
    if (a.type === 'fold') {
      s.folded[seat] = true;
      logEvent(s, { type: 'fold', seat });
    } else if (a.type === 'call') {
      const n = pay(s, seat, owed);
      logEvent(s, { type: n ? 'call' : 'check', seat, n, all: s.chips[seat] === 0 });
    } else if (a.type === 'raise') {
      const max = s.bets[seat] + s.chips[seat];
      const least = Math.min(max, s.top + s.raise);
      if (!Number.isInteger(a.to) || a.to > max || a.to < least || a.to <= s.top) return { error: 'BAD_RAISE' };
      s.raise = Math.max(s.raise, a.to - s.top);
      s.top = a.to;
      pay(s, seat, a.to - s.bets[seat]);
      for (const x of s.active) s.acted[x] = false;
      logEvent(s, { type: 'raise', seat, to: a.to, all: s.chips[seat] === 0 });
    } else return { error: 'BAD_ACTION' };
    s.acted[seat] = true;
    step(s, rng);
    return { state: s };
  },
  /* The bot deals out the unknown cards a number of times and compares its chances with the price. */
  auto(s, seat, rng = Math.random) {
    const mine = s.hands[seat];
    const others = inHand(s).length - 1;
    let won = 0;
    const N = 70;
    const known = mine.concat(s.board);
    for (let i = 0; i < N; i += 1) {
      const d = newDeck(rng).filter((c) => !known.includes(c));
      const board = s.board.concat(d.splice(0, 5 - s.board.length));
      const v = rate(mine.concat(board)).v;
      let best = true;
      for (let k = 0; k < others && best; k += 1) if (rate(d.splice(0, 2).concat(board)).v > v) best = false;
      if (best) won += 1;
    }
    const p = won / N;
    const owed = Math.min(s.chips[seat], s.top - s.bets[seat]);
    const price = owed / (pot(s) + owed || 1);
    const max = s.bets[seat] + s.chips[seat];
    const fair = 1 / (others + 1);
    const to = Math.min(max, Math.max(s.top + s.raise, s.top + Math.round((pot(s) * (0.4 + p * 0.5)) / 10) * 10));
    const others2 = inHand(s).some((x) => x !== seat && s.chips[x] > 0);
    if (others2 && to > s.top && (p > fair * 1.55 ? rng() < 0.75 : p > fair && rng() < 0.08) && s.bets[seat] < pot(s)) return { type: 'raise', to };
    if (!owed || p > price + 0.02 || (owed <= blindOf(s.hand) && p > fair * 0.75)) return { type: 'call' };
    return { type: 'fold' };
  },
  view(state, seat) {
    const v = hideHands(clone(state), seat);
    delete v.deck;
    v.pot = pot(state);
    v.blind = blindOf(state.hand);
    v.kind = seat >= 0 && state.hands[seat] && !state.folded[seat] && state.board.length >= 3 ? rate(state.hands[seat].concat(state.board)).kind : null;
    return v;
  },
});

/*
 * Twenty-One against the dealer, for 2 to 6, with play chips only. Eight rounds: everyone stakes at the same
 * time, then in turn takes cards, stands, or doubles (twice the stake for exactly one more card). Over 21 is
 * lost at once. The dealer's second card stays hidden until all are done; the dealer draws up to 17. An ace and a
 * ten at once pay one and a half times. The most chips after the last round win.
 *
 * state: pts [seat] (chips), bets, hands [seat] (open), done [seat], dealer, deck, phase (bet, play, over), round,
 * last ({ [seat]: won or lost } of the round before, whose cards stay on the table until the next one is dealt).
 * actions: { type: 'bet', n } { type: 'hit' } { type: 'stand' } { type: 'double' }
 */
export const ROUNDS = 8;
export const STAKE = 10; /* stakes are multiples of this */

export function count21(cards) {
  let v = cards.reduce((n, c) => n + (rankOf(c) === 14 ? 1 : Math.min(10, rankOf(c))), 0);
  const soft = v <= 11 && cards.some((c) => rankOf(c) === 14);
  if (soft) v += 10;
  return { v, soft };
}
const natural = (cards) => cards.length === 2 && count21(cards).v === 21;
/* What a finished hand wins (+) or loses (-). */
export function pays21(cards, dealer, bet) {
  const me = count21(cards).v;
  const it = count21(dealer).v;
  if (me > 21) return -bet;
  if (natural(cards) !== natural(dealer)) return natural(cards) ? Math.floor(bet * 1.5) : -bet;
  return it > 21 || me > it ? bet : me < it ? -bet : 0;
}

const betting = (s) => s.active.filter((x) => s.pts[x] > 0 && !s.bets[x]);
function newStakes(s) {
  s.phase = 'bet';
  s.bets = perSeat(6, s.active, () => 0);
  s.turn = -1;
}
/* The next player with cards to decide on; after the last one the dealer draws and the round is counted. */
function next21(s) {
  const x = s.active.find((i) => s.hands[i] && !s.done[i]);
  if (x !== undefined) {
    s.turn = x;
    return;
  }
  const alive = s.active.some((i) => s.hands[i] && count21(s.hands[i]).v <= 21 && !natural(s.hands[i]));
  while (alive && count21(s.dealer).v < 17) s.dealer.push(s.deck.pop());
  const add = perSeat(6, s.active, (i) => (s.hands[i] ? pays21(s.hands[i], s.dealer, s.bets[i]) : 0));
  for (const i of s.active) s.pts[i] += add[i];
  s.last = add;
  logEvent(s, { type: 'round', dealer: s.dealer, add });
  if (s.round >= ROUNDS || s.active.filter((i) => s.pts[i] > 0).length < 2) {
    s.w = leaders(s.pts, s.active);
    s.phase = 'over';
    s.turn = -1;
    return;
  }
  s.round += 1;
  newStakes(s);
}

export const blackjack = rules({
  SEATS: 6,
  MIN_SEATS: 2,
  BOT_FILL: 4,
  TURN_SEC: 30,
  LOOSE: true,
  create(opts) {
    const active = seatsOf(opts, 6, 2);
    const s = { active, pts: perSeat(6, active, () => START), hands: perSeat(6, [], () => null), done: perSeat(6, active, () => true), dealer: [], deck: [], round: 1, last: null, w: null, log: [], seq: 0 };
    newStakes(s);
    return s;
  },
  waiting: (s) => (s.w ? [] : s.phase === 'bet' ? betting(s) : [s.turn]),
  act(state, seat, a, rng = Math.random) {
    if (state.w) return { error: 'GAME_OVER' };
    if (!a) return { error: 'BAD_ACTION' };
    if (state.phase === 'bet') {
      if (!betting(state).includes(seat)) return { error: 'NOT_YOUR_TURN' };
      const all = a.n === state.pts[seat];
      if (a.type !== 'bet' || !Number.isInteger(a.n) || a.n < 1 || a.n > state.pts[seat] || (a.n % STAKE && !all)) return { error: 'BAD_BID' };
      const s = clone(state);
      s.bets[seat] = a.n;
      logEvent(s, { type: 'bet', seat, n: a.n });
      if (betting(s).length) return { state: s };
      s.deck = newDeck(rng);
      s.hands = perSeat(6, s.active.filter((x) => s.bets[x]), () => [s.deck.pop(), s.deck.pop()]);
      s.dealer = [s.deck.pop(), s.deck.pop()];
      /* a dealer's twenty-one is shown at once: nobody can do anything about it */
      const over = natural(s.dealer);
      s.done = perSeat(6, s.active, (x) => over || !s.hands[x] || natural(s.hands[x]));
      s.phase = 'play';
      s.last = null;
      logEvent(s, { type: 'deal', round: s.round });
      next21(s);
      return { state: s };
    }
    if (seat !== state.turn) return { error: 'NOT_YOUR_TURN' };
    if (!['hit', 'stand', 'double'].includes(a.type)) return { error: 'BAD_ACTION' };
    const s = clone(state);
    if (a.type === 'double') {
      if (s.hands[seat].length !== 2 || s.pts[seat] < s.bets[seat] * 2) return { error: 'CANT_DOUBLE' };
      s.bets[seat] *= 2;
    }
    if (a.type !== 'stand') s.hands[seat].push(s.deck.pop());
    const { v } = count21(s.hands[seat]);
    logEvent(s, { type: a.type, seat, v, ...(a.type === 'stand' ? {} : { card: s.hands[seat][s.hands[seat].length - 1] }) });
    if (a.type !== 'hit' || v >= 21) s.done[seat] = true;
    next21(s);
    return { state: s };
  },
  auto(s, seat, rng = Math.random) {
    if (s.phase === 'bet') {
      const n = Math.floor((s.pts[seat] * (0.08 + rng() * 0.14)) / STAKE) * STAKE;
      return { type: 'bet', n: Math.min(s.pts[seat], Math.max(STAKE * 2, n)) };
    }
    const { v, soft } = count21(s.hands[seat]);
    const up = Math.min(10, rankOf(s.dealer[0]) === 14 ? 11 : rankOf(s.dealer[0]));
    const ace = rankOf(s.dealer[0]) === 14;
    if (s.hands[seat].length === 2 && !soft && (v === 11 || (v === 10 && up < 10)) && s.pts[seat] >= s.bets[seat] * 2) return { type: 'double' };
    if (soft) return { type: v <= 17 ? 'hit' : 'stand' };
    return { type: v <= 11 || (v <= 16 && (ace || up >= 7)) || (v === 12 && up <= 3) ? 'hit' : 'stand' };
  },
  view(state) {
    const v = clone(state);
    delete v.deck;
    if (state.phase === 'play') v.dealer = state.dealer.slice(0, 1);
    return v;
  },
});
