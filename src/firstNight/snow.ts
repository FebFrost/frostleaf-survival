import { ZONE_DEFS } from '../data/zones';
import { SNOW_ID } from './contracts';
import type { NightItem, NightMap, NightObject, NightZone } from './contracts';

export const SNOW_SAMPLES = [
  { seed: 1217, name: '松针横渡' },
  { seed: 8430, name: '北风长谷' },
  { seed: 8429, name: '群星环线' },
];

export function randomSnowSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] % 999999 + 1;
}

type Cell = { x: number; y: number };
type Roll = (limit: number) => number;

// Each subsystem owns a stream so adding a loot roll cannot reroute a saved trip.
function dice(seed: number): Roll {
  return limit => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return Math.floor(((t ^ (t >>> 14)) >>> 0) * limit / 4294967296);
  };
}

function draw<T>(pool: T[], roll: Roll): T {
  return pool.splice(roll(pool.length), 1)[0];
}

function adjacent(a: Cell, b: Cell) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

function footprint(roll: Roll) {
  // The central road never moves. Grow a connected frontier inside a wide,
  // tall or open envelope. All touching cells are linked, including loops.
  const cells: Cell[] = [{x:2,y:2}, {x:3,y:2}, {x:4,y:2}];
  const shape = roll(3);
  const count = 10 + roll(shape === 2 ? 7 : 5);
  const pool = Array.from({length:25}, (_, i) => ({x:i%5, y:Math.floor(i/5)}))
    .filter(p => !(p.y === 2 && p.x >= 2))
    .filter(p => shape === 0 ? p.y >= 1 && p.y <= 3 : shape === 1 ? p.x >= 2 : true);
  while (cells.length < count) {
    const frontier = pool.filter(p => cells.some(c => adjacent(c,p)));
    cells.push(pool.splice(pool.indexOf(draw(frontier,roll)), 1)[0]);
  }
  return cells;
}

const forest = 'frost_forest', road = 'desolate_highway', village = 'ruined_village';
const yard = 'white_yard', ridge = 'wind_signal', house = 'village_house';
const themes = {
  start: ['守林人岔口', forest, '亮灯的木屋可以安家'],
  road: ['白桦村道', road, '沿公路向东到霜叶村'],
  village: ['霜叶村废墟', village, '从西口返回雪原'],
  ice: ['裂镜冰原', ridge, '冰面断裂，贴近岸边绕行'],
  timber: ['锯木场', forest, '木台上有伐木工具'],
  convoy: ['失联车队', road, '车阵间有遗留的弹药'],
  clinic: ['雪地救护站', 'base_exterior', '进门搜寻药箱'],
  siding: ['末班货台', yard, '铁路值班室还亮着灯'],
  lookout: ['风标断崖', ridge, '登高取回守卫的步枪'],
  camp: ['猎人火塘', forest, '火边有风干的肉'],
  quarry: ['冻石采场', road, '碎石后有爆破物'],
  grove: ['雾凇洼地', forest, '灌木间有捕兽人的行囊'],
  depot: ['卸煤坡', yard, '坡脚散落着燃料'],
  relay: ['废线岗亭', ridge, '岗亭里有巡线工具'],
  pond: ['冰钓湾', forest, '避开岸边的冰窟'],
  farm: ['积雪农舍', village, '棚下留有冬粮'],
} as const;
type Theme = keyof typeof themes;

function shell(id: string, source: string, name: string, subtitle: string, pos: Cell): NightZone {
  const base = ZONE_DEFS[source];
  return {
    ...base, id, name, subtitle, mapPos:{...pos},
    platforms:[], lights:[], props:[], objects:[], exits:[], stations:[], lootNodes:[],
    initialSpawns:[], nightSpawnKinds:[], threatLevel:0, isSafe:true, resourceTier:'普通',
  };
}

function loot(zone: NightZone, x: number, z: number, label: string, id: NightItem, count = 1, alt = 0) {
  zone.objects.push({id:zone.id + '_cache_' + x, kind:'loot', label, x,z,alt, items:[{id,count}]});
}

function fixture(zone: NightZone, kind: NightObject['kind'], x: number, z: number, label: string, hint?: string) {
  zone.objects.push({id:zone.id + '_' + kind, kind, x,z,label,hint});
  if (kind === 'fire') zone.lights.push({x,y:z-48,z,radius:235,color:0xff933a,intensity:0.92,flicker:true});
}

