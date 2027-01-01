/*
 * The solo games' server side.
 * Codeword: the answer never leaves the server until the game ends; each guess is checked against
 * the word lists (lib/words/*) and scored here. Daily: one word per language per UTC day.
 * Fusion and the games of solitaire.js: the server hands out a seed, the Mini App plays, then submits its
 * moves; the server replays them and only the replayed score counts. Too-fast games are refused.
 * (Their runs are kept in fusion_runs and their endpoint is called fusion: Fusion was the first of them.)
 */
import { db } from 'sdk';
import { sql } from 'sdk/db';
import * as cw from './games/codeword.js';
import * as fusion from './games/fusion.js';
import * as solitaire from './games/solitaire.js';
import { BEST_GAMES, CHALLENGE_GAMES, COINS } from './config.js';
import { fail } from './endpoint.js';
import { addCoins, countGame, dayOf, lookOf, shownName } from './social.js';
import { bumpCounter, leaderboard, recordResult } from './store.js';
import * as en from './words/en.js';
import * as fa from './words/fa.js';
import * as fr from './words/fr.js';
import * as ru from './words/ru.js';

const LISTS = { en, fr, ru, fa };
const cache = {};

function words(lang) {
  if (!cache[lang]) {
    const answers = LISTS[lang].ANSWERS.split(' ');
    const all = new Set(answers);
    for (const w of LISTS[lang].GUESSES.split(' ')) all.add(w);
    cache[lang] = { answers, all };
  }
  return cache[lang];
}

/* ---------- Codeword ---------- */

function cwView(row) {
  const guesses = JSON.parse(row.guesses);
  return {
    mode: row.mode, lang: row.lang, day: Number(row.day), status: row.status, guesses, max: cw.MAX_GUESSES,
    answer: row.status === 'play' ? null : row.answer,
    points: row.status === 'won' ? cw.pointsFor(guesses.length) : 0,
  };
}

async function cwRow(userId, lang, mode, day) {
  return db.get(sql`SELECT * FROM codeword WHERE user_id = ${userId} AND lang = ${lang} AND mode = ${mode} AND day = ${day}`);
}

async function cwNew(userId, lang, mode, day, answer, chat, t) {
  await db.run(sql`INSERT INTO codeword (user_id, lang, mode, day, answer, guesses, status, chat, updated_at)
    VALUES (${userId}, ${lang}, ${mode}, ${day}, ${answer}, '[]', 'play', ${chat}, ${t})
    ON CONFLICT(user_id, lang, mode, day) DO UPDATE SET answer = excluded.answer, guesses = '[]', status = 'play', chat = excluded.chat, updated_at = excluded.updated_at`);
  return cwRow(userId, lang, mode, day);
}

/* input: { action: state | new | guess, mode: daily | free, lang, word } */
export async function codeword(input, env) {
  const lang = cw.LANGS.includes(input.lang) ? input.lang : env.user.lang;
  const mode = input.mode === 'free' ? 'free' : 'daily';
  const userId = env.user.user_id;
  const day = mode === 'daily' ? cw.dayKey(env.now * 1000) : 0;
  const list = words(lang);
  let row = await cwRow(userId, lang, mode, day);
  if (!row && mode === 'daily') {
    row = await cwNew(userId, lang, mode, day, list.answers[cw.dailyIndex(day, lang, list.answers.length)], env.chat, env.now);
  }
  if (mode === 'free' && (!row || input.action === 'new')) {
    row = await cwNew(userId, lang, mode, 0, list.answers[Math.floor(Math.random() * list.answers.length)], env.chat, env.now);
  }
  if (input.action !== 'guess') return cwView(row);
  if (row.status !== 'play') throw fail('GAME_OVER');
  const word = cw.normalize(lang, input.word);
  if (!cw.wellFormed(lang, word)) throw fail('BAD_WORD');
  if (!list.all.has(word)) throw fail('NOT_A_WORD');
  const guesses = JSON.parse(row.guesses);
  const s = cw.score(word, row.answer);
  guesses.push({ w: word, exact: s.exact, near: s.near });
  const status = s.exact === cw.LENGTH ? 'won' : (guesses.length >= cw.MAX_GUESSES ? 'lost' : 'play');
  const r = await db.run(sql`UPDATE codeword SET guesses = ${JSON.stringify(guesses)}, status = ${status}, updated_at = ${env.now}
    WHERE id = ${row.id} AND guesses = ${row.guesses}`);
  if (!r.rowsAffected) throw fail('STALE');
  if (status !== 'play') {
    const won = status === 'won';
    await recordResult(userId, 'codeword', { played: 1, wins: won ? 1 : 0, losses: won ? 0 : 1, score: won ? cw.pointsFor(guesses.length) : 0 }, row.chat);
    await countGame(userId, { game: 'codeword', won, solo: true }, env.now);
    await bumpCounter('played_codeword');
  }
  return cwView({ ...row, guesses: JSON.stringify(guesses), status });
}

/* ---------- the games that are replayed: Fusion and those of solitaire.js ---------- */

