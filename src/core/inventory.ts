import { CONFIG } from '../data/config';
import { ITEM_DEFS } from '../data/items';
import type { CostEntry, InventoryItem, SaveSlotPayload } from './types';

export interface TransactionResult {
  ok: boolean;
  reason?: 'insufficient_materials' | 'inventory_full' | 'invalid_item';
}

export class InventorySystem {
  slots: Array<InventoryItem | null>;
  armor: Array<InventoryItem | null>;
  private readonly locker = new Map<string, number>();

  get storedArmor(): ReadonlyMap<string, number> {
    return this.locker;
  }

  constructor() {
    this.slots = Array.from({ length: CONFIG.INVENTORY_SIZE }, () => null);
    this.armor = Array.from({ length: CONFIG.ARMOR_SLOTS }, () => null);
  }

  resetStarterKit(): void {
    this.locker.clear();
    this.slots = Array.from({ length: CONFIG.INVENTORY_SIZE }, () => null);
    this.armor = Array.from({ length: CONFIG.ARMOR_SLOTS }, () => null);
    this.addItem('ammo_45', 16);
    this.addItem('ammo_9mm', 45);
    this.addItem('medicine', 2);
    this.addItem('grenade', 2);
    this.addItem('material', 5);
  }

  getCount(itemId: string): number {
    let total = 0;
    for (const s of this.slots) {
      if (s && s.id === itemId) total += s.count;
    }
    return total;
  }

  getArmorReduction(): number {
    let total = 0;
    for (const a of this.armor) {
      if (!a) continue;
      const def = ITEM_DEFS[a.id];
      if (def?.defense) total += def.defense;
    }
    return Math.min(CONFIG.ARMOR_REDUCTION_CAP, total);
  }

  canAddItems(entries: CostEntry[], draftSlots?: Array<InventoryItem | null>): boolean {
    const working = (draftSlots ?? this.slots).map((s) => (s ? { ...s } : null));
    for (const entry of entries) {
      const def = ITEM_DEFS[entry.id];
      if (!def || entry.count <= 0) return false;
      let rem = entry.count;
      // Fill existing stacks first
      for (const s of working) {
        if (rem <= 0) break;
        if (s && s.id === entry.id && s.count < def.stackMax) {
          const take = Math.min(rem, def.stackMax - s.count);
          s.count += take;
          rem -= take;
        }
      }
      // Fill empty slots
      for (let i = 0; i < working.length && rem > 0; i++) {
        if (working[i] === null) {
          const take = Math.min(rem, def.stackMax);
          working[i] = { id: entry.id, count: take };
          rem -= take;
        }
      }
      if (rem > 0) return false;
    }
    return true;
  }

  addItem(itemId: string, count: number): number {
    const def = ITEM_DEFS[itemId];
    if (!def || count <= 0) return 0;
    let rem = count;
    for (const s of this.slots) {
      if (rem <= 0) break;
      if (s && s.id === itemId && s.count < def.stackMax) {
        const take = Math.min(rem, def.stackMax - s.count);
        s.count += take;
        rem -= take;
      }
    }
    for (let i = 0; i < this.slots.length && rem > 0; i++) {
      if (this.slots[i] === null) {
        const take = Math.min(rem, def.stackMax);
        this.slots[i] = { id: itemId, count: take };
        rem -= take;
      }
    }
    return count - rem;
  }

  consumeItem(itemId: string, count: number): boolean {
    if (count <= 0) return true;
    if (this.getCount(itemId) < count) return false;
    let rem = count;
    for (let i = this.slots.length - 1; i >= 0 && rem > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === itemId) {
        const take = Math.min(rem, s.count);
        s.count -= take;
        rem -= take;
        if (s.count <= 0) this.slots[i] = null;
      }
    }
    return true;
  }

  /** Atomic transaction: verifies all costs AND post-deduction output capacity before mutating anything. */
  previewTransaction(costs: CostEntry[], outputs: CostEntry[]): TransactionResult {
    const draft = this.slots.map((s) => (s ? { ...s } : null));
    for (const cost of costs) {
      let have = 0;
      for (const s of draft) if (s && s.id === cost.id) have += s.count;
      if (have < cost.count) {
        return { ok: false, reason: 'insufficient_materials' };
      }
      let rem = cost.count;
      for (let i = draft.length - 1; i >= 0 && rem > 0; i--) {
        const s = draft[i];
        if (s && s.id === cost.id) {
          const take = Math.min(rem, s.count);
          s.count -= take;
          rem -= take;
          if (s.count <= 0) draft[i] = null;
        }
      }
    }
    if (!this.canAddItems(outputs, draft)) {
      return { ok: false, reason: 'inventory_full' };
    }
    return { ok: true };
  }

  transact(costs: CostEntry[], outputs: CostEntry[]): TransactionResult {
    const check = this.previewTransaction(costs, outputs);
    if (!check.ok) return check;
    for (const cost of costs) {
      this.consumeItem(cost.id, cost.count);
    }
    for (const out of outputs) {
      this.addItem(out.id, out.count);
    }
    return { ok: true };
  }

  equipArmorFromSlot(slotIndex: number): boolean {
    const item = this.slots[slotIndex];
    if (!item) return false;
    const def = ITEM_DEFS[item.id];
    if (!def || def.category !== 'armor') return false;
    const emptyArmorIdx = this.armor.findIndex((a) => a === null);
    if (emptyArmorIdx === -1) return false;
    this.armor[emptyArmorIdx] = { id: item.id, count: 1 };
    item.count -= 1;
    if (item.count <= 0) this.slots[slotIndex] = null;
    return true;
  }

  unequipArmorSlot(armorIndex: number): boolean {
    const item = this.armor[armorIndex];
    if (!item) return false;
    if (!this.canAddItems([{ id: item.id, count: 1 }])) return false;
    this.addItem(item.id, 1);
    this.armor[armorIndex] = null;
    return true;
  }

  storeArmor(slotIndex: number): boolean {
    const item = this.slots[slotIndex];
    if (!item || item.count !== 1 || ITEM_DEFS[item.id]?.category !== 'armor') return false;
    const count = this.locker.get(item.id) ?? 0;
    if (!Number.isSafeInteger(count + 1)) return false;
    this.locker.set(item.id, count + 1);
    this.slots[slotIndex] = null;
    return true;
  }

  retrieveArmor(id: string): boolean {
    const count = this.locker.get(id);
    if (!count || this.addItem(id, 1) !== 1) return false;
    if (count === 1) this.locker.delete(id);
    else this.locker.set(id, count - 1);
    return true;
  }

  serialize() {
    return {
      slots: this.slots.map((s) => (s ? { ...s } : null)),
      armor: this.armor.map((a) => (a ? { ...a } : null)),
      storedArmor: Object.fromEntries(this.locker),
    };
  }

  deserialize(data: SaveSlotPayload['inventory']): void {
    this.locker.clear();
    for (const [id, count] of Object.entries(data.storedArmor ?? {})) {
      if (ITEM_DEFS[id]?.category === 'armor' && Number.isSafeInteger(count) && count > 0) {
        this.locker.set(id, count);
      }
    }
    this.slots = Array.from({ length: CONFIG.INVENTORY_SIZE }, (_, i) => {
      const s = data.slots?.[i];
      return s && ITEM_DEFS[s.id] && s.count > 0 ? { id: s.id, count: s.count } : null;
    });
    this.armor = Array.from({ length: CONFIG.ARMOR_SLOTS }, (_, i) => {
      const a = data.armor?.[i];
      return a && ITEM_DEFS[a.id] ? { id: a.id, count: 1 } : null;
    });
  }
}
