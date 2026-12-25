import { CONFIG } from '../data/config';
import type { SaveSlotPayload } from './types';

const STORAGE_PREFIX = 'frostleaf_v2_save_slot_';

export interface SaveSlotSummary {
  slot: number;
  empty: boolean;
  savedAt?: string;
  zoneName?: string;
  level?: number;
  dayCount?: number;
}

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStorage implements StorageBackend {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

export class SaveManager {
  private storage: StorageBackend;

  constructor(storage?: StorageBackend) {
    if (storage) {
      this.storage = storage;
    } else if (typeof window !== 'undefined' && window.localStorage) {
      this.storage = window.localStorage;
    } else {
      this.storage = new MemoryStorage();
    }
  }

  private key(slot: number): string {
    return `${STORAGE_PREFIX}${slot}`;
  }

  validate(raw: unknown): raw is SaveSlotPayload {
    if (!raw || typeof raw !== 'object') return false;
    const obj = raw as Record<string, unknown>;
    return (
      obj.version === 2 &&
      typeof obj.zoneId === 'string' &&
      typeof obj.dayNightCycle === 'number' &&
      typeof obj.player === 'object' &&
      obj.player !== null &&
      typeof obj.inventory === 'object' &&
      obj.inventory !== null
    );
  }

  save(slot: number, payload: SaveSlotPayload): boolean {
    if (slot < 1 || slot > CONFIG.MAX_SAVE_SLOTS) return false;
    try {
      this.storage.setItem(this.key(slot), JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  load(slot: number): SaveSlotPayload | null {
    if (slot < 1 || slot > CONFIG.MAX_SAVE_SLOTS) return null;
    try {
      const text = this.storage.getItem(this.key(slot));
      if (!text) return null;
      const parsed = JSON.parse(text);
      return this.validate(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  delete(slot: number): void {
    if (slot < 1 || slot > CONFIG.MAX_SAVE_SLOTS) return;
    this.storage.removeItem(this.key(slot));
  }

  listSlots(): SaveSlotSummary[] {
    const out: SaveSlotSummary[] = [];
    for (let i = 1; i <= CONFIG.MAX_SAVE_SLOTS; i++) {
      const data = this.load(i);
      if (!data) {
        out.push({ slot: i, empty: true });
      } else {
        out.push({
          slot: i,
          empty: false,
          savedAt: data.savedAt,
          zoneName: data.zoneName,
          level: data.player.level,
          dayCount: data.dayCount,
        });
      }
    }
    return out;
  }
}
