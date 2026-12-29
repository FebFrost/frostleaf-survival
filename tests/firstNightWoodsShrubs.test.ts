import { Container, Sprite, Texture, TextureSource, TilingSprite } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { HD2DRenderer } from '../src/engine/renderer';
import { FirstNightWorld } from '../src/firstNight/world';

// Real Pixi transforms and sorting, no DOM or texture requests.
vi.mock('../src/firstNight/sceneArt', () => ({
  sceneArt: () => ({}),
  nightSprite: (root: Container) => root.addChild(new Sprite(Texture.WHITE)),
}));
const idle = new InputManager().sampleAndReset();

function fixture() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  w.enterZoneImmediate('fn_woods', 310, 566);
  const r = new HD2DRenderer();
  r['mountWorldLayers']();
  const actor = r['playerRoot'], depth = r['depthContainer'];
  r['playerSprite'] = actor.addChild(new Sprite(Texture.WHITE));
  r['supplyBeaconSprite'] = r['supplyBeaconRoot'].addChild(new Sprite(Texture.WHITE));
  r['bgTiling'] = new TilingSprite({ texture: Texture.WHITE });
  const bush = new Texture({ source: new TextureSource({ width: 157, height: 112 }) });
  r['textures'].set('prop_bush', bush);
  const rebuild = () => {
    r['rebuildZoneVisuals'](w);
    return depth.getChildrenByLabel('woods-shrub');
  };
  const shrubs = rebuild();
  function inFront() {
    r['renderPlayer'](w);
    depth.sortChildren();
    return depth.getChildrenByLabel('woods-shrub').filter(root =>
      depth.getChildIndex(root) > depth.getChildIndex(actor) &&
      Math.abs(root.x - w.player.x) < root.width / 2 &&
      root.getBounds().minY < w.player.y);
  }
  return { w, r, shrubs, bush, rebuild, inFront };
}

it.each([20, 60, 120])('crosses two distinct opaque feet in each direction at %i Hz', hz => {
  const { w, r, shrubs, inFront } = fixture();
  expect(shrubs).toHaveLength(6);
  expect(w.getZone().props.some(p => p.type === 'bush')).toBe(false);
  // Only map boundaries may block movement, never the shrubs or route.
  for (const box of w.activeCover()) {
    expect(box.xMax <= 103 || box.xMin >= w.getZone().width - 103).toBe(true);
    expect(box.id).toMatch(/^fn_woods_closed_(left|right)$/);
  }
  for (const root of shrubs) {
    expect(root.mask).toBeFalsy();
    expect(root.alpha).toBe(1);
    expect(r['cover'].some(b => b.node === root)).toBe(false);
    expect(root.parent === r['depthContainer']).toBe(true);
    for (const p of [...w.getZone().objects, ...w.getZone().exits])
      expect(Math.abs(root.x - p.x)).toBeGreaterThan(root.width / 2 + 45);
  }
  for (const x of [310, 815, 1520]) {
    w.enterZoneImmediate('fn_woods', x, 566);
    expect(inFront()).toHaveLength(2);
    expect(w.getActiveInteractPrompt()).toBeNull();
    expect(Math.max(...inFront().map(node => 566 - node.getBounds().minY))).toBeGreaterThan(37);
    for (const dir of [1, -1]) {
      const changes: number[] = [];
      for (let i = 0; i < hz; i++) {
        w.step(1 / hz, { ...idle, moveZ: dir });
        const ahead = inFront();
        for (const root of ahead) expect(w.player.y - root.getBounds().minY).toBeLessThan(52);
        if (changes.at(-1) !== ahead.length) changes.push(ahead.length);
        if (dir > 0 ? w.player.z >= 610 : w.player.z <= 566) break;
      }
      expect(changes).toEqual(dir > 0 ? [2, 1, 0] : [0, 1, 2]);
      expect(dir > 0 ? w.player.z >= 610 : w.player.z <= 566).toBe(true);
    }
  }
});

it('spreads the eastern pair across the route and keeps the low leaves above the snow edge', () => {
  const { w, shrubs, inFront } = fixture();
  const [high, low] = shrubs.filter(s => s.x > 1400).sort((a, b) => a.y - b.y);
  expect(low.x - high.x).toBeGreaterThan(24);
  expect(high.height - low.height).toBeGreaterThan(16);
  expect(low.y).toBeLessThanOrEqual(584);
  for (const [z, count] of [[566, 2], [577, 1], [590, 0]]) {
    w.enterZoneImmediate('fn_woods', 1520, z);
    expect(inFront()).toHaveLength(count);
  }
});

it('clears the leaves on a jump, restores depth on load and releases the roots when leaving', () => {
  const { w, shrubs, bush, rebuild, inFront } = fixture();
  expect(w.saveManual()).toBe(true);
  for (let i = 0; i < 18; i++) w.step(1 / 60, { ...idle, jumpJustPressed: !i });
  expect(w.player.alt).toBeGreaterThan(60);
  expect(inFront()).toHaveLength(0);
  expect(w.continueGame('manual')).toBe(true);
  const next = rebuild();
  expect(shrubs.every(root => root.destroyed)).toBe(true);
  expect(next).toHaveLength(6);
  expect(inFront()).toHaveLength(2);
  w.enterZoneImmediate('fn_woods_room', 440, 560);
  expect(rebuild()).toHaveLength(0);
  expect(next.every(root => root.destroyed)).toBe(true);
  expect(bush.destroyed).toBe(false);
});

it('walks across all three clusters, collects every bundle and enters the cabin', () => {
  const { w } = fixture();
  w.enterZoneImmediate('fn_woods', 165, 566);
  function walk(axis: 'x' | 'z', target: number) {
    for (let i = 0; i < 480; i++) {
      const delta = target - w.player[axis];
      if (Math.abs(delta) < 3) break;
      w.step(1 / 60, { ...idle, [axis === 'x' ? 'moveX' : 'moveZ']: Math.sign(delta) });
    }
    for (let i = 0; i < 12; i++) w.step(1 / 60, idle);
    expect(Math.abs(target - w.player[axis])).toBeLessThan(16);
  }
  for (const [i,x] of [640, 1370, 1690].entries()) {
    walk('x', x);
    expect(w.night.wood).toBe(i+1);
    expect(w.night.flags['fn_woods_cache_'+x]).toBe(true);
    walk('z', 604);
    expect(w.tryInteract()).toBe(false);
    walk('z', 566);
    expect(w.night.wood).toBe(i+1);
  }
  expect(w.night.wood).toBe(3);
  walk('x', 1050);
  expect(w.night.wood).toBe(3);
  expect(w.drainEvents().filter(e=>e.type==='sfx' && e.payload?.name==='pickup')).toHaveLength(3);
  walk('z', 474);
  expect(w.getActiveInteractPrompt()?.id).toBe('fn_woods_enter');
  expect(w.tryInteract()).toBe(true);
  for (let i = 0; i < 60; i++) w.step(1 / 60, idle);
  expect(w.currentZoneId).toBe('fn_woods_room');
});
