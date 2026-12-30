import type { SaveManager } from '../core/save';
import { CONFIG } from '../data/config';
import { ZONE_DEFS } from '../data/zones';
import { NIGHT_SLOTS, type NightSlot } from '../firstNight/contracts';
import { renderTitleLoadPanel, titlePages, titleSlots, type TitleMode, type TitleSlot } from './titleLoadPanel';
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
  if (!data || !data.player || !data.inventory || !Object.hasOwn(ZONE_DEFS,data.zoneId)) return null;
  const {player:p,inventory,zones} = data;
  if (![data.dayCount,data.dayNightCycle,p.x,p.z ?? p.y,p.alt ?? 0,p.hp,p.maxHp,p.xp,p.level].every(Number.isFinite)
    || ![1,2,3,4].includes(p.weaponSlot) || !p.mags || !Array.isArray(inventory.slots)
    || !Array.isArray(inventory.armor) || !zones?.[data.zoneId]
    || !Object.entries(zones).every(([id,z])=>!Object.hasOwn(Object.prototype,id) && z && typeof z === 'object')) return null;
  return {slot,zoneName:ZONE_DEFS[data.zoneId].name,cover:data.cover,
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
  const classic = options.prototype;
  let mode:TitleMode = 'night', page = 0;
  let buttons:HTMLButtonElement[] = [];
  let tabs:HTMLButtonElement[] = [];
  function close() {
    dialog.close();
    dialog.remove();
    if (trigger.isConnected) trigger.focus();
  }
  function load(slot:TitleSlot['slot'],button:HTMLButtonElement) {
    if (button.disabled || !dialog.isConnected || !buttons.includes(button)) return;
    try {
      const night = NIGHT_SLOTS.find(id=>id===slot);
      const loaded = mode==='night'
        ? night && options.nightInfo(night) && options.loadNight(night)
        : classic && typeof slot==='number' && prototypeInfo(classic.manager,slot) && classic.load(slot);
      if (loaded) return close();
    } catch { /* A listed save may have disappeared or become invalid. */ }
    dialog.querySelector('footer')!.textContent = '读取失败，请重试或选择其他存档。';
    button.focus();
  }
  function display() {
    const slots:TitleSlot[] = [];
    for (const slot of titleSlots(mode,page)) {
      if (slot==='unused') continue;
      const data = typeof slot==='number'
        ? classic && prototypeInfo(classic.manager,slot)
        : options.nightInfo(slot);
      if (data) slots.push({...data,slot});
    }
    dialog.innerHTML = renderTitleLoadPanel({mode,page,slots,allowPrototype:!!classic});
    dialog.querySelector<HTMLButtonElement>('[data-back]')!.onclick = close;
    tabs = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-mode]'));
    for (const tab of tabs) tab.onclick = () => {
      mode = classic && tab.dataset.mode==='prototype' ? 'prototype' : 'night';
      page = 0;
      display();
      focusTab();
    };
    for (const b of dialog.querySelectorAll<HTMLButtonElement>('[data-save-page]'))
      b.onclick = ()=>turn(b.dataset.savePage==='next'?1:-1);
    buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-slot]'));
    for (const button of buttons) {
      const data = slots.find(s=>String(s.slot)===button.dataset.slot);
      if (!data || button.disabled) continue;
      // The native button's click bubbles here too, so it can never load twice.
      button.closest<HTMLElement>('[data-loadable]')!.onclick = () => load(data.slot,button);
    }
  }
  function focusTab() {
    tabs.find(t=>t.dataset.mode===mode)?.focus();
  }
  function turn(step:number) {
    if (page+step<0 || page+step>=titlePages(mode)) return;
    page += step;
    display();
    const first = buttons.find(b=>!b.disabled);
    if (first) first.focus();
    else focusTab();
  }
  dialog.oncancel = event => { event.preventDefault(); close(); };
  dialog.onkeyup = event => event.stopPropagation();
  dialog.onkeydown = event => {
    event.stopPropagation();
    const key = event.key;
    if (key==='Escape') { event.preventDefault(); return close(); }
    if (key==='PageDown' || key==='PageUp') {
      event.preventDefault();
      if (!event.repeat) turn(key==='PageDown'?1:-1);
      return;
    }
    if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(key)) return;
    event.preventDefault();
    const active = document.activeElement as HTMLButtonElement;
    const horizontal = key==='ArrowRight' || key==='ArrowLeft';
    const step = key==='ArrowRight' || key==='ArrowDown' ? 1 : -1;
    if (horizontal && tabs.includes(active)) {
      tabs[(tabs.indexOf(active)+step+tabs.length)%tabs.length].focus();
      return;
    }
    const enabled = buttons.filter(b=>!b.disabled);
    if (!enabled.length) return;
    const i = buttons.indexOf(active);
    if (key==='Home' || key==='End' || i<0) {
      enabled[key==='Home'||step>0?0:enabled.length-1].focus();
      return;
    }
    if (!horizontal) {
      const grid = dialog.querySelector('.save-grid-pages');
      const tracks = grid && typeof getComputedStyle==='function'
        ? getComputedStyle(grid).gridTemplateColumns.trim() : '';
      const columns = tracks && tracks!=='none' ? tracks.split(/\s+/).length : 5;
      for (let j=i+columns*step; j>=0 && j<buttons.length; j+=columns*step) {
        if (!buttons[j].disabled) return buttons[j].focus();
      }
    }
    enabled[(enabled.indexOf(active)+step+enabled.length)%enabled.length].focus();
  };
  display();
  document.body.append(dialog);
  dialog.showModal();
  focusTab();
}
