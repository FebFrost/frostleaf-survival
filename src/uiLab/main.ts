import './lab.css';
import { applyFieldSkin, readFieldSkin, type FieldSkin } from '../ui/field/theme';
import { areas, more, names, finishes, scenes, skins, start, states, type Area } from './catalog';
import { paint } from './preview';

const root=document.querySelector<HTMLElement>('#lab')!;
const large=document.querySelector<HTMLDialogElement>('#large')!;
const notice=document.querySelector<HTMLElement>('#notice')!;
const v=start(location.search);
let applied=readFieldSkin();
let compare=false, reference:FieldSkin='base', zoom=1;
let timer=0;
const extra=()=>typeof v.area==='number';
const choices=():readonly FieldSkin[]=>extra()?skins:['base',...skins];
const title=(k:FieldSkin)=>k==='base'?names.base:k+' · '+names[k];
const currentName=()=>areas.find(([id])=>id===v.area)?.[1]??more.find(([id])=>id===v.area)![1];
const mark=`<svg class="mountain" viewBox="0 0 62 44" fill="currentColor" aria-hidden="true">
  <path d="M1 37 18 9l7 11L36 1l24 36-24-22-4 6 6 13-13-8-9 10 2-13z"/>
  <path d="m1 42 31-6 27 5zM3 8l7-3-2 7z" opacity=".6"/></svg>`;
