import './questLog.css';
import { questGlyph, type QuestGlyph } from './questGlyphs';

export type QuestTab = 'main' | 'side';
export interface QuestStep { title:string; done:boolean; detail?:string; group?:string; icon?:QuestGlyph; guide?:string }
export interface QuestEntry {
  id:string; tab:QuestTab; title:string; hint:string; steps:readonly QuestStep[];
  image?:string; location?:string; description?:string; unread?:boolean; progress?:string;
  supplies?:readonly QuestStep[]; meter?:{done:number; total:number};
  /** Trusted markup from the host's existing action buttons only. */
  actionsHtml?:string;
}
export interface QuestLogModel { tab:QuestTab; selected?:string; focusStep?:string; entries:readonly QuestEntry[] }

const esc = (s='') => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const dot = (active?:boolean) => active ? '<i class="ql-dot" role="img" aria-label="未读"></i>' : '';

export function renderQuestLog({tab,selected,entries,focusStep}:QuestLogModel):string {
  const visible = entries.filter(q=>q.tab===tab);
  const current = visible.find(q=>q.id===selected) ?? visible[0];
  const focused = current?.steps.find(s=>s.icon && s.icon===focusStep);
  const tabs = (['main','side'] as const).map(key=>{
    const group = entries.filter(q=>q.tab===key);
    return `<button type="button" data-quest-tab="${key}" aria-pressed="${tab===key}" ${!current && key===tab?'data-quest-focus':''}>
      ${key==='main'?'主线':'支线 '+group.length}${dot(group.some(q=>q.unread))}</button>`;
  }).join('');
  const list = visible.map(q=>{
    const count = q.meter?.done ?? q.steps.filter(s=>s.done).length;
    const total = q.meter?.total ?? q.steps.length;
    const progress = q.progress ?? (total ? count+' / '+total : '');
    const supplies = q.supplies?.map(i=>{
      const label = esc(i.title);
      const status = i.done?'已收集':'未收集';
      return `<span data-done="${i.done}" title="${label}">
        ${i.icon?questGlyph(i.icon):''}<span class="${i.icon?'ql-sr':''}">${i.done?'✓':'○'} ${label} · ${status}</span>
      </span>`;
    }).join('') ?? '';
    return `<button type="button" data-quest-id="${esc(q.id)}" aria-pressed="${q===current}" ${q===current && !focused?'data-quest-focus':''}>
      <span class="ql-name">${dot(q.unread)}${esc(q.title)}<b>${esc(progress)}</b></span>
      <span class="ql-hint">${esc(q.hint)}</span>
      ${total?`<progress aria-label="总体进度" value="${count}" max="${total}"></progress>`:''}
      ${supplies?`<span class="ql-stock"><b>收集物资</b>${supplies}</span>`:''}
    </button>`;
  }).join('');
  const next = current?.steps.findIndex(s=>!s.done);
  const steps = current?.steps[0]?.group || current?.steps[0]?.icon ? groupedSteps(current.steps,focused) : current?.steps.map((s,i)=>{
    const state = s.done?'done':i===next?'now':'later';
    return `<li data-phase="${state}"><span>${s.done?'✓':String(i+1).padStart(2,'0')}</span>
      <div><b>${esc(s.title)}</b>${s.detail?`<p>${esc(s.detail)}</p>`:''}</div>
      <small>${state==='now'?'当前':''}</small></li>`;
  }).join('');
  const image = current?.image && /^(?:\.\/|\/)assets\/[\w./-]+$/.test(current.image) ? current.image : '';
  const details = current ? `<figure>${image?`<img alt="" src="${esc(image)}">`:''}
    <figcaption><small>${esc(current.location)}</small><b>${esc(current.title)}</b></figcaption></figure>
    ${current.description?`<p class="ql-note">${esc(current.description)}</p>`:''}
    ${current.actionsHtml ?? ''}<ol>${steps}</ol>` : '';
  return `<section class="quest-log"><nav aria-label="任务类别">${tabs}</nav>
    ${current?`<div class="ql-index">${list}</div><article>${details}</article>`:
      '<p class="ql-empty">尚无任务 · 继续探索沿途地点</p>'}</section>`;
}

// Group adjacent milestones without changing their individual state or numbering.
function groupedSteps(steps:readonly QuestStep[],focused?:QuestStep) {
  const groups = new Map<string,QuestStep[]>();
  for (const step of steps) {
    const group = step.group ?? '行动路线';
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group)!.push(step);
  }
  const current = steps.find(s=>!s.done);
  return [...groups].map(([label,items])=>{
    const active = current && items.includes(current);
    const chips = items.map(s=>{
      const phase = s.done?'done':s===current?'now':'later';
      if (!s.icon) return `<span data-step="${phase}">${esc(s.title)}</span>`;
      const status = s.done?'已完成':s===current?'当前':'未完成';
      const help = s.done ? '已完成' : esc(s.detail || s.title);
      return `<span data-step="${phase}"><button type="button" data-quest-step="${s.icon}"${s===focused?' data-quest-focus':''}>
        ${questGlyph(s.icon)}<span class="ql-sr">${esc(s.title)} · ${status}${s.done?'':'。'+help}</span>
      </button><span class="ql-tip" aria-hidden="true">${esc(s.title)} · ${help}</span></span>`;
    }).join('');
    return `<li class="ql-leg" data-phase="${active?'now':items.every(s=>s.done)?'done':'later'}">
      <b>${esc(label)}</b><div>${chips}${active && current.detail?`<p>当前 · ${esc(current.guide || current.detail)}</p>`:''}</div></li>`;
  }).join('');
}
