// The "friends" tab: friends and requests, chats (everyone's, the groups', the friends'), voice rooms, tournaments.
import { useEffect, useState } from 'preact/hooks';
import { CLUB_ICONS, COINS, RANKED_GAMES, TOURNEY_SIZES } from '../../tgcloud/lib/config.js';
import { invitePayload, parsePayload } from '../../tgcloud/lib/payload.js';
import { useApp } from '../ctx';
import { n, t } from '../i18n';
import { ago, type Club, type Head, inbox, isFresh, loadInbox, type Look, mine, PersonRow, social } from '../social';
import { call, canShare, copyText, haptic, onSite, openLink, shareLink, siteLink } from '../tg';
import { Avatar, Button, GameArt, Icon, Segmented, Spinner, toast } from '../ui';
import { errorText } from '../useRoom';
import type { Cup } from './Cup';

type Part = 'friends' | 'chats' | 'voice' | 'cups';
let last: Part = 'friends';

/* One line of a chat's newest message. */
export function lineOf(h: Head) {
  const text = h.phrase === -2 ? `🎮 ${t('so_invite_line')}` : h.phrase >= 0 ? t(`chat_q${h.phrase}`) : h.text;
  return <bdi>{h.me ? `${t('lobby_you')}: ` : ''}{text}</bdi>;
}

