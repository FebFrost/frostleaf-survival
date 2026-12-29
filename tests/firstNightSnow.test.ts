import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { coverForZone } from '../src/data/cover';
import { ZONE_DEFS } from '../src/data/zones';
import { CONFIG } from '../src/data/config';
import { SNOW_ID, type NightPoint, type NightZone } from '../src/firstNight/contracts';
import { createSnow, SNOW_SAMPLES } from '../src/firstNight/snow';
import { FirstNightWorld } from '../src/firstNight/world';
import type { InputSnapshot } from '../src/core/world';

function clear(z: NightZone, {x,z:depth,alt=0}: NightPoint) {
  const radius = CONFIG.PLAYER_WIDTH/2, dz = radius * CONFIG.Z_SPEED_RATIO;
  if (x<40 || x>z.width-40 || depth<z.zMin || depth>z.zMax ||
    z.pits?.some(p => x>=p.x && x<=p.x+p.width && depth>=p.zMin && depth<=p.zMax) ||
    coverForZone(z).some(b => b.solid && alt < b.top && alt+CONFIG.PLAYER_HEIGHT>b.bottom &&
      x+radius>b.xMin && x-radius<b.xMax && depth+dz>b.zMin && depth-dz<b.zMax) ||
    (alt && !z.platforms.some(p=>p.height===alt && x>=p.x && x<=p.x+p.width && depth>=p.zMin && depth<=p.zMax))) {
    throw Error('Blocked or unsupported '+z.id+' at '+[x,depth,alt]);
  }
}

