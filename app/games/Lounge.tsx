// A voice room: who is here, whose microphone is open, and little pictures that fly up from a player.
import { useState } from 'preact/hooks';
import { n, t } from '../i18n';
import type { BoardProps } from '../screens/Room';
import { openPlayer } from '../social';
import { haptic } from '../tg';
import { Avatar, Button, Icon } from '../ui';
import { nameOf, useEvents } from './common';

const SMILES = ['👏', '😂', '❤️', '🔥', '😮', '👍', '🎵', '👋'];

export default function Lounge({ room, busy, move, voice, leave, invite }: BoardProps) {
  const [fly, setFly] = useState<{ id: number; seat: number; i: number }[]>([]);
  useEvents(room, (events) => {
    const fresh = events.filter((e) => e.type === 'smile').map((e) => ({ id: e.n, seat: e.seat, i: e.i }));
    if (!fresh.length) return;
    setFly((f) => f.concat(fresh).slice(-12));
    window.setTimeout(() => setFly((f) => f.filter((x) => !fresh.some((y) => y.id === x.id))), 2200);
  });
  const here = room.seats.filter(Boolean).length;
  return (
    <div class="lounge">
      <div class="lobby-head"><h1>{t('game_talk')}</h1><p class="hint">{t(room.opts.open ? 'talk_open' : 'talk_private')}</p></div>
      <div class="lounge-seats">
        {room.seats.map((s: any, i: number) => {
          const mic = s && (s.me ? voice?.mic : voice?.peers[i]?.mic);
          return (
            <button key={i} data-seat={i} class={`lounge-seat${s ? '' : ' empty'}${mic ? ' mic-on' : ''}`} disabled={!s || s.me} onClick={() => { haptic.tap(); openPlayer(s.code); }}>
              {s ? <Avatar name={s.name} look={s.look} seed={s.code || s.name + i} size="lg" /> : <div class="avatar lg seat-empty">+</div>}
              <span class="ellipsis"><bdi>{s ? nameOf(room, i) : t('lobby_empty_seat')}</bdi></span>
              {s && <i class="lounge-mic"><Icon name={mic ? 'mic' : 'micoff'} size={13} /></i>}
              {fly.filter((f) => f.seat === i).map((f) => <em key={f.id}>{SMILES[f.i]}</em>)}
            </button>
          );
        })}
      </div>
      {room.you >= 0 && <div class="lounge-smiles">{SMILES.map((e, i) => <button key={e} disabled={busy} onClick={() => { haptic.soft(); move({ type: 'smile', i }); }}>{e}</button>)}</div>}
      <p class="hint center">{t('talk_rules')}</p>
      <div class="row two">
        {room.you >= 0 && <Button kind="secondary" block onClick={invite}><Icon name="share" size={18} />{t('lobby_invite')}</Button>}
        <Button kind="danger" block onClick={leave}><Icon name="leave" size={18} />{t('talk_leave')} ({n(here)})</Button>
      </div>
    </div>
  );
}
