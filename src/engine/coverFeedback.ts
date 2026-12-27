import { Graphics, type Container, type Sprite } from 'pixi.js';
import type { GameWorld } from '../core/world';
import { coverForZone } from '../data/cover';

type Impact = { x: number; y: number; age: number; hp: number; destroyed: boolean };
type Target = {
  wrap: Container; sprite: Sprite; cracks: Graphics; tint: number;
  maxHp?: number; hp?: number; impact?: Impact;
};

// Cracks live in the prop's depth layer, so both the foreground cutout and
// platform elevation affect them. Sparks instead use projected world space.
export class CoverFeedback {
  private readonly targets = new Map<string, Target>();

  clear() {
    for (const { wrap, sprite, cracks, tint } of this.targets.values()) {
      if (!cracks.destroyed) cracks.destroy();
      if (!sprite.destroyed) sprite.tint = tint;
      if (!wrap.destroyed) wrap.visible = true;
    }
    this.targets.clear();
  }

  bind(id: string, wrap: Container, sprite: Sprite, maxHp?: number) {
    const cracks = wrap.addChild(new Graphics());
    cracks.position.set(sprite.x, sprite.y - sprite.anchor.y * sprite.height);
    this.targets.set(id, { wrap, sprite, cracks, tint: sprite.tint, maxHp });
  }

  hit(payload: Record<string, unknown>) {
    const { id, x, y, hp, maxHp, destroyed } = payload;
    const target = typeof id === 'string' && this.targets.get(id);
    if (!target || typeof x !== 'number' || typeof y !== 'number' || typeof hp !== 'number') return;
    if (typeof maxHp === 'number') target.maxHp = maxHp;
    target.impact = { x, y, hp, age: 0, destroyed: destroyed === true || hp === 0 };
  }

  update(world: GameWorld, dt: number, graphics: Graphics) {
    for (const [id, target] of this.targets) {
      const { wrap, sprite, cracks, tint } = target;
      target.maxHp ??= coverForZone(world.getZone()).find(box => box.id === id)?.maxHp;
      const max = target.maxHp;
      if (!max) continue;
      const hp = world.getCoverHp(id) ?? max;
      if (hp !== target.hp) {
        wrap.visible = hp > 0;
        target.hp = hp;
        cracks.clear();
        if (hp > 0 && hp < max) {
          const table = id.startsWith('prop:table:');
          const w = sprite.width, h = sprite.height;
          const x = w * 0.12, y = h * (table ? 0.12 : 0.35);
          const length = h * (table ? 0.18 : 0.36);
          // A short fork grows into a longer fracture near failure.
          for (const offset of [1, 0]) {
            const a = x + offset;
            cracks.moveTo(a, y).lineTo(a-5, y+length*0.32).lineTo(a-2, y+length*0.5)
              .lineTo(a-8, y+length*0.76);
            if (hp <= max / 2) {
              cracks.lineTo(a-6, y+length).moveTo(a-5, y+length*0.32)
                .lineTo(a-11, y+length*0.25).lineTo(a-14, y);
            }
            cracks.stroke({ color: offset ? 0xffbc76 : 0x170f12, alpha: offset ? 0.62 : 0.96, width: 1.5 });
          }
        }
      }
      // The world is authoritative even when a save was loaded in this zone.
      if (target.impact && hp > target.impact.hp) target.impact = undefined;
      const hit = target.impact;
      sprite.tint = hit && hit.age < 0.09 ? 0xffb073 : hp <= max / 2 ? 0xc3afab : tint;
      if (!hit) continue;
      const { age, x, y, destroyed } = hit;
      const life = destroyed ? 0.42 : 0.19;
      if (age < life) {
        const alpha = 1 - age / life;
        if (age < 0.08) graphics.circle(x, y, 3 + age * 80).stroke({ color: 0xffdf9d, alpha, width: 2 });
        for (let i = 0; i < (destroyed ? 10 : 4); i++) {
          const vx = ((i * 71) % 177) - 88;
          const vy = -52 - (i * 37) % 100;
          const sx = x + vx * age, sy = y + vy * age + 290 * age * age;
          graphics.moveTo(sx, sy).lineTo(sx + vx * 0.04, sy + (vy + 580 * age) * 0.04)
            .stroke({ color: i % 3 ? 0xffbd70 : 0x936447, alpha, width: destroyed ? 3 : 1.5 });
        }
      }
      if (!destroyed && age < 0.75) {
        const cx = wrap.x + sprite.x, cy = wrap.y + cracks.y - 8;
        const alpha = Math.min(1, (0.75 - age) * 5);
        graphics.rect(cx - 16, cy, 32, 5).fill({ color: 0x121419, alpha });
        graphics.rect(cx - 15, cy + 1, 30 * hp / max, 3).fill({ color: 0xffb362, alpha });
      }
      hit.age += dt;
      if (hit.age >= (destroyed ? life : 0.75)) target.impact = undefined;
    }
  }
}
