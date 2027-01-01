// The rules of the arcade, the newer cue games, flick football, Baloot, the word quartet and quick wits that are
// easy to get wrong (games4.test.mjs plays each of them through with its bots).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import * as arcade from '../../tgcloud/lib/games/arcade.js';
import { five, flood, LN, shutOut, SP, spilled } from '../../tgcloud/lib/games/boards.js';
import { KINDS, known, PAIRS } from '../../tgcloud/lib/games/content.js';
import { relay, SHEET_INK } from '../../tgcloud/lib/games/draw.js';
import { bac, lettersOf, quips, startsWith } from '../../tgcloud/lib/games/party.js';
import { oddword } from '../../tgcloud/lib/games/secret.js';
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

test('five in a row: five win in each direction, a taken point is refused, the bot closes an open four', () => {
  for (const step of [1, LN, LN + 1, LN - 1]) {
    let s = five.create({}, seeded(1));
    const [a, b] = [s.turn, 1 - s.turn];
    for (let k = 0; k < 5; k += 1) {
      s = five.act(s, a, { type: 'put', at: 4 * LN + 6 + k * step }).state;
      if (k < 4) { assert.equal(s.w, null); s = five.act(s, b, { type: 'put', at: 12 * LN + k * 2 }).state; }
    }
    assert.deepEqual(s.w, [a]);
    assert.equal(s.line.length, 5);
  }
  let s = five.create({}, seeded(2));
  const [a, b] = [s.turn, 1 - s.turn];
  for (const [x, y] of [[80, 0], [81, 2], [82, 79]]) { s = five.act(s, a, { type: 'put', at: x }).state; s = five.act(s, b, { type: 'put', at: y }).state; }
  assert.equal(five.act(s, a, { type: 'put', at: 80 }).error, 'ILLEGAL_MOVE');
  s = five.act(s, a, { type: 'put', at: 83 }).state;
  assert.equal(five.auto(s, b, seeded(3)).at, 84);
  /* no line goes over the edge of the board */
  s.board = '.'.repeat(LN * LN).split('').map((c, i) => (i >= 10 && i < 14 ? String(b) : c)).join('');
  assert.deepEqual(five.act(s, b, { type: 'put', at: 14 }).state.w, null);
});

test('colour spill: the area grows by everything of that colour, taken colours are refused, more than half wins', () => {
  for (let k = 0; k < 40; k += 1) {
    const rng = seeded(k);
    let s = flood.create({}, rng);
    assert.notEqual(...shutOut(s));
    for (let i = 0; !s.w; i += 1) {
      assert.ok(i < 120);
      assert.equal(flood.act(s, s.turn, { type: 'spill', c: shutOut(s)[i % 2] }).error, 'COLOUR_TAKEN');
      const a = flood.auto(s, s.turn, rng);
      const won = spilled(s, s.turn, a.c);
      const next = flood.act(s, s.turn, a).state;
      assert.equal(next.pts[s.turn], s.pts[s.turn] + won.length);
      for (const x of [0, 1]) assert.equal(next.owner.filter((o) => o === x).length, next.pts[x]);
      s = next;
    }
    assert.ok(Math.max(...s.pts) * 2 > SP.W * SP.H || s.idle || s.pts[0] === s.pts[1]);
  }
});

test('the odd word: clues without the word, all shown together, who is voted out decides', () => {
  for (const row of PAIRS) for (const x of row) { assert.equal(x.words.length, 2); assert.equal(x.clues.length, 8); assert.ok(x.clues.every((c) => c && c.length <= 30)); }
  let s = oddword.create({ seats: [0, 1, 2, 3] }, seeded(4));
  const own = oddword.view(s, 0).words;
  assert.equal(own.length, 4);
  for (const w of own) assert.equal(oddword.act(s, 0, { type: 'clue', text: `my ${w}!` }).error, 'SAYS_WORD');
  s = oddword.act(s, 0, { type: 'clue', text: 'hmm' }).state;
  assert.equal(JSON.stringify(oddword.view(s, 1)).includes('hmm'), false);
  for (const i of [1, 2, 3]) s = oddword.act(s, i, oddword.auto(s, i, seeded(i)), seeded(1)).state;
  assert.equal(s.phase, 'vote');
  assert.deepEqual(oddword.view(s, 1).clues[0], ['hmm']);
  let t = s;
  for (const i of [0, 1, 2, 3]) t = oddword.act(t, i, { type: 'vote', seat: i === s.odd ? (i + 1) % 4 : s.odd }).state;
  assert.deepEqual(t.w, [0, 1, 2, 3].filter((i) => i !== s.odd));
  assert.equal(oddword.view(t, 0).both.length, 2);
  /* two rounds of wrong votes leave two: the odd one has won */
  for (let r = 0; r < 2; r += 1) {
    const live = [0, 1, 2, 3].filter((i) => s.alive[i]);
    const wrong = live.find((i) => i !== s.odd);
    if (s.phase === 'say') for (const i of live) s = oddword.act(s, i, { type: 'clue', text: 'so' }).state;
    for (const i of live) s = oddword.act(s, i, { type: 'vote', seat: i === wrong ? -1 : wrong }).state;
  }
  assert.deepEqual(s.w, [s.odd]);
});

