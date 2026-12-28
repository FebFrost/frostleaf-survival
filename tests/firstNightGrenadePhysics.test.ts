import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { createMonster } from '../src/core/monster';
import { GameWorld } from '../src/core/world';
import { CONFIG } from '../src/data/config';
import { InputManager } from '../src/engine/input';
import { assignGear, equippedGear, gearSlots } from '../src/firstNight/combat';
import { grenadeLaunch, grenadePreview, THROW_FOCUS, THROW_SPREAD } from '../src/firstNight/grenade';
import { FirstNightWorld } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();
afterEach(() => { vi.restoreAllMocks(); });
function setup(count = 2) {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  w.enterZoneImmediate('fn_woods', 990, 560);
  w.inventory.addItem('grenade', count);
  expect(assignGear(w, 3, 'grenade')).toBe(true);
  expect(w.isUnarmed()).toBe(false);
  return w;
}
function aim(w: FirstNightWorld, dx: number, dy = 0) {
  const p = w.player;
  return { x:(p.x + dx - w.cameraX) * w.cameraZoom, y:(p.y + dy - w.cameraY) * w.cameraZoom };
}

it.each([1, 1.45])('uses the down event at zoom %f without latching or repeating', zoom => {
  const w = setup();
  w.setCameraZoom(zoom);
  const cursor = aim(w, 180);
  w.step(1/60, {...idle, grenadeJustPressed:true});
  expect(w.projectiles).toHaveLength(0);
  const click = aim(w, -180, 40);
  w.step(1/60, {...idle, leftClickJustPressed:true, leftHeld:true, aimScreen:cursor, leftPressScreen:click});
  expect(w.player.aimOffsetX).toBeCloseTo(-180);
  expect(w.player.facing).toBe(-1);
  expect(w.player.aiming).toBe(false);
  expect(w.projectiles[0].vx).toBeLessThan(0);
  expect(w.projectiles[0].vAlt).toBeLessThan(0);
  for (let i=0; i<35; i++) w.step(1/60, {...idle,leftHeld:true});
  expect(w.projectiles).toHaveLength(1);
  expect(w.inventory.getCount('grenade')).toBe(1);
  w.step(1/60, {...idle, leftClickJustPressed:true, aimScreen:aim(w, 140)});
  expect(w.projectiles).toHaveLength(2);
  expect(w.player.actionPose?.kind).toBe('throw');
  expect(equippedGear(w)).toBeNull();
  expect(gearSlots(w)[2]).toBeNull();
  expect(w.isUnarmed()).toBe(true);
});

for (const side of [-1,1] as const) for (const focused of [false,true]) {
  it.each([1,2])('holds release facing '+side+' while backpedalling, aim='+focused+', stock=%i', count => {
    const w = setup(count);
    vi.spyOn(Math,'random').mockReturnValue(.5);
    const cursor = aim(w,side*255,-36);
    if (focused) for (let i=0;i<50;i++)
      w.step(1/60,{...idle,rightClickJustPressed:i===0,aimScreen:cursor});
    const moveX = -side;
    w.step(1/60,{...idle,moveX,leftClickJustPressed:true,aimScreen:cursor});
    const p = w.player;
    expect(Math.sign(w.projectiles[0].vx)).toBe(side);
    expect(p.facing).toBe(side);
    expect(p.aiming).toBe(focused && count>1);
    const reverse = aim(w,moveX*155,-10);
    for (let i=1;i<Math.ceil(.27*60);i++) {
      w.step(1/60,{...idle,moveX,aimScreen:reverse});
      expect(p.actionPose?.kind).toBe('throw');
      expect(p.facing).toBe(side);
      expect(Math.sign(p.vx)).toBe(moveX);
      if (p.aiming) expect((p.x+p.aimOffsetX-w.cameraX)*w.cameraZoom).toBeCloseTo(reverse.x);
    }
    expect(Math.abs(p.vx)).toBeCloseTo(CONFIG.WALK_SPEED*(p.aiming ? CONFIG.AIM_WALK_MULTIPLIER : 1));
    w.step(1/60,{...idle,moveX,aimScreen:reverse});
    expect(p.actionPose).toBeUndefined();
    expect(p.facing).toBe(moveX);
  });
}

it.each(['slot','load','death'])('releases throw facing after interruption by %s', reason => {
  const w=setup();
  w.step(1/60,{...idle,leftClickJustPressed:true,aimScreen:aim(w,-200)});
  expect(w.player.actionPose?.kind).toBe('throw');
  if (reason==='slot') w.step(1/60,{...idle,weaponSlotJustPressed:4});
  else if (reason==='load') {
    expect(w.saveManual()).toBe(true);
    expect(w.continueGame('manual')).toBe(true);
  } else {
    w['onPlayerDeath']();
    w['completeRespawn']();
  }
  expect(w.player.actionPose).toBeUndefined();
  w.step(1/60,{...idle,moveX:1});
  expect(w.player.facing).toBe(1);
});

