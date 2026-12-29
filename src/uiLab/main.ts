import './lab.css';
import { adopt, applyAll, catalog, cropFor, family, fonts, groups, hudIds, num, restore, same,
  scenes, storageKey, styles, summary, fontNames, type Choice, type Picks } from './catalog';
import { preview, type Sample } from './preview';

const root = document.querySelector<HTMLElement>('#lab')!;
const dialog = document.querySelector<HTMLDialogElement>('#sheet')!;
const notice = document.querySelector<HTMLElement>('#notice')!;
const paths:Record<string,string> = {
  compare:'M3 5h7v14H3zM14 5h7v14h-7z',hud:'M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5M8 12h8m-4-4v8',
  expand:'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',check:'m4 12 5 5L20 6',
  list:'M7 5h13M7 12h13M7 19h13M3 5h.5M3 12h.5M3 19h.5', close:'M5 5l14 14M19 5 5 19',
  left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',copy:'M9 9h11v12H9zM5 15H3V3h11v2',
  save:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',pin:'M7 4h10l-1 6 3 4H5l3-4zM12 14v7',
};
const icon=(id:string)=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
const logo = `<svg class="mark" viewBox="0 0 56 46" aria-hidden="true" fill="currentColor">
  <path d="M0 40 19 9l6 11L36 1l20 39-20-24-4 6 6 12-12-8-7 11-2-14z"/>
  <path d="m1 44 31-6 20 4zM4 6l6-2-2 6z" opacity=".6"/></svg>`;
const cmd = (action:string,label:string,active?:boolean,extra='')=>
  `<button data-do="${action}" ${active===undefined?'':'aria-pressed="'+active+'"'} ${extra}>${label}</button>`;
const label = (c:Choice)=>styles[c.style].slice(0,2).join('  ')+' · '+fonts[c.font][1];
const current = ():Choice=>({style:s.style,font:s.font});
const count = ()=>Object.keys(collection.picks).length;
let memoryOnly = false;
const collection = restore((()=>{
  try { return localStorage.getItem(storageKey); } catch { memoryOnly=true; return null; }
})());
const s:Sample={id:1,state:0,scene:3,style:0,font:collection.font,...collection.picks[1]};
let mode:'single'|'compare'|'hud'='single', crop=true;
let hudScene=0;
let hudStyle:number|null=null;
const hudTitle=()=>hudStyle===null?'我的搭配':'整套预览 · '+label({style:hudStyle,font:s.font});
const activeScene=()=>mode==='hud'?hudScene:s.scene;
const canCrop=()=>mode!=='hud' && !!cropFor(s.id,s.state);
const stageTitle=()=>mode==='hud'?hudTitle()+' · '+scenes[hudScene]:
  [catalog[s.id-1].name,catalog[s.id-1].states[s.state],scenes[s.scene],mode==='compare'?'双图对比':label(s)].join(' · ');
