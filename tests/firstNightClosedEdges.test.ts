import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { firstCover } from '../src/core/coverRay';
import { meleeBlocked } from '../src/core/coverActions';
import { closedEdges } from '../src/firstNight/closedEdges';
import { assignGear, equipWeapon } from '../src/firstNight/combat';
import { createSnow } from '../src/firstNight/snow';
import { FirstNightWorld } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();
function start() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  return w;
}

it('follows actual horizontal links across seeds and clears landings, doors, hatches and pickups', () => {
  const layouts = new Set<string>();
  let outdoors = 0;
  for (let seed = 1; seed <= 256; seed++) {
    const { zones } = createSnow(seed);
    for (const zone of Object.values(zones)) {
      const edges = closedEdges(zone);
      if (zone.zoneType !== 'outdoor') {
        expect(edges).toHaveLength(0);
        continue;
      }
      outdoors++;
      layouts.add(edges.map(e => e.side).join());
      const links = zone.exits.filter(e => e.kind === 'edge');
      for (const dir of [-1, 1]) {
        const linked = links.some(e => Math.sign(zones[e.targetZone].cell!.x - zone.cell!.x) === dir);
        expect(edges.some(e => e.side === (dir < 0 ? 'left' : 'right'))).toBe(!linked);
      }
      for (const edge of edges) {
        const inside = (x: number) => edge.side === 'left' ? x >= edge.stopX : x <= edge.stopX;
        expect([...zone.exits, ...zone.objects].every(o => inside(o.x))).toBe(true);
        for (const ex of zone.exits) {
          const inbound = zones[ex.targetZone].exits.filter(e => e.targetZone === zone.id);
          expect(inbound.every(e => inside(e.targetX))).toBe(true);
        }
      }
    }
  }
  expect(outdoors).toBeGreaterThan(2500);
  expect(layouts).toEqual(new Set(['', 'left', 'right', 'left,right']));
});

it.each(['fn_woods', 'fn_village'])('walks up to a fence or through to the exit in %s', id => {
  const w = start();
  const seen = new Set<string>();
  // The village always occupies the east end of the central road.
  const layouts = id === 'fn_village' ? ['left:open', 'right:closed']
    : ['left:open', 'left:closed', 'right:open', 'right:closed'];
  for (let seed = 1; seed <= 64 && seen.size < layouts.length; seed++) {
    w.startNew(seed);
    const zone = w.getZone(id);
    for (const side of ['left', 'right'] as const) {
      const edge = closedEdges(zone).find(e => e.side === side);
      const key = side + (edge ? ':closed' : ':open');
      if (seen.has(key)) continue;
      const dir = side === 'left' ? -1 : 1;
      const exit = zone.exits.find(e => e.kind === 'edge' && (e.x < zone.width / 2) === (dir < 0));
      const x = edge?.stopX ?? exit!.x;
      w.enterZoneImmediate(id, x - dir * 75, exit?.z ?? zone.floorY);
      for (let i = 0; i < 20; i++) w.step(1 / 20, { ...idle, moveX: dir });
      if (edge) expect(w.player.x).toBe(x);
      else expect((w.player.x - x) * dir).toBeGreaterThanOrEqual(0);
      seen.add(key);
    }
  }
  expect(seen).toEqual(new Set(layouts));
});

it.each(['fn_woods', 'fn_crossing'])('keeps boots inside the snow along both fences in %s', id => {
  const w = start(), zone = w.getZone(id);
  const edges = closedEdges(zone);
  expect(edges).toHaveLength(2);
  for (const edge of edges) {
    const dir = edge.side === 'left' ? -1 : 1;
    for (let row = 0; row <= 6; row++) {
      const z = zone.zMin + (zone.zMax - zone.zMin) * row / 6;
      w.enterZoneImmediate(id, edge.stopX - dir * 72, z);
      for (let i = 0; i < 20; i++) w.step(1 / 20, { ...idle, moveX: dir });
      expect(w.player.x).toBe(edge.stopX);
      expect(w.player.z).toBeCloseTo(z);
      const clearance = (edge.nearX - w.player.x) * dir - 20 * edge.scale;
      expect(clearance).toBeGreaterThanOrEqual(17);
    }
  }
});

it('reserves a locked route and leaves the crossing door operable', () => {
  const w = start(), zone = w.getZone('fn_crossing');
  expect(closedEdges(zone).map(e => e.inset)).toEqual([84, 84]);
  const door = zone.exits[0];
  const locked = { ...door, kind: 'edge' as const, x: 75, requires: ['locked'] };
  expect(closedEdges({ ...zone, exits: [locked, door] }).map(e => e.side)).toEqual(['right']);
  expect(door.x).toBeLessThan(closedEdges(zone)[1].stopX);
  w.enterZoneImmediate(zone.id, door.x - 100, door.z);
  for (let i = 0; i < 30; i++) w.step(1 / 30, { ...idle, moveX: 1 });
  expect(w.player.x).toBeGreaterThanOrEqual(door.x);
  expect(w.tryInteract()).toBe(false);
  w.night.flags.fn_coat = true;
  expect(w.tryInteract()).toBe(true);
  for (let i = 0; i < 60; i++) w.step(1 / 60, idle);
  expect(w.currentZoneId).toBe('fn_watch');
});

