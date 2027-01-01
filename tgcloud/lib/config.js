/*
 * Settings of this bot. OWNER_ID is checked by numeric id only (never by username).
 * Invitation links open the bot's Main Mini App (BotFather → Bot Settings → Configure Mini App):
 * https://t.me/<bot>?startapp=<payload>. Set APP_SHORT_NAME only if a separate Mini App was created
 * with /newapp under that short name: links then become https://t.me/<bot>/<APP_SHORT_NAME>?startapp=….
 * APP_URL is the address `npx tgcloud push`
 * prints (https://app<id>.tgcloud.ai/): it hosts the inline thumbnails and is the menu button's URL.
 * The own server (server/) sets OWNER_ID and APP_URL from its environment with configure(), so use them
 * inside functions, never while a module loads.
 */
export let OWNER_ID = 5557901897;
export const APP_SHORT_NAME = '';
export let APP_URL = 'https://app8740157051.tgcloud.ai/';
export function configure({ ownerId, appUrl, turn }) {
  if (turn) VOICE_SERVERS.push(turn);
  if (ownerId) OWNER_ID = ownerId;
  if (appUrl) APP_URL = appUrl;
}

/*
 * Accounts made on the website with Google get ids from here up. A Telegram id has at most 52 significant
 * bits (Bot API), so they never meet; bots' seats have negative ids.
 */
export const WEB_ID_MIN = 4503599627370496;
export const isWebId = (id) => id >= WEB_ID_MIN;

export const DEFAULT_CHANNELS = ['HIDE_i_SEEK', 'Nepenthw_ir', 'wangerBots'];
export const MAX_CHANNELS = 10;
export const JOIN_CACHE_SEC = 8 * 60; /* a passed membership check is trusted this long */
export const WARN_INTERVAL_SEC = 3 * 3600; /* at most one "channel check failed" warning per channel per 3 h */

export const GRACE_SEC = 2; /* turn timers: extra seconds before a timeout counts (clock skew, latency) */
export const MAX_TIMEOUTS = 3; /* consecutive timeouts that forfeit the game */
export const HOKM_BOTS_AFTER_SEC = 60; /* the creator may fill empty Hokm seats with bots after this */
export const MATCH_WAIT_SEC = 9; /* "find players": computer players take the free seats after about this long */
export const MATCH_GONE_SEC = 15; /* … and someone who hasn't asked for this long is no longer looking */
export const TALK_GONE_SEC = 25; /* a voice room: who hasn't asked for this long has left */
export const RESERVE_TTL = 180; /* an inviter's reserved seat is released if they haven't opened the room by then */
export const ROOM_WAIT_TTL = 2 * 3600; /* a room nobody joined is deleted after this */
export const ROOM_IDLE_TTL = 15 * 60; /* a game where nothing happened for this long is closed */
export const ROOM_KEEP_TTL = 2 * 24 * 3600; /* finished / closed rooms are deleted after this */
export const SLOW_WAIT_TTL = 3 * 86400; /* a slow game (a day for a move) waits this long for its players … */
export const SLOW_IDLE_TTL = 5 * 86400; /* … and is closed when nobody looked at it for this long */
export const TAPE_TTL = 30 * 86400; /* recorded games and the list of a player's last games are kept this long */
export const TAPE_MAX = 900; /* moves; a longer game isn't recorded */

/*
 * Voice: the players' devices talk to each other directly (WebRTC); the server only passes their first messages
 * on. STUN tells a device its own address. Behind some mobile networks a direct way doesn't exist: then a TURN
 * server of one's own is needed ({ urls, username, credential }; the own server takes it from its settings).
 */
export const VOICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
export const VOICE_SIGNAL_MAX = 12000; /* characters in one such message */

export const CHAT_MAX = 200; /* characters in one chat message */
export const CHAT_KEEP = 150; /* messages kept per room */
export const CHAT_PHRASES = 10; /* ready-made phrases: chat_q0 … in lib/i18n */
export const INLINE_PAGE = 20; /* inline results per page (Telegram allows 50) */

export const POINTS = { win: 3, draw: 1 }; /* leaderboard points for multiplayer results */

