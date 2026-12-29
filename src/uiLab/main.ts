import './lab.css';
import { FIELD_PARTS, applyFieldParts, applyFieldSkin, readFieldPlan, fieldTrial,
  type FieldSkin, type FieldPart } from '../ui/field/theme';
import { labels, locate, project, targets, uniform } from './selection';
import { areas, more, names, finishes, scenes, skins, start, states, type Area } from './catalog';
import { paint } from './preview';

const root=document.querySelector<HTMLElement>('#lab')!;
const large=document.querySelector<HTMLDialogElement>('#large')!;
const notice=document.querySelector<HTMLElement>('#notice')!;
const v=start(location.search);
let applied=readFieldPlan();
let part:FieldPart|undefined, pending:FieldSkin|undefined;
let listing=false;
const scope=()=>part?[part]:targets(v.area,v.state);
const scopeName=()=>scope().length===1?labels[scope()[0]]:v.area==='all'?'上方六项':v.area==='left'?'左上两项':'右上三项';
const original=()=>uniform(FIELD_PARTS,applied)==='base';
const code=(skin?:FieldSkin)=>skin==='base'?'原版':skin??'混搭';
const explicit=skins.some(k=>new URLSearchParams(location.search).get('style')===k);
let previewing=original()||explicit;
function sync() {
  const saved=uniform(scope(),applied);
  if(!previewing) v.skin=saved??'base';
  if(extra()&&v.skin==='base') v.skin='E';
  if(!choices().includes(reference)||(compare&&reference===v.skin))
    reference=choices().find(k=>k!==v.skin)!;
}
function shownPlan(){
  if(!previewing&&!extra()) return applied;
  return project(applied,scope(),v.skin);
}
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

function summaryText() {
  const k=uniform(FIELD_PARTS,applied);
  return k?title(k):'混搭 · '+FIELD_PARTS.filter(p=>applied[p]!=='base').length+'/25';
}
function directory(){
  if(!listing) return '';
  return `<section class="directory"><div class="directory-head"><strong>我的搭配 · 25 项</strong>
    <span>点名称查看，点字母直接采纳该项</span>
    <a href="./first-night.html${fieldTrial(applied)}" target="_blank" rel="noopener">试玩搭配 ${icon('open')}</a>
    ${button('mine',icon('close'),undefined,'aria-label="关闭搭配清单"')}</div>
    <div class="rows">${FIELD_PARTS.map(p=>`<div class="part-row">
      ${button('part:'+p,labels[p])}
      ${skins.map(k=>button('adopt:'+p+':'+k,k,applied[p]===k,`aria-label="${labels[p]}采纳${k}${names[k]}"`)).join('')}
      ${button('reset:'+p,'原版',applied[p]==='base',`aria-label="${labels[p]}恢复原版"`)}
    </div>`).join('')}</div></section>`;
}
function scopeButtons() {
  const group=targets(v.area,v.state);
  if(group.length<2) return '';
  return `<div class="scopes">${button('scope:group',v.area==='all'?'上方六项':'整个区域',!part)}
    ${group.map(p=>button('scope:'+p,labels[p]+' <b>'+code(applied[p])+'</b>',part===p)).join('')}</div>`;
}
function previewName(){
  if(extra()) return '示意 · '+title(v.skin);
  return previewing?'预览 · '+title(v.skin):'已采纳 · '+code(uniform(scope(),applied));
}
function tabs() {
  return `<nav>${areas.map(([id,label])=>button('area:'+id,label,v.area===id)).join('')}
    <details><summary>${extra()?currentName():'其他界面'}</summary>
      <div class="other"><small>辅助示意 · 可按部件采纳</small>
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
    ${compare?`<figcaption>当前　${previewName()}</figcaption>`:''}
    <div class="host" data-preview="current" inert></div></figure></div>`;
}