function connect(a: NightZone, b: NightZone) {
  const dx = b.cell!.x - a.cell!.x, dy = b.cell!.y - a.cell!.y;
  const at = (zone: NightZone, dir: number) => {
    if (dx) return {x:dx*dir < 0 ? 75 : zone.width-75, z:zone.floorY};
    return dy*dir < 0 ? {x:zone.nodeType === 'village' ? 300 : 435, z:zone.zMin+18}
      : {x:zone.width-300,z:zone.zMax-20};
  };
  const from = at(a,1), to = at(b,-1);
  const arrow = dx ? (dx > 0 ? '→' : '←') : (dy > 0 ? '↓' : '↑');
  a.exits.push({
    id:a.id + '_to_' + b.id, kind:dx ? 'edge':'hatch', ...from, width:110,
    label:arrow + ' ' + b.name, targetZone:b.id,
    targetX:to.x + dx*90, targetZ:to.z + dy*45,
  });
}

function room(out: NightZone, name: string, x: number, source: string, home: boolean, roll: Roll): NightZone {
  const old = out.nodeType === 'village';
  const id = old ? 'fn_village_house' : out.id + '_room';
  const inside = shell(id,source,name,home ? '可安家 · 炉火与记录仪':'可搜寻物资',out.mapPos);
  if (out.nodeType === 'start' || out.nodeType === 'camp') {
    inside.background = './assets/firstNight/cabin_wall.png';
  }
  inside.nodeType = home ? 'shelter' : 'interior';
  // Both doors sit on the back wall. Land in the lane beyond the return prompt.
  const z = out.zMin;
  const landingDepth = 60;
  out.exits.push({id:out.id+'_enter', kind:'door',x,z,width:105,targetZone:id,
    targetX:185,targetZ:inside.zMin+landingDepth,label:'进入'+name+(home ? ' · 可安家':'')});
  out.lights.push({x,y:z-75,z,radius:180,color:home ? 0xffc56a : 0x87c4d4,intensity:0.78});
  inside.exits.push({id:id+'_leave',kind:'door',x:145,z:inside.zMin,width:105,
    targetZone:out.id,targetX:x,targetZ:z+landingDepth,label:'返回'+out.name});
  if (old) {
    const original = ZONE_DEFS[house];
    inside.platforms = structuredClone(original.platforms);
    inside.props = structuredClone(original.props);
    inside.lights = structuredClone(original.lights);
    loot(inside,1230,556,'阁楼行李', 'ammo_9mm', 18+roll(9),152);
    loot(inside,960,615,'旧药袋','medicine');
    return inside;
  }
  inside.ambientDarkness = 0.32;
  const depth = inside.floorY;
  if (home) {
    fixture(inside,'home',355,depth,'床边终端','免费安家 · 可更换');
    fixture(inside,'fire',490,depth+25,'炉火');
    fixture(inside,'save',660,depth,'记录仪');
    loot(inside,840,depth,'储粮箱','food',1+roll(2));
    inside.props.push({type:'bed',x:355,z:depth+52,width:192,height:60});
    inside.platforms.push({x:1190,zMin:depth-48,zMax:depth+4,width:205,height:72,style:source===house?'wood':'steel'});
    loot(inside,1290,depth-23,'应急箱',roll(2)?'medicine':'material',2,72);
  } else {
    inside.props = structuredClone(ZONE_DEFS[source].props.filter(p => p.type !== 'stairs'));
    inside.platforms = structuredClone(ZONE_DEFS[source].platforms);
    const med = source === 'abandoned_hospital';
    loot(inside,350,depth-30,med?'急救药箱':'工具袋',med?'medicine':'crowbar',med?2:1);
    loot(inside,med?860:1060,depth+17,'背包',roll(2)?'food':'material',2);
  }
  inside.lights.push({x:820,y:345,radius:420,color:0xffd29c,intensity:0.58});
  return inside;
}

