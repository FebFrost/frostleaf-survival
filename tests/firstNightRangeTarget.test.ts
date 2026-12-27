import { Container, Sprite, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { rangeDisk } from '../src/firstNight/combat';
import { target } from '../src/firstNight/rangeTarget';

vi.mock('../src/firstNight/sceneArt', () => ({
  nightSprite(root: Container, label: string, width: number, height: number) {
    const sp = root.addChild(new Sprite(Texture.WHITE));
    sp.label = label;
    sp.width = width;
    sp.height = height;
    return sp;
  },
}));

function range() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.enterZoneImmediate('fn_range', 295, 560);
  w.tryInteract();
  return w;
}

it.each(['fn_near', 'fn_far'])('%s fades in four pulses without collapsing or replaying on entry', id => {
  const w = range();
  const o = w.getZone().objects.find(obj => obj.id === id)!;
  const far = id === 'fn_far';
  if (far) w.night.flags.fn_near = true;
  function draw() {
    const zone = w.getZone();
    const o = zone.objects.find(obj => obj.id === id)!;
    const root = new Container(), floor = new Container();
    root.position.set(o.x, o.z - (o.alt ?? 0));
    const tick = target(root, o, floor, zone);
    const face = root.getChildByLabel('range_disc') as Sprite;
    const base = root.getChildByLabel(far ? 'range_mount' : 'range_stand') as Sprite;
    return { face, base, step: () => tick(w.night, 0, 1/120) };
  }
  const {face, base, step} = draw();
  step();
  expect(face.visible).toBe(true);
  expect(rangeDisk(o)).toEqual(far ? {x:1310, y:304, radius:21} : {x:660, y:508, radius:32});
  const {x, y, radius} = rangeDisk(o);
  expect(face.parent!.x + face.x + (620.2 / 1254 - face.anchor.x) * face.width).toBeCloseTo(x);
  expect(face.parent!.y + face.y + (627.8 / 1254 - face.anchor.y) * face.height).toBeCloseTo(y);
  expect(face.width * 1159 / 1254).toBeCloseTo(2 * radius);
  const scale = face.scale.clone();
  const mountY = base.y;
  w.night.flags[id] = true;
  const samples: number[] = [];
  for (let i = 0; i < 123; i++) {
    step();
    samples.push(face.alpha);
    expect(face.scale.x).toBe(scale.x);
    expect(face.scale.y).toBe(scale.y);
    expect(base.y).toBe(mountY);
    expect(base.visible).toBe(true);
  }
  const peaks = samples.filter((v, i) => (!i || v > samples[i-1]) && v > samples[i+1]);
  expect(peaks).toHaveLength(4);
  expect(peaks).toEqual([...peaks].sort((a,b) => b-a));
  expect(face.visible).toBe(false);
  w.autoSaveTimer = 31;
  w.step(1/60, new InputManager().sampleAndReset());
  expect(w.continueGame('auto')).toBe(true);
  expect(w.night.flags[id]).toBe(true);
  const reentry = draw();
  reentry.step();
  expect(reentry.face.visible).toBe(false);
  expect(reentry.base.visible).toBe(true);
});

it.each([20, 60, 120])('matches the elevated bullseye from every lane at %i Hz', hz => {
  const idle = new InputManager().sampleAndReset();
  const rng = vi.spyOn(Math, 'random').mockReturnValue(.5);
  try {
    for (const z of [490, 560, 640]) for (const zoom of [1, 1.45, 1.55]) {
      const w = range();
      w.enterZoneImmediate('fn_range', 960, z);
      w.night.flags.fn_near = true;
      w.setCameraZoom(zoom);
      const aimScreen = {x: (1310-w.cameraX)*zoom, y: (304-w.cameraY)*zoom};
      const step = (input = {}) => w.step(1/hz, {...idle, aimScreen, ...input});
      step({rightClickJustPressed: true});
      for (let i = 0; i < hz; i++) step();
      expect(w.player.x + w.player.aimOffsetX).toBeCloseTo(1310);
      expect(w.player.y - 52 + w.player.aimOffsetY).toBeCloseTo(304);
      step({leftClickJustPressed: true});
      for (let i = 0; i < hz/6; i++) step();
      const impact = w.drainEvents().find(e => e.type === 'hit_spark')!.payload!;
      expect(Math.hypot(Number(impact.x)-1310, Number(impact.y)-304)).toBeCloseTo(21);
      expect(w.night.flags.fn_far).toBe(true);
    }
  } finally { rng.mockRestore(); }
});
