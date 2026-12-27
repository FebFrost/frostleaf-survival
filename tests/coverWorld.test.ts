import { expect, it } from 'vitest';
import { createMonster } from '../src/core/monster';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { CONFIG } from '../src/data/config';
import { ZONE_LIST } from '../src/data/zones';
import { coverForZone } from '../src/data/cover';
import { moveWithCover } from '../src/core/coverMotion';

const idle = new InputManager().sampleAndReset();
const barrel = 'prop:barrel:1070:626';
const raisedBarrel = 'prop:barrel:1260:603';

it.each([20, 30, 60, 120])('walks under the yard barrel but stops and damages it on the deck at %i Hz', fps => {
  const w = new GameWorld(new MemoryStorage());
  w.enterZoneImmediate('white_yard', 1180, 603);
  w.getRuntime().monsters = [];
  for (let i = 0; i < fps * 1.5; i++) w.step(1 / fps, { ...idle, moveX: 1 });
  expect(w.player.x).toBeGreaterThan(1366);
  expect(w.player.alt).toBe(0);
  w.enterZoneImmediate('white_yard', 1180, 603, 78);
  for (let i = 0; i < fps; i++) w.step(1 / fps, { ...idle, moveX: 1 });
  const box = w.activeCover().find(b => b.id === raisedBarrel)!;
  expect(w.player.x).toBeCloseTo(box.xMin - CONFIG.PLAYER_WIDTH / 2);
  expect(w.player.alt).toBe(78);
  w.step(1 / fps, { ...idle, leftClickJustPressed: true });
  expect(w.getCoverHp(raisedBarrel)).toBe(47);
  for (let i = 0; i < fps; i++) w.step(1 / fps, idle);
  w.step(1 / fps, { ...idle, jumpJustPressed: true, downHeld: true });
  for (let i = 0; i < fps; i++) w.step(1 / fps, idle);
  expect(w.player.alt).toBe(0);
  w.step(1 / fps, { ...idle, leftClickJustPressed: true });
  expect(w.getCoverHp(raisedBarrel)).toBe(47);
});

it('does not land inside a barrel when jumping directly underneath it', () => {
  const w = new GameWorld(new MemoryStorage());
  w.enterZoneImmediate('white_yard', 1260, 603);
  w.getRuntime().monsters = [];
  for (let i = 0; i < 60; i++) w.step(1 / 60, { ...idle, jumpJustPressed: i === 0 });
  expect(w.player.alt).toBe(0);
});

it('lets tall enemies travel below every raised prop while keeping the upper lane solid', () => {
  const raised = ZONE_LIST.flatMap(zone => coverForZone(zone).filter(b => b.propIndex != null && b.solid && b.bottom > 0));
  expect(raised.some(b => b.id === raisedBarrel)).toBe(true);
  for (const b of raised) {
    const z = (b.zMin + b.zMax) / 2;
    const sweep = (alt: number) => moveWithCover([b], { x: b.xMin - 50, z, alt },
      { x: b.xMax + 50, z, alt }, 15, 100, false);
    expect(sweep(0).x, b.id).toBeCloseTo(b.xMax + 50);
    expect(sweep(b.bottom).x, b.id).toBeCloseTo(b.xMin - 15);
  }
});

it('lets a zombie chase through the ground lane directly beneath the yard barrel', () => {
  const w = new GameWorld(new MemoryStorage());
  w.enterZoneImmediate('white_yard', 1390, 603);
  const zombie = createMonster('zombie', 1190, 603);
  zombie.laneOffset = 0;
  w.getRuntime().monsters = [zombie];
  for (let i = 0; i < 120; i++) w.step(1 / 60, idle);
  expect(zombie.x).toBeGreaterThan(1300);
  expect(zombie.alt).toBe(0);
});

function setup() {
  const storage = new MemoryStorage();
  const world = new GameWorld(storage);
  world.enterZoneImmediate('base_exterior', 1010, 626);
  world.getRuntime().monsters = [];
  const box = world.activeCover().find(b => b.id === barrel)!;
  return { world, storage, box };
}

