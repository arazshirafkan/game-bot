// A multiplayer room: the lobby while seats fill (invite, seats, options, bots), then the game's
// board (loaded on demand), the players' header with turn timers, and the result sheet (rematch).
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { seatName, useApp } from '../ctx';
import { has, lang, n, rtl, t } from '../i18n';
import { payloadFor } from '../../tgcloud/lib/payload.js';
import { call, canShare, copyText, haptic, logEvent, onSite, openLink, shareLink, shareMessage, siteLink, switchInline } from '../tg';
import { Avatar, Button, GameArt, Icon, Overlay, Segmented, Spinner, TimerRing, toast } from '../ui';
import { type ChatState, errorText, myTurn, type RoomView, useRoom } from '../useRoom';
import { useVoice, type VoiceState } from '../voice';
import { Coins, inbox, loadInbox, loadMine, mine as myPage, openPlayer, PersonRow, social } from '../social';
import { ChatBar, ChatBubble, ChatPanel, isWave } from './Chat';
import { PACE_GAMES } from '../../tgcloud/lib/config.js';
import { play as sound } from '../sound';
import { onOff, paces, prefs, savePrefs, sizesOf } from './Setup';

export type BoardProps = { room: RoomView; busy: boolean; move: (a: Record<string, unknown>) => Promise<boolean>; voice?: VoiceState | null; leave?: () => void; invite?: () => void };

type Load = () => Promise<{ default: ComponentType<BoardProps> }>;
const from = (games: string[], load: Load): Record<string, Load> => Object.fromEntries(games.map((g) => [g, load]));
/* games where the fewest points win */
const FEWEST = ['hearts', 'golf', 'darts', 'sevens'];
const BOARDS: Record<string, Load> = {
  ttt: () => import('../games/TicTacToe'),
  bg: () => import('../games/Backgammon'),
  hokm: () => import('../games/Hokm'),
  ludo: () => import('../games/Ludo'),
  chess: () => import('../games/Chess'),
  reversi: () => import('../games/Reversi'),
  dots: () => import('../games/Dots'),
  rps: () => import('../games/Rps'),
  haft: () => import('../games/Haft'),
  checkers: () => import('../games/Checkers'),
  domino: () => import('../games/Domino'),
  sea: () => import('../games/Sea'),
  four: () => import('../games/Four'),
  mancala: () => import('../games/Mancala'),
  yacht: () => import('../games/Yacht'),
  mines: () => import('../games/Mines'),
  ...from(['hearts', 'spades', 'shelem', 'predict', 'baloot'], () => import('../games/Tricks')),
  ...from(['big2', 'bluff', 'maid', 'fish', 'durak', 'president', 'sevens'], () => import('../games/Shed')),
  ...from(['gin', 'pasur', 'crib', 'truco', 'scat'], () => import('../games/Collect')),
  poker: () => import('../games/Poker'),
  blackjack: () => import('../games/Blackjack'),
  ...from(['pool', 'nine', 'cut', 'carrom', 'slide'], () => import('../games/Pool')),
  ...from(['bowling', 'golf'], () => import('../games/Lanes')),
  ...from(['darts', 'archery', 'hoops', 'cups', 'skee', 'penalty'], () => import('../games/Aim')),
  ...from(['tanks', 'arena'], () => import('../games/Battle')),
  ...from(['letters', 'wordhunt', 'quartet'], () => import('../games/Words')),
  snakes: () => import('../games/Snakes'),
  ...from(['go', 'polys', 'mill', 'walls', 'five', 'flood'], () => import('../games/Boards')),
  ...from(['realm', 'legion', 'gems'], () => import('../games/War')),
  ...from(['estate'], () => import('../games/Estate')),
  ...from(['draw', 'relay'], () => import('../games/Draw')),
  ...from(['bingo', 'trivia', 'blanks', 'island', 'quips', 'bac'], () => import('../games/Party')),
  ...from(['wolf', 'council', 'oddword'], () => import('../games/Secret')),
  ...from(['pairs', 'clash', 'stacks', 'bounce', 'march'], () => import('../games/Arcade')),
  quest: () => import('../games/Quest'),
  flick: () => import('../games/Flick'),
  talk: () => import('../games/Lounge'),
};

/* The duels whose players stand in the shared header; every other board shows its players itself. */
const SHARED_HEADER = ['ttt', 'bg', 'chess', 'reversi', 'dots', 'rps', 'checkers', 'sea', 'four', 'mancala', 'mines'];
/* Partners sit opposite: the lobby shows two teams. */
const TEAMS = ['hokm', 'spades', 'shelem', 'baloot'];
const MARKS: Record<string, string[]> = {
  ttt: ['❌', '⭕'], bg: ['⚪', '⚫'], chess: ['⚪', '⚫'], reversi: ['⚫', '⚪'], dots: ['🔵', '🔴'], checkers: ['⚪', '⚫'], four: ['🔴', '🟡'], mines: ['🔵', '🔴'],
};
/* What stands under a player's name: their colour, or the points that matter in that game. */
function markOf(room: RoomView, i: number): string {
  if (MARKS[room.game]) return MARKS[room.game][i];
  if (room.game === 'mancala') return `🌱 ${n(room.state.pits[i * 7 + 6])}`;
  if (room.state.score) return `⭐ ${n(room.state.score[i])}`;
  return '';
}
function turnText(room: RoomView, mine: boolean): string {
  const name = seatName(room.seats[room.state.turn], t, n);
  if (room.game === 'rps') return mine ? t('rps_choose') : t('rps_waiting', { name });
  if (room.game === 'sea' && room.state.phase === 'place') return mine ? t('sea_place') : t('sea_wait', { name });
  return mine ? t('turn_you') : t('turn_other', { name });
}

