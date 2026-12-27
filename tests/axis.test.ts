import { describe, expect, it } from 'vitest';
import { createMonster } from '../src/core/monster';
import { MemoryStorage } from '../src/core/save';
import { GameWorld, type InputSnapshot } from '../src/core/world';
import { CONFIG } from '../src/data/config';

const idle: InputSnapshot = {
  moveX: 0, moveZ: 0, downHeld: false, sprintHeld: false, sprintJustPressed: false,
  jumpJustPressed: false, leftClickJustPressed: false, leftHeld: false, rightClickJustPressed: false,
  aimDeltaX: 0, aimDeltaY: 0, reloadJustPressed: false, grenadeJustPressed: false,
  interactJustPressed: false, healJustPressed: false, flashlightJustPressed: false,
  weaponSlotJustPressed: null,
};

function shoot(x: number, z: number, alt: number, vz = 0) {
  const world = new GameWorld(new MemoryStorage());
  world.enterZoneImmediate('desolate_highway', 200, 550);
  const target = createMonster('zombie', x, z, 1, { alt });
  target.stunTimer = 1;
  world.getRuntime().monsters = [target];
  world.projectiles.push({
    // Use the open stretch west of the SUV so these isolate body hitboxes.
    uid: 'test', kind: 'bullet', fromPlayer: true, x: 300, z: 550, alt: 52, y: 498,
    vx: 920, vz, vAlt: 0, vy: vz, damage: 10, knockback: 0, life: 1, maxLife: 1, radius: 5,
  });
  return { world, target };
}

describe('3D collision and interaction regressions', () => {
  it('detects a bullet crossing an entire body in a 50 ms frame', () => {
    const { world, target } = shoot(323, 550 + CONFIG.BULLET_Z_TOLERANCE, 0);
    world.step(0.05, idle);
    expect(target.hp).toBe(target.maxHp - 10);
    expect(world.projectiles).toHaveLength(0);
  });

  it('hits the first body along the trajectory even when the farther one is listed first', () => {
    const { world, target } = shoot(360, 550, 0);
    const near = createMonster('zombie', 330, 550, 1);
    near.stunTimer = 1;
    world.getRuntime().monsters.push(near);
    world.step(0.05, idle);
    expect(near.hp).toBe(near.maxHp - 10);
    expect(target.hp).toBe(target.maxHp);
  });

  it('checks only the remaining flight time on the last frame', () => {
    const { world, target } = shoot(340, 550, 0);
    world.projectiles[0].life = 0.01;
    world.step(0.05, idle);
    expect(target.hp).toBe(target.maxHp);
    expect(world.projectiles).toHaveLength(0);
  });

  it.each([1, 4] as const)('enforces the depth and altitude boundaries for melee slot %i', slot => {
    const world = new GameWorld(new MemoryStorage());
    world.enterZoneImmediate('desolate_highway', 300, 550);
    world.player.weaponSlot = slot;
    world.player.facing = 1;
    const z = 550 + (slot === 1 ? CONFIG.MELEE_Z_RANGE_AXE : CONFIG.MELEE_Z_RANGE_CROWBAR);
    const targets = [
      createMonster('zombie', 350, z, 1, { alt: 64 }),
      createMonster('zombie', 350, z + 1, 1),
      createMonster('zombie', 350, z, 1, { alt: 65 }),
    ];
    world.getRuntime().monsters = targets;
    world.step(1 / 60, { ...idle, leftClickJustPressed: true });
    expect(targets.map(m => m.hp < m.maxHp)).toEqual([true, false, false]);
  });

  it.each([
    [346, 550, 100, 0],
    [346, 587, 0, 0],
    // Leaves the permitted Z lane before reaching the X hitbox.
    [346, 520, 0, 380],
  ])('requires simultaneous contact at x=%i z=%i alt=%i vz=%i', (x, z, alt, vz) => {
    const { world, target } = shoot(x, z, alt, vz);
    world.step(0.05, idle);
    expect(target.hp).toBe(target.maxHp);
    expect(world.projectiles).toHaveLength(1);
  });

  it('checks the drop height before falling through the platform in a long frame', () => {
    const world = new GameWorld(new MemoryStorage());
    const plat = world.getZone().platforms[0];
    const drop = {
      uid: 'fall', itemId: 'material', count: 1, x: plat.x + 10, z: plat.zMin, y: 0,
      alt: plat.height + 1, vAlt: -300, age: 0, bobPhase: 0,
    };
    world.getRuntime().drops.push(drop, { ...drop, uid: 'miss', z: plat.zMin - 1 });
    world.step(0.05, idle);
    expect(drop.alt).toBe(plat.height);
    expect(drop.vAlt).toBe(0);
    expect(world.getRuntime().drops[1].alt).toBeLessThan(plat.height);
  });

  it('rechecks the safe location when submitting a previously opened prompt', () => {
    const world = new GameWorld(new MemoryStorage());
    world.enterZoneImmediate('village_house', 1230, 556, 152);
    expect(world.tryInteract()).toBe(true);
    world.player.alt = 0;
    expect(world.tryUnlockSafe('house_safe', '0417')).toBe(false);
    world.player.alt = 152;
    world.player.z = 626;
    expect(world.tryUnlockSafe('house_safe', '0417')).toBe(false);
    world.player.z = 556;
    expect(world.tryUnlockSafe('house_safe', '0417')).toBe(true);
  });

  it('applies grenade depth and altitude limits and protects safe-zone survivors', () => {
    const world = new GameWorld(new MemoryStorage());
    const targets = [
      createMonster('survivor', 600, 510, 1),
      createMonster('zombie', 600, 510, 1),
      createMonster('zombie', 600, 611, 1),
      createMonster('zombie', 600, 510, 1, { alt: 148 }),
    ];
    for (const m of targets) m.stunTimer = 1;
    world.getRuntime().monsters = targets;
    expect(world.throwGrenade()).toBe(true);
    Object.assign(world.projectiles[0], { origin: undefined, x: 600, z: 510, alt: 6, vx: 0, vAlt: 0, life: 0.01 });
    world.step(0.05, idle);
    expect(targets.map(m => m.hp < m.maxHp)).toEqual([false, true, false, false]);
  });
});
