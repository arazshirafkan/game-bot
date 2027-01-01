// Flick football: pull one of your own discs back and let go. Shots are the server's simulation shown again.
import { useState } from 'preact/hooks';
import { FL, flick, FORMS, flickSeat } from '../../tgcloud/lib/games/pool.js';
import { n, t } from '../i18n';
import type { BoardProps } from '../screens/Room';
import { haptic } from '../tg';
import { Button } from '../ui';
import { myTurn } from '../useRoom';
import { COLORS, nameOf, TablePlayers, turnLine } from './common';
import { Banner, useReplay } from './kit';
import { Scene, type Spot, useShots } from './sim';

/* eslint-disable @typescript-eslint/no-explicit-any */
const MAX = 34; /* how far one pulls for the whole strength */

function Pitch() {
  return (
    <>
      <rect width={FL.w} height={FL.h} fill="#0d5b34" />
      {Array.from({ length: 10 }, (_, i) => <rect key={i} x="0" y={7 + i * 10.6} width={FL.w} height="5.3" fill="#fff" opacity=".055" />)}
      {[[1, 7, 74, 106], [20, 7, 36, 16], [20, 97, 36, 16]].map(([x, y, w, h]) => <rect key={y + w} x={x} y={y} width={w} height={h} class="pitch-line" />)}
      <line x1="1" x2="75" y1="60" y2="60" class="pitch-line" /><circle cx="38" cy="60" r="11" class="pitch-line" />
      {(FL.walls as number[][]).map(([x0, y0, x1, y1]) => <rect key={`${x0}${y0}`} x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="#083d23" />)}
      {[0, 113].map((y) => <rect key={y} x="25" y={y} width="26" height="7" class="goal-net" />)}
    </>
  );
}
function Disc({ x, y, seat, no }: { x: number; y: number; seat: number; no?: number }) {
  return <g transform={`translate(${x} ${y})`}><ellipse cx=".5" cy="1" rx={FL.r} ry={FL.r} opacity=".3" /><circle r={FL.r} fill={COLORS[seat ? 0 : 3]} class="ball" stroke="#fff" stroke-width=".7" /><circle r={FL.r * 0.55} fill="#fff" opacity=".22" />{no !== undefined && <text y="1.5" class="disc-n">{no}</text>}</g>;
}

export default function Flick({ room, busy, move }: BoardProps) {
  const s = room.state;
  const me = Math.max(room.you, 0);
  const flip = me === 1;
  const at = (x: number, y: number): [number, number] => (flip ? [FL.w - x, FL.h - y] : [x, y]);
  const [banner, setBanner] = useState('');
  const [pull, setPull] = useState<{ id: number; x: number; y: number; px: number; py: number } | null>(null);
  const [form, setForm] = useState(0);
  const { spots, play, clear } = useShots((e) => { if (e.t === 'hit' && e.v > 0.6) haptic.soft(); });
  const animating = useReplay(room, (e) => {
    if (e.type === 'shot') {
      const from = (e.from as Spot[]).map(([id, x, y]) => ({ id, x, y, r: id ? FL.r : FL.br, m: id ? 1.6 : 0.6 } as any));
      const b = from.find((q) => q.id === e.ball);
      [b.vx, b.vy] = e.v;
      return play(FL, from);
    }
    if (e.type === 'goal') { setBanner(`⚽ ${t('flick_goal', { name: nameOf(room, e.seat) })}`); if (e.seat === me) haptic.success(); else haptic.error(); return 1900; }
    if (e.type === 'kickoff') { clear(); setBanner(''); return 200; }
    return 0;
  }, () => { clear(); setBanner(''); });
  const mine = myTurn(room) && !animating && s.phase === 'play';
  const balls: Spot[] = spots || s.balls;
  const down = (a: number, b: number) => {
    const [x, y] = at(a, b);
    const own = (s.balls as Spot[]).filter(([id]) => flickSeat(id) === me).sort((p, q) => (p[1] - x) ** 2 + (p[2] - y) ** 2 - (q[1] - x) ** 2 - (q[2] - y) ** 2)[0];
    if ((own[1] - x) ** 2 + (own[2] - y) ** 2 > 90) return;
    haptic.select();
    setPull({ id: own[0], x: own[1], y: own[2], px: own[1], py: own[2] });
  };
  const drag = (a: number, b: number) => { const [px, py] = at(a, b); setPull((p) => p && { ...p, px, py }); };
  const len = pull ? Math.min(MAX, Math.hypot(pull.px - pull.x, pull.py - pull.y)) : 0;
  const angle = pull ? Math.atan2(pull.y - pull.py, pull.x - pull.px) : 0;
  const up = () => {
    if (!pull) return;
    if (len > 4 && !busy) { haptic.medium(); move({ type: 'shot', id: pull.id, a: angle, p: Math.max(0.05, len / MAX) }); }
    setPull(null);
  };
  if (s.phase === 'form') {
    const ready = room.you >= 0 && s.ready[me];
    return (
      <div class="hf">
        <TablePlayers room={room} calm note={(i) => (s.ready[i] ? '✓' : '…')} />
        <p class="hint center">{t(ready ? 'flick_wait' : 'flick_form')}</p>
        <div class="forms">{FORMS.map((f: number[][], i: number) => (
          <button key={i} data-form={i} disabled={!!ready || room.you < 0} class={form === i ? 'on' : ''} onClick={() => { haptic.select(); setForm(i); }}>
            <svg viewBox="0 56 76 64"><Pitch />{f.map(([x, y], k) => <Disc key={k} x={x} y={y} seat={me} />)}</svg><b>{t(`flick_form_${i}`)}</b>
          </button>
        ))}</div>
        {room.you >= 0 && <div class="acts"><Button disabled={busy || !!ready} onClick={() => { haptic.medium(); move({ type: 'form', form }); }}>{t('flick_ready')}</Button></div>}
      </div>
    );
  }
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  return (
    <div class="hf">
      <TablePlayers room={room} note={(i) => <>⚽ {n(s.pts[i])}/{n(flick.GOALS)}</>} />
      <div class="cloth cloth-flick">
        <Scene w={FL.w} h={FL.h} cls="tbl-flick" onDown={mine ? down : undefined} onMove={mine ? drag : undefined} onUp={up}>
          <Pitch />
          {pull && len > 4 && (() => { const [a, b] = at(pull.x, pull.y); const [c, d] = at(pull.x + ux * (8 + len * 1.1), pull.y + uy * (8 + len * 1.1)); return <><line x1={a} y1={b} x2={c} y2={d} class="aim-line" /><circle cx={a} cy={b} r={FL.r + 1.5 + len / 12} class="aim-ghost" /></>; })()}
          {balls.map(([id, x, y]) => { const [a, b] = at(x, y); return id ? <Disc key={id} x={a} y={b} seat={flickSeat(id)} no={id % 10} /> : <g key={id} transform={`translate(${a} ${b})`}><circle r={FL.br} fill="#fff" class="ball" /><path d="M0-1.1 1.05-.34.65.89H-.65L-1.05-.34Z" fill="#1c1f2b" /></g>; })}
          {mine && !pull && balls.filter(([id]) => flickSeat(id) === me).map(([id, x, y]) => { const [a, b] = at(x, y); return <circle key={`r${id}`} cx={a} cy={b} r={FL.r + 1.2} class="can-flick" />; })}
        </Scene>
        <Banner text={banner} />
      </div>
      <p class="hint center turn-line">{animating ? ' ' : mine ? t('flick_hint') : turnLine(room)}{!animating && ` (${n(Math.max(0, flick.FLICKS - s.shots))})`}</p>
    </div>
  );
}
