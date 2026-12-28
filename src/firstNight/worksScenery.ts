import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { LightDef } from '../core/types';
import type { NightObject, NightState, NightZone } from './contracts';
import { WORKS_SECONDS } from './works';

type Exit = NightZone['exits'][number];
type Tex = (key: string) => Texture;
type Tick = (state: NightState) => void;
const steel = 'prop_platform_steel_top', stripe = 'prop_platform_steel_face';
const black = 0x0c1119, gold = 0xffbf53, green = 0x6affb9, red = 0xff4133;
const g = (parent: Container) => parent.addChild(new Graphics());
function sheet(root: Container, texture: Texture, x: number, y: number, w: number, h: number, tint = 0xffffff) {
  const s = root.addChild(new Sprite(texture));
  s.position.set(x, y);
  s.width = w; s.height = h; s.tint = tint;
  return s;
}

function bolts(face: Graphics, x: number, y: number) {
  face.circle(x, y, 2.1).fill(black).rect(x - 1, y - 1.6, 2, 1.5).fill(0xadb6bb);
}

// Enamel plates use the same small punched stencil on both sides of a door.
const stencil: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], '-': [0, 0, 0, 14, 0, 0, 0],
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14],

};
function plate(root: Container, x: number, y: number, code: string) {
  const f = g(root);
  f.position.set(x, y);
  const w = Math.max(42, code.length * 12 + 18);
  f.rect(-w / 2, -12, w, 25).fill(black).rect(1 - w / 2, -11, w - 2, 22).fill(0x887757)
    .rect(2 - w / 2, -10, w - 4, 20).fill(0x24252a);
  for (const sign of [-1, 1]) bolts(f, sign * (w / 2 - 5), 0);
  if (code === '西' || code === '东') {
    const strokes = code === '西' ?
      [[-9, -8, 9, -8], [-8, 8, -8, -3, 8, -3, 8, 8, -8, 8], [-3, -8, -3, 1, -6, 4], [2, -8, 2, 3, 6, 3]] :
      [[-9, -6, 9, -6], [0, -10, -7, 1, 9, 1], [1, -4, 1, 8, -2, 8], [-4, 3, -9, 8], [5, 3, 9, 8]];
    for (const path of strokes) f.poly(path, false).stroke({ color: gold, width: 2 });
    return;
  }
  [...code].forEach((char, i) => stencil[char].forEach((bits, row) => {
    for (let col = 0; col < 5; col++) if (bits & (16 >> col))
      f.rect(1 - code.length * 6 + i * 12 + col * 2, -7 + row * 2, 2, 2).fill(gold);
  }));
}
function boltSymbol(root: Container, x: number, y: number) {
  const f = g(root);
  f.position.set(x, y);
  f.poly([-13, 12, 0, -12, 13, 12]).fill(gold).stroke({ color: black, width: 2 });
  f.poly([0, -6, -5, 3, 0, 3, -1, 10, 5, 0, 1, 0, 3, -6]).fill(black);
}
function lamp(root: Container, x: number, y: number, width: number) {
  const rim = g(root);
  rim.rect(x - width / 2 - 3, y - 6, width + 6, 12).fill(black).rect(x - width / 2 - 1, y - 4, width + 2, 8).fill(0x68707c);
  const lens = g(root);
  lens.rect(x - width / 2, y - 3, width, 6).fill(0xffffff);
  lens.rect(x - width / 2 - 2, y - 6, width + 4, 12).fill({ color: 0xffffff, alpha: .16 });
  for (let i = 3; i < width; i += 5) rim.rect(x - width / 2 + i, y - 4, 1, 8).fill(black);
  return lens;
}
function signal(s: NightState) {
  return s.flags.fn_works_gate ? green : s.flags.fn_works_power ? gold : red;
}

export function worksDoor(ex: Exit) {
  return ex.kind === 'door' && (ex.id.startsWith('fn_works_') || ex.id.startsWith('fn_siding_works_'));
}

