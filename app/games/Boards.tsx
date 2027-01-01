// Go on nine lines, the corner pieces, nine men's morris, walls and ways, five in a row, and colour spill.
import { useEffect, useMemo, useState } from 'preact/hooks';
import * as rules from '../../tgcloud/lib/games/boards.js';
import { n, t } from '../i18n';
import type { BoardProps } from '../screens/Room';
import { haptic } from '../tg';
import { Button } from '../ui';
import { myTurn } from '../useRoom';
import { COLORS, TablePlayers, turnLine, useSays } from './common';
import { Banner, useReplay } from './kit';
import { Scene } from './sim';

/* eslint-disable @typescript-eslint/no-explicit-any */
const W = rules.W;
const at = (c: number) => [(c % W) * 10 + 10, Math.floor(c / W) * 10 + 10];

function Go({ room, busy, move }: BoardProps) {
  const s = room.state;
  const [says, say] = useSays();
  const [banner, setBanner] = useState('');
  const [pick, setPick] = useState(-1);
  const animating = useReplay(room, (e) => {
    if (e.type === 'put') { if (e.taken) { say(e.seat, `+${n(e.taken)}`); haptic.medium(); } else haptic.soft(); return e.seat === room.you ? 0 : 350; }
    if (e.type === 'pass') { say(e.seat, t('passed')); if (e.seat !== room.you) setBanner(t('go_passed')); return 900; }
    return 0;
  }, () => setBanner(''));
  useEffect(() => setPick(-1), [s.board]);
  const mine = myTurn(room) && !animating;
  const over = !!s.owner;
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={(x) => <>{x === s.black ? '⚫' : '⚪'} {over ? n(s.pts[x]) : `+${n(s.taken[x] + (x === s.black ? 0 : 6.5))}`}</>} />
      <div class="cloth cloth-go">
        <Scene w={100} h={100} onDown={mine ? (x, y) => {
          const c = Math.round((y - 10) / 10) * W + Math.round((x - 10) / 10);
          if (x < 5 || y < 5 || x > 95 || y > 95 || s.board[c] !== '.') return;
          haptic.tap();
          setPick(c);
        } : undefined}>
          <rect width="100" height="100" fill="#e6b968" />
          {Array.from({ length: W }, (_, i) => <path key={i} d={`M10 ${i * 10 + 10}H90M${i * 10 + 10} 10V90`} stroke="#6b4417" stroke-width=".45" />)}
          {[20, 24, 40, 56, 60].map((c) => <circle key={c} cx={at(c)[0]} cy={at(c)[1]} r="1" fill="#6b4417" />)}
          {Array.from(s.board as string).map((c, i) => {
            const [x, y] = at(i);
            const dead = over && s.dead.includes(i);
            const own = over && s.owner[i] !== '.' && (s.board[i] === '.' || dead) ? Number(s.owner[i]) : -1;
            return (
              <g key={i}>
                {c !== '.' && <g opacity={dead ? 0.35 : 1} class="set-down"><circle cx={x + 0.4} cy={y + 0.7} r="4.5" fill="#000" opacity=".22" /><circle cx={x} cy={y} r="4.5" fill={Number(c) === s.black ? '#1d1c22' : '#fbfaf5'} /><circle cx={x - 1.4} cy={y - 1.6} r="1.4" fill="#fff" opacity={Number(c) === s.black ? 0.28 : 0.95} />{s.last === i && <circle cx={x} cy={y} r="1.7" fill="none" stroke={Number(c) === s.black ? '#fff' : '#e23b4e'} stroke-width=".8" />}</g>}
                {own >= 0 && <rect x={x - 1.5} y={y - 1.5} width="3" height="3" rx=".5" fill={own === s.black ? '#1d1c22' : '#fbfaf5'} />}
              </g>
            );
          })}
          {pick >= 0 && <circle cx={at(pick)[0]} cy={at(pick)[1]} r="4.5" fill={room.you === s.black ? '#1d1c22' : '#fbfaf5'} opacity=".62" stroke="#7b5cff" stroke-width=".9" />}
        </Scene>
        <Banner text={banner} />
      </div>
      <p class="hint center turn-line">{over ? '' : animating ? ' ' : mine ? t('go_hint') : turnLine(room)}</p>
      {mine && (
        <div class="acts row">
          <Button kind="secondary" disabled={busy} onClick={() => move({ type: 'pass' })}>{t('pass')}</Button>
          <Button disabled={busy || pick < 0} onClick={() => { haptic.medium(); move({ type: 'put', at: pick }); }}>{t('go_put')}</Button>
        </div>
      )}
    </div>
  );
}

