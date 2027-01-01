// Twenty-One: the dealer on top, everyone's open cards and stakes, the stake or the next card below.
import { useEffect, useState } from 'preact/hooks';
import * as rules from '../../tgcloud/lib/games/poker.js';
import { n, t } from '../i18n';
import type { BoardProps } from '../screens/Room';
import { haptic } from '../tg';
import { Button } from '../ui';
import { myTurn } from '../useRoom';
import { Card, nameOf, turnLine, TablePlayers, useSays } from './common';
import { Back, signed, useReplay } from './kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Blackjack({ room, busy, move }: BoardProps) {
  const s = room.state;
  const me = room.you;
  const [says, say] = useSays();
  const chips = me >= 0 ? s.pts[me] || 0 : 0;
  const least = Math.min(rules.STAKE, chips);
  const [stake, setStake] = useState(50);
  const animating = useReplay(room, (e) => {
    const own = e.seat === me;
    if (e.type === 'deal') { haptic.soft(); return 500; }
    if (['hit', 'stand', 'double'].includes(e.type)) {
      say(e.seat, e.v > 21 ? t('bj_bust') : e.type === 'hit' ? n(e.v) : `${t(`bj_${e.type}`)} ${n(e.v)}`);
      if (own && e.v > 21) haptic.error(); else haptic.soft();
      return own ? 250 : 650;
    }
    if (e.type === 'round') { const x = e.add[me]; if (x > 0) haptic.success(); else if (x < 0) haptic.warning(); return 900; }
    return 0;
  });
  const mine = myTurn(room) && !animating;
  useEffect(() => { setStake((x) => Math.max(least, Math.min(chips, x))); }, [s.round, chips]);
  const betting = s.phase === 'bet';
  const over = !!s.last; /* the cards of the round before are still on the table */
  const value = (cards: string[]) => rules.count21(cards);
  const show = (cards: string[]) => { const c = value(cards); return c.soft && c.v < 21 && !over ? `${n(c.v - 10)} / ${n(c.v)}` : n(c.v); };
  const amount = Math.max(least, Math.min(chips, stake));
  const step = (d: number) => { haptic.select(); setStake(Math.max(least, Math.min(chips, Math.round((amount + d) / rules.STAKE) * rules.STAKE || least))); };
  const hands = (s.active as number[]).filter((x) => s.hands[x]);
  return (
    <div class="hf blackjack">
      <TablePlayers room={room} says={says} mark={(x) => (s.pts[x] ? '' : 'gone')} note={(x) => <>🪙 {n(s.pts[x])}{s.bets[x] > 0 && <em class="bet">{n(s.bets[x])}</em>}</>} />
      <div class="table kit-table bj-table">
        <small class="corner-note">{t('bj_round', { n: s.round, m: rules.ROUNDS })}</small>
        <div class="bj-dealer">
          <span class="bj-cards" style={{ '--n': Math.max(2, s.dealer.length) } as Record<string, number>}>{s.dealer.length ? (s.dealer as string[]).map((c, i) => <Card key={c} card={c} cls="fly" style={{ '--i': i }} />) : <><Back /><Back /></>}{s.phase === 'play' && <Back />}</span>
          <small>{t('bj_dealer')}{s.dealer.length > 0 && `: ${show(s.dealer)}`}</small>
        </div>
        <div class={`bj-hands${hands.length > 4 ? ' many' : ''}`}>
          {hands.map((x) => (
            <div key={x} class={`${s.turn === x ? 'on' : ''}${x === me ? ' me' : ''}${over ? (s.last[x] > 0 ? ' won' : s.last[x] < 0 ? ' lost' : '') : ''}`}>
              <span class="bj-cards" style={{ '--n': s.hands[x].length } as Record<string, number>}>{(s.hands[x] as string[]).map((c, i) => <Card key={c} card={c} cls="fly" style={{ '--i': i }} />)}</span>
              <small class="ellipsis">{nameOf(room, x)}</small>
              <b>{show(s.hands[x])}{over && <em> {s.last[x] ? signed(s.last[x]) : '='}</em>}</b>
            </div>
          ))}
        </div>
      </div>
      {mine && betting && (
        <div class="poker-raise">
          <button class="step" disabled={amount <= least} onClick={() => step(-rules.STAKE)}>−</button>
          <input type="range" aria-label={t('bj_bet')} min={least} max={chips} step={rules.STAKE} value={amount} onInput={(e) => setStake(Number((e.target as HTMLInputElement).value))} />
          <button class="step" disabled={amount >= chips} onClick={() => step(rules.STAKE)}>+</button>
        </div>
      )}
      <div class="acts row">
        {mine && betting && <Button disabled={busy} onClick={() => { haptic.medium(); move({ type: 'bet', n: amount }); }}>🪙 {t('bj_bet_do', { n: amount })}</Button>}
        {mine && !betting && (
          <>
            <Button kind="secondary" disabled={busy} onClick={() => { haptic.tap(); move({ type: 'stand' }); }}>{t('bj_stand')}</Button>
            {s.hands[me].length === 2 && chips >= s.bets[me] * 2 && <Button kind="secondary" disabled={busy} onClick={() => { haptic.medium(); move({ type: 'double' }); }}>{t('bj_double')}</Button>}
            <Button disabled={busy} onClick={() => { haptic.medium(); move({ type: 'hit' }); }}>{t('bj_hit')}</Button>
          </>
        )}
        {!mine && room.status === 'playing' && <p class="hint">{betting ? t('bj_wait') : turnLine(room)}</p>}
      </div>
    </div>
  );
}
