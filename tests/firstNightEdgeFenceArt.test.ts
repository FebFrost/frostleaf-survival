import { Container, Sprite, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { StillLifeEffects } from '../src/engine/stillLifeEffects';
import { NightScenery } from '../src/firstNight/scenery';
import { createSnow } from '../src/firstNight/snow';
import { createTutorial } from '../src/firstNight/tutorial';
import { closedEdges } from '../src/firstNight/closedEdges';
import type { NightZone } from '../src/firstNight/contracts';

vi.mock('../src/firstNight/sceneArt', () => ({
  nightSprite(root: Container, label: string, width: number, height: number) {
    const sp = root.addChild(new Sprite(Texture.WHITE));
    sp.label = label;
    sp.width = width;
    sp.height = height;
    return sp;
  },
}));

function draw(zone: NightZone) {
  const depth = new Container(), ground = new Container();
  const mount = () => new NightScenery(zone, {
    depth, ground, lights: [], effects: new StillLifeEffects(), tex: () => Texture.WHITE,
    order: (_, z) => z - 1, scale: () => .88, zoneById: () => undefined,
  });
  const scene = mount();
  const fences = () => depth.getChildrenByLabel('edge_fence', true) as Sprite[];
  return { depth, ground, mount, scene, fences };
}

it.each([1, 2, 7, 17])('matches woods exits and disposes both end caps on seed %i', seed => {
  const zone = createSnow(seed).zones.fn_woods;
  const { depth, ground, scene, fences, mount } = draw(zone);
  const signs = depth.getChildrenByLabel('edge_sign', true);
  expect(signs.length + fences().length).toBe(2);
  expect(fences()).toHaveLength(closedEdges(zone).length);
  const before = fences();
  scene.destroy();
  expect(before.every(sp => sp.destroyed)).toBe(true);
  expect(depth.children).toHaveLength(0);
  expect(ground.children).toHaveLength(0);
  const next = mount();
  expect(fences()).toHaveLength(before.length);
  next.destroy();
});

it('retains a gated side exit and ignores an indoor zone', () => {
  const zones = createSnow(1).zones;
  const zone = zones.fn_woods;
  const edge = zone.exits.find(ex => ex.kind === 'edge')!;
  edge.requires = ['locked'];
  const { depth, fences } = draw(zone);
  expect(fences()).toHaveLength(1);
  expect(depth.getChildrenByLabel('edge_sign', true)).toHaveLength(1);
  expect(draw(zones.fn_woods_room).fences()).toHaveLength(0);
});

it('registers the painted shoes to both lane limits without clipping the posts or covering the player', () => {
  const snow = createSnow(1217);
  const tutorial = createTutorial(snow.spawn);
  const spans = new Set<number>();
  for (const zone of [...Object.values(snow.zones), tutorial.zones.fn_crossing]) {
    if (zone.zoneType !== 'outdoor') continue;
    const { fences, scene } = draw(zone);
    const edges = closedEdges(zone);
    expect(fences()).toHaveLength(edges.length);
    for (const edge of edges) {
      const sp = fences().find(node => node.parent?.label === edge.box.id)!;
      const foot = sp.parent!;
      const dir = edge.side === 'left' ? -1 : 1;
      spans.add(edge.zMax - edge.zMin);
      expect(foot.scale.x).toBeCloseTo(dir * foot.scale.y);
      expect(foot.zIndex).toBeLessThan(edge.zMin);
      expect(sp.width / sp.height).toBeCloseTo(220 / 652);
      const x = (u: number) => foot.x + (u / 220 - sp.anchor.x) * sp.width * foot.scale.x;
      const z = (v: number) => foot.y + (v / 652 - sp.anchor.y) * sp.height * foot.scale.y;
      expect(z(635)).toBeCloseTo(edge.zMax);
      expect(z(280)).toBeCloseTo(edge.zMin);
      expect(x(211)).toBeCloseTo(dir < 0 ? 0 : zone.width);
      // Keep the full player footprint beyond the steel shoe in every lane.
      const gap = (x(14) - edge.stopX) * dir;
      expect(gap).toBeGreaterThanOrEqual(17 - 1e-6);
      expect(gap).toBeLessThan(18);
      for (const u of [1, 210]) {
        expect(x(u)).toBeGreaterThan(0);
        expect(x(u)).toBeLessThan(zone.width);
      }
      // The near post's wide snow shoe starts at row 590, below a back
      // door. At and above row 280 its closest opaque pixel is column 13.
      for (const ex of zone.exits) {
        if (ex.kind === 'door') expect(Math.abs(ex.x - x(13))).toBeGreaterThan(24);
      }
    }
    scene.destroy();
  }
  expect(spans.size).toBeGreaterThanOrEqual(5);
});