let reference:Choice={style:(s.style+1)%5,font:s.font}, pinned=false;
let toastTimer=0, zoom=1;
let undo:Picks|undefined;
function say(message:string) {
  (dialog.open?dialog:document.body).append(notice);
  notice.textContent=message;
  clearTimeout(toastTimer);
  toastTimer=window.setTimeout(()=>notice.textContent='',3000);
}
function persist() {
  collection.font=s.font;
  try { localStorage.setItem(storageKey,JSON.stringify(collection)); memoryOnly=false; }
  catch { memoryOnly=true; say('本次选择仅在当前页有效，请导出清单'); }
}
function nav() {
  return groups.map((g,i)=>`<section><h3>${g}</h3>${catalog.filter(x=>x.group===i).map(({id,name})=>{
    const c=collection.picks[id];
    return cmd('go:'+id,`<small>${num(id)}</small><span>${name}</span>${c?'<b title="'+label(c)+'">'+styles[c.style][0]+'</b>':''}`,mode!=='hud'&&id===s.id);
  }).join('')}</section>`).join('');
}
function frames(prefix:string) {
  const frame=(item:Sample,suffix:string,mix?:Picks)=>`<div class="canvas">${preview(item,prefix+suffix,crop,mix)}</div>`;
  if(mode==='compare') return `<div class="pair">
    <figure><figcaption>${icon('pin')} 参考　${label(reference)}</figcaption>${frame({...s,...reference},'Left')}</figure>
    <figure><figcaption>当前　${label(s)}</figcaption>${frame(s,'Right')}</figure></div>`;
  if(mode!=='hud') return frame(s,'Main');
  // An empty mix uses the preview style and font as the fallback for all six layers.
  return frame({...s,scene:hudScene,style:hudStyle??s.style},'Main',hudStyle===null?collection.picks:{});
}
function hudOptions() {
  return `<div class="hud-options" role="group" aria-label="临时预览整套 HUD">
    ${cmd('mix:mine','我的搭配',hudStyle===null)}
    ${styles.map(([code,name,,tint],i)=>cmd('mix:'+i,`<b style="color:${tint}">${code}</b>${name}`,hudStyle===i)).join('')}
  </div>`;
}
function strip() {
  return styles.map(([code,name,desc,tint],style)=>{
    const c=collection.picks[s.id];
    const badge=c?.style===style ? `<i>${icon('check')}${fonts[c.font][1]}</i>`:'';
    return cmd('style:'+style,`<span class="mini">${preview({...s,style},'Card'+code,true)}${badge}</span>
      <span class="legend"><b>${code}</b>${name}</span>`,s.style===style,`style="--tint:${tint}" title="${name} · ${desc}"`);
  }).join('');
}
function inspector() {
  if(mode==='hud') return `<section class="mix"><h2>${hudStyle===null?'我的搭配':styles[hudStyle][1]}</h2>
    <p>${hudStyle===null?'点击部件，单独选样与采纳。':'临时预览 · 不改变已采纳方案'}</p>
    ${hudIds.map(id=>{
      const saved=hudStyle===null?collection.picks[id]:undefined;
      const shown=saved??{style:hudStyle??s.style,font:s.font};
      return cmd('go:'+id,`${num(id)}　${catalog[id-1].name}<small>${saved?'已选':'预览'} · ${label(shown)}</small>`);
    }).join('')}</section><div class="tools">${cmd('hud','返回单类选样')}${cmd('summary','查看清单')}</div>`;
  const c=collection.picks[s.id], style=styles[s.style];
  return `<section class="details"><div class="eyebrow">DESIGN　/　${num(s.id)}</div>
    <h2><b style="color:${style[3]}">${style[0]}</b> ${style[1]}</h2><p>${style[2]}</p>
    <div class="type-title">中文字体 <small>TYPE</small></div>
    <div class="fonts">${fonts.map(([,name],i)=>cmd('font:'+i,
      `<span style="font-family:${family(i).replaceAll('"','&quot;')}">霜叶 · 北境</span><small>${name}</small>`,s.font===i,`title="${fontNames[i]}"`)).join('')}</div>
    <div class="decision"><p>本类已选　${c?label(c):'—'}</p>
      ${cmd('adopt',same(c,s)?'取消本类采纳':icon('check')+(c?'更新本类选择':'采纳本类')+' · '+num(s.id),undefined,'class="primary"')}
      ${cmd('all','整套套用 · 16 类')}
      ${undo?cmd('undo','撤销整套套用'):''}
    </div></section>
    <section class="record"><div>已采纳 <strong>${count()}</strong> / 16</div>
    <progress value="${count()}" max="16" aria-label="已采纳"></progress>
    <p>${memoryOnly?'仅当前页有效，请导出':'保存在本机，仅供选样'} · 不改变游戏</p>
    ${cmd('summary',icon('list')+'查看与导出清单')}</section>`;
}
function stateButtons() {
  return mode==='hud'?'':catalog[s.id-1].states.map((name,i)=>
    cmd('state:'+i,name,s.state===i,`title="按 ${i+1} · ${name}"`)).join('');
}
function draw(focus?:string) {
  const entry=catalog[s.id-1], hud=mode==='hud';
  root.innerHTML=`<header class="mast"><div class="brand">${logo}<div>霜叶 <span>/</span> 北境界面选样台<small>FROSTLEAF　·　FIELD STUDIES　 /　3.1</small></div></div>
    <div class="tools">${cmd('guide','选样说明')}${cmd('summary',icon('list')+'清单　'+count()+'/16')}</div></header>
    <main><nav aria-label="界面目录">${nav()}</nav>
    <article>
      <div class="heading"><div class="topic">${cmd('menu',icon('list'),undefined,'aria-label="界面目录" class="menu"')}
      <div>${hud?'<h1>组合 HUD</h1><p>04–09 · 已采纳部件与临时搭配</p>':`<h1><small>${num(s.id)}</small> ${entry.name}</h1><p>${entry.note}</p>`}</div></div>
      <div class="states">${stateButtons()}</div></div>
      <div class="toolbar">
      <div class="scenes">${scenes.slice(0,hud?3:4).map((name,i)=>cmd('scene:'+i,name,i===activeScene())).join('')}</div>
      <div class="modes">${canCrop()?cmd('crop',crop?'看全屏':'看局部'):''}
      ${hud?'':cmd('compare',icon('compare')+'对比',mode==='compare')}${cmd('hud',icon('hud')+(hud?'退出组合':'组合 HUD'),hud)}
      ${cmd('zoom',icon('expand'),undefined,'aria-label="放大查看" title="放大查看 Z"')}</div></div>
      <div class="stage">${frames('Stage')}</div>
      <div class="caption">${hud?hudTitle()+(hudStyle===null?' · 空缺沿用 '+label(s):' · 仅预览')
      :mode==='compare'?cmd('pin',icon('pin')+' 把当前设为参考')+'<span>缩略图切换当前方案</span>'
      :`<span>${label(s)}</span><span>${canCrop()&&crop?'局部细看':'1280 × 720'}　/　${scenes[s.scene]}</span>`}</div>
      ${hud?hudOptions():`<div class="strip">${strip()}</div>
      <div class="shortcuts">↑ ↓ 切换界面　　← → 切换设计　　1–${entry.states.length} 状态　　Z 放大　　C 对比</div>`}
    </article>
    <aside>${inspector()}</aside></main>`;
  if(focus) root.querySelector<HTMLElement>('[data-do="'+focus+'"]')?.focus({preventScroll:true});
}
function openSheet(kind:string,content:string) {
  dialog.dataset.kind=kind;
  dialog.innerHTML=`<div class="sheet-top"><strong>${stageTitle()}</strong>
    ${cmd('close',icon('close'),undefined,'aria-label="关闭"')}</div>${content}`;
  if(!dialog.open) dialog.showModal();
}
function zoomSheet() {
  const old = dialog.querySelector<HTMLElement>('.pan');
  const center = old && old.scrollWidth && old.scrollHeight
    ? [(old.scrollLeft+old.clientWidth/2)/old.scrollWidth,(old.scrollTop+old.clientHeight/2)/old.scrollHeight]
    : [.5,.5];
  const versions=mode==='hud'?'':`${cmd('prev',icon('left'),undefined,'aria-label="上一版"')}
    ${styles.map(([code],i)=>cmd('style:'+i,code,i===s.style)).join('')}
    ${cmd('next',icon('right'),undefined,'aria-label="下一版"')}`;
  openSheet('zoom',`<div class="zoom-tools">${versions}
    ${cmd('minus','−')}${cmd('fit',Math.round(zoom*100)+'%')}${cmd('plus','＋')}
    ${canCrop()?cmd('crop',crop?'看全屏':'看局部'):''}${stateButtons()}</div>
    <div class="pan"><div class="stage" style="width:${zoom*100}%;height:${zoom*100}%">${frames('Large')}</div></div>`);
  const pan=dialog.querySelector<HTMLElement>('.pan')!;
  pan.scrollLeft=center[0]*pan.scrollWidth-pan.clientWidth/2;
  pan.scrollTop=center[1]*pan.scrollHeight-pan.clientHeight/2;
}
function closeSheet() { dialog.close(); dialog.replaceChildren(); }
function go(id:number) {
  s.id=(id+15)%16+1; s.state=0;
  s.scene=s.id===1?3:0;
  const saved=collection.picks[s.id];
  s.font=saved?.font??collection.font;
  if(saved) s.style=saved.style;
  mode='single'; pinned=false;
}
function changeStyle(n:number) {
  s.style=(n+5)%5;
}
function exportList() {
  const rows=catalog.map(({id,name})=>{
    const c=collection.picks[id];
    return {id,name,selection:c?{style:styles[c.style][0],title:styles[c.style][1],font:fonts[c.font][0],typeface:fontNames[c.font]}:null};
  });
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:'3.1',rows},null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url; link.download='frostleaf-ui-3.1.json'; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function copy() {
  try { await navigator.clipboard.writeText(summary(collection.picks)); say('已复制选样清单'); }
  catch { dialog.querySelector('textarea')?.select(); say('已选中文本，请按 Ctrl+C 复制'); }
}
function action(value:string) {
  const [cmdName,arg]=value.split(':'), n=Number(arg);
  const enlarged=dialog.open && dialog.dataset.kind==='zoom';
  if(mode==='hud' && ['adopt','all','confirm','compare','state','style','font','prev','next','crop'].includes(cmdName)) return;
  switch(cmdName) {
    case 'menu':return openSheet('menu','<nav>'+nav()+'</nav>');
    case 'close':return closeSheet();
    case 'guide':return openSheet('guide',`<h2>类型与场景说明</h2>
      <p>16 类界面 · 80 款设计 · 350 个状态画面</p>
      <div class="directory">${catalog.map(({id,name,note,states})=>cmd('go:'+id,
        `<strong>${num(id)}　${name}</strong><span>${note}</span><small>${states.join(' / ')}</small>`)).join('')}</div>
      <h2>五套北境设计</h2>${styles.map(([code,name,desc])=>`<p>${code}　${name}　·　${desc}</p>`).join('')}
      <p>先选界面，再挑设计和字体。每类可独立采纳，切换预览不会覆盖已采纳内容。</p>
      <p>${fontNames.join('　/　')}</p>
      <p>对比时固定参考图，采纳仅针对当前方案。组合 HUD 仅供预览，优先使用已采纳版本，其余用当前设计和字体补齐。</p>
      <p>左下生命条保留 JK-05 实装基准。选样只生成清单，不会改动游戏。</p>`);
    case 'summary':return openSheet('summary',`<h2>采纳清单　${count()} / 16</h2><textarea aria-label="采纳清单" readonly>${summary(collection.picks)}</textarea>
      <div class="tools">${cmd('copy',icon('copy')+'复制清单')}${cmd('export',icon('save')+'导出 JSON')}</div>`);
    case 'copy':void copy();return;
    case 'export':return exportList();
    case 'all':return openSheet('all',`<h2>套用到全部 16 类？</h2><p>${label(s)} 将替换所有已选设计和字体。</p><div class="tools">${cmd('close','返回')}${cmd('confirm','确认套用',undefined,'class="primary"')}</div>`);
    case 'confirm':undo=collection.picks; collection.picks=applyAll(current());closeSheet();persist();break;
    case 'undo':if(undo) collection.picks=undo;undo=undefined;persist();break;
    case 'adopt':undo=undefined;adopt(collection.picks,s.id,current());persist();break;
    case 'go':if(dialog.open) closeSheet();go(n);break;
    case 'state':
      if(!catalog[s.id-1].states[n]) return;
      s.state=n;
      if(s.id===10 && n===4) crop=true;
      break;
    case 'scene':if(mode==='hud') hudScene=n;else s.scene=n;break;
    case 'style':changeStyle(n);break;
    case 'font':s.font=n;persist();break;
    case 'prev':changeStyle(s.style-1);break;
    case 'next':changeStyle(s.style+1);break;
    case 'crop':crop=!crop;break;
    case 'compare':
      if(!pinned) reference={...current(),style:(s.style+1)%5};
      mode=mode==='compare'?'single':'compare';break;
    case 'pin':reference=current();pinned=true;break;
    case 'mix':
      if(mode!=='hud'||(arg!=='mine'&&!styles[n])) return;
      hudStyle=arg==='mine'?null:n;break;
    case 'hud':
      hudStyle=null;
      hudScene=s.scene===3?0:s.scene;
      mode=mode==='hud'?'single':'hud';break;
    case 'zoom':zoom=1;return zoomSheet();
    case 'minus':zoom=Math.max(1,zoom-.25);return zoomSheet();
    case 'plus':zoom=Math.min(3,zoom+.25);return zoomSheet();
    case 'fit':zoom=1;return zoomSheet();
    default:return;
  }
  draw(dialog.open?undefined:value);
  if(enlarged) zoomSheet();
}
document.addEventListener('click',e=>{
  const btn=(e.target as Element).closest<HTMLButtonElement>('[data-do]');
  if(btn) action(btn.dataset.do!);
});
dialog.addEventListener('cancel',e=>{ e.preventDefault();closeSheet(); });
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing) return;
  if(dialog.open&&dialog.dataset.kind!=='zoom') return;
  const shortcut:Record<string,string>={ArrowLeft:'prev',ArrowRight:'next',KeyC:'compare',KeyZ:dialog.open?'close':'zoom',
    ArrowUp:'go:'+(s.id-1),ArrowDown:'go:'+(s.id+1)};
  const digit=/^Digit[1-9]$/.test(e.code)?Number(e.code.slice(-1)):0;
  const key=digit && digit<=catalog[s.id-1].states.length?'state:'+(digit-1):shortcut[e.code];
  if(!key || (dialog.open && key.startsWith('go:'))) return;
  e.preventDefault();if(!e.repeat) action(key);
});
// Resolve only canonical values from the catalog. Links never invoke a saving action.
function openPreview(search:string) {
  const params=new URLSearchParams(search);
  const one=(key:string)=>params.getAll(key).length===1 ? params.get(key) : null;
  const type=one('type'), state=one('state'), style=one('style'), font=one('font');
  const entry=catalog.find(c=>String(c.id)===type);
  if(entry) go(entry.id);
  const i=catalog[s.id-1].states.findIndex((_,n)=>String(n)===state);
  const j=styles.findIndex(([code])=>code===style);
  const k=fonts.findIndex((_,n)=>String(n)===font);
  if(i>=0) s.state=i;
  const hud=one('mode')==='hud';
  if(j>=0 && !hud) s.style=j;
  if(k>=0) s.font=k;
  if(hud) { mode='hud'; hudStyle=j>=0?j:null; }
}
if(globalThis.location?.search) openPreview(globalThis.location.search);
draw();
