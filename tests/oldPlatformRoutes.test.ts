import { expect, it } from 'vitest';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { coverUnderfoot } from '../src/core/coverActions';
import { coverForZone } from '../src/data/cover';
import { CONFIG } from '../src/data/config';
import { ZONE_DEFS } from '../src/data/zones';

const idle = new InputManager().sampleAndReset();
function checkStart(world: GameWorld, label: string) {
  const { x, z } = world.player;
  const obstacles = coverForZone(world.getZone()).filter(b =>
    b.solid && b.bottom < CONFIG.PLAYER_HEIGHT && coverUnderfoot(b, x, z, CONFIG.PLAYER_WIDTH / 2));
  expect(obstacles.map(b => b.id), label).toEqual([]);
}

const maps = [
  'base_exterior', 'base_1f', 'base_2f', 'base_roof', 'frost_forest',
  'desolate_highway', 'ruined_village', 'village_house', 'abandoned_hospital',
  'underground_bunker', 'white_yard', 'thaw_pump', 'wind_signal',
];

// Each route starts at rest on the ground. Keep the actual terrain and obstacles,
// isolate traversal from combat, and only move via the normal input integrator.
const routes = maps.flatMap(id => ZONE_DEFS[id].platforms.flatMap((deck, index, platforms) => {
  if (deck.height > 120) return [];
  const direction = id === 'underground_bunker' && index === 2 ? -1 : 1;
  const next = platforms[index + direction];
  const upper = next?.height > 120 ? next : null;
  const lane = id === 'white_yard' && upper ? 624 : (deck.zMin + deck.zMax) / 2;
  return [{ id, index, direction, lane, deck, upper }];
}));

it('covers every original deck and all elevated objectives', () => {
  for (const id of maps) {
    const zone = ZONE_DEFS[id];
    const tested = new Set(routes.filter(r => r.id === id).flatMap(r => [r.deck, r.upper]));
    for (const deck of zone.platforms) expect(tested.has(deck), id).toBe(true);
    for (const obj of [...zone.lootNodes, ...zone.stations].filter(n => n.alt)) {
      expect(zone.platforms.some(p => p.height === obj.alt && p.x <= obj.x && p.x + p.width >= obj.x), obj.id).toBe(true);
    }
  }
});

for (const fps of [20, 30, 60, 120]) {
  it.each([
    { id: 'abandoned_hospital', index: 1, clear: true },
    { id: 'desolate_highway', index: 1, clear: false },
  ])('checks headroom and post spacing under $id at ' + fps + ' Hz', ({ id, index, clear }) => {
    const deck = ZONE_DEFS[id].platforms[index];
    const world = new GameWorld(new MemoryStorage());
    world.enterZoneImmediate(id, deck.x - 70, (deck.zMin + deck.zMax) / 2);
    world.getRuntime().monsters = [];
    checkStart(world, id);
    // Both decks clear the player's head. The concrete piers leave only
    // 20 depth units between them, less than the player's footprint.
    for (let f = 0; f < fps * 3; f++) world.step(1 / fps, { ...idle, moveX: 1 });
    expect(world.player.alt).toBe(0);
    if (clear) expect(world.player.x).toBeGreaterThan(deck.x + deck.width);
    else expect(world.player.x).toBeCloseTo(deck.x + 6 - CONFIG.PLAYER_WIDTH / 2);
  });

  const attempts = routes.flatMap(route => {
    const starts = (route.upper ? [40, 55, 70] : [55]).map(inset => ({ ...route, inset, atWall: false }));
    // A taller deck has headroom down the central lane. Cars use a
    // separate stepped hull, so don't assume a flat face at their edge.
    const underside = route.deck.height - (route.deck.style === 'wood' ? 18 : 20);
    if (route.deck.style !== 'car' && underside < CONFIG.PLAYER_HEIGHT) {
      starts.push({ ...route, inset: 55, atWall: true });
    }
    return starts;
  });
  it.each(attempts)('climbs $id #$index (inset $inset, at wall $atWall) at ' + fps + ' Hz', ({ id, direction, lane, deck, upper, inset, atWall }) => {
    const world = new GameWorld(new MemoryStorage());
    const start = direction === 1 ? deck.x - 70 : deck.x + deck.width + 70;
    world.enterZoneImmediate(id, start, lane);
    world.getRuntime().monsters = [];
    checkStart(world, id);
    const zone = world.getZone();
    const p = world.player;
    const frame = (moveX = 0, moveZ = 0, sprintHeld = false, jumpJustPressed = false) =>
      world.step(1 / fps, { ...idle, moveX, moveZ, sprintHeld, jumpJustPressed });
    const stop = () => { for (let f = 0; f < fps / 4; f++) frame(); };
    const walkTo = (axis: 'x' | 'z', target: number) => {
      const sign = Math.sign(target - p[axis]);
      for (let f = 0; f < 6 * fps && sign * (target - p[axis]) > 5; f++) {
        frame(axis === 'x' ? sign : 0, axis === 'z' ? sign : 0);
      }
      stop();
      expect(Math.abs(target - p[axis]), axis + ' → ' + target).toBeLessThan(10);
    };
    for (const platform of [deck, upper]) {
      if (!platform) continue;
      if (platform === upper) {
        walkTo('x', direction === 1 ? deck.x + deck.width - inset : deck.x + inset);
      } else if (atWall) {
        // Hold run into the face, then add jump without releasing direction.
        for (let f = 0; f < fps; f++) frame(direction, 0, true);
        const edge = direction === 1 ? deck.x : deck.x + deck.width;
        expect(p.x).toBeCloseTo(edge - direction * CONFIG.PLAYER_WIDTH / 2);
        expect(p.alt).toBe(0);
        expect(p.onGround).toBe(true);
      }
      for (let f = 0; f < fps; f++) {
        frame(direction, 0, true, !f);
        if (p.onGround) break;
      }
      stop();
      expect(p.alt, 'land at ' + Math.round(p.x) + ',' + p.z).toBe(platform.height);
      expect(p.onGround).toBe(true);
      for (const obj of [...zone.lootNodes, ...zone.stations].filter(o =>
        o.alt === platform.height && o.x >= platform.x && o.x <= platform.x + platform.width)) {
        walkTo('x', obj.x);
        walkTo('z', obj.z ?? zone.floorY);
        expect(p.alt).toBe(platform.height);
        expect(world.getActiveInteractPrompt()?.id).toBe(obj.id);
      }
    }
  });
}
