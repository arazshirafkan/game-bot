// The quest: a group of heroes, a vote on the way, and fights with twenty-sided dice. What happened in a round is
// shown blow by blow from the log.
import { useEffect, useState } from 'preact/hooks';
import { HEROES, quest } from '../../tgcloud/lib/games/arcade.js';
import { n, t } from '../i18n';
import type { BoardProps } from '../screens/Room';
import { haptic } from '../tg';
import { Button, TimerRing } from '../ui';
import { COLORS, nameOf } from './common';
import { Banner, useReplay } from './kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
const HERO: Record<string, string> = { knight: '🛡️', ranger: '🏹', mage: '🔮', healer: '🌿', rogue: '🗡️' };
const FOE: Record<string, string> = { slime: '🦠', bat: '🦇', goblin: '👺', ghost: '👻', troll: '🧌', spider: '🕷️', dragon: '🐉' };
const WAY: Record<string, string> = { fight: '⚔️', camp: '⛺', chest: '🧰', bridge: '🌉' };
type Shown = { foes: any[]; hp: number[] };

export default function Quest({ room, busy, move }: BoardProps) {
  const s = room.state;
  const me = room.you;
  const now = (): Shown => ({ foes: s.foes.map((f: any) => ({ ...f })), hp: s.h.map((h: any) => (h ? h.hp : 0)) });
  const [shown, setShown] = useState<Shown>(now());
  const [pop, setPop] = useState<{ on: string; text: string; cls: string; id: number } | null>(null);
  const [banner, setBanner] = useState('');
  const [on, setOn] = useState(0);
  const float = (at: string, text: string, cls: string) => setPop({ on: at, text, cls, id: Math.random() });
  const animating = useReplay(room, (e) => {
    if (e.type === 'blow') {
      float(`f${e.foe}`, e.harm ? `−${n(e.harm)}` : t('quest_miss'), e.d === 20 ? 'crit' : e.harm ? '' : 'miss');
      if (e.harm) { haptic.soft(); setShown((x) => ({ ...x, foes: x.foes.map((f) => (f.id === e.foe ? { ...f, hp: Math.max(0, f.hp - e.harm) } : f)) })); }
      return 480;
    }
    if (e.type === 'bite') {
      float(`h${e.seat}`, e.harm ? `−${n(e.harm)}` : t('quest_miss'), e.harm ? 'hurt' : 'miss');
      if (e.harm && e.seat === me) haptic.warning();
      setShown((x) => ({ ...x, hp: x.hp.map((v, i) => (i === e.seat ? Math.max(0, v - e.harm) : v)) }));
      return 480;
    }
    if (e.type === 'heal') { float(`h${e.to}`, `+${n(e.x)}`, 'heal'); setShown((x) => ({ ...x, hp: x.hp.map((v, i) => (i === e.to ? Math.min(s.h[i].max, v + e.x) : v)) })); return 300; }
    if (e.type === 'skill') { setBanner(`${nameOf(room, e.seat)}: ${t(`skill_${e.skill}`)}`); return 650; }
    if (e.type === 'down') { setBanner(t('quest_down', { name: nameOf(room, e.seat) })); return 700; }
    if (e.type === 'won') { setBanner(`🏆 ${t('quest_cleared')}`); haptic.success(); return 1000; }
    if (e.type === 'way') { setBanner(`${WAY[e.way]} ${t(`way_${e.way}`)}${e.way === 'fight' || e.way === 'camp' ? '' : ` 🎲 ${n(e.d)}: ${t(e.d >= (e.way === 'chest' ? 8 : 11) ? 'quest_lucky' : 'quest_unlucky')}`}`); return 1700; }
    if (e.type === 'meet') { setBanner(''); setShown(now()); haptic.medium(); return 250; }
    return 0;
  }, () => { setShown(now()); setBanner(''); setPop(null); });
  const foes = shown.foes.filter((f) => f.hp > 0);
  useEffect(() => { if (!foes.some((f) => f.id === on) && foes[0]) setOn(foes[0].id); }, [shown]);
  const mine = me >= 0 && !!room.open?.includes(me) && !animating;
  const h = me >= 0 ? s.h[me] : null;
  const act = (a: Record<string, unknown>) => { haptic.medium(); move(a); };
  const Pop = ({ at }: { at: string }) => (pop?.on === at ? <em key={pop.id} class={`quest-pop ${pop.cls}`}>{pop.text}</em> : null);
  return (
    <div class="hf tale">
      <div class="quest-top">
        <div class="quiz-steps">{Array.from({ length: quest.FLOORS }, (_, i) => <i key={i} class={i < s.floor ? 'done' : i === s.floor ? 'now' : ''} />)}</div>
        <span class="chip gold">💰 {n(s.gold)}</span>
        {room.status === 'playing' && <TimerRing key={`${s.phase}${s.floor}${s.round}`} left={room.left} total={room.turnSec} size={34} />}
      </div>
      <div class={`quest-scene floor-${s.floor}`}>
        {s.phase === 'hero' ? <p class="quest-story">{t('quest_intro')}</p> : s.phase === 'way' && !animating ? <p class="quest-story">{t('quest_ways')}</p> : (
          <div class="quest-foes">{shown.foes.map((f) => (
            <button key={f.id} class={`foe${f.hp <= 0 ? ' dead' : ''}${on === f.id && mine ? ' on' : ''} ${f.kind}`} disabled={f.hp <= 0} onClick={() => { haptic.select(); setOn(f.id); }}>
              <i>{FOE[f.kind]}</i><Pop at={`f${f.id}`} />
              <div class="progress hp"><i style={{ width: `${(f.hp / f.max) * 100}%` }} /></div><small>{n(f.hp)}</small>
            </button>
          ))}</div>
        )}
        <Banner text={banner} />
      </div>
      <div class="quest-party">
        {(s.active as number[]).map((i) => {
          const x = s.h[i];
          const p = s.picks[i];
          return (
            <div key={i} class={`qhero${i === me ? ' me' : ''}${x && shown.hp[i] <= 0 ? ' dead' : ''}`} style={{ '--c': COLORS[i] } as any}>
              <i>{x ? HERO[x.kind] : '❔'}</i><Pop at={`h${i}`} />
              <b class="ellipsis"><bdi>{nameOf(room, i)}</bdi></b>
              {x && <><div class="progress hp"><i style={{ width: `${(shown.hp[i] / x.max) * 100}%` }} /></div><small>❤️{n(shown.hp[i])} ✨{n(x.mp)}</small></>}
              {p !== null && !animating && <span class="hero-ok">{typeof p === 'string' && WAY[p] ? WAY[p] : '✓'}</span>}
            </div>
          );
        })}
      </div>
      {mine && s.phase === 'hero' && (
        <div class="qhero-pick">{Object.entries(HEROES).map(([k, x]: [string, any]) => (
          <button key={k} data-hero={k} disabled={busy} onClick={() => act({ type: 'hero', kind: k })}><i>{HERO[k]}</i><span><b>{t(`hero_${k}`)}</b><small>{t(`skill_${x.skill}`)}: {t(`skill_${x.skill}_x`)}</small></span><small dir="ltr">❤️{n(x.hp)} ✨{n(x.mp)}</small></button>
        ))}</div>
      )}
      {mine && s.phase === 'way' && <div class="qhero-pick">{(s.ways as string[]).map((w) => <button key={w} data-way={w} disabled={busy} onClick={() => act({ type: 'way', way: w })}><i>{WAY[w]}</i><span><b>{t(`way_${w}`)}</b><small>{t(`way_${w}_x`)}</small></span></button>)}</div>}
      {mine && s.phase === 'fight' && h && (
        <div class="quest-acts">
          <Button disabled={busy} onClick={() => act({ type: 'do', do: 'hit', on })}>⚔️ {t('quest_hit')}</Button>
          <Button kind="secondary" disabled={busy || h.mp < HEROES[h.kind as 'mage'].cost} onClick={() => act({ type: 'do', do: 'skill', on })}>{HERO[h.kind]} {t(`skill_${HEROES[h.kind as 'mage'].skill}`)} ✨{n(HEROES[h.kind as 'mage'].cost)}</Button>
          <Button kind="secondary" disabled={busy} onClick={() => act({ type: 'do', do: 'guard', on })}>🛡️ {t('quest_guard')}</Button>
          <Button kind="secondary" disabled={busy || !h.potions} onClick={() => act({ type: 'do', do: 'potion', on })}>🧪 {t('quest_potion')} {n(h.potions)}</Button>
        </div>
      )}
      <p class="hint center">{animating || room.status !== 'playing' ? ' ' : mine ? t(s.phase === 'fight' ? 'quest_choose' : s.phase === 'way' ? 'quest_vote' : 'quest_hero') : h && h.hp <= 0 ? t('quest_fallen') : t('quest_wait')}</p>
    </div>
  );
}