/* ---------- corners ---------- */

const Piece = ({ p, o, color }: { p: number; o: number; color: string }) => {
  const c = rules.shape(p, o) as number[][];
  const [w, h] = [Math.max(...c.map((q) => q[0])) + 1, Math.max(...c.map((q) => q[1])) + 1];
  return <svg viewBox={`-0.1 -0.1 ${w + 0.2} ${h + 0.2}`} style={{ width: w * 13, height: h * 13 }}>{c.map(([x, y]) => <rect key={`${x}${y}`} x={x + 0.04} y={y + 0.04} width=".92" height=".92" rx=".18" fill={color} />)}</svg>;
};

function Corners({ room, busy, move }: BoardProps) {
  const s = room.state;
  const me = room.you;
  const [says, say] = useSays();
  const [fresh, setFresh] = useState<number[]>(s.last);
  const animating = useReplay(room, (e) => {
    if (e.type === 'lay') { setFresh(e.cells); say(e.seat, `+${n(e.cells.length)}`); haptic.soft(); return e.seat === me ? 200 : 700; }
    if (e.type === 'out') { say(e.seat, t('polys_out')); return 700; }
    return 0;
  });
  const mine = myTurn(room) && !animating;
  const hand: number[] = me >= 0 ? s.hands[me] : [];
  const [p, setP] = useState(-1);
  const [o, setO] = useState(0);
  const [pos, setPos] = useState<[number, number] | null>(null);
  useEffect(() => { setP(-1); setPos(null); setO(0); }, [hand.length]);
  /* which pieces still have a place */
  const can = useMemo(() => new Set(me >= 0 && room.status === 'playing' ? hand.filter((x) => rules.placings(s, me, 1, [x] as any).length) : []), [s.board, me]);
  const marks = useMemo(() => (me >= 0 && room.status === 'playing' && !s.out[me] ? (rules.anchors(s, me) as number[][]) : []), [s.board, me]);
  const cells = p >= 0 ? (rules.shape(p, o) as number[][]) : [];
  const w = cells.length ? Math.max(...cells.map((c) => c[0])) + 1 : 0;
  const h = cells.length ? Math.max(...cells.map((c) => c[1])) + 1 : 0;
  const keep = (x: number, y: number, ww = w, hh = h): [number, number] => [Math.max(0, Math.min(s.size - ww, x)), Math.max(0, Math.min(s.size - hh, y))];
  const drag = (x: number, y: number) => { if (p >= 0) setPos(keep(Math.round(x - w / 2), Math.round(y - h / 2))); };
  const why = p >= 0 && pos ? rules.fits(s, me, p, o, pos[0], pos[1]) : 'x';
  const spin = (next: number) => {
    haptic.select();
    const c = rules.shape(p, next) as number[][];
    setO(next);
    if (pos) setPos(keep(pos[0], pos[1], Math.max(...c.map((q) => q[0])) + 1, Math.max(...c.map((q) => q[1])) + 1));
  };
  const show = () => {
    /* the first way this piece fits, so that nobody has to search for ever */
    const q = (rules.placings(s, me, 1, [p] as any) as any[])[0];
    if (q) { setO(q.o); setPos([q.x, q.y]); haptic.tap(); }
  };
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} mark={(x) => (s.out[x] ? 'gone' : '')} note={(x) => <>⭐ {n(s.pts[x])} · 🧩 {n(s.hands[x].length)}</>} />
      <div class="cloth cloth-polys">
        <Scene w={s.size} h={s.size} onDown={mine ? drag : undefined} onMove={mine ? drag : undefined}>
          <rect width={s.size} height={s.size} fill="#f2efe9" class="polys-bg" />
          <path d={Array.from({ length: s.size + 1 }, (_, i) => `M0 ${i}H${s.size}M${i} 0V${s.size}`).join('')} stroke="#000" stroke-opacity=".09" stroke-width=".05" />
          {(s.active as number[]).map((i) => { const [x, y] = rules.startOf(s, i); return <circle key={i} cx={x + 0.5} cy={y + 0.5} r=".28" fill={COLORS[i]} opacity=".5" />; })}
          {Array.from(s.board as string).map((c, i) => (c === '.' ? null : <rect key={i} x={(i % s.size) + 0.04} y={Math.floor(i / s.size) + 0.04} width=".92" height=".92" rx=".16" fill={COLORS[Number(c)]} class={fresh.includes(i) ? 'laid' : ''} />))}
          {mine && marks.map(([x, y]) => <circle key={`${x}-${y}`} cx={x + 0.5} cy={y + 0.5} r=".16" fill={COLORS[me]} />)}
          {pos && cells.map(([x, y]) => <rect key={`${x}${y}`} x={x + pos[0] + 0.03} y={y + pos[1] + 0.03} width=".94" height=".94" rx=".16" fill={COLORS[me]} opacity={why ? 0.4 : 0.85} stroke={why ? '#ff3b57' : '#fff'} stroke-width=".1" />)}
        </Scene>
      </div>
      <p class="hint center turn-line">{animating ? ' ' : mine ? (p < 0 ? t('polys_pick') : pos && why ? t(`err_${why.toLowerCase()}`) : t('polys_hint')) : me >= 0 && s.out[me] ? t('polys_out') : turnLine(room)}</p>
      {p >= 0 && mine && (
        <div class="acts row">
          <button class="step" aria-label="rotate" onClick={() => spin(o >= 4 ? 4 + ((o + 1) % 4) : (o + 1) % 4)}>↻</button>
          <button class="step" aria-label="flip" onClick={() => spin((o + 4) % 8)}>⇋</button>
          <button class="step" aria-label="show" onClick={show}>💡</button>
          <Button disabled={busy || !!why} onClick={() => { haptic.medium(); move({ type: 'lay', p, o, x: pos![0], y: pos![1] }); }}>{t('polys_lay')}</Button>
        </div>
      )}
      {me >= 0 && <div class="pieces">{hand.slice().reverse().map((x) => <button key={x} data-p={x} disabled={!mine || !can.has(x)} class={p === x ? 'on' : ''} onClick={() => { haptic.select(); setP(x); setO(0); setPos(null); }}><Piece p={x} o={p === x ? o : 0} color={COLORS[me]} /></button>)}</div>}
    </div>
  );
}

