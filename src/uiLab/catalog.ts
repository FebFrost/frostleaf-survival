export const styles = [
  ['A','巡线档案','纸页、石墨拓印与压章','#e6c995'],
  ['B','霜面棱镜','薄雾玻璃与透光冰棱','#a1d6ee'],
  ['C','短波电台','橄榄仪表与暖光刻度','#c2c983'],
  ['D','炉火工坊','磨砂钢、皮革与黄铜','#e39b70'],
  ['E','白线测绘','等高线与坐标标尺','#c8ded3'],
] as const;
export const fonts = [
  ['FL Sans','黑体','"Microsoft YaHei",sans-serif'],
  ['FL Serif','宋体','SimSun,serif'],
  ['FL Kai','楷体','KaiTi,serif'],
] as const;
export const fontNames = ['黑体 · 思源黑体 / Noto Sans SC','宋体 · Noto Serif SC','楷体 · 霞鹜文楷'];
export const family = (i:number) => `'${fonts[i][0]}',${fonts[i][2]}`;
export const scenes = ['明雪','暗室','黄昏','原标题'];
export const groups = ['标题与系统','常驻 HUD','现场反馈','背包与记录'];
export const catalog = [
  ['标题主菜单','开始 读取 无档 设置选中','两个入口 · 辨认旅程与当前选项'],
  ['Esc 暂停菜单','继续 存档 设置 返回','游戏暂停 · 区分恢复与离开'],
  ['游戏设置','音量 键位 等待输入 冲突','声音与控制 · 识别改键状态'],
  ['人物与异常','正常 升级 减伤 异常','左上 · 等级、防护与异常状态'],
  ['生命剪影','健康 受击 濒危 恢复','左下 · 对照受伤与恢复的读数'],
  ['任务引导','新任务 计时 收起 完成','左侧 · 展开目标与收起提醒'],
  ['区域小地图','户外 室内 开闸 威胁','右上 · 路线、地点与危险程度'],
  ['武器弹药','手斧 手枪 换弹 手雷','下方 · 区分手持武器与剩余弹药'],
  ['体温生存','正常 失温 冻伤 回暖','第一夜 · 判断温度与变化趋势'],
  ['消息与收支','教程 获得 消耗 清晨 顶部通知','旅程提示 · 来源、正负数量与通知'],
  ['交互气泡','拾取 门 容器 工作台','场景内 · 确认互动对象和按键'],
  ['战斗危险','索敌 攻击预警 破门倒计时 死亡原因 低血受击 瞄准','战斗中 · 及时识别威胁和反馈'],
  ['Tab 背包与四槽','物资 武器 装备 拖拽','第一夜 · 选中物资与调换装备'],
  ['任务与存档','任务日志 第一夜读档 原型存档 覆盖确认','两种旅程 · 对照进度与存档操作'],
  ['M 世界地图','雪原 庇护所 开闸 路线','雪原探索 · 定位住所、门和路线'],
  ['功能与剧情','交易制作 公告阅读 密码输入 剧情选择 商店 档案 F1旅程','两种旅程 · 阅读、交易、输入与选择'],
].map(([name,states,note],i)=>({
  id:i+1, name, states:states.split(' ').map(s=>s.replace('F1旅程','F1 旅程')), note, group:i<3?0:i<9?1:i<12?2:3,
}));
export const hudIds = [4,5,6,7,8,9];
export const crops:Record<number,string> = {
  4:'0 0 430 148',5:'0 555 380 165',6:'0 112 398 274',
  7:'917 0 363 265',8:'340 580 600 140',9:'400 507 480 126',
  10:'380 340 520 200',11:'580 175 460 230',12:'370 110 650 400',
};
export function cropFor(id:number,state:number):string|undefined {
  if(id===10 && state===4) return '330 0 620 180';
  if(id===12 && state>=4) return undefined;
  return crops[id];
}
export const storageKey = 'frostleaf.ui-lab.3.1.v1';
export const num = (n:number)=>String(n).padStart(2,'0');
export interface Choice { style:number; font:number }
export type Picks = Partial<Record<number,Choice>>;
export interface Collection { picks:Picks; font:number }
const index = (value:unknown,length:number) => typeof value==='number' && Number.isInteger(value) && value>=0 && value<length;
export function restore(raw:string|null):Collection {
  const out:Collection = {picks:{},font:0};
  try {
    const value = JSON.parse(raw??'null');
    if (index(value?.font,fonts.length)) out.font=value.font;
    for (const {id} of catalog) {
      const c = value?.picks?.[id];
      if (index(c?.style,styles.length) && index(c?.font,fonts.length))
        out.picks[id]={style:c.style,font:c.font};
    }
  } catch { /* Only the lab's own preferences can be discarded. */ }
  return out;
}
export const same = (a:Choice|undefined,b:Choice)=>a?.style===b.style && a.font===b.font;
export function adopt(picks:Picks,id:number,choice:Choice) {
  if (same(picks[id],choice)) delete picks[id];
  else picks[id]={...choice};
}
export function applyAll(choice:Choice):Picks {
  return Object.fromEntries(catalog.map(({id})=>[id,{style:choice.style,font:choice.font}]));
}
export function summary(picks:Picks) {
  return ['霜叶 3.1 · 北境界面选样',...catalog.map(({id,name})=>{
    const c=picks[id];
    return num(id)+' '+name+'　'+(c ? styles[c.style].slice(0,2).join(' ')+' / '+fonts[c.font][1]+' ('+fonts[c.font][0]+')' : '未选');
  })].join('\n');
}
