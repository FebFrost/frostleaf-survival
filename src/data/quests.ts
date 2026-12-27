import type { QuestDef } from '../core/types';

export const QUEST_DEFS: QuestDef[] = [
  {
    id: 'main_blackbox',
    title: '【主线】回收北境加密黑匣子',
    isMain: true,
    level: 3,
    location: '沦陷医院 → B1 地下避难所',
    description:
      '据点截获了来自医院地下的求救频段。先在村屋找到地下室密码（村屋密码线索位于办事处 2F 终端），深入 B1 避难所打开金库并带回「罗德岛加密黑匣子」。',
    objectiveType: 'deliver',
    targetId: 'rhodes_blackbox',
    targetCount: 1,
    rewards: {
      xp: 260,
      items: [
        { id: 'material', count: 15 },
        { id: 'medicine', count: 2 },
        { id: 'grenade', count: 2 },
      ],
    },
  },
  {
    id: 'side_clear_infected',
    title: '清理霜原游荡感染者',
    isMain: false,
    level: 1,
    location: '霜冻松林 / 荒废公路',
    description: '外出巡逻并击杀 4 只感染者僵尸，缓解前哨外围的夜间尸潮压力。',
    objectiveType: 'kill',
    targetId: 'zombie',
    targetCount: 4,
    rewards: {
      xp: 90,
      items: [
        { id: 'material', count: 6 },
        { id: 'ammo_9mm', count: 24 },
      ],
    },
  },
  {
    id: 'side_hunt_hounds',
    title: '驱逐变异霜原野狗',
    isMain: false,
    level: 2,
    location: '霜冻松林 / 荒废雪原公路 / 霜叶村废墟',
    description: '在霜冻松林、荒废雪原公路和霜叶村废墟追踪野狗，累计击杀 3 只，保护补给线。',
    objectiveType: 'kill',
    targetId: 'hound',
    targetCount: 3,
    rewards: {
      xp: 110,
      items: [
        { id: 'ammo_45', count: 16 },
        { id: 'medicine', count: 1 },
      ],
    },
  },
  {
    id: 'side_scrap_supply',
    title: '紧急废金属补给征集',
    isMain: false,
    level: 1,
    location: '任意室外或室内搜刮点',
    description: '驻地防御工事亟需修补，收集并向任务板交付 8 份废金属材料。',
    objectiveType: 'deliver',
    targetId: 'material',
    targetCount: 8,
    rewards: {
      xp: 120,
      items: [
        { id: 'protective_vest', count: 1 },
        { id: 'grenade', count: 1 },
      ],
    },
  },
  {
    id: 'white_manifest', title: '白线 01 · 没有车头的末班车', isMain: false, level: 2,
    location: '荒废公路西口 → 白线编组场',
    description: '一班早已停驶的电车还在向医院报到。在站口打票机找岑铆，再跳上东侧木台，翻看装卸工单的背面。',
    objectiveType: 'rail', targetId: 'white_yard', targetCount: 2,
    rewards: { xp: 80, items: [{ id: 'ammo_9mm', count: 30 }] },
  },
  {
    id: 'white_heat', title: '白线 02 · 管子里的敲击声', isMain: false, level: 2,
    location: '回水泵房',
    description: '按工单上的顺序接通三只阀门。先排尽管内空气，接回冷水，最后才能向车厢送热。',
    objectiveType: 'rail', targetId: 'thaw_pump', targetCount: 3,
    rewards: { xp: 110, items: [{ id: 'grenade', count: 2 }] },
  },
  {
    id: 'white_signal', title: '白线 03 · 第二声回执', isMain: false, level: 3,
    location: '风标信号所',
    description: '在电台范围内守住广播，等迟音念完所有人的名字。收到回执后，决定最后一趟热水送到哪里。',
    objectiveType: 'rail', targetId: 'wind_signal', targetCount: 2,
    rewards: { xp: 200, items: [{ id: 'medicine', count: 3 }] },
  },
  {
    id: 'white_roll', title: '白线支线 · 补上三个名字', isMain: false, level: 2,
    location: '编组场、泵房、信号所的高台',
    description: '查阅沿线三座高台上的工号记录。发报前，每查到一人就能省去两秒重呼时间。发报后仍可补录。',
    objectiveType: 'rail', targetId: 'wl_tag', targetCount: 3,
    rewards: { xp: 130, items: [{ id: 'protective_vest', count: 1 }] },
  },
];
