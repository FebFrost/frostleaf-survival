import { describe, expect, it, vi } from 'vitest';
import { createMonster } from '../src/core/monster';
import { MemoryStorage } from '../src/core/save';
import type { MonsterKind } from '../src/core/types';
import { GameWorld } from '../src/core/world';
import type { CoverBox } from '../src/data/cover';

const wall: CoverBox = {
  id: 'thin-wall', xMin: 498, xMax: 502, zMin: 548, zMax: 612, bottom: 0, top: 80, solid: true,
};

function encounter(kind: MonsterKind, enemyX: number, playerX: number, fps = 60) {
  const world = new GameWorld(new MemoryStorage());
  world.enterZoneImmediate('base_exterior', playerX, 580);
  const enemy = createMonster(kind, enemyX, 580);
  enemy.laneOffset = 0;
  world.getRuntime().monsters = [enemy];
  const cover = vi.spyOn(world, 'activeCover').mockReturnValue([wall]);
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) world['updateMonsters'](1 / fps);
  };
  return { enemy, player: world.player, cover, tick };
}

describe('Enemy cover interactions', () => {
  it.each([20, 60, 120])('stops a committed charge at a thin barrier at %i Hz', fps => {
    const { enemy, tick, player } = encounter('clacker', 390, 520, fps);
    const hp = player.hp;
    tick(fps);
    expect(enemy.x).toBeCloseTo(wall.xMin - enemy.width * 0.4);
    expect([enemy.state, enemy.vx, player.hp]).toEqual(['idle', 0, hp]);
    expect(enemy.attackCooldown).toBeGreaterThan(0);
  });

  it('respects cover even when the charge would make contact before entering it', () => {
    const { tick, player } = encounter('clacker', 390, 510, 60);
    const hp = player.hp;
    tick(60);
    expect(player.hp).toBe(hp);
  });

  it('stops the chase animation and resumes only when the path opens', () => {
    const { enemy, tick, cover } = encounter('hound', 380, 640);
    tick(70);
    expect(enemy.x).toBeLessThan(wall.xMin);
    expect([enemy.state, enemy.vx, enemy.vz]).toEqual(['idle', 0, 0]);
    cover.mockReturnValue([]);
    tick(20);
    expect(enemy.x).toBeGreaterThan(wall.xMax);
    expect(enemy.state).toBe('chase');
  });

  it.each(['zombie', 'blackice', 'mask'] as const)('rechecks occlusion at %s strike time', kind => {
    const { enemy, tick, player, cover } = encounter(kind, 478, 520);
    const hp = player.hp;
    cover.mockReturnValue([]);
    tick(1);
    expect(enemy.state).toBe('windup');
    cover.mockReturnValue([wall]);
    tick(60);
    expect(player.hp).toBe(hp);
    expect(enemy.x).toBeLessThan(wall.xMin);
  });

  it('lets a charge pass in a different depth lane', () => {
    const { enemy, player, tick, cover } = encounter('clacker', 390, 560);
    cover.mockReturnValue([{ ...wall, zMin: 510, zMax: 540 }]);
    const hp = player.hp;
    tick(60);
    expect(player.hp).toBe(hp - enemy.damage);
  });

  it('clips knockback and leaves the tangential chase axis free', () => {
    const { enemy, player, tick } = encounter('zombie', 470, 600, 20);
    Object.assign(enemy, { stunTimer: 0.08, vx: 1300, state: 'stun' });
    tick(2);
    expect(enemy.x).toBeLessThan(wall.xMin);
    expect(enemy.vx).toBe(0);
    player.z = 630;
    tick(6);
    expect(enemy.z).toBeGreaterThan(580);
    expect(enemy.vz).toBeGreaterThan(0);
    expect(enemy.vx).toBe(0);
  });
});
