import { expect, it, vi } from 'vitest';
import { Sprite, Texture, TextureSource } from 'pixi.js';
import { MemoryStorage } from '../src/core/save';
import { HD2DRenderer } from '../src/engine/renderer';
import { drawThrowGuide } from '../src/engine/heldGrenade';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignGear, equippedGear, gearSlots } from '../src/firstNight/combat';
import { grenadePreview } from '../src/firstNight/grenade';
import { InputManager } from '../src/engine/input';

function scene(skin, slot, count = 2) {
  const w = new FirstNightWorld(new MemoryStorage());
  w.enterZoneImmediate('fn_range', 840, 560);
  w.night.coat = skin === 'coat';
  w.inventory.addItem('grenade', count);
  expect(assignGear(w,slot,'grenade')).toBe(true);
  const r = new HD2DRenderer();
  r.playerSprite = new Sprite();
  const grenade = new Texture({ source: new TextureSource({ width:64, height:64 }) });
  r.textures.set('item_grenade', grenade);
  const texture = vi.spyOn(r,'tex').mockReturnValue(Texture.WHITE);
  const circle = vi.spyOn(r.worldFxGraphics,'circle');
  const idle = new InputManager().sampleAndReset();
  const aimScreen = { x:(1080-w.cameraX)*w.cameraZoom, y:(555-w.cameraY)*w.cameraZoom };
  const step = (input = {}) => w.step(1/60,{...idle,aimScreen,...input});
  function draw() {
    circle.mockClear();
    r.renderPlayer(w);
    r.renderWorldFx(w,1/60);
    r.renderScreenOverlay(w,w.cameraX,w.cameraY);
    expect(r.knuckles.visible).toBe(false);
    expect(r.playerSprite.mask).toBeFalsy();
    return {
      frame: texture.mock.lastCall[0],
      dots: circle.mock.calls.filter(([, , radius]) => radius === 1.6),
      sight: r.crosshairGraphics.getLocalBounds().width,
    };
  }
  return {w, r, p:w.player, hand:r.heldGrenade, grenade, step, draw};
}

it.each([1, 1.45, 1.55])('keeps throw dots outlined and separated at %fx', zoom => {
  const {w,step,r,hand} = scene('base',1);
  w.setCameraZoom(zoom);
  step({rightClickJustPressed:true, aimScreen:{
    x:(w.player.x-410-w.cameraX)*zoom, y:(w.player.z-w.cameraY)*zoom,
  }});
  const marks = [];
  r.renderPlayer(w);
  drawThrowGuide({
    circle(x,y,r) {
      return { fill(style) { marks.push({x,y,r,...style}); } };
    },
  }, w, hand, r.playerSprite);
  const path = grenadePreview(w);
  const stride = Math.max(1, Math.ceil((path.length-1)/10));
  const p = w.player;
  const spread = Math.max(5,zoom*(Math.hypot(p.aimOffsetX,p.aimOffsetY)-34)*Math.tan(p.crosshairSpread));
  const expected = path.filter(({x,z,alt},i)=>i>0 && i%stride===0 &&
    Math.hypot(x-p.x-p.aimOffsetX,z-alt-p.y+52-p.aimOffsetY)*zoom > spread+2.3*zoom+1);
  expect(expected.length).toBeGreaterThan(2);
  expect(marks).toHaveLength(expected.length*2);
  expect(marks.length).toBeLessThanOrEqual(20);
  expected.forEach(({x,z,alt},i) => {
    const y = z-alt;
    const rim = marks[i*2], core = marks[i*2+1];
    expect(rim).toMatchObject({x,y,r:2.3,color:0x18202c});
    expect(core).toMatchObject({x,y,r:1.6,color:0xffe4a8});
    expect(rim.alpha).toBeGreaterThan(.5);
    expect(core.alpha).toBeGreaterThan(.6);
    if (i) {
      const prev = marks[i*2-2];
      expect((Math.hypot(x-prev.x,y-prev.y)-2*rim.r)*w.cameraZoom).toBeGreaterThan(2);
      expect(core.alpha).toBeLessThan(marks[i*2-1].alpha);
    }
  });
});

