import { Container, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { createMonster } from '../src/core/monster';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { clearCover, updateCover, type ForegroundCover } from '../src/engine/foregroundCover';
import { HD2DRenderer } from '../src/engine/renderer';

it('reveals only the player area behind stacked scenery and clears both masks on the deck', () => {
  const depth = new Container();
  const deck: ForegroundCover = {
    node: depth.addChild(new Container()), left: 1800, right: 2082, top: 404, bottom: 551,
  };
  const desk: ForegroundCover = {
    node: depth.addChild(new Container()), left: 1900, right: 1980, top: 355, bottom: 439,
  };
  deck.node.zIndex = 551;
  desk.node.zIndex = 557;
  for (const box of [deck, desk]) {
    updateCover(box, Texture.WHITE, 1926, 516, 517);
    const mask = box.cutout!;
    expect(box.node.mask).toBe(mask);
    expect(box.node.alpha).toBe(1);
    expect(mask.width).toBeLessThan(deck.right - deck.left);
    updateCover(box, Texture.WHITE, 1930, 516, 517);
    expect(box.cutout).toBe(mask);
    expect(mask.x).toBe(1930);
  }
  expect(deck.cutout).not.toBe(desk.cutout);
  for (const box of [deck, desk]) {
    updateCover(box, Texture.WHITE, 1930, 439, 558);
    expect(box.node.mask).toBeFalsy();
    expect(box.cutout).toBeUndefined();
  }
  expect(depth.children).toHaveLength(2);
});

it('cleans up on leaving the radio or switching maps without destroying the shared texture', () => {
  const parent = new Container();
  const radio: ForegroundCover = {
    node: parent.addChild(new Container()), left: 990, right: 1070, top: 445, bottom: 555,
  };
  radio.node.zIndex = 555.2;
  updateCover(radio, Texture.WHITE, 1030, 548, 549);
  expect(radio.cutout).toBeDefined();
  updateCover(radio, Texture.WHITE, 1270, 548, 549);
  expect(radio.cutout).toBeUndefined();
  updateCover(radio, Texture.WHITE, 1030, 548, 549);
  clearCover(radio);
  expect(parent.children).toEqual([radio.node]);
  expect(Texture.WHITE.destroyed).toBe(false);
});

it('draws both rail warnings above the foreground without shifting later reticles', () => {
  const world = new GameWorld(new MemoryStorage());
  world.enterZoneImmediate('white_yard', 2000, 527);
  const crab = createMonster('clacker', 1815, 527);
  const moth = createMonster('wisp', 2240, 539);
  world.getRuntime().monsters = [crab, moth];
  world['updateMonsters'](1 / 60);
  const renderer = new HD2DRenderer();
  const g = renderer['worldFxGraphics'];
  const circle = vi.spyOn(g, 'circle');
  const offset = vi.spyOn(g, 'translateTransform');
  const restore = vi.spyOn(g, 'restore');
  renderer['renderWorldFx'](world, 1 / 60);
  expect(offset).toHaveBeenCalledWith(crab.x, crab.z);
  expect(restore).toHaveBeenCalledAfter(offset);
  for (const m of [crab, moth]) {
    expect(circle).toHaveBeenCalledWith(m.x, m.z - m.alt - m.height * world.getDepthScale(m.z) - 26, 6);
  }
  expect(circle).toHaveBeenCalledWith(2000, 487, expect.any(Number));
});
