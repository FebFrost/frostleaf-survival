import { Container, Sprite, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import type { LightDef } from '../src/core/types';
import { MemoryStorage } from '../src/core/save';
import { StillLifeEffects } from '../src/engine/stillLifeEffects';
import { FirstNightWorld } from '../src/firstNight/world';
import { NightScenery } from '../src/firstNight/scenery';

vi.mock('../src/firstNight/sceneArt', () => ({
  nightSprite(root: Container, label: string, width: number, height: number) {
    const sp = root.addChild(new Sprite(Texture.WHITE));
    sp.label = label;
    sp.width = width;
    sp.height = height;
    return sp;
  },
}));

function scene(id: string) {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  const zone = w.getZone(id);
  const depth = new Container(), ground = new Container(), lights: LightDef[] = [];
  const scenery = new NightScenery(zone, {
    depth, ground, lights, effects: new StillLifeEffects(), tex: () => Texture.WHITE,
    scale: () => 1, order: (_, z) => z, zoneById: key => w.zones[key],
  });
  const draw = () => scenery.update(w.night, 1, 1/60);
  draw();
  return { zone, depth, ground, lights, scenery, draw, flags: w.night.flags };
}

it.each([
  ['fn_snow_start', 'shelter_ranger', 767, 993],
  ['fn_siding', 'shelter_siding', 770, 998],
  ['fn_woods', 'shelter_woods', 765, 996],
] as const)('%s places a cold shelter on the door and follows only its own hearth', (id, asset, x, y) => {
  const { zone, depth, lights, flags, draw } = scene(id);
  const door = zone.exits.find(e => e.targetZone === id + '_room')!;
  const house = depth.getChildByLabel(asset, true) as Sprite;
  expect([house.parent!.x, house.parent!.y]).toEqual([door.x, door.z]);
  expect([house.anchor.x, house.anchor.y]).toEqual([x/1536, y/1024]);
  expect(house.width / house.height).toBeCloseTo(1.5);
  const lamps = lights.filter(l => l.color === 0xff9235);
  expect(lamps).toHaveLength(2);
  flags.other_hearth = true;
  for (const lit of [false, true, false]) {
    flags[door.targetZone + '_hearth'] = lit;
    draw();
    expect(lamps.every(l => (l.intensity > 0) === lit)).toBe(true);
  }
});

it('keeps wood pickups in front of the lumber backdrop and hides each separately', () => {
  const { zone, depth, ground, draw, flags } = scene('fn_timber');
  const logs = ground.getChildByLabel('log_pile', true) as Sprite;
  expect([logs.x, logs.y, logs.width, logs.height]).toEqual([1350, 510, 264, 88]);
  const bundles = depth.getChildrenByLabel('firewood', true) as Sprite[];
  expect(bundles).toHaveLength(3);
  const first = bundles[0];
  expect([first.width, first.height, first.anchor.y]).toEqual([52, 39, .9653]);
  flags[zone.objects.find(o => o.x === first.parent!.x && o.items?.some(i => i.id === 'wood'))!.id] = true;
  draw();
  expect(bundles.map(b => b.parent!.visible)).toEqual([false, true, true]);
  expect(logs.visible).toBe(true);
});

it('marks an occupied cabin with a lock and no shelter crest', () => {
  const { depth, flags, draw } = scene('fn_camp');
  const lock = depth.getChildByLabel('hunter-lock', true)!;
  const crest = depth.getChildByLabel('cabin-crest', true)!;
  expect(depth.getChildByLabel('cabin', true)).toBeTruthy();
  expect(lock.visible).toBe(true);
  expect(crest.visible).toBe(false);
  flags.hunter_invited = true;
  draw();
  expect(lock.visible).toBe(false);
});

it('uses one mirrored board per edge', () => {
  const { zone, depth, scenery } = scene('fn_road');
  const signs = depth.getChildrenByLabel('edge_sign', true);
  const edges = zone.exits.filter(e => e.kind === 'edge');
  expect(edges.length).toBeGreaterThan(0);
  expect(signs).toHaveLength(edges.length);
  for (const ex of edges) {
    expect(scenery.handlesExit(ex)).toBe(true);
    const mirror = signs.find(s => s.parent!.parent!.x === ex.x)!.parent!;
    expect(mirror.scale.x).toBe(ex.x < zone.width/2 ? -1 : 1);
    expect(mirror.parent!.y).toBe(zone.zMin + 14);
  }
});

it('switches the painted hearth and its light together', () => {
  const { zone, depth, lights, flags, draw } = scene('fn_woods_room');
  const hearth = zone.objects.find(o => o.kind === 'hearth')!;
  const hot = depth.getChildByLabel('hearth_on', true)!;
  const glow = lights.find(l => l.x === hearth.x && l.radius === 235)!;
  for (const lit of [false, true, false]) {
    flags[hearth.id] = lit;
    draw();
    expect(hot.visible).toBe(lit);
    expect(glow.intensity > 0).toBe(lit);
  }
});