it.each([['fn_range',1],['fn_range',1.45],['fn_range',1.55],['fn_control',1.45]])(
  'keeps low throws clear of both grips and the sight in %s at requested %fx', (zone,requested) => {
  for (const skin of ['base','coat']) for (const facing of [-1,1]) {
    const {w,p,step,draw,hand} = scene(skin,4);
    w.enterZoneImmediate(zone,430,560);
    if (zone==='fn_control') step({interactJustPressed:true});
    w.setCameraZoom(requested);
    const zoom = w.cameraZoom;
    const aimScreen = {x:(p.x+48*facing-w.cameraX)*zoom,y:(p.y+27-w.cameraY)*zoom};
    for (let i=0; i<56; i++) step({rightClickJustPressed:i===0,aimScreen});
    const {dots} = draw();
    expect(hand.visible).toBe(true);
    expect(dots.length).toBeGreaterThanOrEqual(2);
    for (const [i,[x,y]] of dots.entries()) {
      const h = Math.hypot(Math.max(0,Math.abs(x-p.x-hand.x)-16*Math.abs(hand.scale.x)),
        Math.max(0,Math.abs(y-p.z-hand.y-9*hand.scale.y)-26*hand.scale.y));
      expect(h).toBeGreaterThan(2.3);
      const sx = Math.abs(x-p.x-p.aimOffsetX)*zoom, sy = Math.abs(y-p.y+52-p.aimOffsetY)*zoom;
      expect(Math.hypot(Math.min(sx,sy),Math.max(0,Math.max(sx,sy)-14))).toBeGreaterThan(2.3*zoom+0.9);
      if (i) expect(Math.hypot(x-dots[i-1][0],y-dots[i-1][1])).toBeGreaterThanOrEqual(7);
    }
  }
});

it.each([
  ['base',525,24,-8], ['base',525,24,7], ['base',560,24,-8],
  ['coat',525,24,7], ['coat',560,24,-8], ['coat',560,45,27],
])('avoids the lowered %s hand at Z%i, offset ±%i,%i', (skin,z,dx,dy) => {
  for (const side of [-1,1]) {
    const {w,p,r,step,draw} = scene(skin,4);
    w.enterZoneImmediate('fn_control',430,z);
    w.setCameraZoom(1.45);
    w.night.flags.fn_ordnance = true;
    const aimScreen = {x:(p.x+side*dx-w.cameraX)*w.cameraZoom,y:(p.y+dy-w.cameraY)*w.cameraZoom};
    for (let i=1;i<=57;i++) {
      step({rightClickJustPressed:i===1,aimScreen});
      if (i!==17 && i!==57) continue;
      const {dots,frame} = draw();
      expect(frame).toBe('fl_'+skin+'_throw_1');
      const s = r.playerSprite.scale.y;
      const hx = p.x+side*s*(skin==='coat'?42:40);
      const hy = p.y-s*(skin==='coat'?78:67);
      for (const [x,y] of dots) expect(Math.hypot(x-hx,y-hy)).toBeGreaterThan(8*s+2.3);
      if (z!==525 || dy!==-8) expect(dots.length).toBeGreaterThan(0);
    }
  }
});

it('draws multiple airborne icons with shadows and flashing fuses, then clears and falls back', () => {
  const {w,r,step,draw,grenade} = scene('coat',4,1);
  step({leftClickJustPressed:true});
  expect(equippedGear(w)).toBeNull();
  const first = w.projectiles[0];
  expect(first.kind).toBe('grenade');
  w.projectiles.push({...first,x:first.x+70,alt:12});
  const g = r.worldFxGraphics;
  const shadow = vi.spyOn(g,'ellipse');
  const icons = () => g.context.instructions.filter(i=>i.action==='texture' && i.data.image===grenade);
  const circles = radius => g.circle.mock.calls.filter(c=>c[2]===radius);
  r.animClock = 0;
  draw();
  expect(icons()).toHaveLength(2);
  w.projectiles.forEach(({x,z,alt},i) => {
    expect(icons()[i].data).toMatchObject({dx:x-9,dy:z-alt-9,dw:18,dh:18,alpha:1});
    expect(shadow.mock.calls.some(c=>c[0]===x && c[1]===z+1)).toBe(true);
    expect(circles(2.5)).toContainEqual([x,z-alt-3,2.5]);
  });
  r.animClock = 1/16;
  w.projectiles.shift();
  draw();
  expect(icons()).toHaveLength(1);
  expect(circles(2.5)).toHaveLength(0);
  r.textures.delete('item_grenade');
  draw();
  expect(icons()).toHaveLength(0);
  expect(circles(6)).toHaveLength(1);
  r.textures.set('item_grenade',grenade);
  w.projectiles.length = 0;
  draw();
  expect(icons()).toHaveLength(0);
  expect(circles(6)).toHaveLength(0);
});