test('name, city, animal: letters with enough words, points, refusing an answer', () => {
  for (const lang of ['en', 'fr', 'ru', 'fa']) {
    assert.ok(lettersOf(lang).length >= 15, lang);
    for (const k of KINDS) for (const w of known(lang, k)) assert.ok(w && w.length > 1 && w.length <= 24, `${lang} ${k} ${w}`);
  }
  let s = bac.create({ seats: [0, 1, 2], lang: 'en' }, seeded(1));
  s.letters[0] = 'b';
  assert.ok(startsWith('The Bag', 'b') && !startsWith('ab', 'b') && startsWith('La Paz', 'l') && startsWith('La Paz', 'p'));
  assert.equal(bac.act(s, 0, { type: 'stop', list: ['Ben', '', '', '', '', ''] }).error, 'NOT_FULL');
  s = bac.act(s, 1, { type: 'write', list: ['ben', 'Blah', '', 'cat', '', ''] }).state;
  s = bac.act(s, 2, { type: 'write', list: ['Brian', 'Boston', '', '', '', ''] }).state;
  assert.equal(bac.view(s, 0).list[1], 3);
  s = bac.act(s, 0, { type: 'stop', list: ['Ben', 'Boston', 'Brazil', 'bear', 'Bzz', 'bag'] }).state;
  assert.equal(s.phase, 'last');
  s = bac.expire(s, seeded(1));
  assert.deepEqual([s.phase, s.state[1][1], s.state[1][3], s.state[0][4]], ['check', 'ask', 'bad', 'ask']);
  assert.equal(bac.act(s, 1, { type: 'no', seat: 0, k: 0 }).error, 'BAD_ACTION', 'a known name can\'t be refused');
  s = bac.act(s, 1, { type: 'no', seat: 0, k: 4 }).state; /* one of two: not enough */
  for (const i of [0, 2]) s = bac.act(s, i, { type: 'no', seat: 1, k: 1 }).state;
  for (const i of [0, 1, 2]) s = bac.act(s, i, { type: 'ready' }).state;
  assert.equal(s.phase, 'show');
  assert.deepEqual(s.add, [[5, 5, 15, 15, 15, 15], [5, 0, 0, 0, 0, 0], [10, 5, 0, 0, 0, 0], null, null, null, null, null]);
});

test('a class has its look in one style sheet: another game\'s class of the same name once made the draughtsmen tiny', () => {
  const dir = new URL('../../app/styles/', import.meta.url);
  const at = {};
  for (const f of fs.readdirSync(dir)) {
    const css = fs.readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/(^|[;\s])(width|height|display|padding|background|aspect-ratio|inset)\s*:/.test(m[2])) continue;
      for (const s of m[1].split(',').map((x) => x.trim())) if (/^\.[\w-]+$/.test(s)) (at[s] ||= new Set()).add(f);
    }
  }
  assert.deepEqual(Object.entries(at).filter(([, f]) => f.size > 1).map(([c, f]) => `${c}: ${[...f]}`), []);
});

test('the drawing relay: each step goes to the next one, only the last step is seen, hearts decide', () => {
  let s = relay.create({ seats: [0, 1, 2] }, seeded(1));
  for (const i of [0, 1, 2]) s = relay.act(s, i, { type: 'say', text: `idea ${i}` }).state;
  assert.equal(s.phase, 'draw');
  assert.equal(relay.view(s, 1).before.text, 'idea 0');
  assert.equal(relay.view(s, 0).before.text, 'idea 2');
  assert.equal(JSON.stringify(relay.view(s, 1)).includes('idea 1'), false);
  const long = Array.from({ length: 20 }, () => ({ c: 0, w: 1, p: 'AA'.repeat(SHEET_INK / 30) }));
  assert.equal(relay.act(s, 0, { type: 'draw', lines: long }).error, 'NO_MORE_INK');
  assert.equal(relay.act(s, 0, { type: 'draw', lines: [{ c: 0, w: 1, p: '<b>x' }] }).error, 'BAD_ACTION');
  for (const i of [0, 1]) s = relay.act(s, i, { type: 'draw', lines: [{ c: i, w: 1, p: 'AABB' }] }).state;
  s = relay.expire(s, seeded(2)); /* the third is late */
  assert.equal(relay.view(s, 2).before.lines[0].c, 1);
  for (const i of [0, 1, 2]) s = relay.act(s, i, { type: 'say', text: 'seen' }).state;
  assert.equal(s.phase, 'show');
  for (const c of s.chains) assert.equal(new Set(c.map((x) => x.by)).size, 3);
  assert.equal(relay.act(s, 0, { type: 'heart', c: 0, k: 0 }).error, 'BAD_ACTION', 'not for oneself');
  s = relay.act(s, 1, { type: 'heart', c: 0, k: 0 }).state;
  s = relay.act(s, 2, { type: 'heart', c: 0, k: 0 }).state;
  s = relay.act(s, 0, { type: 'heart', c: 1, k: 0 }).state;
  assert.deepEqual(s.w, [0]);
});
