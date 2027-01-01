// A knock-out tournament: who is in, the rounds as they stand, and the button to one's own match.
import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../ctx';
import { n, t } from '../i18n';
import { Coins, type Look, openPlayer, social } from '../social';
import { call } from '../tg';
import { Avatar, Button, GameArt, Icon, Spinner } from '../ui';

type Match = { a: number; b: number; w: number | null; left: number };
export type Cup = { id: number; game: string; size: number; status: string; creator: boolean; in: boolean; prize: number; play: string | null; people: { name: string; code: string | null; look: Look; me: boolean }[]; tree: Match[][] };

export function CupScreen({ id }: { id: number }) {
  const { go, back } = useApp();
  const [c, setC] = useState<Cup | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => call<Cup>('social', { do: 'cup', id }).then((r) => { if (alive) setC(r); }).catch(() => { if (alive && !c) back(); });
    load();
    const timer = window.setInterval(load, 5000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [id]);
  if (!c) return <div class="center-screen"><Spinner /></div>;
  const enter = async (on: boolean) => {
    setBusy(true);
    const r = await social<Cup>('cupIn', { id, in: on });
    setBusy(false);
    if (r) { if (r.status === 'closed') back(); else setC(r); }
  };
  const rounds = Math.log2(c.size);
  const side = (m: Match, i: number) => {
    const p = c.people[i];
    return <button class={`cup-side${m.w === i ? ' won' : m.w !== null ? ' out' : ''}${p.me ? ' me' : ''}`} onClick={() => openPlayer(p.code)}><Avatar name={p.name} look={p.look} seed={p.code || p.name} size="sm" /><span class="ellipsis"><bdi>{p.name}</bdi></span>{m.w === i && <Icon name="check" size={14} />}</button>;
  };
  const champion = c.status === 'done' ? c.people[c.tree[c.tree.length - 1][0].w as number] : null;
  return (
    <div class="cup screen-in">
      <div class="lobby-head"><GameArt game={c.game} size={84} /><h1>{t(`game_${c.game}`)}</h1><p class="hint">{t(`cup_${c.status}`)}</p></div>
      <div class="chips"><span class="chip"><Icon name="users" size={14} />{n(c.people.length)}/{n(c.size)}</span><span class="chip gold"><Icon name="trophy" size={14} /><Coins n={c.prize} /></span></div>
      {champion && <div class="card cup-champion"><Avatar name={champion.name} look={champion.look} seed={champion.code || champion.name} size="lg" /><b><bdi>{champion.name}</bdi></b><span>🏆 {t('cup_champion')}</span></div>}
      {c.status === 'open' && <>
        <div class="seat-grid">{Array.from({ length: c.size }, (_, i) => { const p = c.people[i]; return <div key={i} class="seat-slot"><div class={`seat${p ? (p.me ? ' me' : '') : ' empty'}`}>{p ? <button class="person-face" onClick={() => openPlayer(p.code)}><Avatar name={p.name} look={p.look} seed={p.code || p.name} /></button> : <div class="avatar seat-empty">+</div>}<span class="ellipsis"><bdi>{p ? p.name : t('lobby_empty_seat')}</bdi></span></div></div>; })}</div>
        <p class="hint center">{t('cup_how')}</p>
        <Button block kind={c.in ? 'ghost' : 'primary'} disabled={busy} onClick={() => enter(!c.in)}>{t(c.in ? 'cup_leave' : 'cup_enter')}</Button>
      </>}
      {c.play && <Button block onClick={() => go({ name: 'room', game: c.game, room: c.play as string })}><Icon name="play" size={16} fill />{t('cup_play')}</Button>}
      {c.status === 'playing' && c.in && !c.play && <p class="hint center">{t('cup_wait')}</p>}
      {c.tree.slice().reverse().map((round, k) => {
        const r = c.tree.length - 1 - k;
        return (
          <section key={r}>
            <div class="section-title">{t(r === rounds - 1 ? 'cup_final' : r === rounds - 2 ? 'cup_semi' : 'cup_round', { n: r + 1 })}</div>
            {round.map((m, i) => <div key={i} class="card cup-match">{side(m, m.a)}<div class="vs">{m.w === null ? t('so_min', { n: Math.ceil(m.left / 60) }) : 'VS'}</div>{side(m, m.b)}</div>)}
          </section>
        );
      })}
    </div>
  );
}
