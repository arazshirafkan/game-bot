// Games outside of the one that is open: my own that go on, those one can watch, the last ones and their recordings.
import { useEffect, useRef, useState } from 'preact/hooks';
import { seatName, useApp } from '../ctx';
import { n, rtl, t } from '../i18n';
import { statesOf, type Tape } from '../rules';
import { ago, Coins, type Look, social } from '../social';
import { call, haptic } from '../tg';
import { Avatar, Button, GameArt, Icon, Spinner } from '../ui';
import { useBoard } from './Room';

type Seat = { name: string; code: string | null; look?: Look | null; bot: boolean };
const names = (list: Seat[]) => list.map((s) => seatName(s, t, n)).join(rtl() ? '، ' : ', ');

/* ---------- on the home screen: my games, the challenge of the day, games to watch ---------- */

type Mine = { id: string; game: string; status: string; slow: boolean; turn: boolean; left: number; others: Seat[] };
export function MyGames() {
  const { go } = useApp();
  const [list, setList] = useState<Mine[]>([]);
  useEffect(() => {
    const load = () => { if (document.visibilityState === 'visible') call<{ list: Mine[] }>('social', { do: 'games' }).then((r) => setList(r.list)).catch(() => { /* the next round */ }); };
    load();
    const id = window.setInterval(load, 30000);
    return () => window.clearInterval(id);
  }, []);
  if (!list.length) return null;
  return (
    <div class="card list my-games">
      <div class="list-title">{t('mg_title')}</div>
      {list.map((g) => (
        <button key={g.id} class={`list-item option${g.turn ? ' due' : ''}`} data-room={g.id} onClick={() => { haptic.tap(); go({ name: 'room', game: g.game, room: g.id }); }}>
          <GameArt game={g.game} size={40} />
          <span class="spacer ellipsis"><b class="ellipsis">{t(`game_${g.game}`)}</b><small class="hint ellipsis"><bdi>{names(g.others) || t('mg_waiting')}</bdi></small></span>
          <span class={`chip${g.turn ? ' gold' : ''}`}>{t(g.status === 'waiting' ? 'mg_waiting' : g.turn ? 'mg_turn' : 'mg_theirs')}{g.slow && g.turn && g.left > 0 && <small> {t('slow_left', { n: Math.max(1, Math.round(g.left / 3600)) })}</small>}</span>
        </button>
      ))}
    </div>
  );
}

