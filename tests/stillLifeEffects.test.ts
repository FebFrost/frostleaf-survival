import { Container, Graphics, Sprite, Texture, TextureSource } from 'pixi.js';
import { expect, it } from 'vitest';
import { StillLifeEffects } from '../src/engine/stillLifeEffects';

it.each([
  ['campfire', 145, 244, 0.992, 0.5],
  ['supply_beacon', 119, 116, 0.983, Math.PI / 3],
  ['lore_note', 99, 136, 0.985, 1],
] as const)('cycles six aligned %s overlays and reuses frames across zone rebuilds',
  (kind, width, height, anchor, period) => {
    const effects = new StillLifeEffects();
    const root = new Container();
    const sprite = root.addChild(new Sprite(new Texture({ source: new TextureSource({ width, height }) })));
    sprite.anchor.set(0.5, anchor);
    sprite.position.set(0, -72);
    effects.attach(kind, sprite);
    const layer = root.getChildAt<Graphics>(1);
    const initial = layer.context;
    const frames = new Set();
    for (let i = 0; i < 6; i++) {
      sprite.scale.set(-0.4, 0.45 + i * 0.01);
      effects.update((i + 0.5) * period / 6);
      frames.add(layer.context);
      expect(layer.y).toBe(-72);
      expect(layer.pivot.x).toBe(width / 2);
      expect(layer.pivot.y).toBeCloseTo(height * anchor);
      expect(layer.scale.x).toBe(sprite.scale.x);
      expect(layer.scale.y).toBe(sprite.scale.y);
      expect(layer.context.bounds.minX).toBeGreaterThanOrEqual(0);
      expect(layer.context.bounds.minY).toBeGreaterThanOrEqual(0);
      expect(layer.context.bounds.maxX).toBeLessThanOrEqual(width);
      expect(layer.context.bounds.maxY).toBeLessThanOrEqual(height);
    }
    expect(frames.size).toBe(6);
    effects.update(period + 0.01);
    expect(layer.context).toBe(initial);
    effects.clear();
    expect(root.children).toHaveLength(1);
    effects.attach(kind, sprite);
    expect(root.getChildAt<Graphics>(1).context).toBe(initial);
    effects.clear();
  });
