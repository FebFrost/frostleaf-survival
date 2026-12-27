import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/data/config';
import { MemoryStorage } from '../src/core/save';
import { createMonster } from '../src/core/monster';
import { GameWorld, type InputSnapshot } from '../src/core/world';

function emptyInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    moveX: 0,
    moveZ: 0,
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
  it.each([20, 30, 60, 120])('lands on reachable platforms at %i Hz and drops through on command', (fps) => {
    const world = new GameWorld(new MemoryStorage());
    for (const [zone, x, z, height, sprint] of [
      ['base_exterior', 530, 538, 84, false],
      ['desolate_highway', 920, 512, 106, true],
      ['abandoned_hospital', 1140, 560, 112, true],
    ] as const) {
      world.enterZoneImmediate(zone, x, z);
      world.getRuntime().monsters = [];
      world.step(1 / fps, emptyInput({ jumpJustPressed: true, sprintHeld: sprint, moveX: 1 }));
      for (let i = 1; i < fps; i++) world.step(1 / fps, emptyInput());
      expect(world.player.alt, zone).toBe(height);
      world.step(1 / fps, emptyInput({ jumpJustPressed: true, downHeld: true }));
      for (let i = 1; i < fps; i++) world.step(1 / fps, emptyInput());
      expect(world.player.alt).toBe(0);
    }
  });

  it.each([20, 60, 120])('reaches upper loot platforms from their lower neighbors at %i Hz', (fps) => {
    for (const [zone, x, z, alt, direction, target] of [
      ['underground_bunker', 1440, 560, 92, -1, 136],
      ['desolate_highway', 1790, 592, 68, 1, 146],
      ['village_house', 590, 556, 84, 1, 152],
    ] as const) {
      const world = new GameWorld(new MemoryStorage());
      world.enterZoneImmediate(zone, x, z, alt);
      world.getRuntime().monsters = [];
      world.player.vx = direction * CONFIG.RUN_SPEED;
      for (let i = 0; i < fps; i++) {
        world.step(1 / fps, emptyInput({
          jumpJustPressed: i === 0, sprintHeld: true, moveX: direction,
          moveZ: zone === 'desolate_highway' && i < fps / 2 ? -1 : 0,
        }));
        if (world.player.onGround) break;
      }
      expect(world.player.alt, zone).toBe(target);
      expect(world.player.onGround).toBe(true);
    }
  });

  it('misses a platform when entering its footprint after descending below the surface', () => {
    const world = new GameWorld(new MemoryStorage());
    world.enterZoneImmediate('base_exterior', 442, 538, 85);
    Object.assign(world.player, { onGround: false, vAlt: -150, vx: CONFIG.RUN_SPEED });
    world.step(0.05, emptyInput({ moveX: 1, sprintHeld: true }));
    expect(world.player.x).toBeGreaterThan(450);
    expect(world.player.alt).toBeLessThan(84);
    expect(world.player.onGround).toBe(false);
  });

  it('does not pull a pursuer from beyond the altitude limit through a door', () => {
    const world = new GameWorld(new MemoryStorage());
    world.enterZoneImmediate('ruined_village', 1140, 520);
    const enemy = createMonster('hound', 1140, 520, 1, { alt: CONFIG.MONSTER_LOSE_ALT_RANGE + 1 });
    enemy.state = 'chase';
    world.getRuntime().monsters = [enemy];
    world.beginTransition('village_house', 185, 575);
    expect(world.pendingBreaches).toHaveLength(0);
    expect(enemy.state).toBe('chase');
  });

  it('supports smooth walk, sprint, RUN_JUMP momentum, and one-way platforms', () => {
    const world = new GameWorld(new MemoryStorage());
    // Use the empty lane behind the solid campfire.
    world.enterZoneImmediate('base_exterior', 680, 535);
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
    expect(world.player.alt).toBe(0);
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
    // Teleport onto base_roof elevated platform (x=965, z=542, alt=148) where loose floorboard requires Crowbar [4]
    world.enterZoneImmediate('base_roof', 965, 542, 148);
    world.player.weaponSlot = 1; // Axe equipped -> rejected
    expect(world.tryInteract()).toBe(false);
    world.player.weaponSlot = 4; // Crowbar equipped -> succeeds!
    expect(world.tryInteract()).toBe(true);
    expect(world.getRuntime('base_roof').lootedNodes['roof_floorboard']).toBe(true);

    // Teleport to village_house loft safe (x=1230, z=556, alt=152) -> wrong code fails, 0417 succeeds
    world.enterZoneImmediate('village_house', 1230, 556, 152);
    expect(world.tryUnlockSafe('house_safe', '9999')).toBe(false);
    expect(world.tryUnlockSafe('house_safe', '0417')).toBe(true);
    expect(world.inventory.getCount('protective_vest')).toBeGreaterThanOrEqual(1);

    // Door-breach pursuit: monster chasing player outside triggers breach inside!
    world.enterZoneImmediate('ruined_village', 1140, 520, 0);
    const chaser = world.getRuntime('ruined_village').monsters[0];
    chaser.x = 1220;
    chaser.z = 528;
    chaser.state = 'chase';
    chaser.neutral = false;
    world.beginTransition('village_house', 185, 575);
    expect(world.pendingBreaches.length).toBe(1);
    // Complete fade transition into village_house
    for (let i = 0; i < 60; i++) world.step(1 / 30, emptyInput());
    expect(world.currentZoneId).toBe('village_house');
    const beforeCount = world.getRuntime('village_house').monsters.length;
    // Wait out breach timer (5.5s)
    for (let i = 0; i < 200; i++) world.step(1 / 30, emptyInput());
    expect(world.pendingBreaches.length).toBe(0);
    const sounds = world.drainEvents().filter((e) => e.type === 'sfx').map((e) => e.payload?.name);
    expect(sounds).toContain('breach_bang');
    expect(sounds.filter((n) => n === 'breach_break')).toHaveLength(1);
    expect(world.getRuntime('village_house').monsters.length).toBeGreaterThan(beforeCount);
  });

  it('plays grenade impacts before detonation without repeated ground chatter', () => {
    const world = new GameWorld(new MemoryStorage());
    expect(world.throwGrenade()).toBe(true);
    for (let i = 0; i < 120; i++) world.step(1 / 60, emptyInput());
    const sounds = world.drainEvents().filter((e) => e.type === 'sfx').map((e) => e.payload?.name);
    const bounces = sounds.filter((n) => n === 'grenade_bounce');
    expect(bounces.length).toBeGreaterThan(0);
    expect(bounces.length).toBeLessThanOrEqual(3);
    expect(sounds.indexOf('explosion')).toBeGreaterThan(sounds.lastIndexOf('grenade_bounce'));
  });

  it('persists full 2.5D state cleanly across 18-slot Save/Load round-trip', () => {
    const storage = new MemoryStorage();
    const w1 = new GameWorld(storage);
    w1.enterZoneImmediate('frost_forest', 880, 612, 0);
    w1.grantXp(120); // Level up to Lv.2
    w1.discoveredCodes['base_2f_lore'] = '0417';
    expect(w1.saveToSlot(5)).toBe(true);

    const w2 = new GameWorld(storage);
    expect(w2.loadFromSlot(5)).toBe(true);
    expect(w2.currentZoneId).toBe('frost_forest');
    expect(w2.player.z).toBe(612);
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

  // ===== 2.5D Pseudo-3D Third-Axis (Z-Plane) Suite =====

  it('clamps W/S depth plane movement strictly to each zone custom zMin..zMax span', () => {
    const world = new GameWorld(new MemoryStorage());
    // Wide highway (span 192px)
    // Cross the full depth away from the SUV footprint.
    world.enterZoneImmediate('desolate_highway', 810, 560, 0);
    const hw = world.getZone();
    expect(hw.zMax - hw.zMin).toBeGreaterThanOrEqual(180);

    // Walk deeply into back lane (W / moveZ = -1)
    for (let i = 0; i < 120; i++) world.step(1 / 60, emptyInput({ moveZ: -1 }));
    expect(world.player.z).toBeCloseTo(hw.zMin, 1);

    // Walk forward to front curb (S / moveZ = +1)
    for (let i = 0; i < 160; i++) world.step(1 / 60, emptyInput({ moveZ: 1 }));
    expect(world.player.z).toBeCloseTo(hw.zMax, 1);

    // Narrow underground bunker (span 108px)
    world.enterZoneImmediate('underground_bunker', 400);
    const bk = world.getZone();
    expect(bk.zMax - bk.zMin).toBeLessThanOrEqual(116);
    for (let i = 0; i < 120; i++) world.step(1 / 60, emptyInput({ moveZ: -1 }));
    expect(world.player.z).toBeCloseTo(bk.zMin, 1);
  });

  it('enforces 3rd-axis Z-footprint on elevated 2.5D platforms (miss off-lane, land in-lane, walk off Z edge)', () => {
    const world = new GameWorld(new MemoryStorage());
    // base_exterior platform[0]: x=460..630, zMin=512..562, height=84
    const plat = world.getZone('base_exterior').platforms[0];
    const midX = plat.x + plat.width * 0.5;

    // 1. Jump in front of platform (z = 620 > plat.zMax) -> must NOT land on platform!
    world.enterZoneImmediate('base_exterior', midX, 620, 0);
    world.step(1 / 60, emptyInput({ jumpJustPressed: true }));
    for (let i = 0; i < 70; i++) world.step(1 / 60, emptyInput());
    expect(world.player.onGround).toBe(true);
    expect(world.player.alt).toBe(0);

    // 2. Jump inside platform Z footprint (z = 538 inside 512..562) -> MUST land at alt = plat.height!
    world.enterZoneImmediate('base_exterior', midX, 538, 0);
    world.step(1 / 60, emptyInput({ jumpJustPressed: true }));
    for (let i = 0; i < 70; i++) world.step(1 / 60, emptyInput());
    expect(world.player.onGround).toBe(true);
    expect(world.player.alt).toBe(plat.height);

    // 3. Walk forward past plat.zMax -> MUST walk off platform and fall cleanly back to alt = 0!
    for (let i = 0; i < 70; i++) world.step(1 / 60, emptyInput({ moveZ: 1 }));
    expect(world.player.z).toBeGreaterThan(plat.zMax);
    expect(world.player.alt).toBe(0);
    expect(world.player.onGround).toBe(true);
  });

  it('isolates melee and ranged hits along the 3rd (Z) depth axis', () => {
    const world = new GameWorld(new MemoryStorage());
    world.enterZoneImmediate('desolate_highway', 500, 620, 0);
    const rt = world.getRuntime();
    rt.monsters = [];

    // Place a zombie right in front on X (+55px), but far behind on Z (z = 500 -> |dz| = 120px)
    const farZ = createMonster('zombie', 555, 500, 1);
    rt.monsters.push(farZ);
    const hpBefore = farZ.hp;

    // Melee axe swing must MISS because |dz| = 120 > MELEE_Z_RANGE_AXE (38)
    world.player.facing = 1;
    world.player.weaponSlot = 1;
    world.step(1 / 60, emptyInput({ leftClickJustPressed: true }));
    expect(farZ.hp).toBe(hpBefore);

    // Now move Frostleaf to the same Z lane (z = 505 -> |dz| = 5) and swing again -> MUST HIT!
    world.player.z = 505;
    world.player.y = 505;
    world.player.attackCooldown = 0;
    world.step(1 / 60, emptyInput({ leftClickJustPressed: true }));
    expect(farZ.hp).toBeLessThan(hpBefore);

    // Ranged bullet Z-lane check: move Frostleaf back to z = 630, aim horizontally right, fire pistol -> must MISS zombie at z = 500
    const hpAfterAxe = farZ.hp;
    farZ.x = 660;
    farZ.z = 500;
    farZ.y = 500;
    world.player.x = 500;
    world.player.z = 630;
    world.player.y = 630;
    world.player.weaponSlot = 2;
    world.player.aiming = true;
    world.player.aimOffsetX = 160;
    world.player.aimOffsetY = 0;
    world.player.aimAngle = 0;
    world.player.attackCooldown = 0;
    world.step(1 / 60, emptyInput({ leftClickJustPressed: true }));
    for (let i = 0; i < 30; i++) world.step(1 / 60, emptyInput());
    expect(farZ.hp).toBe(hpAfterAxe);
  });

  it('enforces 3rd-axis Z proximity for world item pickups and loot crate interactions', () => {
    const world = new GameWorld(new MemoryStorage());
    world.enterZoneImmediate('desolate_highway', 500, 630, 0);
    const rt = world.getRuntime();
    rt.monsters = [];
    const matBefore = world.inventory.getCount('material');

    // Drop a material scrap at same X (500) but far back on Z (490 -> |dz| = 140)
    rt.drops.push({
      uid: 'test_drop_z',
      itemId: 'material',
      count: 3,
      x: 500,
      y: 490,
      z: 490,
      alt: 0,
      vAlt: 0,
      age: 0,
      bobPhase: 0,
    });
    world.step(1 / 60, emptyInput());
    // Must NOT pick up across depth lanes!
    expect(world.inventory.getCount('material')).toBe(matBefore);
    expect(rt.drops.length).toBe(1);

    // Move Frostleaf onto the same Z depth lane (z = 496) -> immediate pickup!
    world.player.z = 496;
    world.player.y = 496;
    world.step(1 / 60, emptyInput());
    expect(world.inventory.getCount('material')).toBe(matBefore + 3);
    expect(rt.drops.length).toBe(0);
  });

  it('switches monsters to idle when (x, z) closes in beneath an elevated platform and loses aggro beyond altitude cap', () => {
    const world = new GameWorld(new MemoryStorage());
    // village_house platforms: [0] low platform alt=84 (x=460..610, z=528..584), [1] high loft alt=152 (x=670..1350, z=528..586)
    world.enterZoneImmediate('village_house', 530, 556, 84);
    const rt = world.getRuntime();
    rt.monsters = [];

    // 1. Monster on ground (alt=0) close to player's (x, z) while player stands on alt=84 platform (56 < dAlt <= 120)
    const zmb = createMonster('zombie', 535, 558, 2);
    rt.monsters.push(zmb);
    world.step(1 / 60, emptyInput());
    expect(zmb.vx).toBe(0);
    expect(zmb.vz).toBe(0);
    expect(zmb.state).toBe('idle');

    // 2. Monster chasing player loses target once player's altitude exceeds MONSTER_LOSE_ALT_RANGE (e.g. 2F loft alt=152)
    zmb.state = 'chase';
    zmb.x = 760;
    zmb.z = 556;
    world.enterZoneImmediate('village_house', 780, 556, 152);
    // Keep same zombie instance to verify aggro loss
    rt.monsters = [zmb];
    for (let i = 0; i < 10; i++) world.step(1 / 60, emptyInput());
    expect(zmb.state).not.toBe('chase');
    expect(zmb.state).not.toBe('windup');
  });

  it('throttles hound bark SFX with cooldown & platform hysteresis instead of spamming under elevated platforms', () => {
    const world = new GameWorld(new MemoryStorage());
    // Player stands and paces on village_house low platform (alt=84, x=460..610, z=528..584)
    world.enterZoneImmediate('village_house', 520, 556, 84);
    const rt = world.getRuntime();
    rt.monsters = [];

    const hound = createMonster('hound', 480, 556, 1);
    rt.monsters.push(hound);
    world.drainEvents();

    // Simulate 3 full seconds (180 ticks) of player pacing back and forth on the platform above the hound
    let barkCount = 0;
    for (let i = 0; i < 180; i++) {
      const moveX = Math.floor(i / 20) % 2 === 0 ? 1 : -1;
      world.step(1 / 60, emptyInput({ moveX }));
      for (const ev of world.drainEvents()) {
        if (ev.type === 'sfx' && ev.payload?.name === 'monster_hound') {
          barkCount += 1;
        }
      }
    }

    // Previously oscillated idle<->chase and spammed 15+ barks/sec; now at most 1 alert bark in 3s!
    expect(barkCount).toBeGreaterThanOrEqual(1);
    expect(barkCount).toBeLessThanOrEqual(1);
  });
});
