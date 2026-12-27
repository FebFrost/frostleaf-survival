import type { PlayerState, SaveSlotPayload, ZoneRuntime } from '../core/types';
import type { StorageBackend } from '../core/save';
import type { NightSlot, NightState, NightSpawn } from './contracts';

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

export class NightJournal {
  constructor(private readonly storage: StorageBackend) {}

  write(slot: NightSlot, snapshot: NightSnapshot) {
    try {
      const ms = Math.max(Date.now(), (this.read()?.ms ?? 0) + 1);
      this.storage.setItem(key(slot), JSON.stringify({ version: 1, ms, ...snapshot }));
      return true;
    } catch { return false; }
  }

  read(slot?: NightSlot): (NightSnapshot & {ms:number}) | null {
    if (!slot) {
      const a = this.read('auto'), b = this.read('manual');
      return a && a.ms > (b?.ms ?? 0) ? a : b;
    }
    try {
      const data = JSON.parse(this.storage.getItem(key(slot)) ?? 'null');
      if (data?.version !== 1 || !Number.isFinite(data.ms)) return null;
      const { night, player, inventory, runtime, zoneId, anchor } = data;
      if (!runtime[zoneId]?.visited || !runtime[anchor.zoneId] || (night.home && !runtime[night.home.zoneId])
        || !Number.isInteger(night.seed) || !night.flags || !night.damage || !Array.isArray(night.weapons)
        || !Array.isArray(inventory.slots) || !Array.isArray(inventory.armor)
        || !player.mags || player.dead || !(player.hp > 0)
        || ![night.elapsed, night.intensity, night.survival.temperature, night.survival.hunger,
          player.x, player.z, player.alt, player.hp, player.maxHp, anchor.x, anchor.z, data.time].every(Number.isFinite)) return null;
      return data;
    } catch { return null; }
  }
}
