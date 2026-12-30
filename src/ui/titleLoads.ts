import type { SaveManager } from '../core/save';
import { CONFIG } from '../data/config';
import { ZONE_DEFS } from '../data/zones';
import { NIGHT_MANUAL_SLOTS, type NightSlot } from '../firstNight/contracts';
import { nightSaveInfo } from '../firstNight/menuLink';
import './titleLoads.css';

export interface TitleLoads {
  nightInfo(slot:NightSlot): ReturnType<typeof nightSaveInfo>;
  loadNight(slot:NightSlot):boolean;
  prototype?: { manager:SaveManager; load(slot:number):boolean };
}

// Check the structures the v2 loader needs before it resets the running world.
export function prototypeInfo(manager:SaveManager, slot:number) {
  const data = manager.load(slot);
  if (!data || !Object.hasOwn(ZONE_DEFS,data.zoneId)) return null;
  const {player:p,inventory,zones} = data;
  if (![data.dayCount,data.dayNightCycle,p.x,p.z ?? p.y,p.alt ?? 0,p.hp,p.maxHp,p.xp,p.level].every(Number.isFinite)
    || ![1,2,3,4].includes(p.weaponSlot) || !p.mags || !Array.isArray(inventory.slots)
    || !Array.isArray(inventory.armor) || !zones?.[data.zoneId]
    || !Object.entries(zones).every(([id,z])=>!Object.hasOwn(Object.prototype,id) && z && typeof z === 'object')) return null;
  return {slot,zoneName:ZONE_DEFS[data.zoneId].name,
    savedAt:typeof data.savedAt === 'string' ? data.savedAt : '时间未知'};
}

export function openTitleLoads(options:TitleLoads, trigger:HTMLElement) {
  const dialog = document.createElement('dialog');
  dialog.className = 'title-loads';
  dialog.oncontextmenu = event => {
    event.preventDefault();
    event.stopPropagation();
  };
  dialog.setAttribute('aria-label','读取存档');
  dialog.innerHTML = `
    <header><h2>读取存档</h2><button type="button" data-back>返回标题 <kbd>Esc</kbd></button></header>
    <nav aria-label="旅程"></nav>
    <div class="title-load-list"></div>
    <footer role="status"></footer>`;
  const nav = dialog.querySelector('nav')!;
  const list = dialog.querySelector<HTMLElement>('.title-load-list')!;
  const status = dialog.querySelector('footer')!;
  const back = dialog.querySelector<HTMLButtonElement>('[data-back]')!;
  const classic = options.prototype;
  function close() {
    dialog.close();
    dialog.remove();
    if (trigger.isConnected) trigger.focus();
  }
  function row(slot:NightSlot|number,label:string,info:{zoneName:string;savedAt:string}|null,load:()=>boolean) {
    const button = document.createElement('button');
    button.dataset.slot = String(slot);
    button.disabled = !info;
    const destination = info ? (typeof info.zoneName === 'string' ? info.zoneName : '未知地点') : '空槽或存档不可用';
    for (const value of [label,destination,info?.savedAt ?? '']) {
      const span = document.createElement('span');
      span.textContent = value;
      button.append(span);
    }
    button.onclick = () => {
      if (button.disabled) return;
      try {
        if (load()) { close(); return; }
      } catch { /* The save may have changed since the list opened. */ }
      status.textContent = '读取失败，请选择其他存档。';
    };
    list.append(button);
  }
  function display(night:boolean) {
    list.replaceChildren();
    for (const button of nav.querySelectorAll('button'))
      button.setAttribute('aria-pressed',String((button.dataset.mode === 'night') === night));
    if (night) {
      for (const slot of ['auto',...NIGHT_MANUAL_SLOTS] as const) {
        const entry = options.nightInfo(slot);
        const label = slot === 'auto' ? '自动存档' : '手动存档 '+(NIGHT_MANUAL_SLOTS.indexOf(slot)+1);
        row(slot,label,entry,()=>!!options.nightInfo(slot) && options.loadNight(slot));
      }
    } else if (classic) {
      for (let slot=1;slot<=CONFIG.MAX_SAVE_SLOTS;slot++) {
        const info = prototypeInfo(classic.manager,slot);
        const label = slot === CONFIG.MAX_SAVE_SLOTS ? '自动存档 #'+slot : '槽位 #'+slot;
        row(slot,label,info,()=>classic.load(slot));
      }
    }
    list.scrollTop = 0;
    status.textContent = list.querySelector('button:enabled') ? '选择存档继续旅程' : '暂无可读取的存档';
  }
  function mode(id:string,name:string) {
    const button = document.createElement('button');
    button.textContent = name;
    button.dataset.mode = id;
    button.onclick = ()=>display(id==='night');
    nav.append(button);
  }
  mode('night','第一夜');
  if (classic) mode('prototype','原型旅程 · 白线');
  display(true);
  back.onclick = close;
  dialog.oncancel = event => { event.preventDefault(); close(); };
  dialog.onkeydown = event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>('button:enabled'));
      const i = buttons.findIndex(b=>b === document.activeElement);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      buttons[i < 0 ? (step > 0 ? 0 : buttons.length-1) : (i+step+buttons.length)%buttons.length]?.focus();
    }
  };
  document.body.append(dialog);
  dialog.showModal();
  nav.querySelector('button')!.focus();
}
