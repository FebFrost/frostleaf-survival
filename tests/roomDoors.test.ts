import { Sprite, Texture, TextureSource } from 'pixi.js';
import { expect, it } from 'vitest';
import { ZONE_DEFS } from '../src/data/zones';
import { roomWall } from '../src/engine/roomDoors';

it.each([
  ['village_house', 335],
  ['abandoned_hospital', 376],
  ['base_1f', 0],
] as const)('anchors the painted exit and repeats only windows in %s', (id, center) => {
  const zone = ZONE_DEFS[id];
  const texture = new Texture({ source: new TextureSource({ width: 1280, height: 720 }) });
  const wall = roomWall(zone, texture)!;
  const strips = wall.children.filter((s): s is Sprite => s instanceof Sprite && s.texture.height > 500);
  const doorway = strips.filter(s => s.texture.frame.x <= center && s.scale.x > 0);
  expect(doorway).toHaveLength(1);
  const doorX = doorway[0].x + center * doorway[0].scale.x;
  expect(Math.abs(doorX - zone.exits.find(e => e.kind === 'door')!.x)).toBeLessThan(1);
  expect(Math.max(...strips.map(s => Math.max(s.x, s.x + s.texture.width * s.scale.x)))).toBeGreaterThanOrEqual(zone.width);
  wall.destroy({ children: true, texture: true, textureSource: false });
  expect(texture.source.destroyed).toBe(false);
});

it('keeps beds longer than tables at the same depth', () => {
  const props = Object.values(ZONE_DEFS).flatMap(z => z.props);
  const longestTable = Math.max(...props.filter(p => p.type === 'table').map(p => p.width));
  for (const bed of props.filter(p => p.type === 'bed' || p.type === 'hospital_bed')) {
    expect(bed.width).toBeGreaterThan(longestTable * 1.5);
  }
});
