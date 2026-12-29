// The Mini App's side of the shared strings (tgcloud/lib/i18n): the current language, RTL, digits.
import { isRtl, num, pickLang, t as translate } from '../tgcloud/lib/i18n/index.js';

let current = 'en';

export function setLang(lang: string) {
  current = pickLang(lang);
  const root = document.documentElement;
  root.lang = current;
  root.dir = isRtl(current) ? 'rtl' : 'ltr';
}

export const lang = () => current;
export const t = (key: string, vars?: Record<string, string | number>) => translate(current, key, vars);
export const has = (key: string) => translate(current, key) !== key;
export const n = (x: number | string) => {
  const value = typeof x === 'number' ? x : Number(x);
  if (!Number.isFinite(value)) return num(current, x);
  try { return new Intl.NumberFormat(current).format(value); } catch { return num(current, x); }
};

export function formatDate(value: Date | number | string, options?: Intl.DateTimeFormatOptions): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  try { return new Intl.DateTimeFormat(current, options).format(date); } catch { return date.toLocaleDateString(); }
}

export function formatTime(value: Date | number | string, options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }): string {
  return formatDate(value, options);
}
export const rtl = () => isRtl(current);
export { pickLang };
