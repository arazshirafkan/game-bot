// The taps of test/games-ui.mjs: PLAY[game] makes at least one move by hand on that game's board.
import { freePairs } from '../tgcloud/lib/games/arcade.js';
import { MILL_AT } from '../tgcloud/lib/games/boards.js';
let count = 0;
/* A room id the app accepts (12 letters and digits); opening its link creates the room. */
export const createRoomFor = (game) => `${game.replace(/[^a-z0-9]/gi, '')}UiGameRoom${count++}`.padEnd(12, 'x').slice(-12);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* Waits until it is this player's move and the board has finished showing the others' moves. */
async function myMove(c, ready, ms = 30000) {
  await wait(450); /* the page has shown the answer to the last move */
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const r = await c.room();
    if (r.status !== 'playing') return null;
    if (c.due(r) && (!ready || (await c.p.locator(ready).count()))) return r;
    await wait(150);
  }
  throw new Error(`no turn within ${ms} ms (waiting for ${ready})`);
}
/* Runs `act`, then checks that the room moved on: the tap was a move. */
async function made(c, name, act) {
  const before = (await c.room()).ver;
  await act();
  for (let i = 0; i < 40; i += 1) {
    if ((await c.room()).ver > before) { c.tapped.push(name); return; }
    await wait(100);
  }
  throw new Error(`tapping "${name}" made no move`);
}
const primary = '.acts .btn.primary:not([disabled])';
const card = (c, i) => c.p.locator('.hand .pcard').nth(i);
/* Taps the card `code` in the hand: found by its corner text. */
const RANK = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J' };
const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
const find = (c, code, spanish) => c.p.locator('.hand .pcard').filter({ hasText: spanish ? code.slice(1) : `${RANK[code.slice(1)] || code.slice(1)}${SUIT[code[0]]}` }).first();
const tap = async (c, code) => find(c, code).click({ position: { x: 8, y: 12 } });
const trick = async (c, n = 2) => {
  for (let k = 0; k < n; k += 1) {
    const r = await myMove(c, '.your-turn');
    if (!r) return;
    const { card: x } = c.mod.auto(r.state, c.seat, Math.random);
    await tap(c, x);
    await made(c, `play ${x}`, () => tap(c, x));
  }
};
const choose = async (c, cards, name) => {
  for (const x of cards) await tap(c, x);
  await made(c, name, () => c.p.click(primary));
};

/* The middle of a spot on the picture, in parts of its width and height. */
const spot = async (c, x, y) => { const b = await c.p.locator('.scene').boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; };
/* Aims by touching the picture, then shoots with the button. */
const aimed = (x, y) => async (c) => {
  for (let k = 0; k < 2; k += 1) {
    if (!(await myMove(c, '.scene.live'))) return;
    const place = c.p.locator('.acts.row > .btn'); /* pool: the white ball in hand */
    if (!(await c.p.locator('.trigger').count())) await place.click();
    await c.p.mouse.click(...(await spot(c, x, y)));
    await wait(150);
    if (!k) await c.shot('1b-aim');
    await made(c, 'shoot', () => c.p.locator('.trigger .btn.primary').click());
    await wait(500);
    if (!k) await c.shot('1c-rolling');
  }
};
/* Holds the finger, waits for the hand to steady, lets go. */
const held = (x, y) => async (c) => {
  for (let k = 0; k < 2; k += 1) {
    if (!(await myMove(c, '.scene.live'))) return;
    await c.p.mouse.move(...(await spot(c, x, y)));
    await c.p.mouse.down();
    await wait(700);
    if (!k) await c.shot('1b-hold');
    await made(c, 'throw', () => c.p.mouse.up());
    await wait(600);
    if (!k) await c.shot('1c-thrown');
  }
};
/* Pulls the ball back like a sling and lets go. */
const pulled = (dy) => async (c) => {
  for (let k = 0; k < 2; k += 1) {
    if (!(await myMove(c, '.scene.live'))) return;
    const [x, y] = await spot(c, 0.5, 0.55);
    await c.p.mouse.move(x, y);
    await c.p.mouse.down();
    await c.p.mouse.move(x, y + dy, { steps: 6 });
    await wait(150);
    if (!k) await c.shot('1b-pull');
    await made(c, 'throw', () => c.p.mouse.up());
    await wait(500);
    if (!k) await c.shot('1c-flying');
  }
};

