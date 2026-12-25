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
    location: '霜冻松林 / 霜叶村废墟',
    description: '高机动性的变异霜原野狗频频袭扰补给线，击杀 3 只野狗以确保道路安全。',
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
];
