import type { PlayerState, SaveSlotPayload, ZoneRuntime } from '../core/types';
import type { StorageBackend } from '../core/save';
import { NIGHT_SLOTS, type NightSlot, type NightState, type NightSpawn } from './contracts';

export interface NightSnapshot {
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
  constructor(private readonly storage: StorageBackend) {}

  write(slot: NightSlot, snapshot: NightSnapshot) {
    if (!NIGHT_SLOTS.includes(slot)) return false;
    try {
      if (!usable(snapshot)) return false;
      const ms = Math.max(Date.now(), (this.read()?.ms ?? 0) + 1);
      this.storage.setItem(key(slot), JSON.stringify({ ...snapshot, version: 1, ms }));
      return true;
    } catch { return false; }
  }

  read(slot?: NightSlot): (NightSnapshot & {ms:number}) | null {
    if (!slot) {
      return this.latest()[0] ?? null;
    }
    if (!NIGHT_SLOTS.includes(slot)) return null;
    try {
      const data = JSON.parse(this.storage.getItem(key(slot)) ?? 'null');
      return data?.version === 1 && Number.isSafeInteger(data.ms) && usable(data) ? data : null;
    } catch { return null; }
  }

  latest() {
    return NIGHT_SLOTS.map(slot => this.read(slot))
      .filter((data): data is NightSnapshot & {ms:number} => !!data)
      .sort((a,b) => b.ms-a.ms);
  }
}
