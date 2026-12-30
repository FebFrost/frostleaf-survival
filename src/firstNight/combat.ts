import type { AmmoId, PlayerState, ProjectileEntity, WeaponDef, WeaponId } from '../core/types';
import type { GameWorld, InputSnapshot } from '../core/world';
import type { CoverBox } from '../data/cover';
import { CONFIG } from '../data/config';
import { SLOT_TO_WEAPON, WEAPON_DEFS } from '../data/items';
import type { NightObject, NightState, NightZone } from './contracts';
import { closedEdges } from './closedEdges';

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
  crowbar: { ...WEAPON_DEFS.crowbar, name: '撬棍' },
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
export type NightGear = WeaponId | 'grenade';
type Slot = PlayerState['weaponSlot'];
const slots = [1,2,3,4] as const;
const weapon = (id:unknown): id is WeaponId =>
  typeof id === 'string' && Object.prototype.hasOwnProperty.call(NIGHT_WEAPONS,id);

function owned(w:CombatWorld,id:unknown): id is NightGear {
  return id === 'grenade' ? w.inventory.getCount('grenade') > 0 : weapon(id) && w.night.weapons.includes(id);
}

export function gearSlots(w:CombatWorld): readonly (NightGear|null)[] {
  const saved = w.night.gearSlots;
  return slots.map(slot => {
    const id = saved === undefined ? SLOT_TO_WEAPON[slot] : Array.isArray(saved) ? saved[slot-1] : null;
    return owned(w,id) && (!saved || saved.indexOf(id)===slot-1) ? id : null;
  });
}

export function equippedGear(w:CombatWorld): NightGear|null {
  if (w.player.unarmed || !slots.includes(w.player.weaponSlot)) return null;
  const index = w.player.weaponSlot-1;
  const saved = w.night.gearSlots;
  if (!Array.isArray(saved)) return gearSlots(w)[index] ?? null;
  const id = saved[index];
  return owned(w,id) && saved.indexOf(id) === index ? id : null;
}

export function restoreGear(w:CombatWorld) {
  const n = w.night, p = w.player;
  n.weapons = [...new Set(n.weapons.filter(weapon))];
  n.gearSlots = [...gearSlots(w)];
  const held = equippedGear(w);
  if (!slots.includes(p.weaponSlot)) p.weaponSlot = 1;
  p.unarmed = !held;
  p.hands = {main:handWeapon(w,'main'),off:handWeapon(w,'off')};
}

export function equippedId(world: CombatWorld): WeaponId | null {
  const id = equippedGear(world);
  return id === 'grenade' ? null : id;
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

type SelectionSource = 'manual' | 'pickup';

function select(world: CombatWorld, slot:Slot, id:NightGear|null, previous=equippedGear(world), source:SelectionSource='manual') {
  const p = world.player;
  const prevSlot = p.weaponSlot;
  if (previous === id && prevSlot === slot && !!p.unarmed === !id) return;
  bursts.delete(p);
  world.cancelReload();
  p.weaponSlot = slot;
  p.unarmed = !id;
  const gun = id && id !== 'grenade' && NIGHT_WEAPONS[id].type === 'ranged';
  if (!gun || !previous || previous === 'grenade' || NIGHT_WEAPONS[previous].type !== 'ranged') p.aiming = false;
  p.meleeAnimTimer = 0;
  p.actionPose = p.recoilWeapon = undefined;
  p.crosshairSpread = id && id !== 'grenade' ? NIGHT_WEAPONS[id].spreadMax ?? 0 : 0;
  if (source !== 'pickup') world.emit('sfx', { name: 'weapon_switch', volume: 0.55 });
  world.emit('weapon_switched', { slot, prevSlot, dir: slot > prevSlot ? 1 : -1 });
}

function blocked(w:CombatWorld) {
  return w.player.dead || w.falling || ('sleeping' in w && !!w.sleeping) || w.transitionState !== 'none';
}

export function assignGear(w:CombatWorld, slot:Slot, id:NightGear|null, source:SelectionSource='manual'):boolean {
  if (blocked(w) || !slots.includes(slot) || (id !== null && !owned(w,id))) return false;
  const previous = equippedGear(w);
  const next = [...gearSlots(w)];
  const from = id === null ? -1 : next.indexOf(id);
  if (from >= 0) next[from] = next[slot-1];
  next[slot-1] = id;
  w.night.gearSlots = next;
  if (id || slot === w.player.weaponSlot) select(w,slot,id,previous,source);
  return true;
}

// Reorder bindings only. Selecting a weapon here would cancel the current action.
export function swapGear(w:CombatWorld, from:Slot, to:Slot):boolean {
  if (blocked(w) || from === to || !slots.includes(from) || !slots.includes(to)) return false;
  const next = [...gearSlots(w)];
  if (!next[from-1]) return false;
  const held = equippedGear(w);
  [next[from-1],next[to-1]] = [next[to-1],next[from-1]];
  w.night.gearSlots = next;
  if (held) w.player.weaponSlot = slots[next.indexOf(held)];
  else w.player.unarmed = true;
  return true;
}

export function cycleGear(w:CombatWorld, delta:number):void {
  if (!delta || blocked(w)) return;
  const bound = gearSlots(w);
  const cycle = [null,...bound.filter(id=>id!==null)];
  const i = cycle.indexOf(equippedGear(w));
  const id = cycle[(i + Math.sign(delta) + cycle.length) % cycle.length];
  select(w,id ? slots[bound.indexOf(id)] : w.player.weaponSlot,id);
}

export function assignHand(world: CombatWorld, hand: Hand, id: WeaponId | null): boolean {
  if (!equipWeapon(world,id)) return false;
  const hands = world.player.hands ??= { main: null, off: null };
  const other = hand === 'main' ? 'off' : 'main';
  if (id && hands[other] === id) hands[other] = hands[hand];
  hands[hand] = id;
  return true;
}

export function equipWeapon(world: CombatWorld, id: WeaponId | null, source:SelectionSource='manual'): boolean {
  if (blocked(world)) return false;
  if (!id) { select(world,world.player.weaponSlot,null); return true; }
  if (!owned(world,id)) return false;
  const bound = gearSlots(world);
  const preferred = NIGHT_WEAPONS[id].slot;
  const target = slots.find(s=>bound[s-1]===id) ??
    (!bound[preferred-1] ? preferred : slots.find(s=>!bound[s-1]));
  return !!target && assignGear(world,target,id,source);
}

export function switchNightWeapon(world: CombatWorld, input: InputSnapshot) {
  if (blocked(world)) return;
  const slot = input.weaponSlotJustPressed;
  if (slot && slots.includes(slot)) select(world,slot,gearSlots(world)[slot-1]);
  else if (input.weaponWheelDelta) cycleGear(world,input.weaponWheelDelta);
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
  for (const edge of closedEdges(zone)) result.push(edge.box);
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