/* ---------- nine men's morris ---------- */

const MEN = ['#fdf6e6', '#2b2733'];
const spotOf = (i: number) => (rules.MILL_AT[i] as number[]).map((v) => 11 + v * 13);

function Mill({ room, busy, move }: BoardProps) {
  const s = room.state;
  const me = room.you;
  const [says, say] = useSays();
  const [pick, setPick] = useState(-1);
  const animating = useReplay(room, (e) => {
    if (e.type === 'go') { if (e.mill) { say(e.seat, t('mill_made')); haptic.medium(); } else haptic.soft(); return e.seat === me ? 0 : 450; }
    if (e.type === 'take') { haptic.heavy(); return e.seat === me ? 0 : 500; }
    return 0;
  });
  useEffect(() => setPick(-1), [s.seq]);
  const mine = myTurn(room) && !animating;
  const moves: { from: number; to: number }[] = mine && !s.take ? rules.millMoves(s, me) : [];
  const placing = mine && s.hand[me] > 0;
  const prey: number[] = mine && s.take ? rules.takeable(s.board, 1 - me) : [];
  const goals = moves.filter((m) => placing || m.from === pick).map((m) => m.to);
  const tap = (x: number, y: number) => {
    const i = (rules.MILL_AT as number[][]).findIndex((_, k) => { const [u, v] = spotOf(k); return Math.hypot(u - x, v - y) < 6.5; });
    if (i < 0 || busy) return;
    if (s.take) {
      if (!prey.includes(i)) { haptic.warning(); return; }
      haptic.medium();
      move({ type: 'take', at: i });
    } else if (goals.includes(i)) { haptic.tap(); move(placing ? { type: 'go', to: i } : { type: 'go', from: pick, to: i }); } else if (!placing && moves.some((m) => m.from === i)) { haptic.select(); setPick(i); }
  };
  const ring = (k: number) => { const a = 11 + (3 - k) * 13; return <rect key={k} x={a} y={a} width={100 - 2 * a} height={100 - 2 * a} />; };
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={(x) => <><i class="mill-man" style={{ background: MEN[x] }} /> {n(s.board.filter((c: number) => c === x).length + s.hand[x])}{s.hand[x] > 0 ? ` (+${n(s.hand[x])})` : ''}</>} />
      <div class="cloth cloth-mill">
        <Scene w={100} h={100} onDown={mine ? tap : undefined}>
          <rect width="100" height="100" fill="#d9a25b" />
          <g fill="none" stroke="#5b3413" stroke-width="1">{[3, 2, 1].map(ring)}<path d="M50 11V37M50 63V89M11 50H37M63 50H89" /></g>
          {s.board.map((c: number, i: number) => {
            const [x, y] = spotOf(i);
            return (
              <g key={i} data-i={i}>
                <circle cx={x} cy={y} r="1.9" fill="#5b3413" />
                {goals.includes(i) && <circle cx={x} cy={y} r="3.6" class="mill-goal" />}
                {c >= 0 && (
                  <g class="set-down">
                    <circle cx={x + 0.5} cy={y + 0.9} r="5" fill="#000" opacity=".25" />
                    <circle cx={x} cy={y} r="5" fill={MEN[c]} stroke={c ? '#000' : '#c9b48c'} stroke-width=".5" />
                    <circle cx={x} cy={y} r="3.2" fill="none" stroke={c ? '#5a5468' : '#d8c7a2'} stroke-width=".7" />
                    {(pick === i || prey.includes(i) || (s.last.includes(i) && !mine)) && <circle cx={x} cy={y} r="5.6" fill="none" stroke={prey.includes(i) ? '#ff3b57' : '#7b5cff'} stroke-width="1.1" />}
                  </g>
                )}
              </g>
            );
          })}
        </Scene>
      </div>
      <p class="hint center turn-line">{animating ? ' ' : mine ? t(s.take ? 'mill_take' : placing ? 'mill_put' : 'mill_move') : turnLine(room)}</p>
    </div>
  );
}

