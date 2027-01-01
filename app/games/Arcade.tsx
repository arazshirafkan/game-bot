// The races and battles against the clock: pair race, bubble battle, falling stacks, bounce race, march. Each plays on
// this device at once and sends what was done; the server plays it again and its answer is what counts.
import { useEffect, useRef, useState } from 'preact/hooks';
import * as rules from '../../tgcloud/lib/games/arcade.js';
import { B, SOLO, spotOf } from '../../tgcloud/lib/games/solitaire.js';
import { n, t } from '../i18n';
import type { BoardProps } from '../screens/Room';
import { haptic } from '../tg';
import { Button } from '../ui';
import type { RoomView } from '../useRoom';
import { nameOf, TablePlayers, useSays } from './common';
import { Banner, useReplay } from './kit';
import { Bubbles, type Run } from './Solitaire';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Move = BoardProps['move'];

/* One move after another; `idle()` says whether the server knows everything. */
function useSender(move: Move) {
  const q = useRef<{ list: Record<string, unknown>[]; on: boolean }>({ list: [], on: false });
  const go = useRef(move);
  go.current = move;
  const [failed, setFailed] = useState(0);
  const push = async (a: Record<string, unknown>) => {
    q.current.list.push(a);
    if (q.current.on) return;
    q.current.on = true;
    while (q.current.list.length) {
      if (!(await go.current(q.current.list.shift()!))) { q.current.list = []; setFailed((x) => x + 1); }
    }
    q.current.on = false;
    setFailed((x) => x + 1);
  };
  return { push, idle: () => !q.current.on && !q.current.list.length, done: failed };
}
/* Seconds since the start, going on between two answers. */
function useSeconds(room: RoomView) {
  const at = useRef({ sec: 0, when: 0 });
  useEffect(() => { at.current = { sec: room.turnSec - room.left, when: performance.now() }; }, [room]);
  return () => at.current.sec + (performance.now() - at.current.when) / 1000;
}
function useFrames(on: boolean, step: (now: number) => void) {
  const f = useRef(step);
  f.current = step;
  useEffect(() => {
    if (!on) return undefined;
    let id = 0;
    const loop = (now: number) => { f.current(now); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [on]);
}
function Left({ room }: { room: RoomView }) {
  const sec = useSeconds(room);
  const [, tick] = useState(0);
  useEffect(() => { const id = window.setInterval(() => tick((x) => x + 1), 500); return () => window.clearInterval(id); }, []);
  const left = room.status === 'playing' ? Math.max(0, Math.round(room.turnSec - sec())) : 0;
  return <span class={`chip time-left${left < 20 ? ' hurry' : ''}`} dir="ltr">⏱ {n(Math.floor(left / 60))}:{n(Math.floor((left % 60) / 10))}{n(left % 10)}</span>;
}

/* ---------- pair race ---------- */

const FACES = ['🍎', '🍋', '🍇', '🥝', '🍓', '🌽', '🍄', '🌸', '🍀', '🌵', '⭐', '🌙', '⚡', '🔥', '❄️', '🎈', '🔔'];

function Pairs({ room, move }: BoardProps) {
  const s = room.state;
  const me = room.you;
  const send = useSender(move);
  const [says, say] = useSays();
  const [pile, setPile] = useState<number[][]>(me >= 0 ? s.g[me].t : []);
  const [sel, setSel] = useState(-1);
  const [hint, setHint] = useState<number[]>([]);
  const [hints, setHints] = useState(3);
  const [gone, setGone] = useState<number[][]>([]);
  useReplay(room, (e) => { if (e.type === 'mix') say(e.seat, `🔀 ${t('pairs_mix')}`); });
  useEffect(() => { if (me >= 0 && send.idle()) setPile(s.g[me].t); }, [room.ver, send.done]);
  const on = new Set(pile.map((x) => x[0]));
  const live = me >= 0 && room.status === 'playing';
  const tap = ([p, k]: number[]) => {
    if (!live) return;
    if (!rules.isFree(on, p)) { haptic.warning(); return; }
    const other = pile.find((x) => x[0] === sel);
    if (sel === p) { setSel(-1); return; }
    if (!other || other[1] !== k) { haptic.select(); setSel(p); return; }
    haptic.medium();
    setSel(-1);
    setHint([]);
    setGone([other, [p, k]]);
    window.setTimeout(() => setGone([]), 320);
    setPile((l) => l.filter((x) => x[0] !== p && x[0] !== sel));
    send.push({ type: 'take', pairs: [[sel, p]] });
  };
  const look = () => {
    const f = rules.freePairs(pile);
    if (!f.length || !hints) return;
    haptic.tap();
    setHints(hints - 1);
    setHint(f[0]);
  };
  const tile = (x: number[], cls: string) => {
    const [p, k] = x;
    const [cx, cy, z] = rules.PILE[p];
    return <button key={p} data-p={p} class={`pile-tile ${cls}`} style={{ '--x': cx, '--y': cy, '--z': z } as any} onClick={() => tap(x)}><span>{FACES[k]}</span></button>;
  };
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} calm note={(x) => <span class="bar-note"><i style={{ width: `${(s.pts[x] / rules.PILE.length) * 100}%` }} /></span>} />
      <div class="race-top"><Left room={room} /><span class="chip">🀄 {n(pile.length)}</span><button class="chip brand" disabled={!live || !hints} onClick={look}>💡 {n(hints)}</button></div>
      <div class="pair-pile" dir="ltr">
        {pile.map((x) => tile(x, `${rules.isFree(on, x[0]) ? 'free' : ''}${sel === x[0] ? ' on' : ''}${hint.includes(x[0]) ? ' hint' : ''}`))}
        {gone.map((x) => tile(x, 'gone'))}
      </div>
      <p class="hint center">{t('pairs_hint')}</p>
    </div>
  );
}