export const PLAY = {
  async hearts(c) {
    let r = await myMove(c, '.acts .btn');
    await choose(c, r.state.hands[c.seat].slice(0, 3), 'pass');
    await trick(c);
  },
  async spades(c) {
    await myMove(c, '.bid-grid');
    await c.shot('1b-bid');
    await made(c, 'bid', () => c.p.locator('.bid-grid button').nth(3).click());
    await trick(c);
  },
  async shelem(c) {
    let r = await myMove(c, '.acts .btn');
    await c.shot('1b-bid');
    if (r.state.phase === 'bid') await made(c, 'bid', () => c.p.click(r.state.bid < 160 ? primary : '.acts .btn.secondary'));
    r = await myMove(c);
    if (r.state.phase === 'bid') await made(c, 'pass', () => c.p.click('.acts .btn.secondary'));
    for (r = await myMove(c); r.state.phase === 'bid'; r = await myMove(c)) await made(c, 'pass', () => c.p.click('.acts .btn.secondary'));
    if (r.state.phase === 'floor') {
      await c.p.waitForSelector('.acts .btn');
      await choose(c, c.mod.auto(r.state, c.seat).cards, 'bury');
    }
    await trick(c, 2);
  },
  async big2(c) {
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.acts .btn');
      if (!r) return;
      const a = c.mod.auto(r.state, c.seat, Math.random);
      if (a.type === 'pass') await made(c, 'pass', () => c.p.click('.acts .btn.secondary'));
      else await choose(c, a.cards, 'play');
    }
  },
  async bluff(c) {
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.acts .btn');
      if (!r) return;
      await tap(c, r.state.hands[c.seat][0]);
      await made(c, 'lay', () => c.p.click(primary));
    }
  },
  async maid(c) {
    await myMove(c, '.maid-fan.can');
    await made(c, 'draw', () => c.p.locator('.maid-fan .pcard').last().click());
  },
  async fish(c) {
    const r = await myMove(c, '.acts .btn');
    await tap(c, r.state.hands[c.seat][0]);
    if (r.state.active.length > 2) await c.p.locator('.ludo-player').nth(1).click();
    await made(c, 'ask', () => c.p.click(primary));
  },
  async gin(c) {
    await myMove(c, '.hf-stock.can');
    await made(c, 'draw', () => c.p.click('.hf-stock', { force: true }));
    await c.p.waitForSelector('.acts .btn');
    await card(c, 10).click();
    await made(c, 'discard', () => c.p.locator('.acts .btn').first().click());
  },
  async pasur(c) {
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.your-turn');
      await tap(c, r.state.hands[c.seat][0]);
      await wait(200);
      if (!k) await c.shot('1b-chosen');
      await made(c, 'play', () => c.p.click(primary));
    }
  },
  async crib(c) {
    let r = await myMove(c, '.acts .btn');
    await choose(c, r.state.hands[c.seat].slice(0, 2), 'crib');
    r = await myMove(c, '.hand.live');
    const { card: x } = c.mod.auto(r.state, c.seat);
    await tap(c, x);
    await made(c, 'count', () => tap(c, x));
  },
  async truco(c) {
    let r = await myMove(c, '.acts .btn');
    if (r.state.ask) {
      await made(c, 'yes', () => c.p.click(primary));
      r = await myMove(c, '.hand.live');
    }
    await card(c, 0).click();
    await made(c, 'play', () => card(c, 0).click());
  },
  async poker(c) {
    await myMove(c, primary);
    await made(c, 'raise', () => c.p.click(primary));
    if (await myMove(c, '.acts .btn')) await made(c, 'call', () => c.p.locator('.acts .btn:not(.primary)').last().click());
  },
  async durak(c) {
    for (let k = 0; k < 3; k += 1) {
      const r = await myMove(c, '.your-turn');
      if (!r) return;
      const a = c.mod.auto(r.state, c.seat, Math.random);
      if (['pass', 'take'].includes(a.type)) await made(c, a.type, () => c.p.click('.acts .btn.secondary'));
      else await choose(c, a.cards || [a.card], a.type);
    }
  },
  async president(c) {
    for (let k = 0; k < 3; k += 1) {
      const r = await myMove(c, '.acts .btn');
      if (!r) return;
      const a = c.mod.auto(r.state, c.seat, Math.random);
      if (a.type === 'pass') await made(c, 'pass', () => c.p.click('.acts .btn.secondary'));
      else await choose(c, a.cards.slice(0, 1), 'play'); /* one tap picks the whole set */
    }
  },
  async sevens(c) {
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.your-turn');
      if (!r) return;
      await choose(c, [c.mod.auto(r.state, c.seat).card], 'play');
    }
  },
  async blackjack(c) {
    await myMove(c, '.poker-raise');
    await c.p.locator('.poker-raise .step').last().click();
    await made(c, 'stake', () => c.p.click(primary));
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, primary);
      if (!r || r.state.phase !== 'play') return;
      await c.shot('1b-cards');
      await made(c, 'card', () => c.p.click(primary));
    }
  },
  async predict(c) {
    await myMove(c, '.bid-grid');
    await c.shot('1b-bid');
    await made(c, 'bid', () => c.p.locator('.bid-grid button:not([disabled])').nth(1).click());
    await trick(c);
  },
  async scat(c) {
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.hf-stock.can');
      if (!r) return;
      await made(c, 'draw', () => c.p.click('.hf-stock', { force: true }));
      await c.p.waitForSelector('.acts .btn.primary');
      await card(c, 3).click();
      await made(c, 'throw', () => c.p.click(primary));
    }
  },
  pool: aimed(0.45, 0.3),
  carrom: aimed(0.5, 0.5),
  slide: aimed(0.5, 0.25),
  bowling: aimed(0.52, 0.3),
  golf: aimed(0.5, 0.3),
  darts: held(0.5, 0.45),
  archery: held(0.5, 0.63),
  hoops: pulled(70),
  cups: pulled(75),
  skee: pulled(60),
  async penalty(c) {
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.cloth-penalty.live, .dive');
      if (!r) return;
      await wait(300);
      if (r.state.shooter === c.seat) {
        await c.p.mouse.move(...(await spot(c, 0.7, 0.5)));
        await c.p.mouse.down();
        await wait(700);
        await c.shot('1b-shoot');
        await made(c, 'kick', () => c.p.mouse.up());
      } else {
        await c.p.locator('.dive').nth(3).click();
        await c.shot('1c-save');
        await made(c, 'dive', () => c.p.click(primary));
      }
    }
  },
  tanks: aimed(0.5, 0.2),
  async arena(c) {
    await myMove(c, '.arena-acts');
    await c.p.locator('.arena > .step').nth(1).click();
    await c.p.locator('.arena-acts button').nth(1).click();
    await c.shot('1b-plan');
    await made(c, 'plan', () => c.p.click(primary));
    await wait(750);
    await c.shot('1c-fight');
    if (!(await myMove(c, '.arena-acts'))) return;
    await c.p.locator('.arena-acts button').nth(5).click();
    await made(c, 'charge', () => c.p.click(primary));
  },
  async letters(c) {
    const r = await myMove(c, '.rack');
    const a = c.mod.auto(r.state, c.seat, Math.random);
    if (a.type === 'play') {
      for (const [cell, l] of a.tiles) {
        await c.p.locator('.rack .tile').filter({ hasText: new RegExp(`^${l}`, 'i') }).first().click();
        await c.p.locator(`.letters [data-c="${cell}"]`).click();
      }
      await c.shot('1b-laid');
      await made(c, 'play', () => c.p.click(primary));
    }
    if (!(await myMove(c, '.rack'))) return;
    await c.p.locator('.acts .btn').first().click();
    await c.p.locator('.rack .tile').nth(0).click();
    await c.p.locator('.rack .tile').nth(2).click();
    await made(c, 'swap', () => c.p.click(primary));
  },
  async wordhunt(c) {
    const r = await myMove(c, '.hunt');
    const words = c.mod.auto(r.state, c.seat, () => 0.01).words;
    const { trace } = await import('../tgcloud/lib/games/wordplay.js');
    const mid = async (i) => { const b = await c.p.locator('.hunt > span').nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    /* by sliding */
    let path = trace(r.state.grid, words[0]);
    await made(c, `slide ${words[0]}`, async () => {
      await c.p.mouse.move(...(await mid(path[0])));
      await c.p.mouse.down();
      for (const i of path.slice(1)) await c.p.mouse.move(...(await mid(i)), { steps: 4 });
      await c.shot('1b-slide');
      await c.p.mouse.up();
    });
    /* by tapping */
    path = trace(r.state.grid, words[1]);
    await made(c, `tap ${words[1]}`, async () => { for (const i of path.concat(path.slice(-1))) { await c.p.mouse.click(...(await mid(i))); await wait(60); } });
    await c.shot('1c-found');
    await made(c, 'done', () => c.p.locator('.acts .btn').click());
    await wait(500);
    await c.shot('1d-round');
  },
  async go(c) {
    for (const [x, y] of [[0.5, 0.5], [0.3, 0.3]]) {
      if (!(await myMove(c, '.scene.live'))) return;
      const free = (await c.room()).state.board;
      let cell = Math.round(y * 10 - 1) * 9 + Math.round(x * 10 - 1);
      while (free[cell] !== '.') cell += 1;
      await c.p.mouse.click(...(await spot(c, ((cell % 9) + 1) / 10, (Math.floor(cell / 9) + 1) / 10)));
      await made(c, 'put', () => c.p.click(primary));
    }
  },
  async mill(c) {
    for (let k = 0; k < 3; k += 1) {
      const r = await myMove(c, '.scene.live');
      if (!r) return;
      const a = c.mod.auto(r.state, c.seat, Math.random);
      for (const i of [a.from, a.to, a.at].filter((x) => Number.isInteger(x))) {
        const go = async () => { const [x, y] = MILL_AT[i]; await c.p.mouse.click(...(await spot(c, (11 + x * 13) / 100, (11 + y * 13) / 100))); };
        if (i === a.from) await go(); else await made(c, a.type, go);
      }
    }
  },
  async walls(c) {
    for (let k = 0; k < 3; k += 1) {
      const r = await myMove(c, '.scene.live');
      if (!r) return;
      if (k === 1) {
        await c.p.locator('.walls-acts .step').nth(1).click();
        await c.p.mouse.click(...(await spot(c, 0.25, 0.45)));
        await c.p.waitForSelector('.walls-try');
        await c.shot('1b-wall');
        await made(c, 'wall', () => c.p.click(primary));
      } else await made(c, 'step', async () => { const b = await c.p.locator('.walls-step').first().boundingBox(); await c.p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); });
    }
  },
  async snakes(c) {
    for (let k = 0; k < 3; k += 1) {
      if (!(await myMove(c, '.snakes-roll .btn.primary'))) return;
      await made(c, 'roll', () => c.p.click('.snakes-roll .btn.primary'));
      await wait(700);
      if (k === 1) await c.shot('1b-walking');
    }
  },
  async polys(c) {
    await myMove(c, '.pieces');
    await c.p.locator('.pieces button:not(:disabled)').nth(3).click();
    await c.p.locator('.step').nth(0).click();
    await c.p.locator('.step').nth(1).click();
    await c.p.mouse.click(...(await spot(c, 0.5, 0.5)));
    await c.p.locator('.step').nth(2).click();
    await c.shot('1b-piece');
    await made(c, 'lay', () => c.p.click(primary));
  },
  async estate(c) {
    for (let k = 0; k < 2; k += 1) {
      if (!(await myMove(c, '.town-mid .btn'))) return;
      if (await c.p.locator('.deed').count()) { await c.shot('1c-offer'); await made(c, 'yes', () => c.p.locator('.deed .btn').last().click()); } else await made(c, 'roll', () => c.p.locator('.town-mid .btn').click());
    }
    await c.p.locator('.plot').nth(1).click();
    await c.shot('1b-card');
    await c.p.locator('.plot').nth(1).click();
  },
  async realm(c) {
    /* where its number stands: the middle of a winding region can be another one */
    const region = async (r) => { await wait(250); const b = await c.p.locator('.troops').nth(r).boundingBox(); await c.p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
    let r = await myMove(c, '.region.can');
    const { at } = c.mod.auto(r.state, c.seat, Math.random);
    await c.p.locator('.acts .btn').last().click();
    await made(c, 'place', () => region(at));
    r = await myMove(c, '.acts .btn');
    let a = c.mod.auto(r.state, c.seat, () => 0.1);
    if (a.type === 'attack') {
      await c.p.locator(`.troops`).first().waitFor();
      await region(a.from);
      await c.shot('1b-attack');
      await made(c, 'attack', () => region(a.to));
    }
    if (await myMove(c, '.acts .btn')) await made(c, 'end', () => c.p.click(primary));
  },
  async legion(c) {
    const r = await myMove(c, '.legion');
    const mine = r.state.units.findIndex((u) => u.seat === c.seat && u.k === 'guard');
    await c.p.locator(`.unit[data-u="${mine}"]`).click();
    await wait(150);
    await c.shot('1b-steps');
    await c.p.locator('.legion > .can:not(.unit)').first().click({ force: true });
    await made(c, 'step', () => c.p.click(primary));
  },
  async gems(c) {
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.gems.live');
      if (!r) return;
      const { swaps } = await import('../tgcloud/lib/games/war.js');
      const [a, b] = swaps(Array.from(r.state.board))[0];
      await c.p.locator(`.gems [data-c="${a}"]`).click({ force: true });
      if (!k) await c.shot('1b-chosen');
      await made(c, 'swap', () => c.p.locator(`.gems [data-c="${b}"]`).click({ force: true }));
      await wait(500);
      if (!k) await c.shot('1c-falling');
    }
  },
  async bingo(c) {
    for (let k = 0, end = performance.now() + 45000; k < 3 && performance.now() < end;) {
      const { state: s, status } = await c.room();
      if (status !== 'playing') return;
      const x = s.order.slice(0, s.called).find((q) => { const at = s.cards[c.seat].indexOf(q); return at >= 0 && at !== 12 && !s.marks[c.seat].includes(at); });
      if (x === undefined || !(await c.p.locator(`.bingo [data-n="${x}"]:not(.on)`).count())) { c.later(2); await wait(300); continue; }
      const before = s.marks[c.seat].length;
      await c.p.click(`.bingo [data-n="${x}"]`);
      for (let j = 0; j < 30 && (await c.room()).state.marks[c.seat].length === before; j += 1) await wait(100);
      if ((await c.room()).state.marks[c.seat].length > before) { c.tapped.push(`mark ${x}`); k += 1; }
    }
    await c.shot('1b-marked');
  },
  async trivia(c) {
    for (let k = 0; k < 3; k += 1) {
      const r = await myMove(c, '.quiz-opts button:not([disabled])');
      if (!r) return;
      await made(c, 'answer', () => c.p.locator('.quiz-opts button').nth(k === 1 ? 1 : r.state.q.right).click());
      if (!k) await c.shot('1b-answered');
      for (let j = 0; j < 60 && (await c.room()).state.phase === 'ask'; j += 1) { c.later(1); await wait(200); }
      await wait(1300);
      await c.shot(`1c-shown${k}`);
      c.later(5);
    }
  },
  async blanks(c) {
    for (let k = 0; k < 4; k += 1) {
      const r = await myMove(c, '.gap-hand button:not([disabled])');
      if (!r) return;
      await c.p.locator('.gap-hand button').nth(1).click();
      await wait(150);
      await c.shot(`1b-${r.state.phase}`);
      await made(c, r.state.phase, () => c.p.click(primary));
      await wait(1300);
      await c.shot(`1c-after-${r.state.phase}`);
      if ((await c.room()).state.phase === 'show') c.later(9);
    }
  },
  async island(c) {
    for (let k = 0; k < 4; k += 1) {
      const r = await myMove(c, primary);
      if (!r) return;
      await c.shot(`1b-walk${k}`);
      await made(c, k < 3 ? 'go on' : 'turn back', () => c.p.locator('.acts .btn').nth(k < 3 ? 1 : 0).click());
    }
  },
  async draw(c) {
    const { DRAWN } = await import('../tgcloud/lib/games/content.js');
    let [drew, guessed] = [false, false];
    /* (Date.now() is the test's own clock, which later() moves on) */
    for (const end = performance.now() + 60000; performance.now() < end && !(drew && guessed);) {
      const { state: s, status } = await c.room();
      if (status !== 'playing') return;
      const mine = s.drawer === c.seat;
      if (s.phase === 'pick' && mine && (await c.p.locator('.pad-over .btn').count())) {
        await c.shot('1b-words');
        await made(c, 'choose', () => c.p.locator('.pad-over .btn').first().click());
      } else if (s.phase === 'draw' && mine && !drew && (await c.p.locator('.pad.live').count())) {
        const b = await c.p.locator('.pad').boundingBox();
        const at = (x, y) => [b.x + b.width * x, b.y + b.height * y];
        for (const [j, line] of [[[0.2, 0.7], [0.5, 0.2], [0.8, 0.7], [0.2, 0.7]], [[0.3, 0.8], [0.7, 0.9]]].entries()) {
          if (j) await c.p.click('.pens [data-c="4"]');
          await made(c, 'line', async () => {
            await c.p.mouse.move(...at(...line[0]));
            await c.p.mouse.down();
            for (const q of line.slice(1)) await c.p.mouse.move(...at(...q), { steps: 12 });
            await c.p.mouse.up();
          });
        }
        await wait(400);
        const { state: now } = await c.room();
        if (now.drawer === c.seat && now.lines.length !== 2) throw new Error(`${now.lines.length} lines arrived, not 2`);
        await c.shot('1c-drawing');
        drew = true;
      } else if (s.phase === 'draw' && !mine && !guessed && !s.got.includes(c.seat) && s.lines.length > 2 && (await c.p.locator('.guess input').count())) {
        await c.p.fill('.guess input', 'zzz');
        await made(c, 'wrong guess', () => c.p.press('.guess input', 'Enter'));
        await c.shot('1d-guessing');
        await c.p.fill('.guess input', DRAWN[s.word][0].split('/')[0].toUpperCase());
        await made(c, 'guess', () => c.p.press('.guess input', 'Enter'));
        await wait(500);
        const after = (await c.room()).state;
        if (after.i === s.i && !after.got.includes(c.seat)) throw new Error('the right word was not taken');
        await c.shot('1e-guessed');
        guessed = true;
      } else { if (!mine || drew) c.later(3); await wait(350); }
    }
    if (!drew || !guessed) throw new Error(`drew: ${drew}, guessed: ${guessed}`);
  },
  async wolf(c) {
    for (let k = 0; k < 4; k += 1) {
      const r = await myMove(c, '.secret .acts .btn');
      if (!r || !r.state.alive[c.seat]) return;
      const { phase } = r.state;
      const a = c.mod.auto(r.state, c.seat, Math.random);
      const target = a.seat >= 0 && a.seat !== undefined ? a.seat : r.state.active.find((i) => i !== c.seat && r.state.alive[i]);
      await c.p.click(`.ludo-player[data-seat="${target}"]`);
      await wait(200);
      await c.shot(`1b-${phase}`);
      if (phase === 'day') {
        await made(c, 'say', () => c.p.locator('.tells button').first().click());
        await wait(400);
        await c.shot('1c-said');
      }
      await made(c, phase, () => c.p.click(primary));
    }
  },
  async council(c) {
    for (let k = 0; k < 6; k += 1) {
      const r = await myMove(c, primary.replace(':not([disabled])', ''));
      if (!r) return;
      const { phase } = r.state;
      if (phase === 'team') for (const x of c.mod.auto(r.state, c.seat, Math.random).seats) await c.p.click(`.ludo-player[data-seat="${x}"]`);
      await wait(200);
      await c.shot(`1b-${phase}`);
      await made(c, phase, () => c.p.click(primary));
    }
  },
  nine: aimed(0.45, 0.3),
  cut: aimed(0.45, 0.3),
  async flick(c) {
    await c.p.locator('.forms button').nth(2).click();
    await made(c, 'line-up', () => c.p.click(primary));
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.can-flick');
      if (!r) return;
      const [, x, y] = r.state.balls.find(([id]) => id && (id > 10 ? 1 : 0) === c.seat);
      const at = (px, py) => (c.seat ? spot(c, (76 - px) / 76, (120 - py) / 120) : spot(c, px / 76, py / 120));
      const [dy] = c.seat ? [-22] : [22];
      await c.p.mouse.move(...(await at(x, y)));
      await c.p.mouse.down();
      await c.p.mouse.move(...(await at(x + 3, y + dy)), { steps: 5 });
      await wait(150);
      if (!k) await c.shot('1b-pull');
      await made(c, 'flick', () => c.p.mouse.up());
      await wait(500);
    }
  },
  async baloot(c) {
    let r = await myMove(c, '.acts .btn');
    await c.shot('1b-bid');
    await made(c, 'bid', () => c.p.click('.acts .btn:not(.secondary)'));
    await trick(c);
  },
  async quartet(c) {
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.kb');
      if (!r) return;
      const { word } = c.mod.auto(r.state, c.seat, Math.random);
      for (const x of word) await c.p.locator('.kb .key', { hasText: new RegExp(`^${x}$`, 'i') }).first().click();
      if (!k) await c.shot('1b-typed');
      await made(c, `guess ${word}`, () => c.p.click('.key.enter'));
    }
  },
  async quips(c) {
    await c.p.fill('.wit textarea', 'A very large cheese <b>');
    await c.shot('1b-write');
    await made(c, 'write', () => c.p.click('.wit .btn'));
    await myMove(c, '.wits button:not([disabled])');
    await c.shot('1c-vote');
    await made(c, 'vote', () => c.p.locator('.wits button:not([disabled])').first().click());
    await wait(1500);
    await c.shot('1d-votes');
  },
  async pairs(c) {
    for (let k = 0; k < 4; k += 1) {
      const { state } = await c.room();
      const [[a, b]] = freePairs(state.g[c.seat].t);
      await c.p.click(`.pile-tile[data-p="${a}"]`);
      await made(c, 'pair', () => c.p.click(`.pile-tile[data-p="${b}"]`));
    }
    await c.p.click('.race-top .chip.brand');
    await c.shot('1b-hint');
  },
  async clash(c) {
    for (const x of [0.3, 0.7, 0.5]) {
      const b = await c.p.locator('.bubbles').boundingBox();
      await made(c, 'shoot', () => c.p.mouse.click(b.x + b.width * x, b.y + b.height * 0.3));
      await wait(700);
    }
  },
  async stacks(c) {
    for (let k = 0; k < 3; k += 1) {
      await c.p.locator('.pad-keys .step').nth(k).click();
      await made(c, 'drop', () => c.p.click('.pad-keys .btn'));
      await wait(900);
    }
  },
  async bounce(c) {
    await made(c, 'jump', async () => { for (let k = 0; k < 7; k += 1) { await c.p.click('.bounce-field'); await wait(260); } });
    await c.shot('1b-jump');
  },
  async march(c) {
    for (let k = 0; k < 2; k += 1) {
      for (let i = 0; i < 60; i += 1) { c.later(1); await wait(120); if (await c.p.locator('.march-cards button').nth(k).evaluate((e) => !e.classList.contains('dim'))) break; }
      await c.p.locator('.march-cards button').nth(k).click();
      await made(c, 'send', () => c.p.locator(`.march-field g[data-lane="${k + 1}"] rect`).click());
      await wait(700);
      await c.shot(`1b-sent${k}`);
    }
  },
  async quest(c) {
    await made(c, 'hero', () => c.p.click('[data-hero="mage"]'));
    for (let k = 0; k < 3; k += 1) {
      const r = await myMove(c, k ? '.quest-acts .btn, [data-way]' : '.quest-acts .btn');
      if (!r) return;
      if (r.state.phase === 'way') { await c.shot('1c-way'); await made(c, 'way', () => c.p.locator('[data-way]').nth(1).click()); } else await made(c, 'fight', () => c.p.locator('.quest-acts .btn').nth(k === 1 ? 1 : 0).click());
      await wait(700);
      await c.shot(`1b-fight${k}`);
    }
  },
  async five(c) {
    for (let k = 0; k < 2; k += 1) {
      const r = await myMove(c, '.scene.live');
      if (!r) return;
      const at = c.mod.auto(r.state, c.seat, Math.random).at;
      await c.p.mouse.click(...(await spot(c, ((at % 13) + 1) / 14, (Math.floor(at / 13) + 1) / 14)));
      await wait(200);
      if (!k) await c.shot('1b-choose');
      await made(c, 'put', () => c.p.click(primary));
    }
  },
  async flood(c) {
    for (let k = 0; k < 3; k += 1) {
      const r = await myMove(c, '.dabs button:not([disabled])');
      if (!r) return;
      await made(c, 'spill', () => c.p.locator('.dabs button:not([disabled])').first().click());
    }
    await c.shot('1b-spilled');
  },
  async oddword(c) {
    await c.p.fill('.guess input', 'well <i>hmm</i>');
    await c.shot('1b-clue');
    await made(c, 'clue', () => c.p.click('.guess button'));
    await myMove(c, '.odd-list button:not([disabled])');
    await c.p.locator('.odd-list button:not([disabled])').first().click();
    await c.shot('1c-vote');
    await made(c, 'vote', () => c.p.click(primary));
    await wait(1200);
    await c.shot('1d-after');
  },
  async bac(c) {
    const { state } = await c.room();
    const letter = state.letters[state.round];
    for (const k of ['name', 'city', 'country', 'animal', 'food', 'thing']) await c.p.fill(`.bac-form input[data-k="${k}"]`, `${letter}${k === 'food' ? 'zq' : 'qz'}<b>`);
    await c.shot('1b-filled');
    await made(c, 'stop', () => c.p.click('.bac-form .btn'));
    for (let i = 0; i < 40 && !(await c.p.locator('.bac-table').count()); i += 1) { c.later(1); await wait(250); }
    await c.p.waitForSelector('.bac-table');
    await c.shot('1c-check');
    if ((await c.room()).state.phase === 'check') await made(c, 'ready', () => c.p.click(primary));
    await wait(800);
    await c.shot('1d-points');
  },
  async relay(c) {
    await c.p.click('.btn:has-text("💡")');
    await made(c, 'say', () => c.p.click('.wit .btn'));
    await myMove(c, '.pad.live');
    const b = await c.p.locator('.pad.live').boundingBox();
    for (const [i, line] of [[[0.2, 0.3], [0.5, 0.1], [0.8, 0.3], [0.8, 0.8], [0.2, 0.8], [0.2, 0.3]], [[0.4, 0.8], [0.4, 0.5], [0.6, 0.5], [0.6, 0.8]]].entries()) {
      await c.p.locator('.pens [data-c]').nth(i * 3 + 1).click();
      await c.p.mouse.move(b.x + b.width * line[0][0], b.y + b.height * line[0][1]);
      await c.p.mouse.down();
      for (const [x, y] of line) await c.p.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 6 });
      await c.p.mouse.up();
    }
    await c.shot('1b-drawn');
    await made(c, 'draw', () => c.p.click(primary));
    await myMove(c, '.wit textarea');
    await c.p.fill('.wit textarea', 'Something <b>round</b>');
    await c.shot('1c-see');
    await made(c, 'see', () => c.p.click('.wit .btn'));
    await myMove(c, '.pad.live, .album');
    if (await c.p.locator('.pad.live').count()) {
      const q = await c.p.locator('.pad.live').boundingBox();
      await c.p.mouse.move(q.x + 40, q.y + 40);
      await c.p.mouse.down();
      await c.p.mouse.move(q.x + 120, q.y + 130, { steps: 8 });
      await c.p.mouse.up();
      await made(c, 'draw again', () => c.p.click(primary));
    }
    await c.p.waitForSelector('.album');
    await c.shot('1d-album');
    await made(c, 'heart', () => c.p.locator('.heart:not([disabled])').first().click());
  },
};
