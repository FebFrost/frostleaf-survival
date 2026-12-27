import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld, type InputSnapshot } from '../src/core/world';
import { RADIO, RAIL_MAPS, VALVES } from '../src/core/whiteLine';

const idle: InputSnapshot = {
  moveX: 0, moveZ: 0, downHeld: false, sprintHeld: false, sprintJustPressed: false,
  jumpJustPressed: false, leftClickJustPressed: false, leftHeld: false, rightClickJustPressed: false,
  aimDeltaX: 0, aimDeltaY: 0, reloadJustPressed: false, grenadeJustPressed: false,
  interactJustPressed: false, healJustPressed: false, flashlightJustPressed: false, weaponSlotJustPressed: null,
};
const fresh = () => new GameWorld(new MemoryStorage());
function at(w: GameWorld, zone: string, id: string) {
  const z = w.getZone(zone);
  const obj = [...z.stations, ...z.lootNodes, ...z.exits].find(o => o.id === id)!;
  w.enterZoneImmediate(zone, obj.x, obj.z, obj.alt);
  expect(w.getActiveInteractPrompt()?.id).toBe(id);
}
function ready(w = fresh()) {
  for (const id of ['wl_tickets', 'wl_sheet', ...VALVES]) {
    at(w, VALVES.includes(id) ? 'thaw_pump' : 'white_yard', id);
    expect(w.tryInteract()).toBe(true);
  }
  at(w, 'wind_signal', RADIO.id);
  expect(w.rail.step).toBe(5);
  return w;
}
function reload(w: GameWorld) {
  expect(w.saveToSlot(1)).toBe(true);
  expect(w.loadFromSlot(1)).toBe(true);
}
function tick(w: GameWorld, frames: number) {
  for (let i = 0; i < frames; i++) w.step(1 / 60, idle);
}
const tags = ['wl_tag_yard', 'wl_tag_pump', 'wl_tag_signal'];
function readTag(w: GameWorld, index: number) {
  at(w, RAIL_MAPS[index], tags[index]);
  w.tryInteract();
  w.tryInteract();
}

