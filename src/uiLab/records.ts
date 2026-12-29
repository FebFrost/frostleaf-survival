/// <reference types="vite/client" />
import bagCSS from '../ui/bag.css?inline';
import { bagPanel } from '../ui/bag';
import { questRecords, saveRecords } from '../firstNight/nightBag';
import { CONFIG } from '../data/config';

export const recordStyles = bagCSS;

// Static v2 fixture matching HudController.inventoryBody. Never instantiate a
// world, attach inventory handlers or ask a SaveManager for player records.
function prototypeRecords() {
  const places = ['办事处 1F','霜叶村屋','医院地下 B1'];
  const slots = Array.from({length:CONFIG.MAX_SAVE_SLOTS},(_,i)=>({
    slot:i+1,empty:i>=places.length,level:i+2,dayCount:i+1,
    zoneName:places[i],savedAt:'2026/12/27 21:0'+i+':35',
  }));
  return `
    <div style="font-size:12px;color:#8ea4bf;margin-bottom:10px;">支持 18 个独立存档位（槽位 #18 为每 5 分钟自动存档位）。</div>
    <div class="save-grid">
      ${slots
        .map(
          (s) => `
          <div class="save-card">
            <div style="display:flex;justify-content:space-between;font-weight:700;">
              <span style="color:#ffffff;">槽位 #${s.slot}${s.slot === 18 ? ' (自动)' : ''}</span>
              <span style="color:#8ea4bf;">${s.empty ? '空' : `Lv.${s.level} D${s.dayCount}`}</span>
            </div>
            <div style="color:#c6d9ee;min-height:28px;">${s.empty ? '— 尚无记录 —' : `${s.zoneName}<br/><span style="font-size:10px;color:#7d92ab;">${s.savedAt}</span>`}</div>
            <div style="display:flex;gap:5px;">
              <button class="mini-btn btn-save-slot" data-slot="${s.slot}">保存</button>
              ${!s.empty ? `<button class="mini-btn btn-load-slot" data-slot="${s.slot}">读取</button>` : ''}
            </div>
          </div>
        `,
        )
        .join('')}
    </div>
  `;
}

export function recordPreview(state:number):string {
  const classic = state===2;
  const body = state===0 ? questRecords({
    flags:{got_food:true,got_medicine:true,got_coat:true},stage:'survive',finished:false,
    detail:'走到床边 · [E] 休息至清晨',zone:'守林人木屋',home:'守林人木屋',objective:'到床边休息至清晨',
  }) : classic ? prototypeRecords() : saveRecords(slot=>slot==='manual3' ? null : {
    zoneName:slot==='manual'?'守林人木屋':slot==='manual2'?'树林':'末班货台',
    savedAt:slot==='auto'?'2026/12/27 22:40:10':'2026/12/27 21:36:40',seed:1217,
  },'manual',state===3?'manual':undefined);
  const stats=[{icon:'heart',value:'86/100'},classic?{icon:'shield',value:'15%'}:{icon:'food',value:'72'}];
  return `<div class="modal-backdrop bag-shell" inert aria-hidden="true">${bagPanel(state===0?'quests':'saves',stats,body)}</div>`;
}
