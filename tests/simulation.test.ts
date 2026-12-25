import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/data/config';
import { MemoryStorage } from '../src/core/save';
import { GameWorld, type InputSnapshot } from '../src/core/world';

function emptyInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    moveX: 0,
    downHeld: false,
    sprintHeld: false,
    sprintJustPressed: false,
    jumpJustPressed: false,
    leftClickJustPressed: false,
    leftHeld: false,
    rightClickJustPressed: false,
    aimDeltaX: 0,
    aimDeltaY: 0,
    reloadJustPressed: false,
    grenadeJustPressed: false,
    interactJustPressed: false,
    healJustPressed: false,
    flashlightJustPressed: false,
    weaponSlotJustPressed: null,
    ...overrides,
  };
}

describe('Frostleaf Survival Core Simulation', () => {
  it('supports smooth walk, sprint, RUN_JUMP momentum, and one-way platforms', () => {
    const world = new GameWorld(new MemoryStorage());
    // Sprint right
    for (let i = 0; i < 30; i++) {
      world.step(1 / 60, emptyInput({ moveX: 1, sprintHeld: true }));
    }
    expect(world.player.locomotion).toBe('RUN');
    expect(world.player.vx).toBeGreaterThan(CONFIG.WALK_SPEED * 1.5);

    // Jump while sprinting -> RUN_JUMP
    world.step(1 / 60, emptyInput({ moveX: 1, sprintHeld: true, jumpJustPressed: true }));
    expect(world.player.locomotion).toBe('RUN_JUMP');
    expect(world.player.onGround).toBe(false);

    // Land back on ground without landing stagger hold
    for (let i = 0; i < 60; i++) {
      world.step(1 / 60, emptyInput({ moveX: 1, sprintHeld: true }));
    }
    expect(world.player.onGround).toBe(true);
    expect(world.player.movementHoldTimer).toBe(0);
  });

  it('enforces ranged aim-first rule, spread shrink, cross-body flip, and reload cancel safety', () => {
    const world = new GameWorld(new MemoryStorage());
    // Switch to pistol (slot 2)
    world.step(1 / 60, emptyInput({ weaponSlotJustPressed: 2 }));
    const initialMag = world.player.mags.pistol;
    expect(world.player.aiming).toBe(false);

    // First left-click enters aim WITHOUT firing a shot
    world.step(1 / 60, emptyInput({ leftClickJustPressed: true, leftHeld: true }));
    expect(world.player.aiming).toBe(true);
    expect(world.player.mags.pistol).toBe(initialMag);

    // Aiming shrinks crosshair spread and flips facing when mouse crosses player centerline
    const initialSpread = world.player.crosshairSpread;
    world.step(0.2, emptyInput({ aimDeltaX: -220 }));
    expect(world.player.crosshairSpread).toBeLessThan(initialSpread);
    expect(world.player.facing).toBe(-1);

    // Second left-click fires one shot
    world.step(1 / 60, emptyInput({ leftClickJustPressed: true, leftHeld: true }));
    expect(world.player.mags.pistol).toBe(initialMag - 1);
    expect(world.projectiles.length).toBe(1);

    // Reloading then switching weapon cancels reload WITHOUT losing reserve ammo
    const reserveBefore = world.inventory.getCount('ammo_45');
    world.step(1 / 60, emptyInput({ reloadJustPressed: true }));
    expect(world.player.reloading).toBe(true);
    world.step(1 / 60, emptyInput({ weaponSlotJustPressed: 1 }));
    expect(world.player.reloading).toBe(false);
    expect(world.inventory.getCount('ammo_45')).toBe(reserveBefore);
  });

  it('maintains atomic inventory transactions and armor DR cap', () => {
    const world = new GameWorld(new MemoryStorage());
    // Consume all starter materials so crafting must fail cleanly without negative counts
    world.inventory.consumeItem('material', world.inventory.getCount('material'));
    expect(world.craftRecipe('craft_medicine')).toBe(false);
    expect(world.inventory.getCount('material')).toBe(0);

    // Fill all 16 slots so buying a vest must fail atomically without deducting material
    world.inventory.addItem('material', 10);
    for (let i = 0; i < CONFIG.INVENTORY_SIZE; i++) {
      if (!world.inventory.slots[i]) world.inventory.slots[i] = { id: 'protective_vest', count: 1 };
    }
    expect(world.buyOffer('buy_vest')).toBe(false);
    expect(world.inventory.getCount('material')).toBe(10);

    // Equip 4 vests -> DR capped at 65%
    for (let i = 0; i < 4; i++) {
      const idx = world.inventory.slots.findIndex((s) => s?.id === 'protective_vest');
      expect(world.inventory.equipArmorFromSlot(idx)).toBe(true);
    }
    expect(world.inventory.getArmorReduction()).toBeCloseTo(CONFIG.ARMOR_REDUCTION_CAP, 4);
  });

  it('supports crowbar loose floorboards, passcode safes, and door-breach pursuit', () => {
    const world = new GameWorld(new MemoryStorage());
    // Teleport to base_roof where a loose floorboard requires Crowbar [4]
    world.enterZoneImmediate('base_roof', 965, 392);
    world.player.weaponSlot = 1; // Axe equipped -> rejected
    expect(world.tryInteract()).toBe(false);
    world.player.weaponSlot = 4; // Crowbar equipped -> succeeds!
    expect(world.tryInteract()).toBe(true);
    expect(world.getRuntime('base_roof').lootedNodes['roof_floorboard']).toBe(true);

    // Teleport to village_house safe -> wrong code fails, 0417 succeeds
    world.enterZoneImmediate('village_house', 1230, 432);
    expect(world.tryUnlockSafe('house_safe', '9999')).toBe(false);
    expect(world.tryUnlockSafe('house_safe', '0417')).toBe(true);
    expect(world.inventory.getCount('protective_vest')).toBeGreaterThanOrEqual(1);

    // Door-breach pursuit: monster chasing player outside triggers breach inside!
    world.enterZoneImmediate('ruined_village', 1140);
    const chaser = world.getRuntime('ruined_village').monsters[0];
    chaser.x = 1220;
    chaser.state = 'chase';
    chaser.neutral = false;
    world.beginTransition('village_house', 185);
    expect(world.pendingBreaches.length).toBe(1);
    // Complete fade transition into village_house
    for (let i = 0; i < 60; i++) world.step(1 / 30, emptyInput());
    expect(world.currentZoneId).toBe('village_house');
    const beforeCount = world.getRuntime('village_house').monsters.length;
    // Wait out breach timer (5.5s)
    for (let i = 0; i < 200; i++) world.step(1 / 30, emptyInput());
    expect(world.pendingBreaches.length).toBe(0);
    const sounds = world.drainEvents().filter(e => e.type === 'sfx').map(e => e.payload?.name);
    expect(sounds).toContain('breach_bang');
    expect(sounds.filter(n => n === 'breach_break')).toHaveLength(1);
    expect(world.getRuntime('village_house').monsters.length).toBeGreaterThan(beforeCount);
  });

  it('plays grenade impacts before detonation without repeated ground chatter', () => {
    const world = new GameWorld(new MemoryStorage());
    expect(world.throwGrenade()).toBe(true);
    for (let i = 0; i < 120; i++) world.step(1 / 60, emptyInput());
    const sounds = world.drainEvents().filter(e => e.type === 'sfx').map(e => e.payload?.name);
    const bounces = sounds.filter(n => n === 'grenade_bounce');
    expect(bounces.length).toBeGreaterThan(0);
    expect(bounces.length).toBeLessThanOrEqual(3);
    expect(sounds.indexOf('explosion')).toBeGreaterThan(sounds.lastIndexOf('grenade_bounce'));
  });

  it('persists full state cleanly across 18-slot Save/Load round-trip', () => {
    const storage = new MemoryStorage();
    const w1 = new GameWorld(storage);
    w1.enterZoneImmediate('frost_forest', 880);
    w1.grantXp(120); // Level up to Lv.2
    w1.discoveredCodes['base_2f_lore'] = '0417';
    expect(w1.saveToSlot(5)).toBe(true);

    const w2 = new GameWorld(storage);
    expect(w2.loadFromSlot(5)).toBe(true);
    expect(w2.currentZoneId).toBe('frost_forest');
    expect(w2.player.level).toBe(2);
    expect(w2.discoveredCodes['base_2f_lore']).toBe('0417');
    expect(w2.saveManager.listSlots()[4].empty).toBe(false);
  });

  it('advances outdoor clock by 1 in-game minute per 10 real seconds and pauses indoors', () => {
    const world = new GameWorld(new MemoryStorage());
    world.dayNightCycle = 0.25; // exact 12:00
    expect(world.getClockString()).toBe('12:00');
    // Step 10 real seconds outdoors (200 steps of 0.05s)
    for (let i = 0; i < 200; i++) world.step(0.05, emptyInput());
    expect(world.getClockString()).toBe('12:01');

    // Step 10 real seconds indoors -> clock must remain paused at 12:01
    world.enterZoneImmediate('base_1f', 300);
    for (let i = 0; i < 200; i++) world.step(0.05, emptyInput());
    expect(world.getClockString()).toBe('12:01');
  });

  it('cycles weapons cleanly via mouse wheel and emits action SFX cues', () => {
    const world = new GameWorld(new MemoryStorage());
    expect(world.player.weaponSlot).toBe(1);
    world.drainEvents();

    // Scroll down -> slot 2 (pistol)
    world.step(1 / 60, emptyInput({ weaponWheelDelta: 1 }));
    expect(world.player.weaponSlot).toBe(2);
    const events1 = world.drainEvents();
    expect(events1.some((e) => e.type === 'weapon_switched')).toBe(true);
    expect(events1.some((e) => e.type === 'sfx' && e.payload?.name === 'weapon_switch')).toBe(true);

    // Scroll up twice -> slot 1 -> wraps to slot 4 (crowbar)
    world.step(1 / 60, emptyInput({ weaponWheelDelta: -1 }));
    world.step(1 / 60, emptyInput({ weaponWheelDelta: -1 }));
    expect(world.player.weaponSlot).toBe(4);

    // Jump & flashlight emit distinct action SFX
    world.drainEvents();
    world.step(1 / 60, emptyInput({ jumpJustPressed: true, flashlightJustPressed: true }));
    const events2 = world.drainEvents();
    expect(events2.some((e) => e.type === 'sfx' && e.payload?.name === 'jump')).toBe(true);
    expect(events2.some((e) => e.type === 'sfx' && e.payload?.name === 'flashlight_click')).toBe(true);
  });
});