export const BROADCAST_BATCH = 25; /* messages per batch: Telegram allows about 30 per second */
export const BROADCAST_GAP_MS = 1000; /* at least this long between batches */
export const BROADCAST_BUDGET_MS = 6000; /* stop a batch early after this long */

/* The games played in a room, two or more together. */
export const ROOM_GAMES = [
  'hokm', 'haft', 'bg', 'ludo', 'chess', 'checkers', 'domino', 'sea', 'four', 'mancala', 'yacht', 'mines',
  'reversi', 'dots', 'ttt', 'rps', 'snakes', 'mill', 'walls',
  'pasur', 'shelem', 'poker', 'hearts', 'spades', 'gin', 'bluff', 'big2', 'crib', 'truco', 'fish', 'maid',
  'durak', 'president', 'sevens', 'blackjack', 'predict', 'scat',
  'pool', 'darts', 'bowling', 'golf', 'penalty', 'hoops', 'carrom', 'archery', 'tanks', 'arena', 'cups', 'skee', 'slide',
  'letters', 'wordhunt', 'estate', 'realm', 'gems', 'polys', 'go', 'legion',
  'draw', 'trivia', 'bingo', 'blanks', 'island', 'wolf', 'council',
  'pairs', 'clash', 'stacks', 'bounce', 'march', 'quest', 'flick', 'nine', 'cut', 'baloot', 'quartet', 'quips',
  'five', 'flood', 'oddword', 'bac', 'relay',
];
/*
 * The time for a move, chosen before a game: a factor for the game's own time, or a day ("slow": everybody plays when
 * they find the time, the bot says whose turn it is). Not for games whose clock is a part of the game.
 */
