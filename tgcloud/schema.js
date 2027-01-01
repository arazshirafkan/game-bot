/*
 * Database tables. Deploy with `npx tgcloud push`, then create them with `npx tgcloud migrate --safe`.
 * No foreign keys (the platform forbids them). Times are unix seconds unless a name says _ms.
 * JSON lives in TEXT columns. Every query is keyed or LIMITed (see lib/store.js and lib/rooms.js).
 * Only block comments in this project's modules: a paste that loses the line breaks still works.
 */
import { table, integer, text, index, uniqueIndex } from 'sdk/db';

/* Everyone who has started the bot, opened the Mini App or used inline mode. */
export const users = table('users', {
  userId: integer('user_id').primaryKey(),
  firstName: text('first_name'),
  username: text('username'),
  lang: text('lang').notNull().default('en'),
  langSet: integer('lang_set').notNull().default(0), /* 1 = chosen by the user (not just detected) */
  started: integer('started').notNull().default(0), /* 1 = has a private chat with the bot (can be messaged) */
  blocked: integer('blocked').notNull().default(0), /* 1 = blocked the bot */
  joinOkAt: integer('join_ok_at').notNull().default(0), /* last time every forced-join channel checked out */
  joinRev: integer('join_rev').notNull().default(0), /* the channel list's revision at that time */
  firstSeen: integer('first_seen').notNull().default(0),
  lastSeen: integer('last_seen').notNull().default(0),
}, (t) => ({
  byLastSeen: index('idx_users_last_seen').on(t.lastSeen),
}));

/* Per user and game: the personal stats; `score` is what the leaderboard ranks. */
export const stats = table('stats', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  game: text('game').notNull(), /* ttt, bg, hokm, codeword, fusion */
  played: integer('played').notNull().default(0),
  wins: integer('wins').notNull().default(0),
  losses: integer('losses').notNull().default(0),
  draws: integer('draws').notNull().default(0),
  score: integer('score').notNull().default(0), /* points (fusion: best score) */
  updatedAt: integer('updated_at').notNull().default(0),
}, (t) => ({
  byUserGame: uniqueIndex('uq_stats_user_game').on(t.userId, t.game),
  byGameScore: index('idx_stats_game_score').on(t.game, t.score),
}));

/* The same, per chat the game was played in (chat_instance from a direct-link Mini App launch). */
export const chatStats = table('chat_stats', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  chat: text('chat').notNull(),
  userId: integer('user_id').notNull(),
  game: text('game').notNull(),
  played: integer('played').notNull().default(0),
  wins: integer('wins').notNull().default(0),
  score: integer('score').notNull().default(0),
}, (t) => ({
  byChatUserGame: uniqueIndex('uq_chat_stats').on(t.chat, t.userId, t.game),
  byChatGameScore: index('idx_chat_stats_score').on(t.chat, t.game, t.score),
}));

/*
 * A multiplayer room. `ver` goes up on every change and every write checks it, so two players acting
 * at once can't both change the same version. `state` is the game's state (lib/games/*), `seats`
 * [{ id, name, bot }] or null for an empty seat.
 */
export const rooms = table('rooms', {
  id: text('id').primaryKey(), /* 12 random letters/digits, part of the startapp payload */
  game: text('game').notNull(), /* ttt, bg, hokm */
  status: text('status').notNull().default('waiting'), /* waiting, playing, finished, expired */
  creator: integer('creator').notNull().default(0),
  seats: text('seats').notNull().default('[]'),
  state: text('state'),
  opts: text('opts').notNull().default('{}'),
  meta: text('meta').notNull().default('{}'), /* timeouts per seat, rematch votes, result, forfeit */
  ver: integer('ver').notNull().default(0),
  chat: text('chat'), /* chat_instance the room was opened from */
  msgs: integer('msgs').notNull().default(0), /* id of the newest message in the room's chat (lib/chat.js) */
  inlineId: text('inline_id'), /* the inline message inviting to it, edited with the result */
  lang: text('lang').notNull().default('en'), /* the inviter's language, for that message */
  deadline: integer('deadline').notNull().default(0), /* when the current turn times out */
  createdAt: integer('created_at').notNull().default(0),
  updatedAt: integer('updated_at').notNull().default(0),
}, (t) => ({
  byStatus: index('idx_rooms_status').on(t.status, t.updatedAt),
}));