export function useBoard(game: string) {
  const [Board, setBoard] = useState<ComponentType<BoardProps> | null>(null);
  useEffect(() => {
    BOARDS[game]().then((m) => setBoard(() => m.default));
  }, [game]);
  return Board;
}

function Seat({ seat, i, room, onSit, onOut }: { seat: RoomView; i: number; room: RoomView; onSit: (i: number) => void; onOut: (i: number) => void }) {
  if (!seat) {
    const canSit = room.you >= 0 && room.status === 'waiting';
    return (
      <div class="seat empty">
        <div class="avatar seat-empty">+</div>
        <span class="hint">{t('lobby_empty_seat')}</span>
        {canSit && !room.opts.match && room.slots.length > 2 && <button class="chip brand" onClick={() => onSit(i)}>{t('lobby_sit')}</button>}
      </div>
    );
  }
  const host = room.status === 'waiting' && room.creator && room.you >= 0 && !seat.me && !seat.bot && !room.opts.match && !room.opts.cup;
  return (
    <div class={`seat${seat.me ? ' me' : ''}${seat.here === false ? ' away' : ''}`}>
      <button class="person-face" disabled={!seat.code} aria-label={seat.name} onClick={() => { haptic.tap(); openPlayer(seat.code); }}><Avatar name={seat.name} bot={seat.bot} seed={seat.code || seat.name + i} look={seat.look} /></button>
      {host && <button class="put-out" aria-label={t('so_put_out')} onClick={() => onOut(i)}><Icon name="x" size={13} /></button>}
      <span class="ellipsis">{seat.me ? t('lobby_you') : seatName(seat, t, n)}</span>
      {seat.here === false && <span class="away-note">⏳ {t('lobby_not_here')}</span>}
    </div>
  );
}

type Invite = { id: string | null; link: string; text: string };

/*
 * The invitation sheet: send it in a chat, or copy the link. "Send" tries Telegram's share dialog
 * with the bot's invitation card, then the inline-mode chat picker, then the plain share sheet —
 * and every step is reported (logEvent), so a client where one of them fails can be seen.
 */
function InviteSheet({ game, roomId, onClose }: { game: string; roomId: string; onClose: () => void }) {
  const [inv, setInv] = useState<Invite | null>(null);
  const [failed, setFailed] = useState(false);
  const friends = inbox.use()?.friends || [];
  const [asked, setAsked] = useState<string[]>([]);
  useEffect(() => {
    loadInbox();
    /* on the website the invitation is the website's own address: it opens for anyone, with or without Telegram */
    if (onSite) setInv({ id: null, link: siteLink(payloadFor(game, roomId)), text: t('share_text', { game: t(`game_${game}`) }) });
    else call<Invite>('prepareInvite', { room: roomId }).then(setInv).catch(() => setFailed(true));
  }, []);

  const send = async () => {
    haptic.medium();
    if (onSite) {
      if (inv && (await shareLink(inv.link, inv.text))) {
        toast(t('lobby_invite_sent'), 'good');
        onClose();
      }
      return;
    }
    if (inv?.id) {
      try {
        const r = await shareMessage(inv.id);
        if (r.sent) {
          logEvent('invite', { step: 'sent' });
          toast(t('lobby_invite_sent'), 'good');
          onClose();
          return;
        }
        if (!r.error || r.error === 'USER_DECLINED') return;
        logEvent('invite', { step: 'share-failed', error: r.error });
      } catch (e) {
        logEvent('invite', { step: 'share-unavailable', error: String((e as Error)?.message || e) });
      }
    }
    try {
      switchInline(`room ${roomId}`);
      logEvent('invite', { step: 'inline' });
      return;
    } catch (e) {
      logEvent('invite', { step: 'inline-unavailable', error: String((e as Error)?.message || e) });
    }
    if (inv) openLink(`https://t.me/share/url?url=${encodeURIComponent(inv.link)}&text=${encodeURIComponent(inv.text)}`);
    else toast(t('error_generic'), 'bad');
  };

  const copy = async () => {
    if (!inv) return;
    const ok = await copyText(inv.link);
    if (ok) haptic.success();
    logEvent('invite', { step: ok ? 'copied' : 'copy-failed' });
    toast(t(ok ? 'invite_copied' : 'invite_copy_failed'), ok ? 'good' : 'bad');
  };

  return (
    <div class="overlay" onClick={onClose}>
      <div class="sheet invite-sheet" onClick={(e) => e.stopPropagation()}>
        <h2>{t('lobby_invite')}</h2>
        <p class="hint">{t('invite_how')}</p>
        <div class="stack">
          {(!onSite || canShare()) && <Button block disabled={!inv && !failed} onClick={send}><Icon name="share" size={18} />{t(onSite ? 'share_link' : 'invite_send')}</Button>}
          <Button kind={onSite && !canShare() ? 'primary' : 'secondary'} block disabled={!inv} onClick={copy}><Icon name="link" size={18} />{t('invite_copy')}</Button>
          {friends.length > 0 && <div class="list scroll invite-friends">{friends.map((p) => (
            <PersonRow key={p.code} p={p} note={p.online ? t('so_online') : undefined}>
              <Button small kind="secondary" disabled={asked.includes(p.code)} onClick={async () => { if (await social('invite', { code: p.code, room: roomId })) setAsked((a) => a.concat([p.code])); }}>{asked.includes(p.code) ? '✓' : t('so_invite')}</Button>
            </PersonRow>
          ))}</div>}
          {inv ? <div class="invite-link">{inv.link}</div> : !failed && <div class="invite-link"><Spinner /></div>}
          <Button kind="ghost" block onClick={onClose}>{t('close')}</Button>
        </div>
      </div>
    </div>
  );
}