// Both access shafts recede away from the station office. The west one
// has only a narrow strip between the workbench and the nearest eaves.
function accessShaft(root: Container, tex: Tex, east: boolean) {
  if (!east) {
    root.scale.x *= .9;
    root.x -= 11 * root.scale.x;
    root.zIndex -= 1; // The office eaves overhang this shaft in the closest layout.
  }
  const outer = root.addChild(new Container());
  outer.scale.x = east ? 1 : -1;
  const depth = east ? 48 : 17;
  const end = 46 + depth;
  const base = g(outer);
  base.ellipse(8, 0, 57, 6).fill({ color: black, alpha: .6 });
  base.poly([42, 3, end + 4, -14, end + 4, -190, 42, -175]).fill(black);
  const side = outer.addChild(new Container());
  side.position.set(45, -1);
  side.skew.y = -Math.atan2(16, depth);
  side.scale.x = Math.hypot(16, depth) / depth;
  sheet(side, tex(steel), 0, -175, depth, 175, 0x738799);
  sheet(side, tex(stripe), 0, -17, depth, 15, 0x99a4ae);
  const vent = g(side);
  vent.rect(3, -148, depth - 5, 57).fill(black);
  for (let y = -145; y < -94; y += 6) {
    vent.rect(5, y, depth - 9, 3).fill(0x495563).rect(5, y, depth - 9, 1).fill(0x98a6af);
  }
  for (const x of [5, depth - 5]) {
    vent.rect(x - 2, -86, 4, 67).fill(0x1c222b).rect(x - 2, -86, 1, 67).fill(0x77838a);
    for (const y of [-82, -24]) bolts(vent, x, y);
  }
  const roof = g(outer);
  roof.poly([-48, -175, depth - 48, -194, end + 4, -194, end + 4, -185, 48, -167, -48, -167]).fill(0x19202b);
  roof.poly([-49, -174, depth - 48, -195, end, -195, end + 5, -188, 48, -170]).fill(0x7b91a8);
  roof.poly([-49, -174, depth - 48, -194, depth - 33, -197, end - 31, -195, end - 7, -197, end + 2, -194,
  end + 5, -190, 54, -175, 46, -171, 33, -173, 15, -171, -7, -174, -32, -172]).fill(0xb7cbdf);
  roof.poly([depth - 48, -194, depth - 33, -197, end - 31, -195, end - 7, -197, end + 2, -194, end - 16, -192, depth - 30, -193]).fill(0xe0edf8);
  roof.poly([44, -2, 52, -9, 56, -8, end - 6, -21, end + 6, -17, end + 1, -13, 52, 3, 38, 2]).fill(0x8399b1);
  roof.poly([44, -2, 52, -9, 56, -8, end - 6, -21, end + 4, -18, end - 6, -17, 54, -4]).fill(0xc9deec);
  const face = root.addChild(new Container());
  face.scale.x = .87;
  return face;
}

export function workshopEntry(parent: Container, ex: Exit, tex: Tex, light: LightDef): Tick {
  const outside = ex.id.startsWith('fn_siding_');
  const east = ex.id.endsWith('_east');
  const root = outside ? accessShaft(parent, tex, east) : parent;
  const power = !(east || ex.id.endsWith('_west'));
  const shell = g(root);
  shell.ellipse(0, 1, 59, 7).fill({ color: black, alpha: .65 });
  shell.rect(-52, -176, 104, 176).fill(black);
  sheet(root, tex(steel), -49, -171, 98, 169, 0x84929e);
  sheet(root, tex('prop_doorway_door'), -53, -146, 106, 146, power ? 0xd2bc90 : 0xadccdb);
  for (const d of [-1, 1]) {
    const x = d * 45;
    const beam = sheet(root, tex(stripe), x, -74, 148, 11);
    beam.anchor.set(.5); beam.rotation = d * Math.PI / 2;
    const trim = g(root);
    trim.rect(x - 7, -150, 2, 150).fill(0x768795);
    trim.rect(x - 8, -14, 16, 14).fill(0x252830);
    bolts(trim, x, -7);
  }
  sheet(root, tex(stripe), -54, -154, 108, 12);
  sheet(root, tex(steel), -53, -3, 106, 6);
  if (outside) {
    const snow = g(root);
    snow.poly([-55, 1, -50, -6, -45, -5, -41, -7, -29, 0, -37, 2]).fill(0xb2c8db);
    snow.poly([28, 0, 39, -5, 45, -4, 49, -8, 55, 1, 39, 2]).fill(0xc5d9e7);
    snow.poly([-54, -171, -47, -177, -25, -175, -3, -178, 17, -176, 38, -178, 51, -175, 54, -170]).fill(0xc1d6ea);
    for (const x of [-45, -40, 31, 43]) snow.poly([x, -172, x + 2, -161 - Math.abs(x % 7), x + 4, -172]).fill(0xabbdcd);
  }
  plate(root, 0, -161, power ? 'A-01' : east ? '东' : '西');
  if (power) boltSymbol(root, 0, -90);
  const lens = lamp(root, 0, -130, 27);
  const lock = root.addChild(new Container());
  if (east) {
    sheet(lock, tex(stripe), -44, -74, 88, 15);
    const clasp = g(lock);
    clasp.roundRect(-8, -83, 16, 19, 7).stroke({ width: 4, color: 0xbab8ac });
    clasp.rect(-12, -75, 24, 19).fill(gold).stroke({ color: black, width: 2 });
    clasp.circle(0, -68, 3).fill(black).rect(-1, -67, 3, 7).fill(black);
  }
  return s => {
    lock.visible = east && !s.flags.fn_works_passed;
    lens.tint = light.color = lock.visible ? red : power && !s.flags.fn_works_power ? gold : green;
  };
}

