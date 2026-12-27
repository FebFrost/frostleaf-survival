import { ZONE_DEFS } from './data/zones';
import { GameWorld } from './core/world';
import { MemoryStorage } from './core/save';
import { HD2DRenderer } from './engine/renderer';
import { beaconSize, doorScale, lootSize, propFootZ, stationSize } from './engine/propLayout';
import type { ZoneDef } from './core/types';

const get = (id: string) => document.getElementById(id)!;
const input = (id: string) => get(id) as HTMLInputElement;
const select = (id: string) => get(id) as HTMLSelectElement;
const pressed = (el: HTMLElement, on: boolean) => el.setAttribute('aria-pressed', String(on));
const zones = Object.values(ZONE_DEFS);
const groups = {
  '载具与建筑': {vehicle_suv:'雪地越野车',vehicle_sedan:'旅行轿车',stairs:'楼梯',doorway_door:'室外大门',wood:'木平台',steel:'钢平台',concrete:'混凝土平台'},
  '基地与室内': {workbench:'工作台',service_counter:'军需柜台',quest_board:'公告板',bed:'行军床',hospital_bed:'病床',table:'木桌',lore_note:'情报终端'},
  '探索与补给': {scavenge_crate:'搜刮木箱',medical_supply_crate:'医疗箱',safe_locked:'保险箱',safe_open:'开启保险箱',floorboard_loose:'地板暗格',floorboard_pried:'撬开暗格',supply_beacon:'空投信标'},
  '户外环境': {street_lamp:'路灯',campfire:'篝火桶',barrel:'油桶',rock:'碎石',bush:'灌木'},
};
const names: Record<string,string> = Object.assign({}, ...Object.values(groups));
type Spot = {zone: ZoneDef; x:number; z:number; alt:number; w:number; h:number; depth?:number};
const spots: Record<string,Spot[]> = {};
for (const zone of zones) {
  select('zone').add(new Option(zone.name,zone.id));
  const add = (id:string,x:number,z:number,alt:number,w:number,h:number,depth?:number) =>
    (spots[id] ??= []).push({zone,x,z,alt,w,h,depth});
  for (const p of zone.props) add(p.type,p.x,propFootZ(zone,p),p.alt ?? 0,p.width,p.height);
  for (const s of zone.stations) add(s.prop,s.x,s.z ?? zone.zMin+14,s.alt ?? 0,...stationSize[s.prop]);
  for (const n of zone.lootNodes) {
    const [id,w,h] = lootSize[n.kind];
    add(id,n.x,n.z ?? zone.floorY,n.alt ?? 0,w,h);
    if (n.kind==='safe' || n.kind==='floorboard') add(n.kind==='safe'?'safe_open':'floorboard_pried',n.x,n.z ?? zone.floorY,n.alt ?? 0,w,h);
  }
  for (const e of zone.exits) if (e.kind==='door' && zone.zoneType==='outdoor')
    add('doorway_door',e.x,e.z ?? zone.zMin+12,0,269*doorScale,292*doorScale);
  for (const p of zone.platforms) {
    const id = p.vehicle ? 'vehicle_'+p.vehicle : p.style;
    const h = p.vehicle ? p.width * (p.vehicle==='suv'?241/484:176/504) : p.height;
    add(id,p.x+p.width/2,(p.zMin+p.zMax)/2,p.height,p.width,h,p.zMax-p.zMin);
  }
  if(zone.zoneType==='outdoor') add('supply_beacon',zone.width/2,zone.floorY,0,...beaconSize);
}
const platform = (id:string) => ['steel','concrete','wood'].includes(id);
const material = (id:string) => id==='wood'?'wood':'steel';
const file = (id:string) => platform(id)?'platform_'+material(id)+'_face':id;
const images = new Map<string, HTMLImageElement>();
function image(id:string) {
  if (!images.has(id)) {
    const im = new Image();
    im.src = ['base','coat'].includes(id) ? './assets/characters/frostleaf_v2/'+id+'/idle/idle_0.png' : './assets/props/'+id+'.png';
    images.set(id,im);
  }
  return images.get(id)!;
}
const key = 'frostleaf.prop-lab.v1';
const trials:Record<string,number> = JSON.parse(localStorage.getItem(key) || '{}');
const pair = (id:string) => ({safe_open:'safe_locked',floorboard_pried:'floorboard_loose'} as Record<string,string>)[id] ?? id;
const ratio = (id:string) => (trials[pair(id)] ?? 100)/100;
const canvas = get('bench') as HTMLCanvasElement;
const world = new GameWorld(new MemoryStorage());
const renderer = new HD2DRenderer();
let selected = 'vehicle_suv', active = spots[selected][0], scene = false, ready = false, paused = false;
const matches = (id:string) => spots[id].filter(s => !select('zone').value || s.zone.id===select('zone').value);
const fmt = (n:number) => String(Math.round(n*10)/10);
function draw() {
  if(scene) return;
  const c = canvas.getContext('2d')!, W = canvas.clientWidth, H = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width=W*dpr; canvas.height=H*dpr;
  c.scale(dpr,dpr);
  const coat=input('coat').checked, ref=coat?111.7:106.6;
  const other=select('compare').value;
  const row = [selected,other].filter(Boolean).map((id,i)=>{
    const s=i?spots[id][0]:active, k=ratio(id);
    return {id,w:s.w*k,h:s.h*k,depth:(s.depth??0)*k};
  });
  const total = 100 + row.reduce((n,p)=>n+p.w+65,0);
  const scale = Math.min(1.5,(W-42)/total,(H-90)/Math.max(ref,...row.map(p=>p.h+p.depth/2)));
  const y=H-55;
  c.fillStyle='#292d2f'; c.fillRect(0,0,W,H);
  c.fillStyle='#222527'; c.fillRect(0,y,W,H-y);
  c.lineWidth=1;
  for(let x=W/2% (20*scale);x<W;x+=20*scale) {
    c.fillStyle='#35393b';c.fillRect(x,0,1,y);
  }
  c.font='12px Consolas, sans-serif';
  for(const h of [0,ref/2,ref]) {
    c.strokeStyle=h?'#697579':'#b6bebe';c.setLineDash(h?[4,5]:[]);
    c.beginPath(); c.moveTo(0,y-h*scale); c.lineTo(W,y-h*scale);c.stroke();
    c.fillStyle='#c0c8c6';c.fillText(fmt(h)+' px',8,y-h*scale-6);
  }
  let x=(W-total*scale)/2+60*scale;
  c.textAlign='center';c.fillStyle='#d2d7d7';c.fillText(coat?'霜叶 · 大衣':'霜叶 V2',x,y+30);
  const unit=scale*0.51;
  c.drawImage(image(coat?'coat':'base'),x-124*unit,y-242*unit,256*unit,256*unit);
  x+=55*scale;
  for(const p of row){
    const w=p.w*scale,h=p.h*scale,im=image(file(p.id));
    x+=36*scale;
    if(platform(p.id)){
      const depth=p.depth*scale, face=(p.id==='wood'?20:22)*scale*ratio(p.id);
      c.fillStyle='#15191b';
      for(const dx of [0.07,0.87]) c.fillRect(x+dx*w,y-h,0.055*w,h);
      c.drawImage(image('platform_'+material(p.id)+'_top'),x,y-h-depth,w,depth);
      c.drawImage(im,x,y-h,w,face);
    } else c.drawImage(im,x,y-h+2*h/im.naturalHeight,w,h);
    c.fillStyle=p.id===selected?'#ffbc75':'#d2d7d7';
    c.fillText(names[p.id],x+w/2,y+30);x+=w+29*scale;
  }
  get('size').textContent=fmt(row[0].w)+' × '+fmt(row[0].h)+' px';
  get('relative').textContent='宽 '+(row[0].w/ref).toFixed(2)+' 倍人高 · 高 '+(row[0].h/ref).toFixed(2)+' 倍人高';
  get('zoom').textContent='画布 '+Math.round(scale*100)+'%';
}
function renderScene(dt=0) {
  if(!ready || !scene) return;
  const {zone,x,z,alt}=active;
  const rt=world.getRuntime();
  for(const n of zone.lootNodes) rt.lootedNodes[n.id]=input('opened').checked;
  for(const e of zone.exits) if(e.barricadeMaxHp) rt.barricadeHp[e.id]=input('opened').checked?0:e.barricadeMaxHp;
  world.cameraX=Number(input('camera').value);
  world.dayNightCycle=input('night').checked?0.7:0.32;
  world.outfitMode=input('coat').checked?'coat':'base';
  renderer.render(world,dt);
  renderer.app.render();
  const marker=get('marker'), px=x-world.cameraX;
  marker.hidden=!input('mark').checked || px<0 || px>1280;
  marker.style.left=px/12.8+'%';marker.style.top=(z-alt)/7.2+'%';
}
function focusScene(){
  const {zone,x,z,alt,w,depth}=active;
  input('stand').disabled=!depth;
  const standing=depth && input('stand').checked;
  const side=x>zone.width/2?-1:1;
  world.enterZoneImmediate(zone.id,standing?x:x+side*(w/2+55),z,standing?alt:0);
  Object.assign(world.supplyDrop,{active:selected==='supply_beacon',looted:false,zoneId:zone.id,x,z});
  input('camera').max=String(zone.width-1280);
  input('camera').value=String(x-640);
  if (!ready) return;
  get('status').textContent=zone.name+'　X '+x+'　Z '+z+'　高度 '+alt+' px　'+(depth?'可站立纵深 '+depth+' px':'纵深缩放 '+world.getDepthScale(z,zone).toFixed(3));
  renderScene();
}
function view(next:boolean){
  scene=next;
  get('sceneView').hidden=!scene;get('scaleView').hidden=scene;
  pressed(get('sceneTab'),scene);pressed(get('scaleTab'),!scene);
  if(scene) focusScene();else draw();
}
function choose(id:string,spot=matches(id)[0]){
  selected=id;active=spot;
  get('name').textContent=names[id];
  get('file').textContent=platform(id)?'platform_'+material(id)+'_{top,face}.png':file(id)+'.png';
  get('note').textContent=id==='supply_beacon'?'信标使用模拟投放点。':spot.depth?'比例台用于比较宽高，平台支撑与碰撞范围请看实机场景。':'';
  input('opened').checked=['floorboard_pried','safe_open'].includes(id);
  input('ratio').value=String(100*ratio(id));
  get('value').textContent=input('ratio').value+'%';
  const locations=get('locations'); locations.replaceChildren();
  for(const s of matches(id)){
    const btn=document.createElement('button');
    btn.textContent=s.zone.name+' · '+s.x;pressed(btn,active===s);
    btn.onclick=()=>{choose(id,s);view(true)};locations.append(btn);
  }
  for(const btn of get('list').querySelectorAll('button')) pressed(btn,btn.dataset.id===id);
  if(select('compare').value===id) select('compare').value=id==='table'?'bed':'table';
  view(scene);
}
function list(){
  const root=get('list');root.replaceChildren();
  for(const [title,items] of Object.entries(groups)){
    const ids=Object.keys(items).filter(id=>matches(id).length);
    if(!ids.length) continue;
    const h=document.createElement('h3');h.textContent=title;root.append(h);
    for(const id of ids){
      const btn=document.createElement('button'),count=document.createElement('span');
      btn.dataset.id=id;count.textContent=String(matches(id).length);
      btn.append(image(file(id)).cloneNode(),names[id],count);btn.onclick=()=>choose(id);root.append(btn);
    }
  }
  choose(matches(selected).length?selected:root.querySelector('button')!.dataset.id!);
}
async function init(){
  for(const id in names) select('compare').add(new Option(names[id],id));
  select('compare').value='vehicle_sedan';
  await Promise.all([...new Set([...Object.keys(names).map(file),'base','coat','platform_steel_top','platform_wood_top'])].map(id=>image(id).decode()));
  list();
  select('zone').onchange=list;select('compare').onchange=draw;
  input('stand').onchange=focusScene;
  input('ratio').oninput=()=>{
    const n=Number(input('ratio').value);
    if(n===100) delete trials[pair(selected)];else trials[pair(selected)]=n;
    localStorage.setItem(key,JSON.stringify(trials));
    get('value').textContent=n+'%';draw();
  };
  get('reset').onclick=()=>{input('ratio').value='100';input('ratio').dispatchEvent(new Event('input'))};
  get('export').onclick=()=>{
    const a=document.createElement('a');a.download='prop-scales.json';
    a.href=URL.createObjectURL(new Blob([JSON.stringify({percent:trials},null,2)],{type:'application/json'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  get('pause').onclick=()=>{paused=!paused;get('pause').textContent=paused?'继续':'暂停'};
  get('scaleTab').onclick=()=>view(false);get('sceneTab').onclick=()=>view(true);
  for(const id of ['coat','night','mark','camera','opened']) input(id).oninput=()=>scene?renderScene():draw();
  new ResizeObserver(draw).observe(canvas);
  await renderer.init(get('game'));renderer.app.stop();ready=true;
  get('game').dataset.ready='true';
  let last=performance.now();
  function tick(now:number){
    if(scene && !paused && now-last>=1000/24){renderScene(Math.min(.1,(now-last)/1000));last=now}
    requestAnimationFrame(tick);
  }
  if(scene) focusScene();
  requestAnimationFrame(tick);
}
init().catch(e=>{get('name').textContent='加载失败 · '+e;console.error(e)});