/* The players' chat in a room: before, during and after the game. Deleted with old rooms. */
export const messages = table('messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  room: text('room').notNull(), /* a room's id; or d:<id>:<id> two friends, g:<club>, l:<language> the public chat */
  userId: integer('user_id').notNull(),
  name: text('name').notNull(),
  seat: integer('seat').notNull().default(0),
  text: text('text').notNull(), /* what was written, or '' for a ready-made phrase */
  phrase: integer('phrase').notNull().default(-1), /* index of the ready-made phrase: each reader sees it in their language */
  at: integer('at').notNull().default(0),
}, (t) => ({
  byRoom: index('idx_messages_room').on(t.room, t.id),
  byAt: index('idx_messages_at').on(t.at),
}));

/*
 * Voice in a room: what one player's device says to another's to get a direct connection (lib/chat.js). The seats
 * are those of the running game. Rows are only needed for seconds; old ones are deleted when a room is made.
 */
export const voiceSignals = table('voice_signals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  room: text('room').notNull(),
  fromSeat: integer('from_seat').notNull(),
  toSeat: integer('to_seat').notNull(), /* -1: everyone */
  body: text('body').notNull(),
  at: integer('at').notNull().default(0),
}, (t) => ({
  byRoom: index('idx_voice_room').on(t.room, t.id),
  byAt: index('idx_voice_at').on(t.at),
}));

/* Codeword games: one row per user, language and mode (free play reuses its row; daily: per day). */
export const codeword = table('codeword', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  lang: text('lang').notNull(),
  mode: text('mode').notNull(), /* daily, free */
  day: integer('day').notNull().default(0), /* YYYYMMDD for daily, 0 for free play */
  answer: text('answer').notNull(),
  guesses: text('guesses').notNull().default('[]'), /* [{ w, exact, near }] */
  status: text('status').notNull().default('play'), /* play, won, lost */
  chat: text('chat'),
  updatedAt: integer('updated_at').notNull().default(0),
}, (t) => ({
  byUserGame: uniqueIndex('uq_codeword').on(t.userId, t.lang, t.mode, t.day),
}));

/* Runs of Fusion and the other replayed solo games: the seed the server handed out, so a submitted score can be replayed. */
export const fusionRuns = table('fusion_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  game: text('game').notNull().default('fusion'), /* any solo game that is replayed from a seed */
  seed: integer('seed').notNull(),
  status: text('status').notNull().default('play'), /* play, done */
  score: integer('score').notNull().default(0),
  chat: text('chat'),
  day: integer('day').notNull().default(0), /* the challenge of that day (days since 1970); 0: an ordinary game */
  createdAt: integer('created_at').notNull().default(0),
}, (t) => ({
  byCreated: index('idx_fusion_created').on(t.status, t.createdAt),
  byDay: index('idx_fusion_day').on(t.day, t.score),
}));

/* Finished games, one row per player (lib/rooms.js, lib/social.js): the list of the last games. */
export const history = table('history', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  game: text('game').notNull(),
  res: integer('res').notNull(), /* 1 won, 0 lost, 2 a draw */
  others: text('others').notNull().default('[]'), /* [{ name, code, bot }] */
  seat: integer('seat').notNull().default(0),
  tape: integer('tape').notNull().default(0), /* tapes.id, if the game was recorded */
  at: integer('at').notNull().default(0),
}, (t) => ({
  byUser: index('idx_history_user').on(t.userId, t.id),
  byAt: index('idx_history_at').on(t.at),
}));

/* Recorded games: the first state and every move, { first, acts: [[seat, action, seed?]] }. */
export const tapes = table('tapes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  game: text('game').notNull(),
  seats: text('seats').notNull(), /* [{ name, code, look, bot }] */
  result: text('result').notNull(),
  tape: text('tape').notNull(),
  at: integer('at').notNull().default(0),
}, (t) => ({
  byAt: index('idx_tapes_at').on(t.at),
}));

/* How often a player won, lost and drew against another one (a row in each direction). */
export const rivals = table('rivals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  otherId: integer('other_id').notNull(),
  wins: integer('wins').notNull().default(0),
  losses: integer('losses').notNull().default(0),
  draws: integer('draws').notNull().default(0),
}, (t) => ({
  byPair: uniqueIndex('uq_rivals').on(t.userId, t.otherId),
  byOther: index('idx_rivals_other').on(t.otherId),
}));