/* ---------- bubble battle ---------- */

const HUE = ['', '#ff4d6d', '#3ba7ff', '#ffc93c', '#3ddc84', '#a66bff', '#ff8a3d', '#27d8d8', '#fff', '#7a7f92'];
const Pending = ({ x }: { x: number }) => <span class="pend">{Array.from({ length: Math.min(x, 12) }, (_, i) => <i key={i} />)}</span>;

/* The fields of the others, small. */
function Rivals({ room, draw, ratio, top }: { room: RoomView; draw: (g: any) => preact.ComponentChildren; ratio: string; top: (g: any) => preact.ComponentChildren }) {
  const s = room.state;
  return (
    <div class="rivals">
      {(s.active as number[]).filter((i) => i !== room.you).map((i) => (
        <div key={i} class={`rival${s.out.includes(i) ? ' out' : ''}`} data-seat={i}>
          <svg viewBox={ratio}>{draw(s.g[i])}</svg>
          <span class="ellipsis"><bdi>{nameOf(room, i)}</bdi></span>{top(s.g[i])}
        </div>
      ))}
    </div>
  );
}
function useHits(room: RoomView) {
  const [banner, setBanner] = useState('');
  useReplay(room, (e) => {
    if (e.type === 'hit' && e.to === room.you) { setBanner(`💥 ${t('battle_hit', { name: nameOf(room, e.seat), n: e.count })}`); haptic.warning(); return 900; }
    if (e.type === 'hit' && e.seat === room.you) { setBanner(`🚀 ${t('battle_sent', { n: e.count })}`); haptic.success(); return 800; }
    if (e.type === 'out') { setBanner(t('battle_out', { name: nameOf(room, e.seat) })); return 1100; }
    return 0;
  }, () => setBanner(''));
  return banner;
}

function Clash({ room, move }: BoardProps) {
  const s = room.state;
  const me = room.you;
  const send = useSender(move);
  const banner = useHits(room);
  const field = useRef<any>(null);
  const [, redraw] = useState(0);
  const fresh = () => { field.current = { ...JSON.parse(JSON.stringify(s.g[me])), rng: Math.random }; };
  if (me >= 0 && !field.current) fresh();
  useEffect(() => { if (me >= 0 && send.idle()) { fresh(); redraw((x) => x + 1); } }, [room.ver, send.done]);
  const run: Run = {
    get g() { return field.current; },
    play: (m: number) => {
      if (room.status !== 'playing' || s.out.includes(me)) return null;
      const e = SOLO.bubble.play(field.current, m);
      if (e) send.push({ type: 'go', m });
      return e;
    },
    note: () => {}, finish: () => {}, full: () => false, id: 0,
  };
  const mini = (g: any) => (g.board as number[][]).map((row, r) => row.map((v, c) => { if (!v) return null; const [x, y] = spotOf(g, r, c); return <circle key={`${r},${c}`} cx={x / 1000} cy={y / 1000} r="0.9" fill={HUE[v]} />; }));
  return (
    <div class="hf clash">
      <div class="battle-top"><Left room={room} /><Rivals room={room} draw={mini} ratio={`0 0 20 ${(B.STEP * B.ROWS) / 1000}`} top={(g) => <Pending x={g.pending} />} /></div>
      {me >= 0 && <div class={`battle-field${s.out.includes(me) ? ' out' : ''}`}><Pending x={s.g[me].pending} /><Bubbles run={run} /><Banner text={banner} /></div>}
      <p class="hint center">{t('clash_hint')}</p>
    </div>
  );
}