/* ---------- walls and ways ---------- */

/* A square is 10 wide with a gap of 2; the board is turned so that one's own side is at the bottom. */
const Q = 12;
const TURN = [0, 180, 270, 90];

function Walls({ room, busy, move }: BoardProps) {
  const s = room.state;
  const me = room.you;
  const [says, say] = useSays();
  const [dir, setDir] = useState<'' | 'h' | 'v'>('');
  const [at, setAt] = useState(-1);
  const animating = useReplay(room, (e) => {
    if (e.type === 'wall') { haptic.medium(); if (e.seat !== me) say(e.seat, t('walls_wall')); return e.seat === me ? 0 : 500; }
    if (e.type === 'step') { haptic.soft(); return e.seat === me ? 0 : 450; }
    return 0;
  });
  useEffect(() => { setAt(-1); setDir(''); }, [s.moves]);
  const mine = myTurn(room) && !animating;
  const steps: number[] = mine ? rules.wallSteps(s, me) : [];
  const deg = TURN[Math.max(me, 0)];
  /* from the screen to the board's own squares */
  const back = (x: number, y: number): [number, number] => { const W2 = Q * 9 + 2; return deg === 0 ? [x, y] : deg === 180 ? [W2 - x, W2 - y] : deg === 90 ? [y, W2 - x] : [W2 - y, x]; };
  const side = deg === 90 || deg === 270;
  /* lying and standing as seen on the screen */
  const real = (d: 'h' | 'v') => (side ? (d === 'h' ? 'v' : 'h') : d);
  const tap = (sx: number, sy: number) => {
    const [x, y] = back(sx, sy);
    if (!dir) {
      const c = Math.floor((y - 1) / Q) * 9 + Math.floor((x - 1) / Q);
      if (steps.includes(c) && !busy) { haptic.tap(); move({ type: 'step', to: c }); }
      return;
    }
    const k = (v: number) => Math.max(0, Math.min(7, Math.round((v - 1) / Q) - 1));
    setAt(k(y) * 8 + k(x));
    haptic.select();
  };
  const why = dir && at >= 0 ? rules.wallFits(s, real(dir), at) : 'x';
  const Wall = ({ d, i, cls = '', fill = '#7a4a22' }: { d: string; i: number; cls?: string; fill?: string }) => {
    const [r, c] = [Math.floor(i / 8), i % 8];
    return d === 'h' ? <rect class={cls} x={c * Q + 2} y={(r + 1) * Q - 0.2} width={Q * 2 - 2} height="2.4" rx="1" fill={fill} /> : <rect class={cls} x={(c + 1) * Q - 0.2} y={r * Q + 2} width="2.4" height={Q * 2 - 2} rx="1" fill={fill} />;
  };
  const size = Q * 9 + 2;
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={(x) => <>🧱 {n(s.left[x])}</>} />
      <div class="cloth cloth-walls">
        <Scene w={size} h={size} onDown={mine ? tap : undefined} onMove={mine && dir ? tap : undefined}>
          <g transform={`rotate(${deg} ${size / 2} ${size / 2})`}>
            <rect width={size} height={size} fill="#f3dfc0" />
            {Array.from({ length: 81 }, (_, i) => {
              const goal = (s.active as number[]).filter((x) => rules.homeOf(x, i));
              const own = goal.includes(me);
              return <rect key={i} x={(i % 9) * Q + 2} y={Math.floor(i / 9) * Q + 2} width="10" height="10" rx="1.6" fill={own ? COLORS[me] : '#dcb887'} fill-opacity={own ? 0.35 : 1} />;
            })}
            {!dir && steps.map((c) => <circle key={c} data-step={c} class="walls-step" cx={(c % 9) * Q + 7} cy={Math.floor(c / 9) * Q + 7} r="2.6" fill={COLORS[me]} />)}
            {s.h.map((i: number) => <Wall key={`h${i}`} d="h" i={i} cls="laid" fill={s.last?.dir === 'h' && s.last.at === i ? COLORS[s.last.seat] : undefined} />)}
            {s.v.map((i: number) => <Wall key={`v${i}`} d="v" i={i} cls="laid" fill={s.last?.dir === 'v' && s.last.at === i ? COLORS[s.last.seat] : undefined} />)}
            {dir && at >= 0 && <Wall d={real(dir)} i={at} cls="walls-try" fill={why ? '#ff3b57' : COLORS[me]} />}
            {(s.active as number[]).map((x) => (
              <g key={x} class="walls-pawn" style={{ transform: `translate(${(s.pos[x] % 9) * Q + 7}px, ${Math.floor(s.pos[x] / 9) * Q + 7}px)` }}>
                <circle cx=".4" cy=".7" r="3.9" opacity=".25" /><circle r="3.9" fill={COLORS[x]} stroke="#fff" stroke-width=".8" /><circle r="1.5" fill="#fff" opacity=".75" />
              </g>
            ))}
          </g>
        </Scene>
      </div>
      <p class="hint center turn-line">{animating ? ' ' : mine ? (!dir ? t(steps.length ? 'walls_hint' : 'walls_place') : at >= 0 && why ? t(`err_${why.toLowerCase()}`) : t('walls_place')) : turnLine(room)}</p>
      {mine && (
        <div class="acts row walls-acts">
          <button class={`step${!dir ? ' on' : ''}`} aria-label={t('walls_step')} onClick={() => { haptic.select(); setDir(''); }}>👣</button>
          <button class={`step${dir === 'h' ? ' on' : ''}`} disabled={!s.left[me]} aria-label={t('walls_wall')} onClick={() => { haptic.select(); setDir('h'); }}><i class="lying" /></button>
          <button class={`step${dir === 'v' ? ' on' : ''}`} disabled={!s.left[me]} aria-label={t('walls_wall')} onClick={() => { haptic.select(); setDir('v'); }}><i class="standing" /></button>
          {!steps.length && !dir ? <Button disabled={busy} onClick={() => move({ type: 'stay' })}>{t('pass')}</Button>
            : <Button disabled={busy || !dir || at < 0 || !!why} onClick={() => { haptic.medium(); move({ type: 'wall', dir: real(dir as 'h' | 'v'), at }); }}>{t('walls_build')}</Button>}
        </div>
      )}
    </div>
  );
}

