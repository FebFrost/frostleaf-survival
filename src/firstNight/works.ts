import type { NightState, NightZone } from './contracts';

export const WORKS_SECONDS = 6;

// v1 saves predating the branch have neither a timer nor any of these flags.
export function restoreWorks(n: NightState) {
  const f = n.flags;
  if (f.fn_works_passed) f.fn_works_gate = true;
  if (f.fn_works_gate) f.fn_works_power = true;
  if (!f.fn_works_power) {
    delete n.worksSeconds;
    return;
  }
  const left = n.worksSeconds ?? 0;
  n.worksSeconds = f.fn_works_gate || !Number.isFinite(left) ? 0 : Math.min(WORKS_SECONDS, Math.max(0,left));
  if (!n.worksSeconds) f.fn_works_gate = true;
}

/** True only on the tick the motor stops, regardless of the player's current room. */
export function advanceWorks(n: NightState, dt: number): boolean {
  if (!n.flags.fn_works_power || n.flags.fn_works_gate) return false;
  n.worksSeconds = (n.worksSeconds ?? 0) - dt;
  if (n.worksSeconds > 1e-8) return false;
  n.worksSeconds = 0;
  n.flags.fn_works_gate = true;
  return true;
}

export function passWorks(n: NightState, zone: NightZone, x: number): boolean {
  if (!n.flags.fn_works_gate || n.flags.fn_works_passed || zone.id !== 'fn_works') return false;
  const gate = zone.objects.find(o => o.id === 'fn_works_gate');
  if (!gate || x <= gate.x + (gate.width ?? 0)/2) return false;
  n.flags.fn_works_passed = true;
  return true;
}