/* ---------- falling stacks ---------- */

const { ST } = rules;
const Stone = ({ v, x, y, cls = '' }: { v: number; x: number; y: number; cls?: string }) => (v === ST.ROCK
  ? <g class={cls} style={{ transformOrigin: `${x + 0.5}px ${y + 0.5}px` }}><rect x={x + 0.05} y={y + 0.05} width=".9" height=".9" rx=".2" fill="#6b7186" /><path d={`M${x + 0.25} ${y + 0.6}l.2-.3.2.15.15-.2`} stroke="#3e4252" stroke-width=".08" fill="none" /></g>
  : <g class={cls} style={{ transformOrigin: `${x + 0.5}px ${y + 0.5}px` }}><rect x={x + 0.05} y={y + 0.05} width=".9" height=".9" rx=".28" fill={HUE[v]} /><rect x={x + 0.18} y={y + 0.14} width=".34" height=".2" rx=".1" fill="#fff" opacity=".55" /></g>);

function Stacks({ room, move }: BoardProps) {
  const s = room.state;
  const me = room.you;
  const send = useSender(move);
  const banner = useHits(room);
  const [view, setView] = useState<{ board: number[]; gone: number[] }>({ board: me >= 0 ? s.g[me].board : [], gone: [] });
  const [chain, setChain] = useState(0);
  const p = useRef({ k: me >= 0 ? s.g[me].k : 0, c: 2, rot: 0, y: -3, wait: false, last: 0, timer: 0 });
  const [, redraw] = useState(0);
  const g = me >= 0 ? s.g[me] : null;
  const live = !!g && room.status === 'playing' && !s.out.includes(me);
  const q = p.current;
  const heights = (b: number[], c: number) => { let r = 0; while (r < ST.ROWS && !b[r * ST.COLS + c]) r += 1; return r; };
  const begin = () => { Object.assign(q, { k: g.k, c: Math.min(q.c, ST.COLS - 1), rot: 0, y: -2.5, wait: false }); setView({ board: g.board, gone: [] }); setChain(0); };
  useEffect(() => () => window.clearTimeout(q.timer), []);
  /* the server has the last move (or moved for somebody asleep): on with the next piece */
  useEffect(() => { if (g && !q.wait && g.k !== q.k && send.idle()) begin(); }, [room.ver, send.done, q.wait]);
  const drop = () => {
    if (!live || q.wait || q.k !== g.k) return;
    const copy = { board: g.board.slice(), now: g.now, score: 0 };
    let m = q.c * 3 + q.rot;
    let e = rules.dropStack(copy, m);
    if (!e) {
      /* this column is full: the nearest one with room */
      const c = [0, 1, 2, 3, 4, 5].filter((x) => heights(g.board, x) >= 3).sort((a, b) => Math.abs(a - q.c) - Math.abs(b - q.c))[0];
      if (c === undefined) return;
      m = c * 3 + q.rot;
      e = rules.dropStack(copy, m)!;
    }
    q.wait = true;
    haptic.soft();
    send.push({ type: 'go', m });
    let i = 0;
    const next = () => {
      const st = e.steps[i];
      if (!st) { q.wait = false; redraw((x) => x + 1); return; }
      setView(st);
      if (st.gone.length) { haptic.medium(); setChain(i + 1); }
      i += 1;
      q.timer = window.setTimeout(next, st.gone.length ? 330 : 90);
    };
    next();
  };
  useFrames(live, (now) => {
    const dt = Math.min(0.1, (now - (q.last || now)) / 1000);
    q.last = now;
    if (q.wait || q.k !== g.k) return;
    q.y += dt / Math.max(0.16, 0.6 - g.k * 0.007);
    if (q.y >= heights(g.board, q.c) - 3) { if (heights(g.board, q.c) < 3) q.y = Math.min(q.y, 0); if (q.y >= heights(g.board, q.c) - 3) { drop(); return; } }
    redraw((x) => x + 1);
  });
  const shift = (d: number) => { if (q.wait) return; const c = q.c + d; if (c < 0 || c >= ST.COLS) return; haptic.select(); q.c = c; redraw((x) => x + 1); };
  const turn = () => { if (q.wait) return; haptic.tap(); q.rot = (q.rot + 1) % 3; redraw((x) => x + 1); };
  const touch = useRef<{ x: number; y: number; c: number; moved: boolean } | null>(null);
  const piece = (rot: number) => (g ? [0, 1, 2].map((i) => g.now[(i + rot) % 3]) : []);
  const bottom = g ? heights(view.board, q.c) : 0;
  const mini = (x: any) => (x.board as number[]).map((v, i) => (v ? <rect key={i} x={i % ST.COLS} y={Math.floor(i / ST.COLS)} width=".94" height=".94" rx=".2" fill={v === ST.ROCK ? '#6b7186' : HUE[v]} /> : null));
  return (
    <div class="hf stacks">
      <div class="battle-top"><Left room={room} /><Rivals room={room} draw={mini} ratio={`0 0 ${ST.COLS} ${ST.ROWS}`} top={(x) => <Pending x={x.pending} />} /></div>
      {g && (
        <div class="stack-row" dir="ltr">
          <svg class={`stack-field${s.out.includes(me) ? ' out' : ''}`} viewBox={`0 0 ${ST.COLS} ${ST.ROWS}`}
            onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); touch.current = { x: e.clientX, y: e.clientY, c: q.c, moved: false }; }}
            onPointerMove={(e) => {
              const o = touch.current;
              if (!o) return;
              const w = (e.currentTarget as Element).getBoundingClientRect().width / ST.COLS;
              const c = Math.max(0, Math.min(ST.COLS - 1, o.c + Math.round((e.clientX - o.x) / w)));
              if (c !== q.c && !q.wait) { o.moved = true; haptic.select(); q.c = c; }
              if (e.clientY - o.y > w * 2.2 && Math.abs(e.clientX - o.x) < w * 1.5) { touch.current = null; drop(); }
            }}
            onPointerUp={() => { if (touch.current && !touch.current.moved) turn(); touch.current = null; }}>
            {Array.from({ length: ST.COLS }, (_, c) => <rect key={c} x={c} y="0" width="1" height={ST.ROWS} class={`lane${c === q.c && live ? ' on' : ''}`} />)}
            {live && !q.wait && q.k === g.k && piece(q.rot).map((v, i) => <g key={i} opacity=".28"><Stone v={v} x={q.c} y={bottom - 3 + i} /></g>)}
            {view.board.map((v, i) => (v ? <Stone key={i} v={v} x={i % ST.COLS} y={Math.floor(i / ST.COLS)} cls={view.gone.includes(i) ? 'popping' : ''} /> : null))}
            {live && !q.wait && q.k === g.k && piece(q.rot).map((v, i) => <Stone key={`p${i}`} v={v} x={q.c} y={q.y + i} />)}
          </svg>
          <div class="stack-side">
            <small class="hint">{t('stacks_next')}</small>
            <svg viewBox="0 0 1 3" class="stack-next">{g.next.map((v: number, i: number) => <Stone key={i} v={v} x={0} y={i} />)}</svg>
            <small class="hint">{t('fu_score')}</small><b>{n(g.score)}</b>
            <Pending x={g.pending} />
            {chain > 1 && <em>×{n(chain)}</em>}
          </div>
          <Banner text={banner} />
        </div>
      )}
      {g && <div class="acts row pad-keys" dir="ltr"><button class="step" disabled={!live} aria-label="left" onClick={() => shift(-1)}>←</button><button class="step" disabled={!live} aria-label={t('turn_it')} onClick={turn}>⟳</button><button class="step" disabled={!live} aria-label="right" onClick={() => shift(1)}>→</button><Button disabled={!live} onClick={drop}>{t('stacks_drop')}</Button></div>}
    </div>
  );
}

