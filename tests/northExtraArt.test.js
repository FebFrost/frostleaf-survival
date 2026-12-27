import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { it, expect } from 'vitest';
import { northTextures } from '../src/engine/northExtraArt';
import { northCivilians, northInfected } from '../src/core/northExtra';
import { createMonster, MONSTER_SPECS } from '../src/core/monster';
import { HD2DRenderer } from '../src/engine/renderer';

it('ships 114 unique north frames and selects every pose at runtime', () => {
  const seen = new Set();
  const digests = new Set();
  const renderer = new HD2DRenderer();
  for (const kind of [...northCivilians, ...northInfected]) {
    const m = createMonster(kind, 100, 550);
    const spec = MONSTER_SPECS[kind];
    for (const state of ['idle', 'patrol', 'windup', 'attack', 'dead']) {
      m.state = state;
      m.vx = state === 'patrol' ? 25 : 0;
      for (let i = 0; i < 60; i++) {
        m.animTime = i / 48;
        m.attackCooldown = spec.attackCooldown * (1 - 0.35 * i / 60);
        m.windupTimer = spec.windupDuration * (1 - i / 60);
        m.deathTimer = 0.7 - i / 100;
        const key = renderer.pickMonsterTexKey(m);
        expect(key.startsWith('north_' + kind + '_')).toBe(true);
        seen.add(key);
      }
    }
  }
  expect(seen).toEqual(new Set(Object.keys(northTextures)));
  for (const key of seen) {
    const file = readFileSync(new URL('../public/' + northTextures[key], import.meta.url));
    expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([file.readUInt32BE(16), file.readUInt32BE(20), file[24], file[25]]).toEqual([256, 256, 8, 6]);
    digests.add(createHash('sha256').update(file).digest('hex'));
  }
  expect(digests.size).toBe(114);
});
