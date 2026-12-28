import { Container, Graphics } from 'pixi.js';
import type { NightObject, NightState } from './contracts';
import { nightSprite } from './sceneArt';

// The placement already uses world units. Keep the foot and its contact
// shadow stationary while only the painted logs react to the axe.
export function timberArt(root: Container, o: NightObject) {
  const small = o.kind === 'chop_pile';
  const w = o.width ?? (small ? 96 : 264), h = o.height ?? (small ? 50 : 88);
  const depth = o.depth ?? (small ? 32 : 72);
  const stack = root.addChild(new Container());
  const shadow = stack.addChild(new Graphics());
  for (const k of [1, .78, .54]) {
    shadow.ellipse(0, 0, w * .51 * k, depth * .26 * k).fill({ color: 0x080810, alpha: .26 });
  }
  const logs = nightSprite(stack, o.kind, w, h);
  logs.anchor.set(.5, small ? .9901 : .9844);
  if (!small) return;

  const notchX = -.29 * w, notchY = -.25 * h;
  const split = stack.addChild(new Graphics());
  split.position.set(notchX, notchY);
  const cut = [-4, 3, 7, -6, 5, -10, 15, -19, 14, -23, 21, -29];
  split.poly(cut, false).stroke({ color: 0x28130e, width: 4 });
  split.poly(cut, false).stroke({ color: 0xffce87, width: 1.6 });
  const chips = Array.from({ length: 7 }, (_, i) => {
    const size = 6 + (i * 5) % 7;
    const chip = nightSprite(root, 'broken_plank', size, size * 78 / 228);
    chip.anchor.set(.5);
    chip.visible = false;
    return chip;
  });
  let last: number | undefined;
  let age = 1;
  return (s: NightState, _time: number, dt: number) => {
    const broken = !!s.flags[o.id];
    const stage = broken ? (o.hp ?? 2) : s.damage[o.id] ?? 0;
    stack.visible = !broken;
    split.visible = stage > 0;
    // Loading a partially cut or broken pile must not replay the strike.
    if (last !== stage) age = last !== undefined && stage > last ? 0 : 1;
    else if (age >= 1) return;
    last = stage;
    const kick = Math.max(0, 1 - age / .16);
    logs.x = 2.5 * kick * Math.sin(age * 85);
    split.x = notchX + logs.x;
    logs.tint = age < .08 ? 0xffba74 : 0xffffff;
    chips.forEach((chip, i) => {
      const t = Math.min(1, age / (.26 + .025 * i));
      chip.visible = t < 1 && (broken || i < 4) && !s.flags[o.id + '_wood'];
      if (!chip.visible) return;
      chip.position.set(notchX + (i % 2 ? 1 : -1) * (16 + 4 * i) * t,
        notchY * (1 - t) - (65 + i * 8) * t * (1 - t));
      chip.rotation = i + t * (i % 2 ? 5 : -6);
      chip.alpha = Math.min(1, (1 - t) * 4);
    });
    age = age >= .42 ? 1 : Math.min(.42, age + dt);
  };
}
