/*
 * Everything about people, as { do: <what>, … }: one's own page, others' pages, friends, chats, groups, voice rooms,
 * tournaments, coins and looks, blocking and reporting. The work is in lib/social.js and lib/clubs.js.
 */
import { cleanText } from '../lib/chat.js';
import * as clubs from '../lib/clubs.js';
import { endpoint, fail } from '../lib/endpoint.js';
import { botInfo, gameLink } from '../lib/links.js';
import { invitePayload } from '../lib/payload.js';
import * as social from '../lib/social.js';
import { challenge } from '../lib/solo.js';
import { getSettings } from '../lib/store.js';

async function other(input) {
  const row = await social.byCode(input.code);
  if (!row) throw fail('BAD_PLAYER');
  return row;
}
const idOf = (row) => Number(row.user_id);
const done = (r) => { if (r.code) throw fail(r.code); return r; };
const mine = (env) => social.myPage(env.user.user_id, env.now);

const ACTIONS = {
  me: (input, env) => mine(env),
  news: async () => { const s = await getSettings(); return { news: s.news ? JSON.parse(s.news) : null }; },
  /* ---------- others ---------- */
  player: async (input, env) => {
    const row = await other(input);
    const me = env.user.user_id;
    const list = await social.blockList(me);
    return { ...(await social.pageOf(row, env.now)), versus: await social.against(me, idOf(row)), me: idOf(row) === me, bond: idOf(row) === me ? 'me' : await social.bond(me, idOf(row)), blocked: list.some((b) => b.code === row.code) };
  },
  friend: async (input, env) => {
    const row = await other(input);
    if (input.on === false) { await social.unfriend(env.user.user_id, idOf(row)); return { bond: 'none' }; }
    return done(await social.befriend(env.user.user_id, idOf(row), env.now));
  },
  block: async (input, env) => { await social.setBlock(env.user.user_id, idOf(await other(input)), input.on !== false, env.now); return { ok: true }; },
  blocks: async (input, env) => ({ list: await social.blockList(env.user.user_id) }),
  report: async (input, env) => done(await social.report(env.user.user_id, idOf(await other(input)), input.reason, env.now)),
  /* ---------- friends and chats ---------- */
  friends: async (input, env) => ({ ...(await social.friendsOf(env.user.user_id, env.now)), ...(await clubs.chatHeads(env.user.user_id, env.user.lang)), code: (await social.profileOf(env.user.user_id)).code }),
  invite: clubs.inviteFriend,
  read: clubs.readChat,
  say: clubs.say,
  clubs: async (input, env) => ({ list: await clubs.openClubs(env) }),
  club: clubs.clubPage,
  clubNew: clubs.newClub,
  clubJoin: clubs.joinClub,
  clubLeave: clubs.leaveClub,
  talks: async (input, env) => ({ list: await clubs.talkRooms(env) }),
  cups: async (input, env) => ({ list: await clubs.cups(env) }),
  cup: clubs.cupPage,
  cupNew: clubs.newCup,
  cupIn: clubs.enterCup,
  /* ---------- coins and looks ---------- */
  daily: async (input, env) => { const coins = await social.takeDaily(env.user.user_id, env.now); return { coins, me: await mine(env) }; },
  quest: async (input, env) => { const coins = await social.claimQuest(env.user.user_id, input.id, env.now); return { coins, me: await mine(env) }; },
  buy: async (input, env) => { done(await social.buy(env.user.user_id, input.id)); return mine(env); },
  wear: async (input, env) => { done(await social.wear(env.user.user_id, input.slot, input.id || null)); return mine(env); },
  gift: async (input, env) => {
    const row = await other(input);
    if (!(await social.isFriend(env.user.user_id, idOf(row)))) throw fail('NOT_FRIENDS');
    done(await social.give(env.user.user_id, row, input.id));
    return mine(env);
  },
  name: async (input, env) => { done(await social.rename(env.user.user_id, input.name, cleanText)); return mine(env); },
  calls: async (input, env) => { await social.setCalls(env.user.user_id, input.on !== false); return { ok: true }; },
  /* ---------- games: mine, those of others, those that are over ---------- */
  games: async (input, env) => ({ list: await clubs.myGames(env) }),
  live: async (input, env) => ({ list: await clubs.liveGames(env) }),
  history: async (input, env) => ({ list: await social.historyOf(env.user.user_id) }),
  tape: async (input, env) => { const r = await social.tapeOf(env.user.user_id, input.id); if (!r) throw fail('NO_TAPE'); return r; },
  league: async (input, env) => ({ ...(await social.leaguePage(env.user.user_id, env.now)), clubs: await clubs.clubTable(env) }),
  challenge: async (input, env) => challenge(env),
  link: async (input, env) => ({ link: gameLink(await botInfo(env.tg), invitePayload((await social.profileOf(env.user.user_id)).code)) }),
  /* came by a friend's link */
  cameBy: async (input, env) => ({ ok: await social.cameBy(env.user, idOf(await other(input)), env.now) }),
  online: async (input, env) => { await social.setOnline(env.user.user_id, input.on !== false); return { ok: true }; },
};

export default endpoint(async (input, env) => {
  if (!Object.hasOwn(ACTIONS, input.do)) throw fail('BAD_ACTION');
  return ACTIONS[input.do](input, env);
});
