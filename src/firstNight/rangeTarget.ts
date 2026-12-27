import { Container, Graphics } from 'pixi.js';
import { rangeDisk } from './combat';
import type { NightObject, NightState, NightZone } from './contracts';
import { nightSprite } from './sceneArt';

type Tick = (state: NightState, time: number, dt: number) => void;
const ink = 0x101620, green = 0x69ffb7, red = 0xff4931;

function shootingLine(floor: Container, zone: NightZone, o: NightObject, far: boolean) {
  const x = o.x - (far ? 350 : 125);
  const paint = floor.addChild(new Graphics());
  const color = far ? 0xffbe50 : 0x62dfff;
  for (let y = zone.zMin + 8; y < zone.zMax; y += 20) {
    paint.rect(x - 4, y, 8, 15).fill(ink).rect(x - 2, y + 1, 4, 13).fill(color);
  }
  for (let i = 0; i < (far ? 3 : 1); i++) {
    const left = x + 8 + 13 * i;
    const points = [left, o.z - 10, left + 9, o.z, left, o.z + 10];
    paint.poly(points, false).stroke({color: ink, width: 8});
    paint.poly(points, false).stroke({color, width: 4});
  }
  return paint;
}

export function target(root: Container, o: NightObject, floor: Container, zone: NightZone): Tick {
  const far = o.kind === 'target_far';
  const paint = shootingLine(floor, zone, o, far);
  const { y, radius } = rangeDisk(o);
  const cy = y - root.y;
  if (far) {
    const bolt = y - radius + 4;
    // Run a short conduit behind the wall gate so the plate reads as its lock.
    const gate = zone.exits.find(ex => ex.requires?.includes(o.id));
    if (gate) {
      const wire = floor.addChild(new Graphics());
      const path = [o.x, bolt, o.x, y - 5, o.x + 5, y, gate.x - 10, y, gate.x, y + 10, gate.x, y + 48];
      wire.poly(path, false).stroke({color: ink, width: 5});
      wire.poly(path, false).stroke({color: 0x6e747a, width: 2});
      for (const offset of [19, 56]) {
        wire.rect(gate.x - offset - 2, y - 4, 4, 8).fill(ink);
        wire.rect(gate.x - offset - 1, y - 3, 2, 4).fill(0xa49881);
      }
    }
    const mount = nightSprite(root, 'range_mount', 21.08, 31.62);
    mount.anchor.set(.5, 1354 / 1536);
    mount.y = bolt - root.y;
  } else {
    root.addChild(new Graphics()).ellipse(0, 0, 33, 7).fill({color: 0x040812, alpha: .56});
    const stand = nightSprite(root, 'range_stand', 66, 66 * 982 / 1601);
    stand.anchor.set(801 / 1601, 889 / 982);
  }
  // The 1254px plate has a 1154 x 1164 opaque rim. Fit its mean diameter
  // uniformly and anchor the painted red center, not the transparent canvas.
  const size = radius * 2 * 1254 / 1159;
  const face = nightSprite(root, 'range_disc', size, size);
  face.anchor.set(620.2 / 1254, 627.8 / 1254);
  face.y = cy;
  const indicator = root.addChild(new Container());
  indicator.position.set(far ? radius + 20 : 0, far ? cy : -8);
  indicator.addChild(new Graphics()).roundRect(-14, -6, 28, 12, 3).fill(ink).stroke({color: 0x778089, width: 1});
  const lamp = indicator.addChild(new Graphics());
  lamp.roundRect(-11, -3, 22, 6, 2).fill(0xffffff).roundRect(-15, -7, 30, 14, 5).fill({color: 0xffffff, alpha: .16});

  // Only a live false -> true transition can start a pulse. Saves load settled.
  let previous: boolean | undefined;
  let age = 1;
  return (state, _time, dt) => {
    const done = !!state.flags[o.id];
    const ready = o.requires?.every(id => state.flags[id]) ?? true;
    if (done && previous === false) age = 0;
    previous = done;
    face.visible = !done || age < 1;
    face.alpha = done ? (1 - age) * (.65 + .35 * Math.cos(7 * Math.PI * age)) : 1;
    face.tint = done || ready ? 0xffffff : 0x95a1af;
    lamp.tint = done ? green : ready ? red : 0x57606a;
    paint.alpha = done ? .18 : ready ? 1 : .45;
    if (done) age = Math.min(1, age + dt);
  };
}
