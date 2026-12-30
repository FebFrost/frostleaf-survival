import { keyLabel, settings } from '../engine/settings';
import { glyph, supplyArt } from './bagIcons';
import { bagDrag } from './bagDrag';
import { bagMenu, type MenuChoice } from './bagMenu';
import { recordKey } from './bagRecords';
import './bag.css';

const groups = { all:'全部', weapon:'武器', armor:'防具', supply:'补给', ammo:'弹药', material:'材料' };
const categories = Object.keys(groups) as (keyof typeof groups)[];
const tabs = { bag:'背包与护甲', quests:'任务日志', saves:'存档' };
type Tab = keyof typeof tabs;
const columns = 5;

const positions = [1,2,3,4] as const;
type Position = typeof positions[number];
export interface BagAction { label:string; run:()=>void; disabled?:boolean }
export interface BagItem {
  id:string; name:string; group:Exclude<keyof typeof groups,'all'>; count:number;
  image?:string; description:string; badge?:string; actions?:BagAction[];
  onRead?:()=>void;
  equip?:(slot:Position)=>boolean;
}
export interface BagModel {
  items:(BagItem|null)[];
  stats:{icon:string; value:string}[];
  portrait:string;
  status?:string;
  gear?:{
    slots:(BagItem|null)[]; held:Position|null;
    clear:(slot:Position)=>boolean;
    swap:(from:Position,to:Position)=>boolean;
  };
  defaultTab?:Tab;
  pages?:{
    questUnread?:boolean;
    quests:()=>string; saves:()=>string;
    onClick:(button:HTMLButtonElement)=>void;
    onTab?:(tab:Tab)=>void;
  };
}

