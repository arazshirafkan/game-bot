// Big Two, Bluff, Odd Queen, Go Fish, Durak, President and Sevens: the other players on top, the table, your hand.
import { useEffect, useState } from 'preact/hooks';
import * as rules from '../../tgcloud/lib/games/shed.js';
import { n, t } from '../i18n';
import type { BoardProps } from '../screens/Room';
import { haptic } from '../tg';
import { Button, Icon } from '../ui';
import { myTurn } from '../useRoom';
import { Card, nameOf, turnLine, RANK, sortHand, SUIT, RED, TablePlayers, useSays } from './common';
import { Back, Banner, Hand, signed, useReplay } from './kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
const rankOf = (c: string) => Number(c.slice(1));
const cardsNote = (s: any) => (seat: number) => <><Icon name="cards" size={13} /> {n(s.counts[seat])}</>;

function BigTwo({ room, busy, move }: BoardProps) {
  const s = room.state;
  const mine = myTurn(room);
  const hand: string[] = rules.sort2(s.hands[room.you] || []);
  const [sel, setSel] = useState<string[]>([]);
  const [says, say] = useSays();
  useEffect(() => { setSel((x) => x.filter((c) => hand.includes(c))); }, [room.ver]);
  useReplay(room, (e) => {
    if (e.type === 'pass') say(e.seat, t('say_pass'));
    if (e.type === 'play' && e.seat !== room.you) haptic.soft();
    return 0;
  });
  const k = sel.length ? rules.combo(sel) : null;
  const ok = k && rules.beats(k, s.table) && (!s.low || sel.includes(s.low));
  const can = mine && s.table ? (rules.plays(hand) as string[][]).some((c) => { const x = rules.combo(c); return x && rules.beats(x, s.table); }) : true;
  const tap = (c: string) => { haptic.select(); setSel((x) => (x.includes(c) ? x.filter((y) => y !== c) : x.concat([c]).slice(-5))); };
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={cardsNote(s)} mark={(x) => (s.passed.includes(x) ? 'gone' : '')} />
      <div class="table kit-table">
        {s.table ? (
          <div class="big-play" key={s.table.cards.join('')}>
            {(s.table.cards as string[]).map((c, i) => <Card key={c} card={c} style={{ '--i': i }} cls="fly" />)}
            <span>{nameOf(room, s.table.seat)} · {t(s.table.size === 5 ? `five_${s.table.kind}` : `kind_${s.table.size}`)}</span>
          </div>
        ) : <Banner soft text={s.turn === room.you ? (s.low ? t('big2_low') : t('big2_lead')) : turnLine(room)} />}
        {mine && s.table && <div class="your-turn">{t('turn_you')}</div>}
      </div>
      <div class="acts row">
        {mine && s.table && <Button kind="secondary" disabled={busy} onClick={() => { haptic.tap(); move({ type: 'pass' }); }}>{t('say_pass')}</Button>}
        {mine && <Button disabled={busy || !ok} onClick={() => { haptic.medium(); move({ type: 'play', cards: sel }); }}>{k ? `${t('play_do')} · ${t(k.size === 5 ? `five_${k.kind}` : `kind_${k.size}`)}` : can ? t('play_pick') : t('big2_none')}</Button>}
      </div>
      {room.you >= 0 && <Hand cards={hand} sel={sel} live onTap={tap} />}
    </div>
  );
}