/* One's own link: a newcomer who comes by it brings coins to both. */
function Invited({ code }: { code: string }) {
  const page = mine.use();
  const [link, setLink] = useState('');
  useEffect(() => {
    if (onSite) setLink(siteLink(invitePayload(code)));
    else call<{ link: string }>('social', { do: 'link' }).then((r) => setLink(r.link)).catch(() => { /* the button stays off */ });
  }, [code]);
  const share = async () => {
    haptic.medium();
    if (!onSite) openLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t('ref_msg'))}`);
    else if (!canShare() || !(await shareLink(link, t('ref_msg')))) { if (await copyText(link)) toast(t('invite_copied'), 'good'); }
  };
  return (
    <div class="card refer">
      <span class="refer-art">🎁</span>
      <div class="spacer"><b>{t('ref_title')}</b><small class="hint">{t('ref_text', { a: COINS.invite, b: COINS.welcome })}</small>{!!page?.invited && <small>{t('ref_count', { n: page.invited })}</small>}</div>
      <Button small disabled={!link} onClick={share}>{t('ref_share')}</Button>
    </div>
  );
}

function Friends() {
  const { go } = useApp();
  const box = inbox.use();
  const [code, setCode] = useState('');
  const add = async () => {
    const r = await social<{ bond: string }>('friend', { code: code.trim().replace(/^#/, '').toUpperCase() });
    if (!r) return;
    setCode('');
    toast(t(r.bond === 'friends' ? 'so_now_friends' : 'so_asked'), 'good');
    loadInbox();
  };
  const answer = async (c: string, on: boolean) => { if (await social('friend', { code: c, on })) { haptic.success(); loadInbox(); } };
  if (!box) return <div class="center-pad"><Spinner /></div>;
  const room = (p: string | null | undefined) => { const r = parsePayload(p); return r && r.room ? r : null; };
  return (
    <div class="stack">
      <div class="card my-code">
        <div><small class="hint">{t('so_my_code')}</small><b dir="ltr">{box.code}</b></div>
        <Button small kind="secondary" onClick={async () => { if (await copyText(box.code)) toast(t('invite_copied'), 'good'); }}><Icon name="link" size={15} />{t('so_copy')}</Button>
      </div>
      <form class="line-form" onSubmit={(e) => { e.preventDefault(); if (code.trim()) add(); }}>
        <input value={code} maxLength={9} dir="ltr" placeholder={t('so_code_ph')} aria-label={t('so_code_ph')} autocapitalize="characters" onInput={(e) => setCode((e.target as HTMLInputElement).value)} />
        <Button small disabled={code.trim().length < 8}>{t('so_add')}</Button>
      </form>
      <Invited code={box.code} />
      {box.asks.length > 0 && <div class="card list asks">{box.asks.map((p) => (
        <PersonRow key={p.code} p={p} note={t('so_wants')}>
          <button class="icon-btn ok" aria-label={t('so_accept')} onClick={() => answer(p.code, true)}><Icon name="check" size={18} /></button>
          <button class="icon-btn" aria-label={t('so_decline')} onClick={() => answer(p.code, false)}><Icon name="x" size={18} /></button>
        </PersonRow>
      ))}</div>}
      {box.friends.length ? <div class="card list">{box.friends.map((p) => {
        const r = room(p.room);
        return (
          <PersonRow key={p.code} p={p} note={p.online ? (r ? t('so_plays', { game: t(`game_${r.game}`) }) : t('so_online')) : t('so_level', { n: p.level || 1 })}>
            {r && <Button small kind="secondary" onClick={() => go({ name: 'room', game: r.game, room: r.room as string })}>{t('so_go_there')}</Button>}
            <button class="icon-btn" aria-label={t('so_message')} onClick={() => go({ name: 'chat', ch: `d:${p.code}`, title: p.name })}><Icon name="chat" size={18} />{isFresh(`d:${p.code}`, box.heads[`d:${p.code}`]) && <i class="dot" />}</button>
          </PersonRow>
        );
      })}</div> : <p class="hint center">{t('so_no_friends')}</p>}
    </div>
  );
}

function Chats() {
  const { go } = useApp();
  const box = inbox.use();
  const [sheet, setSheet] = useState('');
  if (!box) return <div class="center-pad"><Spinner /></div>;
  const line = (ch: string, title: string, face: preact.ComponentChildren, empty: string) => {
    const h = box.heads[ch];
    return (
      <button key={ch} class="list-item option chat-line" data-ch={ch} onClick={() => { haptic.tap(); go({ name: 'chat', ch, title }); }}>
        {face}
        <span class="spacer ellipsis"><b class="ellipsis"><bdi>{title}</bdi></b><small class="hint ellipsis">{h ? lineOf(h) : empty}</small></span>
        {h && <small class="hint">{ago(h.at)}</small>}
        {isFresh(ch, h) && <i class="dot" />}
      </button>
    );
  };
  const talked = box.friends.filter((f) => box.heads[`d:${f.code}`]).sort((a, b) => box.heads[`d:${b.code}`].id - box.heads[`d:${a.code}`].id);
  return (
    <div class="stack">
      <div class="card list">{line('l', t('so_lounge'), <span class="chat-icon">🌍</span>, t('so_lounge_note'))}</div>
      <div class="row heading"><b class="spacer">{t('so_clubs')}</b><Button small kind="secondary" onClick={() => setSheet('find')}><Icon name="search" size={15} />{t('so_club_find')}</Button><Button small kind="secondary" onClick={() => setSheet('new')}>+ {t('so_club_new')}</Button></div>
      {box.clubs.length ? <div class="card list">{box.clubs.map((c) => line(`g:${c.id}`, c.name, <span class="chat-icon">{c.icon}</span>, t('players_n', { n: c.members })))}</div> : <p class="hint center">{t('so_no_clubs')}</p>}
      {talked.length > 0 && <><div class="row heading"><b>{t('so_friends')}</b></div><div class="card list">{talked.map((f) => line(`d:${f.code}`, f.name, <Avatar name={f.name} look={f.look} seed={f.code} online={f.online} />, ''))}</div></>}
      {sheet === 'new' && <NewClub onClose={() => setSheet('')} />}
      {sheet === 'find' && <FindClub onClose={() => setSheet('')} />}
    </div>
  );
}

function NewClub({ onClose }: { onClose: () => void }) {
  const { go } = useApp();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(CLUB_ICONS[0]);
  const [open, setOpen] = useState(1);
  const make = async () => {
    const r = await social<{ id: string }>('clubNew', { name, icon, open: !!open });
    if (!r) return;
    onClose();
    loadInbox();
    go({ name: 'chat', ch: `g:${r.id}`, title: name.trim() });
  };
  return (
    <div class="overlay" onClick={onClose}>
      <div class="sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
        <div class="stack">
          <h2>{t('so_club_new')}</h2>
          <input class="text-in" value={name} maxLength={30} placeholder={t('so_club_name')} aria-label={t('so_club_name')} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          <div class="shelf small">{CLUB_ICONS.map((i: string) => <button key={i} class={`item${i === icon ? ' on' : ''}`} onClick={() => setIcon(i)}><span class="item-face">{i}</span></button>)}</div>
          <Segmented value={open} options={[{ value: 1, label: t('so_club_open') }, { value: 0, label: t('so_club_closed') }]} onChange={setOpen} />
          <Button block disabled={name.trim().length < 2} onClick={make}>{t('so_make')}</Button>
          <Button kind="ghost" block onClick={onClose}>{t('close')}</Button>
        </div>
      </div>
    </div>
  );
}
function FindClub({ onClose }: { onClose: () => void }) {
  const { go } = useApp();
  const [list, setList] = useState<Club[] | null>(null);
  const [code, setCode] = useState('');
  useEffect(() => { social<{ list: Club[] }>('clubs').then((r) => setList(r ? r.list : [])); }, []);
  const join = async (id: string, name = '') => {
    const r = await social<{ id: string }>('clubJoin', { id });
    if (!r) return;
    onClose();
    await loadInbox();
    go({ name: 'chat', ch: `g:${r.id}`, title: name || inbox.get()?.clubs.find((c) => c.id === r.id)?.name || '' });
  };
  return (
    <div class="overlay" onClick={onClose}>
      <div class="sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
        <div class="stack">
          <h2>{t('so_club_find')}</h2>
          <form class="line-form" onSubmit={(e) => { e.preventDefault(); join(code); }}>
            <input value={code} maxLength={8} dir="ltr" placeholder={t('so_club_code')} aria-label={t('so_club_code')} onInput={(e) => setCode((e.target as HTMLInputElement).value.toUpperCase())} />
            <Button small disabled={code.length < 8}>{t('so_enter')}</Button>
          </form>
          <div class="list scroll">{!list ? <div class="center-pad"><Spinner /></div> : list.length ? list.map((c) => (
            <div key={c.id} class="list-item"><span class="chat-icon">{c.icon}</span><span class="spacer ellipsis"><b class="ellipsis"><bdi>{c.name}</bdi></b><small class="hint">{t('players_n', { n: c.members })}</small></span><Button small kind="secondary" onClick={() => join(c.id, c.name)}>{t('so_enter')}</Button></div>
          )) : <p class="hint center">{t('so_no_open_clubs')}</p>}</div>
          <Button kind="ghost" block onClick={onClose}>{t('close')}</Button>
        </div>
      </div>
    </div>
  );
}

type TalkRoom = { id: string; size: number; seats: { name: string; look: Look | null; code: string | null }[] };
function Voices() {
  const { go } = useApp();
  const [list, setList] = useState<TalkRoom[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => call<{ list: TalkRoom[] }>('social', { do: 'talks' }).then((r) => { if (alive) setList(r.list); }).catch(() => {});
    load();
    const id = window.setInterval(load, 8000);
    return () => { alive = false; window.clearInterval(id); };
  }, []);
  const make = async (open: boolean) => {
    setBusy(true);
    try {
      const r = await call('createRoom', { game: 'talk', open });
      go({ name: 'room', game: 'talk', room: r.id });
    } catch (e) { toast(errorText(e), 'bad'); setBusy(false); }
  };
  return (
    <div class="stack">
      <p class="hint">{t('so_voice_note')}</p>
      <div class="row two"><Button block disabled={busy} onClick={() => make(true)}><Icon name="mic" size={18} />{t('so_voice_open')}</Button><Button kind="secondary" block disabled={busy} onClick={() => make(false)}>{t('so_voice_private')}</Button></div>
      {!list ? <div class="center-pad"><Spinner /></div> : list.length ? list.map((r) => (
        <button key={r.id} class="card talk-card" onClick={() => { haptic.tap(); go({ name: 'room', game: 'talk', room: r.id }); }}>
          <div class="talk-faces">{r.seats.map((s, i) => <Avatar key={i} name={s.name} look={s.look} seed={s.code || s.name} size="sm" />)}</div>
          <span class="spacer ellipsis">{r.seats.map((s) => s.name).join(t('comma'))}</span>
          <span class="chip"><Icon name="mic" size={13} />{n(r.seats.length)}/{n(r.size)}</span>
        </button>
      )) : <p class="hint center">{t('so_voice_none')}</p>}
    </div>
  );
}

type CupLine = { id: number; game: string; size: number; n: number; status: string; in: boolean };
function Cups() {
  const { go } = useApp();
  const [list, setList] = useState<CupLine[] | null>(null);
  const [making, setMaking] = useState(false);
  const [game, setGame] = useState(RANKED_GAMES[0]);
  const [size, setSize] = useState(4);
  useEffect(() => { social<{ list: CupLine[] }>('cups').then((r) => setList(r ? r.list : [])); }, []);
  const make = async () => { const r = await social<Cup>('cupNew', { game, size }); if (r) { setMaking(false); go({ name: 'cup', id: r.id }); } };
  return (
    <div class="stack">
      <p class="hint">{t('cup_note')}</p>
      <Button block onClick={() => setMaking(true)}><Icon name="trophy" size={18} />{t('cup_new')}</Button>
      {!list ? <div class="center-pad"><Spinner /></div> : list.length ? <div class="card list">{list.map((c) => (
        <button key={c.id} class="list-item option" data-cup={c.id} onClick={() => { haptic.tap(); go({ name: 'cup', id: c.id }); }}>
          <GameArt game={c.game} size={42} />
          <span class="spacer ellipsis"><b class="ellipsis">{t(`game_${c.game}`)}</b><small class="hint">{t(`cup_${c.status}`)}{c.in ? ` · ${t('cup_mine')}` : ''}</small></span>
          <span class="chip"><Icon name="users" size={13} />{n(c.n)}/{n(c.size)}</span>
        </button>
      ))}</div> : <p class="hint center">{t('cup_none')}</p>}
      {making && (
        <div class="overlay" onClick={() => setMaking(false)}>
          <div class="sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
            <div class="stack">
              <h2>{t('cup_new')}</h2>
              <label class="card game-select"><GameArt game={game} size={44} /><select value={game} aria-label={t('cup_game')} onChange={(e) => setGame((e.target as HTMLSelectElement).value)}>{RANKED_GAMES.map((g: string) => <option key={g} value={g}>{t(`game_${g}`)}</option>)}</select><Icon name="down" size={18} /></label>
              <div class="choice"><span><Icon name="users" size={18} />{t('setup_players')}</span><Segmented value={size} options={TOURNEY_SIZES.map((v: number) => ({ value: v, label: n(v) }))} onChange={setSize} /></div>
              <Button block onClick={make}>{t('so_make')}</Button>
              <Button kind="ghost" block onClick={() => setMaking(false)}>{t('close')}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Social() {
  const [part, setPart] = useState<Part>(last);
  last = part;
  useEffect(() => { loadInbox(); const id = window.setInterval(loadInbox, 15000); return () => window.clearInterval(id); }, []);
  return (
    <div class="screen-in social">
      <h1 class="page-title">{t('tab_social')}</h1>
      <Segmented value={part} options={(['friends', 'chats', 'voice', 'cups'] as Part[]).map((v) => ({ value: v, label: t(`so_p_${v}`) }))} onChange={setPart} />
      <div style={{ marginTop: '14px' }}>{part === 'friends' ? <Friends /> : part === 'chats' ? <Chats /> : part === 'voice' ? <Voices /> : <Cups />}</div>
    </div>
  );
}
