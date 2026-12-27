import type { NightObject, NightState } from './contracts';

type HearthState = Pick<NightState, 'flags'> & { wood?: number };
type Source = Pick<NightObject, 'id' | 'radius'> & { kind: string };

export interface HearthChange {
  result: 'lit' | 'extinguished' | 'noWood' | 'invalid';
  wood: number;
  flags: NightState['flags'];
}

/** Permanent fires also use flags for tutorial progress, independent of heat. */
export function isHeatSource(night: HearthState, source: Source): boolean {
  return source.kind === 'fire' ||
    (source.kind === 'hearth' && night.flags[source.id] === true);
}

/** The world supplies its depth- and elevation-adjusted distance in the current room. */
export function warmsAt(night: HearthState, source: Source, distance: number): boolean {
  return isHeatSource(night, source) && distance >= 0 && distance <= (source.radius ?? 150);
}

/** Called on a nearby interaction. Apply only the returned wood and flags on success. */
export function toggleHearth(night: HearthState, source: Source): HearthChange {
  const { wood = 0, flags } = night;
  if (source.kind !== 'hearth' || !source.id) return { result: 'invalid', wood, flags };
  if (isHeatSource(night, source)) {
    return { result: 'extinguished', wood, flags: { ...flags, [source.id]: false } };
  }
  if (!Number.isSafeInteger(wood) || wood < 1) return { result: 'noWood', wood, flags };
  return { result: 'lit', wood: wood - 1, flags: { ...flags, [source.id]: true } };
}