function Bluff({ room, busy, move }: BoardProps) {
  const s = room.state;
  const [sel, setSel] = useState<string[]>([]);
  const [says, say] = useSays();
  const [open, setOpen] = useState<any>(null);
  const hand = (s.hands[room.you] || []).slice().sort((a: string, b: string) => rankOf(a) - rankOf(b));
  useEffect(() => { setSel((x) => x.filter((c) => hand.includes(c))); }, [room.ver]);
  const animating = useReplay(room, (e) => {
    if (e.type === 'play') {
      say(e.seat, `${n(e.count)} × ${RANK(e.rank)}`);
      if (e.seat !== room.you) haptic.soft();
      return e.seat === room.you ? 0 : 500;
    }
    if (e.type === 'call') {
      setOpen(e);
      if (e.taker === room.you) haptic.error(); else haptic.medium();
      return 2600;
    }
    return 0;
  }, () => setOpen(null));
  const mine = myTurn(room) && !animating;
  const canCall = room.you >= 0 && s.active.includes(room.you) && room.status === 'playing' && !animating && s.last && s.last.seat !== room.you;
  const last = s.last && !s.counts[s.last.seat]; /* someone is out of cards: call it or lose */
  const tap = (c: string) => { haptic.select(); setSel((x) => (x.includes(c) ? x.filter((y) => y !== c) : x.concat([c]).slice(-4))); };
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={cardsNote(s)} />
      <div class="table kit-table">
        {open ? (
          <div class="big-play">
            {(open.cards as string[]).map((c, i) => <Card key={c} card={c} style={{ '--i': i }} cls="fly" />)}
            <span>{open.honest ? t('bluff_true') : t('bluff_lie')} · {t('bluff_takes', { name: nameOf(room, open.taker), n: open.count })}</span>
          </div>
        ) : (
          <div class="bluff-mid">
            <div class="bluff-pile">{Array.from({ length: Math.min(s.pile, 8) }, (_, i) => <Back key={i} style={{ rotate: `${((i * 47) % 50) - 25}deg` }} />)}<b>{n(s.pile)}</b></div>
            <div class="bluff-due"><span>{t('bluff_due')}</span><b>{RANK(s.due)}</b></div>
          </div>
        )}
        {!open && s.last && <div class="hf-turn">{nameOf(room, s.last.seat)}: {n(s.last.count)} × {RANK(s.last.rank)}</div>}
      </div>
      <div class="acts row">
        {canCall && <Button kind="secondary" disabled={busy} onClick={() => { haptic.medium(); move({ type: 'call' }); }}>🤥 {t('bluff_call')}</Button>}
        {mine && (last ? <Button disabled={busy} onClick={() => move({ type: 'pass' })}>{t('bluff_let')}</Button>
          : <Button disabled={busy || !sel.length} onClick={() => { haptic.medium(); move({ type: 'play', cards: sel }); }}>{sel.length ? t('bluff_lay', { n: sel.length, r: RANK(s.due) }) : t('bluff_pick', { r: RANK(s.due) })}</Button>)}
        {!mine && !canCall && room.status === 'playing' && !open && <p class="hint">{turnLine(room)}</p>}
      </div>
      {room.you >= 0 && <Hand cards={hand} sel={sel} live onTap={tap} />}
    </div>
  );
}

function Maid({ room, busy, move }: BoardProps) {
  const s = room.state;
  const [says, say] = useSays();
  const [pair, setPair] = useState<string[]>(s.last || []);
  const animating = useReplay(room, (e) => {
    if (e.type === 'draw') {
      say(e.seat, e.pair.length ? t('maid_pair') : t('maid_drew'));
      if (e.pair.length) setPair(e.pair);
      haptic.soft();
      return e.seat === room.you ? 300 : 650;
    }
    if (e.type === 'safe') { say(e.seat, t('maid_safe')); return 300; }
    return 0;
  });
  const mine = myTurn(room) && !animating;
  const from = room.status === 'playing' ? rules.maid.target({ ...s, hands: s.counts.map((k: number) => Array(k).fill(0)) }) : -1;
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={(x) => (s.counts[x] ? cardsNote(s)(x) : `✅ ${t('maid_safe')}`)} mark={(x) => (x === from ? 'target' : '')} />
      <div class="table kit-table tall">
        {room.status === 'playing' && (
          <>
            <div class="maid-from">{t(mine ? 'maid_choose' : 'maid_draws', { name: nameOf(room, s.turn), from: nameOf(room, from) })}</div>
            <div class={`maid-fan${mine ? ' can' : ''}`} style={{ '--n': s.counts[from] } as Record<string, number>}>
              {Array.from({ length: s.counts[from] }, (_, i) => <Back key={i} style={{ '--i': i }} onClick={mine && !busy ? () => { haptic.medium(); move({ type: 'draw', i }); } : undefined} />)}
            </div>
          </>
        )}
        {pair.length > 0 && <div class="maid-pair" key={pair.join('')}>{pair.map((c) => <Card key={c} card={c} />)}</div>}
        {s.w && s.queen && <Banner text={t('maid_end', { name: nameOf(room, s.loser) })} />}
      </div>
      {room.you >= 0 && <Hand cards={s.hands[room.you] || []} />}
    </div>
  );
}

