// A chat outside of a game: with a friend, in a group, or everyone's in the reader's language.
import { useEffect, useRef, useState } from 'preact/hooks';
import { CHAT_MAX, CHAT_PHRASES } from '../../tgcloud/lib/config.js';
import { parsePayload } from '../../tgcloud/lib/payload.js';
import { useApp } from '../ctx';
import { n, t } from '../i18n';
import { clock, inbox, loadInbox, type Look, markSeen, openPlayer, type Person, PersonRow, social } from '../social';
import { call, copyText, haptic, onActiveChange } from '../tg';
import { Avatar, Button, GameArt, Icon, Spinner, toast } from '../ui';
import { errorText } from '../useRoom';

type Line = { id: number; me: boolean; name: string; text: string; phrase: number; at: number; code: string | null; look: Look };
type ClubPage = { id: string; name: string; icon: string; members: number; mine: boolean; people: (Person & { owner: boolean; me: boolean })[] };

export function Talk({ ch, title }: { ch: string; title: string }) {
  const { go, back } = useApp();
  const [list, setList] = useState<Line[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [about, setAbout] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const at = useRef({ id: 0, alive: true, active: true });
  const add = (more: Line[]) => {
    const fresh = more.filter((m) => m.id > at.current.id);
    if (fresh.length) { at.current.id = fresh[fresh.length - 1].id; markSeen(ch, at.current.id); }
    setList((l) => (l || []).concat(fresh).slice(-200));
  };
  useEffect(() => {
    let timer = 0;
    at.current = { id: 0, alive: true, active: true };
    const load = async () => {
      if (at.current.active) {
        try {
          const r = await call<{ chat: Line[] }>('social', { do: 'read', ch, after: at.current.id });
          if (!at.current.alive) return;
          add(r.chat);
        } catch (e) { if (at.current.alive) { setList((l) => l || []); if (!at.current.id) { toast(errorText(e), 'bad'); } } }
      }
      if (at.current.alive) timer = window.setTimeout(load, 2500);
    };
    load();
    const off = onActiveChange((a) => { at.current.active = a; });
    return () => { at.current.alive = false; window.clearTimeout(timer); off(); loadInbox(); };
  }, [ch]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [list?.length]);
  const send = async (m: { text?: string; phrase?: number }) => {
    if (busy) return;
    setBusy(true);
    const r = await social<{ chat: Line[] }>('say', { ch, after: at.current.id, ...m });
    setBusy(false);
    if (!r) return;
    haptic.tap();
    if (m.text) setText('');
    add(r.chat);
  };
  const code = ch.startsWith('d:') ? ch.slice(2) : '';
  const club = ch.startsWith('g:') ? ch.slice(2) : '';
  const shown = ch === 'l' ? t('so_lounge') : title;
  return (
    <div class="talk screen-in">
      <button class="talk-head card" disabled={ch === 'l'} onClick={() => { haptic.tap(); if (code) openPlayer(code); else setAbout(true); }}>
        {code ? <Avatar name={shown} seed={code} look={inbox.get()?.friends.find((f) => f.code === code)?.look} /> : <span class="chat-icon">{club ? inbox.get()?.clubs.find((c) => c.id === club)?.icon || '👥' : '🌍'}</span>}
        <b class="ellipsis spacer"><bdi>{shown}</bdi></b>
        {ch !== 'l' && <Icon name={code ? 'user' : 'users'} size={18} />}
      </button>
      {ch === 'l' && <p class="hint center">{t('so_lounge_rules')}</p>}
      <div class="talk-list">
        {!list && <div class="center-pad"><Spinner /></div>}
        {list && !list.length && <p class="hint center">{t('chat_empty')}</p>}
        {list?.map((m, i) => {
          const first = i === 0 || list[i - 1].code !== m.code || m.at - list[i - 1].at > 300;
          const room = m.phrase === -2 ? parsePayload(m.text) : null;
          return (
            <div key={m.id} class={`msg${m.me ? ' mine' : ''}${first ? ' first' : ''}`}>
              {!m.me && (first ? <button class="person-face" aria-label={m.name} onClick={() => openPlayer(m.code)}><Avatar name={m.name} look={m.look} seed={m.code || m.name} size="sm" /></button> : <i class="msg-gap" />)}
              <div class={`msg-box${m.look?.bubble ? ` bub bub-${m.look.bubble}` : ''}`}>
                {!m.me && first && !code && <b><bdi>{m.name}</bdi></b>}
                {room ? <div class="msg-room"><GameArt game={room.game} size={44} /><span>{t(`game_${room.game}`)}</span><Button small onClick={() => go({ name: 'room', game: room.game, room: room.room as string })}>{t('so_go_there')}</Button></div>
                  : <p dir="auto">{m.phrase >= 0 ? t(`chat_q${m.phrase}`) : m.text}</p>}
                <time>{clock(m.at)}</time>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <div class="talk-foot">
        <div class="chat-quick">{Array.from({ length: CHAT_PHRASES }, (_, i) => <button key={i} class="chip" onClick={() => send({ phrase: i })}>{t(`chat_q${i}`)}</button>)}</div>
        <form class="chat-form" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send({ text: text.trim() }); }}>
          <input value={text} maxLength={CHAT_MAX} dir="auto" placeholder={t('chat_write')} aria-label={t('chat_write')} enterkeyhint="send" onInput={(e) => setText((e.target as HTMLInputElement).value)} />
          <button type="submit" class="chat-send" aria-label={t('chat_send')} disabled={busy || !text.trim()}><Icon name="send" size={20} /></button>
        </form>
      </div>
      {about && club && <ClubSheet id={club} onClose={() => setAbout(false)} onLeft={() => { loadInbox(); back(); }} />}
    </div>
  );
}

function ClubSheet({ id, onClose, onLeft }: { id: string; onClose: () => void; onLeft: () => void }) {
  const [c, setC] = useState<ClubPage | null>(null);
  const [sure, setSure] = useState(false);
  const load = () => social<ClubPage>('club', { id }).then((r) => { if (r) setC(r); else onClose(); });
  useEffect(() => { load(); }, []);
  return (
    <div class="overlay" onClick={onClose}>
      <div class="sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
        {!c ? <div class="center-pad"><Spinner /></div> : (
          <div class="stack">
            <h2>{c.icon} <bdi>{c.name}</bdi></h2>
            <div class="my-code"><div><small class="hint">{t('so_club_code')}</small><b dir="ltr">{c.id}</b></div><Button small kind="secondary" onClick={async () => { if (await copyText(c.id)) toast(t('invite_copied'), 'good'); }}>{t('so_copy')}</Button></div>
            <div class="list scroll">{c.people.map((p) => (
              <PersonRow key={p.code} p={p} note={p.owner ? `👑 ${t('so_club_owner')}` : undefined}>
                {c.mine && !p.me && <button class="icon-btn" aria-label={t('so_put_out')} onClick={async () => { if (await social('clubLeave', { id, code: p.code })) load(); }}><Icon name="x" size={16} /></button>}
              </PersonRow>
            ))}</div>
            <Button kind="danger" block onClick={async () => { if (!sure) { setSure(true); return; } if (await social('clubLeave', { id })) onLeft(); }}>{t(sure ? 'so_sure' : 'so_club_leave')}</Button>
            <Button kind="ghost" block onClick={onClose}>{t('close')} ({n(c.members)})</Button>
          </div>
        )}
      </div>
    </div>
  );
}