it('toggles aim, tightens bearing and force, cancels on sprint or switching', () => {
  const w = setup();
  const toggle = () => w.step(1/60, {...idle,rightClickJustPressed:true,aimScreen:aim(w, 230)});
  toggle();
  const error = () => {
    const exact = grenadeLaunch(w), off = grenadeLaunch(w,1,1);
    return [Math.abs(off.vz-exact.vz), Math.abs(off.vx-exact.vx), Math.abs(off.vAlt-exact.vAlt)];
  };
  const before = error();
  for (let i=0; i<50; i++) w.step(1/60, idle);
  expect(w.player.aiming).toBe(true);
  expect(w.player.crosshairSpread).toBe(THROW_FOCUS);
  error().forEach((v,i) => expect(v).toBeLessThan(before[i] / 8));
  w.step(1/60, {...idle,leftClickJustPressed:true,aimScreen:aim(w, 230)});
  expect(w.player.aiming).toBe(true);
  expect(w.player.crosshairSpread).toBe(THROW_SPREAD);
  toggle();
  expect(w.player.aiming).toBe(false);
  toggle();
  w.step(1/60,{...idle,sprintJustPressed:true,sprintHeld:true,moveX:1});
  expect(w.player.aiming).toBe(false);
  toggle();
  w.step(1/60,{...idle,weaponSlotJustPressed:4});
  expect(w.player.aiming).toBe(false);
  expect(w.isUnarmed()).toBe(true);
});

it.each([20,30,60,120])('matches unbiased landings at %i Hz in both directions and depth', fps => {
  const w = setup(9);
  const rng = vi.spyOn(Math,'random').mockReturnValue(.5);
  for (const [dx,dz] of [[0,0],[65,0],[245,0],[-290,-45],[45,62],[0,-60],[250,30],[-300,30],[350,30]]) {
    w.enterZoneImmediate('fn_woods',990,560);
    Object.assign(w.player,{aimOffsetX:dx,aimOffsetY:52+dz});
    rng.mockClear();
    const path = grenadePreview(w);
    expect(rng).not.toHaveBeenCalled();
    const end = path[path.length-1];
    expect(end.x).toBeCloseTo(990+dx);
    expect(end.z).toBeCloseTo(560+dz);
    expect(end.alt).toBe(6);
    // Each row is an independent launch, not a burst from the last landing.
    w.player.attackCooldown = 0;
    expect(w.throwGrenade()).toBe(true);
    const g = w.projectiles[0], initial = g.vAlt;
    w.step(1/fps,idle);
    expect(g.vAlt).toBeCloseTo(initial - CONFIG.GRAVITY * .85 / fps);
    for (let i=0; i<fps && g.alt>6; i++) w.step(1/fps,idle);
    expect(g.x).toBeCloseTo(end.x);
    expect(g.z).toBeCloseTo(end.z);
    expect(g.alt).toBe(6);
    expect(g.vAlt).toBeGreaterThan(0);
  }
});

it('guards rapid clicks only through the throw pose, including the last grenade', () => {
  const w=setup();
  const click = () => w.step(1/60,{...idle,leftClickJustPressed:true,aimScreen:aim(w,220)});
  click();
  const frames = Math.ceil(w.player.actionPose!.duration * 60);
  expect(w.throwGrenade()).toBe(false);
  for (let i=1;i<frames;i++) click();
  expect(w.inventory.getCount('grenade')).toBe(1);
  click();
  expect(w.isUnarmed()).toBe(true);
  for (let i=1;i<frames;i++) click();
  expect(w.player.actionPose?.kind).toBe('throw');
  expect(w.player.meleeAnimTimer).toBe(0);
  expect(w.projectiles).toHaveLength(2);
  click();
  expect(w.player.meleeAnimTimer).toBeGreaterThan(0);
});

it('drops from a raised deck, stops preview on its surface, clears the lip when aimed beyond it', () => {
  const w = setup();
  w.enterZoneImmediate('fn_woods',990,560,96);
  vi.spyOn(w,'activeCover').mockReturnValue([{id:'step',xMin:910,xMax:1010,zMin:480,zMax:620,
    bottom:80,top:96,solid:true}]);
  vi.spyOn(Math,'random').mockReturnValue(.5);
  for (const dx of [0,145]) {
    Object.assign(w.player,{aimOffsetX:dx,aimOffsetY:52+(dx ? 96 : 0)});
    const path = grenadePreview(w);
    const end = path[path.length-1];
    expect(end.alt).toBeCloseTo(dx ? 6 : 96);
    expect(end.z).toBeCloseTo(560);
    w.player.attackCooldown = 0;
    expect(w.throwGrenade()).toBe(true);
    const g = w.projectiles[w.projectiles.length-1];
    expect(g.vAlt).toBeLessThan(0);
    for (let i=0; i<60 && g.vAlt<0; i++) w.step(1/60,idle);
    expect(g.alt).toBeCloseTo(end.alt,2);
    expect(g.x).toBeCloseTo(end.x,2);
  }
});