function Fish({ room, busy, move }: BoardProps) {
  const s = room.state;
  const [says, say] = useSays();
  const [rank, setRank] = useState(0);
  const [to, setTo] = useState(-1);
  const [banner, setBanner] = useState('');
  const animating = useReplay(room, (e) => {
    if (e.type === 'ask') {
      setBanner(t(e.count ? 'fish_got' : 'fish_no', { a: nameOf(room, e.seat), b: nameOf(room, e.to), r: RANK(e.rank), n: e.count }));
      if (e.count && e.to === room.you) haptic.warning(); else haptic.soft();
      return 1500;
    }
    if (e.type === 'fish' && e.lucky) { setBanner(t('fish_lucky', { name: nameOf(room, e.seat) })); return 1000; }
    if (e.type === 'book') { say(e.seat, `📚 ${RANK(e.rank)}`); haptic.success(); return 500; }
    return 0;
  }, () => setBanner(''));
  const mine = myTurn(room) && !animating;
  const hand = sortHand(s.hands[room.you] || []).sort((a, b) => rankOf(b) - rankOf(a));
  const others = (s.active as number[]).filter((x) => x !== room.you);
  const target = others.length === 1 ? others[0] : to;
  useEffect(() => { if (!hand.some((c) => rankOf(c) === rank)) setRank(0); }, [room.ver]);
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={(x) => <>📚 {n(s.pts[x])} · <Icon name="cards" size={13} /> {n(s.counts[x])}</>}
        pick={mine && others.length > 1 ? (x) => { if (x !== room.you) { haptic.select(); setTo(x); } } : undefined} mark={(x) => (mine && x === target ? 'target' : '')} />
      <div class="table kit-table">
        <div class="fish-pond">{Array.from({ length: Math.min(12, s.pond) }, (_, i) => <Back key={i} style={{ rotate: `${(i * 67) % 360}deg`, translate: `${Math.round(Math.cos(i * 2.4) * (18 + i * 5))}px ${Math.round(Math.sin(i * 2.4) * (10 + i * 2.6))}px` }} />)}<b>{n(s.pond)}</b></div>
        <Banner text={banner} />
        {mine && !banner && <div class="your-turn">{t('turn_you')}</div>}
        {!mine && !banner && room.status === 'playing' && <div class="hf-turn">{turnLine(room)}</div>}
      </div>
      <div class="fish-books">{(s.active as number[]).flatMap((x) => (s.books[x] as number[]).map((r) => <span key={`${x}${r}`} class={x === room.you ? 'me' : ''}>{RANK(r)}</span>))}</div>
      <div class="acts">
        {mine && <Button block disabled={busy || !rank || target < 0} onClick={() => { haptic.medium(); move({ type: 'ask', seat: target, rank }); }}>
          {!rank ? t('fish_pick') : target < 0 ? t('fish_who') : t('fish_ask', { name: nameOf(room, target), r: RANK(rank) })}
        </Button>}
      </div>
      {room.you >= 0 && <Hand cards={hand} sel={hand.filter((c) => rankOf(c) === rank)} live={mine} onTap={(c) => { haptic.select(); setRank(rankOf(c)); }} />}
    </div>
  );
}

