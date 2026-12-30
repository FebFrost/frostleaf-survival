import type { FieldSkin } from '../ui/field/theme';

export const skins = ['A','C','E'] as const;
export const names:Record<FieldSkin,string> = {A:'巡线档案',C:'短波电台',E:'白线测绘',base:'原界面'};
export const finishes = {A:'折痕旧纸 · 深色油墨',C:'军绿铝壳 · 暖磷光',E:'等高线 · 圆角仪表'};
export const scenes = ['明雪','暗室','黄昏'];
export const areas = [
  ['all','全景'],['left','左上 · 状态与任务'],['toast','正上方 · 通知'],
  ['right','右上 · 区域与小地图'],['pause','Esc 暂停菜单'],
] as const;
export type Focus = typeof areas[number][0];
export const more = [
  [3,'游戏设置','音量|键位|等待输入|冲突'],
  [8,'武器弹药','手斧|手枪|换弹|手雷'],
  [9,'体温生存','正常|失温|冻伤|回暖'],
  [10,'教程与收支','教程|获得|消耗|清晨'],
  [11,'交互气泡','自动拾取|门|补给箱|工作台'],
  [12,'战斗危险','索敌|预警|破门|死亡|低血|瞄准'],
  [14,'任务与存档','任务日志|第一夜存档|原型存档|确认覆盖|标题读档'],
  [15,'世界地图','雪原|庇护所|开闸|路线'],
  [16,'功能与剧情','制作|公告|密码|剧情|商店|档案|旅程'],
] as const;
export type Area = Focus | typeof more[number][0];
export function isStudy(area:Area){
  return typeof area==='number' && area!==8 && area!==9 && area!==14;
}
export const weaponFinishes={A:'暖白断线',C:'微金属刻度',E:'淡弧测绘'};
export interface View { area:Area; skin:FieldSkin; state:number; scene:number }
export function states(area:Area,scene=0) {
  if (typeof area==='number') return more.find(([id])=>id===area)![2].split('|');
  return area==='pause'?['继续','设置','存档','返回']:['第一夜','危险异常','多条长通知',scene===1?'室内安家':'白线任务'];
}
export function start(search:string):View {
  const initial:View={area:'all',skin:'E',scene:0,state:0};
  const q=new URLSearchParams(search);
  const type=q.get('type'), style=q.get('style');
  if(q.has('font') || type==='1' || type==='13' || ['style','type'].some(k=>q.getAll(k).length>1)) return initial;
  const skin=skins.find(k=>k===style);
  if(style!==null && !skin) return initial;
  const routes:Record<string,Focus>={'2':'pause','4':'left','6':'left','7':'right','10':'toast'};
  const area:Area = q.get('mode')==='hud'?'all':
    (type && Object.hasOwn(routes,type)?routes[type]:more.find(([id])=>String(id)===type)?.[0]??'all');
  const scene=q.getAll('scene').length===1 ? Math.max(0,scenes.findIndex((_,i)=>String(i)===q.get('scene'))) : 0;
  const state=states(area,scene).findIndex((_,i)=>String(i)===q.get('state'));
  return {area,skin:skin??'E',state:state<0&&area===12?3:Math.max(0,state),scene};
}