/* ---------- bounce race ---------- */

const { BO } = rules;
const HUES4 = ['#ff3d6e', '#21c7ff', '#ffc93c', '#8b5cff'];
function Bounce({ room, move }: BoardProps) {
  const s = room.state;
  const me = room.you;
  const send = useSender(move);
  const [says, say] = useSays();
  const course = useRef(rules.course(s.course));
  const g = useRef<any>(me >= 0 ? { ...s.g[me] } : null);
  const q = useRef({ taps: [] as number[], tap: false, base: 0, from: 0, sent: 0, touched: false });
  const [, redraw] = useState(0);
  const live = me >= 0 && room.status === 'playing';
  useReplay(room, (e) => { if (e.type === 'gate' && e.seat !== me) say(e.seat, `⬆ ${n(e.i)}`); });
  useEffect(() => { course.current = rules.course(s.course); if (me >= 0) g.current = { ...s.g[me] }; q.current.base = 0; q.current.taps = []; }, [s.course]);
  /* refused: back to what the server knows */
  useEffect(() => { if (send.idle() && me >= 0 && s.g[me].t < g.current.t - 600) { g.current = { ...s.g[me] }; q.current.taps = []; q.current.base = 0; } }, [send.done]);
  const flush = () => {
    const x = g.current;
    if (!send.idle() || x.t <= s.g[me].t) return;
    const taps = q.current.taps;
    q.current.taps = [];
    send.push({ type: 'run', taps, to: x.t });
  };
  useFrames(live, (now) => {
    const x = g.current;
    const o = q.current;
    if (!o.base || now - o.base > 500 + ((x.t - o.from) * 1000) / 60) { o.base = now; o.from = x.t; } /* after a pause the clock starts again */
    const due = o.from + Math.floor(((now - o.base) * 60) / 1000);
    while (x.t < due && x.i < BO.GATES) {
      const before = [x.i, x.miss];
      if (o.tap) o.taps.push(x.t + 1);
      rules.hop(x, course.current, o.tap);
      o.tap = false;
      if (x.i > before[0]) haptic.success();
      if (x.miss > before[1]) haptic.error();
    }
    if (now - o.sent > 1200 || x.i >= BO.GATES) { o.sent = now; flush(); }
    redraw((v) => v + 1);
  });
  const x = g.current;
  const cam = x ? x.y - 3800 : 0;
  const Y = (y: number) => 130 - (y - cam) / 78;
  const jump = (e: Event) => { e.preventDefault(); if (live) { q.current.tap = true; q.current.touched = true; haptic.soft(); } };
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} calm note={(i) => <span class="bar-note"><i style={{ width: `${((i === me ? x.i : s.pts[i]) / BO.GATES) * 100}%` }} /></span>} />
      <div class="race-top"><Left room={room} />{x && <span class="chip">🚩 {n(x.i)}/{n(BO.GATES)}</span>}</div>
      {x && (
        <svg class="bounce-field" viewBox="0 0 100 130" onPointerDown={jump}>
          {Array.from({ length: BO.GATES + 1 }, (_, i) => { const y = Y(rules.floorOf(i)); return y > -5 && y < 140 && i <= x.i ? <rect key={i} x="30" y={y + 3.6} width="40" height="1.6" rx=".8" fill="#fff" opacity=".4" /> : null; })}
          {course.current.bars.map((b: any, k: number) => {
            const y = Y(b.y);
            if (y < -8 || y > 140) return null;
            const p = (((b.off + b.speed * x.t) % 4000) + 4000) % 4000;
            return <g key={k} opacity={b.gate < x.i ? 0.25 : 1}>{[-2, -1, 0, 1, 2, 3, 4, 5].map((j) => <rect key={j} x={50 + ((j * 1000 - p) / 1000) * 32 + 0.4} y={y - 2.2} width="31.2" height="4.4" rx="2.2" fill={HUES4[((j % 4) + 4) % 4]} />)}</g>;
          })}
          {Array.from({ length: BO.GATES }, (_, i) => { const y = Y(rules.floorOf(i + 1)); return i >= x.i && y > -5 ? (i === BO.GATES - 1 ? <text key={i} x="50" y={y} class="flag">🏁</text> : <g key={i} transform={`translate(50 ${y})`}>{HUES4.map((c, j) => <path key={j} d="M0 0V-3.4A3.4 3.400 0 0 1 3.4 0Z" transform={`rotate(${j * 90})`} fill={c} />)}</g>) : null; })}
          <circle cx="50" cy={Y(x.y)} r="3.3" fill={HUES4[course.current.hues[x.i]]} stroke="#fff" stroke-width=".7" opacity={x.slip ? 0.45 : 1} />
          {!q.current.touched && live && <text x="50" y="112" class="tap-here">{t('bounce_tap')}</text>}
        </svg>
      )}
      <p class="hint center">{t('bounce_hint')}</p>
    </div>
  );
}

