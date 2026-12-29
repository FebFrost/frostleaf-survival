import type { CostEntry, LootNodeDef } from './types';
import type { InventorySystem } from './inventory';
import { ITEM_DEFS } from '../data/items';

export function ordinaryCache(node: LootNodeDef): boolean {
  if (node.kind !== 'crate' && node.kind !== 'medical_crate') return false;
  if (node.requiresCrowbar || node.passcode || node.loreTitle || node.loreText || node.codeHint) return false;
  const items = node.guaranteedItems ?? node.lootTable;
  return !!items?.length && items.every(item => ITEM_DEFS[item.id]?.category !== 'quest');
}

export function rollContents(node: LootNodeDef): CostEntry[] {
  if (node.guaranteedItems) return node.guaranteedItems.map(item => ({ ...item }));
  const table = node.lootTable ?? [];
  const contents: CostEntry[] = [];
  if (!table.length) return contents;
  const weight = table.reduce((sum, item) => sum + item.weight, 0);
  for (let i = 0; i < 2; i++) {
    let roll = Math.random() * weight;
    for (const item of table) {
      roll -= item.weight;
      if (roll > 0) continue;
      const count = item.min + Math.floor(Math.random() * (item.max - item.min + 1));
      const existing = contents.find(entry => entry.id === item.id);
      if (existing) existing.count += count;
      else contents.push({ id: item.id, count });
      break;
    }
  }
  return contents;
}

// Mutate only the per-session remainder, never the shared map definition.
export function takeAvailable(inventory: InventorySystem, remaining: CostEntry[]): CostEntry[] {
  const taken: CostEntry[] = [];
  for (let i = 0; i < remaining.length;) {
    const item = remaining[i];
    const count = inventory.addItem(item.id, item.count);
    if (count > 0) taken.push({ id: item.id, count });
    item.count -= count;
    if (item.count === 0) remaining.splice(i, 1);
    else i++;
  }
  return taken;
}
