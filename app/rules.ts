// The rules of the games that can be watched again, loaded when one is (the server keeps the first state and the moves:
// tgcloud/lib/rooms.js). Playing them again here gives every state in between.
import { seeded } from '../tgcloud/lib/games/util.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Tape = { first: any; acts: [number, any, number?][] };
type Rules = { act: (s: any, seat: number, a: any, rng: () => number, sec: number) => any; view: (s: any, seat: number) => any };
const aim = () => import('../tgcloud/lib/games/aim.js');
const boards = () => import('../tgcloud/lib/games/boards.js');
const duels = () => import('../tgcloud/lib/games/duels.js');
const lanes = () => import('../tgcloud/lib/games/lanes.js');
const ludo = () => import('../tgcloud/lib/games/ludo.js');
const pool = () => import('../tgcloud/lib/games/pool.js');
const war = () => import('../tgcloud/lib/games/war.js');
const WHERE: Record<string, () => Promise<any>> = {
  bg: () => import('../tgcloud/lib/games/backgammon.js'), chess: () => import('../tgcloud/lib/games/chess.js'), checkers: () => import('../tgcloud/lib/games/checkers.js'),
  reversi: () => import('../tgcloud/lib/games/reversi.js'), yacht: () => import('../tgcloud/lib/games/yacht.js'), ludo, snakes: ludo,
  four: duels, mancala: duels, dots: duels, ttt: duels, mill: boards, walls: boards, polys: boards, go: boards, five: boards, flood: boards,
  pool, nine: pool, cut: pool, carrom: pool, slide: pool, darts: aim, hoops: aim, archery: aim, cups: aim, skee: aim, bowling: lanes, golf: lanes,
  tanks: () => import('../tgcloud/lib/games/tanks.js'), estate: () => import('../tgcloud/lib/games/estate.js'), realm: war, gems: war, legion: war,
};

/* Every state of a recorded game, as `seat` saw it, and who moved to get there. */
export async function statesOf(game: string, tape: Tape, seat: number): Promise<{ states: any[]; by: number[] }> {
  const m = await WHERE[game]();
  const rules: Rules = m[game] || m;
  let s = tape.first;
  const states = [rules.view(s, seat)];
  for (const [who, action, seed] of tape.acts) {
    const r = rules.act(s, who, action, seeded(seed || 0), 0);
    if (r.error) break; /* the rules have changed since: as far as it goes */
    s = r.state;
    states.push(rules.view(s, seat));
  }
  return { states, by: tape.acts.map((a) => a[0]) };
}
