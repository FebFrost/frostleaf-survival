import { describe, expect, it, vi } from 'vitest';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { CONFIG, VIEWPORT } from '../src/data/config';
import { InputManager } from '../src/engine/input';
import { createMonster } from '../src/core/monster';
import { sampleHoundGait } from '../src/engine/houndGait';

const idle = new InputManager().sampleAndReset();
function focused() {
  const world = new GameWorld(new MemoryStorage());
  world.setCameraZoom(CONFIG.CAMERA_ZOOM);
  return world;
}

describe('focused camera', () => {
  it.each(['desolate_highway', 'base_roof', 'village_house'])('stays within %s through both corners and resets', id => {
    const world = focused();
    const zone = world.getZone(id);
    for (const [x, z] of [[0, zone.zMin], [zone.width, zone.zMax]]) {
      world.enterZoneImmediate(id, x, z);
      expect(world.cameraX).toBeCloseTo(x ? zone.width - world.viewWidth : 0);
      expect(world.cameraY).toBeGreaterThanOrEqual(0);
      expect(world.cameraY + world.viewHeight).toBeLessThanOrEqual(VIEWPORT.HEIGHT);
      expect((z - world.cameraY) * world.cameraZoom).toBeLessThan(650);
    }
    world.resetNewGame();
    expect(world.viewWidth).toBeCloseTo(1280 / CONFIG.CAMERA_ZOOM);
    world.setCameraZoom(1);
    expect(world.cameraY).toBe(0);
    expect(world.viewWidth).toBe(VIEWPORT.WIDTH);
  });

  it('keeps the player visible through a running jump from the attic', () => {
    const world = focused();
    world.enterZoneImmediate('village_house', 710, 529, 152);
    world.getRuntime().monsters = [];
    let peak = 0;
    for (let i = 0; i < 70; i++) {
      world.step(1 / 60, { ...idle, moveX: 1, sprintHeld: true, jumpJustPressed: !i });
      peak = Math.max(peak, world.player.alt);
      expect(world.player.y - world.cameraY).toBeGreaterThanOrEqual(132.99);
      expect(world.player.y - world.cameraY).toBeLessThan(world.viewHeight);
    }
    expect(peak).toBeGreaterThan(265);
  });

  it('projects a fixed pointer after moving, looking ahead and flipping aim', () => {
    const world = focused();
    world.step(1 / 60, { ...idle, weaponSlotJustPressed: 2 });
    for (const x of [1070, 190, -80, 1400]) {
      for (let i = 0; i < 45; i++) {
        const p = world.player;
        world.step(1 / 60, { ...idle, rightClickJustPressed: !p.aiming, moveX: 1, moveZ: -1, aimScreen: { x, y: 399 } });
        expect((p.x + p.aimOffsetX - world.cameraX) * world.cameraZoom).toBeCloseTo(Math.max(16, Math.min(1264, x)));
        expect((p.y - 52 + p.aimOffsetY - world.cameraY) * world.cameraZoom).toBeCloseTo(399);
      }
      expect(world.player.facing).toBe(x > 640 ? 1 : -1);
    }
  });

  it('projects a zero-spread bullet through the cursor across depth and altitude', () => {
    const world = focused();
    world.enterZoneImmediate('base_exterior', 550, 538, 84);
    world.step(1 / 60, { ...idle, weaponSlotJustPressed: 2, rightClickJustPressed: true });
    const aimScreen = { x: (795 - world.cameraX) * world.cameraZoom, y: (565 - world.cameraY) * world.cameraZoom };
    const rng = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      world.step(1 / 60, { ...idle, leftClickJustPressed: true, aimScreen });
      const pr = world.projectiles[0];
      const t = (795 - pr.x) / pr.vx;
      expect(pr.z + t * pr.vz).toBeCloseTo(611);
      expect(pr.y + t * pr.vy).toBeCloseTo(565);
    } finally {
      rng.mockRestore();
    }
  });

  it('keeps the same paw stride at the faster hound chase speed', () => {
    const hound = createMonster('hound', 0, 540);
    expect(hound.speed).toBe(192);
    Object.assign(hound, { state: 'chase', vx: hound.speed, animTime: 0 });
    expect(sampleHoundGait(hound)?.frame).toBe(0);
    hound.x += hound.speed * 0.54;
    expect(sampleHoundGait(hound)?.frame).toBe(0);
  });
});
