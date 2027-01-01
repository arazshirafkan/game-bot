// People, on the client: one's own page and the inbox (kept here for every screen that shows a part of them), and
// the sheet with another player's page, which opens from any avatar: openPlayer(code).
import { useEffect, useState } from 'preact/hooks';
import { itemOf, levelStart, REPORT_REASONS, SHOP } from '../tgcloud/lib/config.js';
import { useApp } from './ctx';
import { lang, n, t } from './i18n';
import { call, haptic } from './tg';
import { Avatar, Button, GameArt, Icon, Spinner, toast } from './ui';
import { errorText } from './useRoom';

export type Look = { face?: string; frame?: string; bubble?: string; table?: string };
export type Person = { code: string; name: string; look: Look; level?: number; online?: boolean; room?: string | null };
export type Badge = { id: string; icon: string; n: number; need: number };
export type Page = Person & {
  xp: number; level: number; done: number; wins: number; friends: number; badges: Badge[]; honors: { s: number; g: string; r: number }[];
  games: { game: string; played: number; wins: number }[]; rated: { game: string; rating: number; played: number; wins: number }[];
};
export type Quest = { id: string; need: number; coins: number; n: number; got: boolean };
export type MyPage = Page & { nick: string; coins: number; items: string[]; daily: { left: number; gift: number; streak: number; quests: Quest[] }; showOnline: boolean; calls: boolean; invited: number; muted: number; won: { s: number; g: string; r: number }[] };
export type Head = { id: number; me: boolean; name: string; text: string; phrase: number; at: number };
export type Club = { id: string; name: string; icon: string; members: number; mine?: boolean };
export type Inbox = { code: string; friends: Person[]; asks: Person[]; heads: Record<string, Head>; clubs: Club[] };

/* A call to endpoints/social; the refusal is shown, and gives null. */
export async function social<T>(what: string, input: Record<string, unknown> = {}): Promise<T | null> {
  try {
    return await call<T>('social', { do: what, ...input });
  } catch (e) {
    toast(errorText(e), 'bad');
    return null;
  }
}

/* A value several screens look at. */
function store<T>() {
  let value: T | null = null;
  const all = new Set<(v: T | null) => void>();
  return {
    get: () => value,
    set(v: T | null) { value = v; all.forEach((f) => f(v)); },
    use() {
      const [v, set] = useState(value);
      useEffect(() => { all.add(set); set(value); return () => { all.delete(set); }; }, []);
      return v;
    },
  };
}
export const mine = store<MyPage>();
export const inbox = store<Inbox>();
export const setMine = (p: MyPage | null) => {
  if (!p) return;
  mine.set(p);
  for (const h of p.won || []) toast(`🌟 ${t('so_honor', { r: h.r, game: t(`game_${h.g}`) })}`, 'good');
};
export const loadMine = () => call<MyPage>('social', { do: 'me' }).then(setMine).catch(() => { /* the next screen asks again */ });
export const loadInbox = () => call<Inbox>('social', { do: 'friends' }).then(inbox.set).catch(() => { /* the next round */ });

/* ---------- what has been read, on this device ---------- */

const SEEN = 'chat-seen';
const seen = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(SEEN) || '{}'); } catch { return {}; } };
export function markSeen(ch: string, id: number) {
  const s = seen();
  if ((s[ch] || 0) >= id) return;
  try { localStorage.setItem(SEEN, JSON.stringify({ ...s, [ch]: id })); } catch { /* storage blocked */ }
}
export const isFresh = (ch: string, h?: Head) => !!h && !h.me && h.id > (seen()[ch] || 0);
/* friends and groups that wait for an answer (the public chat doesn't count) */
export const waitingFor = (b: Inbox | null) => (b ? b.asks.length + Object.entries(b.heads).filter(([ch, h]) => ch !== 'l' && isFresh(ch, h)).length : 0);

/* ---------- small pieces ---------- */

export const Coins = ({ n: x }: { n: number }) => <span class="coins"><i />{n(x)}</span>;
export const PersonRow = ({ p, children, note }: { p: Person; children?: preact.ComponentChildren; note?: preact.ComponentChildren }) => (
  <div class="list-item person">
    <button class="person-face" aria-label={p.name} onClick={() => { haptic.tap(); openPlayer(p.code); }}><Avatar name={p.name} look={p.look} seed={p.code} online={p.online} /></button>
    <div class="spacer ellipsis"><b class="ellipsis"><bdi>{p.name}</bdi></b>{note && <small class="hint ellipsis">{note}</small>}</div>
    {children}
  </div>
);
export const seasonName = (s: number) => `${n(Math.floor(s / 100))}/${n(String(s % 100).padStart(2, '0'))}`;