type Pair = { c: string; d: string | null };
function Durak({ room, busy, move }: BoardProps) {
  const s = room.state;
  const [sel, setSel] = useState<string[]>([]);
  const [tab, setTab] = useState<Pair[]>(s.table);
  const [banner, setBanner] = useState('');
  const [says, say] = useSays();
  const trumps = (c: string) => (c[0] === s.trump ? 20 : 0) + rankOf(c);
  const hand: string[] = (s.hands[room.you] || []).slice().sort((a: string, b: string) => trumps(a) - trumps(b));
  useEffect(() => { setSel([]); }, [room.ver]);
  const animating = useReplay(room, (e) => {
    const own = e.seat === room.you;
    if (e.type === 'attack') { setBanner(''); setTab((x) => x.concat(e.cards.map((c: string) => ({ c, d: null })))); haptic.soft(); return own ? 250 : 800; }
    if (e.type === 'cover') { setTab((x) => { const i = x.findIndex((p) => !p.d); return x.map((p, k) => (k === i ? { ...p, d: e.card } : p)); }); haptic.soft(); return own ? 250 : 800; }
    if (e.type === 'pass') { say(e.seat, t('durak_enough')); return own ? 0 : 400; }
    if (e.type === 'take' || e.type === 'beaten') {
      setBanner(t(e.type === 'take' ? 'durak_took' : 'durak_beaten', { name: nameOf(room, e.seat), n: e.count }));
      if (own && e.type === 'take') haptic.warning();
      window.setTimeout(() => setTab([]), 900);
      return 1300;
    }
    if (e.type === 'safe') { say(e.seat, t('maid_safe')); return 300; }
    if (e.type === 'start') { setTab([]); setBanner(t('durak_start', { name: nameOf(room, e.seat) })); return 1000; }
    if (e.type === 'end' && e.loser !== null) { setBanner(t('durak_end', { name: nameOf(room, e.loser) })); return 1200; }
    return 0;
  }, () => { setTab(s.table); if (room.status === 'playing') setBanner(''); });
  const mine = myTurn(room) && !animating;
  const defend = mine && s.defender === room.you;
  const open = (s.table as Pair[]).find((p) => !p.d);
  const can = !mine ? [] : defend ? hand.filter((c) => open && rules.covers(c, open.c, s.trump)) : rules.addable(hand, s.table) as string[];
  const space = s.most - s.table.length;
  const tap = (c: string) => {
    if (!mine || !can.includes(c)) return;
    haptic.select();
    setSel((x) => {
      if (x.includes(c)) return x.filter((y) => y !== c);
      if (defend || (!s.table.length && x.length && rankOf(x[0]) !== rankOf(c))) return [c];
      return x.concat([c]).slice(-space);
    });
  };
  const go = () => { haptic.medium(); move(defend ? { type: 'cover', card: sel[0] } : { type: 'attack', cards: sel }); };
  const label = defend ? (sel.length ? 'durak_cover' : 'durak_pick_cover') : s.table.length ? (sel.length ? 'durak_add' : 'durak_pick_add') : sel.length ? 'durak_attack' : 'durak_pick';
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} mark={(x) => (s.safe.includes(x) ? 'gone' : '')}
        note={(x) => (s.safe.includes(x) ? `✅ ${t('maid_safe')}` : <>{cardsNote(s)(x)}{x === s.defender && ' 🛡️'}{x === s.attacker && ' ⚔️'}</>)} />
      <div class="table kit-table tall">
        <div class="durak-stock">
          {s.deck > 0 ? <Card card={s.up} /> : <b class={RED(s.trump) ? 'red' : ''}>{SUIT[s.trump]}</b>}
          {s.deck > 1 && <Back />}
          <span>{n(s.deck)}</span>
        </div>
        <div class="durak-table">{tab.map((p) => <div key={p.c} class="durak-pair"><Card card={p.c} cls="fly" />{p.d && <Card card={p.d} cls="fly over" />}</div>)}</div>
        <Banner text={banner} />
        {!banner && !tab.length && !mine && <div class="hf-turn">{turnLine(room)}</div>}
        {mine && <div class="your-turn">{t('turn_you')}</div>}
      </div>
      <div class="acts row">
        {mine && defend && <Button kind="secondary" disabled={busy} onClick={() => { haptic.tap(); move({ type: 'take' }); }}>{t('durak_take')}</Button>}
        {mine && !defend && s.table.length > 0 && <Button kind="secondary" disabled={busy} onClick={() => { haptic.tap(); move({ type: 'pass' }); }}>{t('durak_enough')}</Button>}
        {mine && (!defend || can.length > 0) && <Button disabled={busy || !sel.length} onClick={go}>{t(label)}</Button>}
      </div>
      {room.you >= 0 && <Hand cards={hand} sel={sel} live={mine} dim={(c) => mine && !can.includes(c)} onTap={tap} />}
    </div>
  );
}

