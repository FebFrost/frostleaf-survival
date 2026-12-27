import { expect, it } from 'vitest';
import { ZONE_DEFS } from '../src/data/zones';
import { alignPropLights, lootSize, stationSize } from '../src/engine/propLayout';

it('assigns each highway vehicle explicitly, independently of its position', () => {
  const cars = ZONE_DEFS.desolate_highway.platforms.filter(p => p.style === 'car');
  expect(cars.map(p => p.vehicle)).toEqual(['suv', 'sedan']);
  for (const car of cars) {
    const h = car.width * (car.vehicle === 'suv' ? 237 / 484 : 172 / 504);
    expect(Math.abs(h - car.height - (car.zMax - car.zMin) / 2)).toBeLessThan(12);
  }
});

it('keeps lit props clear of platforms and points both lamp orientations at their bulbs', () => {
  for (const zone of Object.values(ZONE_DEFS)) {
    const lights = alignPropLights(zone, () => 1);
    for (const p of zone.props.filter(p => ['street_lamp', 'campfire'].includes(p.type))) {
      const i = zone.lights.findIndex(l => l.x === p.x && l.z === p.z);
      expect(i, zone.id).toBeGreaterThanOrEqual(0);
      const light = lights[i];
      expect(light.y).toBeCloseTo(p.z! - p.height * (p.type === 'campfire' ? 174/244 : 257/343));
      if (p.type === 'street_lamp') {
        expect(Math.sign(light.x - p.x)).toBe(p.flip ? -1 : 1);
        expect(zone.platforms.some(d => p.x + p.width/2 > d.x && p.x - p.width/2 < d.x + d.width)).toBe(false);
      }
    }
  }
});

it('provides station sizes and keeps raised loot on a matching deck', () => {
  for (const zone of Object.values(ZONE_DEFS)) {
    for (const s of zone.stations) expect(stationSize[s.prop]).toBeDefined();
    for (const n of zone.lootNodes) {
      expect(lootSize[n.kind]).toBeDefined();
      if (!n.alt) continue;
      const z = n.z ?? zone.floorY;
      expect(zone.platforms.some(p => n.x >= p.x && n.x <= p.x+p.width &&
        z >= p.zMin && z <= p.zMax && n.alt === p.height), n.id).toBe(true);
    }
  }
});