export function LevelBar({ page }: { page: Page }) {
  const [a, b] = [levelStart(page.level), levelStart(page.level + 1)];
  return <div class="level"><b>{t('so_level', { n: page.level })}</b><div class="progress"><i style={{ width: `${Math.round(((page.xp - a) / (b - a)) * 100)}%` }} /></div><small class="hint">{n(page.xp - a)}/{n(b - a)}</small></div>;
}
export function Badges({ page }: { page: Page }) {
  return (
    <div class="badges">
      {page.badges.map((b) => {
        const has = b.n >= b.need;
        return <button key={b.id} class={has ? 'has' : ''} onClick={() => { haptic.tap(); toast(`${t(`bd_${b.id}`)}${has ? ' ✓' : ` (${n(b.n)}/${n(b.need)})`}`); }}><i>{b.icon}</i></button>;
      })}
    </div>
  );
}
export function Honors({ page }: { page: Page }) {
  if (!page.honors.length && !page.rated.length) return null;
  return (
    <div class="card list">
      {page.honors.slice().reverse().map((h) => <div key={`${h.s}${h.g}`} class="list-item"><GameArt game={h.g} size={34} /><span class="spacer ellipsis">{t(`game_${h.g}`)}</span><span class="chip gold">{['🥇', '🥈', '🥉'][h.r - 1]} {seasonName(h.s)}</span></div>)}
      {page.rated.map((r) => <div key={r.game} class="list-item"><GameArt game={r.game} size={34} /><span class="spacer ellipsis">{t(`game_${r.game}`)}</span><span class="chip brand">{t('so_rating', { n: r.rating })}</span></div>)}
    </div>
  );
}

/* ---------- another player's page ---------- */

let show: (code: string) => void = () => {};
export const openPlayer = (code: string | null | undefined) => { if (code) show(code); };

type Other = Page & { versus: { wins: number; losses: number; draws: number } | null; me: boolean; bond: string; blocked: boolean };

export function PlayerSheet() {
  const { go } = useApp();
  const [code, setCode] = useState('');
  const [p, setP] = useState<Other | null>(null);
  const [step, setStep] = useState(''); /* '', report, gift, block */
  useEffect(() => { show = (c) => { setP(null); setStep(''); setCode(c); }; return () => { show = () => {}; }; }, []);
  useEffect(() => {
    if (!code) return;
    social<Other>('player', { code }).then((r) => { if (r) setP(r); else setCode(''); });
  }, [code]);
  if (!code) return null;
  const close = () => setCode('');
  const friend = async (on: boolean) => {
    const r = await social<{ bond: string }>('friend', { code, on });
    if (!r || !p) return;
    setP({ ...p, bond: r.bond });
    toast(t(on ? (r.bond === 'friends' ? 'so_now_friends' : 'so_asked') : 'so_removed'), 'good');
    loadInbox();
  };
  const block = async (on: boolean) => {
    if (!(await social('block', { code, on })) || !p) return;
    setP({ ...p, blocked: on, bond: 'none' });
    setStep('');
    toast(t(on ? 'so_blocked' : 'so_unblocked'));
    loadInbox();
  };
  const report = async (reason: string) => {
    if (!(await social('report', { code, reason }))) return;
    toast(t('so_reported'), 'good');
    await block(true);
  };
  const gift = async (id: string) => {
    const r = await social<MyPage>('gift', { code, id });
    if (!r) return;
    setMine(r);
    setStep('');
    haptic.success();
    toast(t('so_gift_sent'), 'good');
  };
  return (
    <div class="overlay player-overlay" onClick={close}>
      <div class="sheet player-sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
        {!p ? <div class="center-pad"><Spinner /></div> : (
          <>
            <header>
              <Avatar name={p.name} look={p.look} seed={p.code} size="lg" online={p.online} />
              <div class="ellipsis"><h2 class="ellipsis"><bdi>{p.name}</bdi></h2><span class="hint" dir="ltr">#{p.code}</span></div>
              <div class="spacer" />
              <button class="icon-btn" aria-label={t('close')} onClick={close}><Icon name="x" size={18} /></button>
            </header>
            {step === '' && (
              <>
                <LevelBar page={p} />
                <div class="stat-grid three"><div><b>{n(p.done)}</b><span>{t('so_games')}</span></div><div><b>{n(p.wins)}</b><span>{t('pr_wins')}</span></div><div><b>{n(p.friends)}</b><span>{t('so_friends')}</span></div></div>
                {p.versus && <div class="versus"><small class="hint">{t('vs_you')}</small><b><span class="won">{n(p.versus.wins)}</span><i>:</i><span class="lost">{n(p.versus.losses)}</span></b>{p.versus.draws > 0 && <small class="hint">{t('pr_draws')}: {n(p.versus.draws)}</small>}</div>}
                <Badges page={p} />
                <Honors page={p} />
                {!p.me && (
                  <div class="player-acts">
                    {!p.blocked && p.bond === 'none' && <Button block onClick={() => friend(true)}><Icon name="user" size={18} />{t('so_add')}</Button>}
                    {p.bond === 'asked' && <Button kind="secondary" block onClick={() => friend(false)}>{t('so_take_back')}</Button>}
                    {p.bond === 'asks' && <Button block onClick={() => friend(true)}><Icon name="check" size={18} />{t('so_accept')}</Button>}
                    {p.bond === 'friends' && <>
                      <Button block onClick={() => { close(); go({ name: 'chat', ch: `d:${p.code}`, title: p.name }); }}><Icon name="chat" size={18} />{t('so_message')}</Button>
                      <Button kind="secondary" block onClick={() => { loadMine(); setStep('gift'); }}>🎁 {t('so_gift')}</Button>
                      <Button kind="ghost" small onClick={() => friend(false)}>{t('so_unfriend')}</Button>
                    </>}
                    {p.blocked ? <Button kind="secondary" block onClick={() => block(false)}>{t('so_unblock')}</Button> : (
                      <div class="row two"><Button kind="ghost" small onClick={() => setStep('block')}>{t('so_block')}</Button><Button kind="ghost" small onClick={() => setStep('report')}>{t('so_report')}</Button></div>
                    )}
                  </div>
                )}
              </>
            )}
            {step === 'block' && <div class="stack"><p>{t('so_block_what')}</p><Button kind="danger" block onClick={() => block(true)}>{t('so_block')}</Button><Button kind="ghost" block onClick={() => setStep('')}>{t('back')}</Button></div>}
            {step === 'report' && <div class="stack"><p>{t('so_report_what')}</p>{REPORT_REASONS.map((r: string) => <Button key={r} kind="secondary" block onClick={() => report(r)}>{t(`so_r_${r}`)}</Button>)}<Button kind="ghost" block onClick={() => setStep('')}>{t('back')}</Button></div>}
            {step === 'gift' && <div class="stack"><GiftShelf onPick={gift} /><Button kind="ghost" block onClick={() => setStep('')}>{t('back')}</Button></div>}
          </>
        )}
      </div>
    </div>
  );
}

