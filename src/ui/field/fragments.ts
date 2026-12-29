import { fieldIcon } from './icons';
import { mapMark } from '../../firstNight/mapMarks';

export const ICONS = {
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"><path d="M12 2L4 5.5v6.2c0 5.1 3.4 9.2 8 10.3 4.6-1.1 8-5.2 8-10.3V5.5L12 2z"/><path d="M12 6.5v11" stroke-opacity="0.5"/></svg>`,
  bag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M6 7h12l1.5 13h-15L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/><path d="M9 12h6"/></svg>`,
  map: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z"/><path d="M9 4v14M15 6v14"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 9.5h4.5L14 5v14l-5.5-4.5H4v-5z"/><path d="M17.5 8.5a5 5 0 0 1 0 7"/><path d="M20 6a8.5 8.5 0 0 1 0 12"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 9.5h4.5L14 5v14l-5.5-4.5H4v-5z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>`,
  debug: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M7 9l3 3-3 3M12.5 15h4.5"/></svg>`,
  quest: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M6 3h12v18l-6-3.5L6 21V3z"/><path d="M9.5 8.5h5M9.5 12h3.5"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>`,
  indoor: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5L12 3l9 7.5V21H3V10.5z"/><path d="M9.5 21v-6h5v6"/></svg>`,
  coat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M8 4l4 2.5L16 4l4 3-2 4.5-2-1V20H8v-9.5l-2 1L4 7l4-3z"/><path d="M12 6.5V20" stroke-opacity="0.55"/></svg>`,
  closeX: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
};

// Swap only the two SVGs inside the adopted part. Map markers and countdown
// arcs are single graphics and never participate in the swap.
const pairedIcons = {
  status: '.armor-icon-stat',
  task: '.quest-entry-pill',
  zone: '.clock-inline',
  quick: '.hud-quick-btns .icon-key-btn',
};

