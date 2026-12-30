/// <reference types="vite/client" />
import base from '../ui/styles.css?inline';
import extras from '../firstNight/hudExtras.css?inline';
import effects from '../firstNight/effects.css?inline';
import { fieldAttributes, fieldCSS, uniformFieldPlan, type FieldPlan, type FieldSkin } from '../ui/field/theme';
import {
  fieldLeft, fieldRight, healthSilhouette, iconCSS, miniTile,
  objectiveCard, questNotification, pausePanel, toastItem,
} from '../ui/field/fragments';
import { recordPreview, recordStyles, recordComponentStyles } from './records';
import { previewWeaponDock } from '../ui/field/weaponDock';
import { renderScene } from './scenes';
import { temperatureGauge, updateTemperature } from '../firstNight/hudExtras';
import { createSurvival } from '../firstNight/survival';
import { ZONE_DEFS, ZONE_LIST } from '../data/zones';

// Resolve the game's :root variables locally, without styling the lab itself.
const styles = [base.replace(':root',':host').replaceAll(':hover:not(:disabled)',':is(:hover,.is-selected):not(:disabled)'),extras,effects,recordStyles,fieldCSS,recordComponentStyles,iconCSS,`
  .frame { position:absolute; inset:0; overflow:hidden; container-type:size; pointer-events:none; }
  .fit { width:1280px; height:720px; position:absolute; left:50%; top:50%;
    transform:translate(-50%,-50%) scale(min(tan(atan2(100cqw,1280px)),tan(atan2(100cqh,720px))));
    overflow:hidden; font-family:var(--font-ui); color:var(--text-pure); font-size:16px;
    line-height:normal; letter-spacing:normal; text-align:left; }
  .fit #game-stage { width:1280px; height:720px; }
  .fit .sample-load-backdrop, .fit dialog.title-loads[open] { position:absolute; inset:0; }
  .fit * { pointer-events:none !important; animation:none !important; transition:none !important; }
  #game-stage > svg { display:block; width:100%; height:100%; }
  /* Keep the full 510px notification column in both side crops. */
  [data-focus=left] #game-stage { transform-origin:left top; transform:scale(1.35); }
  [data-focus=right] #game-stage { transform-origin:right top; transform:scale(1.35); }
  [data-focus=toast] #game-stage { transform-origin:center top; transform:scale(1.65); }
  /* Keep the complete frost label, meter and weapon in one 16:9 crop. */
  :is([data-focus=weapon],[data-focus=temperature]) #game-stage { transform-origin:center bottom; transform:scale(2.08); }
  :is([data-focus=weapon],[data-focus=temperature]) #hud-root > :not(.night-dock-layer) { visibility:hidden; }
  [data-focus=toast] :is(.hud-top-left,.hud-top-right) { visibility:hidden; }
`].join('\n');

function atlas(current:number,hasHome:boolean) {
  const cells = [[0,1],[1,1],[1,0],[2,1],[2,2],[3,2],[3,3],[4,2],[3,1],[2,3],[1,3]];
  const x = (i:number)=>44+cells[i][0]*27;
  const y = (i:number)=>17+cells[i][1]*16;
  const edges = cells.map(([a,b],i)=>cells.map(([c,d],j)=>j>i && Math.abs(a-c)+Math.abs(b-d)===1 ?
    `<line x1="${x(i)}" y1="${y(i)}" x2="${x(j)}" y2="${y(j)}" stroke="#ffffff47" stroke-width="1.2"/>`:'').join('')).join('');
  const ids:Record<number,string> = {0:'fn_village',2:'fn_woods',7:'fn_timber'};
  const nodes = cells.map((_,i)=>miniTile(x(i),y(i),current===i,i<7,false,
    {id:ids[i]??'',home:hasHome && i===4,name:''})).join('');
  return `<svg width="196" height="82" viewBox="0 0 196 82">${edges}${nodes}</svg>`;
}

function railAtlas(current:string) {
  const x=(id:string)=>71+ZONE_DEFS[id].mapPos.x*27;
  const y=(id:string)=>64+ZONE_DEFS[id].mapPos.y*17;
  const edges=ZONE_LIST.flatMap(z=>z.exits.filter(e=>z.id<e.targetZone && ZONE_DEFS[e.targetZone]).map(e=>
    `<line x1="${x(z.id)}" y1="${y(z.id)}" x2="${x(e.targetZone)}" y2="${y(e.targetZone)}" stroke="#ffffff47" stroke-width="1.2"/>`));
  const tiles=ZONE_LIST.map(z=>miniTile(x(z.id),y(z.id),z.id===current,z.mapPos.x<2,false));
  return `<svg width="196" height="82" viewBox="0 0 196 82">${edges.join('')}${tiles.join('')}</svg>`;
}

function dock(rail:boolean,state:number) {
  return `<div class="night-dock-layer"><div class="hud-bottom-compact">
    ${rail?'':temperatureGauge()}
    ${previewWeaponDock(state)}
  </div></div>`;
}

const temperatures = [
  {temperature:37,trend:0}, {temperature:34.9,trend:-1},
  {temperature:32.8,trend:-2}, {temperature:35.4,trend:2},
] as const;