it('keeps every cardinal neighbour, landing and cache valid over 1024 seeds', () => {
  const layouts = new Set<string>();
  for (let seed=0;seed<1024;seed++) {
    const {zones,spawn} = createSnow(seed);
    const all = Object.values(zones);
    const outside = all.filter(z=>z.cell);
    expect(outside.length>=11 && outside.length<=17).toBe(true);
    expect(new Set(outside.map(z=>z.nodeType)).size).toBe(outside.length);
    const cells = outside.map(z=>z.cell!.y*5+z.cell!.x);
    expect(new Set(cells).size).toBe(cells.length);
    layouts.add(cells.sort((a,b)=>a-b).join());
    expect(zones.fn_village.cell).toEqual({x:4,y:2});
    if (all.some(z=>z.objects.some(o=>String(o.kind)==='save'))) throw Error('Physical save point');
    const homes = all.filter(z=>z.objects.some(o=>o.kind==='home'));
    expect(all.filter(z=>z.objects.some(o=>o.kind==='bed')).map(z=>z.id)).toEqual(homes.map(z=>z.id));
    expect(homes.map(z=>z.id).sort()).toEqual(['fn_siding_room','fn_snow_start_room','fn_woods_room']);
    expect(homes.some(z=>z.exits[0].targetZone===spawn.zoneId)).toBe(true);
    for (const z of homes) {
      const terminal = z.objects.find(o=>o.kind==='home')!;
      const bed = z.objects.find(o=>o.kind==='bed')!;
      expect(terminal).toMatchObject({id:z.id+'_home',x:306,z:527});
      expect(bed).toMatchObject({id:z.id+'_bed',x:152,z:554});
      expect(terminal.x-bed.x).toBeGreaterThan(CONFIG.INTERACT_RADIUS+bed.radius!);
      expect(z.objects.map(o=>o.kind)).toContain('loot');
      const hearth = z.objects.find(o=>o.kind==='hearth')!;
      expect(hearth?.id).toBe(z.id+'_hearth');
      expect(z.objects.some(o=>o.kind==='fire') || z.lights.some(l=>l.flicker)).toBe(false);
      expect(Math.abs(hearth.x-z.objects.find(o=>o.kind==='home')!.x)).toBeGreaterThan(2*CONFIG.INTERACT_RADIUS);
    }
    clear(zones[spawn.zoneId],spawn);
    const visited = new Set([spawn.zoneId]);
    const ids = new Set<string>();
    for (const id of visited) {
      const z = zones[id];
      for (const o of [...z.objects,...z.exits]) {
        if (ids.has(o.id)) throw Error(o.id);
        ids.add(o.id);
        clear(z,{...o,z:o.z??z.floorY});
      }
      if (z.cell) {
        const {x,y} = z.cell;
        if (x<0 || x>4 || y<0 || y>4) throw Error('Outside grid');
        for (const b of outside) {
          const dx=b.cell!.x-x, dy=b.cell!.y-y;
          const door=z.exits.find(e=>e.targetZone===b.id);
          if (!!door !== (Math.abs(dx)+Math.abs(dy)===1)) throw Error('Missing or extra road');
          if (door && (dx ? (door.x-z.width/2)*dx : (door.z!-z.floorY)*dy)<=0) throw Error('Reversed exit');
        }
      }
      for (const e of z.exits) {
        const t=zones[e.targetZone], back=t.exits.find(b=>b.targetZone===id && Math.abs(b.x-e.targetX)<=100);
        if (!back || Math.abs(back.x-e.targetX)>100 || Math.abs(back.z!-e.targetZ!)>60) throw Error(e.id);
        if (e.kind==='door') {
          if (e.z!==z.zMin || back.kind!=='door' || e.targetZ!<=t.zMin+30) throw Error(e.id);
          if (z.cell && !z.lights.some(l=>l.x===e.x && l.z===e.z && l.y===e.z!-75)) throw Error(e.id);
          if (t.objects.some(o=>Math.hypot(o.x-e.targetX,o.z-e.targetZ!)<=CONFIG.INTERACT_RADIUS))
            throw Error('Occupied landing '+e.id);
          for (let dz=0;dz<=60;dz+=5) clear(z,{x:e.x,z:z.zMin+dz});
        }
        clear(t,{x:e.targetX,z:e.targetZ!,alt:e.targetAlt});
        visited.add(t.id);
      }
    }
    expect(visited.size).toBe(all.length);
    const {fn_siding:yard,fn_works:works,fn_works_control:control}=zones;
    if (works.siteId!==yard.id || control.siteId!==yard.id || works.cell || control.cell) throw Error('Invalid site');
    for (const room of [yard,works,control]) {
      const doors=room.exits.filter(e=>e.kind==='door');
      for (const e of doors) {
        if (doors.some(b=>b!==e && Math.abs(e.x-b.x)<=(e.width+b.width)*0.68)) throw Error('Overlapping '+e.id);
      }
    }
    // With the shortcut locked, the hunter's private cabin is the only exception.
    const open = new Set([spawn.zoneId]);
    for (const id of open) for (const e of zones[id].exits) if (!e.requires?.length) open.add(e.targetZone);
    expect(all.filter(z=>!open.has(z.id)).map(z=>z.id)).toEqual(['fn_camp_room']);
    const woods=zones.fn_woods.cell!;
    const radius=Math.abs(woods.x-2)+Math.abs(woods.y-2);
    for(let i=0;i<25;i++) if(Math.abs(i%5-2)+Math.abs(Math.floor(i/5)-2)<radius && !cells.includes(i))
      throw Error('Closer empty cell for woods in seed '+seed);
  }
  expect(layouts.size).toBeGreaterThan(500);
},15000);

it('isolates generated village geometry, loot and campaign state', () => {
  const original = structuredClone(ZONE_DEFS);
  for (const {seed} of SNOW_SAMPLES) {
    const a=createSnow(seed), b=createSnow(seed);
    expect(a.zones.fn_village.platforms).toEqual(original.ruined_village.platforms);
    expect(a.zones.fn_village_house.platforms.map(p=>[p.style,p.height])).toEqual([['wood',74],['wood',148]]);
    for (const id of ['fn_village','fn_village_house']) {
      expect(a.zones[id].lootNodes).toEqual([]);
      a.zones[id].platforms[0].x=0;
      a.zones[id].objects.length=0;
    }
    expect(createSnow(seed)).toEqual(b);
  }
  expect(ZONE_DEFS).toEqual(original);
});

