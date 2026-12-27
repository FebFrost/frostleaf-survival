import { Container, Sprite, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { FirstNightWorld } from '../src/firstNight/world';
import { MemoryStorage } from '../src/core/save';
import { timber } from '../src/firstNight/hallBarrier';

vi.mock('../src/firstNight/sceneArt', () => ({
  nightSprite(root: Container, asset: string, w: number, h: number) {
    const sp = root.addChild(new Sprite(Texture.WHITE));
    sp.label = asset;
    sp.anchor.set(.5, 1);
    sp.width = w;
    sp.height = h;
    return sp;
  },
}));

function scene() {
  const w = new FirstNightWorld(new MemoryStorage());
  const zone = w.getZone();
  const o = zone.objects.find(obj => obj.id === 'fn_boards')!;
  const root = new Container(), floor = new Container();
  const update = timber(root, floor, zone, o, () => Texture.WHITE, () => 1);
  const wall = root.getChildAt<Container>(0);
  const art = wall.getChildAt<Sprite>(0);
  const debris = () => floor.children[0].children.filter(c => c instanceof Sprite && c.visible);
  const tick = (dt = 1/60) => update(w.night, 0, dt);
  return { w, root, wall, art, debris, tick };
}

it('places the original upright image across the complete blocked lane without skew', () => {
  const { root, wall, art, tick, debris } = scene();
  tick();
  expect(art.label).toBe('hall_barricade');
  expect(art.width / art.height).toBeCloseTo(1 / 3);
  expect([root.x, art.skew.x, art.skew.y, wall.rotation]).toEqual([622, 0, 0, 0]);
  for (const [pixel, z] of [[265, 490], [636, 640]]) {
    expect(root.y + wall.y + art.height * pixel / 648).toBeCloseTo(z);
  }
  expect(debris()).toHaveLength(0);
});

it('flashes, retains the fracture, then clears the entire obstacle on the second blow', () => {
  const { w, wall, art, tick, debris } = scene();
  tick();
  const restX = wall.x;
  w.hitObject('fn_boards', 1);
  tick(1);
  expect(art.tint).toBe(0xffb36b);
  tick();
  expect(wall.x).toBeCloseTo(restX);
  expect(wall.visible && wall.children[1].visible).toBe(true);
  expect(debris()).toHaveLength(3);
  w.hitObject('fn_boards', 1);
  tick(1);
  tick();
  expect(wall.visible).toBe(false);
  expect(debris()).toHaveLength(14);
  expect(debris().every(c => c.y >= 0 && c.y <= 150)).toBe(true);
});

it('loads settled fragments without replaying an impact and restores the intact sprite on reset', () => {
  const { w, wall, tick, debris } = scene();
  w.night.flags.fn_boards = true;
  tick();
  expect(debris().every(c => c.y >= 0)).toBe(true);
  delete w.night.flags.fn_boards;
  tick();
  expect(wall.visible).toBe(true);
  expect(debris()).toHaveLength(0);
});