type Day = { game: string; state: 'new' | 'play' | 'done'; score: number; rank: number; n: number; coins: number; top: { name: string; code: string; look: Look; score: number; me: boolean }[] };
export function Challenge() {
  const { go } = useApp();
  const [c, setC] = useState<Day | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => { call<Day>('social', { do: 'challenge' }).then(setC).catch(() => { /* not today */ }); }, []);
  if (!c) return null;
  return (
    <div class="card challenge" data-game={c.game}>
      <GameArt game={c.game} size={56} />
      <button class="challenge-text" onClick={() => { haptic.tap(); setTable(true); }}>
        <small class="hint">{t('dc_title')}</small>
        <b class="ellipsis">{t(`game_${c.game}`)}</b>
        <small class="hint">{c.state === 'done' ? `${t('dc_rank', { r: c.rank, n: c.n })} ⭐ ${n(c.score)}` : c.n ? t('dc_n', { n: c.n }) : t('dc_first')}</small>
      </button>
      {c.state === 'done' ? <span class="chip gold">✓</span> : <Button small onClick={() => go({ name: 'solo', game: c.game, day: true })}>{t(c.state === 'play' ? 'dc_go' : 'dc_play')}</Button>}
      {table && (
        <div class="overlay" onClick={() => setTable(false)}>
          <div class="sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>{t('dc_title')}</h2>
            <p class="hint">{t('dc_text')} +<Coins n={c.coins} /></p>
            <div class="list scroll">
              {!c.top.length && <p class="hint center">{t('dc_first')}</p>}
              {c.top.map((r, i) => <div key={r.code} class={`list-item${r.me ? ' me' : ''}`}><div class="rank">{['🥇', '🥈', '🥉'][i] || n(i + 1)}</div><Avatar name={r.name} size="sm" seed={r.code} look={r.look} /><div class="spacer ellipsis"><bdi>{r.name}</bdi></div><b>{n(r.score)}</b></div>)}
            </div>
            <Button kind="ghost" block onClick={() => setTable(false)}>{t('close')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

type Live = { id: string; game: string; friend: boolean; ranked: boolean; cup: boolean; seats: Seat[] };
export function LiveScreen() {
  const { go } = useApp();
  const [list, setList] = useState<Live[] | null>(null);
  useEffect(() => {
    const load = () => call<{ list: Live[] }>('social', { do: 'live' }).then((r) => setList(r.list)).catch(() => setList((l) => l || []));
    load();
    const id = window.setInterval(load, 10000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div class="screen-in">
      <h1 class="page-title">{t('live_title')}</h1>
      <p class="hint">{t('live_note')}</p>
      {!list ? <div class="center-pad"><Spinner /></div> : !list.length ? <div class="card center-pad hint">{t('live_none')}</div> : (
        <div class="card list live-list">{list.map((g) => (
          <button key={g.id} class="list-item option" data-room={g.id} onClick={() => { haptic.tap(); go({ name: 'room', game: g.game, room: g.id, watch: true }); }}>
            <GameArt game={g.game} size={44} />
            <span class="spacer ellipsis"><b class="ellipsis">{t(`game_${g.game}`)}</b><small class="hint ellipsis"><bdi>{names(g.seats)}</bdi></small></span>
            {g.friend && <span class="chip brand">{t('live_friend')}</span>}
            {(g.ranked || g.cup) && <Icon name="trophy" size={16} />}
            <Icon name="eye" size={18} />
          </button>
        ))}</div>
      )}
    </div>
  );
}

/* ---------- the last games ---------- */

type Past = { id: number; game: string; res: number; others: Seat[]; tape: number; at: number };
export function History() {
  const { go } = useApp();
  const [list, setList] = useState<Past[] | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { call<{ list: Past[] }>('social', { do: 'history' }).then((r) => setList(r.list)).catch(() => setList([])); }, []);
  if (!list || !list.length) return null;
  return (
    <>
      <div class="section-title">{t('hist_title')}</div>
      <div class="card list history">
        {list.slice(0, all ? 40 : 5).map((g) => (
          <button key={g.id} class="list-item option" disabled={!g.tape} aria-label={`${t(`game_${g.game}`)}${g.tape ? `, ${t('tape_watch')}` : ''}`} onClick={() => { haptic.tap(); go({ name: 'tape', id: g.tape }); }}>
            <GameArt game={g.game} size={36} />
            <span class="spacer ellipsis"><b class="ellipsis">{t(`game_${g.game}`)}</b><small class="hint ellipsis"><bdi>{names(g.others)}</bdi></small></span>
            <span class="past"><b class={['lost', 'won', 'even'][g.res]}>{t(['hist_lost', 'hist_won', 'hist_draw'][g.res])}</b><small class="hint">{ago(g.at)}</small></span>
            {g.tape ? <Icon name="replay" size={18} /> : <i class="no-tape" />}
          </button>
        ))}
        {!all && list.length > 5 && <button class="list-item option more" onClick={() => setAll(true)}>{t('hist_all')}</button>}
      </div>
    </>
  );
}

/* ---------- a recorded game ---------- */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Kept = { game: string; seat: number; seats: (Seat | null)[]; result: any; tape: Tape };
/* games in which a move takes its time on the board */
const LONG = ['pool', 'nine', 'cut', 'carrom', 'slide', 'golf', 'bowling', 'tanks', 'archery', 'skee', 'hoops', 'cups', 'gems', 'ludo', 'snakes'];

export function Replay({ id }: { id: number }) {
  const { back } = useApp();
  const [k, setK] = useState<Kept | null>(null);
  useEffect(() => { social<Kept>('tape', { id }).then((r) => { if (r) setK(r); else back(); }); }, [id]);
  return k ? <Player kept={k} /> : <div class="center-screen"><Spinner /></div>;
}
function Player({ kept }: { kept: Kept }) {
  const { game, seat, seats, result } = kept;
  const Board = useBoard(game);
  const [all, setAll] = useState<{ states: any[]; by: number[] } | null>(null);
  const [at, setAt] = useState(0);
  const [jump, setJump] = useState(0); /* a step back or a leap: the board starts afresh */
  const [runs, setRuns] = useState(false);
  const timer = useRef(0);
  useEffect(() => { statesOf(game, kept.tape, seat).then(setAll); }, []);
  const last = all ? all.states.length - 1 : 0;
  useEffect(() => {
    if (!runs || !all) return undefined;
    if (at >= last) { setRuns(false); return undefined; }
    timer.current = window.setTimeout(() => setAt(at + 1), LONG.includes(game) ? 2600 : 1100);
    return () => window.clearTimeout(timer.current);
  }, [runs, at, all]);
  if (!Board || !all) return <div class="center-screen"><Spinner /></div>;
  const to = (x: number) => {
    haptic.select();
    setRuns(false);
    const y = Math.max(0, Math.min(last, x));
    if (y !== at + 1) setJump((j) => j + 1);
    setAt(y);
  };
  const state = all.states[at];
  const who = at > 0 ? seats[all.by[at - 1]] : null;
  const room = {
    id: `tape`, game, status: 'playing', ver: at, you: seat, creator: false, slots: seats.map((_, i) => i).filter((i) => seats[i]), opts: {}, left: 0, turnSec: 0, open: null, result: null, back: 0, tape: 0, gain: null,
    seats: seats.map((s, i) => (s ? { ...s, me: i === seat, here: true } : null)), rematch: { votes: 0, needed: 0, mine: false }, state,
  };
  const arrow = (name: string, x: number, off: boolean, icon: string, flip = false) => <button class={`tape-btn${flip ? ' flip' : ''}`} data-go={name} aria-label={t(`tape_${name}`)} disabled={off} onClick={() => to(x)}><Icon name={icon} size={20} /></button>;
  return (
    <div class={`room room-${game} taped screen-in`}>
      <div class="tape-head"><b class="ellipsis">{t(`game_${game}`)}</b><span class="hint ellipsis">{who ? <bdi>{seatName(who, t, n)}</bdi> : t('tape_watch')}</span></div>
      <div class="tape-board"><Board key={jump} room={room} busy move={async () => false} /></div>
      <div class="tape-bar card">
        <input type="range" min={0} max={last} value={at} aria-label={t('tape_step', { n: at, m: last })} onInput={(e) => to(Number((e.target as HTMLInputElement).value))} />
        <div class="row">
          {arrow('start', 0, at === 0, 'first')}
          {arrow('prev', at - 1, at === 0, 'back')}
          <button class="tape-btn main" data-go="play" aria-label={t(runs ? 'tape_pause' : 'tape_play')} onClick={() => { haptic.medium(); if (at >= last) { setAt(0); setJump((j) => j + 1); } setRuns(!runs); }}><Icon name={runs ? 'pause' : 'play'} size={20} fill /></button>
          {arrow('next', at + 1, at >= last, 'back', true)}
          {arrow('end', last, at >= last, 'first', true)}
        </div>
        <small class="hint center">{t('tape_step', { n: at, m: last })}{at === last && <> 🏁 {result.draw ? t('result_draw') : t('result_team_won', { names: result.winners.map((i: number) => seatName(seats[i], t, n)).join(' & ') })}</>}</small>
      </div>
    </div>
  );
}