export const iconCSS = `
#hud-root [data-field-icon], #modal-root .field-pause-icon { display:none }
${Object.entries(pairedIcons).map(([part,wrapper]) => {
  const pair = `[data-field-${part}] #hud-root ${wrapper} >`;
  return `${pair} [data-base-icon] { display:none !important }
${pair} [data-field-icon] { display:inline-block }`;
}).join('\n')}
[data-field-pause] #modal-root .field-pause-icon { display:inline-flex }
`;

export function fieldPair(key:keyof typeof ICONS) {
  return ICONS[key].replace('<svg ', '<svg data-base-icon ') +
    fieldIcon(key === 'quest' ? 'objective' : key).replace('<svg ', '<svg data-field-icon ');
}

export function miniTile(nx:number,ny:number,isCur:boolean,visited:boolean,hasDrop:boolean,
  site?:{id:string;home:boolean;name:string}) {
  const fill = isCur ? '#ffffff' : hasDrop ? '#58e39a' : visited ? 'rgba(235,240,248,0.42)' : 'rgba(255,255,255,0.12)';
  const rect = `<rect x="${nx - 9}" y="${ny - 4.5}" width="18" height="9" rx="1" fill="${fill}" stroke="${isCur ? '#ff4754' : 'rgba(255,255,255,0.34)'}" stroke-width="${isCur ? 1.8 : 0.9}" />`;
  if (!site) return rect;
  const {id,home,name} = site;
  const mark = mapMark(id, home, nx, ny);
  const tile = mark ? `<rect x="${nx - 10}" y="${ny - 6.5}" width="20" height="13" rx="1"
    fill="#101217" stroke="${isCur ? '#ff4754' : visited ? '#aaa' : '#555'}" stroke-width="${isCur ? 1.8 : 0.9}" />` : rect;
  return `<g><title>${home ? '家 · ' : ''}${name}</title>${tile}${mark}</g>`;
}

export function toastItem(text:string) {
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.textContent = text;
  return el;
}

const RING_RADIUS = 8;
export const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function questNotification(qDef:{title:string;location?:string}|undefined, pinned:boolean, dashOffset:number) {
  const ringOrX = pinned
    ? ICONS.closeX
    : `<svg class="quest-ring-svg" viewBox="0 0 22 22">
         <circle class="quest-ring-track" cx="11" cy="11" r="${RING_RADIUS}" />
         <circle id="quest-ring-arc" class="quest-ring-arc" cx="11" cy="11" r="${RING_RADIUS}"
           stroke-dasharray="${RING_CIRCUMFERENCE}" stroke-dashoffset="${dashOffset}" />
       </svg>`;
  return `
    <div class="quest-toast-card" id="quest-toast-card">
      <div class="quest-toast-top">
        <span class="quest-toast-label">// NEW MISSION</span>
        <button class="quest-ring-btn" id="btn-quest-dismiss" title="关闭并标记已读">${ringOrX}</button>
      </div>
      <div class="quest-toast-title chroma-hud">${qDef?.title ?? '新任务'}</div>
      <div class="quest-toast-sub">${qDef?.location ?? ''}</div>
    </div>
  `;
}

export function objectiveCard(title:string, countdown:string) {
  return `<button class="quest-toast-card night-objective" id="btn-quest-entry" title="查看任务日志">
    <span class="quest-toast-top"><span class="quest-toast-label">// 第一夜</span><span class="night-countdown">${countdown}</span></span>
    <span class="quest-toast-title chroma-hud">${title}</span>
  </button>`;
}

export function fieldLeft(level:number,xpPct:number,dr:number,notice:string|null,questSectionHtml:string,guide:string) {
  return `
      <div class="hud-top-left">
        <div class="status-frame-fused">
          <div class="status-left-cell">
            <div class="portrait-box">
              <img src="./assets/ui/frostleaf_portrait.png" alt="Frostleaf" />
              <div class="xp-micro-rail"><div class="xp-micro-fill" style="width:${xpPct}%"></div></div>
            </div>
            <div class="left-meta-row">
              <span class="lv-tag">Lv.${level}</span>
              <span class="armor-icon-stat" title="护甲减伤 ${dr}%">${fieldPair('shield')}${dr}%</span>
            </div>
          </div>
        </div>
        ${notice !== null ? `<div class="night-condition">${notice}</div>` : ''}
        ${questSectionHtml}
        ${guide}
      </div>`;
}

export function healthSilhouette(hpVal:number,maxHpVal:number,hpPct:number,trailPct:number,hpEdgeVis:number,hit:boolean) {
  return `
      <div class="hud-bottom-left ${hpPct > 0 && hpPct <= 25 ? 'is-critical' : ''} ${hpPct >= 99.5 ? 'is-full' : ''} ${hit ? 'is-hit' : ''}"
           aria-label="生命值 ${Math.ceil(hpVal)} / ${Math.round(maxHpVal)}"
           style="--hp-sil-mask: url('./assets/ui/frostleaf_hp_silhouette.png'); --hp-pct: ${hpPct.toFixed(2)}%; --trail-pct: ${trailPct.toFixed(2)}%; --edge-vis: ${hpEdgeVis};">
        <div class="hp-sil-box">
          <div class="hp-sil-mask">
            <div class="hp-sil-trail"></div>
            <div class="hp-sil-fill"></div>
          </div>
        </div>
        <div class="hp-sil-readout">
          <div class="hp-sil-cur">${Math.ceil(hpVal)}</div>
          <div class="hp-sil-divider"></div>
          <div class="hp-sil-max-row">
            <span class="hp-sil-max-prefix">/</span>
            <span class="hp-sil-max-val">${Math.round(maxHpVal)}</span>
          </div>
        </div>
      </div>`;
}

interface RightPanel {
  zone:{ name:string; threatLevel:number }; day:number; clock:string; clockIcon:'indoor'|'sun'|'moon';
  mapSvg:string; fn:boolean; stairs:boolean; hasCoat:boolean; coat:boolean; activeCoat:boolean; muted:boolean;
  keys:{outfit:string;bag:string;map:string};
}

export function fieldRight({zone,day,clock,clockIcon,mapSvg,fn,stairs,hasCoat,coat,activeCoat,muted,keys}:RightPanel) {
  return `
      <div class="hud-top-right${stairs ? ' stair-hud' : ''}">
        <div class="zone-card">
          <div class="zone-title chroma-hud">${zone.name}</div>
          <div class="zone-meta">
            <span class="threat-badge threat-${zone.threatLevel}">
              ${zone.threatLevel === 0 ? 'SAFE' : `L${zone.threatLevel}`}
            </span>
            <span class="clock-inline">${fieldPair(clockIcon)}D${day} // ${fn ? `<span class="night-clock">${clock}</span>` : clock}</span>
          </div>
        </div>
        <div class="minimap-box" id="hud-minimap-btn" title="世界地图 [${keys.map}]">
          ${mapSvg}
        </div>
        <div class="hud-quick-btns">
          ${!fn || hasCoat ? `<button class="icon-key-btn ${activeCoat ? 'active-skin' : ''}" id="btn-hud-outfit" title="${fn ? coat ? '脱下防寒衣' : '穿上防寒衣' : '切换皮肤'} [${keys.outfit}]（当前：${activeCoat ? '红黑外套' : '原始无袖'}）">
            <span class="keycap">${keys.outfit}</span>${fieldPair('coat')}
          </button>` : ''}
          <button class="icon-key-btn" id="btn-hud-inv" title="背包与存档 [${keys.bag}]">
            <span class="keycap">${keys.bag}</span>${fieldPair('bag')}
          </button>
          <button class="icon-key-btn" id="btn-hud-map" title="世界地图 [${keys.map}]">
            <span class="keycap">${keys.map}</span>${fieldPair('map')}
          </button>
          <button class="icon-key-btn ${muted ? 'muted' : ''}" id="btn-hud-mute" title="${muted ? '取消静音' : '静音切换'}">
            ${muted ? fieldPair('soundOff') : fieldPair('soundOn')}
          </button>
          <button class="icon-key-btn" id="btn-hud-f1" title="${fn ? '旅程信息' : '调试与传送面板'} [F1]">
            <span class="keycap">F1</span>${fieldPair('debug')}
          </button>
        </div>
      </div>`;
}

export function pausePanel(night:boolean) {
  return `
      <div class="modal-backdrop field-pause${night ? ' journey-pause' : ''}">
        <div class="modal-box narrow">
          <div class="modal-header">
            <div class="modal-title">游戏暂停</div>
            <button class="modal-close" id="btn-modal-close">继续 [Esc]</button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
            <button class="tac-btn primary" id="btn-pause-resume"><span><span class="field-pause-icon">${fieldIcon('resume')}</span>继续探索</span><span>→</span></button>
            <button class="tac-btn" id="btn-pause-settings"><span><span class="field-pause-icon">${fieldIcon('settings')}</span>游戏设置</span><span>SETTINGS</span></button>
            <button class="tac-btn" id="btn-pause-save"><span><span class="field-pause-icon">${fieldIcon('save')}</span>${night ? '存档管理' : '快速存档（槽位 #1）'}</span><span>SAVE</span></button>
            <button class="tac-btn" id="btn-pause-title"><span><span class="field-pause-icon">${fieldIcon('exit')}</span>返回标题界面</span><span>MENU</span></button>
          </div>
        </div>
      </div>`;
}
