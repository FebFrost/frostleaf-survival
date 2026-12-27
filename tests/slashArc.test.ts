import { expect, it, vi } from 'vitest';
import { HD2DRenderer } from '../src/engine/renderer';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';

// Issue #1: a previous path in the shared Graphics must never join the slash.
it.each([-1, 1])('keeps slash graphics near the strike when facing %i', (facing) => {
  const renderer = new HD2DRenderer();
  const world = new GameWorld(new MemoryStorage());
  // Exclude ambient loot markers from the measured bounds.
  vi.spyOn(world, 'getZone').mockReturnValue({ ...world.getZone(), lootNodes: [] });
  const graphics = renderer['worldFxGraphics'];
  renderer.consumeEvents([{ type: 'slash', payload: { x: 600, y: 400, facing, weaponId: 'axe' } }]);
  for (let frame = 0; frame < 9; frame++) {
    renderer['renderWorldFx'](world, 1 / 60);
    const bounds = graphics.getBounds();
    expect(bounds.width).toBeGreaterThan(0);
    expect(bounds.minX).toBeGreaterThan(480);
    expect(bounds.maxX).toBeLessThan(720);
    expect(bounds.minY).toBeGreaterThan(280);
    expect(bounds.maxY).toBeLessThan(520);
  }
});
