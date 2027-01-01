// What is chosen before a game: how many play, with or without voice, the chat open or closed; then look for
// players (only people who chose the same number and the same voice meet), or open a room for friends.
import { useState } from 'preact/hooks';
import { GAME_SEATS, PACE_GAMES, RANKED_GAMES } from '../../tgcloud/lib/config.js';
import { seatsText, useApp } from '../ctx';
import { n, t } from '../i18n';
import { call, haptic } from '../tg';
import { Button, GameArt, Icon, Segmented, toast } from '../ui';
import { errorText } from '../useRoom';

const KEY = 'play-prefs';
export type Prefs = { voice: boolean; chat: boolean; size: Record<string, number> };
export function prefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { voice: p.voice === true, chat: p.chat !== false, size: p.size && typeof p.size === 'object' ? p.size : {} };
  } catch {
    return { voice: false, chat: true, size: {} };
  }
}
export function savePrefs(p: Partial<Prefs>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...prefs(), ...p })); } catch { /* storage blocked: only for now */ }
}

/* The possible numbers of players, and the one chosen last (four where that is possible). */
export const sizesOf = (game: string) => { const [a, b] = (GAME_SEATS as Record<string, number[]>)[game]; return Array.from({ length: b - a + 1 }, (_, i) => a + i); };
function firstSize(game: string) {
  const all = sizesOf(game);
  const last = prefs().size[game];
  return all.includes(last) ? last : Math.max(all[0], Math.min(4, all[all.length - 1]));
}

export const paces = () => ['normal', 'fast', 'calm', 'slow'].map((value) => ({ value, label: t(`pace_${value}`) }));
export const onOff = () => [{ value: 0, label: t('setup_off') }, { value: 1, label: t('setup_on') }];

export function Setup({ game, onClose }: { game: string; onClose: () => void }) {
  const { go } = useApp();
  const [size, setSize] = useState(firstSize(game));
  const [voice, setVoice] = useState(prefs().voice);
  const [chat, setChat] = useState(prefs().chat);
  const [pace, setPace] = useState('normal');
  const slow = pace === 'slow';
  const [busy, setBusy] = useState(false);
  const sizes = sizesOf(game);
  async function play(match: boolean, ranked = false, bots = false) {
    savePrefs({ voice, chat, size: { ...prefs().size, [game]: size } });
    setBusy(true);
    try {
      const r = await call('createRoom', { game, size, voice: voice && !slow && !bots, match, ranked, bots, ...(ranked ? {} : { pace }) });
      onClose();
      go({ name: 'room', game, room: r.id });
    } catch (e) {
      toast(errorText(e), 'bad');
      setBusy(false);
    }
  }
  return (
    <div class="overlay" onClick={onClose}>
      <div class="sheet setup" role="dialog" aria-label={t(`game_${game}`)} onClick={(e) => e.stopPropagation()}>
        <header>
          <GameArt game={game} size={60} />
          <div><h2>{t(`game_${game}`)}</h2><span class="hint">{seatsText(game, t)}</span></div>
          <div class="spacer" />
          <button class="icon-btn" aria-label={t('close')} onClick={() => { haptic.tap(); onClose(); }}><Icon name="x" size={18} /></button>
        </header>
        {sizes.length > 1 && (
          <div class={`choice${sizes.length > 5 ? ' wide' : ''}`} data-c="size"><span><Icon name="users" size={18} />{t('setup_players')}</span><Segmented value={size} options={sizes.map((v) => ({ value: v, label: n(v) }))} onChange={setSize} /></div>
        )}
        {PACE_GAMES.includes(game) && <div class="choice wide" data-c="pace"><span><Icon name="clock" size={18} />{t('pace')}</span><Segmented value={pace} options={paces()} onChange={setPace} /></div>}
        {slow ? <p class="hint">{t('pace_slow_note')}</p> : <><div class="choice" data-c="voice"><span><Icon name="mic" size={18} />{t('setup_voice')}</span><Segmented value={voice ? 1 : 0} options={onOff()} onChange={(v) => setVoice(!!v)} /></div>
        <p class="hint">{t(voice ? 'setup_voice_on' : 'setup_voice_off')}</p></>}
        <div class="choice" data-c="chat"><span><Icon name="chat" size={18} />{t('setup_chat')}</span><Segmented value={chat ? 1 : 0} options={onOff()} onChange={(v) => setChat(!!v)} /></div>
        <div class="stack">
          {!slow && <Button block disabled={busy} onClick={() => play(true)}><Icon name="search" size={18} />{t('setup_find')}</Button>}
          {RANKED_GAMES.includes(game) && !slow && <Button kind="secondary" block disabled={busy} onClick={() => play(true, true)} class="ranked"><Icon name="trophy" size={18} />{t('rank_find')}</Button>}
          <Button kind={slow ? 'primary' : 'secondary'} block disabled={busy} onClick={() => play(false)}><Icon name="users" size={18} />{t('setup_friends')}</Button>
          {!slow && <Button kind="ghost" block class="with-bots" disabled={busy} onClick={() => play(false, false, true)}><Icon name="bot" size={18} />{t('setup_bots')}</Button>}
        </div>
      </div>
    </div>
  );
}