/* The seats as they will be at the table: two teams, several players, or a duel. */
function Seats({ room, onSit, onOut = () => {} }: { room: RoomView; onSit: (i: number) => void; onOut?: (i: number) => void }) {
  const slots: number[] = room.slots;
  const seat = (i: number) => <Seat key={i} seat={room.seats[i]} i={i} room={room} onSit={onSit} onOut={onOut} />;
  if (TEAMS.includes(room.game) && slots.length === 4) {
    return (
      <div class="teams">
        {[0, 1].map((team) => (
          <div key={team} class={`card team team-${team}`}>
            <div class="team-label">{t('lobby_team', { n: team + 1 })}</div>
            {[team, team + 2].map(seat)}
          </div>
        ))}
      </div>
    );
  }
  if (slots.length > 2) return <div class="seat-grid">{slots.map((i) => <div key={i} class={`seat-slot slot-${i}`}>{seat(i)}</div>)}</div>;
  return <div class="duel">{seat(slots[0])}<div class="vs">VS</div>{seat(slots[1])}</div>;
}

/* Looking for players who chose the same number of players and the same voice. */
function Searching({ room, act }: { room: RoomView; act: (i: Record<string, unknown>) => Promise<boolean> }) {
  const { back } = useApp();
  return (
    <div class="lobby searching screen-in">
      <div class="lobby-head">
        <GameArt game={room.game} size={88} />
        <h1>{t(`game_${room.game}`)}</h1>
        <p class="hint waiting">{t('match_searching', { n: room.slots.filter((i: number) => room.seats[i]).length, m: room.slots.length })}<span class="dots"><i /><i /><i /></span></p>
      </div>
      <Seats room={room} onSit={() => {}} />
      <div class="chips"><span class="chip"><Icon name="users" size={14} />{t('players_n', { n: room.slots.length })}</span><span class="chip"><Icon name={room.opts.voice ? 'mic' : 'micoff'} size={14} />{t('setup_voice')}: {t(room.opts.voice ? 'setup_on' : 'setup_off')}</span></div>
      {room.opts.ranked && <div class="chips"><span class="chip gold"><Icon name="trophy" size={14} />{t('rank_match')}</span></div>}
      <p class="hint center">{t(room.opts.ranked ? 'rank_note' : 'match_note')}</p>
      <div class="stack lobby-actions"><Button kind="ghost" block onClick={async () => { if (await act({ action: 'leave' })) back(); }}>{t('match_cancel')}</Button></div>
    </div>
  );
}

/* My microphone, and the others with theirs. */
function VoiceBar({ room, voice }: { room: RoomView; voice: VoiceState }) {
  return (
    <div class="voice-bar">
      <button class={`mic${voice.mic ? ' on' : ''}`} aria-pressed={voice.mic} disabled={!voice.works} onClick={() => { haptic.medium(); voice.toggle(); }}>
        <Icon name={voice.mic ? 'mic' : 'micoff'} size={20} />
        <span>{t(!voice.works ? 'voice_none' : voice.denied ? 'voice_denied' : voice.mic ? 'voice_on' : 'voice_off')}</span>
      </button>
      <div class="voice-seats">
        {room.seats.map((s: RoomView, i: number) => {
          if (!s || s.me || s.bot) return null;
          const mic = !!voice.peers[i]?.mic;
          return <div key={i} class={`${mic ? 'on' : ''}${voice.peers[i]?.up ? ' up' : ''}`} data-seat={i} title={s.name}><Avatar name={s.name} size="sm" seed={s.code || s.name + i} look={s.look} /><i><Icon name={mic ? 'mic' : 'micoff'} size={10} /></i></div>;
        })}
      </div>
    </div>
  );
}

