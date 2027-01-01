/*
 * { game, scope: global | chat | season }: the top 20 and the caller's rank. "chat" needs a direct-link launch from a
 * chat; "season" is the rating of this month in the ranked games.
 */
import { GAMES, RANKED_GAMES } from '../lib/config.js';
import { endpoint, fail } from '../lib/endpoint.js';
import { lookOf, ratedTop } from '../lib/social.js';
import { leaderboard } from '../lib/store.js';

export default endpoint(async (input, env) => {
  if (!GAMES.includes(input.game)) throw fail('BAD_GAME');
  const me = env.user.user_id;
  const season = input.scope === 'season' && RANKED_GAMES.includes(input.game);
  const chat = input.scope === 'chat' ? env.chat : null;
  const b = season ? await ratedTop(input.game, me, env.now) : await leaderboard(input.game, me, chat);
  return {
    game: input.game, scope: season ? 'season' : chat ? 'chat' : 'global', hasChat: !!env.chat, me: b.me, rank: b.rank,
    season: season ? b.season : 0, left: season ? b.left : 0,
    top: b.top.map((r) => ({ name: r.nick || r.first_name || '—', score: Number(r.score), me: Number(r.user_id) === me, code: r.code || null, look: lookOf(r) })),
  };
});
