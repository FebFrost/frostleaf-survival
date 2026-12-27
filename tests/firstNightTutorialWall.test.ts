import { expect, it } from 'vitest';
import { Sprite, Texture, TextureSource } from 'pixi.js';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { tutorialWall } from '../src/firstNight/tutorialWall';
import { rangeDisk } from '../src/firstNight/combat';

const idle = new InputManager().sampleAndReset();

it('covers each tutorial wall with square pixels from ceiling to floor', () => {
  const w = new FirstNightWorld(new MemoryStorage());
  const source = new TextureSource({ width: 1280, height: 720 });
  const texture = new Texture({ source });
  for (const id of ['fn_tutorial', 'fn_range', 'fn_control']) {
    const zone = w.getZone(id);
    const root = tutorialWall(zone, texture)!;
    const panels = root.children.filter((c): c is Sprite => c instanceof Sprite);
    let right = 0;
    for (const panel of panels) {
      expect(Math.abs(panel.scale.x)).toBeCloseTo(Math.abs(panel.scale.y));
      const frame = panel.texture.frame;
      if (id === 'fn_control') expect(frame.x).toBeGreaterThan(500);
      if (frame.height < 500) continue;
      const left = panel.x + Math.min(0, panel.scale.x * frame.width);
      expect(left).toBeCloseTo(right);
      right += panel.width;
      expect(panel.y + panel.height).toBeGreaterThan(zone.zMin - 6);
      expect(panel.y + panel.height).toBeLessThanOrEqual(zone.zMin);
    }
    expect(right).toBeGreaterThanOrEqual(zone.width);
    root.destroy({ children: true, texture: true, textureSource: false });
    expect(source.destroyed).toBe(false);
  }
  for (const id of ['fn_crossing', 'fn_watch', 'fn_clinic_room'])
    expect(tutorialWall(w.getZone(id), texture)).toBeUndefined();
});

it.each([['fn_control', 2188, 719], ['fn_range', 2172, 724]] as const)(
  'uses one complete %s painting and preserves its cached texture on exit', (id, width, height) => {
  const w = new FirstNightWorld(new MemoryStorage());
  const zone = w.getZone(id);
  const legacy = new Texture({ source: new TextureSource({ width: 1280, height: 720 }) });
  const wall = new Texture({ source: new TextureSource({ width, height }) });
  for (let visit = 0; visit < 2; visit++) {
    const root = tutorialWall(zone, legacy, legacy, wall)!;
    const panels = root.children.filter((c): c is Sprite => c instanceof Sprite && c.texture.height > 120);
    expect(panels).toHaveLength(1);
    const panel = panels[0];
    expect(panel.texture.source).toBe(wall.source);
    expect(panel.scale.x).toBe(panel.scale.y);
    expect(panel.width).toBeCloseTo(zone.width);
    expect(panel.y + panel.height).toBeCloseTo(zone.zMin - 3);
    root.destroy({ children: true, texture: true, textureSource: false });
    expect(wall.destroyed || wall.source.destroyed).toBe(false);
  }
});

it.each([1, 1.45, 1.55])('keeps the gate lamp and target visible at zoom %s in both directions', zoom => {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(22);
  w.setCameraZoom(zoom);
  const zone = w.getZone('fn_range');
  const disk = rangeDisk(zone.objects.find(o => o.id === 'fn_far')!);
  const gate = zone.exits[0];
  const scale = w.getDepthScale(zone.zMin, zone);
  for (const z of [zone.zMin, 560, zone.zMax]) {
    for (const direction of [-1, 1]) for (const hz of [20, 60, 120]) {
      w.enterZoneImmediate(zone.id, direction > 0 ? 535 : 1240, z);
      let samples = 0;
      for (let k = 0; k < 3.5 * hz; k++) {
        w.step(1 / hz, { ...idle, moveX: direction, sprintHeld: true });
        if (w.player.x < 921 || w.player.x > 1015) continue;
        samples++;
        expect(w.cameraZoom).toBe(zoom);
        expect((w.player.x - w.cameraX) * zoom).toBeGreaterThan(285);
        expect((gate.x + 72 * scale - w.cameraX) * zoom).toBeLessThan(1260);
        expect((zone.zMin - 183 * scale - w.cameraY) * zoom).toBeGreaterThan(180);
        expect((disk.x + 33 - w.cameraX) * zoom).toBeLessThan(1090);
        expect((disk.y - 32 - w.cameraY) * zoom).toBeGreaterThan(106);
      }
      expect(samples).toBeGreaterThan(hz / 5);
    }
  }
});
