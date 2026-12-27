import type { GameWorld } from '../core/world';
import type { ItemCategory } from '../core/types';
import { ITEM_DEFS, WEAPON_DEFS } from '../data/items';
import type { SoundEngine } from '../engine/audio';
import { keyHints, keyLabel } from '../engine/settings';
import type { BagAction, BagItem, BagModel } from './bag';

const groups: Record<ItemCategory, BagItem['group']> = {
  ammo: 'ammo', armor: 'armor', consumable: 'supply', throwable: 'ammo',
  material: 'material', quest: 'material',
};
const weaponNames = { axe: '手斧', pistol: '手枪', mp5: 'MP5', crowbar: '撬棍' };

function item(id: string, count: number, actions: BagAction[], badge?: string): BagItem {
  const def = ITEM_DEFS[id];
  return {
    id, count, badge, actions, name: def.name, group: groups[def.category],
    image: `<img src="${def.icon}" alt="">`,
    description: keyHints(def.description) + (def.stackMax > 1 ? ` 每格上限 ${def.stackMax}。` : ''),
  };
}

export function classicBag(world: GameWorld, sound: SoundEngine): BagModel {
  const { inventory: inv, player } = world;
  const items: BagItem[] = [];
  const transfer = (label: string, move: () => boolean, full = false): BagAction => ({
    label: full ? '背包已满' : label, disabled: full,
    run: () => { if (move()) sound.play('pickup', 0.4); },
  });

  // Filtering and packing the view must never change the underlying slot indices.
  inv.slots.forEach((slot, index) => {
    if (!slot) return;
    const { id, count } = slot;
    const category = ITEM_DEFS[id].category;
    const actions: BagAction[] = [];
    const use = () => world.activateInventorySlot(index);
    if (category === 'consumable') {
      const full = player.hp >= player.maxHp;
      actions.push({ label: full ? '生命已满' : '使用', disabled: full, run: use });
    } else if (category === 'armor') {
      const full = !inv.armor.includes(null);
      actions.push({ label: full ? '护甲栏已满' : '装备', disabled: full, run: use },
        transfer('寄存', () => inv.storeArmor(index)));
    }
    items.push(item(id, count, actions, category === 'quest' ? '任务' : undefined));
  });

  const full = !inv.slots.includes(null);
  inv.armor.forEach((armor, index) => {
    if (armor) items.push(item(armor.id, armor.count,
      [transfer('卸下', () => inv.unequipArmorSlot(index), full)], '已穿'));
  });
  inv.storedArmor.forEach((count, id) => {
    items.push(item(id, count, [transfer('取回一件', () => inv.retrieveArmor(id), full)], '寄存'));
  });

  // Classic weapons live on the permanent hotbar, outside the 16 inventory slots.
  for (const weapon of Object.values(WEAPON_DEFS)) {
    const { id, name, slot, icon, description, ammoId, magSize } = weapon;
    const ammo = ammoId ? `弹匣 ${player.mags[id]}/${magSize} · ` : '';
    const key = keyLabel(`Digit${slot}`);
    items.push({
      id, name, group: 'weapon', count: 1, image: `<img src="${icon}" alt="">`,
      badge: player.weaponSlot === slot ? '手持' : undefined,
      description: `${ammo}战斗中按 ${key} 切换。${description}`,
    });
  }

  return {
    items,
    stats: [
      { icon: 'heart', value: `${Math.ceil(player.hp)}/${player.maxHp}` },
      { icon: 'shield', value: `${Math.round(inv.getArmorReduction() * 100)}%` },
    ],
    portrait: `<img src="./assets/characters/frostleaf_v2/${world.getActiveSkin()}/idle/idle_0.png" alt="霜叶">`,
    status: `${weaponNames[world.getEquippedWeapon().id]} · 护甲 ${inv.armor.filter(Boolean).length}/${inv.armor.length}`,
  };
}
