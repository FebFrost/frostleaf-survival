import { expect, it } from 'vitest';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { ZONE_LIST } from '../src/data/zones';
import { InputManager } from '../src/engine/input';
import { propFootZ } from '../src/engine/propLayout';

const idle = new InputManager().sampleAndReset();

it('clears the wall seam without moving unrelated props or losing the stair prompt', () => {
  const w = new GameWorld(new MemoryStorage());
  for (const zone of ZONE_LIST) {
    for (const p of zone.props) {
      const z = propFootZ(zone, p);
      if (p.type !== 'stairs') {
        expect(z).toBe(p.z ?? zone.zMin + 16);
        continue;
      }
      expect(z).toBeGreaterThan(zone.zMin + 18);
      expect(z).toBeLessThan(zone.floorY);
      w.enterZoneImmediate(zone.id, p.x, z);
      const exit = zone.exits.find(e => e.x === p.x && e.kind.startsWith('stairs_'));
      expect(exit).toBeDefined();
      expect(w.getActiveInteractPrompt()?.id).toBe(exit!.id);
    }
  }
});

it.each([
  ['base_1f', 1368, 542, 'stairs_to_2f', 'base_2f', 'stairs_to_1f'],
  ['base_2f', 180, 544, 'stairs_to_roof', 'base_roof', 'roof_to_2f'],
  ['abandoned_hospital', 1810, 588, 'hospital_to_bunker', 'underground_bunker', 'bunker_to_hospital'],
] as const)('round trips from %s through its paired exits', (from, x, z, out, to, back) => {
  const w = new GameWorld(new MemoryStorage());
  w.enterZoneImmediate(from, x, z);
  for (const [exit, destination] of [[out, to], [back, from]]) {
    expect(w.getActiveInteractPrompt()?.id).toBe(exit);
    w.step(1 / 60, { ...idle, interactJustPressed: true });
    for (let i = 0; i < 60; i++) w.step(1 / 60, idle);
    expect(w.currentZoneId).toBe(destination);
    expect(w.player.onGround).toBe(true);
  }
});