function GiftShelf({ onPick }: { onPick: (id: string) => void }) {
  const me = mine.use();
  const [pick, setPick] = useState('');
  return (
    <>
      <div class="row"><b class="spacer">{t('so_gift_pick')}</b>{me && <Coins n={me.coins} />}</div>
      <div class="shelf">{(SHOP.face as Item[]).concat(SHOP.frame as Item[]).filter((i) => i.price).map((i) => <ItemTile key={i.id} id={i.id} on={pick === i.id} onClick={() => setPick(i.id)} price={i.price} dim={!!me && me.coins < i.price} />)}</div>
      <Button block disabled={!pick || !me || me.coins < (itemOf(pick)?.price || 0)} onClick={() => onPick(pick)}>🎁 {t('so_gift_send')}</Button>
    </>
  );
}

export type Item = { id: string; art?: string; price: number; slot?: string };
export function ItemTile({ id, on, own, price, dim, onClick }: { id: string; on?: boolean; own?: boolean; price?: number; dim?: boolean; onClick: () => void }) {
  const it = itemOf(id) as Item;
  return (
    <button class={`item${on ? ' on' : ''}${dim ? ' dim' : ''}`} data-item={id} onClick={() => { haptic.select(); onClick(); }}>
      {it.slot === 'face' ? <span class="item-face">{it.art}</span> : it.slot === 'frame' ? <Avatar name="" seed="frame" look={{ frame: id, face: 'cat' }} /> : <span class={`item-${it.slot} ${it.slot === 'table' ? 'tbl' : 'bub'}-${id}`} />}
      {own ? <small>✓</small> : price ? <small><Coins n={price} /></small> : <small>{t('so_free')}</small>}
    </button>
  );
}

/* "3 min", "2 h", "5 d" ago, in the reader's digits. */
export function ago(at: number) {
  const s = Math.max(0, Math.floor(Date.now() / 1000) - at);
  const [v, k] = s < 3600 ? [Math.max(1, Math.floor(s / 60)), 'min'] : s < 86400 ? [Math.floor(s / 3600), 'hour'] : [Math.floor(s / 86400), 'day'];
  return t(`so_${k}`, { n: v });
}
export const clock = (at: number) => new Date(at * 1000).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' });