function renderHosts(parent:HTMLElement) {
  for(const host of parent.querySelectorAll<HTMLElement>('[data-preview]')) {
    if(host.dataset.preview==='current') paint(host,v,shownPlan());
    else paint(host,{...v,skin:reference},project(applied,scope(),reference));
  }
}
function swatches(){
  const saved=uniform(scope(),applied);
  return skins.map(k=>`<div class="option">${button('skin:'+k,
    `<b>${k}</b><span>${names[k]}<small>${finishes[k]}</small></span>`,
    v.skin===k,`class="swatch ${k}" aria-label="预览${names[k]}"`)}
    ${button('adopt:'+k,saved===k?'✓ 已采纳':'采纳',saved===k,`class="adopt" aria-label="${scopeName()}采纳${k}${names[k]}"`)}
  </div>`).join('');
}
function actions(){
  const hint=v.area===12?'仅死亡原因牌，准星与血条不变。':v.area===14?'仅任务或存档详情，物品页不变。':
    v.area===10?'获得和消耗共用收支栏。':extra()?'示意图供参考，采纳作用于对应游戏部件。':'场景和状态仅供预览。';
  return `<p>${hint}</p>
    <a href="./first-night.html${fieldTrial(shownPlan())}" target="_blank" rel="noopener">临时试玩当前预览 ${icon('open')}</a>
    ${pending?`<div class="confirm"><strong>${pending==='base'?'恢复全部原界面':'全部改用 '+title(pending)}？</strong>
      <p>将覆盖 25 项搭配</p>${button('cancel','取消')}${button('confirm','确认全部')}</div>`:
      `<div class="bulk">${v.skin!=='base'?button('apply','整套应用 '+v.skin):''}${button('restore','整套恢复',undefined,original()?'disabled':'')}</div>`}`;
}
function compareButton(){return button('compare',icon('pair')+'并排对比',compare);}
function redraw(focus='') {
  const y=root.querySelector<HTMLElement>('.rows')?.scrollTop??0;
  root.innerHTML=`<header><div class="brand">${mark}<div>霜叶 <span>/</span> 北境界面试装<small>FROSTLEAF　·　FIELD EDITION　3.1</small></div></div>
    ${button('mine','我的搭配 <strong>'+summaryText()+'</strong>',listing,'class="status"')}</header>
    ${directory()}${tabs()}
    <div class="layout">
      <article>
        ${controls()}
        ${stage()}
        ${scopeButtons()}
        <div class="caption"><div><small>${extra()?'辅助示意图':'实装组件'}</small>${scopeName()}　·　${previewName()}</div>
          <div>${compareButton()}${button('expand',icon('expand')+'放大')}</div></div>
      </article>
      <aside>
        <h2>${scopeName()} <small>当前 · ${code(uniform(scope(),applied))}</small></h2>
        <div class="pick">${swatches()}</div>
        <div class="local">${extra()?'':button('skin:base','预览原版',v.skin==='base'&&previewing)}
          ${button('reset','恢复'+scopeName(),undefined,uniform(scope(),applied)==='base'?'disabled':'')}</div>
        <div class="actions">${actions()}</div>
      </aside>
    </div>`;
  const rows=root.querySelector<HTMLElement>('.rows');
  if(rows) rows.scrollTop=y;
  renderHosts(root);
  if(large.open) renderLarge(focus);
  else if(focus) root.querySelector<HTMLElement>('[data-action="'+focus+'"]')?.focus({preventScroll:true});
}
function renderLarge(focus='') {
  const old=large.querySelector<HTMLElement>('.pan');
  const x=old&&old.scrollWidth?(old.scrollLeft+old.clientWidth/2)/old.scrollWidth:.5;
  const y=old&&old.scrollHeight?(old.scrollTop+old.clientHeight/2)/old.scrollHeight:.5;
  large.innerHTML=`<div class="large-tools"><strong>${currentName()} · ${extra()?'辅助示意':'只读预览'}</strong>
    <div>${choices().map(k=>button('skin:'+k,k==='base'?'原版':k,v.skin===k&&(previewing||extra()||!!uniform(scope(),applied)))).join('')}${compareButton()}</div>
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
  part=undefined;
  listing=false;
  previewing=original();
  sync();
}

function report(message:string){
  notice.textContent=message;
  clearTimeout(timer);
  timer=window.setTimeout(()=>notice.textContent='',3500);
}
function save(next:FieldSkin, parts?:readonly FieldPart[]) {
  const ok=parts?applyFieldParts(parts,next):applyFieldSkin(next);
  if(!ok) return report('未能保存界面选择，请检查本机存储权限');
  applied=readFieldPlan();
  previewing=false;
  sync();
  const where=parts?(parts.length===1?labels[parts[0]]:scopeName()):'全部 25 项';
  report(where+(next==='base'?'已恢复原版':'已采纳 '+title(next)));
}
function act(action:string) {
  const [what,arg,variant]=action.split(':');
  const target=FIELD_PARTS.find(p=>p===arg);
  const confirmed=pending;
  pending=undefined;
  switch(what) {
    case 'mine': {
      const open=!listing;
      if(open){setArea('all');previewing=false;sync();compare=false;}
      listing=open;break;
    }
    case 'part': {
      if(!target)return;
      const dest=locate(target);
      setArea(dest.area);
      v.state=dest.state;
      if(typeof dest.area!=='number')part=target;
      sync();break;
    }
    case 'scope':
      if(arg!=='group'&&(!target||!targets(v.area,v.state).includes(target)))return;
      part=target;
      previewing=false;sync();break;
    case 'adopt':
    case 'reset': {
      if(large.open)return;
      const single=what==='reset'?arg!==undefined:variant!==undefined;
      if(single&&(!target||!listing))return;
      const k=what==='reset'?'base':skins.find(k=>k===(variant??arg));
      if(!k)return;
      save(k,single&&target?[target]:scope());
      break;
    }
    case 'apply':
    case 'restore':
      if(large.open)return;
      pending=what==='restore'?'base':v.skin;
      break;
    case 'confirm':if(confirmed&&!large.open)save(confirmed);break;
    case 'cancel':break;
    case 'area': {
      const area=[...areas,...more].find(([id])=>String(id)===arg)?.[0];
      if(area===undefined) return;
      setArea(area);break;
    }
    case 'skin': {
      const next=choices().find(k=>k===arg);
      if(!next) return;
      if(reference===next && compare) reference=v.skin;
      previewing=true;v.skin=next;break;
    }
    case 'scene':
      if(!scenes[Number(arg)]) return;
      v.scene=Number(arg);
      break;
    case 'state':if(!states(v.area,v.scene)[Number(arg)])return;v.state=Number(arg);
      if(extra()){previewing=false;sync();}
      break;
    case 'compare':
      compare=!compare;
      if(compare && reference===v.skin) reference=choices().find(k=>k!==v.skin)!;
      break;
    case 'expand':zoom=1;return renderLarge();
    case 'plus':zoom=Math.min(3,zoom+.25);return renderLarge(action);
    case 'minus':zoom=Math.max(1,zoom-.25);return renderLarge(action);
    case 'fit':zoom=1;return renderLarge(action);
    case 'close':large.close();large.replaceChildren();return;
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
  const saved=readFieldPlan();
  if(FIELD_PARTS.some(p=>saved[p]!==applied[p])) {
    applied=saved;pending=undefined;sync();redraw();
  }
});
sync();
redraw();
