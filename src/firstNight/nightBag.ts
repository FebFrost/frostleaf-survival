import { ITEM_DEFS } from '../data/items';
import { keyLabel } from '../engine/settings';
import { mountBag, type BagItem, type BagModel } from '../ui/bag';
import { assignGear, equippedGear, gearSlots, swapGear, NIGHT_WEAPONS, type NightGear } from './combat';
import { NIGHT_ITEM_NAMES as names } from './pickupReceipt';
import { NIGHT_MANUAL_SLOTS, NIGHT_SLOTS, type NightManualSlot, type NightSlot } from './contracts';
import { createNightQuestPage, hasUnreadNightQuests } from './questLog';
import { renderSaveGrid } from '../ui/saveGrid';
import { FOOD_HEAL } from './survival';
import type { FirstNightWorld } from './world';
import { acknowledgeItem } from './unreadItems';
export { questRecords } from './questLog';

const image = (src: string) => `<img src="${src}" alt="">`;

export function nightBag(w: FirstNightWorld): BagModel {
  const { night: n, inventory: inv, player: p } = w;
  const held = equippedGear(w), slots = gearSlots(w);
  const items: BagItem[] = [];
  function weapon(id:NightGear, icon:string, description:string, count=1) {
    const index = slots.indexOf(id);
    items.push({
      id, name:names[id], count, group:'weapon', image:image(icon), description,
      badge: index < 0 ? undefined : (held === id ? '持用 ' : '') + (index+1),
      equip: slot => assignGear(w,slot,id),
    });
  }
  for (const id of n.weapons) {
    const { ammoId, magSize, icon, damage } = NIGHT_WEAPONS[id];
    const detail = ammoId
      ? `${names[ammoId]}　弹匣 ${p.mags[id]}/${magSize}　备用 ${inv.getCount(ammoId)}`
      : `近战伤害 ${damage}　可击破木障`;
    weapon(id,icon,detail);
  }
  const grenades = inv.getCount('grenade');
  if (grenades) weapon('grenade',ITEM_DEFS.grenade.icon,'装备后，右键切换瞄准，左键投掷。',grenades);
  if (n.hasCoat) items.push({
    id: 'coat', name: names.coat, count: 1, group: 'armor', badge: n.coat ? '已穿' : undefined,
    description: '在雪原和暴风雪中减缓失温。', actions: [{ label: n.coat ? '脱下' : '穿上', run: () => w.toggleOutfit() }],
  });
  if (n.food) items.push({
    id: 'food', name: names.food, count: n.food, group: 'supply',
    description: `补充饱食度，恢复 ${FOOD_HEAL} 点生命。`, actions: [{ label: '食用', run: () => w.eat() }],
  });
  const medicine = inv.getCount('medicine'), full = p.hp >= p.maxHp;
  if (medicine) items.push({
    id: 'medicine', name: names.medicine, count: medicine, group: 'supply', image: image(ITEM_DEFS.medicine.icon),
    description: `恢复 ${ITEM_DEFS.medicine.heal} 点生命。`,
    actions: [{ label: full ? '生命已满' : '治疗', disabled: full, run: () => w.useQuickHeal() }],
  });
  for (const id of ['ammo_45', 'ammo_9mm', 'material'] as const) {
    const count = inv.getCount(id);
    if (!count) continue;
    const description = id === 'material' ? '木工包等容器里的零件，目前只能留存。'
      : `持${id === 'ammo_45' ? names.pistol : names.mp5}时按 ${keyLabel('KeyR')} 装填。`;
    items.push({ id, name: names[id], count, group: id === 'material' ? 'material' : 'ammo', image: image(ITEM_DEFS[id].icon), description });
  }
  const wood = n.wood ?? 0;
  if (wood > 0) items.push({
    id: 'wood', name: names.wood, count: wood, group: 'material', image: image('./assets/firstNight/firewood.png'),
    description: `靠近壁炉按 ${keyLabel('KeyE')}，消耗 1 份木材生火取暖。`,
  });
  for (const item of items) {
    if (n.unreadItems?.some(id => id === item.id)) item.onRead = () => acknowledgeItem(n,item.id);
  }
  return {
    items,
    gear: {
      slots: slots.map(id => items.find(item=>item.id===id) ?? null),
      held: held ? p.weaponSlot : null,
      clear: slot => assignGear(w,slot,null),
      swap: (from,to) => swapGear(w,from,to),
    },
    stats: [
      { icon: 'heart', value: `${Math.ceil(p.hp)}/${p.maxHp}` },
      { icon: 'food', value: String(Math.ceil(n.survival.hunger)) },
    ],
    portrait: `<img src="./assets/characters/frostleaf_v2/${w.getActiveSkin()}/idle/idle_0.png" alt="霜叶">`,
    status: [held ? names[held] : '徒手', n.coat && names.coat].filter(Boolean).join(' · '),
  };
}

