import { CONFIG } from '../data/config';
import { pageSize as perPage, pages, pageSlots } from '../firstNight/savePages';
import { renderSaveGrid, type SaveCard } from './saveGrid';

export type TitleMode = 'night' | 'prototype';
export interface TitleSlot {
  slot:string|number;
  zoneName:string;
  savedAt:string;
  seed?:number;
  cover?:string;
}
export interface TitlePanel {
  mode:TitleMode;
  page:number;
  slots:readonly TitleSlot[];
  allowPrototype:boolean;
}

const classicAuto = CONFIG.MAX_SAVE_SLOTS;
export function titlePages(mode:TitleMode) {
  return mode==='night'?pages:Math.ceil((classicAuto-1)/perPage);
}

export function titleSlots(mode:TitleMode,page:number) {
  if (mode==='night') return pageSlots(page);
  return Array.from({length:perPage+1},(_,i)=>{
    const index = perPage*page+i;
    return i===0 ? classicAuto : index<classicAuto ? index : 'unused';
  });
}

export function renderTitleLoadPanel(input:TitlePanel) {
  const {allowPrototype,slots} = input;
  const mode = allowPrototype ? input.mode : 'night';
  const pages = titlePages(mode);
  const page = Math.max(0,Math.min(pages-1,Math.trunc(input.page)||0));
  const cards = titleSlots(mode,page).map((slot,i):SaveCard=>{
    if (slot==='unused') return {slot,title:'未分配',actions:''};
    const info = slots.find(s=>s.slot===slot);
    const auto = i===0;
    const title = mode==='night'
      ? auto ? '自动存档' : '手动存档 '+String(page*perPage+i).padStart(2,'0')
      : (auto?'自动存档 #':'手动存档 #')+slot;
    return {
      slot,title,auto,readOnly:true,cover:info?.cover,seed:info?.seed,
      zoneName:info ? (typeof info.zoneName==='string' && info.zoneName || '未知地点') : undefined,
      savedAt:info?.savedAt,
      actions:`<button type="button" class="mini-btn" data-slot="${slot}" aria-label="${title} · 读取"${info?'':' disabled'}>读取</button>`,
    };
  });
  const tab = (id:TitleMode,name:string) =>
    `<button type="button" data-mode="${id}" aria-pressed="${id===mode}">${name}</button>`;
  return `<div class="modal-box" data-page="saves">
    <header class="modal-header">
      <h2 class="modal-title">读取存档</h2>
      <nav class="title-load-modes" aria-label="旅程">${tab('night','第一夜')}${allowPrototype?tab('prototype','原型旅程 · 白线'):''}</nav>
      <button type="button" data-back>返回标题 <kbd>Esc</kbd></button>
    </header>
    <div class="modal-body title-load-list">${renderSaveGrid({cards,page,pages})}</div>
    <footer role="status">${cards.some(c=>c.zoneName)?'选择存档继续旅程':'本页暂无可读取的存档'}</footer>
  </div>`;
}