/* ---------- five in a row ---------- */

const LN = rules.LN;
const GAP = 100 / (LN + 1);
const lineAt = (c: number) => [((c % LN) + 1) * GAP, (Math.floor(c / LN) + 1) * GAP];

function Five({ room, busy, move }: BoardProps) {
  const s = room.state;
  const [pick, setPick] = useState(-1);
  const animating = useReplay(room, (e) => { if (e.type === 'put') { haptic.soft(); return e.seat === room.you ? 0 : 300; } return 0; });
  useEffect(() => setPick(-1), [s.board]);
  const mine = myTurn(room) && !animating;
  const aim = (x: number, y: number) => {
    const c = Math.round(y / GAP - 1) * LN + Math.round(x / GAP - 1);
    if (x < GAP / 2 || y < GAP / 2 || x > 100 - GAP / 2 || y > 100 - GAP / 2 || s.board[c] !== '.') return;
    if (c !== pick) haptic.select();
    setPick(c);
  };
  const ends = s.line ? [lineAt(s.line[0]), lineAt(s.line[4])] : null;
  const r = GAP * 0.45;
  return (
    <div class="hf">
      <TablePlayers room={room} note={(x) => <>{x === s.black ? '⚫' : '⚪'} {t(x === s.black ? 'stone_black' : 'stone_white')}</>} />
      <div class="cloth cloth-go">
        <Scene w={100} h={100} onDown={mine ? aim : undefined} onMove={mine ? aim : undefined}>
          <rect width="100" height="100" fill="#e6b968" />
          {Array.from({ length: LN }, (_, i) => <path key={i} d={`M${GAP} ${(i + 1) * GAP}H${100 - GAP}M${(i + 1) * GAP} ${GAP}V${100 - GAP}`} stroke="#6b4417" stroke-width=".35" />)}
          {[42, 48, 84, 120, 126].map((c) => <circle key={c} cx={lineAt(c)[0]} cy={lineAt(c)[1]} r=".8" fill="#6b4417" />)}
          {Array.from(s.board as string).map((c, i) => {
            if (c === '.') return null;
            const [x, y] = lineAt(i);
            const dark = Number(c) === s.black;
            return <g key={i} class="set-down"><circle cx={x + 0.3} cy={y + 0.5} r={r} fill="#000" opacity=".22" /><circle cx={x} cy={y} r={r} fill={dark ? '#1d1c22' : '#fbfaf5'} /><circle cx={x - 1} cy={y - 1.1} r="1" fill="#fff" opacity={dark ? 0.28 : 0.95} />{s.last === i && !ends && <circle cx={x} cy={y} r="1.1" fill={dark ? '#fff' : '#e23b4e'} />}</g>;
          })}
          {ends && <path d={`M${ends[0]}L${ends[1]}`} stroke="#ff3b57" stroke-width="1.6" stroke-linecap="round" class="five-line" />}
          {pick >= 0 && <circle cx={lineAt(pick)[0]} cy={lineAt(pick)[1]} r={r} fill={room.you === s.black ? '#1d1c22' : '#fbfaf5'} opacity=".62" stroke="#7b5cff" stroke-width=".8" />}
        </Scene>
      </div>
      <p class="hint center turn-line">{animating ? ' ' : mine ? t('five_hint') : turnLine(room)}</p>
      {mine && <div class="acts"><Button disabled={busy || pick < 0} onClick={() => { haptic.medium(); move({ type: 'put', at: pick }); }}>{t('go_put')}</Button></div>}
    </div>
  );
}

