import type { Graphics } from 'pixi.js';

interface CombatParticle {
  kind: string;
  x: number;
  y: number;
  z?: number;
  angle?: number;
  facing?: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
  alpha: number;
}

// Local coordinates in hundredths of the particle size. Build once so separate
// instances of an effect always play the same silhouettes, even when paused.
type Layer = { points: number[]; color: number; alpha: number };
type Frame = Layer[];

function shard(frame: Frame, x: number, y: number, angle: number, length: number,
               width: number, color: number, alpha: number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  frame.push({ color, alpha, points: [
    x - c * length, y - s * length, x - s * width, y + c * width,
    x + c * length, y + s * length, x + s * width, y - c * width,
  ] });
}

function slashFrame(i: number, ice: boolean): Frame {
  const frame: Frame = [];
  const t = i / 8;
  const head = Math.min(1.22, -0.48 + t * 2.7);
  const tail = -1.28 + 1.95 * t ** 2;
  const radius = 90 + t * 22;
  const edge = ice ? 0x459edf : 0xdf693e;
  const light = ice ? 0xb9fcff : 0xffe5ac;

  // Two tapered crescents sweep from above the shoulder to knee height.
  function ribbon(r: number, width: number, offset: number, color: number, alpha: number) {
    const points: number[] = [];
    for (let j = 0; j <= 24; j++) {
      const u = j / 24;
      const a = tail + (head - tail) * u + offset;
      const c = Math.cos(a), s = Math.sin(a);
      points.push(c * r, s * r);
      if (j > 0 && j < 24) {
        const inner = r - width * Math.sin(Math.PI * u) * (0.45 + u);
        points.unshift(c * inner, s * inner);
      }
    }
    frame.push({ points, color, alpha });
  }
  const width = (0.55 + Math.sin(Math.PI * t)) * (1 - t * 0.68);
  ribbon(radius + 5, 34 * width, 0, edge, 0.38);
  ribbon(radius, 22 * width, 0, ice ? 0x7de8ff : 0xf0b260, 0.94);
  ribbon(radius - 1, 8 * width, 0, 0xffffff, 1);
  ribbon(radius - 30 * width, 4 * width, -0.18, light, 0.84);
  for (let j = 0; j < 7; j++) {
    const age = t - j * 0.09;
    if (age <= 0 || age >= 0.52) continue;
    const a = -0.86 + j * 0.29;
    const r = 95 + age * (35 + j % 3 * 20);
    shard(frame, Math.cos(a) * r, Math.sin(a) * r + age * 14,
      a + 0.65, 5 + j % 3 * 3, ice ? 3.5 : 1.6, j % 2 ? light : edge, 1 - age);
  }
  return frame;
}

function muzzleFrame(i: number): Frame {
  const frame: Frame = [];
  const length = [0.62, 1, 0.88, 0.64, 0.39, 0.17][i];
  const flare = [0, 0, 22, -11, 16, -36, 43, -14, 70, -22, 57, -8,
    100, 0, 53, 8, 68, 19, 39, 14, 21, 33, 22, 10];
  for (const [scale, color, alpha] of [
    [1.17, 0xff6923, 0.5], [1, 0xffb347, 1], [0.74, 0xffef87, 1], [0.52, 0xfffffa, 1],
  ]) {
    const points = flare.map((v, k) => v * scale * (k % 2 ? Math.sqrt(length) : length));
    frame.push({ points, color, alpha });
  }
  if (i >= 2) {
    shard(frame, 72 + i * 9, -i * 3, -0.19, 11, 2.8, 0xffdd76, 1);
    shard(frame, 60 + i * 8, i * 4, 0.32, 8, 2.5, 0xff9134, 1);
  }
  return frame;
}

