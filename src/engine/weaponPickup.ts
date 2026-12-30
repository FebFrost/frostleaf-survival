import { settings } from './settings';

export const pickupTakes = { A:'清铃', B:'双音', C:'水滴' } as const;
export type PickupTake = keyof typeof pickupTakes;
export const defaultPickup: PickupTake = 'C';
export const pickupKey = 'frostleaf.weapon-pickup.v1';
let temporary: PickupTake | undefined;

export function selectedPickup(): PickupTake {
  if (temporary) return temporary;
  try {
    const value = localStorage.getItem(pickupKey);
    if (value === 'A' || value === 'B' || value === 'C') return value;
  } catch { /* Storage can be disabled. */ }
  return defaultPickup;
}

export function adoptPickup(take: PickupTake) {
  try {
    localStorage.setItem(pickupKey,take);
    temporary = undefined;
    return true;
  } catch {
    temporary = take;
    return false;
  }
}

export function pickupAudible() {
  return !settings.muted && settings.volume.master > 0 && settings.volume.effects > 0;
}

// A separate lazy bank keeps all three alternatives out of ambient preload.
// Playback goes to the same effects bus as the rest of the game.
export class PickupPlayer {
  private cache = new Map<PickupTake, Promise<AudioBuffer>>();
  private preview?: AudioBufferSourceNode;
  private generation = 0;

  stopPreview() {
    this.generation++;
    this.preview?.stop();
    this.preview = undefined;
  }

  async play(ctx:AudioContext, effects:AudioNode, take:PickupTake, volume=0.65, preview=false, ready?:Promise<void>) {
    if (preview) this.stopPreview();
    const request = this.generation;
    if (!pickupAudible()) return false;
    try {
      if (ready) {
        await ready;
        if (!pickupAudible() || (preview && request !== this.generation)) return false;
      }
      let pending = this.cache.get(take);
      if (!pending) {
        pending = fetch('./audio/weapon-pickup/message-'+take.toLowerCase()+'.wav').then(async response=>{
          if (!response.ok) throw new Error('Weapon pickup audio unavailable');
          return ctx.decodeAudioData(await response.arrayBuffer());
        });
        this.cache.set(take,pending);
        void pending.catch(()=>this.cache.delete(take));
      }
      const buffer = await pending;
      if (!pickupAudible() || (preview && request !== this.generation) || ctx.state !== 'running') return false;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const level = ctx.createGain();
      level.gain.value = Math.max(0,Math.min(1,volume));
      source.connect(level);
      level.connect(effects);
      source.start();
      if (preview) this.preview = source;
      return true;
    } catch { return false; }
  }
}
