import type { NightState } from './contracts';

// Absolute in-game minutes from D1 06:00. Only this value belongs in a save.
export const START_MINUTES = 540;
export const FIRST_DAWN = 24 * 60;
const LEGACY_NIGHT_SECONDS = 180;
type Progress = Pick<NightState, 'home' | 'completed'>;
type SavedClock = Progress & { clockMinutes?: number; elapsed?: number };

export function restoreMinutes(night: SavedClock, tutorial: boolean): number {
  const saved = night.clockMinutes;
  if (saved !== undefined && Number.isFinite(saved) && saved >= 0) return saved;
  if (night.completed) return FIRST_DAWN;
  if (!night.home) return tutorial ? START_MINUTES : 0.44 * FIRST_DAWN;
  // Before continuous time, setting a home started the 18:00–06:00 timer.
  const elapsed = night.elapsed ?? 0;
  const seconds = Number.isFinite(elapsed) ? Math.max(0, Math.min(LEGACY_NIGHT_SECONDS, elapsed)) : 0;
  // Reproduce v1's operation order through the wall clock, before its display floor.
  const cycle = 0.5 + 0.5 * seconds / LEGACY_NIGHT_SECONDS;
  const wall = ((cycle * 24 + 6) % 24) * 60;
  const offset = wall >= 18 * 60 ? -360 : FIRST_DAWN - 360;
  const minutes = wall + offset;
  // After midnight the larger absolute value can round a near-full minute up.
  return Math.floor(minutes) > Math.floor(wall) + offset ? minutes - minutes * Number.EPSILON : minutes;
}

export function advanceMinutes(minutes: number, dt: number, outdoor: boolean, paused = false): number {
  if (paused || !Number.isFinite(dt) || dt <= 0) return minutes;
  const next = minutes + dt / (outdoor ? 10 : 20);
  // Repeated small frame deltas can otherwise miss the dawn boundary by one tick.
  const nearest = Math.round(next);
  return Math.abs(next - nearest) < 1e-8 ? nearest : next;
}

/** Commit once at blackout. Sleeping at exactly 06:00 targets tomorrow. */
export function nextDawn(minutes: number): number {
  return (Math.floor(minutes / FIRST_DAWN) + 1) * FIRST_DAWN;
}

export function clockView(minutes: number) {
  const inDay = minutes % FIRST_DAWN;
  const wall = (Math.floor(inDay) + 360) % FIRST_DAWN;
  const time = [Math.floor(wall / 60), wall % 60].map(v => String(v).padStart(2, '0')).join(':');
  return {
    dayCount: Math.floor(minutes / FIRST_DAWN) + 1,
    dayNightCycle: inDay / FIRST_DAWN,
    time,
    untilDawn: FIRST_DAWN - inDay,
  };
}

export function shouldComplete(night: Progress, minutes: number): boolean {
  return !!night.home && !night.completed && minutes >= FIRST_DAWN;
}