function President({ room, busy, move }: BoardProps) {
  const s = room.state;
  const [sel, setSel] = useState<string[]>([]);
  const [shown, setShown] = useState<any>(s.table);
  const [banner, setBanner] = useState('');
  const [says, say] = useSays();
  const hand: string[] = rules.sort2(s.hands[room.you] || []);
  useEffect(() => { setSel((x) => x.filter((c) => hand.includes(c))); }, [room.ver]);
  const animating = useReplay(room, (e) => {
    const own = e.seat === room.you;
    if (e.type === 'play') { setBanner(''); setShown({ seat: e.seat, cards: e.cards, size: e.cards.length }); haptic.soft(); return own ? 200 : 750; }
    if (e.type === 'pass') { say(e.seat, t('say_pass')); return own ? 0 : 350; }
    if (e.type === 'out') { say(e.seat, t('pres_out', { n: e.place })); if (own) haptic.success(); return 400; }
    if (e.type === 'clear') { setShown(null); return 250; }
    if (e.type === 'hand') { setShown(null); setBanner((e.done as number[]).map((x, i) => `${i + 1}. ${nameOf(room, x)} ${signed(e.add[x])}`).join(' · ')); return 3000; }
    if (e.type === 'swap') { setBanner(t('pres_swap', { a: nameOf(room, e.seat), b: nameOf(room, e.from) })); return 1800; }
    return 0;
  }, () => { setShown(s.table); setBanner(''); });
  const mine = myTurn(room) && !animating;
  const k = sel.length ? rules.sameRank(sel) : null;
  const ok = k && rules.outranks(k, s.table);
  const fits = (c: string) => {
    const same = hand.filter((x) => rankOf(x) === rankOf(c));
    return !s.table || rules.outranks(rules.sameRank(same.slice(0, s.table.size)), s.table);
  };
  const any = hand.some(fits);
  /* one tap takes as many of that rank as are needed; cards can be taken out again */
  const tap = (c: string) => {
    if (!mine) return;
    haptic.select();
    setSel((x) => {
      if (x.includes(c)) return x.filter((y) => y !== c);
      const same = hand.filter((y) => rankOf(y) === rankOf(c));
      if (x.length && rankOf(x[0]) === rankOf(c) && (!s.table || x.length < s.table.size)) return x.concat([c]);
      const need = s.table ? s.table.size : same.length;
      return [c, ...same.filter((y) => y !== c)].slice(0, need);
    });
  };
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={(x) => <>⭐ {n(s.pts[x])}{'\u2003'}{s.counts[x] ? cardsNote(s)(x) : `#${n(s.done.indexOf(x) + 1)}`}</>} mark={(x) => (s.passed.includes(x) || !s.counts[x] ? 'gone' : '')} />
      <div class="table kit-table">
        {shown && !banner && (
          <div class="big-play" key={shown.cards.join('')}>
            {(shown.cards as string[]).map((c, i) => <Card key={c} card={c} style={{ '--i': i }} cls="fly" />)}
            <span>{nameOf(room, shown.seat)} · {t(`kind_${shown.size}`)}</span>
          </div>
        )}
        {banner ? <Banner text={banner} /> : !shown && <Banner soft text={mine ? t('big2_lead') : turnLine(room)} />}
        {mine && shown && <div class="your-turn">{t('turn_you')}</div>}
        {room.status === 'playing' && <small class="corner-note">{t('hand_n_of', { n: s.hand, m: rules.PRES_HANDS })}</small>}
      </div>
      <div class="acts row">
        {mine && s.table && <Button kind="secondary" disabled={busy} onClick={() => { haptic.tap(); move({ type: 'pass' }); }}>{t('say_pass')}</Button>}
        {mine && <Button disabled={busy || !ok} onClick={() => { haptic.medium(); move({ type: 'play', cards: sel }); }}>{k ? `${t('play_do')} · ${t(`kind_${k.size}`)}` : any ? t('play_pick') : t('big2_none')}</Button>}
      </div>
      {room.you >= 0 && <Hand cards={hand} sel={sel} live={mine} dim={(c) => mine && !fits(c)} onTap={tap} />}
    </div>
  );
}

