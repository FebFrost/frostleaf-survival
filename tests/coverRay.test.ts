import { expect, it } from 'vitest';
import { firstCover } from '../src/core/coverRay';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { createMonster } from '../src/core/monster';
import type { ProjectileEntity } from '../src/core/types';

function setup(kind: ProjectileEntity['kind'] = 'bullet') {
  const world = new GameWorld(new MemoryStorage());
  world.enterZoneImmediate('base_exterior', 1150, 626);
  const barrel = world.activeCover().find(b => b.id === 'prop:barrel:1070:626')!;
  const zombie = createMonster('zombie', 1150, 626);
  world.getRuntime().monsters = [zombie];
  const shot: ProjectileEntity = {
    kind, uid: 'sweep', fromPlayer: kind === 'bullet' || kind === 'grenade',
    x: 1000, z: 626, alt: 52, y: 574, vx: 4000, vz: 0, vAlt: 0, vy: 0,
    damage: 30, knockback: 0, life: 1, maxLife: 1, radius: 5,
  };
  world.projectiles = [shot];
  world.player.invulnTimer = 0;
  return { world, shot, zombie, barrel };
}

it.each([20, 30, 60, 120])('blocks a round before the zombie at %i Hz and damages the prop once', fps => {
  const { world, zombie, barrel } = setup();
  for (let i = 0; i < fps / 5; i++) world['updateProjectiles'](1 / fps);
  expect(world.projectiles).toHaveLength(0);
  expect(zombie.hp).toBe(zombie.maxHp);
  expect(world.getCoverHp(barrel.id)).toBe(barrel.maxHp! - 30);
  const hits = world.drainEvents().filter(e => e.type === 'cover_hit');
  expect(hits).toHaveLength(1);
  expect(hits[0].payload?.x).toBeCloseTo(barrel.xMin);
  expect(hits[0].payload?.y).toBeCloseTo(574);
});

it.each(['stone', 'coldlight'] as const)('intercepts %s but still detects a player in front on a short final frame', kind => {
  const { world, shot, barrel } = setup(kind);
  const hp = world.player.hp;
  world['updateProjectiles'](0.05);
  expect(world.player.hp).toBe(hp);
  expect(world.getCoverHp(barrel.id)).toBe(barrel.maxHp! - 30);
  world.player.x = 1022;
  world.projectiles = [{ ...shot, life: 0.01 }];
  world['updateProjectiles'](0.05);
  expect(world.player.hp).toBe(hp - 30);
  expect(world.getCoverHp(barrel.id)).toBe(barrel.maxHp! - 30);
});

it('checks the segment behind the muzzle and allows passage only after the breaking shot', () => {
  const { world, shot, barrel, zombie } = setup();
  shot.origin = { x: barrel.xMin - 12, alt: 52, z: 626 };
  shot.x = barrel.xMin + 22;
  shot.damage = 100;
  world['updateProjectiles'](0.05);
  expect(world.drainEvents().find(e => e.type === 'cover_hit')?.payload?.x).toBeCloseTo(barrel.xMin);
  expect(world.getCoverHp(barrel.id)).toBe(0);
  expect(zombie.hp).toBe(zombie.maxHp);
  world.projectiles.push({ ...shot, damage: 10 });
  world['updateProjectiles'](0.05);
  expect(zombie.hp).toBe(zombie.maxHp - 10);
});

it.each([20, 120])('blocks a throw next to a barrel before the grenade clears its rim at %i Hz', fps => {
  const { world, barrel } = setup();
  world.projectiles = [];
  world.player.x = barrel.xMin - 17;
  world.player.facing = 1;
  expect(world.throwGrenade()).toBe(true);
  world['updateProjectiles'](1 / fps);
  expect(world.projectiles[0].x).toBeLessThan(barrel.xMin);
  expect(world.projectiles[0].vx).toBeLessThan(0);
});

it('reflects grenades from a side or deck without dealing contact damage', () => {
  const { world, shot, barrel } = setup('grenade');
  world['updateProjectiles'](0.05);
  expect(shot.vx).toBeLessThan(0);
  expect(shot.x).toBeLessThan(barrel.xMin);
  expect(world.getCoverHp(barrel.id)).toBe(barrel.maxHp);
  Object.assign(shot, { x: 510, z: 535, alt: 94, vx: 0, vAlt: -600 });
  world['updateProjectiles'](0.05);
  expect(shot.vAlt).toBeGreaterThan(0);
  expect(shot.alt).toBeGreaterThanOrEqual(84);
});

it('requires overlapping intervals in depth and altitude and finds the nearest cover in either direction', () => {
  const { barrel } = setup();
  const a = { x: 1000, z: 626, alt: 52 };
  const b = { ...a, x: 1200 };
  const second = { ...barrel, id: 'other', xMin: 1140, xMax: 1141 };
  expect(firstCover([second, barrel], a, b)?.box).toBe(barrel);
  expect(firstCover([barrel, second], b, a)?.box).toBe(second);
  expect(firstCover([barrel], a, { ...b, z: 700 })).toBeUndefined();
  expect(firstCover([barrel], a, { ...b, alt: 200 })).toBeUndefined();
  expect(firstCover([{ ...barrel, solid: false, stationId: 'desk' }], { ...a, x: 1070 }, b)).toBeUndefined();
});

it.each([20, 60, 120])('releases a throw from inside the forest post at %i Hz', fps => {
  const w = new GameWorld(new MemoryStorage());
  w.enterZoneImmediate('frost_forest', 537, 549);
  expect(w.throwGrenade()).toBe(true);
  let prev = 537;
  for (let i = 1; i <= fps; i++) {
    w['updateProjectiles'](1 / fps);
    if (i === 1 || i % (fps / 2) === 0) {
      const grenade = w.projectiles[0];
      expect(grenade.x).toBeGreaterThan(prev);
      prev = grenade.x;
    }
  }
});

it('permits outward shots from inside a post or deck, and sparks once on an incoming shot', () => {
  const { world, shot } = setup();
  world.enterZoneImmediate('frost_forest', 537, 549);
  world.getRuntime().monsters = [];
  const inside = { x: 537, z: 549, alt: 52 };
  const outside = { ...inside, x: 500 };
  const cover = world.activeCover();
  expect(firstCover(cover, inside, outside)).toBeUndefined();
  const post = firstCover(cover, outside, inside)!.box;
  const deck = { x: 660, z: 524, alt: 75 };
  const high = { ...deck, alt: 110 };
  expect(firstCover(cover, deck, high)).toBeUndefined();
  expect(firstCover(cover, high, deck)?.box.top).toBe(84);
  world.drainEvents();
  world.projectiles = [{ ...shot, ...outside, vx: 1000 }];
  world['updateProjectiles'](0.05);
  expect(world.projectiles).toHaveLength(0);
  expect(world.drainEvents()).toEqual([{ type: 'hit_spark', payload: {
    x: post.xMin, y: 549 - 52, color: 0xffd166,
  } }]);
  expect(world.getCoverHp(post.id)).toBeUndefined();
});
