import { expect, it } from 'vitest';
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
    expect(outside.length>=10 && outside.length<=16).toBe(true);
    expect(new Set(outside.map(z=>z.nodeType)).size).toBe(outside.length);
    const cells = outside.map(z=>z.cell!.y*5+z.cell!.x);
    expect(new Set(cells).size).toBe(cells.length);
    layouts.add(cells.sort((a,b)=>a-b).join());
    expect(zones.fn_village.cell).toEqual({x:4,y:2});
    const homes = all.filter(z=>z.objects.some(o=>o.kind==='home'));
    expect([2,3]).toContain(homes.length);
    expect(homes.some(z=>z.exits[0].targetZone===spawn.zoneId)).toBe(true);
    for (const z of homes) {
      expect(z.objects.map(o=>o.kind)).toEqual(expect.arrayContaining(['fire','save','loot']));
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
        const t=zones[e.targetZone], back=t.exits.find(b=>b.targetZone===id);
        if (!back || Math.abs(back.x-e.targetX)>100 || Math.abs(back.z!-e.targetZ!)>60) throw Error(e.id);
        if (e.kind==='door') {
          if (e.z!==z.zMin || back.kind!=='door' || e.targetZ!<=t.zMin+30) throw Error(e.id);
          if (z.cell && !z.lights.some(l=>l.x===e.x && l.z===e.z && l.y===e.z!-75)) throw Error(e.id);
          if (t.objects.some(o=>Math.hypot(o.x-e.targetX,o.z-e.targetZ!)<=CONFIG.INTERACT_RADIUS))
            throw Error('Occupied landing '+e.id);
          for (let dz=0;dz<=60;dz+=5) clear(z,{x:e.x,z:z.zMin+dz});
        }
        clear(t,{x:e.targetX,z:e.targetZ!});
        visited.add(t.id);
      }
    }
    expect(visited.size).toBe(all.length);
  }
  expect(layouts.size).toBeGreaterThan(500);
},15000);

it('isolates generated village geometry, loot and campaign state', () => {
  const original = structuredClone(ZONE_DEFS);
  for (const {seed} of SNOW_SAMPLES) {
    const a=createSnow(seed), b=createSnow(seed);
    for (const [id,key] of [['fn_village','ruined_village'],['fn_village_house','village_house']]) {
      expect(a.zones[id].platforms).toEqual(original[key].platforms);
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
        if (e.kind==='door') {
          for (const depth of [z.floorY,z.zMin+31,z.zMin+30]) {
            world.enterZoneImmediate(z.id,e.x,depth);
            expect(world.getActiveInteractPrompt()?.id===e.id,e.id).toBe(depth===z.zMin+30);
          }
        }
        world.enterZoneImmediate(z.id,e.x,e.z);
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
      for (const o of z.objects.filter(o=>['home','loot','save'].includes(o.kind))) {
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

it('walks from the snow entrance to the first home, saves and returns via the village and north junction', () => {
  const w = new FirstNightWorld();
  w.startNew(1217);
  w.night.stage = 'home';
  w.night.coat = true;
  const spawn = createSnow(1217).spawn;
  w.enterZoneImmediate(spawn.zoneId,spawn.x,spawn.z);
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
  const home = 'fn_snow_start_room';
  walk(800,w.getZone().zMin); use(home);
  expect(w.night.home).toBeNull();
  walk(355,585); use(home);
  expect(w.night.home?.zoneId).toBe(home);
  walk(660,585); use(home);
  w.startNew(8430);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.seed).toBe(1217);
  expect(w.night.home?.zoneId).toBe(home);
  walk(145,w.getZone().zMin); use(SNOW_ID);
  walk(800,610); walk(2165,610); use('fn_road');
  walk(700,610); walk(2325,590); use('fn_village');
  walk(850,585); walk(1140,w.getZone().zMin); use('fn_village_house');
  walk(145,w.getZone().zMin); use('fn_village');
  walk(1140,585); walk(75,585); use('fn_road');
  walk(2210,590); walk(75,590); use(SNOW_ID);
  walk(1950,590); walk(560,590); walk(435,492); use('fn_convoy');
  walk(2100,638); use(SNOW_ID);
  w.enterZoneImmediate('fn_ice',625,620);
  walk(1050,625); walk(1050,540); walk(1450,540);
  expect(w.night.deaths).toBe(0);
  expect(w.getActiveInteractPrompt()?.kind).toBe('loot');
});
