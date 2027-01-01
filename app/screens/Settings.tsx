// Settings: language (saved on the server, used by the bot too), vibration (this device, in Telegram) and
// the Google account (on the own server).
import { useEffect, useState } from 'preact/hooks';
import { LANGS, t as tr } from '../../tgcloud/lib/i18n/index.js';
import { useApp } from '../ctx';
import { lang, t } from '../i18n';
import { saveView, setSounds, soundsOn, play as sound, viewPrefs } from '../sound';
import { haptic, hapticsEnabled, onSite, setHaptics } from '../tg';
import { loadMine, mine, type Person, PersonRow, social } from '../social';
import { Button, Icon, Spinner, toast } from '../ui';
import { errorText } from '../useRoom';

const FLAGS: Record<string, string> = { en: '🇬🇧', fr: '🇫🇷', ru: '🇷🇺', fa: '🇮🇷' };

export function Settings() {
  const { setLanguage, account, signOut } = useApp();
  const [vib, setVib] = useState(hapticsEnabled());
  const [busy, setBusy] = useState(false);
  const page = mine.use();
  const [blocks, setBlocks] = useState(false);
  const [snd, setSnd] = useState(soundsOn());
  const [view, setView] = useState(viewPrefs());
  const look = (p: Partial<typeof view>) => { const v = { ...view, ...p }; haptic.medium(); setView(v); saveView(v); };

  async function pick(l: string) {
    if (l === lang() || busy) return;
    haptic.select();
    setBusy(true);
    try {
      await setLanguage(l);
    } catch (e) {
      toast(errorText(e), 'bad');
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    if (busy) return;
    haptic.medium();
    setBusy(true);
    try {
      await signOut();
    } catch (e) {
      toast(errorText(e), 'bad');
      setBusy(false);
    }
  }

  return (
    <div class="screen-in">
      <h1 class="page-title">{t('tab_settings')}</h1>
      <div class="section-title">{t('st_language')}</div>
      <div class="card list">
        {LANGS.map((l: string) => (
          <button key={l} class="list-item option" onClick={() => pick(l)}>
            <span class="flag">{FLAGS[l]}</span>
            <span class="spacer">{tr(l, 'lang_name')}</span>
            {l === lang() && <span class="check"><Icon name="check" size={18} /></span>}
          </button>
        ))}
      </div>
      <div class="section-title">{t('so_privacy')}</div>
      <div class="card list">
        <button class="list-item option" disabled={!page} onClick={async () => { if (page && (await social('online', { on: !page.showOnline }))) { haptic.medium(); loadMine(); } }}>
          <span class="flag">🟢</span>
          <span class="spacer">{t('so_show_online')}</span>
          <span class={`switch${page?.showOnline ? ' on' : ''}`}><i /></span>
        </button>
        <button class="list-item option" onClick={() => { haptic.tap(); setBlocks(true); }}><span class="flag">🚫</span><span class="spacer">{t('so_block_list')}</span></button>
      </div>
      <div class="section-title">{t('st_look')}</div>
      <div class="card list">
        {([['🔔', 'st_calls', !!page?.calls, async () => { if (page && (await social('calls', { on: !page.calls }))) { haptic.medium(); loadMine(); } }],
          ['🔊', 'st_sound', snd, () => { setSounds(!snd); setSnd(!snd); haptic.medium(); sound('turn'); }],
          ['🔎', 'st_big', view.big, () => look({ big: !view.big })],
          ['🍃', 'st_calm', view.calm, () => look({ calm: !view.calm })]] as [string, string, boolean, () => void][]).map(([icon, k, on, flip]) => (
          <button key={k} class="list-item option" data-set={k} disabled={k === 'st_calls' && !page} onClick={flip}><span class="flag">{icon}</span><span class="spacer">{t(k)}</span><span class={`switch${on ? ' on' : ''}`}><i /></span></button>
        ))}
      </div>
      {blocks && <Blocks onClose={() => setBlocks(false)} />}
      {account && (
        <>
          <div class="section-title">{t('st_account')}</div>
          <div class="card list">
            <div class="list-item">
              <span class="flag">👤</span>
              <span class="spacer ellipsis" dir="ltr">{account.email}</span>
              {account.telegram && <span class="chip brand">Telegram</span>}
            </div>
            <button class="list-item option" disabled={busy} onClick={leave}>
              <span class="flag">{onSite ? '🚪' : '🔁'}</span>
              <span class="spacer">{t(onSite ? 'st_sign_out' : 'st_other_google')}</span>
            </button>
          </div>
          {onSite && !account.telegram && <p class="hint" style={{ margin: '10px 4px 0' }}>{t('st_link_hint')}</p>}
        </>
      )}
      {!onSite && <div class="section-title">{t('st_haptics')}</div>}
      {!onSite && <div class="card list">
        <button
          class="list-item option"
          onClick={() => {
            setHaptics(!vib);
            setVib(!vib);
            haptic.medium();
          }}
        >
          <span class="flag">📳</span>
          <span class="spacer">{t('st_haptics')}</span>
          <span class={`switch${vib ? ' on' : ''}`}><i /></span>
        </button>
      </div>}
      <p class="hint center" style={{ marginTop: '22px' }}>{t('app_name')} · {t(account ? 'st_about_site' : 'st_about')}{onSite && <> · <a href={`/privacy?lang=${lang()}`}>{t('login_privacy_page')}</a></>}</p>
    </div>
  );
}

function Blocks({ onClose }: { onClose: () => void }) {
  const [list, setList] = useState<Person[] | null>(null);
  const load = () => social<{ list: Person[] }>('blocks').then((r) => setList(r ? r.list : []));
  useEffect(() => { load(); }, []);
  return (
    <div class="overlay" onClick={onClose}>
      <div class="sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
        <div class="stack">
          <h2>{t('so_block_list')}</h2>
          <div class="list scroll">{!list ? <div class="center-pad"><Spinner /></div> : list.length ? list.map((p) => <PersonRow key={p.code} p={p}><Button small kind="secondary" onClick={async () => { if (await social('block', { code: p.code, on: false })) load(); }}>{t('so_unblock')}</Button></PersonRow>) : <p class="hint center">{t('so_block_none')}</p>}</div>
          <Button kind="ghost" block onClick={onClose}>{t('close')}</Button>
        </div>
      </div>
    </div>
  );
}
