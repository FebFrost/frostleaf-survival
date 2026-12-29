import { ITEM_DEFS } from '../data/items';
import { keyLabel } from '../engine/settings';
import { mountBag, type BagItem, type BagModel } from '../ui/bag';
import { assignGear, equippedGear, gearSlots, swapGear, NIGHT_WEAPONS, type NightGear } from './combat';
import { NIGHT_ITEM_NAMES as names } from './pickupReceipt';
import { NIGHT_MANUAL_SLOTS, NIGHT_SLOTS, type NightManualSlot, type NightSlot } from './contracts';
import { tutorialFinished } from './tutorialProgress';
import { FOOD_HEAL } from './survival';
import type { FirstNightWorld } from './world';
import { acknowledgeItem } from './unreadItems';

const image = (src: string) => `<img src="${src}" alt="">`;
const escape = (text: string) => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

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

function quests(w: FirstNightWorld) {
  const { flags, home, stage } = w.night;
  const finished = tutorialFinished(w.night);
  const detail = finished ? '第一夜已结束，可以自由探索。' : w.hint.replace(/ \(\d+\/\d+\)$/, '');
  return questRecords({flags,stage,finished,detail,zone:w.getZone().name,objective:w.objective,
    home:home && w.zones[home.zoneId].name});
}

export function questRecords({flags,stage,finished,detail,zone,objective,home}:{
  flags:Record<string,boolean>; stage:FirstNightWorld['night']['stage']; finished:boolean;
  detail:string; zone:string; objective:string; home:string|null;
}) {
  const supplies = (['food','medicine','coat'] as const)
    .map(id => (flags['got_' + id] ? '✓ ' : '○ ') + names[id]).join('　');
  const row = (title: string, detail: string, status: string, done: boolean) =>
    `<div class="recipe-row">
      <div><strong>${escape(title)}</strong>
        <div class="night-record-note">${escape(detail)}</div></div>
      <span class="night-progress">${done ? '✓ ' : ''}${escape(status)}</span>
    </div>`;
  return `<div class="quest-list night-records">
    ${row('第一夜 · ' + zone, detail, objective, finished)}
    ${row('收集物资', supplies, stage === 'collect' ? '进行中' : '已集齐', stage !== 'collect')}
    ${row('设立第一个家', home ?? '进入雪原空屋，在闪光的终端设家。', home ? '已设立' : '待设立', !!home)}
    ${row('睡到次日清晨', finished ? '已度过第一夜。' : '安家后走到家里的床边，休息至次日 06:00。', finished ? '已完成' : home ? '去床边' : '待安家', finished)}
  </div>`;
}

export function saveRecords(info:FirstNightWorld['saveInfo'], focus:NightSlot, pending?:NightManualSlot,
  message='', failed=false) {
  return `<div class="night-records night-slots">${NIGHT_SLOTS.map((slot,i) => {
    const data = info(slot), auto = slot === 'auto', asking = slot === pending;
    const title = auto ? '自动存档' : '手动存档 0'+(i+1);
    const action = (id:string,label:string,primary=false) =>
      `<button class="mini-btn" data-${id}-night="${slot}" aria-label="${title} · ${label}"
        ${primary && focus === slot ? 'data-save-focus' : ''}>${label}</button>`;
    return `<div class="save-card" data-night-slot="${slot}">
      <strong>${title}</strong>
      <div class="night-slot-info">${data ? escape(data.zoneName) +
        `<small>${escape(data.savedAt)}　#${data.seed}</small>` : '— 空 —'}</div>
      <span role="status" class="${failed || asking ? 'warning' : ''}">${asking ? '覆盖原存档？' : focus === slot ? message : ''}</span>
      <div class="night-slot-actions">${asking
        ? action('cancel','取消',true) + action('confirm','确认覆盖')
        : (auto ? '' : action('save','保存',true)) + (data ? action('load','读取',auto) : '')}</div>
    </div>`;
  }).join('')}</div>`;
}

function savePage(w:FirstNightWorld, load:(slot:NightSlot)=>boolean) {
  let pending:NightManualSlot | undefined;
  let focus:NightSlot = 'manual';
  let message = '', failed = false;
  function reset() {
    pending = undefined;
    message = '';
    failed = false;
  }
  function onClick(button:HTMLButtonElement) {
    const d = button.dataset;
    const confirm = pending;
    reset();
    const read = NIGHT_SLOTS.find(id => id === d.loadNight);
    if (read) {
      focus = read;
      if (!load(read)) {
        failed = true;
        message = '读取失败，请检查存档';
      }
      return;
    }
    const slot = NIGHT_MANUAL_SLOTS.find(id => id === d.saveNight || id === d.confirmNight);
    if (!slot || (d.confirmNight && confirm !== slot)) return;
    focus = slot;
    if (!d.confirmNight && w.saveInfo(slot)) {
      pending = slot;
      return;
    }
    failed = !w.saveManual(slot);
    message = failed ? '保存失败，请稍后重试' : '已保存';
  }
  function saves() {
    return saveRecords(slot=>w.saveInfo(slot),focus,pending,message,failed);
  }
  return { saves, onClick, onTab:reset };
}

export function mountNightBag(
  root: HTMLElement, w: FirstNightWorld, close: () => void, load: (slot: NightSlot) => boolean,
  defaultTab: 'bag' | 'quests' | 'saves' = 'bag',
) {
  const records = savePage(w,load);
  mountBag(root, () => ({
    ...nightBag(w),
    defaultTab,
    pages: {
      quests: () => quests(w),
      ...records,
    },
  }), close);
}
