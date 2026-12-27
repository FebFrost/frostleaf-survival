import { Container, Graphics, Text } from 'pixi.js';
import { beaconX } from '../data/relayTower';
import type { ZoneDef } from '../core/types';

// Stationary hardware lives behind the walking plane. Use world Y throughout,
// including the mast and lift above y=0, so the beacon lights track their lenses.
export function relayHardware(zone: ZoneDef) {
  const layer = new Container();
  const g = layer.addChild(new Graphics());
  function plate(x: number, y: number, label: string, color: number, width: number) {
    g.roundRect(x - width / 2, y - 12, width, 24, 2).fill(0x101c2a).stroke({ color, width: 1.5 });
    g.rect(x - width / 2, y - 14, width, 3).fill(0xd4ebfa);
    const t = new Text({ text: label, style: { fontFamily: 'Microsoft YaHei, sans-serif',
      fontSize: 13, fontWeight: 'bold', fill: color, letterSpacing: 1 }, resolution: 2 });
    t.position.set(x, y);
    t.anchor.set(0.5);
    layer.addChild(t);
  }
  if (zone.id === 'base_roof') {
    plate(1260, 358, '检修塔  ↗', 0xffce70, 92);
    return layer;
  }

  // Red and white aviation mast, guy wires, hanging feeder cables and insulators.
  for (const [x, top] of [[870, 80], [2070, -282]]) {
    for (const dir of [-1, 1]) {
      g.moveTo(x, top + 24).lineTo(x + dir * 350, 485).stroke({ width: 1.6, color: 0x22384b });
    }
    for (let y = top, i = 0; y < 485; y += 46, i++) {
      const w = 7 + i * 1.6;
      const color = i % 4 < 2 ? 0xaf3940 : 0xb8c7d7;
      for (const dir of [-1, 1]) {
        g.moveTo(x + dir * w, y).lineTo(x + dir * (w + 1.6), y + 46)
          .stroke({ width: 6, color: 0x182938 });
        g.moveTo(x + dir * w, y).lineTo(x + dir * (w + 1.6), y + 46)
          .stroke({ width: 4, color });
        g.moveTo(x - dir * w, y).lineTo(x + dir * (w + 1.6), y + 46)
          .stroke({ width: 2, color: 0x374357 });
      }
      g.rect(x - w - 3, y, w * 2 + 6, 4).fill(0x28354b);
    }
    g.rect(x - 4, top - 7, 8, 9).fill(0xff6961);
    g.circle(x, top - 5, 2.5).fill(0xfff6cc);
    for (const dir of [-1, 1]) {
      g.rect(x + dir * 23 - 5, top + 32, 10, 46).fill(0x23364a).stroke({ color: 0xcadceb, width: 2 });
      g.rect(x + dir * 14 - 9, top + 50, 18, 4).fill(0x172336);
    }
  }
  for (const dy of [0, 7, 17]) {
    g.moveTo(0, 210 + dy).quadraticCurveTo(450, 460 + dy, 870, 182 + dy)
      .quadraticCurveTo(1460, 330 + dy, 2070, -150 + dy)
      .quadraticCurveTo(2450, 70 + dy, 2710, -22 + dy).stroke({ color: 0x1d3040, width: dy ? 1.5 : 4 });
  }
  for (const [i, p] of zone.platforms.entries()) {
    const x = beaconX(p, i), y = p.zMin - p.height;
    const tint = i === 7 ? 0x81eeff : 0xffc15c;
    g.rect(x - 3, y - 40, 6, 49).fill(0x162431);
    g.roundRect(x - 8, y - 43, 16, 21, 4).fill(0x202331);
    g.roundRect(x - 5, y - 40, 10, 15, 3).fill(tint);
    g.rect(x - 2, y - 38, 4, 10).fill(0xfffadc);
    g.rect(x - 9, y - 45, 18, 3).fill(0xe5f1ff);
    plate(x - 42, y - 32, '0' + (i + 1) + (i === 7 ? ' ↓' : ' ↗'), tint, 52);
    if (i === 7) {
      for (const dx of [-66, 66]) g.rect(2500 + dx, y - 155, 9, 650).fill(0x27374c);
      plate(2500, y - 157, '检修梯  ↓  3F', tint, 132);
    }
  }
  plate(110, 350, '天台  3F', 0x81eeff, 92);
  return layer;
}
