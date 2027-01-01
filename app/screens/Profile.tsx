// Profile: the player's stats per game.
import { useEffect, useState } from 'preact/hooks';
import { BEST_GAMES, DRAW_GAMES, GAMES, useApp } from '../ctx';
import { n, t } from '../i18n';
import { call } from '../tg';
import { Badges, Coins, Honors, LevelBar, mine, type MyPage, setMine, social } from '../social';
import { Avatar, Button, GameArt, Icon, Spinner } from '../ui';
import { History } from './Games';

type Stat = { played: number; wins: number; losses: number; draws: number; score: number };

export function Profile() {
  const { me, go } = useApp();
  const page = mine.use();
  const [name, setName] = useState<string | null>(null);
  const [games, setGames] = useState<Record<string, Stat> | null>(null);
  useEffect(() => {
    call('profile').then((p) => setGames(p.games || {})).catch(() => setGames({}));
  }, []);
  const empty: Stat = { played: 0, wins: 0, losses: 0, draws: 0, score: 0 };
  const total = games ? Object.entries(games).filter(([g]) => !BEST_GAMES.includes(g)).reduce((s, [, v]) => s + v.score, 0) : 0;
  const played = games ? Object.values(games).reduce((s, v) => s + v.played, 0) : 0;

  return (
    <div class="screen-in">
      <div class="profile-head card">
        <Avatar name={page?.name || me.name} size="xl" look={page?.look} seed={page?.code || me.id} />
        {name === null ? <h1><button class="my-name" aria-label={t('so_rename')} onClick={() => setName(page?.nick || '')}><bdi>{page?.name || me.name}</bdi><Icon name="pencil" size={16} /></button></h1> : (
          <form class="line-form" onSubmit={async (e) => { e.preventDefault(); const r = await social<MyPage>('name', { name }); if (r) { setMine(r); setName(null); } }}>
            <input value={name} maxLength={20} placeholder={me.name} aria-label={t('so_rename')} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
            <Button small>{t('so_save')}</Button>
          </form>
        )}
        {page && <span class="hint" dir="ltr">#{page.code}</span>}
        {page && <LevelBar page={page} />}
        <div class="row" style={{ justifyContent: 'center' }}>
          <span class="chip gold">⭐ {t('points_short', { n: total })}</span>
          <span class="chip">🎮 {n(played)}</span>
          {page && <span class="chip"><Coins n={page.coins} /></span>}
        </div>
        <Button small kind="secondary" onClick={() => go({ name: 'shop' })}>✨ {t('so_shop')}</Button>
      </div>
      {page && <><div class="section-title">{t('so_badges')}</div><div class="card badge-card"><Badges page={page} /></div><div style={{ height: '12px' }} /><Honors page={page} /></>}
      <History />
      {!games && <div class="center-pad"><Spinner /></div>}
      <div class="stack" style={{ marginTop: '14px' }}>
        {games && !GAMES.some((g) => games[g]) && <p class="hint center">{t('lb_empty')}</p>}
        {games && GAMES.filter((g) => games[g]).map((g) => {
          const s = games[g] || empty;
          const cells = BEST_GAMES.includes(g)
            ? [['pr_played', s.played], ['pr_best', s.score]]
            : g === 'codeword'
              ? [['pr_played', s.played], ['pr_wins', s.wins], ['pr_points', s.score]]
              : [['pr_played', s.played], ['pr_wins', s.wins], ['pr_losses', s.losses], ...(DRAW_GAMES.includes(g) ? [['pr_draws', s.draws]] : []), ['pr_points', s.score]];
          return (
            <div key={g} class="card stat-card">
              <div class="row">
                <GameArt game={g} size={40} />
                <h2>{t(`game_${g}`)}</h2>
              </div>
              <div class="stat-grid">
                {cells.map(([k, v]) => (
                  <div key={k as string}><b>{n(v as number)}</b><span>{t(k as string)}</span></div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
