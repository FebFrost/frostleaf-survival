import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Assets, Texture, TextureSource, TextureStyle } from 'pixi.js';
import { applyDamageToMonster, createMonster, MONSTER_SPECS } from '../src/core/monster';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { CONFIG } from '../src/data/config';
import { HD2DRenderer } from '../src/engine/renderer';

// Exercise real Pixi sprites, renderer preload and state selection without a GPU.
vi.mock('pixi.js', async importOriginal => {
  const pixi = await importOriginal();
  return {
    ...pixi,
    Application: class {
      stage = new pixi.Container();
      async init() {}
    },
  };
});

const renderer = new HD2DRenderer();
const originalMode = TextureStyle.defaultOptions.scaleMode;
const makeTexture = () => new Texture({ source: new TextureSource({ width: 256, height: 256 }) });

beforeAll(async () => {
  vi.stubGlobal('window', { devicePixelRatio: 1 });
  const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  vi.spyOn(Texture, 'from').mockImplementation(makeTexture);
  vi.spyOn(Assets, 'load').mockImplementation(async url => {
    const texture = makeTexture();
    texture.label = url;
    return texture;
  });
  await renderer.init({ appendChild() {} });
});

afterAll(() => {
  TextureStyle.defaultOptions.scaleMode = originalMode;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const freshWorld = () => new GameWorld(new MemoryStorage());
const input = { moveX: 0, moveZ: 0, aimDeltaX: 0, aimDeltaY: 0, weaponSlotJustPressed: null };
const poses = ['throw', 'heal', 'land', 'loot'];

function expectPoseAndRecovery(world, kind) {
  const pose = world.player.actionPose;
  expect(pose?.kind).toBe(kind);
  expect(pose.remaining).toBeGreaterThan(0);
  expect(pose.remaining).toBeLessThanOrEqual(pose.duration);
  renderer.renderPlayer(world);
  expect(renderer.playerSprite.texture.label).toContain(`/${kind}/`);
  const ticks = Math.ceil(pose.remaining * 60) + 1;
  for (let i = 0; i < ticks; i++) world.step(1 / 60, input);
  expect(world.player.actionPose).toBeUndefined();
  renderer.renderPlayer(world);
  expect(renderer.playerSprite.texture.label).toContain('/idle/');
}

describe('v2 character sprites', () => {
  it('preloads 212 player frames and the 80 original creature frames as linear RGBA8', () => {
    const frames = [...renderer.textures].filter(([key]) =>
      /^(fl_(base|coat)_|en_(zombie|hound|raider|survivor)_)/.test(key));
    expect(frames).toHaveLength(292);
    expect(new Set(frames.map(([, tex]) => tex.label)).size).toBe(292);
    for (const [key, tex] of frames) {
      expect(tex.source.scaleMode, key).toBe('linear');
      expect(tex.label).toMatch(/^\.\/assets\/(characters\/frostleaf_v2|enemies_v2)\//);
      const png = readFileSync(new URL('../public/' + tex.label, import.meta.url));
      expect(png.subarray(0, 8).toString('hex'), key).toBe('89504e470d0a1a0a');
      expect([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]], key)
        .toEqual([256, 256, 8, 6]);
    }
  });

  it('resolves manual outfit toggles and auto-equipping armor', () => {
    const world = freshWorld();
    expect(world.getActiveSkin()).toBe('base');
    const toggle = () => world.step(1 / 60, { ...input, toggleOutfitJustPressed: true });
    toggle();
    expect(world.getActiveSkin()).toBe('coat');
    toggle();
    world.inventory.addItem('protective_vest', 1);
    expect(world.activateInventorySlot(world.inventory.slots.findIndex(s => s?.id === 'protective_vest'))).toBe(true);
    expect(world.outfitMode).toBe('auto');
    expect(world.getActiveSkin()).toBe('coat');
    toggle();
    expect(world.getActiveSkin()).toBe('base');
  });

  it.each(['base', 'coat'])('renders all 106 %s frames at the corresponding action phase', skin => {
    const world = freshWorld();
    world.outfitMode = skin;
    const initial = { ...world.player, actionPose: undefined };
    const check = (action, i, state, clock = 0) => {
      Object.assign(world.player, initial, state);
      renderer.animClock = clock;
      renderer.renderPlayer(world);
      expect(renderer.playerSprite.texture.label)
        .toBe(`./assets/characters/frostleaf_v2/${skin}/${action}/${action}_${i}.png`);
    };
    for (let i = 0; i < 8; i++) {
      check('walk', i, { locomotion: 'WALK' }, (i + 0.5) / 10);
      check('run', i, { locomotion: 'RUN' }, (i + 0.5) / 13);
      if (i < 4) {
        check('idle', i, {}, (i + 0.5) / 4.5);
        check('jump', i, { onGround: false, vAlt: [400, 200, 0, -200][i] });
        check('hurt', i, { hurtFlashTimer: 0.32 * (1 - (i + 0.5) / 4) });
      }
      const phase = (i + 0.5) / 6;
      if (i < 6) {
        for (const kind of poses) {
          check(kind, i, { actionPose: { kind, remaining: 0.36 * (1 - phase), duration: 0.36 } });
        }
        check('death', i, { dead: true, hurtFlashTimer: 0.3, respawnTimer: CONFIG.RESPAWN_DELAY - phase * 0.78 });
        for (const [weaponSlot, name] of [[1, 'axe'], [4, 'crowbar']]) {
          check(name, i, { weaponSlot, meleeAnimTimer: initial.meleeAnimDuration * (1 - phase) });
        }
      }
      for (const [weaponSlot, gun] of [[2, 'pistol'], [3, 'mp5']]) {
        const aim = { weaponSlot, aiming: true };
        check('aim_walk_' + gun, i, { ...aim, vz: 20 }, (i + 0.5) / 9.5);
        if (i < 4) {
          const attackCooldown = world.getEquippedWeapon().cooldown * [0, 0, 1, 0.4][i];
          check('aim_' + gun, i, { ...aim, attackCooldown, recoilWeapon: gun }, (i + 0.5) / 3.2);
        }
        if (i < 6) check('reload_' + gun, i, { ...aim, reloading: true, reloadTimer: phase, reloadDuration: 1 });
      }
    }
  });

  it.each(poses)('keeps death, hurt, melee and reload above %s', kind => {
    const world = freshWorld();
    const initial = { ...world.player, actionPose: { kind, remaining: 0.2, duration: 0.4 } };
    for (const [action, state] of [
      ['death', { dead: true, respawnTimer: CONFIG.RESPAWN_DELAY }],
      ['hurt', { hurtFlashTimer: 0.32 }],
      ['axe', { weaponSlot: 1, meleeAnimTimer: initial.meleeAnimDuration }],
      ['reload_pistol', { weaponSlot: 2, reloading: true, reloadTimer: 0.1, reloadDuration: 1 }],
    ]) {
      Object.assign(world.player, initial, state);
      renderer.renderPlayer(world);
      expect(renderer.playerSprite.texture.label).toContain(`/${action}/`);
    }
  });

  it('throws only when a grenade is available', () => {
    const world = freshWorld();
    world.inventory.consumeItem('grenade', world.inventory.getCount('grenade'));
    const press = () => world.step(1 / 60, { ...input, grenadeJustPressed: true });
    press();
    expect(world.projectiles).toHaveLength(0);
    expect(world.player.actionPose).toBeUndefined();
    world.inventory.addItem('grenade', 1);
    press();
    expect(world.projectiles[0]?.kind).toBe('grenade');
    expectPoseAndRecovery(world, 'throw');
  });

  it.each(['hotkey', 'inventory'])('plays heal for successful %s use only', source => {
    const world = freshWorld();
    const heal = () => {
      if (source === 'hotkey') world.step(1 / 60, { ...input, healJustPressed: true });
      else world.activateInventorySlot(world.inventory.slots.findIndex(s => s?.id === 'medicine'));
    };
    heal();
    expect(world.player.actionPose).toBeUndefined();
    world.player.hp -= 10;
    heal();
    expect(world.player.hp).toBe(world.player.maxHp);
    expectPoseAndRecovery(world, 'heal');
    world.player.hp -= 10;
    world.inventory.consumeItem('medicine', world.inventory.getCount('medicine'));
    heal();
    expect(world.player.actionPose).toBeUndefined();
  });

  it('lands once after returning to ground and never retriggers while stationary', () => {
    const world = freshWorld();
    world.step(1 / 60, input);
    expect(world.player.actionPose).toBeUndefined();
    world.step(1 / 60, { ...input, jumpJustPressed: true });
    expect(world.player.onGround).toBe(false);
    for (let i = 0; i < 90 && !world.player.onGround; i++) {
      expect(world.player.actionPose).toBeUndefined();
      world.step(1 / 60, input);
    }
    expect(world.player.onGround).toBe(true);
    expectPoseAndRecovery(world, 'land');
  });

  it('plays loot only when the crate rewards fit and have not been collected', () => {
    const world = freshWorld();
    const crate = world.getZone().lootNodes.find(n => n.kind === 'crate');
    world.enterZoneImmediate(world.currentZoneId, crate.x, crate.z, crate.alt);
    world.inventory.slots.fill({ id: 'protective_vest', count: 1 });
    expect(world.tryInteract()).toBe(false);
    expect(world.player.actionPose).toBeUndefined();
    world.inventory.resetStarterKit();
    expect(world.tryInteract()).toBe(true);
    expect(world.getRuntime().lootedNodes[crate.id]).toBe(true);
    expectPoseAndRecovery(world, 'loot');
    world.tryInteract();
    expect(world.player.actionPose).toBeUndefined();
  });

  it('interrupts recovery on a new shot and clears poses on a zone transition', () => {
    const world = freshWorld();
    world.step(1 / 60, { ...input, weaponSlotJustPressed: 2, leftClickJustPressed: true });
    world.player.hp -= 10;
    world.useQuickHeal();
    expect(world.player.actionPose?.kind).toBe('heal');
    world.step(1 / 60, { ...input, leftClickJustPressed: true });
    expect(world.player.actionPose).toBeUndefined();
    expect(world.player.recoilWeapon).toBe('pistol');
    world.throwGrenade();
    expect(world.player.actionPose?.kind).toBe('throw');
    world.enterZoneImmediate(world.currentZoneId, world.player.x, world.player.z);
    expect(world.player.actionPose).toBeUndefined();
  });

  it('interrupts a crowbar swing on switching to a pistol', () => {
    const world = freshWorld();
    world.step(1 / 60, { ...input, weaponSlotJustPressed: 4, leftClickJustPressed: true });
    renderer.renderPlayer(world);
    expect(renderer.playerSprite.texture.label).toContain('/crowbar/');
    world.step(1 / 60, { ...input, weaponSlotJustPressed: 2 });
    renderer.renderPlayer(world);
    expect(renderer.playerSprite.texture.label).toContain('/idle/');
  });

  it('keeps the firing cooldown without showing pistol recoil on the MP5', () => {
    const world = freshWorld();
    world.step(1 / 60, { ...input, weaponSlotJustPressed: 2, leftClickJustPressed: true });
    world.step(1 / 60, { ...input, leftClickJustPressed: true });
    renderer.renderPlayer(world);
    expect(renderer.playerSprite.texture.label).toContain('/aim_pistol_2.png');
    world.step(1 / 60, { ...input, weaponSlotJustPressed: 3 });
    expect(world.player.attackCooldown).toBeGreaterThan(0);
    renderer.renderPlayer(world);
    expect(renderer.playerSprite.texture.label).toMatch(/aim_mp5_[01]\.png$/);
  });

  it('renders and retires weapon and grenade events, including at 20 FPS', () => {
    const world = freshWorld();
    const p = world.player;
    world.getRuntime().monsters = [];
    world.drainEvents();
    p.facing = -1;
    world.performMeleeAttack();
    Object.assign(p, { weaponSlot: 2, aimAngle: Math.PI });
    world.fireRangedWeapon();
    world.explodeGrenade({ x: 600, z: 500, alt: 40, damage: 1 });
    renderer.consumeEvents(world.drainEvents());
    const effects = () => renderer.particles.filter(pt => ['slash', 'muzzle', 'explosion'].includes(pt.kind));
    expect(effects()).toMatchObject([
      { kind: 'slash', facing: -1, x: p.x - 12 },
      { kind: 'muzzle', x: world.projectiles[0].x, angle: Math.PI },
      { kind: 'explosion', x: 600, y: 460, z: 500, size: CONFIG.GRENADE_RADIUS },
    ]);
    const polygons = vi.spyOn(renderer.worldFxGraphics, 'poly');
    renderer.renderWorldFx(world, 0.05);
    expect(polygons).toHaveBeenCalled();
    for (let i = 0; i < 15; i++) renderer.renderWorldFx(world, 0.05);
    expect(effects()).toEqual([]);
    polygons.mockClear();
    renderer.renderWorldFx(world, 0.05);
    expect(polygons).not.toHaveBeenCalled();
    polygons.mockRestore();
  });

  it.each(['zombie', 'hound', 'raider', 'survivor'])('selects the full %s animation set', kind => {
    const m = createMonster(kind, 100, 400);
    const spec = MONSTER_SPECS[kind];
    const check = (action, i, state) => {
      const key = renderer.pickMonsterTexKey({ ...m, ...state });
      expect(renderer.textures.get(key)?.label).toBe(`./assets/enemies_v2/${kind}/${action}/${action}_${i}.png`);
    };
    check('death', 0, { state: 'stun' });
    for (let i = 0; i < 4; i++) {
      check('idle', i, { animTime: (i + 0.5) / (kind === 'hound' ? 5.5 : 4.2) });
      check('death', i, { state: 'dead', deathTimer: 0.7 - 0.44 * (i + 0.5) / 4 });
    }
    const half = kind === 'survivor' ? 2 : 3;
    for (let i = 0; i < half; i++) {
      const phase = (i + 0.5) / half;
      check('attack', i, { state: 'windup', windupTimer: spec.windupDuration * (1 - phase) });
      check('attack', i + half, { state: 'attack', attackCooldown: spec.attackCooldown * (1 - 0.35 * phase) });
    }
    if (kind === 'hound') {
      // Gait follows actual travel, so preserve the entity across the entire stride.
      const world = freshWorld();
      world.getRuntime().monsters = [m];
      Object.assign(m, { state: 'chase', vx: spec.speed, animTime: 0 });
      const seen = new Set();
      for (let tick = 0; tick < 36; tick++) {
        renderer.renderMonsters(world);
        seen.add(renderer.monsterNodes.get(m.uid).sprite.texture.label);
        m.x += m.vx / 60;
      }
      expect([...seen]).toEqual(Array.from({ length: 8 }, (_, i) => `./assets/enemies_v2/hound/move/move_${i}.png`));
      return;
    }
    const rate = { zombie: 8, raider: 9.5, survivor: 6.5 }[kind];
    for (let i = 0; i < 6; i++) {
      check('move', i, { state: 'chase', vx: spec.speed, animTime: (i + 0.5) / rate });
    }
  });

  it('removes the interaction badge when a neutral survivor dies on the first hit', () => {
    const world = freshWorld();
    const m = createMonster('survivor', world.player.x, world.player.z);
    world.getRuntime().monsters = [m];
    renderer.renderMonsters(world);
    const node = renderer.monsterNodes.get(m.uid);
    expect(node.badge.visible).toBe(true);
    applyDamageToMonster(m, m.hp, 1, 0);
    renderer.renderMonsters(world);
    expect(node.badge.visible).toBe(false);
    expect(node.sprite.texture.label).toContain('/death/');
  });
});