export const PACES = { fast: 0.5, calm: 2.5, slow: 0 };
export const SLOW_SEC = 86400;
export const CLOCKED = ['hearts', 'bluff', 'crib', 'blackjack', 'penalty', 'arena', 'wordhunt', 'draw', 'trivia', 'bingo', 'blanks', 'island', 'wolf', 'council', 'pairs', 'clash', 'stacks', 'bounce', 'march', 'quest', 'flick', 'quips', 'oddword', 'bac', 'relay'];
export const PACE_GAMES = ROOM_GAMES.filter((g) => !CLOCKED.includes(g));
/* Games with nothing hidden: their moves are kept (rooms.js), so they can be watched again from the first to the last. */
export const TAPED_GAMES = ['bg', 'ludo', 'chess', 'checkers', 'four', 'mancala', 'yacht', 'reversi', 'dots', 'ttt', 'snakes', 'mill', 'walls', 'pool', 'darts', 'bowling', 'golf', 'hoops', 'carrom', 'archery', 'tanks', 'cups', 'skee', 'slide', 'estate', 'realm', 'gems', 'polys', 'go', 'legion', 'nine', 'cut', 'five', 'flood'];
/* Two may agree on a draw / on taking the last move back (among friends only). */
export const DRAW_OFFERS = ['chess', 'checkers', 'reversi', 'four', 'dots', 'mancala', 'mill', 'walls', 'go', 'gems', 'legion', 'five', 'flood'];
export const TAKE_BACKS = ['chess', 'checkers', 'reversi', 'four', 'dots', 'mancala', 'mill', 'walls', 'go', 'five', 'flood'];
export const ASKS_MAX = 3; /* questions of each kind per player and game */
/* Solo games played from a seed and replayed by the server (lib/solo.js); their score is the best one, not a sum. */
export const BEST_GAMES = ['fusion', 'tiles', 'bubble', 'burst', 'hop', 'dungeon', 'tubes', 'sweeper'];
/* The best known games come first wherever games are listed: this is the first page of inline results. */
const FIRST = ['hokm', 'ttt', 'chess', 'bg', 'codeword', 'ludo', 'haft', 'pool', 'draw', 'shelem', 'poker', 'pasur', 'letters', 'four', 'wolf', 'domino', 'penalty', 'checkers', 'sea', 'bubble'];
/* Every game, in the order they are offered (inline results, home screen, leaderboards). */
export const GAMES = FIRST.concat(ROOM_GAMES.concat(BEST_GAMES).filter((g) => !FIRST.includes(g)));
/* The home screen's filters (a game may be in several). */
export const CATEGORIES = {
  new: ['bac', 'relay', 'oddword', 'five', 'flood', 'flick', 'baloot', 'march', 'clash', 'stacks', 'quest', 'pairs', 'bounce', 'nine', 'cut', 'quartet', 'quips', 'snakes', 'mill', 'walls', 'tubes', 'sweeper', 'durak', 'blackjack', 'president', 'sevens', 'predict', 'scat', 'pool', 'draw', 'shelem', 'poker', 'pasur', 'letters', 'wolf', 'penalty', 'bubble', 'tanks', 'bowling', 'golf', 'gems', 'realm', 'tiles', 'dungeon'],
  card: ['hokm', 'pasur', 'shelem', 'haft', 'poker', 'hearts', 'spades', 'gin', 'bluff', 'big2', 'crib', 'truco', 'fish', 'maid', 'durak', 'president', 'sevens', 'blackjack', 'predict', 'scat', 'baloot'],
  board: ['chess', 'checkers', 'bg', 'domino', 'reversi', 'mancala', 'ludo', 'dots', 'estate', 'polys', 'go', 'letters', 'snakes', 'mill', 'walls', 'five', 'flood'],
  dice: ['bg', 'ludo', 'yacht', 'snakes'],
  quick: ['four', 'mines', 'sea', 'ttt', 'rps', 'dots', 'penalty', 'cups', 'arena', 'wordhunt', 'gems', 'trivia', 'bingo', 'snakes', 'pairs', 'clash', 'stacks', 'bounce', 'march'],
  solo: ['codeword', 'fusion', 'tiles', 'bubble', 'burst', 'hop', 'dungeon', 'tubes', 'sweeper'],
  sport: ['pool', 'nine', 'cut', 'flick', 'darts', 'bowling', 'golf', 'penalty', 'hoops', 'carrom', 'archery', 'cups', 'skee', 'slide'],
  battle: ['march', 'clash', 'stacks', 'quest', 'tanks', 'arena', 'sea', 'chess', 'realm', 'gems', 'legion'],
  word: ['letters', 'wordhunt', 'quartet', 'codeword', 'trivia', 'bac', 'oddword'],
  party: ['draw', 'relay', 'bac', 'oddword', 'trivia', 'quips', 'quest', 'blanks', 'bingo', 'island', 'wolf', 'council', 'rps'],
};
/* Rooms without a game (a voice room): not in the lists of games. */
export const TALK_ROOM = 'talk';
/* Seats per room game ([min, max] where a game can start short of full). */
export const GAME_SEATS = {
  hokm: [2, 4], snakes: [2, 6], mill: [2, 2], walls: [2, 4], haft: [2, 4], bg: [2, 2], ludo: [2, 4], chess: [2, 2], checkers: [2, 2], domino: [2, 4], sea: [2, 2],
  four: [2, 2], mancala: [2, 2], yacht: [2, 4], mines: [2, 2], reversi: [2, 2], dots: [2, 2], ttt: [2, 2], rps: [2, 2],
  pasur: [2, 4], shelem: [4, 4], poker: [2, 6], hearts: [4, 4], spades: [4, 4], gin: [2, 2], bluff: [2, 6], big2: [2, 4],
  crib: [2, 2], truco: [2, 2], fish: [2, 4], maid: [2, 6],
  durak: [2, 4], president: [3, 6], sevens: [3, 6], blackjack: [2, 6], predict: [4, 4], scat: [2, 6],
  pool: [2, 2], darts: [2, 4], bowling: [2, 4], golf: [2, 4], penalty: [2, 2], hoops: [2, 4], carrom: [2, 2], archery: [2, 4], tanks: [2, 4], arena: [2, 4], cups: [2, 2], skee: [2, 4], slide: [2, 2],
  letters: [2, 4], wordhunt: [2, 6], estate: [2, 4], realm: [2, 4], gems: [2, 2], polys: [2, 4], go: [2, 2], legion: [2, 2],
  talk: [2, 8],
  pairs: [2, 4], clash: [2, 4], stacks: [2, 4], bounce: [2, 4], march: [2, 2], quest: [2, 5], flick: [2, 2], nine: [2, 2], cut: [3, 3], baloot: [4, 4], quartet: [2, 2], quips: [3, 8],
  five: [2, 2], flood: [2, 2], oddword: [4, 8], bac: [2, 8], relay: [3, 8],
  draw: [2, 8], trivia: [2, 8], bingo: [2, 8], blanks: [3, 8], island: [2, 6], wolf: [5, 8], council: [5, 8],
};
/* One or two letters per game in start payloads: <letter>_<room id>, or the letter alone for solo games. */
export const PAYLOAD_LETTER = {
  ttt: 't', bg: 'b', hokm: 'h', codeword: 'c', fusion: 'f', ludo: 'l', chess: 's', reversi: 'r', dots: 'd', rps: 'p',
  haft: 'e', checkers: 'k', domino: 'n', sea: 'w', four: 'o', mancala: 'm', yacht: 'y', mines: 'x',
  pasur: 'pa', shelem: 'sh', poker: 'po', hearts: 'he', spades: 'sp', gin: 'gi', bluff: 'bl', big2: 'bt', crib: 'cr', truco: 'tr', fish: 'fi', maid: 'ma',
  durak: 'dk', president: 'pr', sevens: 'sv', blackjack: 'bj', predict: 'pd', scat: 'sc',
  pool: 'ep', darts: 'da', bowling: 'bo', golf: 'go', penalty: 'pe', hoops: 'hp', carrom: 'ca', archery: 'ar', tanks: 'ta', arena: 'an', cups: 'cu', skee: 'sk', slide: 'sl',
  letters: 'le', wordhunt: 'wh', estate: 'es', realm: 're', gems: 'ge', polys: 'pl', go: 'gg', legion: 'lg',
  draw: 'dw', trivia: 'tv', bingo: 'bn', blanks: 'bk', island: 'is', wolf: 'wf', council: 'cc',
  pairs: 'pi', clash: 'cl', stacks: 'st', bounce: 'bb', march: 'mr', quest: 'qu', flick: 'fk', nine: 'nb', cut: 'ct', baloot: 'bq', quartet: 'qt', quips: 'qp', five: 'fv', flood: 'fd', oddword: 'od', bac: 'ba', relay: 'rl',
  talk: 'tk', snakes: 'sn', mill: 'ni', walls: 'wa', tubes: 'tu', sweeper: 'sw',
  tiles: 'ti', bubble: 'bu', burst: 'br', hop: 'ho', dungeon: 'du',
};

