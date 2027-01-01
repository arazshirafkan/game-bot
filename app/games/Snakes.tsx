// Snakes and ladders: a hundred squares, the way going back and forth from the bottom left. Each roll is shown as
// it happened: the die, the pawn square by square, then up the ladder or down the snake.
import { useEffect, useRef, useState } from 'preact/hooks';
import { LADDERS, SNAKES } from '../../tgcloud/lib/games/ludo.js';
import { n, t } from '../i18n';
import type { BoardProps } from '../screens/Room';
import { haptic } from '../tg';
import { Button, Die } from '../ui';
import { myTurn } from '../useRoom';
import { COLORS, TablePlayers, turnLine, useSays } from './common';
import { useReplay } from './kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
/* The middle of a square (1 to 100); 0 is beside the first one. */
function at(k: number): [number, number] {
  if (k <= 0) return [-3, 95];
  const row = Math.floor((k - 1) / 10);
  const col = (k - 1) % 10;
  return [(row % 2 ? 9 - col : col) * 10 + 5, 95 - row * 10];
}
const TINTS = ['#fff3d9', '#ffe1e6', '#dff3ff', '#e4f7df'];
const SKIN = [['#3fae5a', '#1f6f38'], ['#e2557b', '#98264a'], ['#8a63e8', '#4f2fa6'], ['#f0923a', '#a5560f']];

function Ladder({ from, to }: { from: number; to: number }) {
  const [a, b] = [at(from), at(to)];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [u, v] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const [px, py] = [-v * 1.9, u * 1.9];
  const steps = Math.round(len / 3.6);
  const line = (k: number) => `M${a[0] + px * k} ${a[1] + py * k}L${b[0] + px * k} ${b[1] + py * k}`;
  return (
    <g stroke-linecap="round" fill="none">
      <path d={line(1) + line(-1)} stroke="#6b3d14" stroke-width="1.5" />
      <path d={line(1) + line(-1)} stroke="#c98a45" stroke-width=".9" />
      <path d={Array.from({ length: steps - 1 }, (_, i) => { const k = ((i + 1) / steps) * len; return `M${a[0] + u * k + px} ${a[1] + v * k + py}L${a[0] + u * k - px} ${a[1] + v * k - py}`; }).join('')} stroke="#a8692b" stroke-width=".9" />
    </g>
  );
}
/* The body, or with `head` only the head: heads lie above every other snake. */
function Snake({ from, to, k, head = false }: { from: number; to: number; k: number; head?: boolean }) {
  const [a, b] = [at(from), at(to)];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [u, v] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const waves = Math.max(2, Math.round(len / 14));
  /* a wave from the head to the tail */
  const pts = Array.from({ length: waves * 8 + 1 }, (_, i) => { const f = i / (waves * 8); const w = Math.sin(f * waves * Math.PI) * 3.1 * (1 - f * 0.5); return [a[0] + u * f * len - v * w, a[1] + v * f * len + u * w]; });
  const d = `M${pts.map((p) => p.map((x) => x.toFixed(2)).join(' ')).join('L')}`;
  const [c, e] = SKIN[k % SKIN.length];
  return (
    <g stroke-linecap="round" stroke-linejoin="round" fill="none">
      {!head && <><path d={d} stroke={e} stroke-width="3.1" /><path d={d} stroke={c} stroke-width="2.3" /><path d={d} stroke="#fff" stroke-opacity=".5" stroke-width=".7" stroke-dasharray=".1 2.6" /></>}
      {head && <><circle cx={a[0]} cy={a[1]} r="2.5" fill={c} stroke={e} stroke-width=".5" /><circle cx={a[0] - 0.9} cy={a[1] - 0.6} r=".65" fill="#fff" /><circle cx={a[0] + 0.9} cy={a[1] - 0.6} r=".65" fill="#fff" /><circle cx={a[0] - 0.9} cy={a[1] - 0.5} r=".3" fill="#000" /><circle cx={a[0] + 0.9} cy={a[1] - 0.5} r=".3" fill="#000" /></>}
    </g>
  );
}

