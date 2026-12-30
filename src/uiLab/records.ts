/// <reference types="vite/client" />
import bagCSS from '../ui/bag.css?inline';
import questCSS from '../ui/questLog.css?inline';
import titleCSS from '../ui/titleLoads.css?inline';
import { renderTitleLoadPanel } from '../ui/titleLoadPanel';
import { bagPanel } from '../ui/bag';
import { questRecords } from '../firstNight/questLog';
import { saveRecords } from '../firstNight/nightBag';
import { saveGridStyles } from '../ui/saveGrid';
import { ClassicRecords } from '../ui/classicRecords';
import type { GameWorld } from '../core/world';
import type { SaveSlotSummary } from '../core/save';
import { CONFIG } from '../data/config';
import { ZONE_DEFS } from '../data/zones';

// Native ::backdrop exists only in the top layer. Preview the same paint
// on a sibling so this non-modal dialog stays inside the scaled frame.
export const recordStyles = [bagCSS,titleCSS.replace('dialog.title-loads::backdrop','.sample-load-backdrop')].join('\n');
export const recordComponentStyles = [questCSS,saveGridStyles].join('\n');

// Local art only. Keep empty and occupied slots next to each other so the
// preview also exercises fallbacks on a partially filled page.
const nightSamples = new Map<string,{zoneName:string;cover?:string;savedAt:string}>([
  ['auto', {zoneName:'末班货台',cover:ZONE_DEFS.white_yard.background,savedAt:'2026/12/27 22:40:10'}],
  ['manual', {zoneName:'守林人木屋',cover:'./assets/firstNight/cabin_room_v2.png',savedAt:'2026/12/27 21:36:40'}],
  ['manual2', {zoneName:'树林',cover:'./assets/firstNight/woods.png',savedAt:'2026/12/27 21:47:03'}],
  ['manual5', {zoneName:'伐木场',cover:'./assets/firstNight/lumberyard.png',savedAt:'2026/12/27 22:06:32'}],
  ['manual6', {zoneName:'白桦村道',cover:ZONE_DEFS.desolate_highway.background,savedAt:'2026/12/27 22:18:51'}],
  ['manual8', {zoneName:'雪地救护站',savedAt:'2026/12/27 22:27:12'}],
]);

const nightCovers = new Map<string,string>();
for(const [slot,info] of nightSamples) if(info.cover) nightCovers.set(slot,info.cover);

function sampleInfo(slot:string) {
  const entry=nightSamples.get(slot);
  return entry ? {zoneName:entry.zoneName,savedAt:entry.savedAt,seed:1217} : null;
}

// The live grid accepts bounded raster data from saves only. Give just the
// inert preview's empty image wells a trusted project asset, keyed by slot.
function withSampleArt(html:string, covers:ReadonlyMap<string,string>) {
  return html.replace(/(data-night-slot="([^"]+)"[^>]*>\s*<div class="save-image"[^>]*>)(?=<\/div>)/g,
    (match, start, slot) => {
      const asset = covers.get(slot);
      return asset && /^\.\/assets\/[\w./-]+$/.test(asset) ? start+'<img src="'+asset+'" alt="">' : match;
    });
}

function prototypeRecords() {
  const locations = new Map([
    [CONFIG.MAX_SAVE_SLOTS,'white_yard'], [1,'base_1f'], [2,'frost_forest'],
    [3,'village_house'], [5,'abandoned_hospital'],
  ]);
  const covers = new Map<string,string>();
  const slots = Array.from({length:CONFIG.MAX_SAVE_SLOTS},(_,i):SaveSlotSummary=>{
    const slot = i+1;
    const id = locations.get(slot);
    if (!id) return {slot,empty:true};
    const zone = ZONE_DEFS[id];
    covers.set(String(slot),zone.background);
    return {slot,empty:false,zoneName:zone.name,level:i%5+2,dayCount:i%3+1,
      savedAt:'2026/12/27 21:'+String(10+i)+':35'};
  });
  // Only the list method is exposed. No live world, storage or click handlers.
  const fixture = {saveManager:{listSlots:()=>slots}} as GameWorld;
  return withSampleArt(new ClassicRecords().saves(fixture),covers);
}

export function recordPreview(state:number):string {
  if (state===4) {
    const slots = [...nightSamples.keys()].map(slot=>({slot,...sampleInfo(slot)!}));
    const panel = renderTitleLoadPanel({mode:'night',page:0,slots,allowPrototype:true});
    return `<dialog class="title-loads" open inert aria-hidden="true">${withSampleArt(panel,nightCovers)}</dialog>`;
  }
  const classic = state===2;
  const body = state===0 ? questRecords({
    flags:{got_food:true,got_medicine:true,got_coat:true},stage:'survive',finished:false,
    detail:'走到床边 · [E] 休息至清晨',zone:'守林人木屋',home:'守林人木屋',objective:'到床边休息至清晨',
  }) : classic ? prototypeRecords() : withSampleArt(
    saveRecords(sampleInfo,'manual',state===3?'manual':undefined),
    nightCovers,
  );
  const stats=[{icon:'heart',value:'86/100'},classic?{icon:'shield',value:'15%'}:{icon:'food',value:'72'}];
  return `<div class="modal-backdrop bag-shell" inert aria-hidden="true">${bagPanel(state===0?'quests':'saves',stats,body,!classic)}</div>`;
}
