import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Sprite, Texture, TextureSource } from 'pixi.js';
import { MemoryStorage } from '../src/core/save';
import { HD2DRenderer } from '../src/engine/renderer';
import { FirstNightWorld } from '../src/firstNight/world';
import { FISTS, PUNCH_CONTACT, assignGear, equipWeapon } from '../src/firstNight/combat';
import { InputManager } from '../src/engine/input';

function scene(skin) {
  const w = new FirstNightWorld(new MemoryStorage());
  const r = new HD2DRenderer();
  w.night.coat = skin === 'coat';
  r.playerSprite = new Sprite();
  r.playerSprite.anchor.set(124/256, 242/256);
  r.playerRoot.addChild(r.playerSprite, r.knuckles, r.pitMask, r.punchMasks.base, r.punchMasks.coat);
  const png = readFileSync(new URL('../public/assets/firstNight/punch_round.png', import.meta.url));
  expect([png.readUInt32BE(16), png.readUInt32BE(20), png[25]]).toEqual([80, 64, 6]);
  const source = new TextureSource({width: png.readUInt32BE(16), height: png.readUInt32BE(20)});
  const fist = new Texture({source});
  r.textures.set('punch_round', fist);
  for (let i = 0; i < 6; i++) {
    r.textures.set('fl_' + skin + '_throw_' + i, new Texture());
  }
  const p = w.player;
  const draw = phase => {
    if (phase !== undefined) p.meleeAnimTimer = p.meleeAnimDuration * (1 - phase);
    r.renderPlayer(w);
  };
  return {w, r, p, draw, fist, hand: r.knuckles};
}

