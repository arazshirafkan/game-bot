/*
 * Languages: en, fr, ru, fa. t(lang, key, vars) fills {placeholders}; numbers in vars come out in
 * the language's digits (Persian digits for fa). Missing keys fall back to English. Shared by the
 * bot and the Mini App. No Intl: the platform's isolate doesn't have it.
 */
import en from './en.js';
import fa from './fa.js';
import fr from './fr.js';
import ru from './ru.js';
import { LANGUAGE_BY_CODE, LANGUAGE_CATALOG, RTL_LANGUAGES } from './languages.js';

export const LANGS = ['en', 'fr', 'ru', 'fa'];
const DICTS = { en, fr, ru, fa };

export { LANGUAGE_BY_CODE, LANGUAGE_CATALOG };

export const isRtl = (lang) => RTL_LANGUAGES.has(String(lang || '').toLowerCase().split(/[-_]/)[0]);

/* A Telegram language_code to one of ours (English when unknown). */
export function pickLang(code) {
  const c = String(code || '').trim().toLowerCase().replace(/_/g, '-').split('-')[0];
  return LANGS.includes(c) ? c : 'en';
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
