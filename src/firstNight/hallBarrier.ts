import { Container, Graphics, type Texture } from 'pixi.js';
import type { NightObject, NightState, NightZone } from './contracts';
import { nightSprite } from './sceneArt';

// Landmarks on the 216 × 648 painting, relative to its upper left.
// All three shoes and their contact shadows use one uniform projection.
const shoes = [[44, 636, 39], [124, 420, 27], [185, 265, 26]] as const;

export function timber(root: Container, floor: Container, zone: NightZone, o: NightObject,
  _tex: (id: string) => Texture, _scale: (z: number) => number) {
  const span = zone.zMax - zone.zMin;
  const k = span / (shoes[0][1] - shoes[2][1]);
  const width = 216 * k, height = 648 * k;
  const origin = zone.zMin - (o.alt ?? 0);
  root.position.set(o.x, origin);
  root.scale.set(1);
  // Keep the player's fist in front even at the back of the corridor.
  root.zIndex = zone.zMin - 1;
  const ground = floor.addChild(new Container());
  ground.position.copyFrom(root.position);
  const shadow = ground.addChild(new Graphics());
  const wall = root.addChild(new Container());
  const restX = -(shoes[0][0] + shoes[2][0]) * .5 * k;
  wall.position.set(restX, -shoes[2][1] * k);
  const sprite = nightSprite(wall, 'hall_barricade', width, height);
  sprite.position.set(width / 2, height);
  for (const [x, y, half] of shoes) {
    const cx = wall.x + x * k, cy = wall.y + y * k;
    shadow.ellipse(cx, cy, half * k + 5, 5).fill({ color: 0x06080b, alpha: .42 });
    shadow.ellipse(cx, cy, half * k, 2).fill({ color: 0x05060a, alpha: .68 });
  }

  // A fresh split on the middle post stays visible after the impact.
  const split = wall.addChild(new Graphics());
  split.scale.set(k);
  const path = [96, 186, 112, 221, 106, 236, 120, 268, 114, 281, 124, 313];
  split.poly(path, false).stroke({ color: 0x271511, width: 9 });
  split.poly(path, false).stroke({ color: 0xffd897, width: 3 });
  split.moveTo(119, 268).lineTo(128, 249).lineTo(127, 241).stroke({ color: 0x30160e, width: 5 });

  // The first blow sheds a few chips. The rest fall on the second blow.
  // Keep all fragments on the floor layer so crossing actors remain visible.
  const chips = Array.from({ length: 14 }, (_, i) => {
    const size = i < 3 ? 10 + i * 2 : 13 + i * 17 % 24;
    const x = i < 3 ? -13 + i * 12 : i * 37 % 81 - 40;
    const y = i < 3 ? span * .5 + i * 7 : 6 + i * 43 % (span - 12);
    const sp = nightSprite(ground, 'broken_plank', size, size * 78 / 228);
    sp.anchor.set(.5);
    const shade = ground.addChildAt(new Graphics(), 0);
    shade.ellipse(x, y + 2, size * .5, 2.5).fill({ color: 0x06070b, alpha: .5 });
    return { sp, shade, x, y, angle: Math.sin(i * 17) * .85 };
  });
  let previous: number | undefined;
  let age = 1;
  return (s: NightState, _time: number, dt: number) => {
    const stage = s.flags[o.id] ? 2 : s.damage[o.id] ? 1 : 0;
    // Loading a checkpoint should not replay the original impact.
    if (previous === stage && age >= 1) return;
    if (previous !== stage) age = previous !== undefined && stage > previous ? 0 : 1;
    previous = stage;
    wall.visible = shadow.visible = stage !== 2;
    split.visible = stage === 1;
    const kick = Math.max(0, 1 - age / .19);
    wall.x = restX + 3 * kick * Math.sin(age * 90);
    sprite.tint = age < .085 ? 0xffb36b : stage === 1 ? 0xdac2b1 : 0xffffff;
    chips.forEach(({ sp, shade, x, y, angle }, i) => {
      sp.visible = stage === 2 || (stage === 1 && i < 3);
      const settled = stage === 2 && i < 3;
      const t = settled ? 1 : Math.min(1, age / (.26 + i % 5 * .045));
      shade.visible = sp.visible && t === 1;
      sp.position.set(x * t, y - (1 - t * t) * (44 + i % 4 * 15));
      sp.rotation = angle + (1 - t) * (i % 2 ? 2 : -2);
      sp.alpha = 1 - .28 * t;
    });
    // Always draw the settled frame once, including after a long pause.
    age = age >= .45 ? 1 : Math.min(.45, age + dt);
  };
}
