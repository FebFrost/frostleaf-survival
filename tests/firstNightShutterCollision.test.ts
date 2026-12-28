import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import type { InputSnapshot } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { CONFIG } from '../src/data/config';
import { assignGear, equipWeapon } from '../src/firstNight/combat';
import type { NightObject } from '../src/firstNight/contracts';
import { WORKS_SECONDS } from '../src/firstNight/works';
import { FirstNightWorld } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();
function frames(w: FirstNightWorld, fps: number, n: number, input: Partial<InputSnapshot> = {}) {
  for (let i = 0; i < n; i++) w.step(1 / fps, { ...idle, ...input });
}

// An isolated lane with a destructible witness behind the door. No global map edits.
function lane(side: -1 | 1, row: number) {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  const zone = w.getZone('fn_works');
  const z = zone.zMin + row * (zone.zMax - zone.zMin);
  const gate = zone.objects.find(o => o.kind === 'shutter')!;
  const half = gate.width! / 2;
  const face = gate.x - side * half;
  const stop = face - side * CONFIG.PLAYER_WIDTH / 2;
  const wood: NightObject = {
    id: 'witness', kind: 'barrier', label: 'wood', x: gate.x + side * (half + 7), z, width: 8, height: 132, hp: 2,
  };
  zone.props = [];
  zone.objects = [gate, wood];
  w.enterZoneImmediate(zone.id, stop, z);
  w.player.facing = side;
  const intact = () => {
    expect(w.night.damage[gate.id]).toBeUndefined();
    expect(w.night.damage[wood.id]).toBeUndefined();
    expect(w.night.flags[gate.id]).toBeFalsy();
    expect(w.activeCover().find(b => b.id === gate.id)).toMatchObject({solid: true});
  };
  return { w, z, gate, face, stop, wood, intact };
}

for (const side of [1, -1] as const) {
  it.each([20, 30, 60, 120])('stops runs, jumps and sustained contact, direction '+side+' at %i Hz', fps => {
    for (const row of [0, .5, 1]) {
      const { w, z, gate, stop, wood } = lane(side, row);
      const zone = w.getZone();
      zone.objects = [gate];
      w.enterZoneImmediate(zone.id, stop - side * 180, z);
      const run = { moveX: side, sprintHeld: true };
      frames(w, fps, Math.round(fps * .3), run);
      let peak = 0;
      for (let i = 0; i < fps; i++) {
        frames(w, fps, 1, { ...run, jumpJustPressed: i === 0 });
        peak = Math.max(peak, w.player.alt);
        expect((w.player.x - stop) * side).toBeLessThanOrEqual(0);
      }
      expect(peak).toBeGreaterThan(118);
      expect(w.player.x).toBe(stop);
      frames(w, fps, fps, { ...run, moveZ: row === 0 ? -1 : row === 1 ? 1 : 0 });
      expect(w.player.x).toBe(stop);
      expect(w.player.z).toBe(z);
      w.night.flags[gate.id] = true;
      frames(w, fps, 1, run);
      expect((w.player.x - stop) * side).toBeGreaterThan(0);
      frames(w, fps, fps, run);
      expect((w.player.x - wood.x) * side).toBeGreaterThan(CONFIG.PLAYER_WIDTH);
    }
  });

  it.each([0, .5, 1])('shields wood from melee, muzzle clipping and fast shots, direction '+side+' at depth %f', row => {
    const { w, z, gate, face, stop, wood, intact } = lane(side, row);
    w.night.weapons.push('axe', 'crowbar', 'pistol', 'mp5');
    for (const weapon of [null, 'crowbar', 'axe'] as const) {
      equipWeapon(w, weapon);
      frames(w, 60, 1, { leftClickJustPressed: true });
      frames(w, 60, 30);
      intact();
    }
    for (const gun of ['pistol', 'mp5'] as const) {
      equipWeapon(w, gun);
      w.player.mags[gun] = 3;
      for (const distance of [0, 114]) {
        w.enterZoneImmediate(w.currentZoneId, stop - side * distance, z);
        w.drainEvents();
        const aimScreen = { x: (gate.x - w.cameraX) * w.cameraZoom, y: (z - 52 - w.cameraY) * w.cameraZoom };
        frames(w, 20, 1, { aimScreen, leftClickJustPressed: true });
        expect(w.projectiles).toHaveLength(0);
        expect(w.drainEvents()).toContainEqual(expect.objectContaining({
          type: 'hit_spark', payload: expect.objectContaining({x: expect.closeTo(face)}),
        }));
        intact();
        frames(w, 20, 8);
      }
    }
    w.night.flags[gate.id] = true;
    w.enterZoneImmediate(w.currentZoneId, stop, z);
    equipWeapon(w, 'axe');
    frames(w, 60, 1, { leftClickJustPressed: true });
    expect(w.night.flags[wood.id]).toBe(true);
  });

  it.each([0, .5, 1])('reflects a grenade at the hand and blocks blast damage, direction '+side+' at depth %f', row => {
    const { w, face, intact } = lane(side, row);
    w.inventory.addItem('grenade', 2);
    expect(assignGear(w, 4, 'grenade')).toBe(true);
    w.player.aimOffsetX = side * 220;
    w.player.aimOffsetY = 52;
    expect(w.throwGrenade()).toBe(true);
    frames(w, 20, 1);
    expect(w.projectiles[0].vx * side).toBeLessThan(0);
    expect((w.projectiles[0].x - face) * side).toBeLessThan(0);
    frames(w, 20, 30);
    expect(w.projectiles).toHaveLength(0);
    expect(w.throwGrenade()).toBe(true);
    w.projectiles[0].life = 1 / 60;
    frames(w, 60, 1);
    expect(w.projectiles).toHaveLength(0);
    expect(w.drainEvents().filter(e => e.type === 'explosion')).toHaveLength(2);
    intact();
  });
}

