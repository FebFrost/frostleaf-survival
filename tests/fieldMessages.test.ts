import { afterEach, expect, it, vi } from 'vitest';
import { HudController } from '../src/ui/hud';

// Read the sheet itself: Node's default CSS import is a stub.
const fs = 'node:fs';
const { readFileSync }: { readFileSync(file:URL, encoding:'utf8'):string } = await import(fs);
const css = readFileSync(new URL('../src/ui/field/messages.css',import.meta.url),'utf8')
  .replace(/\/\*[\s\S]*?\*\//g,'');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].map(([,selector,body]) => ({selector,body}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const targets = {toast:'#toast-root', cue:'.journey-cue', items:'.journey-items', dawn:'.journey-dawn'};
type Part = keyof typeof targets;
const parts = Object.keys(targets) as Part[];
// Split only top-level commas. A shared declaration still needs a separate guard per target.
const branches = rules.flatMap(({selector,body}) => {
  const selectors:string[] = [];
  let depth=0, start=0;
  for (let i=0;i<selector.length;i++) {
    if (selector[i]==='(') depth++;
    if (selector[i]===')') depth--;
    if (!depth && selector[i]===',') {
      selectors.push(selector.slice(start,i));
      start=i+1;
    }
  }
  selectors.push(selector.slice(start));
  return selectors.map(text => ({selector:text.trim(), body}));
});

const landingRoot='#game-stage:not(:has(.bag-shell)):has(.stair-hud) #toast-root';
it('isolates palettes and only shares stair geometry with unskinned messages', () => {
  expect(branches.length).toBeGreaterThan(0);
  for (const {selector,body} of branches) {
    const owners = parts.filter(p => selector.includes(targets[p]));
    expect(owners,selector).toHaveLength(1);
    const guard = (skin:string) => '[data-field-'+owners[0]+'="'+skin+'"]';
    const prefix = selector.split('#game-stage')[0].trim();
    if (selector===landingRoot) expect(body.trim()).toBe('container-type:inline-size;');
    else if (selector===landingRoot+' > .toast-item') {
      const props=body.split(';').map(d=>d.trim().split(':')[0]).filter(Boolean);
      for(const prop of props) expect(['position','--msg-stair-left','--msg-stair-right','max-width','translate','top']).toContain(prop);
    } else expect([...['A','C','E'].map(guard),':is('+['A','C','E'].map(guard).join(', ')+')']).toContain(prefix);
    expect(selector).toContain('#game-stage:not(:has(.bag-shell))');
    expect(selector).not.toMatch(/#title-root|#hud-root|#modal-root|data-field-skin/);
    expect(body).not.toMatch(/\b(?:display|visibility|opacity|animation|transition|font|font-family|pointer-events|line-clamp|z-index)\s*:|!important/);
    if (!selector.includes('::')) expect(body).not.toMatch(/\btransform\s*:/);
  }
});

it('selects independent surfaces for every mix of the four message parts, including base', () => {
  const surfaces = branches.filter(b => b.body.includes('--msg-gain:'));
  const skins = ['base','A','C','E'];
  for (const toast of skins) for (const cue of skins) for (const items of skins) for (const dawn of skins) {
    const plan = {toast,cue,items,dawn};
    const active = surfaces.filter(({selector}) => parts.some(p =>
      plan[p]!=='base' && selector.startsWith('[data-field-'+p+'="'+plan[p]+'"]')));
    for (const part of parts) {
      const applied = active.filter(b => b.selector.includes(targets[part]));
      expect(applied.map(b => b.selector.split('"')[1])).toEqual(plan[part]==='base' ? [] : [plan[part]]);
    }
  }
});

it.each(['A','C','E'])('uses local surfaces and independent gain and loss colours for skin %s', skin => {
  const paint = rules.find(r => r.selector.includes('data-field-items="'+skin+'"') && r.body.includes('--msg-gain:'))!;
  for (const part of ['.toast-item','.journey-items','.journey-cue','.journey-dawn'])
    expect(paint.selector).toContain(part);
  const rgb = (name:string) => {
    const hex = paint.body.split('--msg-'+name+': #')[1].slice(0,6);
    return [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));
  };
  const [r,g] = rgb('gain'), [red,green] = rgb('loss');
  expect(g).toBeGreaterThan(r);
  expect(red).toBeGreaterThan(green);
  expect(paint.body).toContain(skin==='A'?'/ui-skins/paper.png':skin==='C'?'/ui-skins/radio.png':'--msg-isolines');
});

it('lets notifications wrap without suppressing the older messages', () => {
  expect(css).toContain('overflow-wrap: anywhere');
  expect(css).toContain(':has(> .toast-item:nth-child(3))');
  expect(css).not.toMatch(/overflow:\s*hidden|white-space:\s*nowrap|text-overflow:|max-height:/);
});

// Exercise the production queue and its deferred cleanup without mounting the game.
it('keeps four complete notifications, ignores adjacent repeats and fades out on the same clock', () => {
  vi.useFakeTimers();
  type Toast = {textContent:string; className:string; style:{opacity?:string}};
  const list: Toast[] = [];
  const root = {
    children:list,
    get firstChild(){ return list[0]; },
    get lastElementChild(){ return list.at(-1); },
    appendChild(node:Toast){ list.push(node); },
    removeChild(node:Toast){ const i=list.indexOf(node); if(i>=0) list.splice(i,1); },
  };
  vi.stubGlobal('document',{ createElement:()=>({
    className:'', textContent:'', style:{}, remove(){ root.removeChild(this); },
  }) });
  const hud: HudController = Object.assign(Object.create(HudController.prototype),{toastRoot:root,titleOpen:false});
  const items=['进入区域 · 末班货台','已保存至手动存档 2','背包已满','电源接通 · 门锁打开',
    '物资不足，先在屋外拾取木材，再回到壁炉旁点火。'];
  for (const item of items) hud.pushToast(item);
  hud.pushToast(items[4]);
  expect(list.map(el=>el.textContent)).toEqual(items.slice(1));
  expect(list.every(el=>el.className==='toast-item')).toBe(true);
  vi.advanceTimersByTime(3400);
  expect(list.map(el=>el.style.opacity)).toEqual(['0','0','0','0']);
  vi.advanceTimersByTime(260);
  expect(list).toHaveLength(0);
});

it('fits stair notifications between the objective and the two-column map at each HUD scale', () => {
  const stair = rules.filter(r => r.selector.trim()===landingRoot+' > .toast-item');
  expect(stair.every(r => r.selector.includes('#toast-root > .toast-item'))).toBe(true);
  expect(stair[0].body).toContain('min(42cqw, 510px, 100cqw - var(--msg-stair-left) - var(--msg-stair-right))');
  expect(stair[0].body).toContain('clamp(var(--msg-stair-left) + 50% - 50cqw, 0px, 50cqw - var(--msg-stair-right) - 50%)');
  const bands = stair.map(({selector,body}) => {
    const query = css.slice(0,css.indexOf(selector+'{'+body)).match(/@container \(width (<=?|>=) (\d+)px\)\s*\{$/);
    const pixels = (key:string) => Number(body.match(new RegExp(key+': (\\d+)px'))?.[1] ?? 0);
    return {
      applies:(w:number) => !query || (query[1]==='>=' ? w>=Number(query[2]) : query[1]==='<' ? w<Number(query[2]) : w<=Number(query[2])),
      left:pixels('--msg-stair-left'), right:pixels('--msg-stair-right'), top:pixels('top'),
    };
  });
  // Model upper.css and hudExtras.css without discounting perspective foreshortening.
  for (const w of [320,375,439,440,480,519,520,535,536,575,600,601,640,789,790,960,1029,1030,1169,1170,1200,1278,1280,1600]) {
    const {left,right,top} = bands.filter(b => b.applies(w)).at(-1)!;
    const scale = w<520 ? .54 : w<790 ? .69 : w<1030 ? .82 : w<1170 ? 1 : 1.25;
    const inset = w<1030 ? 10 : 20;
    const taskEnd = inset + scale*(w<=535 ? 180 : w<790 ? 190 : 202);
    const map = w<790 ? 164 : 196;
    const controls = Math.max(w<=535 ? 192 : 240,w<790 ? 202 : 244);
    const mapStart = w-inset-scale*(map+8+controls);
    expect(top>0).toBe(w<440);
    if (top) expect(top+4-8).toBeGreaterThan(9+155*scale); // initial toastIn offset
    for (const natural of [80,144,600]) {
      const width = Math.min(natural,.42*w,510,w-left-right);
      const x = Math.max(left,Math.min((w-width)/2,w-right-width));
      expect(width).toBeGreaterThanOrEqual(80);
      expect(x).toBeGreaterThan(taskEnd+5);
      expect(x+width).toBeLessThan((top ? w : mapStart)-5);
      if ((w-width)/2>=Math.max(left,right)) expect(x+width/2).toBeCloseTo(w/2);
    }
  }
});
