import type { ZoneDef, ExitDef, WeaponId } from '../core/types';

export type NightItem = WeaponId | 'food' | 'coat' | 'medicine' | 'grenade' | 'ammo_45' | 'ammo_9mm' | 'material' | 'wood';
export type NightKind = 'loot' | 'switch' | 'shutter' | 'barrier' | 'target_near' | 'target_far' | 'save' | 'fire' | 'hearth' | 'home' | 'bed' | 'sign' | 'log_pile' | 'chop_pile';
export interface NightPoint { x:number; z:number; alt?:number }
export interface NightObject extends NightPoint {
  id:string; kind:NightKind; label:string; hint?:string;
  items?: {id:NightItem; count:number}[];
  requires?:string[]; radius?:number; width?:number; height?:number; depth?:number; hp?:number;
}
export interface NightPit { x:number; width:number; zMin:number; zMax:number }
export interface NightZone extends ZoneDef {
  objects:NightObject[]; pits?:NightPit[];
  exits:(ExitDef & {requires?:string[]; hint?:string})[];
  cell?:{x:number;y:number}; nodeType?:string; siteId?:string;
  tutorial?:boolean;
}
export interface NightSpawn extends NightPoint { zoneId:string }
export interface NightMap { zones:Record<string,NightZone>; spawn:NightSpawn }
export interface SurvivalState { temperature:number; hunger:number; frostSeconds?:number; restSeconds?:number; trend?:-2|-1|0|1|2 }
export interface SurvivalContext {
  outdoor:boolean; blizzard:boolean; coat:boolean; fire:boolean; night:number; sprint:boolean; intensity:number;
}
export interface NightState {
  gearSlots?: (WeaponId|'grenade'|null)[];
  unreadItems?:NightItem[];
  seed:number; flags:Record<string,boolean>; damage:Record<string,number>;
  weapons:WeaponId[]; hasCoat:boolean; coat:boolean; food:number; survival:SurvivalState;
  home:NightSpawn|null; elapsed:number; deaths:number; completed:boolean;
  worksSeconds?:number;
  wood?:number;
  /** Game minutes since D1 06:00, including fractional progress. */
  clockMinutes?:number;
  stage:'collect'|'home'|'survive'|'complete'; intensity:number;
}
export const NIGHT_MANUAL_SLOTS = [
  'manual','manual2','manual3','manual4','manual5','manual6','manual7','manual8','manual9',
  'manual10','manual11','manual12','manual13','manual14','manual15','manual16','manual17','manual18',
] as const;
export const NIGHT_SLOTS = [...NIGHT_MANUAL_SLOTS,'auto'] as const;
export type NightManualSlot = typeof NIGHT_MANUAL_SLOTS[number];
export type NightSlot = typeof NIGHT_SLOTS[number];
export const TUTORIAL_ID = 'fn_tutorial';
export const SNOW_ID = 'fn_snow_start';
