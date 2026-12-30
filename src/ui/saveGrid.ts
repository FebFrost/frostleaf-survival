import { safeSaveCover } from '../engine/saveCover';
import './saveGrid.css';
import styles from './saveGrid.css?inline';

export const saveGridStyles = styles;
export interface SaveCard {
  slot:string|number;
  title:string;
  auto?:boolean;
  readOnly?:boolean;
  zoneName?:string;
  savedAt?:string;
  seed?:number;
  cover?:string;
  /** Trusted button markup supplied by the mode's controller. */
  actions:string;
  message?:string;
  warning?:boolean;
}

const escape = (value:unknown) => String(value).replaceAll('&','&amp;').replaceAll('"','&quot;')
  .replaceAll('<','&lt;').replaceAll('>','&gt;');

function card(c:SaveCard) {
  if (c.slot === 'unused') {
    return '<div class="save-card" data-night-slot="unused" role="group" aria-label="未分配，不可存档" aria-disabled="true">未分配</div>';
  }
  const cover = safeSaveCover(c.cover);
  const zone = escape(c.zoneName || (c.savedAt ? '未知地点' : '— 空 —'));
  const slot = escape(c.slot);
  const stamp = escape(c.savedAt ?? '');
  return `<div class="save-card" data-night-slot="${slot}"${c.auto?' data-auto':''}${c.readOnly && c.zoneName?' data-loadable':''}>
    <div class="save-image" aria-hidden="true">${cover
      ? `<img src="${cover}" alt="">`
      : c.savedAt || c.zoneName || c.readOnly ? '' : c.auto ? '<span>只读</span>' : '<span>＋</span>'}</div>
    <strong>${escape(c.title)}</strong>
    <div class="night-slot-info" title="${zone}　${stamp}${Number.isInteger(c.seed)?'　#'+c.seed:''}">${zone}<small>${stamp}</small></div>
    <span role="status" class="${c.warning?'warning':''}">${escape(c.message ?? '')}</span>
    <div class="night-slot-actions">${c.actions}</div>
  </div>`;
}

export function renderSaveGrid({cards,page,pages}:{cards:readonly SaveCard[];page:number;pages:number}) {
  return `<div class="night-records night-slots save-grid-pages">
    ${cards.map(card).join('')}
    <nav aria-label="存档分页">
      <button class="mini-btn" data-save-page="prev" ${page<=0?'disabled':''}>上一页</button>
      <span aria-live="polite">${page+1} / ${pages}</span>
      <button class="mini-btn" data-save-page="next" ${page+1>=pages?'disabled':''}>下一页</button>
    </nav>
  </div>`;
}
