import { describe, expect, it } from 'vitest';
import { InventorySystem } from '../src/core/inventory';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { CONFIG } from '../src/data/config';
import { InputManager } from '../src/engine/input';

const vest = 'protective_vest';
const reinforced = 'frost_core_vest';
const box = 'rhodes_blackbox';
const vault = 'bunker_vault_safe';

describe('voluntary armor storage', () => {
  it.each([18, 19, 20])('completes the main quest with %i vests across manual and automatic saves', total => {
    const storage = new MemoryStorage();
    const w = new GameWorld(storage);
    const bag = w.inventory;
    bag.slots.fill(null);
    bag.addItem(vest, 4);
    for (let i = 0; i < 4; i++) expect(bag.equipArmorFromSlot(i)).toBe(true);
    expect(bag.addItem(vest, total - 4)).toBe(total - 4);
    w.enterZoneImmediate('underground_bunker', 1620, 568, 92);
    const equipped = bag.serialize().armor;
    const stored = total - 17;
    for (let i = 0; i < stored; i++) expect(bag.storeArmor(i)).toBe(true);
    expect(bag.armor).toEqual(equipped);
    expect(bag.getArmorReduction()).toBe(CONFIG.ARMOR_REDUCTION_CAP);
    expect(bag.slots.filter(s => !s)).toHaveLength(3);
    expect(w.saveToSlot(6)).toBe(true);

    const next = new GameWorld(storage);
    expect(next.loadFromSlot(6)).toBe(true);
    expect(next.inventory.storedArmor.get(vest)).toBe(stored);
    expect(next.tryUnlockSafe(vault, '7392')).toBe(true);
    expect(next.inventory.getCount(box)).toBe(1);
    next.enterZoneImmediate('base_1f', 460, 526);
    expect(next.submitOrClaimQuest('main_blackbox')).toBe(true);
    expect(next.inventory.getCount(box)).toBe(0);
    expect(next.inventory.getCount('material')).toBe(15);
    expect(next.inventory.getCount('grenade')).toBe(2);
    expect(next.inventory.getCount('medicine')).toBe(2);
    expect(next.inventory.retrieveArmor(vest)).toBe(false);
    next.autoSaveTimer = CONFIG.AUTO_SAVE_INTERVAL - 0.01;
    next.step(1 / 60, new InputManager().sampleAndReset());

    const resumed = new GameWorld(storage);
    expect(resumed.loadFromSlot(CONFIG.MAX_SAVE_SLOTS)).toBe(true);
    expect(resumed.submitOrClaimQuest('main_blackbox')).toBe(false);
    expect(resumed.inventory.storedArmor.get(vest)).toBe(stored);
    expect(resumed.inventory.armor).toEqual(equipped);
    for (let i = 3; i < 6; i++) expect(resumed.inventory.storeArmor(i)).toBe(true);
    resumed.enterZoneImmediate('underground_bunker', 1620, 568, 92);
    expect(resumed.tryInteract()).toBe(true);
    expect(resumed.tryUnlockSafe(vault, '7392')).toBe(false);
    expect(resumed.inventory.getCount(reinforced)).toBe(1);
    expect(resumed.inventory.getCount(vest) + resumed.inventory.storedArmor.get(vest)! + 4).toBe(total);
    expect(resumed.inventory.getCount(box)).toBe(0);
    expect(resumed.inventory.getCount('material')).toBe(15);
  });

  it('moves only the selected spare armor and never creates materials, stacks or duplicate withdrawals', () => {
    const bag = new InventorySystem();
    bag.addItem('material', 5);
    bag.addItem(vest, 1);
    bag.addItem(reinforced, 1);
    bag.addItem(box, 1);
    const before = bag.serialize();
    for (const i of [-1, 0, 3, 4, 16]) expect(bag.storeArmor(i)).toBe(false);
    for (let i = 0; i < 25; i++) {
      expect(bag.storeArmor(1)).toBe(true);
      expect(bag.storeArmor(1)).toBe(false);
      expect(bag.storeArmor(2)).toBe(true);
      expect(bag.retrieveArmor('material')).toBe(false);
      expect(bag.retrieveArmor(vest)).toBe(true);
      expect(bag.retrieveArmor(vest)).toBe(false);
      expect(bag.retrieveArmor(reinforced)).toBe(true);
    }
    expect(bag.serialize()).toEqual(before);
  });

  it('clears storage on reset and legacy load, and rejects invalid stored entries', () => {
    const bag = new InventorySystem();
    bag.addItem(vest, 1);
    const legacy = { slots: bag.serialize().slots, armor: bag.serialize().armor };
    bag.storeArmor(0);
    const snapshot = bag.serialize();
    bag.deserialize(legacy);
    expect(bag.storedArmor.size).toBe(0);
    expect(bag.getCount(vest)).toBe(1);
    bag.deserialize({ ...legacy, storedArmor: { material: 40, [box]: 1, unknown: 1, [vest]: -1, [reinforced]: 0.5 } });
    expect(bag.storedArmor.size).toBe(0);
    bag.deserialize(snapshot);
    expect(bag.retrieveArmor(vest)).toBe(true);
    expect(snapshot.storedArmor[vest]).toBe(1);
    bag.storeArmor(0);
    bag.resetStarterKit();
    expect(bag.storedArmor.size).toBe(0);
  });
});
