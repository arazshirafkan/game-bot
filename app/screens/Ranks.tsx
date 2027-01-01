// Leaderboards: per game, global or this chat (when the app was opened from a chat).
import { useEffect, useState } from 'preact/hooks';
import { LEAGUE, RANKED_GAMES } from '../../tgcloud/lib/config.js';
import { GAMES, useApp } from '../ctx';
import { n, t } from '../i18n';
import { Coins, type Look, openPlayer, seasonName, social } from '../social';
import { call } from '../tg';
import { Avatar, GameArt, Icon, Segmented, Spinner } from '../ui';

const MEDALS = ['🥇', '🥈', '🥉'];

type Scope = 'season' | 'global' | 'chat';
type Board = { scope: string; hasChat: boolean; rank: number; me: number; season?: number; left?: number; top: { name: string; score: number; me: boolean; code: string | null; look: Look }[] };

type League = {
  tier: number; need: number; left: number; rows: { code: string; name: string; look: Look; pts: number; me: boolean }[];
  last: { tier: number; rank: number; n: number; next: number; coins: number; fresh: boolean } | null;
  clubs: { id: string; name: string; icon: string; members: number; pts: number; mine: boolean }[];
};
type Part = 'games' | 'league' | 'clubs';
let part: Part = 'games';

/* The league of the week, or the groups' table of the same week. */
function Week({ clubs }: { clubs: boolean }) {
  const { go } = useApp();
  const [l, setL] = useState<League | null>(null);
  useEffect(() => { social<League>('league').then((r) => { if (r) setL(r); }); }, []);
  if (!l) return <div class="center-pad"><Spinner /></div>;
  const days = Math.max(1, Math.ceil(l.left / 86400));
  if (clubs) return (
    <>
      <p class="hint center">{t('lg_clubs')} · {t('lg_left', { n: days })}</p>
      <div class="card list">{!l.clubs.length && <div class="center-pad hint">{t('lg_clubs_none')}</div>}{l.clubs.map((c, i) => (
        <button key={c.id} class={`list-item option club-row${c.mine ? ' me' : ''}`} disabled={!c.mine} onClick={() => go({ name: 'chat', ch: `g:${c.id}`, title: c.name })}><div class="rank">{MEDALS[i] || n(i + 1)}</div><span class="chat-icon">{c.icon}</span><span class="spacer ellipsis"><b class="ellipsis"><bdi>{c.name}</bdi></b><small class="hint">👥 {n(c.members)}</small></span><b>{n(c.pts)}</b></button>
      ))}</div>
    </>
  );
  const moved = l.last ? l.last.next - l.last.tier : 0;
  return (
    <>
      <div class={`card league tier-${l.tier}`}>
        <span class="league-art">{LEAGUE.tiers[l.tier]}</span>
        <h2>{t(`lg_${l.tier}`)}</h2>
        <small>{t('lg_left', { n: days })}</small>
        <div class="tiers" aria-hidden="true">{LEAGUE.tiers.map((x: string, i: number) => <i key={x} class={i === l.tier ? 'on' : i < l.tier ? 'past' : ''}>{x}</i>)}</div>
      </div>
      {l.last && l.last.fresh && <div class="card pad league-last"><b>{t('lg_last', { r: l.last.rank, n: l.last.n })}</b>{moved !== 0 && <span>{t(moved > 0 ? 'lg_up' : 'lg_down')}</span>}{l.last.coins > 0 && <span>+<Coins n={l.last.coins} /></span>}</div>}
      <p class="hint center">{t('lg_note', { n: LEAGUE.up, p: l.need })}</p>
      <div class="card list">{!l.rows.length && <div class="center-pad hint">{t('lg_empty')}</div>}{l.rows.map((r, i) => (
        <div key={r.code} class={`list-item${r.me ? ' me' : ''}${i < LEAGUE.up && r.pts >= l.need && l.tier < LEAGUE.tiers.length - 1 ? ' rising' : ''}`}>
          <div class="rank">{MEDALS[i] || n(i + 1)}</div>
          <button class="person-face" aria-label={r.name} onClick={() => openPlayer(r.code)}><Avatar name={r.name} size="sm" seed={r.code} look={r.look} /></button>
          <div class="spacer ellipsis"><bdi>{r.name}</bdi></div>
          <b>{n(r.pts)}</b>
        </div>
      ))}</div>
    </>
  );
}

export function Ranks() {
  const [tab, setTab] = useState<Part>(part);
  return (
    <div class="screen-in">
      <h1 class="page-title">{t('lb_title')}</h1>
      <Segmented value={tab} options={(['games', 'league', 'clubs'] as Part[]).map((value) => ({ value, label: t(`rk_${value}`) }))} onChange={(v) => { part = v; setTab(v); }} />
      <div style={{ height: '12px' }} />
      {tab === 'games' ? <Games /> : <Week key={tab} clubs={tab === 'clubs'} />}
    </div>
  );
}

function Games() {
  const [game, setGame] = useState(GAMES[0]);
  const [scope, setScope] = useState<Scope>('global');
  const ranked = RANKED_GAMES.includes(game);
  const [data, setData] = useState<Board | null>(null);

  const [hasChat, setHasChat] = useState(false);
  useEffect(() => { if (data?.hasChat) setHasChat(true); }, [data]);

  useEffect(() => {
    setData(null);
    let alive = true;
    call<Board>('leaderboard', { game, scope }).then((b) => { if (alive) setData(b); }).catch(() => alive && setData({ scope, hasChat: false, rank: 0, me: 0, top: [] }));
    return () => { alive = false; };
  }, [game, scope]);

  return (
    <>
      <label class="card game-select">
        <GameArt game={game} size={44} />
        <select value={game} aria-label={t('lb_title')} onChange={(e) => { const g = (e.target as HTMLSelectElement).value; setGame(g); if (scope === 'season' && !RANKED_GAMES.includes(g)) setScope('global'); }}>
          {GAMES.map((g) => <option key={g} value={g}>{t(`game_${g}`)}</option>)}
        </select>
        <Icon name="down" size={18} />
      </label>
      {(ranked || hasChat) && (
        <div style={{ margin: '8px 0 4px' }}>
          <Segmented value={scope} options={[...(ranked ? [{ value: 'season' as Scope, label: t('lb_season') }] : []), { value: 'global' as Scope, label: t('lb_global') }, ...(hasChat ? [{ value: 'chat' as Scope, label: t('lb_chat') }] : [])]} onChange={setScope} />
        </div>
      )}
      {data?.scope === 'season' && <p class="hint center">{t('lb_season_note', { s: seasonName(data.season || 0), n: Math.max(1, Math.ceil((data.left || 0) / 86400)) })}</p>}
      <div class="card list" style={{ marginTop: '12px' }}>
        {!data && <div class="center-pad"><Spinner /></div>}
        {data && !data.top.length && <div class="center-pad hint">{t('lb_empty')}</div>}
        {data?.top.map((r, i) => (
          <div key={i} class={`list-item${r.me ? ' me' : ''}`}>
            <div class="rank">{MEDALS[i] || n(i + 1)}</div>
            <button class="person-face" disabled={!r.code} aria-label={r.name} onClick={() => openPlayer(r.code)}><Avatar name={r.name} size="sm" seed={r.code || r.name + i} look={r.look} /></button>
            <div class="spacer ellipsis"><bdi>{r.name}</bdi></div>
            <b>{n(r.score)}</b>
          </div>
        ))}
      </div>
      {data && data.rank > 0 && <p class="hint center">{t('lb_you', { rank: data.rank })} · {n(data.me)}</p>}
    </>
  );
}