const idle: InputSnapshot = {
  moveX:0,moveZ:0,downHeld:false,sprintHeld:false,sprintJustPressed:false,
  jumpJustPressed:false,leftClickJustPressed:false,leftHeld:false,rightClickJustPressed:false,
  aimDeltaX:0,aimDeltaY:0,reloadJustPressed:false,grenadeJustPressed:false,
  interactJustPressed:false,healJustPressed:false,flashlightJustPressed:false,weaponSlotJustPressed:null,
};

it('uses real interaction prompts to traverse every sample exit, claim homes and exhaust loot', () => {
  const world=new FirstNightWorld();
  for (const {seed} of SNOW_SAMPLES) {
    world.startNew(seed);
    world.night.stage='home';
    expect(world.night.home).toBeNull();
    for (const z of Object.values(world.zones).filter(z=>!z.tutorial)) {
      for (const e of z.exits) {
        if (e.id==='fn_siding_works_east' || e.id==='fn_works_east' || e.id==='fn_camp_enter') {
          const flag=e.id==='fn_camp_enter' ? 'hunter_invited' : 'fn_works_passed';
          expect(e.requires).toEqual([flag]);
          world.enterZoneImmediate(z.id,e.x,e.z);
          world.night.flags[flag]=false;
          expect(world.tryInteract()).toBe(false);
          expect(world.transitionState).toBe('none');
          world.night.flags[flag]=true;
        }
        if (e.kind==='door') {
          for (const depth of [z.floorY,z.zMin+31,z.zMin+30]) {
            world.enterZoneImmediate(z.id,e.x,depth);
            expect(world.getActiveInteractPrompt()?.id===e.id,e.id).toBe(depth===z.zMin+30);
          }
        }
        world.enterZoneImmediate(z.id,e.x,e.z,e.alt);
        expect(world.getActiveInteractPrompt()?.id).toBe(e.id);
        expect(world.tryInteract()).toBe(true);
        for(let i=0;i<32;i++) world.step(1/60,idle);
        expect(world.currentZoneId).toBe(e.targetZone);
        expect(world.player.dead).toBe(false);
        if (e.kind==='door') {
          expect(world.transitionState).toBe('none');
          expect(world.getActiveInteractPrompt()).toBeNull();
          expect(world.tryInteract()).toBe(false);
        }
      }
      for (const o of z.objects.filter(o=>['home','loot'].includes(o.kind))) {
        world.enterZoneImmediate(z.id,o.x,o.z,o.alt);
        expect(world.getActiveInteractPrompt()?.id).toBe(o.id);
        expect(world.tryInteract(),o.id).toBe(true);
        if(o.kind==='home') expect(world.night.home?.zoneId).toBe(z.id);
        if(o.kind==='loot') expect(world.getActiveInteractPrompt()?.id).not.toBe(o.id);
      }
    }
    expect(world.zones[SNOW_ID].initialSpawns).toHaveLength(0);
  }
});

function route(w: FirstNightWorld) {
  function walk(x:number,z:number) {
    for (let t=0;t<800;t++) {
      const dx=x-w.player.x, dz=z-w.player.z;
      if (Math.abs(dx)<4 && Math.abs(dz)<3) return;
      w.step(1/60,{...idle, sprintHeld:true,
        moveX:Math.abs(dx)<4 ? 0 : Math.sign(dx),
        moveZ:Math.abs(dz)<3 ? 0 : Math.sign(dz)});
    }
    throw Error('Blocked in '+w.currentZoneId+' at '+[w.player.x,w.player.z]+' heading to '+[x,z]);
  }
  function use(destination:string) {
    expect(w.tryInteract()).toBe(true);
    for(let t=0;t<35;t++) w.step(1/60,idle);
    expect(w.currentZoneId).toBe(destination);
    expect(w.night.deaths).toBe(0);
  }
  return {walk,use};
}