it('ends the preview at a narrow wall and reflects without penetrating', () => {
  const w = setup();
  vi.spyOn(Math,'random').mockReturnValue(.5);
  vi.spyOn(w,'activeCover').mockReturnValue([{id:'wall',xMin:1060,xMax:1061,zMin:480,zMax:620,
    bottom:0,top:200,solid:true}]);
  Object.assign(w.player,{aimOffsetX:300,aimOffsetY:52});
  const path = grenadePreview(w);
  expect(path[path.length-1].x).toBeCloseTo(1060);
  w.throwGrenade();
  for (let i=0; i<10; i++) {
    w.step(1/20,idle);
    expect(w.projectiles[0].x).toBeLessThan(1060);
  }
  expect(w.projectiles[0].vx).toBeLessThan(0);
});

it('retains the fuse and no self damage on a point blank toss', () => {
  const w = setup(1);
  const hp = w.player.hp;
  w.step(1/60,{...idle, leftClickJustPressed:true,aimScreen:aim(w,0)});
  expect(w.projectiles[0].maxLife).toBe(CONFIG.GRENADE_FUSE);
  expect(w.projectiles[0].damage).toBe(CONFIG.GRENADE_DAMAGE);
  for(let i=0;i<85;i++) w.step(1/60,idle);
  expect(w.drainEvents().filter(e=>e.type==='explosion')).toHaveLength(1);
  expect(w.player.hp).toBe(hp);
});

it.each([20, 30, 60, 120, 144])('keeps focused blasts on distant targets after bouncing at %i Hz', hz => {
  const rng = vi.spyOn(Math,'random').mockReturnValue(.5);
  for (const [dx,dz,alt] of [[340,16,0],[-374,22,0],[-340,16,96],[374,22,96]]) {
    const errors: number[][] = [[],[]];
    for (const focused of [false,true]) for (const direction of [.01,.5,.99]) for (const force of [.01,.5,.99]) {
      const w = setup(1);
      w.enterZoneImmediate('fn_woods',990,560,alt);
      if (alt) vi.spyOn(w,'activeCover').mockReturnValue([{id:'step',xMin:965,xMax:1015,
        zMin:510,zMax:610,bottom:80,top:alt,solid:true}]);
      const x=990+dx, z=560+dz;
      Object.assign(w.player,{aimOffsetX:dx,aimOffsetY:52+dz+alt,
        aiming:focused,crosshairSpread:focused ? THROW_FOCUS : THROW_SPREAD});
      const path = grenadePreview(w), end = path[path.length-1];
      expect(end.x).toBeCloseTo(x);
      expect(end.z).toBeCloseTo(z);
      rng.mockReturnValueOnce(direction).mockReturnValueOnce(force);
      expect(w.throwGrenade()).toBe(true);
      const g=w.projectiles[0];
      while (g.alt>6 && g.life>0) w.step(1/hz,idle);
      expect(g.vAlt).toBeGreaterThan(0);
      const first=g.x;
      if (direction===.5 && force===.5) {
        expect(first).toBeCloseTo(end.x);
        expect(g.z).toBeCloseTo(end.z);
      }
      while (g.life>1/hz) w.step(1/hz,idle);
      const witness=createMonster('zombie',x,z,1), hp=witness.hp;
      witness.stunTimer=2;
      w.getRuntime().monsters=[witness];
      w.step(1/hz,idle);
      expect(w.projectiles).toHaveLength(0);
      expect((g.x-first)*Math.sign(dx)).toBeGreaterThan(0);
      const dist = Math.hypot(g.x-x,(g.z-z)*CONFIG.GRENADE_Z_SCALE);
      errors[Number(focused)].push(dist);
      if (focused) {
        expect(dist).toBeLessThan(CONFIG.GRENADE_RADIUS);
        expect(witness.hp).toBeLessThan(hp);
      }
    }
    const [direct, focused] = errors.map(a=>a.reduce((sum,d)=>sum+d,0)/a.length);
    expect(focused).toBeLessThan(direct);
  }
});

it('keeps legacy Q and fixed launch speeds', () => {
  const w = new GameWorld(new MemoryStorage());
  w.inventory.addItem('grenade',1);
  w.step(1/60,{...idle,grenadeJustPressed:true});
  expect(w.projectiles[0].vx).toBe(CONFIG.GRENADE_THROW_VX);
  expect(w.projectiles[0].vAlt).toBeCloseTo(-CONFIG.GRENADE_THROW_VY - CONFIG.GRAVITY * .85 / 60);
});