/* ---------- people (lib/social.js, lib/clubs.js) ---------- */

/* Ranked games: a duel against a real person, so every game two can play; not those decided by luck alone or by friends' votes. */
export const RANKED_GAMES = ROOM_GAMES.filter((g) => GAME_SEATS[g][0] === 2 && !['rps', 'snakes', 'bingo', 'island', 'draw', 'blackjack', 'maid', 'quest', 'bac'].includes(g));
export const RATING = { start: 1000, floor: 100, k: 32, pairs: 5, least: 5 }; /* pairs: rated games of the same two in a day; least: games for an honour */
export const ONLINE_SEC = 90;
export const NICK_MAX = 20;
export const REPORT_REASONS = ['spam', 'rude', 'cheat', 'name', 'other'];

/* Coins are earned by playing and buy looks, nothing else. */
export const COINS = { start: 50, win: 5, game: 2, season: [300, 200, 100], cup: 15, league: [100, 60, 30], invite: 100, welcome: 60, challenge: 10 };
export const INVITES_PAID = 50; /* newcomers a player gets coins for */
export const DAILY_COINS = [10, 15, 20, 25, 30, 40, 60];
export const QUESTS = [
  { id: 'play3', what: 'play', need: 3, coins: 15 }, { id: 'win1', what: 'win', need: 1, coins: 15 }, { id: 'win3', what: 'win', need: 3, coins: 30 },
  { id: 'card1', what: 'card', need: 1, coins: 15 }, { id: 'board1', what: 'board', need: 1, coins: 15 }, { id: 'sport1', what: 'sport', need: 1, coins: 15 },
  { id: 'word1', what: 'word', need: 1, coins: 15 }, { id: 'battle1', what: 'battle', need: 1, coins: 15 }, { id: 'solo2', what: 'solo', need: 2, coins: 15 }, { id: 'people1', what: 'people', need: 1, coins: 25 },
];
const shelf = (prices, ids) => ids.split(' ').map((x, i) => { const [id, art] = x.split('='); return { id, art, price: prices(i) }; });
/* face: shown instead of the first letter; frame: around it; bubble: the colour of one's messages; table: the cloth under the cards, seen by oneself. */
export const SHOP = {
  face: shelf((i) => (i < 8 ? 0 : i < 20 ? 60 : 150), 'cat=🐱 dog=🐶 bear=🐻 frog=🐸 chick=🐥 owl=🦉 mouse=🐭 pig=🐷 fox=🦊 panda=🐼 tiger=🐯 lion=🦁 koala=🐨 monkey=🐵 rabbit=🐰 penguin=🐧 wolf=🐺 octopus=🐙 butterfly=🦋 turtle=🐢 unicorn=🦄 dragon=🐲 robot=🤖 alien=👽 ghost=👻 ninja=🥷 wizard=🧙 astronaut=🧑‍🚀 genie=🧞 trex=🦖'),
  frame: shelf((i) => [0, 40, 80, 80, 120, 200, 300][i], 'line silver gold neon fire rainbow crown'),
  bubble: shelf((i) => [0, 0, 40, 40, 80, 120][i], 'violet blue green sunset night candy'),
  table: shelf((i) => [0, 60, 60, 100, 100, 180][i], 'emerald navy wine wood slate starry'),
};
export const ITEMS = Object.entries(SHOP).flatMap(([slot, items]) => items.map((i) => ({ ...i, slot })));
export const itemOf = (id) => ITEMS.find((i) => i.id === id) || null;
export const FREE_ITEMS = ITEMS.filter((i) => !i.price).map((i) => i.id);