describe('白线末班车', () => {
  it('requires the ticket and sheet, rejects premature orders and repeated valves across saves', () => {
    const w = fresh();
    expect(w.acceptQuest('white_heat')).toBe(false);
    expect(w.acceptQuest('white_signal')).toBe(false);
    for (const [zone, id] of [['wind_signal', RADIO.id], ['thaw_pump', VALVES[0]], ['white_yard', 'wl_sheet']]) {
      at(w, zone, id);
      expect(w.tryInteract()).toBe(false);
      expect(w.rail.radio('start')).toBe(false);
    }
    for (const [zone, id, step] of [
      ['white_yard', 'wl_tickets', 1], ['white_yard', 'wl_sheet', 2],
      ['thaw_pump', 'wl_return', 2], ['thaw_pump', 'wl_vent', 3], ['thaw_pump', 'wl_supply', 3],
      ['thaw_pump', 'wl_return', 4], ['thaw_pump', 'wl_vent', 4], ['thaw_pump', 'wl_supply', 5],
    ] as const) {
      at(w, zone, id);
      w.tryInteract();
      reload(w);
      w.tryInteract();
      expect(w.rail.step).toBe(step);
    }
    expect(w.rail.radio('start')).toBe(false);
    expect(w.quests.white_signal.status).toBe('active');
  });

  it.each([0, 1, 2, 3])('counts %i distinct badges, freezes the timer and reports only confirmed records', n => {
    const w = fresh();
    for (let i = 0; i < n; i++) {
      readTag(w, i);
      reload(w);
      w.tryInteract();
    }
    ready(w);
    expect(w.rail.radio('start')).toBe(true);
    expect(w.rail.hold?.duration).toBe(22 - n * 2);
    w.rail.update(22 - n * 2);
    expect(w.rail.radio('carriage')).toBe(true);
    w.inventory.addItem('rhodes_blackbox', 1);
    expect(w.submitOrClaimQuest('main_blackbox')).toBe(true);
    const reply = w.drainEvents().find(e => String(e.payload?.text).startsWith('前哨回电'));
    expect(reply?.payload?.text).toContain(['还没核对', '1 个工号', '2 个工号', '三人的工号'][n]);
    for (let i = n; i < 3; i++) readTag(w, i);
    expect(w.quests.white_roll.count).toBe(3);
    expect(w.submitOrClaimQuest('white_roll')).toBe(true);
    reload(w);
    expect(w.submitOrClaimQuest('white_roll')).toBe(false);
    expect(w.inventory.getCount('protective_vest')).toBe(1);
  });

  it('pauses outside the ellipse, never stacks waves, and emits two captioned knocks', () => {
    const w = ready();
    expect(w.rail.radio('start')).toBe(true);
    expect(w.rail.radio('start')).toBe(false);
    expect(w.getActiveInteractPrompt()).toBeNull();
    w.rail.update(1);
    w.player.x += 226;
    w.rail.update(30);
    expect(w.rail.hold?.elapsed).toBe(1);
    w.player.x = RADIO.x;
    w.rail.update(20);
    expect(w.getRuntime().monsters.filter(m => m.signalWave).map(m => m.kind)).toEqual(['clacker', 'wisp', 'hound']);
    for (const dt of [0.5, 0.5]) {
      w.rail.update(dt);
      const events = w.drainEvents();
      expect(events.filter(e => e.payload?.name === 'breach_bang')).toHaveLength(1);
      expect(events.some(e => String(e.payload?.text).includes('咚'))).toBe(true);
    }
    expect(w.rail.step).toBe(6);
    expect(w.getRuntime().monsters.some(m => m.signalWave)).toBe(false);
    expect(w.rail.radio('start')).toBe(false);
  });

  it('does not award wave kills, drops, XP or pursuit breaches on aborted attempts', () => {
    const w = ready();
    w.getRuntime().monsters = [];
    w.rail.radio('start');
    w.rail.update(7);
    const [crab, moth] = w.getRuntime().monsters;
    Object.assign(crab, { hp: 1, x: RADIO.x, z: RADIO.z });
    w.step(1 / 60, { ...idle, leftClickJustPressed: true });
    expect(crab.state).toBe('dead');
    expect(w.player.xp).toBe(0);
    expect(w.killCounts.clacker ?? 0).toBe(0);
    expect(w.getRuntime().drops).toHaveLength(0);
    Object.assign(moth, { state: 'chase', x: RADIO.x, z: RADIO.z, alt: 0 });
    w.beginTransition('thaw_pump', 1612, 575);
    expect(w.pendingBreaches).toHaveLength(0);
    tick(w, 40);
    expect(w.rail.hold).toBeNull();
    expect(w.getRuntime('wind_signal').monsters).toHaveLength(0);
    at(w, 'wind_signal', RADIO.id);
    expect(w.rail.radio('start')).toBe(true);
  });

  it('restarts after load, death and an evacuation save without losing prerequisites', () => {
    const w = ready();
    w.rail.radio('start');
    w.rail.update(15);
    reload(w);
    expect(w.rail.hold).toBeNull();
    expect(w.getRuntime().monsters.some(m => m.signalWave)).toBe(false);
    expect(w.rail.radio('start')).toBe(true);
    expect(w.rail.hold?.elapsed).toBe(0);
    w.player.hp = 1;
    for (let i = 0; i < 1200 && !w.player.dead; i++) w.step(1 / 60, idle);
    expect(w.player.dead).toBe(true);
    expect(w.rail.hold).toBeNull();
    expect(w.saveToSlot(2)).toBe(true);
    tick(w, 120);
    expect(w.currentZoneId).toBe('base_exterior');
    expect(w.loadFromSlot(2)).toBe(true);
    expect(w.player.hp).toBe(w.player.maxHp);
    expect(w.currentZoneId).toBe('base_exterior');
    at(w, 'wind_signal', RADIO.id);
    expect(w.rail.radio('start')).toBe(true);
  });

  it.each(['carriage', 'shelters'] as const)('locks %s, returns and pays exactly once after making space', route => {
    const w = ready();
    expect(w.rail.radio(route)).toBe(false);
    w.rail.radio('start');
    w.rail.update(22);
    reload(w);
    expect(w.rail.radio('return')).toBe(false);
    expect(w.rail.radio(route)).toBe(true);
    reload(w);
    expect(w.rail.radio('shelters')).toBe(false);
    expect(w.rail.radio('carriage')).toBe(false);
    expect(w.rail.radio('return')).toBe(true);
    tick(w, 40);
    expect(w.currentZoneId).toBe('base_exterior');
    at(w, 'base_exterior', 'to_base_1f');
    w.tryInteract();
    tick(w, 40);
    expect(w.currentZoneId).toBe('base_1f');
    w.inventory.slots.fill({ id: 'protective_vest', count: 1 });
    const xp = w.player.xp;
    expect(w.submitOrClaimQuest('white_signal')).toBe(false);
    expect(w.player.xp).toBe(xp);
    expect(w.quests.white_signal.status).toBe('done');
    w.inventory.slots.fill(null);
    for (const id of ['white_manifest', 'white_heat', 'white_signal']) {
      expect(w.submitOrClaimQuest(id)).toBe(true);
      reload(w);
      expect(w.submitOrClaimQuest(id)).toBe(false);
    }
    expect(w.inventory.getCount('ammo_9mm')).toBe(30);
    expect(w.inventory.getCount('grenade')).toBe(2);
    expect(w.inventory.getCount('medicine')).toBe(route === 'carriage' ? 3 : 0);
    expect(w.inventory.getCount('material')).toBe(route === 'shelters' ? 12 : 0);
    expect(w.rail.route).toBe(route);
  });

  it('loads a pre-rail v2 slot without losing progress or inheriting another route', () => {
    const w = fresh();
    const old = w.captureSave();
    for (const zone of RAIL_MAPS) delete old.zones[zone];
    for (const id in old.quests) if (id.startsWith('white_')) delete old.quests[id];
    old.player.hp = 55;
    w.saveManager.save(2, old);
    ready(w);
    w.rail.radio('start');
    w.rail.update(22);
    w.rail.radio('shelters');
    expect(w.loadFromSlot(2)).toBe(true);
    expect(w.player.hp).toBe(55);
    expect(w.rail.route).toBeUndefined();
    expect(w.rail.step).toBe(0);
    ready(w);
  });

  it('uses all six links with actual exit prompts and fades', () => {
    const w = fresh();
    const links = ['desolate_highway', ...RAIL_MAPS].flatMap(zone =>
      w.getZone(zone).exits.filter(ex => RAIL_MAPS.includes(ex.targetZone) || ex.id === 'yard_to_highway')
        .map(ex => ({ zone, ex })));
    expect(links).toHaveLength(6);
    for (const { zone, ex } of links) {
      at(w, zone, ex.id);
      expect(w.tryInteract()).toBe(true);
      tick(w, 40);
      expect(w.currentZoneId).toBe(ex.targetZone);
      expect(w.transitionState).toBe('none');
      expect(w.player.x).toBe(ex.targetX);
      expect(w.player.z).toBe(ex.targetZ);
    }
  });

  it.each([20, 60, 120])('jumps from the ground to every platform and tag at %i Hz', fps => {
    for (const [i, zone] of RAIL_MAPS.entries()) {
      const w = fresh();
      const z = w.getZone(zone);
      for (const plat of z.platforms.filter(p => p.height < 120)) {
        const upper = z.platforms.find(p => p.height > 120 && p.x > plat.x && p.x - plat.x < 300);
        const x = upper ? plat.x + plat.width - 42 : plat.x + plat.width / 2;
        w.enterZoneImmediate(zone, x, (plat.zMin + plat.zMax) / 2);
        w.getRuntime().monsters = [];
        for (let f = 0; f < fps; f++) w.step(1 / fps, { ...idle, jumpJustPressed: f === 0 });
        expect(w.player.alt, zone).toBe(plat.height);
        if (!upper) continue;
        for (let f = 0; f < fps; f++) {
          w.step(1 / fps, { ...idle, moveX: 1, sprintHeld: true, jumpJustPressed: f === 0 });
          if (w.player.onGround) break;
        }
        expect(w.player.alt, zone).toBe(upper.height);
        expect(w.getActiveInteractPrompt()?.id).toBe(tags[i]);
      }
    }
  });

  it.each([
    ['white_yard', 'yard_tools', { ammo_9mm: 26, medicine: 1 }],
    ['white_yard', 'yard_spare', { grenade: 1, material: 3 }],
    ['thaw_pump', 'pump_meds', { medicine: 2, ammo_45: 16 }],
    ['wind_signal', 'signal_supplies', { ammo_9mm: 36, grenade: 2, medicine: 2 }],
  ] as const)('delivers %s/%s in full once, with retry on overflow', (zone, id, items) => {
    const w = fresh();
    at(w, zone, id);
    if (id === 'yard_spare') {
      expect(w.tryInteract()).toBe(false);
      w.player.weaponSlot = 4;
    }
    w.inventory.slots.fill({ id: 'protective_vest', count: 1 });
    w.inventory.slots[0] = null;
    expect(w.tryInteract()).toBe(false);
    expect(w.inventory.slots[0]).toBeNull();
    w.inventory.slots.fill(null);
    expect(w.tryInteract()).toBe(true);
    reload(w);
    expect(w.tryInteract()).toBe(false);
    for (const [item, count] of Object.entries(items)) expect(w.inventory.getCount(item)).toBe(count);
  });
});