/* The league: a player's points of a week, in a pack of players of the same tier. Settled when the player comes back. */
export const weeks = table('weeks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  week: integer('week').notNull(), /* weeks since 1970, from Monday (UTC) */
  tier: integer('tier').notNull().default(0),
  pack: integer('pack').notNull().default(0),
  pts: integer('pts').notNull().default(0),
  done: integer('done').notNull().default(0), /* 1: settled */
  at: integer('at').notNull().default(0),
}, (t) => ({
  byUser: uniqueIndex('uq_weeks').on(t.userId, t.week),
  byPack: index('idx_weeks_pack').on(t.week, t.tier, t.pack, t.pts),
}));

/* What a player shows of themself and has earned (lib/social.js). Made when it is first needed. */
export const profiles = table('profiles', {
  userId: integer('user_id').primaryKey(),
  code: text('code').notNull().unique(), /* how other players know them: never the Telegram id */
  nick: text('nick'), /* a name for this app, instead of the Telegram name */
  look: text('look').notNull().default('{}'), /* { face, frame, bubble, table }: ids of SHOP */
  items: text('items').notNull().default('[]'), /* what was bought or given */
  coins: integer('coins').notNull().default(0),
  xp: integer('xp').notNull().default(0),
  done: integer('done').notNull().default(0), /* games finished */
  cups: integer('cups').notNull().default(0), /* tournaments won */
  daily: text('daily').notNull().default('{}'), /* { day, n: progress per quest, got } */
  streak: integer('streak').notNull().default(0),
  bestStreak: integer('best_streak').notNull().default(0),
  streakDay: integer('streak_day').notNull().default(0),
  season: integer('season').notNull().default(0), /* the last season that was settled, YYYYMM */
  honors: text('honors').notNull().default('[]'), /* [{ s: season, g: game, r: rank }] */
  room: text('room'), /* the room they opened last, as a start payload */
  showOnline: integer('show_online').notNull().default(1),
  mutedUntil: integer('muted_until').notNull().default(0), /* may not write in public chats until then */
  calls: integer('calls').notNull().default(1), /* 1: the bot says when it is their turn in a slow game */
  ref: integer('ref').notNull().default(0), /* who invited them to the bot */
  refPaid: integer('ref_paid').notNull().default(0), /* 1: both have got their coins for it */
  createdAt: integer('created_at').notNull().default(0),
});

/* Ratings of the ranked games, per month (season YYYYMM). */
export const ratings = table('ratings', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  game: text('game').notNull(),
  season: integer('season').notNull(),
  rating: integer('rating').notNull(),
  played: integer('played').notNull().default(0),
  wins: integer('wins').notNull().default(0),
  updatedAt: integer('updated_at').notNull().default(0),
}, (t) => ({
  byUser: uniqueIndex('uq_ratings').on(t.userId, t.game, t.season),
  byRating: index('idx_ratings_top').on(t.game, t.season, t.rating),
}));

/* Every ranked game: a < b are the two players. So that two friends can't lift each other all day. */
export const duels = table('duels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  game: text('game').notNull(),
  a: integer('a').notNull(),
  b: integer('b').notNull(),
  winner: integer('winner').notNull().default(0), /* 0: a draw */
  at: integer('at').notNull().default(0),
}, (t) => ({
  byPair: index('idx_duels_pair').on(t.a, t.b, t.at),
}));

/* user_id wants friend_id as a friend; with the same row the other way round they are friends. */
export const friends = table('friends', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  friendId: integer('friend_id').notNull(),
  at: integer('at').notNull().default(0),
}, (t) => ({
  byPair: uniqueIndex('uq_friends').on(t.userId, t.friendId),
  byFriend: index('idx_friends_friend').on(t.friendId),
}));

export const blocks = table('blocks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  targetId: integer('target_id').notNull(),
  at: integer('at').notNull().default(0),
}, (t) => ({
  byPair: uniqueIndex('uq_blocks').on(t.userId, t.targetId),
  byTarget: index('idx_blocks_target').on(t.targetId),
}));

/* Players reported by players; the owner sees them in /admin. */
export const reports = table('reports', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  targetId: integer('target_id').notNull(),
  reason: text('reason').notNull(),
  note: text('note'), /* the last things they wrote where others could read it */
  done: integer('done').notNull().default(0),
  at: integer('at').notNull().default(0),
}, (t) => ({
  byTarget: index('idx_reports_target').on(t.targetId, t.at),
  byDone: index('idx_reports_done').on(t.done),
}));