const symbols={
  expand:'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',close:'M5 5l14 14M19 5 5 19',
  pair:'M3 5h7v14H3zM14 5h7v14h-7z',check:'m4 12 5 5L20 6',
  reset:'M3 4v6h6M4 9a9 9 0 1 1 0 7',open:'M9 5H4v15h15v-5M13 4h7v7M20 4 10 14',
};
function icon(key:keyof typeof symbols) {
  return `<svg class="symbol" aria-hidden="true" viewBox="0 0 24 24"><path d="${symbols[key]}"/></svg>`;
}
function button(action:string,body:string,active?:boolean,attr='') {
  return `<button type="button" data-action="${action}" ${active===undefined?'':'aria-pressed="'+active+'"'} ${attr}>${body}</button>`;
}
function tabs() {
  return `<nav>${areas.map(([id,label])=>button('area:'+id,label,v.area===id)).join('')}
    <details><summary>${extra()?currentName():'其他界面'}</summary>
      <div class="other"><small>辅助示意图 · 不应用到游戏</small>
      ${more.map(([id,label])=>button('area:'+id,label,v.area===id)).join('')}</div>
    </details></nav>`;
}
function controls() {
  return `<div class="toolbar">
    <div aria-label="场景">${scenes.map((scene,i)=>button('scene:'+i,scene,v.scene===i)).join('')}</div>
    <div aria-label="画面状态">${states(v.area,v.scene).map((label,i)=>button('state:'+i,label,v.state===i)).join('')}</div>
  </div>`;
}
function stage() {
  const ref=compare?`<figure><figcaption>参考
    <select aria-label="参考方案">${choices().map(k=>`<option value="${k}" ${k===reference?'selected':''}>${title(k)}</option>`).join('')}</select></figcaption>
    <div class="host" data-preview="${reference}" inert></div></figure>`:'';
  return `<div class="views ${compare?'pair':''}">${ref}<figure>
    ${compare?`<figcaption>当前　${title(v.skin)}</figcaption>`:''}
    <div class="host" data-preview="${v.skin}" inert></div></figure></div>`;
}
function renderHosts(parent:HTMLElement) {
  for(const host of parent.querySelectorAll<HTMLElement>('[data-preview]'))
    paint(host,{...v,skin:host.dataset.preview as FieldSkin});
}
function swatches() {
  return skins.map(k=>button('skin:'+k,
    `<b>${k}</b><span>${names[k]}<small>${finishes[k]}</small></span>${!extra()&&applied===k?'<em>已应用</em>':''}`,
    v.skin===k,`class="swatch ${k}"`)).join('');
}
function actions() {
  if(extra()) return `<p>辅助示意图仅作对照，不会应用到游戏。</p>${button('area:all','返回实装全景')}`;
  return `<p>整套应用到游戏 HUD、通知与菜单。<br>保留 JK-05 生命条与游戏原字体。</p>
    ${v.skin==='base'?'':button('apply',icon('check')+(applied===v.skin?'已应用 · ':'应用到游戏 · ')+v.skin,
      undefined,'class="primary" '+(applied===v.skin?'disabled':''))}
    ${button('restore',icon('reset')+'恢复原界面',undefined,applied==='base'?'disabled':'')}
    <a href="./first-night.html?ui=${v.skin}" target="_blank" rel="noopener">第一夜临时试用 · ${v.skin==='base'?'原界面':v.skin} ${icon('open')}</a>`;
}
function compareButton(){return button('compare',icon('pair')+'并排对比',compare);}
function redraw(focus='') {
  root.innerHTML=`<header><div class="brand">${mark}<div>霜叶 <span>/</span> 北境界面试装<small>FROSTLEAF　·　FIELD EDITION　3.1</small></div></div>
    <div class="status">游戏当前　<strong>${title(applied)}</strong></div></header>
    ${tabs()}
    <div class="layout">
      <article>
        ${controls()}
        ${stage()}
        <div class="caption"><div><small>${extra()?'辅助示意图':'实装组件'}</small>${currentName()}　·　${title(v.skin)}</div>
          <div>${compareButton()}${button('expand',icon('expand')+'放大')}</div></div>
      </article>
      <aside>
        <div class="pick"><h2>${extra()?'辅助示意':'试装方案'} <small>${extra()?'仅供参考':'点选只预览'}</small></h2>
          ${swatches()}
          ${extra()?'':button('skin:base','查看原界面'+(applied==='base'?'　✓ 已应用':''),v.skin==='base')}
        </div>
        <div class="actions">${actions()}</div>
      </aside>
    </div>`;
  renderHosts(root);
  if(large.open) renderLarge(focus);
  else if(focus) root.querySelector<HTMLElement>('[data-action="'+focus+'"]')?.focus({preventScroll:true});
}
function renderLarge(focus='') {
  const old=large.querySelector<HTMLElement>('.pan');
  const x=old&&old.scrollWidth?(old.scrollLeft+old.clientWidth/2)/old.scrollWidth:.5;
  const y=old&&old.scrollHeight?(old.scrollTop+old.clientHeight/2)/old.scrollHeight:.5;
  large.innerHTML=`<div class="large-tools"><strong>${currentName()} · ${extra()?'辅助示意':'只读预览'}</strong>
    <div>${choices().map(k=>button('skin:'+k,k==='base'?'原版':k,v.skin===k)).join('')}${compareButton()}</div>
    <div>${button('minus','−')}${button('fit',Math.round(zoom*100)+'%')}${button('plus','＋')}
      ${button('close',icon('close'),undefined,'aria-label="退出放大"')}</div></div>
    ${controls()}<div class="pan"><div class="zoom" style="width:${100*zoom}%;height:${100*zoom}%">${stage()}</div></div>`;
  if(!large.open) large.showModal();
  renderHosts(large);
  const pan=large.querySelector<HTMLElement>('.pan')!;
  pan.scrollLeft=x*pan.scrollWidth-pan.clientWidth/2;
  pan.scrollTop=y*pan.scrollHeight-pan.clientHeight/2;
  if(focus) large.querySelector<HTMLElement>('[data-action="'+focus+'"]')?.focus({preventScroll:true});
}
function setArea(area:Area) {
  v.area=area;
  v.state=0;
  if(extra()&&v.skin==='base') v.skin='E';
  if(!choices().includes(reference)) reference='base';
  if(reference===v.skin || !choices().includes(reference)) reference=choices().find(k=>k!==v.skin)!;
}
function report(message:string) {
  notice.textContent=message;
  clearTimeout(timer);
  timer=window.setTimeout(()=>notice.textContent='',3500);
}
function act(action:string) {
  const [what,arg]=action.split(':');
  switch(what) {
    case 'area': {
      const area=[...areas,...more].find(([id])=>String(id)===arg)?.[0];
      if(area===undefined) return;
      setArea(area);break;
    }
    case 'skin': {
      const next=choices().find(k=>k===arg);
      if(!next) return;
      if(reference===next && compare) reference=v.skin;
      v.skin=next;break;
    }
    case 'scene':
      if(!scenes[Number(arg)]) return;
      v.scene=Number(arg);
      break;
    case 'state':if(!states(v.area,v.scene)[Number(arg)])return;v.state=Number(arg);break;
    case 'compare':
      compare=!compare;
      if(compare && reference===v.skin) reference=choices().find(k=>k!==v.skin)!;
      break;
    case 'expand':zoom=1;return renderLarge();
    case 'plus':zoom=Math.min(3,zoom+.25);return renderLarge(action);
    case 'minus':zoom=Math.max(1,zoom-.25);return renderLarge(action);
    case 'fit':zoom=1;return renderLarge(action);
    case 'close':large.close();large.replaceChildren();return;
    case 'restore':
    case 'apply': {
      if(extra()||large.open) return;
      const next=what==='restore'?'base':v.skin;
      if(next===applied) return;
      if(!applyFieldSkin(next)) return report('未能保存界面选择，请检查本机存储权限');
      applied=next;
      if(next==='base') {
        if(compare && reference==='base') reference=v.skin==='base'?'E':v.skin;
        v.skin='base';
      }
      report(next==='base'?'已恢复原界面':'已应用到游戏 · '+title(next));break;
    }
    default:return;
  }
  redraw(action);
}
document.addEventListener('click',event=>{
  const target=event.target as Element;
  const btn=target.closest<HTMLButtonElement>('button[data-action]');
  if(btn&&!btn.disabled) act(btn.dataset.action!);
  else if(!target.closest('details')) root.querySelector('details')?.removeAttribute('open');
});
document.addEventListener('change',event=>{
  const select=event.target as HTMLSelectElement;
  if(!select.matches('.views select'))return;
  const chosen=choices().find(k=>k===select.value);
  if(chosen){reference=chosen;redraw();}
});
document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.repeat||e.isComposing||(e.target as Element).closest('select'))return;
  const i=choices().indexOf(v.skin);
  const next=choices()[(i+choices().length+(e.code==='ArrowLeft'?-1:1))%choices().length];
  const action=({ArrowLeft:'skin:'+next,ArrowRight:'skin:'+next,KeyZ:large.open?'close':'expand',KeyP:'compare'} as Record<string,string>)[e.code];
  if(action){e.preventDefault();act(action);}
});
large.addEventListener('cancel',e=>{e.preventDefault();act('close');});
window.addEventListener('storage',()=>{
  const saved=readFieldSkin();
  if(saved!==applied){applied=saved;redraw();}
});
redraw();