const LOW = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
function Sevens({ room, busy, move }: BoardProps) {
  const s = room.state;
  const [sel, setSel] = useState('');
  const [last, setLast] = useState('');
  const [banner, setBanner] = useState('');
  const [says, say] = useSays();
  useEffect(() => { setSel(''); }, [room.ver]);
  const animating = useReplay(room, (e) => {
    const own = e.seat === room.you;
    if (e.type === 'play') { setBanner(''); say(e.seat, `${RANK(rankOf(e.card))}${SUIT[e.card[0]]}`); setLast(e.card); haptic.soft(); return own ? 150 : 550; }
    if (e.type === 'pass') { say(e.seat, t('say_pass')); return own ? 300 : 300; }
    if (e.type === 'hand') { setBanner((s.active as number[]).map((x) => `${nameOf(room, x)} ${signed(e.add[x])}`).join(' · ')); return 3000; }
    return 0;
  }, () => setBanner(''));
  const mine = myTurn(room) && !animating;
  const legal: string[] = mine ? rules.sevens.legal(s, room.you) : [];
  const start = Object.values(s.rows).every((r) => !r);
  const play = (card: string) => { haptic.medium(); move({ type: 'play', card }); };
  const tap = (c: string) => {
    if (!legal.includes(c) || busy) return;
    if (sel === c) { play(c); return; }
    haptic.select();
    setSel(c);
  };
  return (
    <div class="hf">
      <TablePlayers room={room} says={says} note={(x) => <>⭐ {n(s.pts[x])}{'\u2003'}{cardsNote(s)(x)}</>} />
      <div class="table kit-table sevens-table">
        <div class="sevens">
          {['S', 'H', 'C', 'D'].map((suit) => (
            <div key={suit} class={RED(suit) ? 'red' : ''}>
              <b>{SUIT[suit]}</b>
              {LOW.slice(1).map((name, i) => {
                const r = i + 1;
                const row = s.rows[suit];
                const code = `${suit}${r === 1 ? 14 : r}`;
                const laid = row && r >= row[0] && r <= row[1];
                return <span key={r} class={`${laid ? 'on' : ''}${laid && last === code ? ' new' : ''}${legal.includes(code) ? ' can' : ''}`} onClick={() => tap(code)}>{name}</span>;
              })}
            </div>
          ))}
        </div>
        <Banner text={banner} />
        {!banner && <div class={mine ? 'your-turn' : 'hf-turn'}>{mine ? t(start ? 'sevens_start' : 'turn_you') : turnLine(room)}</div>}
      </div>
      <div class="acts">
        {mine ? <Button block disabled={busy || !sel} onClick={() => play(sel)}>{sel ? `${t('play_do')} · ${RANK(rankOf(sel))}${SUIT[sel[0]]}` : t('sevens_pick')}</Button>
          : room.status === 'playing' && <p class="hint">{t('hand_n_of', { n: s.hand, m: rules.SEVENS_HANDS })}</p>}
      </div>
      {room.you >= 0 && <Hand cards={sortHand(s.hands[room.you] || [])} sel={sel ? [sel] : []} live={mine} dim={(c) => mine && !legal.includes(c)} onTap={tap} />}
    </div>
  );
}

export default function Shed(p: BoardProps) {
  const B = ({ big2: BigTwo, bluff: Bluff, maid: Maid, fish: Fish, durak: Durak, president: President, sevens: Sevens } as Record<string, typeof BigTwo>)[p.room.game];
  return <B {...p} />;
}