function Lobby({ room, act, busy }: { room: RoomView; act: (i: Record<string, unknown>) => Promise<boolean>; busy: boolean }) {
  const { back } = useApp();
  const filled = room.seats.filter(Boolean).length;
  const many = room.slots.length;
  const sizes = sizesOf(room.game);
  const people = room.seats.filter((s: RoomView) => s && !s.bot).length;
  const away = room.seats.filter((s: RoomView) => s && s.here === false).map((s: RoomView) => s.name);
  const [botsIn, setBotsIn] = useState(room.botsIn ?? 0);
  const at = useRef(Date.now());
  useEffect(() => {
    at.current = Date.now();
    setBotsIn(room.botsIn ?? 0);
    if (!room.botsIn) return undefined;
    const id = window.setInterval(() => setBotsIn(Math.max(0, (room.botsIn as number) - Math.floor((Date.now() - at.current) / 1000))), 500);
    return () => window.clearInterval(id);
  }, [room.ver, room.botsIn]);

  const [inviting, setInviting] = useState(false);
  const sit = (i: number) => act({ action: 'seat', seat: i });

  /* a match of a tournament: nothing to choose, nobody to invite */
  if (room.opts.cup) return (
    <div class="lobby screen-in">
      <div class="lobby-head"><GameArt game={room.game} size={88} /><h1>{t(`game_${room.game}`)}</h1><p class="hint waiting">{t('cup_match_wait')}<span class="dots"><i /><i /><i /></span></p></div>
      <Seats room={room} onSit={() => {}} />
      <p class="hint center">{t('cup_how')}</p>
      <div class="stack lobby-actions"><Button kind="ghost" block onClick={back}>{t('back')}</Button></div>
    </div>
  );

  return (
    <div class="lobby screen-in">
      <div class="lobby-head">
        <GameArt game={room.game} size={88} />
        <h1>{t(`game_${room.game}`)}</h1>
        <p class="hint waiting">
          {away.length && filled === many ? t('lobby_waiting_for', { name: away.join(rtl() ? '، ' : ', ') }) : t('lobby_waiting', { n: filled, m: many })}
          <span class="dots"><i /><i /><i /></span>
        </p>
      </div>

      <Seats room={room} onSit={sit} onOut={(i) => act({ action: 'out', seat: i })} />

      {room.you < 0 && <p class="hint center">{t('lobby_spectating')}</p>}

      {room.game === 'bg' && (
        <div class="card pad lobby-opt">
          <span class="hint">{t('lobby_match_to')}</span>
          {room.creator ? (
            <Segmented value={room.opts.target || 3} options={[3, 5].map((v) => ({ value: v, label: t('lobby_points', { n: v }) }))} onChange={(v) => act({ action: 'opts', target: v })} />
          ) : (
            <b>{t('lobby_points', { n: room.opts.target || 3 })}</b>
          )}
        </div>
      )}
      <div class="card lobby-choices">
        {sizes.length > 1 && (
          <div class={`choice${sizes.length > 5 ? ' wide' : ''}`} data-c="size"><span><Icon name="users" size={18} />{t('setup_players')}</span>
            {room.creator && room.you >= 0 ? <Segmented value={many} options={sizes.map((v) => ({ value: v, label: n(v) }))} onChange={(v) => act({ action: 'opts', size: v })} /> : <b>{n(many)}</b>}
          </div>
        )}
        {PACE_GAMES.includes(room.game) && (
          <div class="choice wide" data-c="pace"><span><Icon name="clock" size={18} />{t('pace')}</span>
            {room.creator && room.you >= 0 ? <Segmented value={room.opts.pace || 'normal'} options={paces()} onChange={(v) => act({ action: 'opts', pace: v })} /> : <b>{t(`pace_${room.opts.pace || 'normal'}`)}</b>}
          </div>
        )}
        {room.opts.pace === 'slow' ? <p class="hint">{t('pace_slow_note')}</p> : <div class="choice" data-c="voice"><span><Icon name={room.opts.voice ? 'mic' : 'micoff'} size={18} />{t('setup_voice')}</span>
          {room.creator && room.you >= 0 && people < 2 ? <Segmented value={room.opts.voice ? 1 : 0} options={onOff()} onChange={(v) => act({ action: 'opts', voice: !!v })} /> : <b>{t(room.opts.voice ? 'setup_on' : 'setup_off')}</b>}
        </div>}
      </div>

      <div class="stack lobby-actions">
        {room.you >= 0 && (
          <Button block onClick={() => { haptic.medium(); setInviting(true); }}><Icon name="share" size={18} />{t('lobby_invite')}</Button>
        )}
        {room.canStart && room.creator && room.you >= 0 && (
          <Button kind="secondary" block disabled={busy} onClick={() => act({ action: 'start' })}>
            <Icon name="play" size={16} fill />
            {t('lobby_start_now', { n: room.seats.filter((s: RoomView) => s && s.here !== false).length })}
          </Button>
        )}
        {room.creator && room.you >= 0 && (
          <Button kind="secondary" block disabled={busy || botsIn > 0} onClick={() => act({ action: 'bots' })}>
            <Icon name="bot" size={18} />
            {botsIn > 0 ? t('lobby_fill_in', { s: botsIn }) : many > 2 ? t('lobby_fill_bots') : t('lobby_play_bot')}
          </Button>
        )}
        {room.creator && room.you >= 0 && <p class="hint center bot-note">{t('lobby_bot_note')}</p>}
        {room.you >= 0 && (
          <Button kind="ghost" block onClick={async () => { if (await act({ action: 'leave' })) back(); }}>{t('lobby_leave')}</Button>
        )}
      </div>
      {inviting && <InviteSheet game={room.game} roomId={room.id} onClose={() => setInviting(false)} />}
    </div>
  );
}

