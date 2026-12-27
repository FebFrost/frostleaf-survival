import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage, SaveManager } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { CONFIG } from '../src/data/config';
import { InputManager } from '../src/engine/input';

const vault = 'bunker_vault_safe';
const box = 'rhodes_blackbox';
const key = (slot: number) => 'frostleaf_v2_save_slot_' + slot;
const autosave = CONFIG.MAX_SAVE_SLOTS;

function atVault(world: GameWorld) {
  world.enterZoneImmediate('underground_bunker', 1620, 568, 92);
  world.getRuntime().monsters = [];
}

function tickAutosave(world: GameWorld) {
  world.autoSaveTimer = CONFIG.AUTO_SAVE_INTERVAL - 0.01;
  world.step(1 / 60, new InputManager().sampleAndReset());
}

function crowded(storage: MemoryStorage) {
  const world = new GameWorld(storage);
  atVault(world);
  const bag = world.inventory;
  bag.slots.fill(null);
  bag.armor = bag.armor.map(() => ({ id: 'protective_vest', count: 1 }));
  bag.addItem('protective_vest', 13);
  bag.addItem('medicine', 1);
  bag.addItem('grenade', 1);
  return world;
}

describe('main vault', () => {
  it('keeps the normal four-item grant atomic and honors exhausted legacy saves', () => {
    const storage = new MemoryStorage();
    const w = new GameWorld(storage);
    atVault(w);
    expect(w.tryUnlockSafe(vault, '7392')).toBe(true);
    expect(w.inventory.getCount(box)).toBe(1);
    expect(w.inventory.getCount('frost_core_vest')).toBe(1);
    expect(w.inventory.getCount('ammo_9mm')).toBe(75);
    expect(w.inventory.getCount('ammo_45')).toBe(32);
    expect(w.getRuntime().lootedNodes[vault]).toBe(true);
    storage.setItem(key(4), JSON.stringify(w.captureSave()));
    expect(w.loadFromSlot(4)).toBe(true);
    expect(w.tryUnlockSafe(vault, '7392')).toBe(false);
  });

  it('rejects a wrong code or zero free slots without marking or removing anything', () => {
    const w = crowded(new MemoryStorage());
    expect(w.tryUnlockSafe(vault, '0000')).toBe(false);
    w.inventory.addItem('material', 1);
    const before = w.inventory.serialize();
    expect(w.tryUnlockSafe(vault, '7392')).toBe(false);
    expect(w.inventory.serialize()).toEqual(before);
    expect(w.getRuntime().lootedNodes).toEqual({});
    expect(w.getActiveInteractPrompt()?.sublabel).toContain('密码');
  });

  it('recovers the box with a single slot, turns it in once and preserves the remainder across saves', () => {
    const storage = new MemoryStorage();
    const w = crowded(storage);
    const before = w.inventory.serialize();
    expect(w.tryUnlockSafe(vault, '7392')).toBe(true);
    expect(w.inventory.serialize().armor).toEqual(before.armor);
    expect(w.inventory.slots.slice(0, 15)).toEqual(before.slots.slice(0, 15));
    expect(w.inventory.getCount(box)).toBe(1);
    expect(w.inventory.getCount('frost_core_vest')).toBe(0);
    expect(w.getActiveInteractPrompt()?.sublabel).toContain('补领');
    expect(w.tryInteract()).toBe(false);
    expect(w.saveToSlot(7)).toBe(true);

    const next = new GameWorld(storage);
    expect(next.loadFromSlot(7)).toBe(true);
    expect(next.tryUnlockSafe(vault, '7392')).toBe(false);
    next.enterZoneImmediate('base_1f', 550, 570);
    expect(next.submitOrClaimQuest('main_blackbox')).toBe(true);
    expect(next.inventory.getCount(box)).toBe(0);
    expect(next.inventory.getCount('material')).toBe(15);
    expect(next.inventory.getCount('medicine')).toBe(3);
    expect(next.inventory.getCount('grenade')).toBe(3);
    tickAutosave(next);

    const restored = new GameWorld(storage);
    expect(restored.loadFromSlot(autosave)).toBe(true);
    expect(restored.submitOrClaimQuest('main_blackbox')).toBe(false);
    atVault(restored);
    const bag = restored.inventory;
    expect(restored.tryInteract()).toBe(false);
    // With one slot open again, taking a second black box would be possible
    // if the vault flag had been inferred from the current bag contents.
    bag.consumeItem('grenade', 3);
    expect(restored.tryUnlockSafe(vault, '7392')).toBe(false);
    expect(bag.getCount(box)).toBe(0);
    for (const id of ['medicine', 'material']) bag.consumeItem(id, bag.getCount(id));
    expect(restored.tryInteract()).toBe(true);
    expect(bag.getCount('protective_vest')).toBe(13);
    expect(bag.getCount('frost_core_vest')).toBe(1);
    expect(bag.getCount('ammo_9mm')).toBe(30);
    expect(bag.getCount('ammo_45')).toBe(16);
    expect(bag.getCount(box)).toBe(0);
    expect(restored.saveToSlot(2)).toBe(true);
    expect(restored.loadFromSlot(2)).toBe(true);
    for (const id of ['ammo_9mm', 'ammo_45', 'frost_core_vest']) bag.consumeItem(id, bag.getCount(id));
    expect(restored.tryUnlockSafe(vault, '7392')).toBe(false);
    expect(restored.getActiveInteractPrompt()?.id).not.toBe(vault);
    expect(bag.getCount(box)).toBe(0);
  });
});

describe('title continue slot', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('resumes the most recent successful write including autosave and same-tick overwrites', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1800000000000);
    const storage = new MemoryStorage();
    const w = new GameWorld(storage);
    const title = new SaveManager(storage);
    expect(title.latestSlot()).toBeUndefined();
    w.saveToSlot(1);
    w.saveToSlot(12);
    expect(title.latestSlot()?.slot).toBe(12);
    vi.spyOn(storage, 'setItem').mockImplementationOnce(() => { throw new Error('quota exceeded'); });
    expect(w.saveToSlot(3)).toBe(false);
    expect(title.latestSlot()?.slot).toBe(12);
    tickAutosave(w);
    expect(title.latestSlot()?.slot).toBe(autosave);
    w.saveToSlot(7);
    expect(title.latestSlot()?.slot).toBe(7);
    title.delete(7);
    expect(title.latestSlot()?.slot).toBe(autosave);
    storage.setItem(key(autosave), '{invalid');
    expect(title.latestSlot()?.slot).toBe(12);
    expect(title.listSlots().map(s => s.slot)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
  });

  it('compares legacy zh-CN dates numerically and ignores malformed dates when a dated slot exists', () => {
    const storage = new MemoryStorage();
    const w = new GameWorld(storage);
    for (const [slot, savedAt] of [[1, 'bad'], [2, '2025/9/30 23:58:59'], [11, '2025/10/1 09:03:02'],
      [13, '2025/10/1 09:03:01'], [14, '2029/2/30 10:00:00']] as const) {
      storage.setItem(key(slot), JSON.stringify({ ...w.captureSave(), savedAt }));
    }
    expect(w.saveManager.latestSlot()?.slot).toBe(11);
    expect(w.loadFromSlot(11)).toBe(true);
    storage.setItem(key(15), JSON.stringify({ ...w.captureSave(), savedAt: '2020/1/1 00:00:00', savedAtMs: Date.UTC(2026, 0, 1) }));
    expect(w.saveManager.latestSlot()?.slot).toBe(15);
  });
});