function landscape(zone: NightZone, theme: Theme, roll: Roll, extraHome: boolean): NightZone | undefined {
  const {floorY:f, zMin:back, zMax:front} = zone;
  const deck = (source: string, i: number, x: number, z = back+12) => {
    const p = ZONE_DEFS[source].platforms[i];
    const copy = {...p,x,zMin:z,zMax:z+p.zMax-p.zMin};
    zone.platforms.push(copy);
    return copy;
  };
  const prop = (source: string, i: number, x: number, z: number) =>
    zone.props.push({...ZONE_DEFS[source].props[i],x,z});
  const bush = (x: number) => prop(forest,0,x,front-16);
  const lamp = (x: number) => {
    prop(forest,3,x,back+14);
    zone.lights.push({x,y:back-105,radius:185,color:0x93d3ea,intensity:0.65});
  };
  const risk = () => {
    zone.initialSpawns.push({kind:'hound',x:1430,z:f+40});
    zone.threatLevel = 1;
    zone.isSafe = false;
  };
  const offset = roll(91)-45;
  switch(theme) {
    case 'start':
      fixture(zone,'sign',554,f,'守林人木屋 ↗','右前方亮灯的木屋 · 进门后用床边终端安家');
      bush(1030);
      deck(forest,0,1280);
      loot(zone,1375,back+42,'木工包','material',2+roll(3),84);
      lamp(1730);
      return room(zone,'守林人木屋',800,house,true,roll);
    case 'road':
      lamp(680);
      deck(road,2,885+offset);
      fixture(zone,'sign',1230,f,'霜叶村 →','沿公路向东进村');
      prop(forest,2,1650,front-25);
      loot(zone,1460+offset,back+45,'路政箱','ammo_45',5+roll(6));
      break;
    case 'village': {
      const original = ZONE_DEFS[village];
      zone.platforms = structuredClone(original.platforms);
      zone.props = structuredClone(original.props.filter(p => p.type !== 'campfire'));
      zone.lights = structuredClone(original.lights.slice(1));
      fixture(zone,'fire',760,582,'旧火塘');
      loot(zone,555,526,'木棚粮箱','food',2,86);
      loot(zone,1520,532,'拾荒袋','ammo_45',8+roll(5),90);
      return room(zone,'霜叶村屋',1140,house,false,roll);
    }
    case 'ice':
      zone.pits = [
        {x:790+offset,width:125,zMin:back,zMax:f+12},
        {x:1195+offset,width:135,zMin:f-12,zMax:front},
      ];
      fixture(zone,'sign',605,f,'薄冰','先走前侧，再绕到后侧');
      prop(ridge,1,1020,back+25);
      loot(zone,1480,back+38,'冻硬的包裹','food',2+roll(2));
      break;
    case 'timber':
      deck(forest,0,650);
      deck(forest,2,882);
      deck(forest,1,1300+offset,front-72);
      loot(zone,960,back+40,'伐木斧','axe',1,152);
      bush(1170);
      break;
    case 'convoy':
      deck(road,0,610,back+32);
      deck(road,2,1000+offset,front-60);
      deck(road,0,1460,back+32);
      loot(zone,1250+offset,back+45,'军用弹盒','ammo_9mm',18+roll(12));
      loot(zone,840,front-44,'投掷袋','grenade');
      risk();
      break;
    case 'clinic':
      prop('abandoned_hospital',0,700,front-23);
      lamp(940);
      deck(road,0,1440+offset);
      loot(zone,1350,front-49,'急救背囊','medicine');
      return room(zone,'急救室',1140+offset,'abandoned_hospital',false,roll);
    case 'siding':
      deck(yard,0,635);
      deck(yard,1,1430,front-62);
      lamp(1790);
      loot(zone,740,back+45,'铁路工具包','crowbar',1,78);
      return room(zone,'铁路值班室',1120+offset,'thaw_pump',true,roll);
    case 'lookout':
      lamp(650);
      deck(ridge,1,940+offset);
      deck(ridge,2,1170+offset);
      loot(zone,1280+offset,back+46,'遗落的步枪','mp5',1,157);
      loot(zone,810,front-30,'警卫弹袋','ammo_9mm',20);
      break;
    case 'camp':
      bush(720);
      fixture(zone,'fire',960,f,'猎人火塘');
      prop(forest,2,1150,front-26);
      loot(zone,1320+offset,f,'风干肉','food',2);
      return room(zone,'猎人小屋',1490+offset,house,extraHome,roll);
    case 'quarry':
      deck(road,1,750,front-80);
      for (const x of [900,1080,1500]) prop(forest,2,x,back+25);
      loot(zone,1290+offset,f,'爆破箱','grenade',2);
      break;
    case 'grove':
      for (const x of [650,780,1210,1550]) bush(x);
      loot(zone,1030+offset,front-35,'捕兽袋','food',2);
      risk();
      break;
    case 'depot':
      deck(yard,1,810,front-74);
      deck(yard,2,1060,front-78);
      prop(village,1,1470,back+35);
      loot(zone,1280+offset,back+50,'燃料袋','material',4);
      break;
    case 'relay':
      lamp(720);
      deck(ridge,0,1340);
      loot(zone,870,front-35,'备用弹匣','ammo_45',8);
      return room(zone,'巡线岗亭',1060+offset,'thaw_pump',false,roll);
    case 'pond':
      zone.pits = [{x:900+offset,width:340,zMin:f+8,zMax:front}];
      deck(forest,0,630,front-76);
      loot(zone,1410,front-32,'鱼篓','food',2+roll(3));
      break;
    case 'farm':
      deck(forest,1,1360);
      prop(village,1,730,front-28);
      loot(zone,1470,back+42,'冬粮','food',3,88);
      return room(zone,'农舍',980+offset,house,false,roll);
  }
}