const pageSize = 9;
const pages = Math.ceil(NIGHT_MANUAL_SLOTS.length/pageSize);
function pageSlots(page:number):NightSlot[] {
  return ['auto',...NIGHT_MANUAL_SLOTS.slice(page*pageSize,(page+1)*pageSize)];
}

export function saveRecords(info:FirstNightWorld['saveInfo'], focus:NightSlot, pending?:NightManualSlot,
  message='', failed=false, page=focus==='auto'?0:Math.floor(NIGHT_MANUAL_SLOTS.indexOf(focus)/pageSize),
  retryLoad=false) {
  let focusAvailable = true;
  const cards = pageSlots(page).map(slot=>{
    const data = info(slot), auto = slot==='auto', asking = slot===pending;
    if (auto && focus===slot && !data) focusAvailable = false;
    const selected = focusAvailable ? focus===slot : slot===NIGHT_MANUAL_SLOTS[page*pageSize];
    const title = auto ? '自动存档' : '手动存档 '+String(NIGHT_MANUAL_SLOTS.indexOf(slot)+1).padStart(2,'0');
    const action = (id:string,label:string,primary=false) =>
      `<button class="mini-btn" data-${id}-night="${slot}" aria-label="${title} · ${label}"
        ${primary && selected ? 'data-save-focus' : ''}>${label}</button>`;
    return {
      slot,title,auto,zoneName:data?.zoneName,savedAt:data?.savedAt,seed:data?.seed,cover:data?.cover,
      warning:asking || (focus===slot && failed),
      message:asking ? '覆盖原存档？' : focus===slot ? message : '',
      actions:asking ? action('cancel','取消',true) + action('confirm','确认覆盖')
        : (auto ? '' : action('save','保存',!retryLoad || !data)) + (data ? action('load','读取',auto || retryLoad) : ''),
    };
  });
  return renderSaveGrid({cards,page,pages});
}

function savePage(w:FirstNightWorld, load:(slot:NightSlot)=>boolean) {
  let page = 0;
  let pending:NightManualSlot | undefined;
  let focus:NightSlot = 'manual';
  let message = '', failed = false, retryLoad = false;
  function reset() {
    pending = undefined;
    message = '';
    failed = false;
    retryLoad = false;
  }
  function onClick(button:HTMLButtonElement) {
    const d = button.dataset;
    const confirm = pending;
    reset();
    if (d.savePage==='prev' || d.savePage==='next') {
      page = Math.min(pages-1, Math.max(0,page+(d.savePage==='prev'?-1:1)));
      focus = NIGHT_MANUAL_SLOTS[page*pageSize];
      return;
    }
    const read = NIGHT_SLOTS.find(id => id === d.loadNight);
    if (read && pageSlots(page).includes(read)) {
      focus = read;
      if (!load(read)) {
        failed = true;
        retryLoad = true;
        message = '读取失败，请检查存档';
      }
      return;
    }
    const slot = NIGHT_MANUAL_SLOTS.find(id => id === d.saveNight || id === d.confirmNight);
    if (!slot || !pageSlots(page).includes(slot) || (d.confirmNight && confirm !== slot)) return;
    focus = slot;
    if (!d.confirmNight && (w.saveInfo(slot) || w.hasManualRecord(slot))) {
      pending = slot;
      return;
    }
    failed = !w.saveManual(slot);
    message = failed ? '保存失败，请稍后重试' : '已保存';
  }
  function saves() {
    return saveRecords(slot=>w.saveInfo(slot),focus,pending,message,failed,page,retryLoad);
  }
  return { saves, onClick, onTab() { reset(); page=0; focus='manual'; } };
}

export function mountNightBag(
  root: HTMLElement, w: FirstNightWorld, close: () => void, load: (slot: NightSlot) => boolean,
  defaultTab: 'bag' | 'quests' | 'saves' = 'bag',
) {
  const records = savePage(w,load);
  const log = createNightQuestPage(w);
  let active = defaultTab;
  mountBag(root, () => ({
    ...nightBag(w),
    defaultTab,
    pages: {
      questUnread:hasUnreadNightQuests(w),
      quests:log.quests,
      saves:records.saves,
      onTab(tab) {
        active=tab;
        records.onTab();
        if ('onTab' in log && typeof log.onTab==='function') log.onTab(tab);
      },
      onClick(button) {
        if (active==='quests') log.onClick(button);
        if (active==='saves') records.onClick(button);
      },
    },
  }), close);
}