/* The players across the top, with the turn highlighted and its timer. */
function Players({ room }: { room: RoomView }) {
  if (!SHARED_HEADER.includes(room.game)) return null;
  const turn = room.status === 'playing' ? room.state.turn : -1;
  return (
    <div class="players">
      {room.seats.map((s: RoomView, i: number) => (
        <div key={i} class={`player${turn === i ? ' active' : ''}${i === 1 ? ' end' : ''}`} onClick={s?.code && !s.me ? () => openPlayer(s.code) : undefined}>
          <Avatar name={s?.name || '?'} size="sm" bot={s?.bot} seed={s?.code || (s?.name || '') + i} look={s?.look} />
          <div class="player-name">
            <b class="ellipsis">{s?.me ? t('lobby_you') : seatName(s, t, n)}</b>
            <span>{markOf(room, i)}</span>
          </div>
          {turn === i && <TimerRing key={`${room.ver}`} left={room.left} total={room.turnSec} size={30} />}
        </div>
      ))}
    </div>
  );
}

/* Everyone's points at the end, best first (fewest first where points are bad). */
function Standings({ room, winners, pts = room.state.pts }: { room: RoomView; winners: number[]; pts?: number[] }) {
  const order = (room.state.active as number[]).slice().sort((a, b) => Number(winners.includes(b)) - Number(winners.includes(a)) || (FEWEST.includes(room.game) ? pts[a] - pts[b] : pts[b] - pts[a]));
  return (
    <div class="standings">
      {order.map((seat) => (
        <div key={seat} class={seat === room.you ? 'me' : ''}>
          <span>{winners.includes(seat) ? '🏆' : ''}</span>
          <b class="ellipsis">{seat === room.you ? t('lobby_you') : seatName(room.seats[seat], t, n)}</b>
          <em>{n(pts[seat])}</em>
        </div>
      ))}
    </div>
  );
}

/* Signed number: +5, −3, 0. */
const signed = (x: number) => (x > 0 ? `+${n(x)}` : x < 0 ? `−${n(-x)}` : n(0));

/* Giving up, asked once more: in a game for two the other one wins, in a bigger one a computer player takes over. */
function GiveUp({ room, onYes, onClose }: { room: RoomView; onYes: () => void; onClose: () => void }) {
  return (
    <div class="overlay" onClick={onClose}>
      <div class="sheet give-up" role="dialog" onClick={(e) => e.stopPropagation()}>
        <div class="stack"><h2>{t('resign_q')}</h2><p class="hint">{t(room.seats.filter(Boolean).length > 2 ? 'resign_many' : 'resign_two')}</p>
          <Button kind="danger" block onClick={onYes}>{t('resign')}</Button><Button kind="ghost" block onClick={onClose}>{t('resign_no')}</Button></div>
      </div>
    </div>
  );
}

/* What the game is about, for whoever hasn't played it. */
function Help({ game, onClose }: { game: string; onClose: () => void }) {
  return (
    <div class="overlay" onClick={onClose}>
      <div class="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>{t(`game_${game}`)}</h2>
        <p class="help-text">{t(`help_${game}`)}</p>
        <Button block onClick={onClose}>{t('close')}</Button>
      </div>
    </div>
  );
}