// Append interiors after all seeded draws so existing trips keep their layout and loot.
function addWorkshop(zones: NightMap['zones']) {
  const yard = zones.fn_siding;
  const works = shell('fn_works','thaw_pump','机修车间','末班货台 · 机修车间',yard.mapPos);
  const control = shell('fn_works_control','thaw_pump','配电间','末班货台 · 配电间',yard.mapPos);
  for (const room of [works,control]) {
    room.siteId = yard.id;
    room.nodeType = 'interior';
    zones[room.id] = room;
  }

  function link(a: NightZone, ax: number, aid: string, alabel: string,
                b: NightZone, bx: number, bid: string, blabel: string, shortcut = false) {
    function door(from: NightZone, x: number, id: string, label: string, to: NightZone, targetX: number) {
      const z = from.zMin;
      from.exits.push({id,kind:'door',x,z,width:94,label,targetZone:to.id,targetX,targetZ:to.zMin+60,
        ...(shortcut ? {requires:['fn_works_passed']} : {})});
      from.lights.push({x,z,y:z-75,radius:150,color:0x87cfe7,intensity:0.66});
    }
    door(a,ax,aid,alabel,b,bx);
    door(b,bx,bid,blabel,a,ax);
  }
  link(yard,918,'fn_siding_works_west','机修车间 · 西门',
    works,145,'fn_works_west','末班货台 · 西门');
  link(works,660,'fn_works_to_control','配电间',
    control,145,'fn_works_control_return','返回机修车间');
  link(yard,1980,'fn_siding_works_east','机修车间 · 东门',
    works,1680,'fn_works_east','末班货台 · 东门',true);

  works.objects.push(
    {id:'fn_works_gate',kind:'shutter',label:'A-01',x:1040,z:works.floorY,width:62,height:250},
    {id:'fn_works_supply',kind:'loot',label:'检修补给箱',x:1400,z:works.floorY,
      items:[{id:'ammo_9mm',count:24},{id:'medicine',count:1},{id:'food',count:2}]},
  );
  // Leave a continuous walking lane between the rear equipment and foreground stores.
  works.props.push(
    {type:'workbench',x:355,z:536,width:146,height:102},
    {type:'barrel',x:460,z:627,width:54,height:66},
    {type:'pump_valve',x:835,z:528,width:91,height:105},
    {type:'scavenge_crate',x:1240,z:624,width:106,height:60},
    {type:'barrel',x:1510,z:534,width:55,height:69},
  );
  works.lights.push(
    {x:370,y:395,radius:260,color:0xffb55a,intensity:0.7},
    {x:1390,y:421,radius:250,color:0xffcc84,intensity:0.78},
  );

  control.width = 1280;
  control.ambientDarkness = 0.5;
  control.objects.push({id:'fn_works_power',kind:'switch',label:'A-01 电闸',x:940,z:control.zMin,radius:38});
  control.props.push(
    {type:'signal_radio',x:411,z:530,width:89,height:107},
    {type:'table',x:570,z:624,width:116,height:48},
    {type:'ticket_desk',x:706,z:528,width:76,height:83},
    {type:'barrel',x:1145,z:619,width:52,height:64},
  );
  control.lights.push(
    {x:465,y:392,radius:290,color:0x68cbed,intensity:0.79},
    {x:940,y:437,radius:200,color:0xffcb70,intensity:0.76},
  );
}

export function createSnow(seed: number): NightMap {
  const cells = footprint(dice(seed));
  const roll = dice(seed ^ 0x49ac92);
  const fixed: Theme[] = ['start','road','village'];
  const core: Theme[] = ['ice','timber','convoy','clinic','siding','lookout','camp'];
  const optional: Theme[] = ['quarry','grove','depot','relay','pond','farm'];
  const pool = [...core];
  while (pool.length < cells.length-fixed.length) pool.push(draw(optional,roll));
  const extraHome = roll(2) === 1;
  const zones: NightMap['zones'] = {};
  const outside = cells.map((cell,i) => {
    const theme = fixed[i] ?? draw(pool,roll);
    const [name,source,subtitle] = themes[theme];
    const id = theme === 'start' ? SNOW_ID : 'fn_' + theme;
    const zone = shell(id,source,name,subtitle,cell);
    if (theme === 'ice' || theme === 'pond') {
      zone.background = './assets/firstNight/frozen_lake.png';
      zone.groundPlane = './assets/firstNight/ice_ground.png';
    }
    zone.nodeType = theme;
    zone.cell = cell;
    zones[id] = zone;
    const interior = landscape(zone,theme,dice(seed ^ Math.imul(i+1,0x57ac7221)),extraHome);
    if (interior) zones[interior.id] = interior;
    return zone;
  });
  for (const a of outside) for (const b of outside) {
    if (adjacent(a.cell!,b.cell!)) connect(a,b);
  }
  addWorkshop(zones);
  return {zones, spawn:{zoneId:SNOW_ID,x:545,z:zones[SNOW_ID].floorY}};
}