const text = (s:string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const key = (name:string) => '<kbd>'+text(name)+'</kbd>';

export function bagPanel(tab:Tab, stats:BagModel['stats'], body:string, questUnread=false) {
  return `<div class="modal-box" data-page="${tab}">
      <div class="modal-header">
        <div class="modal-tabs">${(Object.keys(tabs) as Tab[]).map((id,i)=>
          `<button class="tab-btn ${id===tab?'active':''}" data-tab="${id}"${id==='quests'&&questUnread?' data-quest-unread aria-description="有新任务"':''}>${key('F'+(i+2))}${tabs[id]}</button>`).join('')}</div>
        <div class="bag-stats">${stats.map(s=>glyph(s.icon)+text(s.value)).join('')}</div>
        <button class="modal-close" id="btn-modal-close" aria-label="Tab 返回游戏" aria-keyshortcuts="Tab">
          ${key('TAB')}<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3">
            <path d="M9 5 3 11l6 6M4 11h11a5 5 0 0 1 5 5v3"/>
          </svg>返回
        </button>
      </div>
      <div class="modal-body">${body}</div>
    </div>`;
}

export function mountBag(root:HTMLElement, read:()=>BagModel, close:()=>void) {
  const shell = document.createElement('div');
  shell.className = 'modal-backdrop bag-shell';
  shell.tabIndex = -1;
  shell.setAttribute('role','dialog');
  shell.setAttribute('aria-label','随身物资与记录');
  root.replaceChildren(shell);
  let model = read();
  let tab = model.defaultTab ?? 'bag';
  let category = 0, slot = 0;
  // Opening a page previews its first item. Only an explicit selection arms a mouse swap.
  let choosing = false;
  const visible = () => category ? model.items.filter(x=>x?.group===categories[category]) : model.items;
  const size = () => Math.max(20, Math.ceil(visible().length/columns)*columns);
  const actionKeys = ['Digit1','Digit2','Digit3','Digit4'] as const;
  const menu=bagMenu(shell);
  const drag = model.gear && bagDrag(shell,button=>{
    const gear = model.gear;
    if (!gear || tab !== 'bag') return null;
    const from = positions[Number(button.dataset.gear)-1];
    const item = from ? gear.slots[from-1] : visible()[Number(button.dataset.slot)];
    if (!item?.equip) return null;
    return {
      bound: gear.slots.indexOf(item)+1,
      drop(to) {
        const dest = positions[to-1];
        if (!dest || !root.contains(shell) || model.gear !== gear) return;
        if (!from) return useGear(dest,item);
        // Reordering must not fire the equip action, acknowledge loot or switch hands.
        gear.swap(from,dest);
        choosing = false;
        refresh();
      },
    };
  });

  function rail(item:BagItem|null|undefined) {
    const gear = model.gear;
    if (!gear) return '';
    const source = choosing && item?.equip ? item : null;
    return `<aside class="bag-gear" aria-label="武器槽">${positions.map((pos,i)=>{
      const bound = gear.slots[i], active = pos === gear.held;
      const label = source && source !== bound
        ? (bound ? (gear.slots.includes(source)?'交换':'替换')+bound.name : '装备'+source.name)
        : bound ? '持用'+bound.name : '空槽';
      const hotkey = keyLabel(actionKeys[i]);
      const rebound = hotkey !== String(pos);
      const shortcut = rebound ? ' · '+text(hotkey) : '';
      return `<button class="bag-cell ${bound?'filled':''}" data-gear="${pos}" aria-pressed="${active}"
        aria-label="${pos} 号槽 · ${text(label)}${shortcut}" title="${text(label)} · ${pos}${shortcut}" ${!source&&!bound?'disabled':''}>
        ${bound?.image??''}${bound?.id==='grenade'?'<b>×'+bound.count+'</b>':''}
        <kbd>${pos}${rebound?`<span${hotkey.length>1?' class="long-key"':''}>${shortcut}</span>`:''}</kbd><i></i>
      </button>`;
    }).join('')}</aside>`;
  }

  function details(item:BagItem | null | undefined) {
    if (!item) return '';
    const bound = item.equip && model.gear?.slots.includes(item);
    return `<section class="detail-card bag-info" aria-live="polite">
      <div><strong>${text(item.name)}</strong><b>×${item.count}</b></div>
      <p>${text(item.description)}</p>
      <div class="bag-actions">${(item.actions??[]).map((a,i)=>
        `<button class="tac-btn" data-act="${i}" ${a.disabled?'disabled':''}>${key(keyLabel(actionKeys[i]))}${text(a.label)}</button>`
      ).join('')}${bound?'<button class="tac-btn" data-release="true">'+key('Del')+'卸下</button>':''}</div>
    </section>`;
  }

  function inventory() {
    const list = visible();
    const item = list[slot];
    return `<section class="bag-layout${model.gear?' with-gear':''}">
      <div class="bag-rack">
        <nav aria-label="分类">${categories.map((id,i)=>{
          const unread = id !== 'all' && model.items.some(x => x?.group === id && x.onRead);
          return `<button data-group="${id}" aria-label="${groups[id]}" aria-pressed="${category===i}"${unread?' data-unread aria-description="有新物品"':''}>
            ${category===i?'<span>'+groups[id]+'</span>':''}${glyph(id)}</button>`;
        }).join('')}</nav>
        <div class="bag-grid">${Array.from({length:size()},(_,i)=>{
          const x = list[i];
          const gear = model.gear;
          const held = gear?.held && gear.slots[gear.held-1] === x ? gear.held : null;
          const badge = held ? `<em class="bag-held"><span>持用 </span>${held}</em>`
            : x?.badge ? '<em>'+text(x.badge)+'</em>' : '';
          return `<button class="bag-cell ${x?'filled':''}${x?.onRead?' unread':''}" data-slot="${i}" aria-pressed="${i===slot}" aria-label="${x?text(x.name)+' ×'+x.count:'空格'}${x?.onRead?'，新获得':''}"${held?` aria-description="正在持用，${held} 号槽"`:''}${x?.equip?' data-draggable':''}>
            ${x ? (x.image || supplyArt(x.id)) + badge+'<b>×'+x.count+'</b>' : ''}
            <i></i></button>`;
        }).join('')}</div>
      </div>
      <aside class="bag-side">
        <div class="bag-hero">${model.portrait}</div>
        <div class="bag-state"><strong>霜叶</strong>${text(model.status??'')}</div>
        ${details(item)}
      </aside>
      ${rail(item)}
    </section>
    <footer>${key(keyLabel('KeyQ'))}${key(keyLabel('KeyE'))} 分类<span class="bag-arrows">　 ${key('← ↑ ↓ →')} 选择</span>
    ${item?.equip ? '　 '+(choosing?'<span class="bag-mouse">点右槽或</span>':'')+'按'+actionKeys.map(k=>key(keyLabel(k))).join('')+'装备'
      : item?.actions?.[0]&&!item.actions[0].disabled?'　 '+key('Enter')+' '+text(item.actions[0].label):''}
    </footer>`;
  }

  function draw(reset=false) {
    menu.dismiss();
    drag?.cancel();
    if (!root.contains(shell)) return;
    const scroller = tab==='bag'?'.bag-grid':'.modal-body';
    const y = reset ? 0 : shell.querySelector(scroller)?.scrollTop ?? 0;
    shell.innerHTML = bagPanel(tab, model.stats, tab==='bag' ? inventory() : model.pages?.[tab]() ?? '', model.pages?.questUnread);
    const pane = shell.querySelector<HTMLElement>(scroller)!;
    pane.scrollTop = y;
    const cell = pane.querySelector<HTMLElement>('[aria-pressed=true]');
    if (cell) {
      const margin = cell.offsetWidth*.1;
      const delta = cell.getBoundingClientRect().top - pane.getBoundingClientRect().top;
      if (delta < margin) pane.scrollTop += delta-margin;
      else if (delta+cell.offsetHeight+margin>pane.clientHeight)
        pane.scrollTop += delta+cell.offsetHeight+margin-pane.clientHeight;
    }
    if (tab==='bag' && size()>20) {
      const updateScroll = () => {
        const range = pane.scrollHeight-pane.clientHeight;
        const rack = pane.parentElement!;
        rack.style.setProperty('--thumb-y',100*pane.scrollTop/(range||1)+'%');
        rack.style.setProperty('--thumb-height',100*pane.clientHeight/pane.scrollHeight+'%');
      };
      pane.onscroll = updateScroll;
      updateScroll();
    }
    const initial=shell.querySelector<HTMLElement>('[data-save-focus]')??shell.querySelector<HTMLElement>('[data-quest-focus]');
    if(initial)initial.focus();
    else shell.focus({preventScroll:true});
  }

  function page(next:Tab) {
    choosing = false;
    tab = next;
    model.pages?.onTab?.(tab);
    model=read();
    draw(true);
  }
  function group(i:number) {
    choosing = false;
    category = (i+categories.length)%categories.length;
    slot = 0;
    draw(true);
  }
  function refresh() {
    if (!root.contains(shell)) return;
    model = read();
    slot = Math.min(slot,size()-1);
    draw();
  }
  function confirmSlot() {
    const item = visible()[slot];
    if (!item?.onRead) return;
    item.onRead();
    refresh();
  }
  function useGear(pos:Position, item:BagItem|null|undefined) {
    const gear = model.gear;
    if (!gear || !positions.includes(pos)) return;
    if (!item?.equip?.(pos)) {
      choosing = false;
      return refresh();
    }
    item.onRead?.();
    if (!visible().includes(item)) category = categories.indexOf('weapon');
    slot = visible().indexOf(item);
    choosing = false;
    refresh();
  }
  function release() {
    const item = visible()[slot], gear = model.gear;
    if (!gear || !item?.equip) return;
    const pos = positions[gear.slots.indexOf(item)];
    if (pos && gear.clear(pos)) {
      choosing = false;
      refresh();
    }
  }
  function act(i:number, enter=false) {
    const item = visible()[slot];
    const a = item?.actions?.[i];
    if (enter && item?.equip) {
      choosing = true;
      item.onRead?.();
      return refresh();
    }
    if (!a || a.disabled) {
      if (enter) confirmSlot();
      return;
    }
    item?.onRead?.();
    a.run();
    refresh();
  }
  function menuGear(id:string,action:'装备'|'持用'|'卸下'){
    // A menu can outlive the slot layout. Resolve by item, never by stale position.
    model=read();
    const gear=model.gear, item=model.items.find(x=>x?.id===id);
    if(!gear||!item?.equip)return refresh();
    const bound=positions[gear.slots.indexOf(item)];
    if(action==='装备'){
      const free=positions[gear.slots.indexOf(null)];
      if(!bound&&free)return useGear(free,item);
    }else if(bound){
      if(action==='持用')return useGear(bound,item);
      if(gear.clear(bound))item.onRead?.();
    }
    choosing=false;
    refresh();
  }
  function context(button:HTMLButtonElement|null){
    menu.dismiss();
    if(!button||tab!=='bag'||drag?.active()||!root.contains(shell))return;
    const gear=model.gear;
    const item=button.dataset.gear?gear?.slots[Number(button.dataset.gear)-1]:visible()[Number(button.dataset.slot)];
    if(!item)return;
    const choices:MenuChoice[]=[];
    item.actions?.forEach((a,i)=>{
      if(!a.disabled)choices.push({label:a.label,key:actionKeys[i],run:()=>{
        slot=visible().indexOf(item);
        choosing=false;
        act(i);
      }});
    });
    const shortcuts=new Map<string,()=>void>();
    if(item.equip&&gear){
      const bound=positions[gear.slots.indexOf(item)];
      // Explicit slot keys still work without listing all four destinations.
      positions.forEach((pos,i)=>shortcuts.set(actionKeys[i],()=>useGear(pos,item)));
      if(!bound&&gear.slots.includes(null))choices.push({label:'装备',run:()=>menuGear(item.id,'装备')});
      if(bound&&bound!==gear.held)choices.push({label:'持用',run:()=>menuGear(item.id,'持用')});
      if(bound)choices.push({label:'卸下',key:'Delete',run:()=>menuGear(item.id,'卸下')});
    }
    menu.open(button,item.name,choices,shortcuts);
  }
  shell.oncontextmenu=e=>{
    e.preventDefault();
    e.stopPropagation();
    context((e.target as Element).closest<HTMLButtonElement>('button.bag-cell'));
  };
  shell.onclick = event => {
    event.stopPropagation();
    if(event.button>0)return;
    if (drag?.skipClick(event)) return;
    if (!root.contains(shell)) return;
    if (event.target===shell) return close();
    const button = (event.target as Element).closest('button');
    if (!button || button.disabled) return;
    const d = button.dataset;
    if (button.id==='btn-modal-close') return close();
    if (d.tab) return page(d.tab as Tab);
    if (tab!=='bag') {
      model.pages?.onClick(button);
      return refresh();
    }
    if (d.group) return group(categories.indexOf(d.group as keyof typeof groups));
    if (d.gear) return useGear(Number(d.gear) as Position,
      choosing ? visible()[slot] : model.gear?.slots[Number(d.gear)-1]);
    if (d.release) return release();
    if (d.act) return act(Number(d.act));
    if (d.slot) {
      const index = Number(d.slot);
      if (slot===index && event.detail===2) return act(0);
      slot = index;
      choosing = !!visible()[slot]?.equip;
      if (visible()[slot]?.onRead) return confirmSlot();
      draw();
    }
  };

  function keyboard(e:KeyboardEvent) {
    if (!root.contains(shell) || e.ctrlKey || e.metaKey || e.altKey) return;
    const code = settings.resolve(e.code);
    if(menu.key(code,e.repeat)){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if (drag?.active()) {
      drag.cancel();
      if (!['Tab','KeyI','KeyM','F1','F2','F3','F4','KeyQ','KeyE'].includes(code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
    }
    if (tab!=='bag'&&recordKey(shell,tab==='saves',code,e.repeat)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (['Escape','Tab','KeyI','KeyM','F1'].includes(code)) {
      if (e.repeat) e.preventDefault();
      return; // InputManager owns global navigation, including rebound keys.
    }
    const delta:Record<string,number> = {ArrowUp:-columns,ArrowDown:columns,ArrowLeft:-1,ArrowRight:1};
    const movement = delta[code];
    const pageIndex = ['F2','F3','F4'].indexOf(code);
    if (pageIndex<0 && tab!=='bag') {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat && !movement) return;
    if (pageIndex>=0) return page((Object.keys(tabs) as Tab[])[pageIndex]);
    if(code==='ContextMenu'||(e.shiftKey&&code==='F10'))
      return context(shell.querySelector<HTMLButtonElement>('[data-slot="'+slot+'"]'));
    if (code==='KeyQ' || code==='KeyE') return group(category+(code==='KeyQ'?-1:1));
    if (movement) {
      slot = Math.min(size()-1,Math.max(0,slot+movement));
      choosing = !!visible()[slot]?.equip;
      draw();
    } else if (code==='Enter'||code==='NumpadEnter') act(0,true);
    else if (code==='Delete') release();
    else if (code==='Space') confirmSlot();
    else if (code.startsWith('Digit')) {
      const i = Number(code.slice(5))-1;
      if (visible()[slot]?.equip) useGear(positions[i],visible()[slot]);
      else act(i);
    }
  }
  window.addEventListener('keydown',keyboard,true);
  const observer = new MutationObserver(()=>{
    if (!root.contains(shell)) {
      menu.dismiss();
      drag?.cancel();
      window.removeEventListener('keydown',keyboard,true);
      observer.disconnect();
    }
  });
  observer.observe(root,{childList:true});
  draw(true);
}
