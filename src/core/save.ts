import { safeSaveCover } from '../engine/saveCover';
import { CONFIG } from '../data/config';
import type { SaveSlotPayload } from './types';

const STORAGE_PREFIX = 'frostleaf_v2_save_slot_';

export interface SaveSlotSummary {
  slot: number;
  empty: boolean;
  cover?: string;
  savedAt?: string;
  savedAtMs?: number;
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
  private lastWriteMs = 0;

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
      // Preserve write order when a manual save and autosave share a clock tick.
      const savedAtMs = Math.max(Date.now(), this.lastWriteMs + 1);
      const cover = safeSaveCover(payload.cover);
      const record = { ...payload, savedAtMs, cover };
      try {
        this.storage.setItem(this.key(slot), JSON.stringify(record));
      } catch {
        // Never delete the old slot to make room. Retry only without the picture.
        if (!cover) return false;
        record.cover = undefined;
        this.storage.setItem(this.key(slot), JSON.stringify(record));
      }
      this.lastWriteMs = savedAtMs;
      return true;
    } catch {
      return false;
    }
  }

  // Protect even unreadable records from an unconfirmed overwrite.
  occupied(slot: number): boolean {
    try { return this.storage.getItem(this.key(slot)) !== null; }
    catch { return true; }
  }

  load(slot: number): SaveSlotPayload | null {
    if (slot < 1 || slot > CONFIG.MAX_SAVE_SLOTS) return null;
    try {
      const text = this.storage.getItem(this.key(slot));
      if (!text) return null;
      const parsed = JSON.parse(text);
      if (!this.validate(parsed)) return null;
      if ('cover' in parsed && !safeSaveCover(parsed.cover)) delete parsed.cover;
      return parsed;
    } catch {
      return null;
    }
  }

  delete(slot: number): void {
    if (slot < 1 || slot > CONFIG.MAX_SAVE_SLOTS) return;
    this.storage.removeItem(this.key(slot));
  }

  latestSlot(): SaveSlotSummary | undefined {
    let latest: SaveSlotSummary | undefined;
    let bestTime = -Infinity;
    for (const slot of this.listSlots()) {
      if (slot.empty) continue;
      const time = slot.savedAtMs ?? legacySaveTime(slot.savedAt);
      if (!latest || time > bestTime) {
        latest = slot;
        bestTime = time;
      }
    }
    return latest;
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
          cover: data.cover,
          savedAt: data.savedAt,
          savedAtMs: Number.isFinite(data.savedAtMs) ? data.savedAtMs : undefined,
          zoneName: data.zoneName,
          level: data.player.level,
          dayCount: data.dayCount,
        });
      }
    }
    return out;
  }
}

// Original v2 saves used zh-CN local wall time, without an offset. Parse its
// components explicitly rather than feeding a locale string to Date.parse.
function legacySaveTime(label?: string): number {
  const parts = typeof label === 'string' && label.trim().match(
    /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})\s+(\d{1,2}):(\d{2}):(\d{2})$/,
  );
  if (!parts) return -Infinity;
  const [year, month, day, hour, minute, second] = parts.slice(1).map(Number);
  const date = new Date(year, month - 1, day, hour, minute, second);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day ||
      hour > 23 || minute > 59 || second > 59) return -Infinity;
  return date.getTime();
}