for (const skin of ['base','coat']) {
  it.each([-1,1])(skin+' aligns the punch with the wrist and flash facing %i', facing => {
    const {w, r, p, draw, fist, hand} = scene(skin);
    p.facing = facing;
    p.invulnTimer = 1;
    p.hurtFlashTimer = .09;
    for (const z of [w.getZone().zMin, w.getZone().zMax]) for (const alt of [0,81]) {
      p.z = z;
      p.alt = alt;
      draw(PUNCH_CONTACT - .001);
      expect(hand.visible).toBe(false);
      expect(r.playerSprite.texture).toBe(r.textures.get('fl_' + skin + '_throw_1'));
      draw(PUNCH_CONTACT + .001);
      expect(hand.visible).toBe(true);
      expect(hand.texture).toBe(fist);
      expect(r.playerSprite.texture).toBe(r.textures.get('fl_' + skin + '_throw_2'));
      expect(hand.tint).toBe(0xff8a8a);
      expect(hand.alpha).toBe(.65);
      expect(hand.tint).toBe(r.playerSprite.tint);
      expect(hand.alpha).toBe(r.playerSprite.alpha);
      expect(Math.sign(hand.scale.x)).toBe(facing);
      expect(Math.abs(hand.scale.x)).toBeCloseTo(hand.scale.y);
      const scale = w.getDepthScale(z);
      const clip = r.punchMasks[skin];
      expect(r.playerSprite.mask).toBe(clip);
      expect(clip.visible).toBe(true);
      const inside = (x,y) => clip.containsPoint({ x, y });
      expect(inside(191,110)).toBe(true); // hair
      expect(inside(177,130)).toBe(true); // forearm
      expect(inside(182,130)).toBe(skin === 'coat'); // red cuff
      expect(inside(185,130)).toBe(false); // old hand
      expect(inside(188,135)).toBe(false);
      expect(inside(188,141)).toBe(true);
      const arm = clip.toGlobal({x:180,y:130});
      const body = r.playerSprite.toGlobal({x:180-124,y:130-242});
      expect(arm.x).toBeCloseTo(body.x);
      expect(arm.y).toBeCloseTo(body.y);
      // Alpha >= 128 spans columns 0..77. Sample the outer edge and wrist in
      // texture coordinates, independently of the renderer's chosen anchor.
      const at = (x,y) => hand.toGlobal({x:x-hand.anchor.x*80, y:y-hand.anchor.y*64});
      const tip = at(78,34), wrist = at(0,34);
      expect((tip.x-p.x)*facing/scale).toBeCloseTo(FISTS.range, 2);
      expect((wrist.x-p.x)*facing/scale).toBeCloseTo(28.25, 2);
      expect((p.z-alt-wrist.y)/scale).toBeCloseTo(skin === 'coat' ? 56.8 : 57.2, 2);
      expect(hand.height/scale).toBeCloseTo(8, 2);
      expect(hand.width/scale).toBeCloseTo(10, 2);
      draw(.619);
      expect(hand.visible).toBe(true);
      draw(.621);
      expect(r.playerSprite.mask).toBeFalsy();
      expect(clip.visible).toBe(false);
      expect(hand.visible).toBe(false);
    }
  });

  it(skin+' removes the hand on interruption, pit, death and normal grenade frames', () => {
    const {w,r,p,draw,hand} = scene(skin);
    draw(.45);
    expect(hand.visible).toBe(true);
    w.inventory.addItem('grenade',1);
    expect(assignGear(w, 3, 'grenade')).toBe(true);
    expect(w.throwGrenade()).toBe(true);
    for (let i = 0; i < 6; i++) {
      p.actionPose.remaining = p.actionPose.duration * (1-(i+.1)/6);
      draw();
      expect(hand.visible).toBe(false);
      expect(r.playerSprite.mask).toBeFalsy();
      expect(r.playerSprite.texture).toBe(r.textures.get('fl_'+skin+'_throw_'+i));
    }
    p.actionPose = undefined;
    draw(.45);
    w.fallPit = w.getZone().pits[0];
    p.alt = -25;
    draw();
    expect(hand.visible).toBe(false);
    expect(r.playerSprite.mask).toBe(r.pitMask);
    expect(r.punchMasks[skin].visible).toBe(false);
    p.dead = true;
    draw();
    expect(r.playerRoot.visible).toBe(false);
    expect(r.playerSprite.mask).toBeFalsy();
    expect(r.pitMask.visible).toBe(false);
    w.fallPit = null;
    draw();
    expect(hand.visible).toBe(false);
    p.dead = false;
    draw(.45);
    expect(hand.visible).toBe(true);
    expect(r.playerSprite.mask).toBe(r.punchMasks[skin]);
    w.night.weapons.push('axe');
    equipWeapon(w,'axe');
    draw();
    expect(hand.visible).toBe(false);
  });
}

it.each([20,60,120])('displays the fist on the damage frame at %i Hz', hz => {
  const {w,r,p,hand} = scene('base');
  p.x = 595 - 38;
  const idle = new InputManager().sampleAndReset();
  for (let i = 0; i < hz; i++) {
    w.step(1/hz, {...idle,leftClickJustPressed:i===0});
    r.renderPlayer(w);
    if (w.night.damage.fn_boards) {
      expect(hand.visible).toBe(true);
      return;
    }
    expect(hand.visible).toBe(false);
  }
  throw new Error('No contact at 38');
});
it('shares a single fist and restores both clips on outfit changes and missing art', () => {
  const {w,r,draw,hand,fist} = scene('base');
  draw(.45);
  const baseMask = r.playerSprite.mask;
  draw(.5);
  expect(r.playerSprite.mask).toBe(baseMask);
  w.night.coat = true;
  draw();
  expect(hand.texture).toBe(fist);
  expect(baseMask.visible).toBe(false);
  expect(r.playerSprite.mask).toBe(r.punchMasks.coat);
  r.textures.delete('punch_round');
  draw();
  expect(hand.visible).toBe(false);
  expect(r.playerSprite.mask).toBeFalsy();
  expect(r.punchMasks.coat.visible).toBe(false);
});
