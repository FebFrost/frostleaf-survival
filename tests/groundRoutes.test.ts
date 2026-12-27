import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { CONFIG } from '../src/data/config';
import { coverForZone } from '../src/data/cover';
import { ZONE_DEFS, ZONE_LIST } from '../src/data/zones';
import { InputManager } from '../src/engine/input';

const idle = new InputManager().sampleAndReset();

// Walk from every incoming exit, including both directions of the road.
// Keep neutrals for prompt priority, remove combat so this tests geometry.
const lanes = {
  base_exterior: 496, base_1f: 565, base_2f: 648, base_roof: 624,
  frost_forest: 474, desolate_highway: 466, ruined_village: 480,
  village_house: 570, abandoned_hospital: 646, underground_bunker: 580,
  white_yard: 570, thaw_pump: 642, wind_signal: 644,
};

function walk(w: GameWorld, hz: number, axis: 'x' | 'z', goal: number) {
  const sign = Math.sign(goal - w.player[axis]);
  const input = { ...idle, moveX: axis === 'x' ? sign : 0, moveZ: axis === 'z' ? sign : 0 };
  // Hold to the boundary in narrow aisles (roof barrel, hospital beds).
  const stop = axis === 'x' ? 6 : goal === w.getZone().zMax || goal === w.getZone().zMin ? 0 : 3;
  for (let f = 0; f < 22 * hz && (goal - w.player[axis]) * sign > stop; f++) {
    const prev = w.player[axis];
    w.step(1 / hz, input);
    if (w.player[axis] === prev) break;
  }
  for (let i = 0; i < hz / 8; i++) w.step(1 / hz, idle);
}

describe.each([20, 30, 60, 120])('ground routes at %i Hz', hz => {
  it.each(Object.entries(lanes))('%s allows reaching every ground prompt with intact cover', (id, lane) => {
    const zone = ZONE_DEFS[id];
    const starts = ZONE_LIST.flatMap(z => z.exits)
      .filter(e => e.targetZone === id && !e.targetAlt)
      .map(e => ({ from: e.id, x: e.targetX, z: e.targetZ ?? zone.floorY }));
    if (id === 'base_exterior') starts.push({ from: 'new game', x: 680, z: zone.floorY });
    expect(starts.length).toBeGreaterThan(0);
    const targets = [...zone.exits, ...zone.stations, ...zone.lootNodes].filter(t => !t.alt);
    for (const start of starts) {
      const radius = CONFIG.PLAYER_WIDTH / 2;
      const depthRadius = radius * CONFIG.Z_SPEED_RATIO;
      const overlap = coverForZone(zone).filter(b => b.solid && b.bottom < CONFIG.PLAYER_HEIGHT &&
        start.x > b.xMin - radius && start.x < b.xMax + radius &&
        start.z > b.zMin - depthRadius && start.z < b.zMax + depthRadius);
      expect(overlap, start.from).toHaveLength(0);
      for (const target of targets) {
        const w = new GameWorld(new MemoryStorage());
        w.enterZoneImmediate(id, start.x, start.z);
        const rt = w.getRuntime();
        rt.monsters = rt.monsters.filter(m => m.neutral);
        if (id === 'thaw_pump' && start.x < 280) {
          // Get around the barrel directly in front of the yard entrance.
          walk(w, hz, 'x', 330);
        }
        walk(w, hz, 'z', lane);
        if (id === 'white_yard' && (start.x < 1100) !== (target.x < 1100)) {
          // Pass the two timber platforms on their near side and the steel
          // platforms on their far side, in either direction.
          const right = start.x < target.x;
          walk(w, hz, 'x', right ? 930 : 1700);
          walk(w, hz, 'z', 535);
          walk(w, hz, 'x', right ? 1700 : 930);
          walk(w, hz, 'z', lane);
        } else if (target.id === 'house_floorboard') {
          // Turn after the table, then walk between the loft posts and bed.
          walk(w, hz, 'x', 430);
          walk(w, hz, 'z', 600);
        } else if (target.id === 'forest_floorboard') {
          // Approach the hatch from the right of the low timber deck.
          walk(w, hz, 'x', 1380);
          walk(w, hz, 'z', 626);
        }
        // Approach the highway hatch between the SUV and the first barrel.
        walk(w, hz, 'x', target.id === 'highway_floorboard' ? 702 : target.x);
        if (target.z !== undefined) walk(w, hz, 'z', target.z);
        const { x, z, alt } = w.player;
        const context = start.from + ' → ' + target.id + ' at ' + [x, z].map(Math.round);
        expect(alt, context).toBe(0);
        expect(w.getActiveInteractPrompt()?.id, context).toBe(target.id);
        if ('targetZone' in target) {
          w.step(1 / hz, { ...idle, interactJustPressed: true });
          for (let i = 0; i < hz * 0.6; i++) w.step(1 / hz, idle);
          expect(w.currentZoneId, context).toBe(target.targetZone);
        } else if (target.kind !== 'rail') {
          // Railway sequence locks have separate quest tests.
          if (target.kind === 'floorboard') w.step(1 / hz, { ...idle, weaponSlotJustPressed: 4 });
          expect(w.tryInteract(), context).toBe(true);
          if (target.kind === 'floorboard' || target.kind === 'lore') {
            expect(rt.lootedNodes[target.id], context).toBe(true);
          }
        }
      }
    }
  });
});