/* ---------- colour spill ---------- */

const SPILL = ['#ef4455', '#ffb627', '#39b764', '#3d8bfd', '#9b5de5', '#2b2d42'];
const SIGN = ['♥', '★', '▲', '●', '◆', '■']; /* also told apart without colours */

function Flood({ room, busy, move }: BoardProps) {
  const s = room.state;
  const me = Math.max(room.you, 0);
  const [says, say] = useSays();
  const animating = useReplay(room, (e) => { if (e.type === 'spill') { if (e.got) say(e.seat, `+${n(e.got)}`); haptic.soft(); return e.seat === room.you ? 250 : 650; } return 0; });
  const mine = myTurn(room) && !animating;
  const shut = rules.shutOut(s) as number[];
  const size = s.tiles.length;
  /* one's own corner is always at the bottom on the left */
  const order = Array.from({ length: size }, (_, i) => (me === 1 ? size - 1 - i : i));
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={(x) => <><i class="dab" style={{ background: SPILL[shut[x]] }} /> {n(s.pts[x])}</>} />
      <div class="spill" dir="ltr">{order.map((i) => <i key={i} class={`${s.owner[i] === me ? 'own' : s.owner[i] >= 0 ? 'his' : ''}${s.fresh.includes(i) ? ' fresh' : ''}`} style={{ background: SPILL[s.tiles[i]] }}>{SIGN[s.tiles[i]]}</i>)}</div>
      <div class="spill-bar" dir="ltr"><i style={{ flex: s.pts[me], background: SPILL[shut[me]] }} /><i class="rest" style={{ flex: size - s.pts[0] - s.pts[1] }} /><i style={{ flex: s.pts[1 - me], background: SPILL[shut[1 - me]] }} /></div>
      <p class="hint center turn-line">{animating ? ' ' : mine ? t('flood_hint') : turnLine(room)}</p>
      {room.you >= 0 && room.status === 'playing' && (
        <div class="dabs" dir="ltr">{SPILL.map((c, i) => <button key={c} data-c={i} aria-label={`${i + 1}`} disabled={!mine || busy || shut.includes(i)} style={{ background: c }} onClick={() => { haptic.medium(); move({ type: 'spill', c: i }); }}>{SIGN[i]}{mine && !shut.includes(i) && <small>+{n((rules.spilled(s, room.you, i) as number[]).length)}</small>}</button>)}</div>
      )}
    </div>
  );
}

export default function Boards(p: BoardProps) {
  const Game = { go: Go, mill: Mill, walls: Walls, five: Five, flood: Flood }[p.room.game as string] || Corners;
  return <Game {...p} />;
}