it.each([
  ['fn_woods', 28, 120], ['fn_woods', 2212, 2120],
  ['fn_woods', 65, 120], ['fn_woods', 2175, 2120],
  ['fn_crossing', 28, 101], ['fn_crossing', 2232, 2159],
  ['fn_crossing', 65, 101], ['fn_crossing', 2213, 2159],
] as const)('clears the old %s position x=%i before the first frame', (id, x, stop) => {
  const w = start(), zone = w.getZone(id);
  w.enterZoneImmediate(id, zone.width / 2, zone.floorY);
  w.player.x = x;
  for (let pass = 0; pass < 2; pass++) {
    expect(w.saveManual()).toBe(true);
    expect(w.continueGame('manual')).toBe(true);
    expect(w.player.x).toBe(stop);
    w.step(1 / 20, idle);
    expect(w.player.x).toBe(stop);
  }
  const dir = Math.sign(x - stop);
  w.step(1 / 20, { ...idle, moveX: dir, sprintHeld: true, jumpJustPressed: true });
  expect(w.player.alt).toBeGreaterThan(0);
  expect(w.player.x).toBe(stop);
});

it('keeps an open exit, a normal position and an airborne arc intact on load', () => {
  const w = start();
  for (const [id, x] of [['fn_village', 28], ['fn_woods', 121], ['fn_woods', 28]] as const) {
    const zone = w.getZone(id);
    w.enterZoneImmediate(id, 120, zone.floorY);
    Object.assign(w.player, { x, alt: 72, onGround: false, vAlt: 123 });
    expect(w.saveManual()).toBe(true);
    expect(w.continueGame('manual')).toBe(true);
    expect(w.player).toMatchObject({
      x: id === 'fn_woods' && x === 28 ? 120 : x, z: zone.floorY, alt: 72, onGround: false, vAlt: 123,
    });
  }
});

for (const dir of [-1, 1] as const) {
  function lane() {
    const w = start(), zone = w.getZone('fn_crossing');
    const edge = closedEdges(zone)[dir < 0 ? 0 : 1];
    w.enterZoneImmediate(zone.id, edge.stopX, zone.floorY);
    w.player.facing = dir;
    return { w, edge, zone };
  }
  it.each([20, 30, 60, 120])('blocks sprint jumps at both depth limits, direction ' + dir + ' at %i Hz', hz => {
    const { w, zone, edge } = lane();
    for (const z of [zone.zMin, zone.floorY, zone.zMax]) {
      w.enterZoneImmediate(zone.id, edge.stopX - dir * 84, z);
      let peak = 0;
      for (let i = 0; i < hz * 2; i++) {
        w.step(1 / hz, { ...idle, moveX: dir, sprintHeld: true, jumpJustPressed: !i });
        peak = Math.max(peak, w.player.alt);
        expect((w.player.x - edge.stopX) * dir).toBeLessThanOrEqual(0);
      }
      expect(peak).toBeGreaterThan(118);
      expect(w.player.x).toBe(edge.stopX);
      expect(w.player.alt).toBe(0);
      expect(w.player.onGround).toBe(true);
    }
  });

  it('lets a legacy save walk out of edge ' + dir + ' and blocks re-entry', () => {
    const { w, zone, edge } = lane();
    w.player.x = dir < 0 ? 28 : zone.width - 28;
    expect(w.saveManual()).toBe(true);
    expect(w.continueGame('manual')).toBe(true);
    for (let i = 0; i < 35; i++) w.step(1 / 60, { ...idle, moveX: -dir });
    expect((w.player.x - edge.stopX) * dir).toBeLessThan(0);
    for (let i = 0; i < 60; i++) w.step(1 / 60, { ...idle, moveX: dir });
    expect(w.player.x).toBe(edge.stopX);
  });

  it('stops melee, muzzle shots and grenades without durability or loot at edge ' + dir, () => {
    const { w, zone, edge } = lane();
    for (const z of [zone.zMin - 39, zone.floorY, zone.zMax + 39]) {
      const a = { x: edge.stopX, z, alt: 425 };
      const b = { ...a, x: a.x + dir * 500 };
      expect(firstCover(w.activeCover(), a, b)?.box.id).toBe(edge.box.id);
      expect(meleeBlocked(w.activeCover(true), a, b)).toBe(true);
    }
    w.night.weapons.push('axe', 'pistol');
    equipWeapon(w, 'axe');
    w.step(1 / 60, { ...idle, leftClickJustPressed: true });
    for (let i = 0; i < 50; i++) w.step(1 / 60, idle);
    equipWeapon(w, 'pistol');
    w.player.mags.pistol = 4;
    const aimScreen = { x: (edge.faceX - w.cameraX) * w.cameraZoom,
      y: (zone.floorY - 52 - w.cameraY) * w.cameraZoom };
    w.step(1 / 20, { ...idle, leftClickJustPressed: true, aimScreen });
    expect(w.projectiles).toHaveLength(0);
    expect(w.drainEvents()).toContainEqual(expect.objectContaining({
      type: 'hit_spark', payload: expect.objectContaining({x: expect.closeTo(edge.faceX)}),
    }));
    w.inventory.addItem('grenade', 1);
    expect(assignGear(w,4,'grenade')).toBe(true);
    w.player.aimOffsetX = dir * 180;
    w.player.aimOffsetY = 52;
    for (let i=0;i<30;i++) w.step(1/60,idle);
    w.step(1 / 60, {...idle,leftClickJustPressed:true,aimScreen:{
      x:aimScreen.x + dir*250*w.cameraZoom, y:aimScreen.y,
    }});
    expect(w.projectiles).toHaveLength(1);
    expect(w.projectiles[0].vx * dir).toBeLessThan(0);
    for (let i = 0; i < 100; i++) w.step(1 / 60, idle);
    expect(w.drainEvents().some(ev => ev.type === 'explosion')).toBe(true);
    expect(w.activeCover().find(b => b.id === edge.box.id)).toEqual(edge.box);
    expect(edge.box.maxHp).toBeUndefined();
    expect(w.night.damage[edge.box.id]).toBeUndefined();
    expect(w.night.flags[edge.box.id]).toBeUndefined();
  });
}