export function breaker(root: Container, tex: Tex, light: LightDef): Tick {
  const conduit = g(root);
  for (const side of [-1, 1]) {
    const x = side * 33;
    for (const [width, color] of [[10, black], [6, 0x696366], [2, 0xab9e84]]) {
      conduit.poly([x, -120, x, -181, x + side * 20, -201, x + side * 86, -201], false).stroke({ width, color });
    }
    conduit.rect(x + side * 65 - 4, -208, 8, 14).fill(0x313b44);
  }
  conduit.ellipse(0, 0, 61, 6).fill({ color: black, alpha: .64 });
  conduit.rect(-54, -163, 108, 163).fill(black);
  sheet(root, tex(steel), -51, -160, 102, 157, 0xa9b6bd);
  sheet(root, tex(stripe), -53, -22, 106, 17);
  const body = g(root);
  body.rect(-39, -123, 78, 89).fill(0x38404a).stroke({ color: black, width: 3 });
  body.rect(-31, -115, 62, 73).fill(0x12161d);
  for (const d of [-1, 1]) {
    for (const y of [-118, -39]) bolts(body, d * 35, y);
    body.rect(d * 19 - 6, -108, 12, 59).fill(0x5d4537);
    body.rect(d * 19 - 4, -108, 3, 58).fill(0xc18456);
    for (const y of [-104, -53]) body.circle(d * 19, y, 5).fill(0xb7b4a4).circle(d * 19, y, 2).fill(black);
  }
  boltSymbol(root, 0, -81);
  plate(root, 0, -146, 'A-01');
  const arm = root.addChild(new Container());
  arm.y = -79;
  const metal = g(arm);
  for (const d of [-1, 1]) {
    metal.rect(d * 19 - 4, -26, 8, 27).fill(0x8396a0).rect(d * 19 - 2, -26, 2, 24).fill(0xcedad7);
    metal.circle(d * 19, 0, 6).fill(0x4c5560);
    bolts(metal, d * 19, 0);
  }
  metal.roundRect(-31, -34, 62, 16, 3).fill(0xaf3621).stroke({ color: black, width: 2 });
  metal.rect(-27, -32, 54, 3).fill(0xff803e);
  for (let i = -12; i < 14; i += 4) metal.rect(i, -29, 2, 10).fill(0x72291d);
  const lens = lamp(root, 0, -129, 27);
  return s => {
    arm.scale.y = s.flags.fn_works_power ? -1 : 1;
    lens.tint = light.color = signal(s);
  };
}

