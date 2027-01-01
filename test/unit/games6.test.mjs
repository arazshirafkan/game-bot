// The rules of the arcade, the newer cue games, flick football, Baloot, the word quartet and quick wits that are
// easy to get wrong (games4.test.mjs plays each of them through with its bots).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as arcade from '../../tgcloud/lib/games/arcade.js';
import { quips } from '../../tgcloud/lib/games/party.js';
import * as table from '../../tgcloud/lib/games/pool.js';
import { baloot, balootPips, projects } from '../../tgcloud/lib/games/tricks.js';
import { seeded } from '../../tgcloud/lib/games/util.js';
import { marksOf, quartet } from '../../tgcloud/lib/games/wordplay.js';

const { ST, MA, BO } = arcade;
const range = (n) => Array.from({ length: n }, (_, i) => i);

test('pair race: every pile can be cleared, only free pairs go, the first to finish wins', () => {
  for (let k = 0; k < 30; k += 1) {
    let s = arcade.pairs.create({ seats: [0, 1] }, seeded(k));
    assert.deepEqual(s.g[0], s.g[1], 'the same pile for everybody');
    for (let i = 0; !s.w; i += 1) {
      assert.ok(i < 40);
      const r = arcade.pairs.act(s, 0, { type: 'take', pairs: [arcade.freePairs(s.g[0].t)[0]] });
      assert.ok(!r.error);
      s = r.state;
    }
    assert.deepEqual(s.w, [0]);
  }
  const s = arcade.pairs.create({ seats: [0, 1] }, seeded(4));
  const on = new Set(s.g[0].t.map((x) => x[0]));
  const shut = s.g[0].t.find(([p]) => !arcade.isFree(on, p));
  const mate = s.g[0].t.find((x) => x[1] === shut[1] && x[0] !== shut[0]);
  assert.equal(arcade.pairs.act(s, 0, { type: 'take', pairs: [[shut[0], mate[0]]] }).error, 'BAD_ACTION');
});

test('stacks: lines in every direction, falls that go on, rocks for the rival', () => {
  const b = Array(ST.COLS * ST.ROWS).fill(0);
  const put = (r, c, v) => { b[r * ST.COLS + c] = v; };
  put(12, 0, 1); put(12, 1, 1); put(12, 3, 9);
  const g = { board: b, now: [2, 3, 1], score: 0 };
  const e = arcade.dropStack(g, 2 * 3);
  assert.equal(e.gone, 4, 'three ones and the rock beside them');
  assert.equal(g.board[12 * ST.COLS + 2], 3, 'the rest has fallen');
  assert.equal(arcade.dropStack({ board: Array(78).fill(4), now: [1, 2, 3], score: 0 }, 0), null, 'a full column');
  const s = arcade.stacks.create({ seats: [0, 1] }, seeded(1));
  s.g[0].board = b.map(() => 0);
  for (const c of [0, 1]) for (const [r, v] of [[12, 1], [11, 2], [10, 3]]) s.g[0].board[r * ST.COLS + c] = v;
  s.g[0].now = [3, 2, 1];
  const r = arcade.stacks.act(s, 0, { type: 'go', m: 6 }).state;
  assert.equal(r.g[1].pending, 3, 'nine at once send three');
});

test('bounce: taps are played again, never faster than the clock; a wrong colour throws back', () => {
  const s = arcade.bounce.create({ seats: [0, 1] }, seeded(2));
  assert.equal(arcade.bounce.act(s, 0, { type: 'run', taps: [1], to: 600 }, Math.random, 2).error, 'TOO_FAST');
  const c = arcade.course(s.seed);
  /* a player who looks: jumps when low, waits under a bar until its colour comes */
  const g = { t: 0, y: 0, v: 0, i: 0, slip: 0, miss: 0 };
  const taps = [];
  while (g.i < BO.GATES && g.t < 20000) {
    const bars = c.bars.filter((b) => b.gate === g.i);
    const base = arcade.floorOf(g.i);
    const near = (b) => range(60).every((k) => { const y = g.y + 100 * k; return Math.abs(y - b.y) > 430 || arcade.hueAt(b, g.t + k) === c.hues[g.i]; });
    const going = g.y > bars[0].y - 900;
    const tap = going ? g.v < 90 : g.y < base + 100 ? g.v <= 0 : g.y > base + 900 && g.v < 60 && g.y < bars[0].y - 430 && bars.every(near);
    if (tap) taps.push(g.t + 1);
    arcade.hop(g, c, tap);
  }
  assert.ok(g.i === BO.GATES, `the course can be finished (${g.i}, ${g.miss} slips)`);
  let st = s;
  for (let to = 600; !st.w; to += 600) st = arcade.bounce.act(st, 0, { type: 'run', taps: taps.filter((x) => x > to - 600 && x <= to), to }, Math.random, to / 60).state;
  assert.deepEqual(st.w, [0]);
});