function explosionFrame(i: number): Frame {
  const frame: Frame = [];
  const t = i / 15;
  const spread = 1 - (1 - t) ** 4;
  // Offset the smoke lobes vertically as hot gas rises. Keep their bases
  // translucent so a monster in front of the blast remains legible.
  for (let j = 0; j < 8 && i > 0; j++) {
    const a = j * Math.PI * 2 / 7;
    const core = j === 7;
    const r = (core ? 31 : 19 + j % 3 * 4) * spread;
    const x = core ? 0 : Math.cos(a) * spread * 36;
    const y = (core ? 0 : Math.sin(a) * spread * 29) - t * (32 + j % 3 * 9);
    const points: number[] = [];
    for (let k = 0; k < 10; k++) {
      const b = a + k * Math.PI / 5;
      points.push(x + r * Math.cos(b), y + r * Math.sin(b));
    }
    frame.push({ points, color: j % 2 ? 0x453749 : 0x6d5050, alpha: 0.64 * spread });
  }
  const heat = Math.max(0, 1 - t * 1.42);
  if (heat > 0) {
    const size = (0.36 + spread) * Math.sqrt(heat);
    for (const [scale, color, alpha] of [
      [1, 0xf15229, 0.83], [0.78, 0xff9628, 1], [0.55, 0xffdf61, 1], [0.34, 0xffffdf, 1],
    ]) {
      const points: number[] = [];
      // A brief spiky flash rolls into uneven lobes as the fireball rises.
      for (let j = 0; j < 48; j++) {
        const a = j * Math.PI / 24 + (1 - scale) * 0.48;
        const lobe = 45 + 7 * Math.sin(5 * a + t * 7) + 5 * Math.cos(9 * a - t * 4);
        const jet = j % 4 === 0 ? (19 + (j * 11) % 23) * heat ** 3 : 0;
        const r = (lobe + jet) * size * scale;
        points.push(Math.cos(a) * r, Math.sin(a) * r * 0.88 - 35 * t);
      }
      frame.push({ points, color, alpha });
    }
  }
  for (let j = 0; j < 12; j++) {
    const a = j * Math.PI / 6 + 0.17 * Math.sin(j * 4);
    const r = (73 + j % 4 * 7) * spread;
    shard(frame, Math.cos(a) * r, Math.sin(a) * r * 0.78 - t * (40 - 34 * t),
      a, 2 + 14 * (1 - t), 2.1, j % 2 ? 0xffcc52 : 0xff7332, 0.95);
  }
  return frame;
}

const ice = Array.from({ length: 9 }, (_, i) => slashFrame(i, true));
const steel = Array.from({ length: 9 }, (_, i) => slashFrame(i, false));
const muzzle = Array.from({ length: 6 }, (_, i) => muzzleFrame(i));
const blast = Array.from({ length: 16 }, (_, i) => explosionFrame(i));

export function drawCombatFx(g: Graphics, p: CombatParticle): void {
  if (p.life <= 0 || p.maxLife <= 0 || p.alpha <= 0) return;
  const t = 1 - Math.min(1, p.life / p.maxLife);
  let sequence: Frame[];
  let angle = 0;
  let direction = 1;
  switch (p.kind) {
    case 'slash':
      sequence = p.color === 0x7de8ff ? ice : steel;
      direction = p.facing ?? 1;
      break;
    case 'muzzle':
      sequence = muzzle;
      angle = p.angle ?? 0;
      break;
    case 'explosion': {
      sequence = blast;
      const radius = p.size * (1 - 0.82 * (1 - t) ** 3);
      g.ellipse(p.x, p.z ?? p.y, radius, radius * 0.45)
        .stroke({ color: 0xffdf88, width: 4 - 3 * t, alpha: (1 - t) * p.alpha });
      break;
    }
    default:
      return;
  }
  const c = Math.cos(angle) * p.size / 100;
  const s = Math.sin(angle) * p.size / 100;
  const opacity = p.alpha * (1 - t ** 2);
  const index = Math.min(sequence.length - 1, Math.floor(t * sequence.length));
  for (const layer of sequence[index]) {
    const points: number[] = [];
    for (let j = 0; j < layer.points.length; j += 2) {
      const x = layer.points[j] * direction, y = layer.points[j + 1];
      points.push(p.x + x * c - y * s, p.y + x * s + y * c);
    }
    g.poly(points).fill({ color: layer.color, alpha: layer.alpha * opacity });
  }
}
