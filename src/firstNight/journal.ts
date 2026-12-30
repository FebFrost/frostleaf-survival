import type { PlayerState, SaveSlotPayload, ZoneRuntime } from '../core/types';
import type { StorageBackend } from '../core/save';
import { safeSaveCover } from '../engine/saveCover';
import { NIGHT_SLOTS, type NightSlot, type NightState, type NightSpawn } from './contracts';

export interface NightSnapshot {
  cover?: string;
  night: NightState;
  anchor: NightSpawn;
  zoneId: string;
  zoneName: string;
  player: PlayerState;
  inventory: SaveSlotPayload['inventory'];
  runtime: Record<string, ZoneRuntime>;
  time: number;
}
const key = (slot: NightSlot) => 'frostleaf.first-night.v1.' + slot;

function usable({night,player,inventory,runtime,zoneId,anchor,time}:NightSnapshot) {
  if (!runtime[zoneId]?.visited || !runtime[anchor.zoneId] || (night.home && !runtime[night.home.zoneId])
      || !Number.isInteger(night.seed) || !night.flags || !night.damage || !Array.isArray(night.weapons)
      || !Array.isArray(inventory.slots) || !Array.isArray(inventory.armor)
      || !player.mags || player.dead || !(player.hp > 0) || typeof player.onGround !== 'boolean'
      || (night.wood !== undefined && (!Number.isSafeInteger(night.wood) || night.wood < 0))
      || (night.clockMinutes !== undefined && (!Number.isFinite(night.clockMinutes) || night.clockMinutes < 0))
      || ![night.clockMinutes ?? night.elapsed, night.intensity, night.survival.temperature, night.survival.hunger,
        player.x, player.z, player.alt, player.vx, player.vz, player.vAlt, player.vy,
        player.hp, player.maxHp, anchor.x, anchor.z, time].every(Number.isFinite)) return false;
  return Object.values(runtime).every(rt => Array.isArray(rt.monsters) && Array.isArray(rt.drops) &&
    rt.coverHp && rt.lootedNodes);
}

export class NightJournal {
  // Cache only display metadata. A restore mutates its snapshot and must get a fresh copy.
  private index = new Map<NightSlot,{raw:string|null; ms:number; info:{
    zoneName:string; savedAt:string; seed:number; cover?:string;
  }|null}>();
  constructor(private readonly storage: StorageBackend) {}

  private entry(slot:NightSlot) {
    if (!NIGHT_SLOTS.includes(slot)) return;
    try {
      const raw = this.storage.getItem(key(slot));
      const cached = this.index.get(slot);
      if (cached && cached.raw === raw) return cached;
      const data = this.decode(raw);
      const entry = {raw, ms:data?.ms ?? 0, info:data ? {
        zoneName:data.zoneName, savedAt:new Date(data.ms).toLocaleString('zh-CN',{hour12:false}),
        seed:data.night.seed, cover:data.cover,
      } : null};
      this.index.set(slot,entry);
      return entry;
    } catch { return; }
  }

  info(slot:NightSlot) {
    const info = this.entry(slot)?.info;
    return info ? {...info} : null;
  }

  occupied(slot:NightSlot) {
    // A damaged record is still an overwrite, even if it cannot be loaded.
    return this.entry(slot)?.raw !== null;
  }

  private decode(raw:string|null): (NightSnapshot & {ms:number}) | null {
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      if (data?.version !== 1 || !Number.isSafeInteger(data.ms) || !Number.isFinite(new Date(data.ms).valueOf()) ||
          !usable(data)) return null;
      data.cover = safeSaveCover(data.cover);
      return data;
    } catch { return null; }
  }

  write(slot: NightSlot, snapshot: NightSnapshot) {
    if (!NIGHT_SLOTS.includes(slot)) return false;
    try {
      if (!usable(snapshot)) return false;
      const ms = Math.max(Date.now(), ...NIGHT_SLOTS.map(s=>(this.entry(s)?.ms ?? 0)+1));
      const cover = safeSaveCover(snapshot.cover);
      const data = {...snapshot, version:1, ms, cover};
      try {
        this.storage.setItem(key(slot), JSON.stringify(data));
      } catch {
        // setItem is atomic. Never delete the old record to make room for its replacement.
        if (!cover) return false;
        this.storage.setItem(key(slot), JSON.stringify({...data,cover:undefined}));
      }
      return true;
    } catch { return false; }
  }

  read(slot?: NightSlot): (NightSnapshot & {ms:number}) | null {
    if (!slot) {
      slot = this.byTime()[0];
    }
    if (!NIGHT_SLOTS.includes(slot)) return null;
    try {
      return this.decode(this.storage.getItem(key(slot)));
    } catch { return null; }
  }

  byTime() {
    return NIGHT_SLOTS.map(slot=>({slot,entry:this.entry(slot)}))
      .filter(row=>row.entry?.info).sort((a,b)=>b.entry!.ms-a.entry!.ms).map(row=>row.slot);
  }

  latest() {
    return this.byTime().map(slot => this.read(slot))
      .filter((data): data is NightSnapshot & {ms:number} => !!data);
  }
}
