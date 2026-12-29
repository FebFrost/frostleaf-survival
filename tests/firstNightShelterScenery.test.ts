import { Container, Sprite, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import type { LightDef } from '../src/core/types';
import { MemoryStorage } from '../src/core/save';
import { StillLifeEffects } from '../src/engine/stillLifeEffects';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignGear } from '../src/firstNight/combat';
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

function scene(id: string, world?: FirstNightWorld) {
  const w = world ?? new FirstNightWorld(new MemoryStorage());
  if (!world) w.startNew(1217);
  const zone = w.getZone(id);
  const depth = new Container(), ground = new Container(), lights: LightDef[] = [];
  const scenery = new NightScenery(zone, {
    depth, ground, lights, effects: new StillLifeEffects(), tex: () => Texture.WHITE,
    scale: () => id === 'fn_timber' ? .91 : 1, order: (_, z) => z, zoneById: key => w.zones[key],
  });
  const draw = () => scenery.update(w.night, 1, 1/60);
  draw();
  return { w, zone, depth, ground, lights, scenery, draw, flags: w.night.flags };
}

it.each(['fn_snow_start_room', 'fn_siding_room', 'fn_woods_room'])('%s pulses both markers and moves emphasis to the existing mattress', id => {
  const { w, zone, depth, lights, scenery, draw } = scene(id);
  const terminal = depth.getChildByLabel('home-glint', true)!;
  const bed = depth.getChildByLabel('bed-glint', true)!;
  const lamp = (x: number) => lights.find(l => l.x === x)!;
  expect(zone.props.filter(p => p.type === 'bed')).toHaveLength(1);
  expect(depth.getChildrenByLabel('terminal', true)).toHaveLength(1);
  expect(bed.parent!.children).toEqual([bed]);
  expect([bed.parent!.x + bed.x, bed.parent!.y + bed.y]).toEqual([152, 482]);
  expect([terminal.visible, bed.visible]).toEqual([true, true]);
  expect(terminal.alpha).toBeGreaterThan(bed.alpha);
  expect(lamp(324).intensity).toBeGreaterThan(0);
  expect(lamp(152).intensity).toBe(0);
  const initial = terminal.alpha, weak = bed.alpha;
  scenery.update(w.night, 1.5, 1/60);
  expect(terminal.alpha).toBeLessThan(initial);
  expect(bed.alpha).toBeLessThan(weak);
  expect(bed.alpha).toBeGreaterThan(0);
  w.night.home = { zoneId:id, x:306, z:527 };
  draw();
  expect([terminal.visible, bed.visible]).toEqual([true, true]);
  expect(terminal.alpha).toBeLessThan(bed.alpha);
  expect(lamp(324).intensity).toBe(0);
  expect(lamp(152).intensity).toBeGreaterThan(0);
  const lit = bed.alpha, dim = terminal.alpha;
  scenery.update(w.night, 1.5, 1/60);
  expect(bed.alpha).toBeLessThan(lit);
  expect(terminal.alpha).toBeLessThan(dim);
  expect(terminal.alpha).toBeGreaterThan(0);
  w.night.home.zoneId = 'another_room';
  draw();
  expect(terminal.alpha).toBeGreaterThan(bed.alpha);
  scenery.destroy();
  expect(depth.children).toHaveLength(0);
});

it.each(['fn_clinic_room','fn_camp_room','fn_snow_start_room_loft','fn_village_house'])('%s has no shelter markers', id => {
  const { depth } = scene(id);
  expect(depth.getChildByLabel('home-glint', true)).toBeNull();
  expect(depth.getChildByLabel('bed-glint', true)).toBeNull();
});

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

it('sorts piles at their feet without perspective shrinking and keeps the three loose bundles independent', () => {
  const { zone, depth, ground, draw, flags } = scene('fn_timber');
  expect(ground.getChildByLabel('log_pile', true)).toBeNull();
  const logs = depth.getChildByLabel('log_pile', true) as Sprite;
  const foot = logs.parent!.parent!;
  expect([foot.x, foot.y, foot.zIndex, foot.scale.x, logs.width, logs.height]).toEqual([1350, 510, 510, 1, 264, 88]);
  const bundles = depth.getChildrenByLabel('firewood', true) as Sprite[];
  expect(bundles).toHaveLength(3);
  const first = bundles[0];
  expect([first.width, first.height, first.anchor.y]).toEqual([52, 39, .9653]);
  flags[zone.objects.find(o => o.x === first.parent!.x && o.items?.some(i => i.id === 'wood'))!.id] = true;
  draw();
  expect(bundles.map(b => b.parent!.visible)).toEqual([false, true, true]);
  expect(logs.visible).toBe(true);
});

it.each([290, 1810])('shows one fresh drop at %i through break, scene rebuild and collection', x => {
  const id = 'fn_timber_chop_' + x;
  const { w, depth, lights, draw, scenery } = scene('fn_timber');
  w.enterZoneImmediate('fn_timber', x - 70, 520);
  w.night.weapons.push('axe');
  expect(assignGear(w,1,'axe')).toBe(true);
  const stack = (depth.getChildrenByLabel('chop_pile', true) as Sprite[])
    .find(sp => sp.parent!.parent!.x === x)!;
  const foot = stack.parent!.parent!;
  expect([foot.y, foot.zIndex, foot.scale.x, stack.width, stack.height, stack.anchor.y])
    .toEqual([520, 520, 1, 96, 50, .9901]);
  const glow = lights.find(l => l.x === x && l.radius === 86)!;
  expect(glow.intensity).toBe(0);
  w.hitObject(id, 1);
  draw();
  expect(stack.parent!.visible).toBe(true);
  expect(stack.tint).not.toBe(0xffffff);
  expect(foot.getChildrenByLabel('broken_plank', true).some(c => c.visible)).toBe(true);
  expect(foot.getChildByLabel('firewood', true)).toBeNull();
  w.hitObject(id, 1);
  draw();
  expect(stack.parent!.visible).toBe(false);
  expect(foot.getChildrenByLabel('firewood', true)).toHaveLength(1);
  expect(glow.intensity).toBeGreaterThan(0);
  scenery.destroy();
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  const next = scene('fn_timber', w);
  const bundles = next.depth.getChildrenByLabel('firewood', true);
  expect(bundles).toHaveLength(4);
  expect(next.depth.getChildrenByLabel('broken_plank', true).some(c => c.visible)).toBe(false);
  w.enterZoneImmediate('fn_timber', x, 520);
  expect(w.getActiveInteractPrompt()?.id).toBe(id + '_wood');
  expect(w.tryInteract()).toBe(true);
  next.draw();
  expect(bundles.filter(b => b.parent!.visible)).toHaveLength(3);
  expect(next.lights.find(l => l.x === x && l.radius === 86)?.intensity).toBe(0);
  next.scenery.destroy();
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  const collected = scene('fn_timber', w);
  expect(collected.depth.getChildrenByLabel('firewood', true)).toHaveLength(3);
  expect(collected.depth.getChildrenByLabel('chop_pile', true).filter(sp => sp.parent!.visible)).toHaveLength(1);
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