it('walks to every wood pile without an axe or jump and keeps each pile spent on load', () => {
  const w=new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  const {walk}=route(w);
  const ids:string[]=[];
  for (const [id,xs] of Object.entries({
    fn_snow_start:[680], fn_road:[810], fn_woods:[640,1370,1690], fn_timber:[580,1090,1660],
  })) {
    const z=w.zones[id];
    w.enterZoneImmediate(id,id===SNOW_ID ? 545 : 165,z.floorY);
    for (const x of xs) {
      // Follow the centre aisle around the low timber platform in the front lane.
      if (id==='fn_timber' && x===1660) { walk(1150,z.floorY); walk(x,z.floorY); }
      walk(x,z.floorY+38);
      const key=id+'_cache_'+x;
      expect(w.night.flags[key]).toBe(true);
      expect(w.player.alt).toBe(0);
      ids.push(key);
      expect(w.night.wood).toBe(ids.length);
      expect(w.tryInteract()).toBe(false);
    }
  }
  expect(w.night.weapons).not.toContain('axe');
  expect(w.saveManual()).toBe(true);
  w.startNew(8430);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.wood).toBe(8);
  for (const id of ids) expect(w.night.flags[id],id).toBe(true);
});

it('allows a saved visitor to leave the occupied cabin but not enter again', () => {
  const w=new FirstNightWorld(new MemoryStorage());
  w.startNew(8429);
  w.enterZoneImmediate('fn_camp_room',440,560);
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.flags.hunter_invited).toBeFalsy();
  const {walk,use}=route(w);
  walk(440,500); use('fn_camp');
  const door=w.getZone().exits.find(e=>e.id==='fn_camp_enter')!;
  expect(door.hint).toContain('有人居住');
  walk(door.x,door.z!);
  expect(w.getActiveInteractPrompt()?.id).toBe(door.id);
  expect(w.tryInteract()).toBe(false);
  expect(w.transitionState).toBe('none');
});

it('walks between distinct terminal and bedside prompts and keeps the terminal as home on reload', () => {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  w.night.stage = 'home';
  const id = 'fn_snow_start_room';
  const {walk,use} = route(w);
  w.enterZoneImmediate(id,440,560);
  walk(152,554);
  expect(w.getActiveInteractPrompt()?.id).not.toBe(id+'_bed');
  walk(306,554);
  expect(w.getActiveInteractPrompt()?.id).toBe(id+'_home');
  use(id);
  expect(w.sleeping).toBe(false);
  expect(w.getActiveInteractPrompt()?.id).not.toBe(id+'_bed');
  walk(152,554);
  expect(w.getActiveInteractPrompt()?.id).toBe(id+'_bed');
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.home).toMatchObject({zoneId:id,x:306,z:527});
  expect(w.getActiveInteractPrompt()?.id).toBe(id+'_bed');
});

it('walks from the snow entrance to the first home, saves and returns via the village and north junction', () => {
  const w = new FirstNightWorld();
  w.startNew(1217);
  w.night.stage = 'home';
  w.night.coat = true;
  const spawn = createSnow(1217).spawn;
  w.enterZoneImmediate(spawn.zoneId,spawn.x,spawn.z);
  const {walk,use} = route(w);
  const home = 'fn_snow_start_room';
  walk(800,w.getZone().zMin); use(home);
  expect(w.night.home).toBeNull();
  walk(306,527); use(home);
  expect(w.night.home?.zoneId).toBe(home);
  expect(w.saveManual('manual')).toBe(true);
  w.startNew(8430);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.seed).toBe(1217);
  expect(w.night.home?.zoneId).toBe(home);
  walk(440,w.getZone().zMin); use(SNOW_ID);
  walk(800,610); walk(2165,610); use('fn_road');
  walk(700,610); walk(2325,590); use('fn_village');
  walk(850,585); walk(1140,w.getZone().zMin); use('fn_village_house');
  walk(440,w.getZone().zMin); use('fn_village');
  walk(1140,585); walk(75,585); use('fn_road');
  walk(2210,590); walk(75,590); use(SNOW_ID);
  walk(1950,590); walk(560,590); walk(435,492); use('fn_convoy');
  walk(2100,638); use(SNOW_ID);
  w.enterZoneImmediate('fn_ice',625,620);
  walk(1050,625); walk(1050,540); walk(1450,540);
  expect(w.night.deaths).toBe(0);
  expect(w.night.flags.fn_ice_cache_1480).toBe(true);
});