for (const skin of ['base','coat']) {
  it.each([1,2,3,4])(skin+' carries the equipped grenade in arbitrary slot %i', slot => {
    const {p,r,hand,grenade,step,draw,w} = scene(skin,slot);
    expect(draw()).toEqual({frame:'fl_'+skin+'_idle_0',dots:[],sight:0});
    expect(hand.texture).toBe(grenade);
    expect(hand.visible).toBe(true);
    step({rightClickJustPressed:true});
    const initial = draw();
    expect(initial.frame).toBe('fl_'+skin+'_throw_1');
    expect(initial.dots.length).toBeGreaterThan(2);
    expect(initial.dots.length).toBeLessThanOrEqual(10);
    const points = grenadePreview(w);
    for (const [x,y] of initial.dots) expect(points.some(pt => x === pt.x && y === pt.z-pt.alt)).toBe(true);
    for (let i=0; i<50; i++) step();
    const focused = draw();
    expect(focused.sight).toBeGreaterThan(0);
    expect(focused.sight).toBeLessThan(initial.sight);
    expect(w.projectiles).toHaveLength(0);
    step({rightClickJustPressed:true});
    expect(draw().dots).toEqual([]);
    for (const facing of [-1,1]) for (const motion of ['RUN','WALK']) {
      p.facing = facing;
      p.locomotion = motion;
      for (let i=0; i<8; i++) {
        r.animClock = (i+.1)/(motion==='RUN'?13:10);
        expect(draw().frame).toBe('fl_'+skin+'_'+motion.toLowerCase()+'_'+i);
        expect(hand.visible).toBe(true);
        expect(Math.sign(hand.scale.x)).toBe(facing);
      }
    }
    p.locomotion = 'IDLE';
    w.night.weapons.push('pistol');
    assignGear(w,slot,'pistol');
    draw();
    expect(hand.visible).toBe(false);
  });

  it.each([1,2])(skin+' completes all six throw frames with %i grenade(s) before release', count => {
    const {w,p,step,draw,hand} = scene(skin,4,count);
    step({rightClickJustPressed:true});
    draw();
    step({leftClickJustPressed:true});
    const frames = new Set();
    for (let i=0; i<20 && p.actionPose?.kind==='throw'; i++) {
      const {frame,dots} = draw();
      frames.add(frame);
      expect(dots).toEqual([]);
      expect(hand.visible).toBe(false);
      step({leftHeld:true});
    }
    expect([...frames]).toEqual(Array.from({length:6},(_,i)=>'fl_'+skin+'_throw_'+i));
    expect(w.projectiles.filter(pr=>pr.kind==='grenade')).toHaveLength(1);
    expect(w.inventory.getCount('grenade')).toBe(count-1);
    expect(equippedGear(w)).toBe(count===1 ? null : 'grenade');
    expect(gearSlots(w)[3]).toBe(count===1 ? null : 'grenade');
    const after = draw();
    expect(hand.visible).toBe(count>1);
    if (count===1) expect(after).toEqual({frame:'fl_'+skin+'_idle_0',dots:[],sight:0});
  });
}

it('tracks raised and airborne grips, then hides the prop in a pit and on death', () => {
  const {w,p,r,hand,step,draw} = scene('coat',2);
  step({rightClickJustPressed:true});
  draw();
  expect(hand.visible).toBe(true);
  expect(hand.y).toBeCloseTo(-108*r.playerSprite.scale.y);
  p.alt = 74;
  p.onGround = false;
  p.invulnTimer = 1;
  for (const [index,velocity] of [360,200,0,-200].entries()) {
    p.vAlt = velocity;
    expect(draw().frame).toBe('fl_coat_jump_'+index);
    expect(hand.visible).toBe(true);
    expect(hand.y).toBeLessThan(-p.alt);
    expect(hand.alpha).toBe(r.playerSprite.alpha);
  }
  w.fallPit = { x:p.x-45, width:90, zMin:p.z-50, zMax:p.z+50 };
  p.alt = -10;
  r.renderPlayer(w);
  expect(r.playerSprite.mask).toBe(r.pitMask);
  expect(hand.visible).toBe(false);
  p.dead = true;
  r.renderPlayer(w);
  expect(hand.visible).toBe(false);
});