it.each([20, 30, 60, 120])('stops at a barrel, jumps on it and walks off at %i Hz', fps => {
  const { world: w, box } = setup();
  const p = w.player;
  for (let i = 0; i < fps; i++) w.step(1 / fps, { ...idle, moveX: 1 });
  expect(p.x).toBeCloseTo(box.xMin - CONFIG.PLAYER_WIDTH / 2);
  expect(p.vx).toBe(0);
  for (let i = 0; i < fps; i++) {
    w.step(1 / fps, { ...idle, jumpJustPressed: !i, moveX: p.x < 1050 ? 1 : 0 });
  }
  expect(p.alt).toBeCloseTo(box.top);
  expect(p.onGround).toBe(true);
  w.step(1 / fps, { ...idle, jumpJustPressed: true, downHeld: true });
  expect(p.alt).toBeCloseTo(box.top);
  for (let i = 0; i < fps; i++) w.step(1 / fps, { ...idle, moveX: 1 });
  expect(p.x).toBeGreaterThan(box.xMax);
  expect(p.alt).toBe(0);
});

it('blocks each swing through the breaking blow, then opens the lane, including after reload', () => {
  const { world: w, storage, box } = setup();
  const zombie = createMonster('zombie', 1110, 626);
  w.getRuntime().monsters = [zombie];
  const hp = zombie.hp;
  for (const remaining of [47, 19, 0]) {
    w['performMeleeAttack']();
    expect(zombie.hp).toBe(hp);
    expect(w.getCoverHp(barrel)).toBe(remaining);
    const hits = w.drainEvents().filter(e => e.type === 'cover_hit');
    expect(hits).toHaveLength(1);
    expect(hits[0].payload).toMatchObject({
      id: barrel, x: box.xMin, y: 626 - 38, hp: remaining, maxHp: 75, destroyed: !remaining,
    });
    if (remaining === 47) w.saveToSlot(2);
  }
  w['performMeleeAttack']();
  expect(zombie.hp).toBeLessThan(hp);
  expect(w.drainEvents().some(e => e.type === 'cover_hit')).toBe(false);
  w.enterZoneImmediate('base_1f', 460);
  expect(w.getCoverHp(barrel)).toBeUndefined();
  w.saveToSlot(5);
  const loaded = new GameWorld(storage);
  expect(loaded.loadFromSlot(5)).toBe(true);
  loaded.enterZoneImmediate('base_exterior', 1010, 626);
  expect(loaded.getCoverHp(barrel)).toBe(0);
  for (let i = 0; i < 60; i++) loaded.step(1 / 60, { ...idle, moveX: 1 });
  expect(loaded.player.x).toBeGreaterThan(box.xMax);
  expect(loaded.loadFromSlot(2)).toBe(true);
  expect(loaded.getCoverHp(barrel)).toBe(47);
});

it('ignores melee outside depth and height and lets a crowbar damage only the forward side', () => {
  const { world: w } = setup();
  w.player.weaponSlot = 4;
  for (const [z, alt, facing] of [[570, 0, 1], [626, 90, 1], [626, 0, -1]]) {
    Object.assign(w.player, { z, alt, facing });
    w['performMeleeAttack']();
    expect(w.getCoverHp(barrel)).toBe(75);
  }
  w.player.facing = 1;
  w['performMeleeAttack']();
  expect(w.getCoverHp(barrel)).toBe(56);
});

it('uses intact cover for the entire blast and never applies negative durability', () => {
  const { world: w, box } = setup();
  const behind = createMonster('zombie', 1115, 626);
  const exposed = createMonster('zombie', 1000, 626);
  w.getRuntime().monsters = [behind, exposed];
  const hp = behind.hp;
  w['explodeGrenade']({
    uid: 'blast', kind: 'grenade', fromPlayer: true, x: box.xMin - 1, z: 626, alt: 6, y: 620,
    vx: 0, vz: 0, vy: 0, vAlt: 0, life: 0, maxLife: 1, damage: CONFIG.GRENADE_DAMAGE,
    radius: 6, knockback: 0,
  });
  expect(behind.hp).toBe(hp);
  expect(exposed.hp).toBeLessThan(hp);
  expect(w.getCoverHp(barrel)).toBe(0);
  w.damageCover(box, 100, 0, 0);
  expect(w.drainEvents().filter(e => e.type === 'cover_hit')).toHaveLength(1);
});

it('restores old saves with intact obstacles and clamps only known destructible ids', () => {
  const { world: w } = setup();
  const save = w.captureSave();
  delete save.zones.base_exterior.coverHp;
  w.saveManager.save(1, save);
  w.loadFromSlot(1);
  expect(w.getCoverHp(barrel)).toBe(75);
  for (const hp of [-30, 500]) {
    save.zones.base_exterior.coverHp = { [barrel]: hp, obsolete: 0 };
    w.saveManager.save(1, save);
    w.loadFromSlot(1);
    expect(w.getCoverHp(barrel)).toBe(hp < 0 ? 0 : 75);
    expect(w.getCoverHp('obsolete')).toBeUndefined();
  }
});
