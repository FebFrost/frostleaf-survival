import { Container, Graphics, MeshSimple, Sprite, Texture } from 'pixi.js';
import type { NightObject, NightState, NightZone } from './contracts';
import { nightSprite } from './sceneArt';

type Pt = [number, number];
const dark = 0x1a1110;
const pen = (parent: Container) => parent.addChild(new Graphics());

function plane(root: Container, texture: Texture, points: Pt[], tint: number, uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
  const face = root.addChild(new MeshSimple({
    texture, vertices: new Float32Array(points.flat()), uvs: new Float32Array(uv),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]), topology: 'triangle-list',
  }));
  face.autoUpdate = false;
  face.tint = tint;
}

function nail(g: Graphics, [x, y]: Pt) {
  g.circle(x, y, 2.2).fill(0x241710).rect(x - 1, y - 1.5, 2, 1.4).fill(0xd5b499);
}

// The feet stay on the collision box. Above them the rear frame narrows
// and leans away, exposing the braces on the approach side of the rack.
export function timber(root: Container, floor: Container, zone: NightZone, o: NightObject,
  tex: (id: string) => Texture, scale: (z: number) => number) {
  const { zMin, zMax } = zone;
  const span = zMax - zMin, w = o.width ?? 54, h = o.height ?? 132;
  const origin = zMin - (o.alt ?? 0);
  root.position.set(o.x, origin);
  root.scale.set(1);
  // No passable lane exists behind this full-depth collider. Its approach
  // face must stay behind the striking arm even at the rear limit.
  root.zIndex = zMin - 1;
  const ground = floor.addChild(new Container());
  ground.position.copyFrom(root.position);
  const shadow = pen(ground);
  for (const pad of [13, 6, 1]) {
    shadow.poly([-w / 2 - pad, 0, w / 2 + pad * 1.8, 0, w / 2 + pad, span + 5, -w / 2 - pad, span + 2])
      .fill({ color: 0x050912, alpha: .26 });
  }
  const wall = root.addChild(new Container());
  const top = tex('prop_platform_wood_top'), beam = tex('prop_platform_wood_face');
  const steel = tex('prop_platform_steel_face');
  // Local u across the width, v along the walkable belt, a above the floor.
  function p(u: number, v: number, a = 1): Pt {
    const z = zMin + span * v;
    const k = scale(z) / scale(zMax);
    return [(u - .5) * w * (1 - (1 - k) * a) + (12 + (1 - v) * 23) * a, span * v - a * h * k + (u - .5) * a * 5];
  }
  const beamAlong = (parent: Container, from: Pt, to: Pt, thickness: number, tint: number, texture = beam) => {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    const sp = parent.addChild(new Sprite(texture));
    sp.anchor.set(0, .5);
    sp.position.set(...from);
    sp.width = Math.hypot(dx, dy);
    sp.height = thickness;
    sp.rotation = Math.atan2(dy, dx);
    sp.tint = tint;
    return sp;
  };
  const leg = (v: number) => {
    for (const u of [.88, .12]) {
      const foot = p(u, v, 0);
      beamAlong(wall, foot, p(u, v), 11, u > .5 ? 0x906353 : 0xf5be90);
      beamAlong(wall, p(u, v, .1), foot, 13, 0x998d83, steel);
    }
    beamAlong(wall, p(0, v, .1), p(1, v, .1), 11, 0xba9885);
  };
  leg(0);
  leg(.51);
  leg(1);
  const shoulder: Pt = [-w / 2 + 8, -h * .76];
  plane(wall, top, [shoulder, p(0, 0), p(0, 0, .35), [-w / 2, 0]], 0x966d58);
  for (const a of [.28, .58]) {
    beamAlong(wall, [-w / 2 + 5, -h * a], p(0, 0, a + .14), 6, 0xe2aa7b);
  }
  plane(wall, beam, [p(0, 0), p(0, 1), p(0, 1, 0), p(0, 0, 0)], 0x996949);
  const side = pen(wall);
  side.poly([p(0, 0), p(0, 1), p(0, 1, 0), p(0, 0, 0)].flat()).fill({ color: 0x180e09, alpha: .42 });
  for (const v of [0, .52, 1]) {
    const heel = p(.07, v, 0), shoulder = p(.07, v, .88);
    shoulder[0] = heel[0] + 5;
    beamAlong(wall, heel, shoulder, 8, 0xbf8668);
    beamAlong(wall, shoulder, p(.06, v), 9, 0xffc17a);
    beamAlong(wall, heel, [heel[0] + 1, heel[1] - 14], 9, 0x9e8d7a, steel);
  }
  for (const a of [.04, .47, .86]) beamAlong(wall, p(.05, 0, a), p(.05, 1, a), 7, 0xf1ac76);
  beamAlong(wall, p(0, 0, .9), p(.03, .5, .1), 8, 0xebbc8e);

  // Recessed planks sit below the two rim joists. Their angled end caps
  // follow the same projection as the far and near posts.
  plane(wall, top, [p(0, 0, .94), p(1, 0, .94), p(1, 1, .94), p(0, 1, .94)], 0xb1907c, [0, 0, 0, 1, 1, 1, 1, 0]);
  for (const u of [0, .79]) {
    plane(wall, beam, [p(u, 0), p(u, 1), p(u + .21, 1), p(u + .21, 0)], 0xffdfa9);
  }
  const joint = wall.addChild(new Container());
  for (const [v, a] of [[0, .02], [.42, -.025], [.88, .03]]) {
    const cross = v === .42 ? joint : wall;
    plane(cross, beam, [p(0, v + .1), p(1, v + .1 + a), p(1, v + .1 + a, .95), p(0, v + .1, .95)], 0x755648);
    plane(cross, beam, [p(-.03, v), p(1.03, v + a), p(1.03, v + .1 + a), p(-.03, v + .1)], 0xffdda9, [.22, 0, .52, 0, .52, 1, .22, 1]);
    const bolts = pen(cross);
    for (const u of [.1, .88]) nail(bolts, p(u, v + .05 + a * u));
  }
  beamAlong(joint, p(.15, .08), p(.85, .44), 9, 0xffdfb2);
  beamAlong(joint, p(.85, .51), p(.15, .93), 10, 0xeebf8a);
  beamAlong(wall, p(-.05, 0), p(1.04, 0), 10, 0xe6cbad, steel);
  // Open, cross-braced front trestle with a steel shoe at either end.
  plane(wall, top, [p(.05, 1, .95), p(.95, 1, .95), p(.95, 1, .08), p(.05, 1, .08)], 0x674937);
  for (const u of [.1, .9]) {
    beamAlong(wall, p(u, 1, 0), p(u, 1), 10, 0xdeaa83);
    beamAlong(wall, p(u, 1, .12), p(u, 1, 0), 12, 0xa29e97, steel);
  }
  for (const [a, tilt] of [[.17, .02], [.78, -.06]]) {
    beamAlong(wall, p(0, 1, a), p(1, 1, a + tilt), 12, 0xdbad8b);
  }
  wall.addChild(joint); // Crossbars sit above the recessed front planking.
  for (const [a, tilt] of [[.34, -.05], [.5, .03], [.63, .07]]) {
    const board = nightSprite(joint, 'broken_plank', w + 3, 19);
    board.anchor.set(.5);
    board.position.set(...p(.5, 1, a));
    board.rotation = tilt;
  }
  beamAlong(joint, p(.12, 1, .83), p(.88, 1, .19), 10, 0xffda9d);
  beamAlong(joint, p(.12, 1, .18), p(.88, 1, .79), 11, 0xffe9be);
  const bolts = pen(joint);
  for (const d of [-1, 1]) {
    const from = p(.5 + d * .17, 1, .62), to = p(.5 - d * .17, 1, .4);
    bolts.poly([...from, ...to], false).stroke({ color: 0xffbc68, width: 3.4, alpha: .83 });
  }
  for (const a of [.18, .79]) for (const u of [.12, .88]) nail(bolts, p(u, 1, a));
  beamAlong(wall, p(0, 1, .94), p(1, 1, .94), 14, 0xffeddd, steel);
  const split = wall.addChild(new Container());
  const crack = pen(split);
  const fissure = [p(.43, .12), p(.62, .31), p(.28, .45), p(.58, .51), p(.37, .68), p(.6, .9)];
  crack.poly(fissure.flat(), false).stroke({ color: dark, width: 7 });
  crack.poly(fissure.flat(), false).stroke({ color: 0xffb65b, width: 1.7 });
  for (const [u, v, d] of [[.12, .25, .26], [.88, .67, -.32]]) {
    beamAlong(split, p(u, v), p(u + d, v + .18), 9, 0xe7ae80);
  }
  for (const [a, d] of [[.6, .41], [.32, -.21]]) {
    const sp = nightSprite(split, 'broken_plank', w * .83, 16);
    sp.position.set(...p(.5, 1, a));
    sp.rotation = d;
  }
  // Debris belongs to the ground so it can never hide a passer-by.
  const rubble = ground.addChild(new Container());
  const chunks: Sprite[] = [];
  for (let i = 0; i < 19; i++) {
    const x = (i * 37) % 71 - 35, y = 5 + (i * 43) % (span - 9);
    const length = 9 + i * 13 % 24;
    const angle = Math.sin(i * 17) * .83;
    const shade = pen(rubble);
    shade.ellipse(x, y + 2, length * .6, 4).fill({ color: 0x07090c, alpha: .52 });
    const sp = i % 4 === 0 ? nightSprite(rubble, 'broken_plank', length, 8)
      : beamAlong(rubble, [x, y], [x + length, y], 4 + i % 3, 0xefba98);
    sp.anchor.set(.5);
    sp.position.set(x, y);
    sp.rotation = angle;
    chunks.push(sp);
  }
  let last: number | undefined, impulse = 0, collapsed: boolean | undefined, age = 1;
  return (s: NightState, time: number, dt: number) => {
    const damage = s.damage[o.id] ?? 0, done = !!s.flags[o.id];
    if (last !== undefined && damage > last) impulse = .2;
    if (done && collapsed === false) age = 0;
    collapsed = done; last = damage;
    impulse = Math.max(0, impulse - dt);
    age += dt;
    wall.x = impulse * 16 * Math.sin(time * 76);
    wall.visible = shadow.visible = !done;
    joint.visible = !damage;
    split.visible = !!damage;
    rubble.visible = done;
    if (done) chunks.forEach((sp, i) => {
      const t = Math.min(1, age / (.23 + i % 5 * .04));
      sp.y = 5 + (i * 43) % (span - 9) - (1 - t * t) * (18 + i % 4 * 13);
      sp.alpha = .55 + .45 * t;
    });
  };
}
