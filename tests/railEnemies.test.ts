import { describe, expect, it } from 'vitest';
import { applyDamageToMonster, createMonster, MONSTER_SPECS, rollMonsterDrops } from '../src/core/monster';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { railFrame, railTextures } from '../src/engine/railEnemyArt';

function encounter(kind: 'clacker' | 'wisp', x = 600, z = 585) {
  const world = new GameWorld(new MemoryStorage());
  world.enterZoneImmediate('desolate_highway', 800, 585);
  const m = createMonster(kind, x, z);
  world.getRuntime().monsters = [m];
  const player = world.player;
  player.invulnTimer = 0;
  const hp = player.hp;
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      world['updateMonsters'](1 / 60);
      world['updateProjectiles'](1 / 60);
    }
  };
  return { world, m, tick, player, hp };
}

describe('White Line enemies', () => {
  it.each([600, 1000])('telegraphs then charges from %i, hitting once before braking', x => {
    const { m, player, hp, tick } = encounter('clacker', x);
    tick(40);
    expect([m.state, m.x, player.hp]).toEqual(['windup', x, hp]);
    expect(railFrame(m)).toBe('clacker_brace');
    tick(6);
    expect(railFrame(m)).toBe('clacker_dash');
    applyDamageToMonster(m, 1, 1, 300);
    expect(m.state).toBe('attack');
    tick(20);
    expect(player.hp).toBe(hp - m.damage);
    const stopped = m.x;
    player.invulnTimer = 0;
    tick(12);
    expect([m.x, player.hp]).toEqual([stopped, hp - m.damage]);
  });

  it.each(['z', 'alt'] as const)('lets a player dodge a locked dash on %s', axis => {
    const { m, player, hp, tick } = encounter('clacker');
    tick(1);
    player[axis] += 55;
    tick(80);
    expect([m.x, m.z, player.hp]).toEqual([880, 585, hp]);
  });

  it('aligns in depth before bracing', () => {
    const { m, tick } = encounter('clacker', 600, 490);
    tick(1);
    expect(m.state).toBe('chase');
    tick(166);
    expect(m.z).toBeGreaterThanOrEqual(567);
  });

  it.each([false, true])('fires along the warned 3D ray, dodge=%s', dodge => {
    const { world, m, player, hp, tick } = encounter('wisp', 1080, 555);
    tick(1);
    expect(railFrame(m)).toBe('wisp_cast');
    if (dodge) player.z += 60;
    tick(48);
    expect(world.projectiles).toHaveLength(0);
    tick(6);
    expect(world.projectiles).toHaveLength(1);
    const shot = world.projectiles[0];
    expect(shot.kind).toBe('coldlight');
    const t = (800 - shot.x) / shot.vx;
    expect(shot.z + shot.vz * t).toBeCloseTo(585);
    expect(shot.alt + shot.vAlt * t).toBeCloseTo(40);
    tick(105);
    expect(player.hp).toBe(dodge ? hp : hp - m.damage);
    expect(world.projectiles).toHaveLength(0);
    expect(m.alt).toBeGreaterThanOrEqual(40);
  });

  it('interrupts casting and falls to the ground on death', () => {
    const { world, m, tick } = encounter('wisp');
    tick(47);
    applyDamageToMonster(m, 1, 1, 10);
    tick(12);
    expect(world.projectiles).toHaveLength(0);
    applyDamageToMonster(m, 1000, 1, 10);
    tick(24);
    expect([railFrame(m), m.alt, m.y]).toEqual(['wisp_dead', 0, m.z]);
    tick(20);
    expect(world.getRuntime().monsters).toHaveLength(0);
  });

  it.each(['wisp', 'clacker'] as const)('uses isolated frames and rolls %s loot', kind => {
    const { m, tick } = encounter(kind);
    expect(rollMonsterDrops(kind, () => 0)).toEqual(
      MONSTER_SPECS[kind].drops.map(d => ({ id: d.id, count: d.min })),
    );
    for (let i = 0; i < 240; i++) {
      tick(1);
      expect(railTextures[railFrame(m)]).toMatch(/^\.\/assets\/white_line_creatures\//);
    }
  });
});