describe('survivor gifts in v2 slots', () => {
  it('persists independent NPC gifts across respawns and map changes, retaining hostile spawns', () => {
    const w = fresh();
    const talk = (zone: string) => {
      const spawn = w.getZone(zone).initialSpawns.find(s => s.neutral)!;
      w.enterZoneImmediate(zone, spawn.x, spawn.z);
      expect(w.getActiveInteractPrompt()?.kind).toBe('npc');
      expect(w.tryInteract()).toBe(true);
    };
    for (let i = 0; i < 3; i++) {
      talk('base_exterior');
      expect(w.inventory.getCount('material')).toBe(8);
      expect(w.inventory.getCount('ammo_9mm')).toBe(57);
      reload(w);
    }
    talk('frost_forest');
    reload(w);
    expect(w.getRuntime().monsters.some(m => !m.neutral)).toBe(true);
    talk('base_exterior');
    talk('frost_forest');
    expect(w.inventory.getCount('material')).toBe(11);
    expect(w.inventory.getCount('ammo_9mm')).toBe(69);
    w.resetNewGame();
    talk('base_exterior');
    expect(w.inventory.getCount('material')).toBe(8);
  });

  it('rejects partial delivery, leaving the entire gift for retry after loading', () => {
    const w = fresh();
    w.enterZoneImmediate('base_exterior', 1035, 584);
    w.inventory.slots.fill({ id: 'protective_vest', count: 1 });
    w.inventory.slots[0] = { id: 'material', count: 5 };
    expect(w.tryInteract()).toBe(true);
    expect(w.inventory.getCount('material')).toBe(5);
    expect(w.inventory.getCount('ammo_9mm')).toBe(0);
    reload(w);
    w.inventory.slots[1] = null;
    w.tryInteract();
    reload(w);
    w.tryInteract();
    expect(w.inventory.getCount('material')).toBe(8);
    expect(w.inventory.getCount('ammo_9mm')).toBe(12);
  });
});
