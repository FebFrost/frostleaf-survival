import type { Graphics } from 'pixi.js';
import type { MonsterEntity } from '../core/types';
import { MONSTER_SPECS } from '../core/monster';
import { bladeReach, iceDepth, isCivilian, northCivilians, northInfected, slashDepth } from '../core/northExtra';

export const northTextures: Record<string, string> = {};
for (const kind of [...northCivilians, ...northInfected]) {
  const actions = { idle: 4, move: 6, attack: isCivilian(kind) ? 4 : 6, death: 4 };
  for (const [action, count] of Object.entries(actions)) {
    for (let i = 0; i < count; i++) {
      const frame = action + '_' + i;
      northTextures['north_' + kind + '_' + frame] = './assets/north_extra/' + kind + '/' + action + '/' + frame + '.png';
    }
  }
}

// Ground markings use the same unscaled world distances as northStrike.
export function drawNorthAttack(g: Graphics, m: MonsterEntity, scale: number): void {
  const spec = MONSTER_SPECS[m.kind];
  const warning = m.state === 'windup';
  const t = warning ? 1 - m.windupTimer / spec.windupDuration : (spec.attackCooldown - m.attackCooldown) / 0.2;
  if (t > 1) return;
  const y = m.y;
  if (m.kind === 'blackice') {
    const radius = m.attackRange;
    if (warning) {
      g.ellipse(m.x, y, radius, iceDepth).fill({ color: 0x27234b, alpha: 0.23 })
        .stroke({ color: 0x98caff, width: 2 });
      g.ellipse(m.x, y, radius * (1 - t), iceDepth * (1 - t))
        .stroke({ color: 0xdecaff, width: 2 });
    } else {
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        const x = m.x + Math.cos(a) * radius * 0.85;
        const z = y + Math.sin(a) * iceDepth * 0.85;
        g.poly([x - 5, z, x + 6, z, x + 10 * Math.cos(a), z - (18 + i % 3 * 5) * (1 - t)])
          .fill({ color: 0x25203b, alpha: 1 - t }).stroke({ color: 0x9ad8ff, width: 1, alpha: 1 - t });
      }
    }
    return;
  }
  const lamp = m.kind === 'miner';
  const color = lamp ? 0xffc64e : 0xff6d4d;
  const dir = m.facing;
  const reach = lamp ? m.attackRange : bladeReach;
  const travel = lamp ? 0 : Math.max(0, ((m.targetX ?? m.x) - m.x) * dir - 32);
  const end = m.x + (reach + travel) * dir;
  if (warning) {
    const start = m.x + (travel - 10) * dir;
    g.rect(Math.min(start, end), y - slashDepth, reach + 10, slashDepth * 2)
      .fill({ color, alpha: 0.08 + 0.16 * t }).stroke({ color, width: 1.5 });
    if (lamp) {
      const x = m.x + 13 * dir * scale;
      const top = y - 77 * scale;
      g.poly([x, top, end, y - slashDepth, end, y + slashDepth])
        .fill({ color, alpha: 0.12 + t * 0.18 });
      g.circle(x, top, 3 + t * 4).fill(0xfff8ca);
    } else {
      g.moveTo(m.x, y).lineTo(end, y).lineTo(end - 11 * dir, y - 6)
        .stroke({ color, width: 2 });
    }
  } else {
    g.moveTo(m.x + 16 * dir, y - 62).quadraticCurveTo(end + dir * 12, y - 55, end, y - 13)
      .stroke({ color, width: 4, alpha: 1 - t });
  }
}
