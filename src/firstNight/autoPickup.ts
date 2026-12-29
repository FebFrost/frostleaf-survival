import { firstCover } from '../core/coverRay';
import { CONFIG } from '../data/config';
import { ITEM_DEFS } from '../data/items';
import type { NightObject } from './contracts';
import { isNightItem } from './pickupReceipt';
import type { FirstNightWorld } from './world';

// The coat checkpoint is 60 units away. Custom radii use the same depth
// weighting as interaction prompts (50 units of depth for the medical kit).
const reach = 60;

/** Validate the whole bundle before any inventory or progression changes. */
export function canTakeLoot(w: FirstNightWorld, o: NightObject): boolean {
  if (o.kind !== 'loot' || w.night.flags[o.id] || o.requires?.some(id => !w.night.flags[id])) return false;
  const items = o.items;
  if (!items?.length || items.some(i => !isNightItem(i.id) || !Number.isSafeInteger(i.count) || i.count <= 0))
    return false;
  // Food, wood, coat and weapons live in NightState. The inventory draft
  // accounts for partial stacks and multiple entries sharing the last slot.
  return w.inventory.canAddItems(items.filter(i => Object.hasOwn(ITEM_DEFS, i.id)));
}

export function inLootReach(w: FirstNightWorld, o: NightObject): boolean {
  const p = w.player;
  const alt = o.alt ?? 0;
  if (!p.onGround || Math.abs(p.alt - alt) > 1 ||
      Math.hypot(p.x - o.x, (p.z - o.z) * CONFIG.INTERACT_Z_SCALE) > (o.radius ?? reach)) return false;
  // Trace just above the support surface so the deck under both feet
  // doesn't block the reach. Use live cover so breaking a barrier frees it.
  return !firstCover(w.activeCover(), {x:p.x,z:p.z,alt:p.alt+8}, {x:o.x,z:o.z,alt:alt+8});
}

export function autoPickup(w: FirstNightWorld, claim: (o: NightObject) => boolean): void {
  if (w.player.dead || w.player.hp <= 0 || w.fallPit || w.sleeping ||
      w.transitionState !== 'none' || w.hitstopTimer > 0) return;
  for (const o of w.getZone().objects) {
    if (o.kind === 'loot' && !w.night.flags[o.id] && inLootReach(w,o) && canTakeLoot(w,o)) claim(o);
  }
}