// View along the lane: the far jamb is on the far-right corner of the
// collision footprint, the near one on the near-left. Each rib stays at
// full pitch until it winds into the roller box at the top.
export function shutter(root: Container, front: Container, floor: Container, zone: NightZone, o: NightObject, tex: Tex, light: LightDef): Tick {
  const h = o.height ?? 250, w = o.width ?? 62, span = zone.zMax - zone.zMin;
  root.label = o.id + ':back';
  front.label = o.id + ':front';
  const floorTrack = floor.addChild(new Container({ label: o.id + ':track' }));
  floorTrack.position.copyFrom(root.position);
  const shade = g(floorTrack);
  shade.poly([-w * .7, 3, w * .8, 3, w * .95, -span, -w * .56, -span]).fill({ color: black, alpha: .55 });
  const track = g(floorTrack);
  for (const d of [-1, 1]) {
    track.poly([d * w / 2, 0, d * w / 2, -span], false).stroke({ color: 0x11171c, width: 6 });
    for (let j = 0; j < span - 4; j += 14) track.rect(d * w / 2 - 2, -j - 6, 4, 6).fill(0xc6954c);
  }
  function diagonal(parent: Container, y: number) {
    const layer = parent.addChild(new Container());
    layer.position.set(-w / 2, y);
    layer.skew.y = -Math.atan2(span, w);
    layer.scale.x = Math.hypot(w, span) / w;
    return layer;
  }
  const threshold = diagonal(floorTrack, 0);
  sheet(threshold, tex(stripe), 0, -6, w, 9);
  const stop = lamp(threshold, w / 2, -1, w - 6);
  function pillar(parent: Container, x: number, y: number) {
    const post = parent.addChild(new Container({ label: 'pillar' }));
    post.position.set(x, y);
    const frame = g(post);
    frame.rect(-9, -h, 18, h).fill(black);
    sheet(post, tex(steel), -7, -h, 14, h, 0x778796);
    const rib = g(post);
    rib.rect(-7, -h, 2, h).fill(0x9da2a3).rect(3, -h, 3, h).fill(0x171e2a);
    for (let i = 28; i < h - 15; i += 35) {
      rib.rect(-8, -i, 16, 8).fill(0x202530).rect(-8, -i, 16, 2).fill(0x6e7681);
      bolts(rib, -2, -i + 4);
    }
    sheet(post, tex(stripe), -12, -19, 24, 19);
    rib.rect(-14, -4, 28, 5).fill(0x181a21);
    return post;
  }
  pillar(root, w / 2, -span);
  const panel = diagonal(root, 0);
  panel.label = 'curtain';
  const pitch = 14, clearance = h - 32;
  const ribs = Array.from({ length: Math.ceil(clearance / pitch) }, (_, i) => {
    const strip = panel.addChild(new Container());
    sheet(strip, tex(steel), 0, 0, w, pitch);
    const seam = g(strip);
    seam.rect(0, 1, w, pitch - 3).fill({ color: 0x9ebcc8, alpha: i % 2 ? .35 : .28 });
    seam.rect(0, 0, w, 2).fill(0x151923).rect(0, 2, w, 2).fill(0x95a3a7);
    seam.rect(0, pitch - 3, w, 3).fill({ color: black, alpha: .48 });
    for (const x of [5, w - 6]) seam.rect(x, 4, 1.2, 2).fill(0x10191d);
    return strip;
  });
  const skirt = panel.addChild(new Container());
  sheet(skirt, tex(stripe), 0, -20, w, 20);
  const rubber = g(skirt);
  rubber.rect(0, -4, w, 4).fill(black).rect(0, -6, w, 2).fill(0xfab852);
  // Safety arm across the lane. It stays latched until the shutter has
  // cleared the actor, then folds against the front post in the last second.
  // The two sockets project to the same hinge. Leave the cross-lane arm
  // with the shutter until it folds into the near jamb.
  const rearSocket = root.addChild(new Container());
  rearSocket.x = -w / 2;
  const safety = rearSocket.addChild(new Container({ label: 'safety' }));
  safety.position.set(0, -66);
  const length = Math.hypot(span, w);
  const paint = g(safety);
  paint.rect(0, -6, length, 12).fill(black).rect(0, -4, length, 8).fill(0xfdc14a);
  for (let x = 5; x < length - 10; x += 16) {
    paint.poly([x, -4, x + 8, -4, x + 4, 4, x - 4, 4]).fill(0x282328);
  }
  paint.rect(0, -4, length, 1).fill({ color: 0xffffff, alpha: .6 });
  paint.rect(length - 6, -5, 6, 10).fill(0xf06642);
  const shell = diagonal(root, -h);
  sheet(shell, tex(steel), -4, -9, w + 8, 46);
  const grill = g(shell);
  grill.rect(-2, 1, w + 4, 22).fill(0x151f29);
  for (let i = 0; i < w; i += 4) {
    grill.poly([i, 2, i + 4, 22], false).stroke({ width: 1, color: 0x59616b });
    grill.poly([i + 4, 2, i, 22], false).stroke({ width: 1, color: 0x353d45 });
  }
  sheet(shell, tex(stripe), -4, 24, w + 8, 14);
  const cover = g(root);
  cover.poly([-w / 2, -h - 9, w / 2, -h - span - 9, w / 2 + 17, -h - span - 9, -w / 2 + 17, -h - 9]).fill(0x56616c);
  cover.poly([-w / 2 + 17, -h - 9, w / 2 + 17, -h - span - 9, w / 2 + 17, -h - span + 5, -w / 2 + 17, -h + 5]).fill(0x2c3740);
  const latchedAngle = -Math.atan2(span, w);
  const cap = sheet(root, tex(steel), -w / 2 + 8, -h - 9, length, 13);
  cap.anchor.set(0, .5);
  cap.rotation = latchedAngle;
  const bands = g(root);
  for (let i = 0; i < 6; i++) {
    const x = -w / 2 + i * w / 6, y = -h - 9 - i * span / 6;
    bands.rect(x, y, 17, 3).fill(0x191e26).rect(x, y - 1, 17, 1).fill(0x8396a0);
    bolts(bands, x + 9, y + 1);
  }
  const near = pillar(front, 0, 0);
  const motor = g(near);
  motor.rect(-14, -h - 10, 49, 53).fill(black);
  sheet(near, tex(steel), -12, -h - 8, 45, 49);
  plate(near, 11, -h + 9, 'A-01');
  const lens = lamp(near, 10, -h + 30, 35);
  const tail = lamp(near, 0, -55, 12);
  lens.label = 'signal';
  tail.label = 'tail';
  const cable = g(near);
  cable.rect(8, -h + 45, 4, h - 103).fill(black).rect(9, -h + 45, 1, h - 103).fill(0xa99776);
  const interlock = g(near);
  interlock.circle(0, -67, 7).fill(0x717274).stroke({ color: black, width: 2 });
  bolts(interlock, 0, -67);
  interlock.roundRect(-9, -101, 18, 25, 3).fill(0x272a2d).stroke({ color: black, width: 2 });
  boltSymbol(near, 0, -90);
  return s => {
    const open = !!s.flags.fn_works_gate;
    const left = s.worksSeconds ?? 0;
    const progress = open ? 1 : s.flags.fn_works_power ? Math.min(1, Math.max(0, 1 - left / WORKS_SECONDS)) : 0;
    const rise = (clearance + 20) * progress;
    const release = !s.flags.fn_works_power ? 0 : Math.max(0, Math.min(.96, 1 - left));
    const socket = release > 0 ? front : rearSocket;
    if (safety.parent !== socket) socket.addChildAt(safety, 0);
    safety.rotation = latchedAngle + (-Math.PI / 2 - latchedAngle) * release;
    safety.visible = !open;
    for (let i = 0; i < ribs.length; i++) {
      const y = -rise - (i + 1) * pitch;
      const rib = ribs[i];
      rib.visible = y + pitch > -clearance;
      rib.y = Math.max(y, -clearance);
      rib.scale.y = Math.max(0, 1 - (rib.y - y) / pitch);
    }
    skirt.y = -rise;
    skirt.visible = rise < clearance;
    shade.alpha = 1 - .83 * progress;
    stop.visible = !open;
    const color = signal(s);
    lens.tint = tail.tint = stop.tint = light.color = color;
    tail.alpha = stop.alpha = open || !s.flags.fn_works_power ? 1 : .7 + .3 * Math.cos(left * 14);
  };
}
