import type { NightItem, NightState } from './contracts';

// Ground drops use shared string IDs. Only track items with a First Night bag slot.
const slots: readonly NightItem[] = [
  'axe','crowbar','pistol','mp5','coat','food','medicine','ammo_45','ammo_9mm','grenade','material','wood',
];

export function markNewItem(n: NightState, id: string) {
  const item = slots.find(slot => slot === id);
  if (!item) return;
  const unread = n.unreadItems ??= [];
  if (!unread.includes(item)) unread.push(item);
}

export function acknowledgeItem(n: NightState, id: string) {
  n.unreadItems = n.unreadItems?.filter(item => item !== id);
}
