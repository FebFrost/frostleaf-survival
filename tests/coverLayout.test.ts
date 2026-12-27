import { expect, it } from 'vitest';
import { firstCover } from '../src/core/coverRay';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { CONFIG } from '../src/data/config';
import { coverForZone } from '../src/data/cover';
import { ZONE_LIST } from '../src/data/zones';
import { InputManager } from '../src/engine/input';

const idle = new InputManager().sampleAndReset();

it.each([20, 60, 120])('keeps the village miner outside the bed while pursuing a stationary player at %i Hz', fps => {
  const w = new GameWorld(new MemoryStorage());
  w.enterZoneImmediate('village_house', 632, 640);
  const miner = w.getRuntime().monsters.find(m => m.kind === 'miner')!;
  w.getRuntime().monsters = [miner];
  const bed = w.activeCover().find(b => b.id.startsWith('prop:bed:'))!;
  const radius = miner.width * 0.4;
  const hp = w.player.hp;
  for (let i = 0; i < 6 * fps && w.player.hp === hp; i++) {
    expect(miner.x + radius <= bed.xMin || miner.z + radius * CONFIG.Z_SPEED_RATIO <= bed.zMin + 1e-6).toBe(true);
    w.step(1/fps, idle);
  }
  expect(w.player.hp).toBeLessThan(hp);
});

it.each(ZONE_LIST)('$id has stable, finite cover and open lanes between platform posts', zone => {
  const boxes = coverForZone(zone);
  expect(new Set(boxes.map(b => b.id)).size).toBe(boxes.length);
  for (const b of boxes) {
    expect(b.bottom).toBeLessThan(b.top);
    expect(b.xMin).toBeLessThan(b.xMax);
    expect(b.zMin).toBeLessThan(b.zMax);
    if (b.maxHp) expect(b.propIndex).toBeDefined();
  }
  const reverse = coverForZone({ ...zone, props: [...zone.props].reverse() });
  expect(reverse.map(b => b.id).sort()).toEqual(boxes.map(b => b.id).sort());
  zone.platforms.forEach((p, index) => {
    const parts = boxes.filter(b => b.platformIndex === index);
    const across = (z: number, alt: number) =>
      firstCover(parts, { x: p.x - 5, z, alt }, { x: p.x + p.width + 5, z, alt });
    const mid = (p.zMin + p.zMax) / 2;
    expect(across(mid, p.height - 2)).toBeTruthy();
    expect(across(mid, p.height + 2)).toBeFalsy();
    expect(!!across(mid, 34)).toBe(p.style === 'car');
    expect(across(p.zMax - 2, 34)).toBeTruthy();
  });
});

it.each(['ruined_village', 'wind_signal'])('%s braced crate blocks shots and walking but permits a running vault', id => {
  const w = new GameWorld(new MemoryStorage());
  const zone = w.getZone(id);
  const p = zone.props.find(p => p.type === 'scavenge_crate')!;
  const z = p.z!;
  const reset = () => {
    w.enterZoneImmediate(id, p.x - 150, z);
    w.getRuntime().monsters = [];
  };
  reset();
  const box = w.activeCover().find(b => b.propIndex === zone.props.indexOf(p))!;
  const shot = () => firstCover(w.activeCover(), { x: p.x - 80, z, alt: 52 }, { x: p.x + 80, z, alt: 52 });
  expect(shot()?.box).toBe(box);
  const run = (jump: number) => {
    for (let i = 0; i < 75; i++) w.step(1/60, { ...idle, moveX: 1, sprintHeld: true, jumpJustPressed: i === jump });
  };
  run(-1);
  expect(w.player.x).toBeLessThan(box.xMin);
  reset();
  run(13);
  expect(w.player.x).toBeGreaterThan(box.xMax);
  reset();
  w.damageCover(box, 65, box.xMin, z - 52);
  expect(shot()).toBeFalsy();
  run(-1);
  expect(w.player.x).toBeGreaterThan(box.xMax);
});
