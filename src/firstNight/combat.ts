import type { AmmoId, PlayerState, ProjectileEntity, WeaponDef, WeaponId } from '../core/types';
import type { GameWorld, InputSnapshot } from '../core/world';
import type { CoverBox } from '../data/cover';
import { CONFIG } from '../data/config';
import { SLOT_TO_WEAPON, WEAPON_DEFS } from '../data/items';
import type { NightObject, NightState, NightZone } from './contracts';

type CombatWorld = GameWorld & {
  night: NightState;
  readonly falling: boolean;
  hitObject(id: string, damage: number): void;
};
type Hand = 'main' | 'off';
export function nightCombat(world: GameWorld): world is CombatWorld {
  return 'night' in world && !!world.night;
}

export const AMMO_NAMES: Record<AmmoId, string> = { ammo_45: '手枪弹', ammo_9mm: '步枪弹' };
export const NIGHT_WEAPONS: Record<WeaponId, WeaponDef> = {
  ...WEAPON_DEFS,
  axe: { ...WEAPON_DEFS.axe, name: '手斧' },
  pistol: { ...WEAPON_DEFS.pistol, name: '手枪', description: '使用手枪弹，单发射击。右键切换瞄准，等待准星收紧。',
    spreadMax: 0.21, spreadMin: 0.014, shrinkRate: 0.32 },
  mp5: { ...WEAPON_DEFS.mp5, name: '步枪', description: '使用步枪弹，按住左键连射。短点射更准。',
    spreadMax: 0.18, spreadMin: 0.009, shrinkRate: 0.31 },
};
// Slot 1 is also the legacy save-compatible fallback. Ownership never derives from this definition.
export const FISTS: WeaponDef = {
  id: 'axe', slot: 1, type: 'melee', name: '徒手', damage: 6, range: 38, knockback: 36,
  cooldown: 0.34, icon: '', description: '贴近后出拳。可打破木障。',
};
export const PUNCH_CONTACT = 0.33;
export function equippedId(world: CombatWorld): WeaponId | null {
  const id = SLOT_TO_WEAPON[world.player.weaponSlot];
  return !world.player.unarmed && world.night.weapons.includes(id) ? id : null;
}

export function handWeapon(world: CombatWorld, hand: Hand): WeaponId | null {
  const id = world.player.hands?.[hand];
  return id && world.night.weapons.includes(id) ? id : null;
}

// A held button may continue only the burst started on this player and weapon.
// Keep input state out of saves and invalidate it on every equipment path.
const bursts = new WeakSet<PlayerState>();
export function nightTrigger(p: PlayerState, input: InputSnapshot, automatic: boolean, wasAiming: boolean) {
  if (!p.aiming || !wasAiming || !automatic || !input.leftHeld) bursts.delete(p);
  if (!p.aiming) return false;
  if (input.leftClickJustPressed) {
    if (automatic && input.leftHeld) bursts.add(p);
    return true;
  }
  return bursts.has(p);
}

function select(world: CombatWorld, id: WeaponId | null, slot = id ? NIGHT_WEAPONS[id].slot : 1 as const) {
  const p = world.player;
  const prevSlot = p.weaponSlot;
  if (equippedId(world) === id && prevSlot === slot && !!p.unarmed === !id) return;
  bursts.delete(p);
  world.cancelReload();
  p.weaponSlot = slot;
  p.unarmed = !id;
  if (!id || NIGHT_WEAPONS[id].type !== 'ranged') p.aiming = false;
  p.meleeAnimTimer = 0;
  p.actionPose = p.recoilWeapon = undefined;
  p.crosshairSpread = id ? NIGHT_WEAPONS[id].spreadMax ?? 0 : 0;
  world.emit('sfx', { name: 'weapon_switch', volume: 0.55 });
  world.emit('weapon_switched', { slot, prevSlot, dir: slot > prevSlot ? 1 : -1 });
}

export function assignHand(world: CombatWorld, hand: Hand, id: WeaponId | null): boolean {
  if (world.player.dead || world.falling) return false;
  if (id && !world.night.weapons.includes(id)) return false;
  const hands = world.player.hands ??= { main: null, off: null };
  const other = hand === 'main' ? 'off' : 'main';
  if (id && hands[other] === id) hands[other] = hands[hand];
  hands[hand] = id;
  select(world, id);
  return true;
}

export function equipWeapon(world: CombatWorld, id: WeaponId | null): boolean {
  if (world.player.dead || world.falling) return false;
  if (!id) { select(world, null); return true; }
  const preferred = NIGHT_WEAPONS[id].type === 'ranged' ? 'main' : 'off';
  const other = preferred === 'main' ? 'off' : 'main';
  const a = handWeapon(world, preferred), b = handWeapon(world, other);
  if (a && b && id !== a && id !== b) {
    if (!world.night.weapons.includes(id)) return false;
    select(world, id);
    return true;
  }
  return assignHand(world, b === id || (a && a !== id && !b) ? other : preferred, id);
}

export function switchNightWeapon(world: CombatWorld, input: InputSnapshot) {
  if (world.player.dead || world.falling) return;
  const slot = input.weaponSlotJustPressed;
  if (slot) {
    if (!equipWeapon(world, SLOT_TO_WEAPON[slot])) select(world, null, slot);
  } else if (input.weaponWheelDelta) {
    const cycle = [null, ...world.night.weapons];
    const i = cycle.indexOf(equippedId(world));
    equipWeapon(world, cycle[(i + Math.sign(input.weaponWheelDelta) + cycle.length) % cycle.length]);
  }
}