function Result({ room, act, busy, chat, onChat, voice }: { voice: VoiceState | null; room: RoomView; act: (i: Record<string, unknown>) => Promise<boolean>; busy: boolean; chat: ChatState; onChat: (() => void) | null }) {
  const { back, swap, go } = useApp();
  const [looking, setLooking] = useState(false);
  const next = async () => {
    setLooking(true);
    try {
      const r = await call('createRoom', { game: room.game, size: room.slots.length, voice: !!room.opts.voice, pace: room.opts.pace, match: true, ranked: !!room.opts.ranked });
      swap({ name: 'room', game: room.game, room: r.id });
    } catch (e) {
      toast(errorText(e), 'bad');
      setLooking(false);
    }
  };
  useEffect(() => { loadMine(); }, [room.ver]); /* the purse and the quests have changed */
  const res = room.result;
  const mine = room.you >= 0;
  const won = mine && res.winners.includes(room.you);
  useEffect(() => {
    if (!mine) return;
    sound(won || res.draw ? 'win' : 'lose');
    if (won) haptic.success();
    else if (!res.draw) haptic.warning();
  }, [room.ver]);
  const names = res.winners.map((i: number) => seatName(room.seats[i], t, n)).filter(Boolean).join(' & ');
  let title = res.draw ? t('result_draw') : won ? t('result_win') : mine ? t('result_lose') : t('result_team_won', { names });
  if (!mine && !res.draw) title = t('result_team_won', { names });
  if (res.coop && mine) title = t(won ? 'coop_won' : 'coop_lost');
  else if (res.coop && !res.winners.length) title = t('coop_lost');
  const emoji = res.coop && !res.winners.length ? '🐉' : res.draw ? '🤝' : won ? '🏆' : mine ? '😔' : '🏁';
  return (
    <Overlay>
      {won && <div class="confetti">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--i': i, '--x': `${(i * 37) % 100}%`, '--d': `${((i * 53) % 11) * 70}ms`, '--t': `${1.5 + (i % 5) * 0.28}s` } as Record<string, string | number>} />)}</div>}
      <div class="result-emoji">{emoji}</div>
      <h1>{title}</h1>
      {res.forfeit !== undefined && <p class="hint">{t('result_forfeit', { name: seatName(room.seats[res.forfeit], t, n) || '?' })}</p>}
      {room.game === 'ttt' && <p class="hint">{t('ttt_score', { a: room.state.score[0], d: room.state.score[2], b: room.state.score[1] })}</p>}
      {room.game === 'bg' && <p class="hint">{t('bg_score', { a: room.state.score[0], b: room.state.score[1], target: room.state.target })}</p>}
      {room.game === 'hokm' && (room.state.active?.length || 4) === 4 && <p class="hint">{t('hokm_hands', { a: room.state.score[0], b: room.state.score[1], target: room.state.target })}</p>}
      {room.game === 'hokm' && room.state.active?.length < 4 && <Standings room={room} winners={res.winners} pts={room.state.score} />}
      {room.game === 'reversi' && <p class="hint">⚫ {t('score_line', { a: room.state.count[0], b: room.state.count[1] })} ⚪</p>}
      {room.game === 'dots' && <p class="hint">🔵 {t('score_line', { a: room.state.count[0], b: room.state.count[1] })} 🔴</p>}
      {room.game === 'mancala' && <p class="hint">🌱 {t('score_line', { a: room.state.pits[6], b: room.state.pits[13] })}</p>}
      {room.game === 'mines' && <p class="hint">🔵 {t('score_line', { a: room.state.count[0], b: room.state.count[1] })} 🔴</p>}
      {res.agreed && <p class="hint">{t('result_agreed')}</p>}
      {room.game === 'checkers' && res.draw && !res.agreed && <p class="hint">{t('checkers_quiet')}</p>}
      {['checkers', 'four', 'sea'].includes(room.game) && room.state.round > 1 && <p class="hint">{t('score_line', { a: room.state.score[0], b: room.state.score[1] })}</p>}
      {room.game === 'rps' && <p class="hint">{t('score_line', { a: room.state.score[0], b: room.state.score[1] })}</p>}
      {room.game === 'chess' && room.state.result && <p class="hint">{t(`chess_${room.state.result}`)}</p>}
      {['wolf', 'council'].includes(room.game) && <p class="hint">{room.game === 'wolf' ? '🐺' : '🗡️'} {room.seats.map((s: any, i: number) => (room.state.roles?.[i] === 'wolf' || room.state.spies?.[i] === 1 ? seatName(s, t, n) : '')).filter(Boolean).join(t('comma'))}</p>}
      {room.game === 'oddword' && room.state.both && <p class="hint">🕵️ {t('odd_was', { name: seatName(room.seats[room.state.odd], t, n) })}: {room.state.both.map((w: string[]) => w[Math.max(0, ['en', 'fr', 'ru', 'fa'].indexOf(lang()))]).join(' / ')}</p>}
      {room.state.pts && room.state.active && <Standings room={room} winners={res.winners} />}
      {['spades', 'shelem', 'baloot'].includes(room.game) && <p class="hint">{t('score_line', { a: room.state.score[Math.max(room.you, 0) % 2], b: room.state.score[1 - (Math.max(room.you, 0) % 2)] })}</p>}
      {mine && room.gain && (room.gain.coins > 0 || room.gain.rating !== undefined) && (
        <div class="chips earned">
          {room.gain.rating !== undefined && <span class={`chip ${room.gain.rating < 0 ? '' : 'gold'}`}><Icon name="trophy" size={14} />{t('rank_change', { n: signed(room.gain.rating) })}</span>}
          {room.gain.coins > 0 && <span class="chip">+<Coins n={room.gain.coins} /></span>}
        </div>
      )}
      {mine && room.opts.match && room.practice && <p class="hint">{t('result_practice')}</p>}
      <div class="stack" style={{ marginTop: '18px' }}>
        {mine && room.opts.match && <Button block disabled={busy || looking} onClick={next}><Icon name="search" size={18} />{t('match_next')}</Button>}
        {mine && room.opts.cup && <Button block onClick={() => swap({ name: 'cup', id: room.opts.cup })}><Icon name="trophy" size={18} />{t('cup_back')}</Button>}
        {mine && !room.opts.cup && (
          <Button kind={room.opts.match ? 'secondary' : 'primary'} block disabled={busy || room.rematch.mine} onClick={() => act({ action: 'rematch' })}>
            <Icon name="refresh" size={18} />
            {room.rematch.votes ? t('rematch_votes', { n: room.rematch.votes, m: room.rematch.needed }) : t('rematch')}
          </Button>
        )}
        {mine && room.tape > 0 && <Button kind="secondary" block onClick={() => go({ name: 'tape', id: room.tape })}><Icon name="replay" size={18} />{t('tape_watch')}</Button>}
        {onChat && <Button kind="secondary" block onClick={onChat}><Icon name="chat" size={18} />{t('chat')}{chat.unread > 0 && <i class="badge">{n(chat.unread)}</i>}</Button>}
        <Button kind="ghost" block onClick={back}>{t('back_home')}</Button>
        {voice && <VoiceBar room={room} voice={voice} />}
      </div>
    </Overlay>
  );
}

/* The other one offers a draw or wants a move back: yes or no. What became of my own question is said in a toast. */
function Asked({ room, act, busy }: { room: RoomView; act: (i: Record<string, unknown>) => Promise<boolean>; busy: boolean }) {
  const heard = useRef<number>(room.said?.n || 0);
  useEffect(() => {
    const s = room.said;
    if (!s || s.n <= heard.current) return;
    heard.current = s.n;
    if (s.yes && s.what === 'back') toast(t('ask_backed'));
    else if (!s.yes && s.mine) toast(t('ask_refused'));
  }, [room.said?.n]);
  if (!room.ask) return null;
  if (room.ask.mine) return <div class="asked mine"><span>{t('ask_sent')}</span></div>;
  return (
    <div class="asked card" role="alertdialog">
      <b>{t(`ask_${room.ask.what}_q`)}</b>
      <div class="row two"><Button small disabled={busy} onClick={() => act({ action: 'answer', yes: true })}>{t('ask_yes')}</Button><Button small kind="secondary" disabled={busy} onClick={() => act({ action: 'answer', yes: false })}>{t('ask_no')}</Button></div>
    </div>
  );
}

const WAVES = ['👍', '👏', '😂', '😮', '😢', '😡', '🔥', '❤️'];
/* Single emoji fly over the board for a moment: mine and the others'. */
function Waves({ chat, room }: { chat: ChatState; room: RoomView }) {
  const [list, setList] = useState<{ id: number; text: string; name: string; x: number }[]>([]);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!chat.ready) return;
    const last = chat.list.length ? chat.list[chat.list.length - 1].id : 0;
    const from = seen.current;
    seen.current = last;
    if (from === null) return;
    const fresh = chat.list.filter((m) => m.id > from && m.phrase < 0 && isWave(m.text)).map((m) => ({ id: m.id, text: m.text, name: m.me ? '' : seatName(room.seats[m.seat], t, n) || m.name, x: 18 + ((m.id * 37) % 60) }));
    if (!fresh.length) return;
    sound('react');
    setList((l) => l.concat(fresh).slice(-6));
    window.setTimeout(() => setList((l) => l.filter((w) => !fresh.some((f) => f.id === w.id))), 2600);
  }, [chat.list, chat.ready]);
  return <div class="waves" aria-hidden="true">{list.map((w) => <div key={w.id} style={{ insetInlineStart: `${w.x}%` }}><i>{w.text}</i>{w.name && <small class="ellipsis"><bdi>{w.name}</bdi></small>}</div>)}</div>;
}