it.each([20, 30, 60, 120])('keeps the real workshop sealed through the penultimate tick at %i Hz', fps => {
  for (const row of [0, .5, 1]) {
    const w = new FirstNightWorld(new MemoryStorage());
    w.startNew(1217);
    const room = w.getZone('fn_works');
    const control = w.getZone('fn_works_control');
    const power = control.objects.find(o => o.id === 'fn_works_power')!;
    const gate = room.objects.find(o => o.kind === 'shutter')!;
    const stop = gate.x - (gate.width! + CONFIG.PLAYER_WIDTH) / 2;
    const z = room.zMin + row * (room.zMax - room.zMin);
    const run = { moveX: 1, sprintHeld: true };
    w.enterZoneImmediate(room.id, stop, z);
    const cover = () => w.activeCover().find(b => b.id === gate.id);
    expect(cover()).toMatchObject({ xMin: gate.x - gate.width! / 2, xMax: gate.x + gate.width! / 2,
      bottom: 0, top: gate.height, solid: true });
    expect(cover()!.zMin).toBeLessThanOrEqual(room.zMin);
    expect(cover()!.zMax).toBeGreaterThanOrEqual(room.zMax);
    expect(cover()).not.toHaveProperty('nightBarrier');
    expect(cover()).not.toHaveProperty('maxHp');
    frames(w, fps, fps, run);
    expect(w.player.x).toBe(stop);
    w.enterZoneImmediate(control.id, power.x, power.z);
    expect(w.tryInteract()).toBe(true);
    expect(w.night.worksSeconds).toBe(WORKS_SECONDS);
    w.enterZoneImmediate(room.id, stop, z);
    frames(w, fps, fps * WORKS_SECONDS - 1, run);
    expect(w.player.x).toBe(stop);
    expect(w.night.worksSeconds).toBeCloseTo(1 / fps);
    expect(cover()).toBeDefined();
    expect(w.night.flags[gate.id]).toBeFalsy();
    frames(w, fps, 1, run);
    expect(w.night.worksSeconds).toBe(0);
    expect(w.night.flags[gate.id]).toBe(true);
    expect(cover()).toBeUndefined();
    expect(w.player.x).toBeGreaterThan(stop);
    frames(w, fps, Math.ceil(fps * .55), run);
    expect(w.player.x).toBeGreaterThan(gate.x + gate.width! / 2);
    expect(w.night.flags.fn_works_passed).toBe(true);
    w.enterZoneImmediate(room.id, w.player.x, z);
    expect(cover()).toBeUndefined();
  }
});

it.each([-1, 1])('does not let a diagonal throw slip into the end of the shutter at edge %i', edge => {
  const { w, z, face, stop, intact } = lane(1, edge === -1 ? 0 : 1);
  w.enterZoneImmediate(w.currentZoneId, stop - 66, z);
  w.inventory.addItem('grenade', 1);
  expect(assignGear(w, 4, 'grenade')).toBe(true);
  w.player.aimOffsetX = 240;
  w.player.aimOffsetY = 52 + edge * 18;
  expect(w.throwGrenade(edge)).toBe(true);
  for (let i = 0; i < 26; i++) {
    frames(w, 20, 1);
    expect(w.projectiles[0].x).toBeLessThan(face);
  }
  intact();
});

it('switches ballistic cover only on the gate flag and leaves wood destructible', () => {
  const { w, gate, wood, z, intact } = lane(1, .5);
  w.night.weapons.push('pistol');
  equipWeapon(w, 'pistol');
  w.player.mags.pistol = 2;
  const aimScreen = { x: (wood.x - w.cameraX) * w.cameraZoom, y: (z - 52 - w.cameraY) * w.cameraZoom };
  w.night.flags.fn_works_power = true;
  w.night.worksSeconds = 1;
  frames(w, 60, 1, { leftClickJustPressed: true, aimScreen });
  frames(w, 60, 58);
  intact();
  expect(w.night.worksSeconds).toBeCloseTo(1/60);
  frames(w, 60, 1, { leftClickJustPressed: true, aimScreen });
  expect(w.night.flags[gate.id]).toBe(true);
  expect(w.night.flags[wood.id]).toBe(true);
  expect(w.player.mags.pistol).toBe(0);
});