it('keeps the workshop lanes walkable and limits A-01 to the back wall', () => {
  const w = new FirstNightWorld();
  w.startNew(1217);
  const control = w.zones.fn_works_control;
  const power = control.objects.find(o=>o.id==='fn_works_power')!;
  for (const z of [572,592]) {
    for (const room of [w.zones.fn_works,control]) {
      w.enterZoneImmediate(room.id,145,z);
      for (let frame=0;frame<400 && w.player.x<power.x;frame++) {
        w.step(1/60,{...idle,moveX:1});
      }
      expect(w.player.x).toBeGreaterThanOrEqual(power.x);
      expect(w.player.z).toBe(z);
    }
  }
  for (const z of [592,572,power.z+31,power.z+29]) {
    w.enterZoneImmediate(control.id,power.x,z);
    const near = z===power.z+29;
    expect(w.getActiveInteractPrompt()?.id===power.id).toBe(near);
    w.step(1/60,{...idle,interactJustPressed:true});
    expect(!!w.night.flags.fn_works_power).toBe(near);
    expect((w.night.worksSeconds ?? 0)>0).toBe(near);
  }
});

it('walks the entire workshop detour and re-enters at the unlocked east door', () => {
  for (const {seed} of SNOW_SAMPLES) {
    const w = new FirstNightWorld();
    w.startNew(seed);
    w.night.stage='home';
    w.night.coat=true;
    const {walk,use} = route(w);
    const yard=w.zones.fn_siding, works=w.zones.fn_works, control=w.zones.fn_works_control;
    const gate=works.objects.find(o=>o.kind==='shutter')!;
    const power=control.objects.find(o=>o.id==='fn_works_power')!;
    const supply=works.objects.find(o=>o.id==='fn_works_supply')!;
    function through(id:string) {
      const exit=w.getZone().exits.find(e=>e.id===id)!;
      walk(exit.x,exit.z!);
      expect(w.getActiveInteractPrompt()?.id).toBe(id);
      use(exit.targetZone);
      expect(w.player.x).toBe(exit.targetX);
      expect(w.player.z).toBe(exit.targetZ);
    }
    w.enterZoneImmediate(yard.id,165,yard.floorY);
    walk(918,575);
    through('fn_siding_works_west');
    walk(gate.x-90,works.floorY);
    for (let frame=0;frame<110;frame++) {
      w.step(1/60,{...idle,moveX:1,sprintHeld:true,jumpJustPressed:frame===3});
      expect(w.player.x).toBeLessThan(gate.x-gate.width!/2);
    }
    walk(works.exits.find(e=>e.targetZone===control.id)!.x,works.floorY);
    through('fn_works_to_control');
    walk(power.x,control.floorY);
    walk(power.x,power.z);
    expect(w.getActiveInteractPrompt()?.id).toBe(power.id);
    use(control.id);
    expect(w.night.worksSeconds).toBeGreaterThan(0);
    walk(power.x,control.floorY);
    walk(145,control.floorY);
    through('fn_works_control_return');
    expect(w.night.flags.fn_works_gate).toBeFalsy();
    for (let frame=0;frame<360 && !w.night.flags.fn_works_gate;frame++) w.step(1/60,idle);
    expect(w.night.worksSeconds).toBe(0);
    expect(w.night.flags.fn_works_passed).toBeFalsy();
    const food=w.night.food;
    walk(supply.x,supply.z);
    expect(w.night.flags.fn_works_passed).toBe(true);
    expect(w.night.flags[supply.id]).toBe(true);
    expect(w.night.food).toBeGreaterThan(food);
    expect(w.tryInteract()).toBe(false);
    walk(1680,works.floorY);
    through('fn_works_east');
    through('fn_siding_works_east');
    expect(w.player.x).toBeGreaterThan(gate.x);
    expect(w.night.flags.fn_works_gate).toBe(true);
    expect(w.night.flags[supply.id]).toBe(true);
  }
});

