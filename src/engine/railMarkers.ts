import type { Graphics } from 'pixi.js';
import type { GameWorld } from '../core/world';
import { RADIO, SIGNAL_RANGE, VALVES } from '../core/whiteLine';

// Coordinates here are world units. The parent container applies zoom and camera shake once.
export function drawRailMarkers(g: Graphics, world: GameWorld, clock: number) {
  const z = world.getZone();
  const line = world.rail;
  const pulse = 0.5 + Math.sin(clock * 4) * 0.5;
  const amber = 0xffbe54;
  const green = 0x81f5c8;
  function pin(x: number, y: number, color: number) {
    const h = y - pulse * 3;
    g.poly([x, h - 9, x + 8, h, x, h + 9, x - 8, h]).fill(0x15212c).stroke({ color, width: 1.5 });
    g.poly([x, h - 4, x + 3, h, x, h + 4, x - 3, h]).fill(color);
  }
  if (z.id === 'desolate_highway' && !line.route) {
    const ex = z.exits.find(e => e.id === 'highway_to_yard')!;
    pin(ex.x, ex.z! - 158, amber);
  }
  for (const n of z.lootNodes) {
    if (n.id.startsWith('wl_tag_') && !world.getRuntime().lootedNodes[n.id]) {
      pin(n.x, n.z! - n.alt! - 96, 0x7fe7ff);
    }
  }
  for (const s of z.stations) {
    if (s.kind !== 'rail') continue;
    const y = s.z! - (s.alt ?? 0);
    const scale = world.getDepthScale(s.z!);
    const index = VALVES.indexOf(s.id);
    const open = index >= 0 && index < world.quests.white_heat.count;
    const active = line.next?.id === s.id;
    if (open) {
      g.circle(s.x, y - 44 * scale, 15 * scale).stroke({width: 2, color: green, alpha: 0.75});
      for (let i = 0; i < 4; i++) {
        const t = (clock * 0.63 + i * 0.25) % 1;
        g.circle(s.x + Math.cos(i * 4 + clock) * 6, y - (90 + t * 28) * scale, 2 + t * 5)
          .fill({color: 0xe1fbff, alpha: (1 - t) * 0.26});
      }
    }
    if (active && !line.hold) pin(s.x, y - (s.id === RADIO.id ? 121 : 108) * scale, amber);
    if (s.id === RADIO.id && (line.hold || line.route)) {
      const color = line.route ? green : amber;
      for (const offset of [0, 0.5]) {
        const phase = (clock * 0.85 + offset) % 1;
        g.circle(s.x - 9 * scale, y - 82 * scale, 7 + phase * 34)
          .stroke({ color, width: 1.4, alpha: (1 - phase) * 0.75 });
      }
    }
  }
  if (line.hold && z.id === 'wind_signal') {
    const color = line.inRange ? green : 0xff5669;
    g.ellipse(RADIO.x, RADIO.z, SIGNAL_RANGE.x, SIGNAL_RANGE.z)
      .fill({ color, alpha: 0.055 }).stroke({ color, alpha: 0.62 + pulse * 0.24, width: 2 });
  }
}