export function pileBox(o: NightObject) {
  const half = (o.width ?? 0)/2, depth = (o.depth ?? 0)/2;
  return {id:o.id, xMin:o.x-half, xMax:o.x+half, zMin:o.z-depth, zMax:o.z+depth,
    bottom:0, top:o.height ?? 0, solid:true, roundedTimber:true};
}

export function withinChopReach(p:PlayerState, o:NightObject) {
  return Math.abs(p.x-o.x) <= (o.width ?? 0)/2 + NIGHT_WEAPONS.axe.range &&
    Math.abs(p.z-o.z) <= CONFIG.MELEE_Z_RANGE_AXE && p.alt < (o.height ?? 0);
}

// Rounded logs shed a descending footprint toward the nearest open edge.
// Keep the feet airborne while sliding so the stack cannot serve as a jump pad.
export function slideOnTimber(p: PlayerState, box: CoverBox, zMin:number, dt:number) {
  const r = CONFIG.PLAYER_WIDTH/2, d = r*CONFIG.Z_SPEED_RATIO;
  const left = box.xMin-r, right = box.xMax+r, back = box.zMin-d, front = box.zMax+d;
  const dx = (p.x-left < right-p.x ? left : right)-p.x;
  const dz = (back >= zMin && p.z-back < front-p.z ? back : front)-p.z;
  if (Math.abs(dx) < Math.abs(dz)) {
    p.x += Math.sign(dx)*Math.min(Math.abs(dx),320*dt);
    p.vx = Math.sign(dx)*55;
  } else {
    p.z += Math.sign(dz)*Math.min(Math.abs(dz),200*dt);
    p.vz = Math.sign(dz)*35;
  }
  p.alt = box.top;
  p.vAlt = p.coyoteTimer = p.jumpBufferTimer = 0;
}

export function combatCover(world: CombatWorld, boxes: readonly CoverBox[], melee = false): readonly CoverBox[] {
  const zone = world.getZone() as NightZone;
  const result: (CoverBox & { nightBarrier?: true })[] = [...boxes];
  for (const o of zone.objects) {
    if (o.kind === 'log_pile' || o.kind === 'chop_pile') {
      if (o.kind === 'chop_pile' && world.night.flags[o.id]) continue;
      const box = pileBox(o);
      // Only the equipped axe's melee sweep sees HP. Bullets and blasts see solid timber.
      if (melee && o.kind === 'chop_pile' && equippedId(world) === 'axe' && withinChopReach(world.player,o))
        result.push({...box,nightBarrier:true,maxHp:o.hp});
      else result.push(box);
      continue;
    }
    if ((o.kind !== 'barrier' && o.kind !== 'shutter') || world.night.flags[o.id] || result.some(b => b.id === o.id)) continue;
    const shutter = o.kind === 'shutter';
    const half = (o.width ?? (shutter ? 62 : 32)) / 2;
    const bottom = o.alt ?? 0;
    // Sweeps precede grenade Z clamping. Close both ends through the same
    // 40-unit fringe in which the engine still simulates projectiles.
    const margin = shutter ? 40 : 0;
    // The slab stays solid for the whole countdown. Only wood participates
    // in damage resolution; the shutter has neither hit points nor a break event.
    const box: CoverBox = {
      id: o.id, xMin: o.x - half, xMax: o.x + half,
      zMin: zone.zMin - margin, zMax: zone.zMax + margin,
      bottom, top: bottom + (o.height ?? (shutter ? 250 : 100)), solid: true,
    };
    result.push(shutter ? box : { ...box, nightBarrier: true, maxHp: o.hp ?? 1 });
  }
  return result;
}

// In projected world pixels. Both the rendered bullseye and swept ray use this disk.
export function rangeDisk(o: NightObject) {
  return { x: o.x, y: o.z - (o.alt ?? 0) - 52, radius: o.radius ?? (o.width ?? 44) / 2 };
}

type Point = Pick<PlayerState, 'x' | 'z' | 'alt'>;
// Sweep in projected screen space only up to the first physical impact.
// The target is a round painted disk, not its post or surrounding sign.
export function traceDisk(world: CombatWorld, pr: ProjectileEntity, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.z - b.alt - (a.z - a.alt);
  const len2 = dx * dx + dy * dy;
  if (!len2) return;
  let first;
  for (const o of (world.getZone() as NightZone).objects) {
    if ((o.kind !== 'target_near' && o.kind !== 'target_far') || world.night.flags[o.id]) continue;
    if (o.requires?.some(id => !world.night.flags[id])) continue;
    const disk = rangeDisk(o);
    const x = disk.x - a.x, y = disk.y - (a.z - a.alt), radius = disk.radius;
    const dot = x * dx + y * dy;
    const disc = radius * radius * len2 - (x * dy - y * dx) ** 2;
    if (disc < 0 || dot + Math.sqrt(disc) < 0) continue;
    const t = Math.max(0, (dot - Math.sqrt(disc)) / len2);
    if (t > 1 || (first && t >= first.t)) continue;
    const hint = o.kind !== 'target_far' ? '' : o.x - (pr.launchX ?? a.x) < 280
      ? '退回射击线后' : !pr.focused ? '等准星收紧后再开火' : '';
    first = { id: o.id, t, x: a.x + t * dx, y: a.z - a.alt + t * dy, hint };
  }
  return first;
}
