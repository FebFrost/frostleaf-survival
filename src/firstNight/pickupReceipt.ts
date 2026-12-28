import type { NightItem } from './contracts';

export const NIGHT_ITEM_NAMES: Record<NightItem,string> = {
  axe:'手斧', pistol:'手枪', mp5:'步枪', crowbar:'撬棍',
  food:'口粮', coat:'防寒衣', medicine:'急救包', grenade:'手榴弹',
  ammo_45:'手枪弹', ammo_9mm:'步枪弹', material:'废金属材料', wood:'木材',
};

export type ItemChange = {id:NightItem; delta:number};

export function isNightItem(id:string): id is NightItem {
  return Object.prototype.hasOwnProperty.call(NIGHT_ITEM_NAMES,id);
}

export function itemReceipt(id:NightItem, delta:number, text?:string) {
  return {
    text: text ?? NIGHT_ITEM_NAMES[id] + (delta > 0 ? ' +' : ' ') + delta,
    ...(delta ? {itemChanges:[{id,delta}]} : {}),
  };
}

// A zero delta is a unique item that was already owned.
export function pickupReceipt(source:string, changes:ReadonlyMap<NightItem,number>) {
  const names = [...changes.keys()].map(id=>NIGHT_ITEM_NAMES[id]);
  const contents = [...changes].map(([id,count]) =>
    NIGHT_ITEM_NAMES[id] + (count ? ' +' + count : '已持有'));
  // Avoid repeating direct labels such as “木材 ×2” and “手枪与手枪弹”.
  const label = source.replace(/\s*×\s*\d+$/, '');
  const direct = label.replace('手雷','手榴弹') === names.join('与');
  const text = (direct ? '' : source + ' · ') + contents.join('、');
  const itemChanges:ItemChange[] = [];
  for (const [id,delta] of changes) if (delta) itemChanges.push({id,delta});
  return {text,source,...(itemChanges.length ? {itemChanges} : {})};
}
