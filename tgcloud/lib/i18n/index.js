/*
 * A 100-language metadata catalogue and four complete dictionaries (en, fr, ru, fa). t(lang, key, vars)
 * fills {placeholders}; unsupported locales fall back to English. Shared by the bot and Mini App.
 * No Intl: the platform's isolate doesn't have it.
 */
import { DICTS } from './locales.js';
const en = DICTS.en;
export const LANGUAGE_CATALOG = Object.freeze([
  { code: 'en', nativeName: 'English', direction: 'ltr' },
  { code: 'es', nativeName: 'Español', direction: 'ltr' },
  { code: 'zh', nativeName: '中文', direction: 'ltr' },
  { code: 'hi', nativeName: 'हिन्दी', direction: 'ltr' },
  { code: 'ar', nativeName: 'العربية', direction: 'rtl' },
  { code: 'bn', nativeName: 'বাংলা', direction: 'ltr' },
  { code: 'pt', nativeName: 'Português', direction: 'ltr' },
  { code: 'ru', nativeName: 'Русский', direction: 'ltr' },
  { code: 'ja', nativeName: '日本語', direction: 'ltr' },
  { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', direction: 'ltr' },
  { code: 'de', nativeName: 'Deutsch', direction: 'ltr' },
  { code: 'jv', nativeName: 'Basa Jawa', direction: 'ltr' },
  { code: 'ko', nativeName: '한국어', direction: 'ltr' },
  { code: 'vi', nativeName: 'Tiếng Việt', direction: 'ltr' },
  { code: 'te', nativeName: 'తెలుగు', direction: 'ltr' },
  { code: 'mr', nativeName: 'मराठी', direction: 'ltr' },
  { code: 'tr', nativeName: 'Türkçe', direction: 'ltr' },
  { code: 'ta', nativeName: 'தமிழ்', direction: 'ltr' },
  { code: 'ur', nativeName: 'اردو', direction: 'rtl' },
  { code: 'fa', nativeName: 'فارسی', direction: 'rtl' },
  { code: 'fr', nativeName: 'Français', direction: 'ltr' },
  { code: 'sw', nativeName: 'Kiswahili', direction: 'ltr' },
  { code: 'ha', nativeName: 'Hausa', direction: 'ltr' },
  { code: 'yo', nativeName: 'Yorùbá', direction: 'ltr' },
  { code: 'am', nativeName: 'አማርኛ', direction: 'ltr' },
  { code: 'ig', nativeName: 'Asụsụ Igbo', direction: 'ltr' },
  { code: 'or', nativeName: 'ଓଡ଼ିଆ', direction: 'ltr' },
  { code: 'gu', nativeName: 'ગુજરાતી', direction: 'ltr' },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', direction: 'ltr' },
  { code: 'ml', nativeName: 'മലയാളം', direction: 'ltr' },
  { code: 'my', nativeName: 'မြန်မာ', direction: 'ltr' },
  { code: 'th', nativeName: 'ไทย', direction: 'ltr' },
  { code: 'uk', nativeName: 'Українська', direction: 'ltr' },
  { code: 'pl', nativeName: 'Polski', direction: 'ltr' },
  { code: 'ro', nativeName: 'Română', direction: 'ltr' },
  { code: 'nl', nativeName: 'Nederlands', direction: 'ltr' },
  { code: 'el', nativeName: 'Ελληνικά', direction: 'ltr' },
  { code: 'cs', nativeName: 'Čeština', direction: 'ltr' },
  { code: 'hu', nativeName: 'Magyar', direction: 'ltr' },
  { code: 'sv', nativeName: 'Svenska', direction: 'ltr' },
  { code: 'da', nativeName: 'Dansk', direction: 'ltr' },
  { code: 'fi', nativeName: 'Suomi', direction: 'ltr' },
  { code: 'no', nativeName: 'Norsk', direction: 'ltr' },
  { code: 'he', nativeName: 'עברית', direction: 'rtl' },
  { code: 'id', nativeName: 'Bahasa Indonesia', direction: 'ltr' },
  { code: 'ms', nativeName: 'Bahasa Melayu', direction: 'ltr' },
  { code: 'tl', nativeName: 'Filipino', direction: 'ltr' },
  { code: 'sr', nativeName: 'Српски', direction: 'ltr' },
  { code: 'hr', nativeName: 'Hrvatski', direction: 'ltr' },
  { code: 'bg', nativeName: 'Български', direction: 'ltr' },
  { code: 'sk', nativeName: 'Slovenčina', direction: 'ltr' },
  { code: 'sl', nativeName: 'Slovenščina', direction: 'ltr' },
  { code: 'lt', nativeName: 'Lietuvių', direction: 'ltr' },
  { code: 'lv', nativeName: 'Latviešu', direction: 'ltr' },
  { code: 'et', nativeName: 'Eesti', direction: 'ltr' },
  { code: 'ga', nativeName: 'Gaeilge', direction: 'ltr' },
  { code: 'cy', nativeName: 'Cymraeg', direction: 'ltr' },
  { code: 'eu', nativeName: 'Euskara', direction: 'ltr' },
  { code: 'ca', nativeName: 'Català', direction: 'ltr' },
  { code: 'gl', nativeName: 'Galego', direction: 'ltr' },
  { code: 'sq', nativeName: 'Shqip', direction: 'ltr' },
  { code: 'mk', nativeName: 'Македонски', direction: 'ltr' },
  { code: 'bs', nativeName: 'Bosanski', direction: 'ltr' },
  { code: 'be', nativeName: 'Беларуская', direction: 'ltr' },
  { code: 'kk', nativeName: 'Қазақша', direction: 'ltr' },
  { code: 'uz', nativeName: 'O‘zbekcha', direction: 'ltr' },
  { code: 'ky', nativeName: 'Кыргызча', direction: 'ltr' },
  { code: 'tg', nativeName: 'Тоҷикӣ', direction: 'ltr' },
  { code: 'mn', nativeName: 'Монгол', direction: 'ltr' },
  { code: 'km', nativeName: 'ខ្មែរ', direction: 'ltr' },
  { code: 'lo', nativeName: 'ລາວ', direction: 'ltr' },
  { code: 'ne', nativeName: 'नेपाली', direction: 'ltr' },
  { code: 'si', nativeName: 'සිංහල', direction: 'ltr' },
  { code: 'ps', nativeName: 'پښتو', direction: 'rtl' },
  { code: 'sd', nativeName: 'سنڌي', direction: 'rtl' },
  { code: 'ug', nativeName: 'ئۇيغۇرچە', direction: 'rtl' },
  { code: 'it', nativeName: 'Italiano', direction: 'ltr' },
  { code: 'az', nativeName: 'Azərbaycanca', direction: 'ltr' },
  { code: 'hy', nativeName: 'Հայերեն', direction: 'ltr' },
  { code: 'ka', nativeName: 'ქართული', direction: 'ltr' },
  { code: 'ku', nativeName: 'Kurdî', direction: 'ltr' },
  { code: 'yue', nativeName: '粵語', direction: 'ltr' },
  { code: 'so', nativeName: 'Soomaali', direction: 'ltr' },
  { code: 'rw', nativeName: 'Ikinyarwanda', direction: 'ltr' },
  { code: 'ny', nativeName: 'Chichewa', direction: 'ltr' },
  { code: 'mg', nativeName: 'Malagasy', direction: 'ltr' },
  { code: 'zu', nativeName: 'isiZulu', direction: 'ltr' },
  { code: 'xh', nativeName: 'isiXhosa', direction: 'ltr' },
  { code: 'af', nativeName: 'Afrikaans', direction: 'ltr' },
  { code: 'st', nativeName: 'Sesotho', direction: 'ltr' },
  { code: 'tn', nativeName: 'Setswana', direction: 'ltr' },
  { code: 'pcm', nativeName: 'Naijá', direction: 'ltr' },
  { code: 'wo', nativeName: 'Wolof', direction: 'ltr' },
  { code: 'ak', nativeName: 'Akan', direction: 'ltr' },
  { code: 'ee', nativeName: 'Eʋegbe', direction: 'ltr' },
  { code: 'lg', nativeName: 'Luganda', direction: 'ltr' },
  { code: 'sn', nativeName: 'chiShona', direction: 'ltr' },
  { code: 'om', nativeName: 'Afaan Oromoo', direction: 'ltr' },
  { code: 'dv', nativeName: 'ދިވެހި', direction: 'rtl' },
  { code: 'ceb', nativeName: 'Sinugboanong Binisaya', direction: 'ltr' },
]);

const RTL_LANGUAGES = new Set(LANGUAGE_CATALOG.filter((language) => language.direction === 'rtl').map((language) => language.code));
export const LANGUAGE_BY_CODE = Object.freeze(Object.fromEntries(LANGUAGE_CATALOG.map((language) => [language.code, language])));

export const LANGS = Object.freeze(Object.keys(DICTS));
export { DICTS };

export const isRtl = (lang) => {
  const parts = String(lang || '').trim().replace(/_/g, '-').split('-');
  const script = parts.find((part) => /^[A-Za-z]{4}$/.test(part));
  if (script) return ['Arab', 'Hebr', 'Thaa', 'Nkoo', 'Adlm', 'Syrc'].includes(script);
  return RTL_LANGUAGES.has((parts[0] || '').toLowerCase());
};

/* A Telegram language_code to one of ours (English when unknown). */
export function pickLang(code) {
  const normalized = String(code || '').trim().toLowerCase().replace(/_/g, '-');
  if (LANGS.includes(normalized)) return normalized;
  const base = normalized.split('-')[0];
  return LANGS.includes(base) ? base : 'en';
}

export function num(lang, n) {
  const s = String(n);
  const code = String(lang || '').toLowerCase().split(/[-_]/)[0];
  const digits = code === 'fa' || code === 'ps' ? '۰۱۲۳۴۵۶۷۸۹' : code === 'ar' ? '٠١٢٣٤٥٦٧٨٩' : null;
  return digits ? s.replace(/[0-9]/g, (d) => digits[Number(d)]) : s;
}

export function t(lang, key, vars) {
  const dict = DICTS[lang] || en;
  let s = dict[key];
  if (s === undefined) s = en[key];
  if (s === undefined) return key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => {
    const v = vars[k];
    if (v === undefined || v === null) return m;
    return typeof v === 'number' ? num(lang, v) : String(v);
  });
}

