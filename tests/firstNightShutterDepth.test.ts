import { Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { SceneDepth, updateCover, type ForegroundCover } from '../src/engine/foregroundCover';
import { HD2DRenderer } from '../src/engine/renderer';
import { InputManager } from '../src/engine/input';
import { equipWeapon } from '../src/firstNight/combat';
import { FirstNightWorld } from '../src/firstNight/world';

// Run the actual Pixi scene graph, without an Application, DOM or asset requests.
vi.mock('../src/firstNight/sceneArt', () => ({
  sceneArt: () => ({}),
  nightSprite: (root: Container) => root.addChild(new Sprite(Texture.WHITE)),
}));
const idle = new InputManager().sampleAndReset();

function fixture() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  const zone = w.getZone('fn_works');
  const gate = zone.objects.find(o => o.kind === 'shutter')!;
  const r = new HD2DRenderer();
  const depth = r['depthContainer'];
  r['mountWorldLayers']();
  const actor = r['playerRoot'];
  r['playerSprite'] = actor.addChild(new Sprite(Texture.WHITE));
  actor.addChild(r['reloadRing'], r['pitMask']);
  r['supplyBeaconSprite'] = r['supplyBeaconRoot'].addChild(new Sprite(Texture.WHITE));
  r['bgTiling'] = new TilingSprite({texture: Texture.WHITE});
  w.enterZoneImmediate(zone.id, gate.x - 100, zone.floorY);
  function draw() {
    r['nightScenery']!.update(w.night, 1, 1 / 60);
    r['renderPlayer'](w);
    depth.sortChildren();
  }
  function rebuild() {
    r['rebuildZoneVisuals'](w);
    draw();
    const front = r['foregroundContainer'].getChildByLabel(gate.id + ':front')!;
    const back = depth.getChildByLabel(gate.id + ':back')!;
    const track = r['groundContainer'].getChildByLabel(gate.id + ':track', true)!;
    return { front, back, track, curtain: back.getChildByLabel('curtain')!,
      safety: front.getChildByLabel('safety') ?? back.getChildByLabel('safety', true)!,
      signal: front.getChildByLabel('signal', true)!, tail: front.getChildByLabel('tail', true)! };
  }
  return { w, zone, gate, r, actor, depth, draw, rebuild };
}

it('keeps only the near jamb above crossing actors, including both lane edges and jumps', () => {
  const { w, zone, gate, r, actor, depth, draw, rebuild } = fixture();
  w.night.flags.fn_works_power = w.night.flags.fn_works_gate = true;
  const { front, back, track, safety } = rebuild();
  const half = gate.width! / 2;
  expect([front.x, front.y]).toEqual([gate.x - half, zone.zMax]);
  expect(front.getChildByLabel('pillar')!.getBounds().height).toBeGreaterThanOrEqual(gate.height!);
  const far = back.getChildByLabel('pillar')!;
  expect([back.x + far.x, back.y + far.y]).toEqual([gate.x + half, zone.zMin]);
  expect(track.parent!.parent).toBe(r['groundContainer']);
  expect(safety.visible).toBe(false);
  // The 66px A-01 enamel sign overhangs the left side, but neither the
  // sign nor the folded arm may reach the far post.
  expect(front.getBounds().maxX).toBeLessThan(gate.x + half - 14);
  expect(r['cover'].some(b => b.node === front || b.node === back)).toBe(false);
  for (const z of [zone.zMin, zone.floorY, zone.zMax]) for (const dir of [-1, 1]) {
    for (const jump of [false, true]) {
      w.enterZoneImmediate(zone.id, front.x - dir * 70, z);
      let crossed = false;
      for (let i = 0; i < 90; i++) {
        w.step(1 / 60, { ...idle, moveX: dir, jumpJustPressed: jump && !i });
        if (Math.abs(w.player.x - front.x) > 4) continue;
        draw();
        crossed = true;
        expect(w.player.alt > 0).toBe(jump);
        expect(depth.getChildIndex(back)).toBeLessThan(depth.getChildIndex(actor));
        expect(r['worldContainer'].getChildIndex(front.parent!)).toBeGreaterThan(r['worldContainer'].getChildIndex(depth));
        expect(front.mask).toBeFalsy();
        expect(front.alpha).toBe(1);
      }
      expect(crossed).toBe(true);
    }
  }
});