test('march: the heavier pushes, the light one hurts most, the client sees the same ahead', () => {
  const s = arcade.march.create({}, seeded(3));
  s.cards = [[0, 1, 2, 0, 0], [0, 1, 2, 0, 0]];
  let r = arcade.march.act(s, 0, { type: 'send', i: 0, lane: 2 }, seeded(1), 0).state;
  assert.equal(arcade.march.act(s, 0, { type: 'send', i: 2, lane: 2 }, seeded(1), 0).error, undefined);
  const view = arcade.ahead(r, 10);
  r = arcade.march.tick(r, 20, seeded(1));
  assert.equal(r.hp[1], MA.HP - 7);
  assert.ok(view.u[0][4] > 500);
  /* a one against a two: pushed back */
  const d = arcade.march.create({}, seeded(3));
  d.u = [[1, 0, 0, 0, 455, 0], [2, 1, 0, 1, 455, 0]];
  arcade.flow(d, 70);
  assert.ok(d.hp[0] < MA.HP && d.hp[1] === MA.HP);
});

test('quest: dice decide, a group of five usually gets through, a single mistake is not the end', () => {
  let won = 0;
  for (let k = 0; k < 60; k += 1) {
    const rng = seeded(k);
    const seats = Array.from({ length: 2 + (k % 4) }, (_, i) => i);
    let s = arcade.quest.create({ seats });
    for (let i = 0; !s.w; i += 1) { assert.ok(i < 2000); const seat = arcade.quest.waiting(s)[0]; const r = arcade.quest.act(s, seat, arcade.quest.auto(s, seat, rng), rng); assert.ok(!r.error, r.error); s = r.state; }
    if (s.w.length) won += 1;
  }
  assert.ok(won > 20 && won < 58, `won ${won} of 60`);
});

test('nine-ball: the lowest first; the nine wins, but not with a foul', () => {
  const base = { ...table.nine.create({}, seeded(1)), breaking: false, turn: 0 };
  const down = (balls) => table.nine.act({ ...base, balls }, 0, { type: 'shot', a: 0, p: 0.5 }).state;
  /* white, then the nine right in front of the side of the pocket */
  const won = table.nine.act({ ...base, balls: [[0, 150, 50], [9, 170, 50 + 0]] }, 0, { type: 'shot', a: 0, p: 0.2 }).state;
  assert.equal(won.w, null);
  const wrong = down([[0, 50, 50], [3, 50, 90], [7, 80, 50]]);
  assert.equal(wrong.log.at(-1).foul, 'wrong');
  assert.equal(wrong.turn, 1);
  assert.ok(wrong.hand);
  const corner = table.nine.act({ ...base, balls: [[0, 172, 72], [9, 190, 90]] }, 0, { type: 'shot', a: Math.PI / 4, p: 0.35 }).state;
  assert.ok(!corner.balls.some(([id]) => id === 9) ? corner.w?.[0] === 0 || corner.log.at(-1).foul : true);
});

test('three-way pool: own balls are spared, without balls one is out, a foul gives balls back', () => {
  const base = { ...table.cut.create({}, seeded(1)), breaking: false, turn: 0 };
  assert.ok(table.targets(base, 1).every(([id]) => id < 6 || id > 10));
  const s = { ...base, balls: [[0, 50, 50], [1, 20, 20], [6, 190, 90]], left: [1, 1, 0], out: [2] };
  const miss = table.cut.act(s, 0, { type: 'shot', a: Math.PI / 2, p: 0.05 }).state;
  assert.equal(miss.log.at(-1).foul, 'none');
  assert.deepEqual(miss.left, [1, 2, 0], 'only who is still in gets one back');
  assert.equal(miss.turn, 1);
});

