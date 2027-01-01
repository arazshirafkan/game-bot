// Looks for coins: face, frame, the colour of one's messages, the cloth of one's tables. Nothing here changes a game.
import { useEffect, useState } from 'preact/hooks';
import { SHOP } from '../../tgcloud/lib/config.js';
import { useApp } from '../ctx';
import { t } from '../i18n';
import { Coins, type Item, ItemTile, loadMine, type Look, mine, type MyPage, setMine, social } from '../social';
import { haptic } from '../tg';
import { Avatar, Button, Segmented, Spinner } from '../ui';

type Slot = 'face' | 'frame' | 'bubble' | 'table';
export function Shop() {
  const { me } = useApp();
  const page = mine.use();
  const [slot, setSlot] = useState<Slot>('face');
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadMine(); }, []);
  useEffect(() => setPick(''), [slot]);
  if (!page) return <div class="center-screen"><Spinner /></div>;
  const shelf = SHOP[slot] as Item[];
  const chosen = shelf.find((i) => i.id === pick);
  const own = (i: Item) => !i.price || page.items.includes(i.id);
  const look: Look = { ...page.look, ...(pick ? { [slot]: pick } : {}) };
  const act = async (fn: () => Promise<MyPage | null>) => { setBusy(true); const r = await fn(); setBusy(false); if (r) { haptic.success(); setMine(r); } };
  const wear = (id: string) => act(() => social<MyPage>('wear', { slot, id }));
  return (
    <div class="shop screen-in">
      <div class="row"><h1 class="page-title spacer">{t('so_shop')}</h1><Coins n={page.coins} /></div>
      <div class="card shop-try">
        {slot === 'table' ? <div class={`try-table tbl-${look.table || 'emerald'}`}><span>♠</span><span>♥</span><span>♦</span><span>♣</span></div>
          : slot === 'bubble' ? <div class="msg mine"><div class={`msg-box bub bub-${look.bubble || 'violet'}`}><p>{t('chat_q0')}</p></div></div>
            : <Avatar name={page.name || me.name} look={look} seed={page.code} size="xl" />}
      </div>
      <Segmented value={slot} options={(['face', 'frame', 'bubble', 'table'] as Slot[]).map((v) => ({ value: v, label: t(`so_s_${v}`) }))} onChange={setSlot} />
      <div class="shelf">
        <button class={`item none${!page.look[slot] ? ' on' : ''}`} onClick={() => { setPick(''); wear(''); }}><span class="item-face">∅</span><small>{t('so_none')}</small></button>
        {shelf.map((i) => <ItemTile key={i.id} id={i.id} on={pick ? pick === i.id : page.look[slot] === i.id} own={own(i)} price={i.price} dim={!own(i) && page.coins < i.price} onClick={() => { setPick(i.id); if (own(i)) wear(i.id); }} />)}
      </div>
      {chosen && !own(chosen) && <Button block disabled={busy || page.coins < chosen.price} onClick={() => act(async () => ((await social('buy', { id: chosen.id })) ? social<MyPage>('wear', { slot, id: chosen.id }) : null))}>{t('so_buy')} <Coins n={chosen.price} /></Button>}
      <p class="hint center">{t('so_shop_note')}</p>
    </div>
  );
}
