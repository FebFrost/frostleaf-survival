import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import type { GameWorld } from '../src/core/world';
import { CoverFeedback } from '../src/engine/coverFeedback';

function setup() {
  const wrap = new Container();
  wrap.position.set(1260, 603);
  const sp = wrap.addChild(new Sprite(Texture.WHITE));
  sp.anchor.set(0.5, 1);
  sp.y = -78;
  sp.width = 52;
  sp.height = 60;
  const fx = new CoverFeedback();
  const id = 'prop:barrel:1260:603';
  fx.bind(id, wrap, sp, 75);
  const cracks = wrap.getChildAt<Graphics>(1);
  const graphics = new Graphics();
  const getCoverHp = vi.fn(() => 75);
  const world = { getCoverHp } as unknown as GameWorld;
  function damage(hp: number) {
    getCoverHp.mockReturnValue(hp);
    fx.hit({ id, x: 1261, y: 470, hp, maxHp: 75, destroyed: hp === 0 });
  }
  const draw = (dt = 1/60) => fx.update(world, dt, graphics);
  return { fx, wrap, sp, graphics, cracks, getCoverHp, damage, draw };
}

it('shows a short hit flash and temporary meter above elevated cover without clearing other FX', () => {
  const { sp, graphics, cracks, damage, draw } = setup();
  const rect = vi.spyOn(graphics, 'rect');
  const clear = vi.spyOn(graphics, 'clear');
  const ring = vi.spyOn(graphics, 'circle');
  draw();
  expect(rect).not.toHaveBeenCalled();
  damage(50);
  draw(0.1);
  expect(sp.tint).not.toBe(0xffffff);
  expect(rect).toHaveBeenCalledWith(1245, 458, 20, 3);
  expect(ring).toHaveBeenCalledWith(1261, 470, 3);
  draw(0.7);
  expect(sp.tint).toBe(0xffffff);
  rect.mockClear();
  draw();
  expect(cracks.context.instructions.length).toBeGreaterThan(0);
  expect(rect).not.toHaveBeenCalled();
  expect(clear).not.toHaveBeenCalled();
});

it('projects debris separately from the hidden object and clears damage on same-zone reset', () => {
  const { fx, wrap, sp, graphics, cracks, getCoverHp, damage, draw } = setup();
  const debris = vi.spyOn(graphics, 'lineTo');
  getCoverHp.mockReturnValue(23);
  draw();
  expect(sp.tint).not.toBe(0xffffff);
  expect(cracks.context.instructions.length).toBeGreaterThan(0);
  expect(debris).not.toHaveBeenCalled();
  damage(0);
  draw();
  expect(wrap.visible).toBe(false);
  expect(debris).toHaveBeenCalled();
  debris.mockClear();
  getCoverHp.mockReturnValue(75);
  draw();
  expect(wrap.visible).toBe(true);
  expect(sp.tint).toBe(0xffffff);
  expect(cracks.context.instructions).toHaveLength(0);
  expect(debris).not.toHaveBeenCalled();
  getCoverHp.mockReturnValue(0);
  draw();
  expect(wrap.visible).toBe(false);
  expect(debris).not.toHaveBeenCalled();
  fx.clear();
  expect(cracks.destroyed).toBe(true);
  expect(wrap.children).toEqual([sp]);
  expect(sp.texture.destroyed).toBe(false);
});
