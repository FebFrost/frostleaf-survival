import type { Graphics } from 'pixi.js';
import type { MonsterEntity, ProjectileEntity } from '../core/types';
import { MONSTER_SPECS } from '../core/monster';
import { CRUSH_DEPTH, LAMP_HEIGHT } from '../core/railEnemies';

export const railTextures: Record<string, string> = {};
for (const [kind, frames] of Object.entries({
  clacker: ['idle', 'step1', 'step2', 'brace', 'dash', 'stop', 'dead'],
  wisp: ['up', 'mid', 'down', 'cast', 'recoil', 'dead'],
})) {
  for (const pose of frames) {
    const key = kind + '_' + pose;
    railTextures[key] = './assets/white_line_creatures/' + key + '.png';
  }
}

export function railFrame(m: MonsterEntity): string {
  const recovering = m.attackCooldown > MONSTER_SPECS[m.kind].attackCooldown - 0.46;
  if (m.kind === 'wisp') {
    if (m.state === 'dead') return m.deathTimer > 0.42 ? 'wisp_recoil' : 'wisp_dead';
    if (m.state === 'windup') return 'wisp_cast';
    if (recovering || m.state === 'stun') return 'wisp_recoil';
    return ['wisp_up', 'wisp_mid', 'wisp_down', 'wisp_mid'][Math.floor(m.animTime * 15) % 4];
  }
  if (m.state === 'dead') return 'clacker_dead';
  if (m.state === 'windup') return 'clacker_brace';
  if (m.state === 'attack') return 'clacker_dash';
  if (recovering || m.state === 'stun') return 'clacker_stop';
  if (m.state === 'chase') {
    return ['clacker_step1', 'clacker_idle', 'clacker_step2', 'clacker_stop'][Math.floor(m.animTime * 10) % 4];
  }
  return 'clacker_idle';
}

export function drawRailWarning(g: Graphics, m: MonsterEntity): void {
  if (m.kind === 'clacker' && m.state === 'attack') {
    for (let i = 0; i < 3; i++) {
      const y = -m.alt - 5 - i * 7;
      g.moveTo(-m.facing * 26, y).lineTo(-m.facing * (76 - i * 9), y)
        .stroke({ color: 0xffbf53, width: 3 - i * 0.7, alpha: 0.7 });
    }
    return;
  }
  if (m.state !== 'windup' || m.targetX == null || m.targetZ == null) return;
  const progress = 1 - m.windupTimer / MONSTER_SPECS[m.kind].windupDuration;
  if (m.kind === 'clacker') {
    const x = m.targetX - m.x;
    const y = -m.alt;
    g.rect(Math.min(0, x), y - CRUSH_DEPTH, Math.abs(x), CRUSH_DEPTH * 2)
      .fill({ color: 0xff571f, alpha: 0.11 + progress * 0.16 })
      .stroke({ color: 0xff973a, width: 1.5, alpha: 0.8 });
    for (let i = 43; i < Math.abs(x) - 12; i += 36) {
      const a = i * m.facing;
      g.moveTo(a, y - 8).lineTo(a + 9 * m.facing, y).lineTo(a, y + 8)
        .stroke({ color: i < Math.abs(x) * progress ? 0xffec94 : 0xff8638, width: 3 });
    }
  } else if (m.kind === 'wisp') {
    const x = m.targetX;
    const y = m.targetZ - (m.targetAlt ?? 40);
    const sx = m.x + m.facing * 16;
    const sy = m.y - LAMP_HEIGHT;
    g.moveTo(sx, sy).lineTo(x, y).stroke({ color: 0x083747, width: 3, alpha: 0.55 });
    g.moveTo(sx, sy).lineTo(x, y).stroke({ color: 0x87ffff, width: 1.5, alpha: 0.9 });
    g.circle(x, y, 19 - 12 * progress).stroke({ color: 0x9dfbff, width: 2 });
    g.ellipse(x, m.targetZ, 16, 5).stroke({ color: 0x28dcff, width: 2 });
    g.circle(sx, sy, 6 + 12 * progress).fill({ color: 0x31edff, alpha: 0.28 });
    g.circle(sx, sy, 3 + 4 * progress).fill(0xf3ffff);
  }
}

export function drawColdlight(g: Graphics, pr: ProjectileEntity): void {
  const y = pr.z - pr.alt;
  g.ellipse(pr.x, pr.z, 10, 3).fill({ color: 0x28dcff, alpha: 0.55 });
  g.moveTo(pr.x - pr.vx * 0.12, y - pr.vy * 0.12).lineTo(pr.x, y)
    .stroke({ color: 0x20eaff, width: 4, alpha: 0.7 });
  g.circle(pr.x, y, 14).fill({ color: 0x00dfff, alpha: 0.24 });
  g.circle(pr.x, y, pr.radius).fill(0xcfffff).stroke({ color: 0x0985c2, width: 2 });
}
