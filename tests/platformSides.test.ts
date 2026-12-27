import { describe, expect, it } from 'vitest';
import { createMonster } from '../src/core/monster';
import { MemoryStorage } from '../src/core/save';
import { GameWorld, type InputSnapshot } from '../src/core/world';
import { CONFIG } from '../src/data/config';
import { InputManager } from '../src/engine/input';
import { ZONE_LIST } from '../src/data/zones';
import { coverUnderfoot } from '../src/core/coverActions';

const idle = new InputManager().sampleAndReset();

it('keeps valid original spawns and moves embedded ground enemies to the closest face', () => {
  const w = new GameWorld(new MemoryStorage());
  const moved: string[] = [];
  for (const zone of ZONE_LIST) {
    w.enterZoneImmediate(zone.id, 100);
    const boxes = w.activeCover();
    zone.initialSpawns.forEach((s, i) => {
      const m = w.getRuntime().monsters[i];
      if (m.alt) return;
      const overlaps = (x: number, z: number) => boxes.filter(b => b.solid && b.bottom < m.height &&
        !(b.propIndex != null && b.bottom > 0) && coverUnderfoot(b, x, z, m.width * 0.4));
      const z = s.z ?? zone.floorY;
      expect(overlaps(m.x, m.z), zone.id + ' ' + s.kind).toEqual([]);
      expect([m.patrolOriginX, m.patrolOriginZ, m.y]).toEqual([m.x, m.z, m.z]);
      if (!overlaps(s.x, z).length) expect([m.x, m.z]).toEqual([s.x, z]);
      else {
        moved.push(zone.id + ':' + s.x);
        expect(Math.hypot(m.x - s.x, m.z - z)).toBeLessThan(21);
        if (zone.id === 'frost_forest' && s.x === 1580) expect(m.z).toBeCloseTo(530.576);
        if (zone.id === 'underground_bunker' && s.x === 1560) expect(m.z).toBeCloseTo(601.424);
      }
    });
  }
  expect(moved).toEqual(expect.arrayContaining(['frost_forest:1580', 'underground_bunker:1560']));
});

describe.each([20, 30, 60, 120])('platform faces at %i Hz', hz => {
  function scene(zone: string, x: number, z: number) {
    const w = new GameWorld(new MemoryStorage());
    w.enterZoneImmediate(zone, x, z);
    w.getRuntime().monsters = [];
    function hold(seconds: number, keys: Partial<InputSnapshot> = {}) {
      for (let i = 0; i < hz * seconds; i++) w.step(1 / hz, { ...idle, ...keys });
    }
    return { w, p: w.player, hold };
  }

  it('blocks both depth faces, including a turn back after stepping off', () => {
    const { w, p, hold } = scene('base_2f', 600, 620);
    const depth = CONFIG.PLAYER_WIDTH / 2 * CONFIG.Z_SPEED_RATIO;
    hold(1, { moveZ: -1 });
    expect(p.z).toBeCloseTo(576 + depth);
    w.enterZoneImmediate('base_exterior', 550, 496);
    hold(1, { moveZ: 1 });
    expect(p.z).toBeCloseTo(512 - depth);
    w.enterZoneImmediate('base_exterior', 550, 564, 81);
    hold(1, { moveZ: -1 });
    expect(p.z).toBe(564);
    expect(p.alt).toBe(0);
    hold(1, { moveZ: 1 });
    expect(p.z).toBeGreaterThan(585);
  });

  it('can leave a restored position inside the first steel deck and cannot walk back in', () => {
    const { w, hold } = scene('base_2f', 600, 550);
    expect(w.saveToSlot(1)).toBe(true);
    expect(w.loadFromSlot(1)).toBe(true);
    const p = w.player;
    hold(1, { moveZ: 1 });
    expect(p.z).toBeGreaterThan(600);
    hold(1, { moveZ: -1 });
    expect(p.z).toBeCloseTo(576 + CONFIG.PLAYER_WIDTH / 2 * CONFIG.Z_SPEED_RATIO);
  });

  it.each([
    { kind: 'zombie', z: 538, face: 460 },
    { kind: 'hound', z: 556, face: 466 },
  ] as const)('stops a chasing $kind at the deck or pier', ({ kind, z, face }) => {
    const { w, hold } = scene('base_exterior', 660, z);
    const m = createMonster(kind, 380, z);
    m.laneOffset = 0;
    w.getRuntime().monsters = [m];
    hold(2);
    expect(m.x).toBeCloseTo(face - m.width * 0.4);
    expect(m.vx).toBe(0);
  });

  it('reaches the B1 vault from the stairs across all three decks with intact barrels', () => {
    const { w, p, hold } = scene('underground_bunker', 185, 588);
    hold(0.25, { moveZ: -1 });
    hold(0.25);
    function walkTo(x: number) {
      for (let i = 0; i < 5 * hz && p.x < x - 6; i++) hold(1 / hz, { moveX: 1 });
      hold(0.25);
      expect(p.x).toBeCloseTo(x, -1);
    }
    for (const [takeoff, height] of [[410, 88], [732, 136], [1240, 92]]) {
      walkTo(takeoff);
      for (let i = 0; i < 1.5 * hz; i++) {
        w.step(1 / hz, { ...idle, moveX: 1, sprintHeld: true, jumpJustPressed: !i });
        if (p.onGround) break;
      }
      hold(0.25);
      expect(p.alt).toBe(height);
    }
    walkTo(1620);
    expect(w.getActiveInteractPrompt()?.id).toBe('bunker_vault_safe');
  });
});
