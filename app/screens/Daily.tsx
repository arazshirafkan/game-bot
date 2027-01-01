// The home screen's strip of the day: the gift that grows with every day one comes back, three quests, and the owner's news.
import { useEffect, useState } from 'preact/hooks';
import { n, t } from '../i18n';
import { Coins, mine, type MyPage, setMine, social } from '../social';
import { call, haptic } from '../tg';
import { Icon, toast } from '../ui';

export function Daily() {
  const page = mine.use();
  const [busy, setBusy] = useState(false);
  if (!page) return null;
  const d = page.daily;
  const take = async (what: 'daily' | 'quest', id?: string) => {
    if (busy) return;
    setBusy(true);
    const r = await social<{ coins: number; me: MyPage }>(what, id ? { id } : {});
    setBusy(false);
    if (!r) return;
    setMine(r.me);
    if (r.coins) { haptic.success(); toast(t('so_got_coins', { n: r.coins }), 'good'); }
  };
  return (
    <div class="daily card">
      <button class={`gift${d.gift ? ' ready' : ''}`} disabled={!d.gift || busy} onClick={() => take('daily')}>
        <span class="gift-box">{d.gift ? '🎁' : '✓'}</span>
        <b>{d.gift ? <>+<Coins n={d.gift} /></> : t('so_tomorrow')}</b>
        <small>{t('so_streak', { n: d.streak })}</small>
      </button>
      <div class="quests">
        {d.quests.map((q) => {
          const ready = q.n >= q.need && !q.got;
          return (
            <button key={q.id} class={`quest${ready ? ' ready' : ''}${q.got ? ' got' : ''}`} data-quest={q.id} disabled={!ready || busy} onClick={() => take('quest', q.id)}>
              <span class="ellipsis">{t(`q_${q.id}`)}</span>
              <i class="quest-bar"><i style={{ width: `${(q.n / q.need) * 100}%` }} /></i>
              {q.got ? <Icon name="check" size={15} /> : ready ? <b>+<Coins n={q.coins} /></b> : <small>{n(q.n)}/{n(q.need)}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Item = { id: number; text: string };
const KEY = 'news-read';
export function News() {
  const [news, setNews] = useState<Item | null>(null);
  useEffect(() => {
    call<{ news: Item | null }>('social', { do: 'news' }).then((r) => {
      let read = '';
      try { read = localStorage.getItem(KEY) || ''; } catch { /* storage blocked */ }
      if (r.news && String(r.news.id) !== read) setNews(r.news);
    }).catch(() => { /* no news then */ });
  }, []);
  if (!news) return null;
  const close = () => { try { localStorage.setItem(KEY, String(news.id)); } catch { /* until the next start */ } setNews(null); };
  return <div class="news card"><span>📣</span><p dir="auto">{news.text}</p><button class="icon-btn" aria-label={t('close')} onClick={close}><Icon name="x" size={16} /></button></div>;
}
