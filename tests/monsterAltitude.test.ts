import { describe, expect, it } from 'vitest';
import { createMonster } from '../src/core/monster';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { CONFIG } from '../src/data/config';

function setup() {
  const world = new GameWorld(new MemoryStorage());
  world.enterZoneImmediate('village_house', 520, 556, 84);
  const hound = createMonster('hound', 480, 556);
  world.getRuntime().monsters = [hound];
  world.drainEvents();
  // Advance only AI so player gravity cannot move the altitude boundary under test.
  const tick = () => world['updateMonsters'](1 / 60);
  const barks = () => world.drainEvents().filter(e => e.type === 'sfx' && e.payload?.name === 'monster_hound');
  return { player: world.player, hound, tick, barks };
}

describe('Monster target retention while waiting below a platform', () => {
  it.each([0, 1])('rechecks melee reach after windup at the altitude cap plus %i', offset => {
    const { player, hound, tick } = setup();
    // Isolate the height threshold from the loft deck between the two bodies.
    player.z = hound.z = 615;
    const hp = player.hp;
    player.alt = CONFIG.MONSTER_ATTACK_ALT_RANGE;
    tick();
    expect(hound.state).toBe('windup');
    player.alt += offset;
    const frames = Math.ceil(hound.windupTimer * 60) + 1;
    for (let i = 0; i < frames; i++) tick();
    expect(hound.state).toBe('attack');
    expect(player.hp).toBe(offset === 0 ? hp - hound.damage : hp);
  });

  it('uses the wider stop zone only after closing in, then resumes silently', () => {
    const { player, hound, tick, barks } = setup();
    tick();
    expect(hound.state).toBe('chase');
    expect(barks()).toHaveLength(1);
    tick();
    expect(hound.state).toBe('idle');
    player.x += 15;
    for (let i = 0; i < 480; i++) tick();
    expect(hound.vx).toBe(0);
    expect(hound.vz).toBe(0);
    expect(hound.voiceCooldown).toBe(0);
    player.x += 35;
    tick();
    expect(hound.state).toBe('chase');
    expect(barks()).toHaveLength(0);
  });

  it('retains a waiting target through the loss threshold and requires detection range after loss', () => {
    const { player, hound, tick } = setup();
    hound.x = player.x;
    player.alt = CONFIG.MONSTER_DETECT_ALT_RANGE;
    tick();
    expect(hound.state).toBe('idle');
    player.alt = CONFIG.MONSTER_LOSE_ALT_RANGE;
    tick();
    player.x += 100;
    tick();
    expect(hound.state).toBe('chase');
    player.alt++;
    tick();
    expect(hound.state).toBe('idle');
    player.alt = CONFIG.MONSTER_DETECT_ALT_RANGE + 1;
    tick();
    expect(hound.state).toBe('idle');
    player.alt--;
    tick();
    expect(hound.state).toBe('chase');
  });

  it('shares voice cooldown across lost targets, renewed pursuit and attack windup', () => {
    const { player, hound, tick, barks } = setup();
    player.x += 100;
    tick();
    expect(barks()).toHaveLength(1);
    player.alt = CONFIG.MONSTER_LOSE_ALT_RANGE + 1;
    tick();
    player.alt = 0;
    tick();
    expect(hound.state).toBe('chase');
    player.x = hound.x;
    tick();
    expect(hound.state).toBe('windup');
    expect(barks()).toHaveLength(0);
  });
});