export const GAME_ICONS = { ttt: '❌⭕', bg: '🎲', hokm: '🃏', codeword: '🔤', fusion: '🧩', ludo: '🚩', chess: '♟', reversi: '⚫⚪', dots: '✏️', rps: '✊', haft: '🎴', checkers: '👑', domino: '🔢', sea: '🚢', four: '🟡', mancala: '🌱', yacht: '🎲', mines: '💣',
  pasur: '♣️', shelem: '👑', poker: '🪙', hearts: '♥️', spades: '♠️', gin: '🍸', bluff: '🤥', big2: '2️⃣', crib: '🧮', truco: '🗡', fish: '🐟', maid: '👸',
  pool: '🎱', darts: '🎯', bowling: '🎳', golf: '⛳', penalty: '⚽', hoops: '🏀', carrom: '🔴', archery: '🏹', tanks: '💥', arena: '⚔️', cups: '🥤', skee: '🌀', slide: '🥏',
  letters: '🔠', wordhunt: '🔎', estate: '🏙️', realm: '🚩', gems: '💎', polys: '🧩', go: '⚪', legion: '🏰',
  draw: '✏️', trivia: '🧠', bingo: '🔢', blanks: '💬', island: '🏝️', tiles: '🀄', bubble: '🫧', burst: '🟪', hop: '🏀', dungeon: '🏚️',
  wolf: '🐺', council: '🗡️' };