/* Groups of players with a chat of their own (lib/clubs.js). */
export const clubs = table('clubs', {
  id: text('id').primaryKey(), /* eight letters and digits: also the invitation */
  name: text('name').notNull(),
  icon: text('icon').notNull(),
  owner: integer('owner').notNull(),
  open: integer('open').notNull().default(1), /* 1: in the list for everyone */
  lang: text('lang').notNull().default('en'),
  members: integer('members').notNull().default(0),
  createdAt: integer('created_at').notNull().default(0),
}, (t) => ({
  byOpen: index('idx_clubs_open').on(t.open, t.members),
}));
export const clubMembers = table('club_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  club: text('club').notNull(),
  userId: integer('user_id').notNull(),
  at: integer('at').notNull().default(0),
}, (t) => ({
  byPair: uniqueIndex('uq_club_members').on(t.club, t.userId),
  byUser: index('idx_club_members_user').on(t.userId),
}));

/* Knock-out tournaments the players make (lib/clubs.js). `ver` is checked by every write, as in rooms. */
export const tourneys = table('tourneys', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  game: text('game').notNull(),
  size: integer('size').notNull(), /* 4 or 8 */
  status: text('status').notNull().default('open'), /* open, playing, done, closed */
  creator: integer('creator').notNull(),
  players: text('players').notNull().default('[]'), /* user ids */
  tree: text('tree').notNull().default('[]'), /* rounds of [{ a, b, room, w, at }]: indexes into players */
  lang: text('lang').notNull().default('en'),
  ver: integer('ver').notNull().default(0),
  createdAt: integer('created_at').notNull().default(0),
  updatedAt: integer('updated_at').notNull().default(0),
}, (t) => ({
  byStatus: index('idx_tourneys_status').on(t.status, t.updatedAt),
}));

/*
 * What the Mini App reports about itself: one row per launch (platform, client version, how it was
 * opened) and per client-side failure (an endpoint that couldn't be reached, a share dialog the
 * client refused, a script error). The newest 1000 rows are kept. Shown in the owner panel.
 */
export const clientLog = table('client_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  at: integer('at').notNull(),
  kind: text('kind').notNull(),
  data: text('data'),
});

/* Forced-join channels (at most 10, managed from /admin). */
export const channels = table('channels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  uname: text('uname').unique(), /* lowercase username, when it has one */
  username: text('username'),
  chatId: integer('chat_id'),
  title: text('title'),
  link: text('link'), /* invite link, for a channel without a public username */
  warnedAt: integer('warned_at').notNull().default(0), /* last "check failed" warning to the owner */
  createdAt: integer('created_at').notNull().default(0),
});

/* Bot-wide key/value settings: join (1/0), join_rev, seeded, owner_state, bot_username. */
export const settings = table('settings', {
  key: text('key').primaryKey(),
  value: text('value'),
});

/* Counters: games played per game (played_ttt, …). */
export const counters = table('counters', {
  key: text('key').primaryKey(),
  n: integer('n').notNull().default(0),
});

/*
 * Broadcasts from the owner panel. Sending advances `cursor` (the last user id handled) one message
 * at a time, under a short lock, so it resumes exactly where it stopped across invocations.
 */
export const broadcasts = table('broadcasts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fromChat: integer('from_chat').notNull(),
  messageId: integer('message_id').notNull(),
  markup: text('markup'), /* the original reply_markup (buttons), JSON */
  status: text('status').notNull().default('draft'), /* draft, running, done, cancelled */
  cursor: integer('cursor').notNull().default(0),
  total: integer('total').notNull().default(0),
  sent: integer('sent').notNull().default(0),
  failed: integer('failed').notNull().default(0),
  blocked: integer('blocked').notNull().default(0),
  lockUntilMs: integer('lock_until_ms').notNull().default(0),
  panelMsg: integer('panel_msg').notNull().default(0), /* the progress message in the owner's chat */
  createdAt: integer('created_at').notNull().default(0),
  finishedAt: integer('finished_at').notNull().default(0),
}, (t) => ({
  byStatus: index('idx_broadcasts_status').on(t.status),
}));

/*
 * The mother bot's hub (lib/mother.js): the config it posted for this bot, bans, discount codes and the
 * activity, errors and blocked users queued for its next batch. Keys are short strings like 'cfg' or 'u:<id>'.
 */
export const motherHub = table('mother_hub', {
  key: text('key').primaryKey(),
  value: text('value'),
});
