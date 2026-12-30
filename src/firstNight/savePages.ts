import { NIGHT_MANUAL_SLOTS, type NightSlot } from './contracts';

export const pageSize = 9;
export const pages = Math.ceil(NIGHT_MANUAL_SLOTS.length/pageSize);
export function pageSlots(page:number):NightSlot[] {
  return ['auto',...NIGHT_MANUAL_SLOTS.slice(page*pageSize,(page+1)*pageSize)];
}
