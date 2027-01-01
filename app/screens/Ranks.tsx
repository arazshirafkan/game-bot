// Leaderboards: per game, global or this chat (when the app was opened from a chat).
import { useEffect, useState } from 'preact/hooks';
import { RANKED_GAMES } from '../../tgcloud/lib/config.js';
import { GAMES } from '../ctx';
import { n, t } from '../i18n';
import { type Look, openPlayer, seasonName } from '../social';
import { call } from '../tg';
import { Avatar, GameArt, Icon, Segmented, Spinner } from '../ui';

const MEDALS = ['🥇', '🥈', '🥉'];

type Scope = 'season' | 'global' | 'chat';
type Board = { scope: string; hasChat: boolean; rank: number; me: number; season?: number; left?: number; top: { name: string; score: number; me: boolean; code: string | null; look: Look }[] };

export function Ranks() {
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
    <div class="screen-in">
      <h1 class="page-title">{t('lb_title')}</h1>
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
    </div>
  );
}
