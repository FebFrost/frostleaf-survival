import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { CONFIG } from '../src/data/config';
import { InputManager } from '../src/engine/input';

const idle = new InputManager().sampleAndReset();
afterEach(() => { vi.restoreAllMocks(); });

function setup() {
  const storage = new MemoryStorage();
  const w = new GameWorld(storage);
  w.inventory.slots.fill(null);
  function at(zone: string, id: string) {
    const node = w.getZone(zone).lootNodes.find(n => n.id === id)!;
    w.enterZoneImmediate(zone, node.x, node.z, node.alt);
    w.getRuntime().monsters = [];
    return node;
  }
  function reload() {
    expect(w.saveToSlot(1)).toBe(true);
    expect(w.loadFromSlot(1)).toBe(true);
    w.getRuntime().monsters = [];
  }
  function tick(frames = 1) {
    for (let i = 0; i < frames; i++) w.step(1 / 60, idle);
  }
  return { w, at, tick, reload };
}

describe('campaign proximity loot', () => {
  it.each([
    ['base_exterior', 'outpost_starter_crate', 'material', 4],
    ['white_yard', 'yard_tools', 'ammo_9mm', 26],
    ['thaw_pump', 'pump_meds', 'medicine', 2],
    ['wind_signal', 'signal_supplies', 'grenade', 2],
  ] as const)('collects %s/%s once without a key, including after reload', (zone, id, item, count) => {
    const { w, at, tick, reload } = setup();
    at(zone, id);
    expect(w.getActiveInteractPrompt()?.sublabel).not.toContain('[E]');
    tick();
    expect(w.inventory.getCount(item)).toBe(count);
    expect(w.getRuntime().lootedNodes[id]).toBe(true);
    expect(w.tryInteract()).toBe(false);
    reload();
    tick(10);
    expect(w.inventory.getCount(item)).toBe(count);
  });

  it('keeps only the unclaimed part of an overflowing stack and does not repeat notifications', () => {
    const { w, at, tick, reload } = setup();
    const node = at('white_yard', 'yard_tools');
    w.inventory.slots.fill({ id: 'protective_vest', count: 1 });
    w.inventory.slots[0] = { id: 'ammo_9mm', count: 87 };
    tick();
    expect(w.inventory.getCount('ammo_9mm')).toBe(90);
    expect(w.getRuntime().lootedNodes[node.id]).toBeFalsy();
    w.drainEvents();
    tick(150);
    expect(w.drainEvents().filter(e => e.type === 'toast' || e.type === 'sfx')).toEqual([]);
    expect(w.getActiveInteractPrompt()?.sublabel).toBe('背包空间不足');
    reload();
    w.inventory.slots[1] = w.inventory.slots[2] = null;
    tick(10);
    expect(w.inventory.getCount('ammo_9mm')).toBe(113);
    expect(w.inventory.getCount('medicine')).toBe(1);
    expect(w.getRuntime().lootedNodes[node.id]).toBe(true);
    expect(node.guaranteedItems?.[0].count).toBe(26);
  });

  it('freezes both random rolls at first contact, even with no free slot', () => {
    const { w, at, tick, reload } = setup();
    at('frost_forest', 'forest_crate_1');
    w.inventory.slots.fill({ id: 'protective_vest', count: 1 });
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    tick();
    random.mockReturnValue(0.99);
    tick(20);
    reload();
    w.inventory.slots[0] = null;
    tick(20);
    expect(w.inventory.getCount('material')).toBe(4);
    expect(w.inventory.getCount('medicine')).toBe(0);
    expect(w.getRuntime().drops).toHaveLength(0);
  });

  it('does not reach a platform from below or across the depth lane', () => {
    const { w, at, tick } = setup();
    const node = at('white_yard', 'yard_tools');
    w.enterZoneImmediate('white_yard', node.x, node.z, 0);
    tick();
    w.enterZoneImmediate('white_yard', node.x, 490, node.alt);
    tick();
    expect(w.inventory.getCount('medicine')).toBe(0);
    at('white_yard', node.id);
    tick();
    expect(w.inventory.getCount('medicine')).toBe(1);
  });

  it.each([
    ['white_yard', 'wl_tag_yard'], ['white_yard', 'yard_spare'],
    ['village_house', 'house_safe'], ['underground_bunker', 'bunker_vault_safe'],
  ])('leaves %s/%s to explicit interaction even with a crowbar equipped', (zone, id) => {
    const { w, at, tick } = setup();
    at(zone, id);
    w.player.weaponSlot = 4;
    tick(5);
    expect(w.getRuntime().lootedNodes[id]).toBeFalsy();
    expect(w.getActiveInteractPrompt()?.id).toBe(id);
    expect(w.inventory.slots.every(slot => !slot)).toBe(true);
    expect(w.drainEvents().some(e => e.type === 'passcode_prompt' || e.type === 'lore_open')).toBe(false);
  });

  it('prioritizes reading over a nearby cache before and after collection', () => {
    const { w, at, tick } = setup();
    const crate = at('white_yard', 'yard_tools');
    const zone = w.getZone();
    const note = { ...crate, id: 'note', kind: 'lore' as const, loreText: '值班记录' };
    vi.spyOn(w, 'getZone').mockReturnValue({ ...zone, lootNodes: [crate, note] });
    expect(w.getActiveInteractPrompt()?.id).toBe('note');
    tick();
    expect(w.inventory.getCount('medicine')).toBe(1);
    expect(w.getActiveInteractPrompt()?.id).toBe('note');
    expect(w.tryInteract()).toBe(true);
    expect(w.drainEvents().filter(e => e.type === 'lore_open')).toHaveLength(1);
  });

  it('does not claim an ordinary-looking crate carrying a quest item', () => {
    const { w, at, tick } = setup();
    const crate = at('white_yard', 'yard_tools');
    const story = { ...crate, guaranteedItems: [{ id: 'rhodes_blackbox', count: 1 }] };
    vi.spyOn(w, 'getZone').mockReturnValue({ ...w.getZone(), lootNodes: [story] });
    tick(10);
    expect(w.inventory.getCount('rhodes_blackbox')).toBe(0);
    expect(w.getRuntime().lootedNodes[crate.id]).toBeFalsy();
  });

  it('respects already claimed nodes in a version 2 save with no remainder fields', () => {
    const { w, at, tick } = setup();
    at('white_yard', 'yard_tools');
    tick();
    const save = w.captureSave();
    delete save.pendingLoot;
    delete save.activeSupply;
    delete save.supplyDropTimer;
    delete save.groundDrops;
    expect(w.saveManager.save(1, save)).toBe(true);
    expect(w.loadFromSlot(1)).toBe(true);
    tick(2);
    expect(w.inventory.getCount('ammo_9mm')).toBe(26);
    expect(w.getRuntime().drops).toHaveLength(0);
  });

  it('does not collect a ground beacon from a platform, and still expires it away from the player', () => {
    const { w, at, tick } = setup();
    const node = at('white_yard', 'yard_tools');
    w.supplyDrop = { x: node.x, z: node.z!, y: node.z!, zoneId: w.currentZoneId,
      active: true, looted: false, timeRemaining: 0.1 };
    tick(10);
    expect(w.supplyDrop).toMatchObject({ active: false, looted: false });
    expect(w.inventory.getCount('material')).toBe(0);
  });

  it('keeps a partial airdrop on site through full inventory and reload', () => {
    const { w, tick, reload } = setup();
    const { x, z } = w.player;
    w.supplyDrop = { x, z, y: z, zoneId: w.currentZoneId, active: true, looted: false, timeRemaining: 1 };
    w.supplyDropTimer = 101;
    w.inventory.slots.fill({ id: 'protective_vest', count: 1 });
    w.inventory.slots[0] = { id: 'material', count: 48 };
    tick(90);
    expect(w.supplyDrop.active).toBe(true);
    expect(w.inventory.getCount('material')).toBe(50);
    expect(w.drainEvents().filter(e => String(e.payload?.text).includes('已回收空投'))).toHaveLength(1);
    reload();
    expect(w.supplyDropTimer).toBe(101);
    w.inventory.slots.fill(null, 1);
    tick(10);
    expect(w.supplyDrop).toMatchObject({ active: false, looted: true });
    expect(w.inventory.getCount('material')).toBe(54);
    expect(w.inventory.getCount('ammo_9mm')).toBe(24);
    expect(w.inventory.getCount('medicine')).toBe(1);
    expect(w.inventory.getCount('grenade')).toBe(1);
    reload();
    tick();
    expect(w.supplyDrop.active).toBe(false);
    expect(w.inventory.getCount('material')).toBe(54);
  });

  it('retains loose drops once when blocked near expiry, then removes the collected remainder', () => {
    const { w, tick, reload } = setup();
    const { x, z } = w.player;
    w.getRuntime().drops.push({ uid: 'test', x, z, y: z, alt: 0, vAlt: 0, bobPhase: 0,
      age: CONFIG.DROP_LIFETIME - 0.01, itemId: 'medicine', count: 3 });
    w.inventory.slots.fill({ id: 'protective_vest', count: 1 });
    w.inventory.slots[0] = { id: 'medicine', count: 7 };
    tick(5);
    expect(w.getRuntime().drops.map(d => d.count)).toEqual([2]);
    reload();
    w.inventory.slots[1] = null;
    tick(2);
    expect(w.inventory.getCount('medicine')).toBe(10);
    expect(w.getRuntime().drops).toEqual([]);
  });
});
