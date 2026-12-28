import type { SurvivalContext, SurvivalState } from './contracts';

type Trend = -2 | -1 | 0 | 1 | 2;

export const FOOD_HEAL = 8;
export const FROST_THRESHOLD = 33;
const EPS = 1e-8;
const FROST_PERIOD = 5;
const RECOVERY_PERIOD = 3;
const REST_DELAY = 10;

export function createSurvival(): SurvivalState {
  return { temperature: 37, hunger: 85, trend: 0, frostSeconds: 0, restSeconds: 0 };
}

export function temperatureBand({ temperature }: SurvivalState) {
  return temperature < 36 - EPS ? 'cold' : temperature >= 38 - EPS ? 'hot' : 'normal';
}

export function hungerBand({ hunger }: SurvivalState) {
  return hunger < 25 - EPS ? 'hungry' : hunger >= 70 - EPS ? 'full' : 'normal';
}

export function temperatureTrend(state: SurvivalState): Trend {
  return state.trend ?? 0;
}

/** Ground locomotion only. Keep the jump impulse and airborne controls intact. */
export function coldSpeed({ temperature }: SurvivalState): number {
  return 1 - Math.min(0.18, Math.max(0, 36 - temperature) * 0.045);
}

export function eatFood(state: SurvivalState): void {
  state.hunger = Math.min(100, state.hunger + 35);
}

function climate(ctx: SurvivalContext): { target: number; speed: number } {
  if (ctx.fire) return { target: 38.5, speed: 0.65 };
  if (!ctx.outdoor) return { target: 37, speed: 0.09 };

  const outdoorScale = 0.57;
  const exposure = ctx.blizzard ? (ctx.coat ? 0.2 : 0.32) : (ctx.coat ? 0.03 : 0.12);
  return { target: 30, speed: exposure * outdoorScale * ctx.intensity * (1 + ctx.night * 0.5) };
}

/** dt is active simulation time in seconds, never wall time since the last save. */
export function stepSurvival(state: SurvivalState, ctx: SurvivalContext, dt: number): number {
  if (!(dt > 0 && Number.isFinite(dt))) return 0;
  state.hunger = Math.max(0, state.hunger - dt * (ctx.sprint ? 0.24 : 0.12));

  const { target, speed } = climate(ctx);
  const start = state.temperature;
  const direction = Math.sign(target - start);
  state.temperature = Math.abs(target - start) <= speed * dt + EPS
    ? target : start + direction * speed * dt;
  state.trend = state.temperature === target ? 0
    : direction > 0 ? (speed >= 0.15 ? 2 : 1) : (speed >= 0.1 ? -2 : -1);

  // Count only the part below the threshold, including on the way back up.
  let seconds = start <= FROST_THRESHOLD + EPS ? state.frostSeconds ?? 0 : 0;
  if (target < FROST_THRESHOLD) {
    seconds += Math.max(0, dt - Math.max(0, start - FROST_THRESHOLD) / speed);
  } else if (start <= FROST_THRESHOLD) {
    seconds += Math.min(dt, (FROST_THRESHOLD - start) / speed);
  }
  const ticks = Math.floor((seconds + EPS) / FROST_PERIOD);
  state.frostSeconds = state.temperature > FROST_THRESHOLD + EPS
    ? 0 : Math.max(0, seconds - ticks * FROST_PERIOD);
  return ticks * 4;
}

/** Idle recovery requires an explicit unlock. Legacy rest time grants no credit. */
export function stepRecovery(
  state: SurvivalState, moving: boolean, hurt: boolean, missingHp: number, dt: number,
  unlocked = false,
): number {
  if (!(dt > 0 && Number.isFinite(dt))) return 0;
  if (!unlocked || moving || hurt || missingHp <= 0 || hungerBand(state) === 'hungry') {
    state.restSeconds = 0;
    return 0;
  }

  let seconds = (state.restSeconds ?? 0) + dt;
  let healed = 0;
  while (seconds + EPS >= REST_DELAY + RECOVERY_PERIOD) {
    seconds -= RECOVERY_PERIOD;
    healed += Math.min(5, missingHp - healed);
    state.hunger -= 3;
    if (healed >= missingHp || hungerBand(state) === 'hungry') {
      seconds = 0;
      break;
    }
  }
  state.restSeconds = seconds;
  return healed;
}