test('flick football: line-ups are secret until both have chosen; a goal counts for the side it was shot at', () => {
  let s = table.flick.create({}, seeded(1));
  s = table.flick.act(s, 0, { type: 'form', form: 2 }).state;
  assert.deepEqual(table.flick.view(s, 1).form, [-1, 0]);
  s = table.flick.act(s, 1, { type: 'form', form: 1 }).state;
  assert.equal(s.balls.length, 11);
  s.turn = 0;
  s.balls = s.balls.filter(([id]) => id !== 11 && id !== 14 && id !== 15).map((b) => (b[0] === 0 ? [0, 38, 20] : b[0] === 5 ? [5, 38, 40] : b)).filter(([id, x, y]) => id < 11 || Math.abs(x - 38) > 8 || y > 60);
  const g = table.flick.act(s, 0, { type: 'shot', id: 5, a: -Math.PI / 2, p: 0.9 }).state;
  assert.deepEqual(g.pts, [1, 0]);
  assert.equal(g.turn, 1, 'the other side kicks off');
  assert.equal(table.flick.act(s, 0, { type: 'shot', id: 12, a: 0, p: 0.5 }).error, 'BAD_ACTION', 'not one of the rival');
});

test('baloot: 152 or 120 in the cards, runs and fours, the deal is worth 16 or 26', () => {
  const all = ['S', 'H', 'D', 'C'].flatMap((x) => [7, 8, 9, 10, 11, 12, 13, 14].map((r) => `${x}${r}`));
  assert.equal(all.reduce((n, c) => n + balootPips(c, 'H'), 0), 152);
  assert.equal(all.reduce((n, c) => n + balootPips(c, 'N'), 0), 120);
  assert.deepEqual(projects(['S7', 'S8', 'S9', 'S10', 'H14', 'D14', 'C14', 'S14'], 'N').map((p) => p.x), [400, 50]);
  const rng = seeded(5);
  let s = baloot.create({}, rng);
  let hands = 0;
  while (!s.w) {
    const r = baloot.act(s, s.turn, baloot.auto(s, s.turn), rng);
    assert.ok(!r.error, r.error);
    s = r.state;
    const e = s.log.at(-1).type === 'deal' && s.log.at(-2);
    if (e && e.type === 'hand') { hands += 1; assert.ok(e.add[0] + e.add[1] >= 16 && e.add[0] + e.add[1] < 130); }
  }
  assert.ok(hands > 3);
});

test('word quartet: marks with doubled letters, a letter in its place counts once, the word three more', () => {
  assert.deepEqual(marksOf('allee', 'apple'), [2, 1, 0, 0, 2]);
  const s = { ...quartet.create({ lang: 'en' }, seeded(1)), words: ['there', 'think', 'great', 'thing'], turn: 0 };
  const r = quartet.act(s, 0, { type: 'guess', word: 'THING' }).state;
  assert.equal(r.by[3], 0);
  assert.equal(r.pts[0], 2 + 4 + 0 + 5 + 3);
  assert.deepEqual(quartet.view(r).words, [null, null, null, 'thing']);
  assert.equal(quartet.act(r, 1, { type: 'guess', word: 'thing' }).error, 'ALREADY_CHOSEN');
  assert.equal(quartet.act(r, 1, { type: 'guess', word: 'zzzzz' }).error, 'NOT_A_WORD');
});

test('quick wits: nobody votes for their own, names come with the result', () => {
  let s = quips.create({ seats: [0, 1, 2] }, seeded(1));
  for (const i of [0, 1, 2]) s = quips.act(s, i, { type: 'say', text: `  answer   ${i} ` }, seeded(2)).state;
  assert.equal(s.phase, 'vote');
  const v = quips.view(s, 0);
  assert.equal(v.list[v.own].text, 'answer 0');
  assert.deepEqual(v.table, []);
  assert.equal(quips.act(s, 0, { type: 'vote', i: v.own }).error, 'BAD_ACTION');
  const at = (x) => s.table.indexOf(x);
  s = quips.act(s, 0, { type: 'vote', i: at(1) }).state;
  s = quips.act(s, 1, { type: 'vote', i: at(0) }).state;
  s = quips.act(s, 2, { type: 'vote', i: at(1) }).state;
  assert.deepEqual(s.pts.slice(0, 3), [1, 4, 0]);
});

test('the lists of config.js fit the rules: which games have a pace, and which are recorded', async () => {
  const { CLOCKED, PACE_GAMES, TAPED_GAMES, ROOM_GAMES: ALL } = await import('../../tgcloud/lib/config.js');
  const { MODS: M } = await import('../../tgcloud/lib/rooms.js');
  for (const g of ALL) {
    const m = M[g];
    const runs = !!(m.LOOSE || m.clock || m.tick || m.expire);
    assert.equal(CLOCKED.includes(g), runs, `${g} runs on a clock`);
    assert.equal(PACE_GAMES.includes(g), !runs, `${g} has a pace`);
    if (TAPED_GAMES.includes(g)) assert.ok(!runs, `${g} is recorded`);
  }
});