export function Room({ game, roomId, watch = false }: { game: string; roomId: string; watch?: boolean }) {
  const { swap, back } = useApp();
  const { room, eyes, fatal, busy, move, action, chat, talk, hear, signal } = useRoom(game, roomId, (id) => swap({ name: 'room', game, room: id }));
  const voice = useVoice(room, talk, hear, signal);
  const [chatOn, setChatOn] = useState(prefs().chat);
  const switchChat = (on: boolean) => { setChatOn(on); savePrefs({ chat: on }); if (on) chat.read(); };
  const [chatting, setChatting] = useState(false);
  const [help, setHelp] = useState(false);
  const [giving, setGiving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [waving, setWaving] = useState(false);
  const [inviting, setInviting] = useState(false);
  const table = myPage.use()?.look.table;
  useEffect(() => { if (!myPage.get()) loadMine(); }, []);
  const openChat = (on: boolean) => { setChatting(on); chat.setOpen(on); };
  const Board = useBoard(game);
  const turnRef = useRef(false);
  const mine = myTurn(room);
  useEffect(() => {
    if (mine && !turnRef.current) { haptic.medium(); sound('turn'); }
    turnRef.current = mine;
  }, [mine]);

  if (fatal) return <div class="center-screen"><div class="stack"><div style={{ fontSize: '40px' }}>⌛</div><p>{fatal}</p></div></div>;
  if (!room || !Board) return <div class="center-screen"><Spinner /></div>;
  const panels = (
    <>
      {chatOn && <ChatBubble chat={chat} open={chatting} />}
      {chatOn && <Waves chat={chat} room={room} />}
      {asking && room.status === 'playing' && (
        <div class="overlay" onClick={() => setAsking(false)}>
          <div class="sheet" role="dialog" onClick={(e) => e.stopPropagation()}><div class="stack">
            <h2>{t('ask_menu')}</h2>
            {(['draw', 'back'] as const).filter((w) => room.can?.[w]).map((w) => <Button key={w} kind="secondary" block onClick={async () => { setAsking(false); await action({ action: 'ask', what: w }); }}><Icon name={w === 'draw' ? 'hand' : 'undo'} size={18} />{t(`ask_${w}`)}</Button>)}
            <Button kind="ghost" block onClick={() => setAsking(false)}>{t('close')}</Button>
          </div></div>
        </div>
      )}
      {chatting && <ChatPanel chat={chat} canWrite={room.you >= 0} onClose={() => openChat(false)} />}
      {giving && room.status === 'playing' && <GiveUp room={room} onClose={() => setGiving(false)} onYes={async () => { setGiving(false); const two = room.seats.filter(Boolean).length === 2; if ((await action({ action: 'leave' })) && !two) back(); }} />}
      {help && <Help game={game} onClose={() => setHelp(false)} />}
    </>
  );
  const bar = (
    <div class="room-bar">
      {has(`help_${game}`) && <button class="help-btn" aria-label={t('how_to_play')} onClick={() => { haptic.tap(); setHelp(true); }}>?</button>}
      {room.status === 'playing' && room.you >= 0 && game !== 'talk' && <button class="help-btn resign" aria-label={t('resign')} onClick={() => { haptic.tap(); setGiving(true); }}><Icon name="flag" size={17} /></button>}
      {(room.can?.draw || room.can?.back) && <button class="help-btn ask" aria-label={t('ask_menu')} onClick={() => { haptic.tap(); setAsking(true); }}><Icon name={room.can.back ? 'undo' : 'hand'} size={17} /></button>}
      {room.status === 'playing' && room.you >= 0 && chatOn && game !== 'talk' && <button class={`help-btn react${waving ? ' on' : ''}`} aria-label={t('react')} aria-expanded={waving} onClick={() => { haptic.tap(); setWaving(!waving); }}>😀</button>}
      {room.you < 0 && room.status === 'playing' && <span class="chip watch"><Icon name="eye" size={14} />{t('watching')}</span>}
      {eyes > 0 && room.you >= 0 && <span class="chip watch" title={t('watchers', { n: eyes })}><Icon name="eye" size={14} />{n(eyes)}</span>}
      {(room.you >= 0 || chat.list.length > 0) && <ChatBar chat={chat} on={chatOn} setOn={switchChat} onOpen={() => openChat(true)} />}
      {waving && <div class="wave-row card">{WAVES.map((e) => <button key={e} onClick={() => { haptic.tap(); setWaving(false); chat.send({ text: e }); }}>{e}</button>)}</div>}
    </div>
  );
  if (room.opts.match && room.you < 0 && !watch) {
    /* gone for too long while the others were waiting */
    if (room.status === 'waiting') return <div class="center-screen"><Spinner /></div>;
    return <div class="center-screen"><div class="stack"><div style={{ fontSize: '40px' }}>⌛</div><p>{t('match_lost')}</p><Button onClick={back}>{t('back_home')}</Button></div></div>;
  }
  if (room.status === 'waiting' && room.opts.match) return <><Searching room={room} act={action} />{bar}{panels}</>;
  if (room.status === 'waiting') return <><Lobby room={room} act={action} busy={busy} />{bar}{panels}</>;
  if (room.status === 'expired') return <div class="center-screen"><div class="stack"><div style={{ fontSize: '40px' }}>⌛</div><p>{t('error_room')}</p></div></div>;
  return (
    <div class={`room room-${room.game}${table ? ` tbl-${table}` : ''} screen-in`}>
      <Players room={room} />
      {room.status === 'playing' && SHARED_HEADER.includes(room.game) && room.state.turn >= 0 && (
        <div class={`turn-banner${mine ? ' mine' : ''}`}>
          {turnText(room, mine)}
        </div>
      )}
      <Asked room={room} act={action} busy={busy} />
      <Board key={room.back} room={room} busy={busy} move={move} voice={voice} leave={async () => { if (room.you < 0 || (await action({ action: 'leave' }))) back(); }} invite={() => setInviting(true)} />
      {inviting && <InviteSheet game={game} roomId={roomId} onClose={() => setInviting(false)} />}
      {voice && <VoiceBar room={room} voice={voice} />}
      {bar}
      {room.status === 'finished' && room.result && <Result voice={voice} room={room} act={action} busy={busy} chat={chat} onChat={chatOn ? () => openChat(true) : null} />}
      {panels}
    </div>
  );
}
