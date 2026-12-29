import type { NightItem, NightZone } from './contracts';

const art = './assets/firstNight/';
const landingZ = 560;
const doorX = 440;
const stairX = 725;
const stairZ = 524;

export function furnishRoom(out: NightZone, room: NightZone, x: number, homeLayout: boolean, roll: (n:number)=>number, occupied = false) {
  // Occupancy changes access, never the seeded furniture or old cache keys.
  const home = homeLayout && !occupied;
  const clinic = out.nodeType === 'clinic';
  const village = out.nodeType === 'village';
  Object.assign(room, {
    width:880, zMin:500, zMax:600, floorY:550, siteId:out.id,
    nodeType:home ? 'shelter' : 'interior',
    background:art+(clinic ? 'clinic_room_v2.png' : 'cabin_room_v2.png'),
    ambientDarkness:clinic ? 0.18 : 0.23,
  });
  const z = out.zMin;
  out.exits.push({id:out.id+'_enter',kind:'door',x,z,width:105,targetZone:room.id,
    targetX:doorX,targetZ:landingZ,label:occupied ? '猎人小屋 · 有人居住' : '进入'+room.name+(home ? ' · 可安家':''),
    ...(out.nodeType==='camp' ? {requires:['hunter_invited'],hint:'有人居住'} : {})});
  out.lights.push({x,y:z-75,z,radius:180,color:occupied ? 0xffc56a : 0x87c4d4,intensity:home ? 0.32 : 0.78});
  room.exits.push({id:room.id+'_leave',kind:'door',x:doorX,z:room.zMin,width:90,
    targetZone:out.id,targetX:x,targetZ:z+60,label:'返回'+out.name});
  room.lights.push({x:440,y:352,radius:330,color:clinic ? 0xbce2ff : home ? 0xc0d8e6 : 0xffd29c,intensity:0.55});

  // Keep the original slot keys (once based on world X), even when moved upstairs.
  function cache(key:number, x:number, z:number, label:string, id:NightItem, count=1) {
    room.objects.push({id:room.id+'_cache_'+key,kind:'loot',label,x,z,items:[{id,count}]});
  }
  if (homeLayout) {
    const bed = {type:'bed' as const,x:152,z:518,width:238,height:78};
    room.props.push(bed);
    // The ranger's stairs occupy this bay. Elsewhere keep the emergency kit
    // within reach on the floor in front of the breakable table.
    if (out.nodeType !== 'start') room.props.push({type:'table',x:734,z:516,width:157,height:68});
    // Reach the pillow from the aisle without overlapping the terminal at x=306.
    const bedRadius = ['start','siding','woods'].includes(out.nodeType ?? '') ? 75 : 70;
    if (home) room.objects.push(
      {id:room.id+'_home',kind:'home',x:306,z:527,label:'床边终端',hint:'免费安家 · 可更换'},
      {id:room.id+'_bed',kind:'bed',x:bed.x,z:bed.z+36,radius:bedRadius,label:'床铺'},
      {id:room.id+'_hearth',kind:'hearth',x:569,z:521,label:'壁炉'},
    );
    cache(840,76,573,'储粮箱','food',1+roll(2));
    cache(1290,765,552,'应急箱',roll(2)?'medicine':'material',2);
  } else if (village) {
    room.props.push({type:'table',x:155,z:516,width:155,height:68});
    cache(1230,765,552,'阁楼行李','ammo_9mm',18+roll(9));
    cache(960,300,542,'旧药袋','medicine');
  } else {
    room.props.push(
      clinic ? {type:'hospital_bed',x:153,z:519,width:235,height:112}
        : {type:'bed',x:153,z:519,width:235,height:78},
      {type:'table',x:748,z:516,width:157,height:68},
    );
    cache(350,307,541,clinic?'急救药箱':'工具袋',clinic?'medicine':'crowbar',clinic?2:1);
    cache(clinic?860:1060,603,540,'背包',roll(2)?'food':'material',2);
  }
}

export function addLoft(zones: Record<string,NightZone>, room: NightZone) {
  const broken = room.siteId==='fn_village';
  const key = room.id+'_cache_'+(broken ? 1230 : 1290);
  const reward = room.objects.find(o=>o.id===key)!;
  room.objects = room.objects.filter(o=>o!==reward);
  const loft:NightZone = {
    ...room,id:room.id+'_loft',name:room.name+'阁楼',nodeType:'loft',subtitle:'阁楼',
    background:art+'loft_room_v2.png',mapPos:{...room.mapPos},
    props:[{type:'table',x:447,z:502,width:148,height:65}],
    platforms:[],objects:[{...reward,x:299,z:539}],exits:[],
    lights:[{x:256,y:351,radius:286,color:0xffcd89,intensity:0.63}],
    stations:[],lootNodes:[],initialSpawns:[],nightSpawnKinds:[],
  };
  if (broken) {
    room.platforms.push(
      {x:528,width:117,zMin:500,zMax:543,height:74,style:'wood'},
      {x:704,width:146,zMin:500,zMax:543,height:148,style:'wood'},
    );
  }
  room.exits.push({id:room.id+'_up',kind:'stairs_up',label:'上阁楼',width:80,
    x:broken?780:stairX,z:broken?522:stairZ,alt:broken?148:0,
    targetZone:loft.id,targetX:650,targetZ:landingZ});
  loft.exits.push({id:loft.id+'_down',kind:'stairs_down',label:'下楼',width:80,
    x:stairX,z:stairZ,targetZone:room.id,targetX:broken?718:650,
    targetZ:broken?522:landingZ,targetAlt:broken?148:0});
  zones[loft.id]=loft;
}
