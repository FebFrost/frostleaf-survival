import type { FieldPart, FieldPlan, FieldSkin } from '../ui/field/theme';
import { areas, more, type Area, type View } from './catalog';

export const labels:Record<FieldPart,string>={
  status:'人物状态',task:'任务引导',toast:'顶部通知',zone:'地点与时间',minimap:'小地图',
  quick:'快捷按钮',pause:'暂停菜单',settings:'游戏设置',weapon:'武器栏',temperature:'体温条',
  cue:'教程提示',items:'物资收支',dawn:'清晨提示',prompt:'交互牌',danger:'死亡原因牌',
  quests:'任务详情',saves:'存档详情',map:'世界地图',craft:'制作台',board:'公告板',
  passcode:'密码输入',story:'剧情选择',shop:'商店',lore:'档案',travel:'旅程信息',
};
const map:Record<Area,readonly FieldPart[]>={
  all:['status','task','toast','zone','minimap','quick'],
  left:['status','task'],toast:['toast'],right:['zone','minimap','quick'],pause:['pause'],
  3:['settings'],8:['weapon'],9:['temperature'],10:['cue','items','items','dawn'],
  11:['prompt'],12:['danger'],14:['quests','saves','saves','saves','saves'],15:['map'],
  16:['craft','board','passcode','story','shop','lore','travel'],
};
export function targets(area:Area,state:number):readonly FieldPart[] {
  const list=map[area];
  return typeof area==='number'?[list[state]??list[0]]:list;
}
export function areaPriority(area:Area,order:readonly FieldPart[]) {
  const index=order.findIndex(p=>map[area].includes(p));
  return index<0?order.length:index;
}
export function firstState(area:Area,order:readonly FieldPart[]){
  if(area===12)return 3;
  if(typeof area!=='number')return 0;
  const next=order.find(p=>map[area].includes(p));
  return next?map[area].indexOf(next):0;
}
export function locate(part:FieldPart):Pick<View,'area'|'state'> {
  if(part==='danger') return {area:12,state:3};
  for(const [area] of [...areas,...more]){
    if(area==='all') continue;
    const state=map[area].indexOf(part);
    if(state>=0) return {area,state:typeof area==='number'?state:0};
  }
  throw new Error('Missing part '+part);
}
export function uniform(parts:readonly FieldPart[],plan:FieldPlan) {
  const skin=plan[parts[0]];
  return parts.every(p=>plan[p]===skin)?skin:undefined;
}
export function project(plan:FieldPlan,parts:readonly FieldPart[],skin:FieldSkin) {
  const next={...plan};
  for(const p of parts) next[p]=skin;
  return next;
}