export default function Snakes({ room, busy, move }: BoardProps) {
  const s = room.state;
  const [pos, setPos] = useState<(number | null)[]>(s.pos);
  const [die, setDie] = useState({ v: s.die || 1, key: 0 });
  const [says, say] = useSays();
  const left = useRef<number[]>([]);
  const put = (seat: number, to: number) => setPos((p) => p.map((x, i) => (i === seat ? to : x)));
  const later = (ms: number, fn: () => void) => left.current.push(window.setTimeout(fn, ms));
  const stop = () => { left.current.forEach((id) => window.clearTimeout(id)); left.current = []; };
  const animating = useReplay(room, (e) => {
    if (e.type !== 'roll') return 0;
    setDie((d) => ({ v: e.die, key: d.key + 1 }));
    haptic.tap();
    let ms = 450;
    for (let k = e.from + 1; k <= e.to; k += 1) { later(ms, () => { put(e.seat, k); haptic.select(); }); ms += 150; }
    if (e.to === e.from) { say(e.seat, t('snakes_exact')); ms += 300; }
    if (e.end !== e.to) { later(ms + 120, () => { put(e.seat, e.end); say(e.seat, t(e.end > e.to ? 'snakes_up' : 'snakes_down')); if (e.end > e.to) haptic.success(); else haptic.heavy(); }); ms += 850; }
    return ms + 200;
  }, () => { stop(); setPos(s.pos); });
  useEffect(() => stop, []);
  const mine = myTurn(room) && !animating;
  const order = s.active as number[];
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={(x) => <>📍 {n(pos[x] || 0)}</>} />
      <div class="cloth cloth-snakes">
        <svg viewBox="-6 0 106 100" class="scene" style={{ aspectRatio: '106 / 100', '--ratio': 1.06 } as Record<string, string | number>}>
          {Array.from({ length: 100 }, (_, i) => { const [x, y] = at(i + 1); return <g key={i}><rect x={x - 5} y={y - 5} width="10" height="10" fill={TINTS[(i * 7 + Math.floor(i / 10)) % 4]} stroke="#fff" stroke-width=".3" /><text x={x - 4.2} y={y - 2.3} font-size="2.5" fill="#54410f" opacity=".75">{n(i + 1)}</text></g>; })}
          {Object.entries(LADDERS).map(([a, b]) => <Ladder key={a} from={Number(a)} to={b as number} />)}
          {Object.entries(SNAKES).map(([a, b], i) => <Snake key={a} from={Number(a)} to={b as number} k={i} />)}
          {Object.entries(SNAKES).map(([a, b], i) => <Snake key={`h${a}`} head from={Number(a)} to={b as number} k={i} />)}
          <text x="5" y="8.4" font-size="4.6" text-anchor="middle">🏆</text>
          {order.map((seat) => {
            const p = pos[seat] || 0;
            const same = order.filter((x) => (pos[x] || 0) === p);
            const k = same.indexOf(seat);
            const [x, y] = at(p);
            const shift = same.length > 1 ? [(k % 3) * 2.6 - 2.6 + (same.length === 2 ? 1.3 : 0), Math.floor(k / 3) * 3 - 1] : [0, 0];
            return <g key={seat} class="snakes-pawn" style={{ transform: `translate(${x + (p ? shift[0] : 0)}px, ${y + (p ? shift[1] : -k * 5)}px)` }}><circle cx=".3" cy=".6" r="2.3" opacity=".3" /><circle r="2.3" fill={COLORS[seat]} stroke="#fff" stroke-width=".7" /></g>;
          })}
        </svg>
      </div>
      <div class="snakes-roll">
        <Die key={die.key} v={die.v} rolling={die.key > 0} />
        {mine ? <Button disabled={busy} onClick={() => { haptic.medium(); move({ type: 'roll' }); }}>{t('snakes_roll')}</Button> : <p class="hint turn-line">{animating ? ' ' : turnLine(room)}</p>}
      </div>
    </div>
  );
}