function sceneArt(scene:number,state:number,highway:boolean) {
  if (!highway) return renderScene(scene,'live-',0,state);
  // Keep the snowy lighting, actor and foreground, replacing the forest panorama.
  const road = ZONE_DEFS.desolate_highway;
  return renderScene(0,'live-',12,state).replace(/<image href="\.\/assets\/firstNight\/woods\.png"[^>]+\/>/,
    `<image href="${road.background}" width="1280" height="560" preserveAspectRatio="none"/>
     <image href="${road.groundPlane}" y="450" width="1280" height="270" preserveAspectRatio="none"/>`);
}

export function mountLive(host:HTMLElement,skin:FieldSkin|FieldPlan,scene:number,focus:string,state:number):void {
  const root = host.shadowRoot ?? host.attachShadow({mode:'open'});
  const mode = ['left','right','pause','toast','weapon','temperature','records'].includes(focus) ? focus : 'all';
  const plan = typeof skin==='string' ? uniformFieldPlan(skin) : skin;
  const attribute = Object.entries(fieldAttributes(plan)).map(([key,value])=>`${key}="${value}"`).join(' ');
  if (mode==='records' && state===4) {
    // Keep this inert dialog inside its preview. No top layer, focus or title controller.
    root.innerHTML = `<style>${styles}</style><div class="frame" inert aria-hidden="true">
      <div class="fit" ${attribute} data-focus="records">
        <div id="game-stage"><svg viewBox="0 0 1280 720">${renderScene(3,'live-title-')}</svg>
          <div class="sample-load-backdrop"></div>${recordPreview(state)}
        </div>
      </div></div>`;
    return;
  }
  const selection = [0,1,2,3].includes(state) ? state : 0;
  const bottom = mode==='weapon' || mode==='temperature';
  const s = mode==='pause' || mode==='records' || bottom ? 0 : selection;
  const backdrop = [0,1,2].includes(scene) ? scene : 0;
  const indoor = backdrop===1;
  const stairs = indoor && s===2;
  const rail = !indoor && s===3;
  const railId = backdrop===0?'desolate_highway':'white_yard';
  const highway = rail && backdrop===0;
  const danger = s===1;
  const name = rail ? ZONE_DEFS[railId].name : stairs ? '霜叶村屋' : indoor ? '守林人木屋' : backdrop===2 ? '末班货台' : '树林';
  const hp = danger ? 19 : 86;
  const task = rail
    ? questNotification({title:'白线 01 · 没有车头的末班车',location:'荒废公路西口 → 白线编组场'},false,13)
    : objectiveCard(s===2?'在雪原设立第一个家':indoor?'到床边休息至清晨':'回家上床休息',
      s===2?'':danger?'距天亮 6时52分':'距天亮 10时35分');
  // Same clearance as placeCue() above the dock on the fixed 1280×720 sample.
  const bedCue = indoor && s===3
    ? '<div class="journey-effects"><div class="journey-guide-layer"><div class="journey-guidance" style="bottom:99px"><div class="journey-cue">走到床边 · [E] 休息至清晨 (12/13)</div></div></div></div>' : '';
  const left = fieldLeft(3,62,15,rail?null:danger?'<span class="danger">饥饿</span>':'',task,'');
  const right = fieldRight({
    zone:{name,threatLevel:rail?ZONE_DEFS[railId].threatLevel:indoor?0:danger?3:1},
    day:1,clock:danger?'23:08':'19:25',clockIcon:indoor?'indoor':danger?'moon':'sun',
    mapSvg:rail?railAtlas(railId):atlas(stairs?0:indoor?4:backdrop===2?5:2,s!==2),
    fn:!rail,stairs,hasCoat:true,coat:true,
    activeCoat:true,muted:danger,keys:{outfit:'V',map:'M'},
  });
  root.innerHTML = `<style>${styles}</style><div class="frame" inert aria-hidden="true">
    <div class="fit" ${attribute} data-focus="${mode}">
      <div id="game-stage">
        <svg viewBox="0 0 1280 720">${sceneArt(backdrop,s,highway)}</svg>
        ${bedCue}
        <div id="hud-root" class="${rail?'':'night-hud'}">${left}${healthSilhouette(hp,100,hp,hp+9,1,false)}${right}${dock(rail,mode==='weapon'?selection:1)}</div>
        <div id="toast-root"></div>
        <div id="modal-root">${mode==='pause'?pausePanel(true):mode==='records'?recordPreview(selection):''}</div>
      </div>
    </div></div>`;
  if (!rail) updateTemperature(root.querySelector<HTMLElement>('#hud-root')!,{
    ...createSurvival(), ...(mode==='temperature' ? temperatures[selection] :
      {temperature:danger?32.8:indoor?36.8:36.2, trend:danger?-2:indoor?1:-1}),
  });
  if (mode==='pause') {
    root.querySelectorAll('.field-pause .tac-btn')[selection].classList.add('is-selected');
  } else if (!bottom && mode!=='records') {
    const stack = root.querySelector('#toast-root')!;
    const arrival = '进入区域 · '+name;
    const messages = [
      [arrival],
      ['极寒失温 · 靠近火源回暖'],
      [arrival,stairs?'沿后墙连续跳上两段断梯，站稳后即可进入阁楼。':'靠近屋外的木材自动拾取，进屋后可在壁炉旁点火取暖。','已保存至手动存档 2'],
      [highway?'白线入口 · 西侧路灯左边，靠近后墙':rail?'站口打票机 · 寻找岑铆':'家已设在'+name+' · 倒下后在此醒来'],
    ];
    for (const message of messages[s]) stack.append(toastItem(message));
  }
}
