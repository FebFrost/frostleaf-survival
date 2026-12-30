import { Application, Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { CONFIG } from './data/config';
import { StillLifeEffects } from './engine/stillLifeEffects';
import { createSnow } from './firstNight/snow';
import { createSurvival } from './firstNight/survival';
import type { NightState } from './firstNight/contracts';
import { RoomPainting } from './firstNight/roomPainting';
import { NightScenery } from './firstNight/scenery';
import { chooseMarker, markerChoice, MARKER_HZ, modes, reducedMotion } from './firstNight/markerMotion';

const main = document.querySelector('main')!;
const status = document.querySelector('output')!;
const home = document.querySelector<HTMLInputElement>('#home')!;
const still = document.querySelector<HTMLInputElement>('#still')!;
const pause = document.querySelector<HTMLButtonElement>('#pause')!;
const titles = ['十字真闪','星形呼吸','闪烁与呼吸'];
const details = ['亮起后完全熄灭，暗帧占 40%。','始终可见，光晕随亮度扩张。','由暗至亮再收束，暗帧占 25%。'];
const buttons = modes.map((mode,i) => {
  const row = document.createElement('section');
  row.innerHTML = '<aside><h2>'+mode+'　'+titles[i]+'</h2><p>'+details[i]+'</p><button>采纳 '+mode+'</button></aside>'+
    [1280,640].map(w=>'<figure><figcaption>'+w+' × '+w*9/16+' 局部</figcaption><div class="view"></div></figure>').join('');
  main.append(row);
  const button = row.querySelector('button')!;
  button.onclick = () => save(mode);
  return button;
});

function sync() {
  still.checked = markerChoice.still || reducedMotion();
  still.disabled = reducedMotion();
  buttons.forEach((button,i) => button.setAttribute('aria-pressed',String(markerChoice.mode===modes[i])));
  status.textContent = '游戏已选 '+markerChoice.mode+(reducedMotion()?' · 系统减少动态':still.checked?' · 静态亮点':` · ${MARKER_HZ} Hz（每轮 ${(1/MARKER_HZ).toFixed(2)} 秒）`)+' · 同源游戏自动同步';
}
function save(mode: typeof modes[number]) {
  const saved = chooseMarker(mode, still.disabled ? markerChoice.still : still.checked);
  sync();
  if (!saved) status.textContent = '浏览器禁止保存，本次选择未生效';
}
still.onchange = () => save(markerChoice.mode);
window.addEventListener('storage',sync);
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',sync);
let paused = false;
pause.onclick = () => {
  paused = !paused;
  pause.textContent = paused ? '继续对比' : '暂停对比';
};

async function start() {
  const app = new Application();
  await app.init({ backgroundAlpha:0, antialias:true, resolution:Math.min(devicePixelRatio,2), autoDensity:true });
  const zone = createSnow(1217).zones.fn_snow_start_room;
  const [wall, bed] = await Promise.all([zone.background,'./assets/props/bed.png'].map(p=>Assets.load<Texture>(p)));
  const state:NightState = { seed:1217, flags:{}, damage:{}, weapons:[], hasCoat:false, coat:false,
    food:0,survival:createSurvival(),home:null,elapsed:0,deaths:0,completed:false,stage:'home',intensity:0 };
  zone.exits = [];
  zone.objects = zone.objects.filter(o=>o.kind==='home'||o.kind==='bed'||o.id.endsWith('_cache_840'));
  zone.objects.push(
    {id:'lab_wood',kind:'loot',label:'木材',x:394,z:561,items:[{id:'wood',count:1}]},
    {id:'lab_food',kind:'loot',label:'口粮',x:469,z:561,items:[{id:'food',count:1}]});
  const scale = (z:number) => CONFIG.DEPTH_SCALE_MIN + (CONFIG.DEPTH_SCALE_MAX-CONFIG.DEPTH_SCALE_MIN)*
    (z-zone.zMin)/(zone.zMax-zone.zMin);
  const panels = [...main.querySelectorAll<HTMLElement>('.view')].map((view,i)=>{
    const frame = app.stage.addChild(new Container());
    const crop = frame.addChild(new Graphics());
    const room = frame.addChild(new Container());
    room.mask = crop;
    room.addChild(new RoomPainting(zone,'cabin_room_v2',wall));
    const ground = room.addChild(new Container()), depth = room.addChild(new Container());
    const foreground = room.addChild(new Container());
    depth.sortableChildren = true;
    const prop = zone.props.find(p=>p.type==='bed')!;
    const mattress = depth.addChild(new Sprite(bed));
    mattress.anchor.set(.5,77/79);
    mattress.position.set(prop.x,prop.z!);
    mattress.zIndex = prop.z!;
    mattress.width = prop.width*scale(prop.z!);
    mattress.height = prop.height*scale(prop.z!);
    const choice = { mode:modes[Math.floor(i/2)], still:still.checked };
    const scenery = new NightScenery(zone,{ground,depth,foreground,scale,order:(_,z)=>z,lights:[],
      effects:new StillLifeEffects(),tex:()=>Texture.WHITE,zoneById:()=>undefined,markerChoice:choice});
    return {view,frame,crop,room,choice,scenery};
  });
  main.append(app.canvas);
  function resize() {
    const rect = main.getBoundingClientRect();
    app.renderer.resize(Math.ceil(rect.width), Math.ceil(rect.height));
    for (const {view,frame,crop,room} of panels) {
      const b = view.getBoundingClientRect();
      frame.position.set(b.left-rect.left,b.top-rect.top);
      crop.clear().rect(0,0,b.width,b.height).fill(0xffffff);
      room.scale.set(b.width/512);
      room.y = -364*room.scale.y;
    }
  }
  new ResizeObserver(resize).observe(main);
  resize();
  sync();
  const spawn = { zoneId:zone.id,x:306,z:527 };
  let t = 1;
  app.ticker.add(clock=>{
    if (!paused && !still.checked) t += clock.deltaMS/1000;
    state.home = home.checked ? spawn : null;
    for (const {choice,scenery} of panels) {
      choice.still = still.checked;
      scenery.update(state,t,0);
    }
  });
}
start().catch(error=>{ status.textContent='场景载入失败，请检查本地资源'; console.error(error); });