it('keeps small rooms on the parent site and the middle walkway clear of furniture', () => {
  const {zones}=createSnow(8429);
  for (const z of Object.values(zones).filter(z=>z.background.endsWith('_room_v2.png'))) {
    expect([z.width,z.zMin,z.zMax,z.floorY]).toEqual([880,500,600,550]);
    expect(z.mapPos).toEqual(zones[z.siteId!].cell);
    expect(z.cell).toBeUndefined();
    if (z.nodeType!=='loft') expect(z.exits[0]).toMatchObject({kind:'door',targetZone:z.siteId,z:500});
    for (const prop of z.props.filter(p=>['bed','hospital_bed','table'].includes(p.type))) {
      expect(prop.z).toBeLessThan(z.floorY);
    }
    for (let depth=554;depth<=568;depth+=2) {
      for (let x=40;x<=840;x+=5) clear(z,{x,z:depth});
    }
  }
  expect(zones.fn_clinic_room.props.some(p=>p.type==='hospital_bed')).toBe(true);
  expect(zones.fn_clinic_room.platforms).toEqual([]);
});

it('enters and leaves every snowfield cabin variant and reaches its supplies without jumping', () => {
  const w=new FirstNightWorld(new MemoryStorage());
  const seen=new Set<string>();
  for (const {seed} of SNOW_SAMPLES) {
    w.startNew(seed);
    if (seed===8429) {
      // The old shelter variant only reappears when loading an existing home.
      w.enterZoneImmediate('fn_camp_room',440,560);
      w.night.home={zoneId:'fn_camp_room',x:306,z:527};
      expect(w.saveManual()).toBe(true);
      expect(w.continueGame('manual')).toBe(true);
      expect(w.night.flags.hunter_invited).toBe(true);
      expect(w.getZone('fn_camp_room').objects.find(o=>o.kind==='bed')?.id).toBe('fn_camp_room_bed');
    } else w.night.flags.hunter_invited=true;
    const {walk,use}=route(w);
    for (const room of Object.values(w.zones).filter(z=>!z.tutorial && z.background.endsWith('/cabin_room_v2.png'))) {
      seen.add(room.id+'/'+room.nodeType);
      const leave=room.exits[0];
      expect(leave,room.id).toMatchObject({kind:'door',targetZone:room.siteId});
      const site=w.zones[leave.targetZone];
      expect(site?.cell,room.id).toBeDefined();
      const entries=site.exits.filter(e=>e.kind==='door' && e.targetZone===room.id);
      expect(entries,room.id).toHaveLength(1);
      const [entry]=entries;
      w.enterZoneImmediate(site.id,entry.x,entry.z);
      expect(w.getActiveInteractPrompt()?.id,room.id).toBe(entry.id);
      use(room.id);
      for (const o of room.objects.filter(o=>o.kind==='loot')) {
        walk(o.x,560);
        expect(w.getActiveInteractPrompt()?.id,room.id).not.toBe(o.id);
        expect(w.night.flags[o.id]).toBe(true);
      }
      walk(leave.x,560);
      walk(leave.x,room.zMin);
      use(leave.targetZone);
    }
  }
  expect([...seen]).toEqual(expect.arrayContaining(['fn_snow_start_room/shelter','fn_village_house/interior',
    'fn_camp_room/shelter','fn_camp_room/interior','fn_woods_room/shelter',
    'fn_siding_room/shelter','fn_relay_room/interior','fn_farm_room/interior']));
});

it.each(['fn_snow_start_room','fn_village_house'])('keeps the straight loft aisle clear in %s', id => {
  const w=new FirstNightWorld();
  w.startNew(8429);
  const up=w.zones[id].exits.find(e=>e.kind==='stairs_up')!;
  w.enterZoneImmediate(up.targetZone,up.targetX,up.targetZ);
  const {walk,use}=route(w);
  walk(401,560);
  expect(w.player.alt).toBe(0);
  walk(299,560);
  const reward=w.zones[up.targetZone].objects.find(o=>o.kind==='loot')!;
  expect(w.night.flags[reward.id]).toBe(true);
  walk(725,560);
  use(id);
});