const MIN_MS_PER_MOVE = 120; /* faster than this is not a person tapping */

function replay(game, seed, moves) {
  if (game !== 'fusion') return solitaire.replay(game, seed, moves);
  const r = fusion.replay(seed, moves);
  return r.error ? r : { ...r, ms: r.moves * MIN_MS_PER_MOVE };
}

const RUN_TTL = 30 * 86400; /* an unfinished game waits on the player's device this long */

/* ---------- the challenge of the day: one game, one seed, one try for everybody ---------- */

export const challengeOf = (day) => ({ game: CHALLENGE_GAMES[day % CHALLENGE_GAMES.length], seed: (Math.imul(day + 77, 48271) >>> 1) % 2147483647 });
const runOf = (userId, day) => db.get(sql`SELECT * FROM fusion_runs WHERE user_id = ${userId} AND day = ${day} ORDER BY id LIMIT 1`);
/* Today's game, my try and the best ones so far. */
export async function challenge(env) {
  const day = dayOf(env.now);
  const me = env.user.user_id;
  const run = await runOf(me, day);
  const done = run && run.status === 'done';
  const top = await db.all(sql`SELECT r.user_id, MAX(r.score) AS score, p.code, p.nick, p.look, u.first_name FROM fusion_runs r LEFT JOIN profiles p ON p.user_id = r.user_id LEFT JOIN users u ON u.user_id = r.user_id
    WHERE r.day = ${day} AND r.status = 'done' GROUP BY r.user_id ORDER BY score DESC, MIN(r.id) LIMIT 20`);
  const n = await db.get(sql`SELECT count(DISTINCT user_id) AS n FROM fusion_runs WHERE day = ${day} AND status = 'done'`);
  const above = done ? await db.get(sql`SELECT count(DISTINCT user_id) AS n FROM fusion_runs WHERE day = ${day} AND status = 'done' AND score > ${run.score}`) : null;
  return {
    day, game: challengeOf(day).game, left: (day + 1) * 86400 - env.now, state: !run ? 'new' : done ? 'done' : 'play', score: done ? Number(run.score) : 0, rank: above ? Number(above.n) + 1 : 0, n: Number(n.n), coins: COINS.challenge,
    top: top.map((r) => ({ code: r.code, name: shownName(r), look: lookOf(r), score: Number(r.score), me: Number(r.user_id) === me })),
  };
}

/* input: { game (Fusion if left out), action: start } or { action: start, day: true } (the challenge) or { action: submit, run, moves } */
export async function soloRun(input, env) {
  const userId = env.user.user_id;
  if (input.action === 'start' && input.day === true) {
    const day = dayOf(env.now);
    const { game, seed } = challengeOf(day);
    let mine = await runOf(userId, day);
    if (!mine) {
      await db.run(sql`INSERT INTO fusion_runs (user_id, game, seed, chat, day, created_at) VALUES (${userId}, ${game}, ${seed}, ${env.chat}, ${day}, ${env.now})`);
      mine = await runOf(userId, day);
    }
    if (mine.status !== 'play') throw fail('TRIED');
    return { run: Number(mine.id), seed: Number(mine.seed), game };
  }
  if (input.action === 'start') {
    const game = input.game === undefined ? 'fusion' : input.game;
    if (!BEST_GAMES.includes(game)) throw fail('BAD_ACTION');
    await db.run(sql`DELETE FROM fusion_runs WHERE id IN (SELECT id FROM fusion_runs WHERE created_at < ${env.now - RUN_TTL} LIMIT 20)`);
    const seed = Math.floor(Math.random() * 2147483647);
    const r = await db.run(sql`INSERT INTO fusion_runs (user_id, game, seed, chat, created_at) VALUES (${userId}, ${game}, ${seed}, ${env.chat}, ${env.now}) RETURNING id`);
    return { run: Number(r.rows[0].id), seed };
  }
  if (input.action !== 'submit' || !Number.isInteger(input.run)) throw fail('BAD_ACTION');
  const run = await db.get(sql`SELECT * FROM fusion_runs WHERE id = ${input.run} AND user_id = ${userId}`);
  if (!run || run.status !== 'play') throw fail('NO_RUN');
  const result = replay(run.game, Number(run.seed), input.moves);
  if (result.error) throw fail(result.error);
  if (result.moves && (env.now - Number(run.created_at)) * 1000 < result.ms) throw fail('TOO_FAST');
  const done = await db.run(sql`UPDATE fusion_runs SET status = 'done', score = ${result.score} WHERE id = ${run.id} AND status = 'play'`);
  if (!done.rowsAffected) throw fail('NO_RUN');
  await recordResult(userId, run.game, { played: 1, score: result.score }, run.chat, true);
  if (result.moves) await countGame(userId, { game: run.game, solo: true }, env.now);
  await bumpCounter(`played_${run.game}`);
  if (Number(run.day)) await addCoins(userId, COINS.challenge);
  const board = await leaderboard(run.game, userId, null);
  return { score: result.score, best: board.me, rank: board.rank };
}
