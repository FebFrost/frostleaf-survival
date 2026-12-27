import { ITEM_DEFS } from '../data/items';
import { keyLabel } from '../engine/settings';
import { mountBag, type BagItem, type BagModel } from '../ui/bag';
import { AMMO_NAMES, assignHand, equippedId, equipWeapon, handWeapon, NIGHT_WEAPONS } from './combat';
import { NIGHT_MANUAL_SLOTS, NIGHT_SLOTS, type NightManualSlot, type NightSlot } from './contracts';
import { FOOD_HEAL } from './survival';
import type { FirstNightWorld } from './world';
import { acknowledgeItem } from './unreadItems';

const names = { axe: '手斧', pistol: '手枪', mp5: '步枪', crowbar: '撬棍' };
const image = (src: string) => `<img src="${src}" alt="">`;
const escape = (text: string) => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function nightBag(w: FirstNightWorld): BagModel {
  const { night: n, inventory: inv, player: p } = w;
  const held = equippedId(w), main = handWeapon(w, 'main'), off = handWeapon(w, 'off');
  const items: BagItem[] = [];
  // Ownership and hand bindings are separate in First Night. A carried weapon is shown once.
  for (const id of n.weapons) {
    const { ammoId, magSize, icon, damage } = NIGHT_WEAPONS[id];
    const detail = ammoId
      ? `${AMMO_NAMES[ammoId]}　弹匣 ${p.mags[id]}/${magSize}　备用 ${inv.getCount(ammoId)}`
      : `近战伤害 ${damage}　可击破木障`;
    items.push({
      id, name: names[id], count: 1, group: 'weapon', image: image(icon), description: detail,
      badge: main === id ? '主手' : off === id ? '副手' : held === id ? '手持' : undefined,
      actions: [
        { label: held === id ? '徒手' : '持用', run: () => equipWeapon(w, held === id ? null : id) },
        { label: main === id ? '卸主手' : '主手', run: () => assignHand(w, 'main', main === id ? null : id) },
        { label: off === id ? '卸副手' : '副手', run: () => assignHand(w, 'off', off === id ? null : id) },
      ],
    });
  }
  if (n.hasCoat) items.push({
    id: 'coat', name: '防寒衣', count: 1, group: 'armor', badge: n.coat ? '已穿' : undefined,
    description: '在雪原和暴风雪中减缓失温。', actions: [{ label: n.coat ? '脱下' : '穿上', run: () => w.toggleOutfit() }],
  });
  if (n.food) items.push({
    id: 'food', name: '口粮', count: n.food, group: 'supply',
    description: `补充饱食度，恢复 ${FOOD_HEAL} 点生命。`, actions: [{ label: '食用', run: () => w.eat() }],
  });
  const medicine = inv.getCount('medicine'), full = p.hp >= p.maxHp;
  if (medicine) items.push({
    id: 'medicine', name: '急救包', count: medicine, group: 'supply', image: image(ITEM_DEFS.medicine.icon),
    description: `恢复 ${ITEM_DEFS.medicine.heal} 点生命。`,
    actions: [{ label: full ? '生命已满' : '治疗', disabled: full, run: () => w.useQuickHeal() }],
  });
  for (const id of ['ammo_45', 'ammo_9mm', 'grenade', 'material'] as const) {
    const count = inv.getCount(id);
    if (!count) continue;
    const [name, description] = id === 'material' ? ['废金属材料', '从废墟中搜集的金属零件。']
      : id === 'grenade' ? ['手榴弹', `返回游戏后按 ${keyLabel('KeyQ')} 投掷。`]
      : [AMMO_NAMES[id], `持${id === 'ammo_45' ? '手枪' : '步枪'}时按 ${keyLabel('KeyR')} 装填。`];
    items.push({ id, name, count, group: id === 'material' ? 'material' : 'ammo', image: image(ITEM_DEFS[id].icon), description });
  }
  const wood = n.wood ?? 0;
  if (wood > 0) items.push({
    id: 'wood', name: '木材', count: wood, group: 'material', image: image('./assets/firstNight/firewood.png'),
    description: `靠近壁炉按 ${keyLabel('KeyE')}，消耗 1 份木材生火取暖。`,
  });
  for (const item of items) {
    if (n.unreadItems?.some(id => id === item.id)) item.onRead = () => acknowledgeItem(n,item.id);
  }
  return {
    items,
    stats: [
      { icon: 'heart', value: `${Math.ceil(p.hp)}/${p.maxHp}` },
      { icon: 'food', value: String(Math.ceil(n.survival.hunger)) },
    ],
    portrait: `<img src="./assets/characters/frostleaf_v2/${w.getActiveSkin()}/idle/idle_0.png" alt="霜叶">`,
    status: [held ? names[held] : '徒手', n.coat && '防寒衣'].filter(Boolean).join(' · '),
  };
}

function quests(w: FirstNightWorld) {
  const { flags, home, completed, stage } = w.night;
  const supplies = [['food','口粮'], ['medicine','急救包'], ['coat','防寒衣']]
    .map(([id, name]) => (flags['got_' + id] ? '✓ ' : '○ ') + name).join('　');
  const row = (title: string, detail: string, status: string, done: boolean) =>
    `<div class="recipe-row">
      <div><strong>${escape(title)}</strong>
        <div class="night-record-note">${escape(detail)}</div></div>
      <span class="night-progress">${done ? '✓ ' : ''}${escape(status)}</span>
    </div>`;
  return `<div class="quest-list night-records">
    ${row('第一夜 · ' + w.getZone().name, w.hint, w.objective, completed)}
    ${row('收集物资', supplies, stage === 'collect' ? '进行中' : '已集齐', stage !== 'collect')}
    ${row('设立第一个家', home ? w.zones[home.zoneId].name : '进入雪原木屋，靠近床边的屋标。', home ? '已设立' : '待设立', !!home)}
    ${row('活到次日清晨', '拾柴点燃壁炉取暖，安家后可在床边睡到天亮。', completed ? '已完成' : home ? '清晨 06:00' : '待安家', completed)}
  </div>`;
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
    return `<div class="night-records night-slots">${NIGHT_SLOTS.map((slot,i) => {
      const data = w.saveInfo(slot), auto = slot === 'auto', asking = slot === pending;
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