it('uses the complete staircase both ways and preserves the original emergency cache key', () => {
  const w=new FirstNightWorld();
  w.startNew(1217);
  const {walk,use}=route(w);
  const id='fn_snow_start_room', loft=id+'_loft';
  w.enterZoneImmediate(id,440,560);
  walk(725,524); use(loft);
  expect(w.getActiveInteractPrompt()).toBeNull();
  walk(299,539);
  expect(w.night.flags[id+'_cache_1290']).toBe(true);
  walk(725,524); use(id);
  expect(w.getActiveInteractPrompt()).toBeNull();
  walk(440,500); use(SNOW_ID);
});

it.each([30,60,120])('climbs both missing stair sections with two running jumps at %i Hz', fps => {
  const w=new FirstNightWorld();
  w.startNew(1217);
  const {walk,use}=route(w);
  const id='fn_village_house', loft=id+'_loft';
  w.enterZoneImmediate('fn_village',1140,480);
  use(id);
  walk(482,522);
  function jumpTo(x:number,alt:number) {
    for (let i=0;i<fps;i++) {
      w.step(1/fps,{...idle,moveX:w.player.x<x-15?1:0,sprintHeld:true,jumpJustPressed:i===0});
      if (w.player.onGround) break;
    }
    expect(w.player.onGround).toBe(true);
    expect(w.player.alt,'landing x='+w.player.x).toBe(alt);
  }
  jumpTo(612,74);
  expect(w.tryInteract()).toBe(false);
  // Keep the same lane for the second jump, without steering into the foreground.
  jumpTo(780,148);
  walk(780,522); use(loft);
  expect(w.getActiveInteractPrompt()).toBeNull();
  walk(299,539);
  expect(w.night.flags[id+'_cache_1230']).toBe(true);
  walk(725,524); use(id);
  expect(w.player.alt).toBe(148);
  expect(w.getActiveInteractPrompt()).toBeNull();
  walk(718,565);
  walk(440,565);
  walk(440,500); use('fn_village');
});

it('prevents using the loft from the floor or the apex of a single jump', () => {
  for (const sprintHeld of [false,true]) {
    const w=new FirstNightWorld();
    w.startNew(1217);
    w.enterZoneImmediate('fn_village_house',780,559);
    expect(w.tryInteract()).toBe(false);
    for(let i=0;i<65;i++) {
      w.step(1/60,{...idle,sprintHeld,moveX:sprintHeld&&i<3?1:0,jumpJustPressed:i===0});
      expect(w.getActiveInteractPrompt()?.id).not.toBe('fn_village_house_up');
    }
    expect(w.player.alt).toBe(0);
  }
});

it('keeps collected loft rewards spent when revisiting a pre-loft manual slot', () => {
  const storage=new MemoryStorage();
  const w=new FirstNightWorld(storage);
  const home='fn_snow_start_room', house='fn_village_house';
  const key='frostleaf.first-night.v1.manual';
  w.startNew(1217);
  w.enterZoneImmediate(home,440,560);
  w.enterZoneImmediate(house,440,560);
  expect(w.saveManual('manual')).toBe(true);
  const old=JSON.parse(storage.getItem(key)!);
  for (const id of [home,house]) delete old.runtime[id+'_loft'];
  Object.assign(old.player,{x:1230,z:556,alt:152});
  old.night.home={zoneId:home,x:355,z:585};
  old.anchor={zoneId:home,x:660,z:585};
  old.night.stage='survive';
  old.night.flags.fn_snow_start_room_cache_1290=true;
  old.night.flags.fn_village_house_cache_1230=true;
  storage.setItem(key,JSON.stringify(old));
  expect(w.continueGame('manual')).toBe(true);
  expect(w.player).toMatchObject({x:440,z:560,alt:0});
  expect(w.getActiveInteractPrompt()).toBeNull();
  const bed=w.zones[home].objects.find(o=>o.kind==='home')!;
  expect(w.night.home).toMatchObject({zoneId:home,x:bed.x,z:bed.z});
  for (const id of [home,house]) {
    const loft=w.zones[id+'_loft'];
    const reward=loft.objects.find(o=>o.kind==='loot')!;
    w.enterZoneImmediate(loft.id,reward.x,reward.z);
    expect(w.tryInteract()).toBe(false);
  }
  expect(storage.getItem(key)).toBe(JSON.stringify(old));
});