it('shows the reload ring above the A-01 motor, follows jumps and clears it during falls', () => {
  const { w, r, actor, depth, draw, rebuild } = fixture();
  w.night.flags.fn_works_power = w.night.flags.fn_works_gate = true;
  w.enterZoneImmediate('fn_works', 1009, 512);
  w.night.weapons.push('pistol');
  equipWeapon(w, 'pistol');
  w.inventory.addItem('ammo_45', 8);
  w.player.mags.pistol = 1;
  expect(w.startReload()).toBe(true);
  w.step(1 / 60, idle);
  const { front } = rebuild();
  const ring = r['reloadRing'];
  const motor = front.getChildByLabel('pillar')!.children.find(c =>
    c.getBounds().width === 49 && c.getBounds().height === 53)!;
  const a = motor.getBounds(), b = ring.getBounds();
  expect([a.minX, a.maxX, a.minY, a.maxY]).toEqual([995, 1044, 382, 435]);
  expect((b.minX + b.maxX) / 2).toBe(1009);
  expect((b.minY + b.maxY) / 2).toBeCloseTo(416.96);
  expect(b.width).toBe(26);
  expect(a.minX <= b.minX && a.minY <= b.minY && a.maxX >= b.maxX && a.maxY >= b.maxY).toBe(true);
  expect(actor.parent === depth).toBe(true);
  expect(ring.parent === r['floatingTextContainer']).toBe(true);
  const world = r['worldContainer'];
  expect(world.getChildIndex(ring.parent!)).toBeGreaterThan(world.getChildIndex(front.parent!));
  world.scale.set(1.45);
  world.position.set(-517, -241);
  for (let i = 0; i < 16; i++) {
    w.step(1 / 60, { ...idle, moveX: 1, jumpJustPressed: !i });
    draw();
    const bounds = ring.getBounds();
    expect((bounds.minX + bounds.maxX) / 2).toBeCloseTo(w.player.x * 1.45 - 517);
    expect((bounds.minY + bounds.maxY) / 2).toBeCloseTo((w.player.y - 95.04) * 1.45 - 241);
  }
  expect(w.player.alt).toBeGreaterThan(0);
  rebuild();
  expect(r['floatingTextContainer'].children.filter(c => c === ring)).toHaveLength(1);
  w.fallPit = { x: 1000, zMin: 500, zMax: 610, width: 100 };
  w.player.alt = -25;
  draw();
  expect(ring.context.instructions).toHaveLength(0);
  w.player.dead = true;
  draw();
  expect(ring.context.instructions).toHaveLength(0);
  w.startNew(1217);
  w.enterZoneImmediate('fn_works_control', 320, 560);
  r['rebuildZoneVisuals'](w);
  expect(r['foregroundContainer'].children).toHaveLength(0);
  expect(ring.parent === actor).toBe(true);
  expect([ring.x, ring.y]).toEqual([0, 0]);
  expect(ring.context.instructions).toHaveLength(0);
});

it('places both the real rightward muzzle flash and the slash behind the solid post', () => {
  const { w, r, depth, rebuild } = fixture();
  w.night.flags.fn_works_power = w.night.flags.fn_works_gate = true;
  w.enterZoneImmediate('fn_works', 975, 577);
  w.night.weapons.push('pistol');
  equipWeapon(w, 'pistol');
  w.player.mags.pistol = 8;
  const { front } = rebuild();
  const aimScreen = { x: (1180 - w.cameraX) * w.cameraZoom, y: (525 - w.cameraY) * w.cameraZoom };
  w.step(1 / 60, { ...idle, aimScreen, leftClickJustPressed: true, leftPressScreen: aimScreen });
  const shot = w.drainEvents().find(e => e.type === 'muzzle_flash')!;
  expect(shot.payload).toMatchObject({ x: 1009, y: 525 });
  const world = r['worldContainer'], fx = r['worldFxGraphics'];
  expect(world.getChildIndex(depth)).toBeLessThan(world.getChildIndex(fx));
  expect(world.getChildIndex(fx)).toBeLessThan(world.getChildIndex(front.parent!));
  const pillar = front.getChildByLabel('pillar')!.children[0].getBounds();
  expect(pillar.minX < 1009 && pillar.maxX > 1009 && pillar.minY < 525 && pillar.maxY > 525).toBe(true);
  const poly = vi.spyOn(fx, 'poly');
  for (const event of [shot, { type: 'slash' as const, payload: { x: 987, y: 531, facing: 1, weaponId: 'axe' } }]) {
    r['particles'].length = 0;
    poly.mockClear();
    r.consumeEvents([event]);
    r['renderWorldFx'](w, 1 / 60);
    expect(poly).toHaveBeenCalled();
  }
});