/* ---------- march ---------- */

const { MA, TROOPS } = rules;
const TROOP = ['🐁', '🐇', '🐗', '🐻', '🐘', '⚡', '💨'];
const SIZE = [11, 12.5, 15, 17, 20];
function March({ room, busy, move }: BoardProps) {
  const s = room.state;
  const me = Math.max(room.you, 0);
  const sec = useSeconds(room);
  const [sel, setSel] = useState(0);
  const [now, setNow] = useState<any>(s);
  const [shake, setShake] = useState(-1);
  const [flash, setFlash] = useState(-1);
  const last = useRef(0);
  const live = room.you >= 0 && room.status === 'playing';
  useReplay(room, (e) => {
    if (e.type === 'through') { setShake(1 - e.seat); if (e.seat === me) haptic.success(); else haptic.error(); window.setTimeout(() => setShake(-1), 400); }
    if (e.type === 'send' && e.kind === 5) { setFlash(e.lane); window.setTimeout(() => setFlash(-1), 450); }
  });
  useEffect(() => { setNow(rules.ahead(s, sec())); }, [room.ver]);
  useFrames(room.status === 'playing', (x) => { if (x - last.current > 90) { last.current = x; setNow(rules.ahead(s, sec())); } });
  const power = now.power[me];
  const cards: number[] = s.cards[me] || [];
  const can = (i: number) => TROOPS[cards[i]][2] * 4 <= power;
  const go = (lane: number) => {
    if (!live || busy) return;
    if (!can(sel)) { haptic.warning(); return; }
    haptic.medium();
    move({ type: 'send', i: sel, lane });
  };
  const hp = (seat: number) => <div class={`march-hp${shake === seat ? ' shaking' : ''}`}><b><bdi>{nameOf(room, seat)}</bdi></b><div class="progress"><i style={{ width: `${(now.hp[seat] / MA.HP) * 100}%` }} /></div><span>❤️ {n(now.hp[seat])}</span></div>;
  return (
    <div class="hf march">
      {hp(1 - me)}
      <svg class="march-field" viewBox="0 0 100 132">
        {Array.from({ length: MA.LANES }, (_, l) => <g key={l} data-lane={l} onPointerDown={() => go(l)}><rect x={l * 20 + 0.6} y="0" width="18.8" height="132" rx="3" class={`march-lane${flash === l ? ' flash' : ''}`} /><path d={`M${l * 20 + 6} 70l4-5 4 5`} class="march-arrow" /></g>)}
        {now.u.map((u: number[]) => {
          const mine = u[1] === me;
          const y = mine ? 128 - (u[4] / MA.LONG) * 124 : 4 + (u[4] / MA.LONG) * 124;
          return (
            <g key={u[0]} class="march-unit" style={{ transform: `translate(${u[2] * 20 + 10}px, ${y}px)` }}>
              <ellipse rx="8" ry="5.6" cy="1" fill={mine ? '#2f9bff' : '#ff4d6d'} opacity=".8" /><text y={SIZE[u[3]] * 0.32} font-size={SIZE[u[3]]}>{TROOP[u[3]]}</text>
              <g transform="translate(6.5 -5)"><circle r="2.9" fill="#fff" /><text y="1.5" font-size="4.300" class="march-n">{TROOPS[u[3]][0]}</text></g>
            </g>
          );
        })}
      </svg>
      {hp(me)}
      {room.you >= 0 && (
        <>
          <div class="march-power"><span style={{ width: `${(power / MA.FULL) * 100}%` }} /><b>⚔️ {n(Math.floor(power / 4))}</b></div>
          <div class="march-cards">
            {cards.slice(0, 4).map((k, i) => <button key={i} class={`${sel === i ? 'on' : ''}${can(i) ? '' : ' dim'}`} onClick={() => { haptic.select(); setSel(i); }}><i>{TROOP[k]}</i><b>⚔️{n(TROOPS[k][2])}</b><small>{k < 5 ? <>⚖️{n(TROOPS[k][0])} 💥{n(TROOPS[k][1])}</> : t(k === 5 ? 'march_bolt' : 'march_wind')}</small></button>)}
            <span class="march-next"><small>{t('stacks_next')}</small>{TROOP[cards[4]]}</span>
          </div>
        </>
      )}
      <p class="hint center"><Left room={room} /> {t('march_hint')}</p>
    </div>
  );
}

const GAME: Record<string, (p: BoardProps) => any> = { pairs: Pairs, clash: Clash, stacks: Stacks, bounce: Bounce, march: March };
export default function Arcade(p: BoardProps) {
  const Game = GAME[p.room.game];
  return <Game {...p} />;
}