/* 1 at 0, 2 at 40, 3 at 160, 4 at 360 … */
export const levelOf = (xp) => 1 + Math.floor(Math.sqrt(xp / 40));
export const levelStart = (level) => 40 * (level - 1) ** 2;
export const BADGES = [
  { id: 'first', icon: '🎉', what: 'done', need: 1 }, { id: 'regular', icon: '🎮', what: 'done', need: 50 }, { id: 'veteran', icon: '🎖️', what: 'done', need: 500 },
  { id: 'winner', icon: '🏆', what: 'wins', need: 10 }, { id: 'master', icon: '👑', what: 'wins', need: 100 }, { id: 'explorer', icon: '🧭', what: 'kinds', need: 15 },
  { id: 'friendly', icon: '🤝', what: 'friends', need: 5 }, { id: 'faithful', icon: '🔥', what: 'streak', need: 7 }, { id: 'wordy', icon: '🔤', what: 'words', need: 10 },
  { id: 'cup', icon: '🥇', what: 'cups', need: 1 }, { id: 'season', icon: '🌟', what: 'honors', need: 1 }, { id: 'level10', icon: '💎', what: 'level', need: 10 },
];

/* The week's league: players of one tier in packs; at the end the first move up, the last down. */
export const LEAGUE = { tiers: ['🌱', '🥉', '🥈', '🥇', '💠', '👑'], pack: 30, up: 7, down: 5, small: 12, least: 15 }; /* small: nobody moves down in a pack smaller than this; least: points needed to move up, times the tier (from 1) */
/* The solo game of the day: the same one, from the same seed, for everybody; one try. */
export const CHALLENGE_GAMES = BEST_GAMES.filter((g) => g !== 'fusion');

/* Chats outside of rooms. */
export const TALK_KEEP_SEC = 30 * 86400; /* messages between friends and in groups are kept this long */
export const LOUNGE_MIN_GAMES = 1; /* finished games before one may write in the public chat (against throw-away accounts) */
export const CLUB_MAX = 100; /* members */
export const CLUBS_EACH = 10; /* groups one person can be in */
export const CLUB_ICONS = ['🎲', '🃏', '♟', '⚽', '🎯', '🎨', '🧠', '🔥', '🌙', '🌊', '🍀', '🚀'];
export const TOURNEY_SIZES = [4, 8];
export const TOURNEY_WAIT_SEC = 10 * 60; /* who hasn't come to their match by then is out */