it('rebuilds both halves from a saved countdown and a fully open save without leaking roots', () => {
  const { w, r, depth, draw, rebuild } = fixture();
  let parts = rebuild();
  expect(parts.signal.tint).toBe(0xff4133);
  const latched = parts.safety.rotation;
  expect(parts.safety.parent!.parent).toBe(parts.back);
  const hinge = parts.safety.toGlobal({ x: 0, y: 0 });
  expect(parts.curtain.children.every(child => child.visible)).toBe(true);
  const count = depth.children.length;
  expect(r['foregroundContainer'].children).toHaveLength(1);
  w.night.flags.fn_works_power = true;
  w.night.worksSeconds = 3;
  draw();
  const remaining = parts.curtain.children.filter(child => child.visible).length;
  expect(remaining).toBeGreaterThan(0);
  expect(remaining).toBeLessThan(parts.curtain.children.length);
  expect(parts.safety.rotation).toBe(latched);
  for (let i = 61; i >= 30; i--) {
    w.night.worksSeconds = i / 60;
    draw();
    expect(parts.safety.toGlobal({ x: 0, y: 0 })).toEqual(hinge);
    expect(parts.safety.visible).toBe(true);
  }
  expect(parts.safety.parent).toBe(parts.front);
  expect(parts.safety.toGlobal({ x: 0, y: 0 })).toEqual(hinge);
  expect(parts.safety.rotation).toBeLessThan(latched);
  expect(parts.safety.visible).toBe(true);
  for (const open of [false, true, true]) {
    if (open) for (let i = 0; i < 35; i++) w.step(1 / 60, idle);
    expect(w.saveManual()).toBe(true);
    expect(w.continueGame('manual')).toBe(true);
    const old = parts;
    parts = rebuild();
    expect(Object.values(old).every(node => node.destroyed)).toBe(true);
    expect(depth.children.length).toBe(count);
    expect(r['foregroundContainer'].children).toHaveLength(1);
    expect(parts.signal.tint).toBe(open ? 0x6affb9 : 0xffbf53);
    expect(parts.tail.tint).toBe(parts.signal.tint);
    expect(parts.safety.visible).toBe(!open);
    expect(parts.safety.parent).toBe(parts.front);
    if (open) expect(parts.curtain.children.every(child => !child.visible)).toBe(true);
    expect(parts.safety.rotation).toBeLessThan(latched);
  }
  r['nightScenery']!.destroy();
  expect(r['foregroundContainer'].children).toHaveLength(0);
  expect(Object.values(parts).every(node => node.destroyed)).toBe(true);
  expect(Texture.WHITE.destroyed).toBe(false);
});

it('sorts foot anchors independently of solid foreground and opt-in cutouts', () => {
  const depth = new Container(), cover: ForegroundCover[] = [];
  const foreground = new Container();
  const scene = new SceneDepth({ depth, foreground, cover, scale: () => .9, order: (_, z) => z - 1 }, 490);
  const bush = scene.place(100, 550, 12);
  const post = scene.place(100, 500, 0, { plane: 'front' });
  const shadow = scene.place(100, 550, 0, { plane: 'silhouette',
    reveal: {left: -40, right: 40, top: -70, bottom: 0} });
  const desk = scene.place(100, 550, 0, { scale: 1, reveal: {left: -40, right: 40, top: -70, bottom: 0} });
  expect(bush.y).toBe(538);
  expect(bush.zIndex).toBeGreaterThan(530);
  expect(bush.zIndex).toBeLessThan(560);
  expect(shadow.zIndex).toBeGreaterThan(post.zIndex);
  expect(cover).toHaveLength(2);
  for (const box of cover) updateCover(box, Texture.WHITE, 110, 540, 541);
  expect(desk.mask).toBeTruthy();
  expect(shadow.mask).toBeTruthy();
  expect(post.mask).toBeFalsy();
  scene.destroy();
  expect(cover).toHaveLength(0);
  expect(depth.children).toHaveLength(0);
  expect(foreground.children).toHaveLength(0);
});
