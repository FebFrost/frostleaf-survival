import { fieldAttributes, uniformFieldPlan } from '../src/ui/field/theme';
import { expect, it } from 'vitest';
import { fieldLeft, fieldRight, objectiveCard } from '../src/ui/field/fragments';

// Vitest replaces CSS imports with empty stubs in the Node environment.
const fsModule = 'node:fs';
const { readFileSync }: { readFileSync(path:URL, encoding:'utf8'):string } = await import(fsModule);
const raw = readFileSync(new URL('../src/ui/field/upper.css', import.meta.url),'utf8');

const owners = {
  status: /^(status-|portrait-box|xp-|left-meta-row|lv-tag|armor-|night-condition|danger)/,
  task: /^(quest-|night-objective|night-countdown|line-guide|signal-lost|unread-|none|has-unread)/,
  zone: /^(zone-|threat-|clock-inline)/,
  minimap: /^(minimap-box|works-mini)/,
  quick: /^(hud-quick-btns|icon-key-btn|keycap|active-skin|muted)/,
};
type Part = keyof typeof owners;
const parts = Object.keys(owners) as Part[];
const skins = ['base', 'A', 'C', 'E'] as const;

// Separate grouped selectors only at top level, never inside :is() or [fill^="rgba(...)"].
const rules = [...raw.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]+)\}/g)];
const selectors = rules.flatMap(([,head,body]) => head.trim().split(/,\s*(?=(?:\[data-field-[^\]]+\]|:is\(\[data-field-[^)]+\)) #hud-root )/)
  .map(selector => ({selector,body})));

it('keeps each selector and its tokens on the owning component, including compact layouts', () => {
  expect(raw).toContain('paper.png');
  expect(raw).toContain('radio.png');
  expect(raw).toContain('--up-contours');
  expect(raw).not.toMatch(/font(-family)?\s*:|data-field-skin|#title-root|\.hud-bottom|\.hp-sil|\.modal-|\.night-thermo/);
  for (const {selector} of selectors) {
    const [gate, target] = selector.split(' #hud-root ');
    const part = gate.match(/data-field-(\w+)/)?.[1] as Part;
    expect(parts).toContain(part);
    const allowed = new RegExp('\\[data-field-' + part + '="[ACE]"\\]', 'g');
    expect(gate.replace(allowed,'')).toMatch(/^(?:|:is\(,{1,2}\))$/);
    const side = part === 'status' || part === 'task' ? 'left' : 'right';
    expect(target.startsWith('.hud-top-' + side + ' ')).toBe(true);
    const classes = [...target.matchAll(/\.([a-z][\w-]*)/g)].slice(1);
    expect(classes.length).toBeGreaterThan(0);
    for (const [,name] of classes) expect(name).toMatch(owners[part]);
  }
});

it('selects only the intended local palettes across all 4⁵ combinations', () => {
  const palettes = selectors.filter(({body}) => body.includes('--up-ink:'));
  expect(palettes).toHaveLength(15);
  for (let i=0; i<4**parts.length; i++) {
    const plan = uniformFieldPlan('base');
    parts.forEach((part,j) => { plan[part]=skins[(i >> (2*j)) & 3]; });
    const attrs = fieldAttributes(plan);
    const applied = palettes.flatMap(({selector}) => {
      const [,key,skin] = selector.match(/^\[(data-field-\w+)="([ACE])"\]/)!;
      return attrs[key] === skin ? [key+'='+skin] : [];
    });
    expect(applied.sort()).toEqual(parts.filter(p=>plan[p]!=='base').map(p=>'data-field-'+p+'='+plan[p]).sort());
  }
});

it('leaves hit targets, quest timer, XP width and stair grid under game control', () => {
  for (const rule of rules) {
    const [,sel,body] = rule;
    if (body.includes('pointer-events')) expect(sel).toMatch(/::before|::after/);
    if (sel.includes('.xp-micro-fill')) expect(body).not.toContain('width');
    if (sel.includes('.quest-ring-arc')) expect(body).not.toContain('dash');
    if (sel.includes('.minimap-box')) expect(body).not.toMatch(/grid-area|display\s*:\s*none/);
  }
  expect(raw).toContain('.night-countdown');
  expect(raw).toContain('.line-guide.signal-lost');
  expect(raw).toContain('.icon-key-btn.active-skin');
  expect(raw).toContain('.icon-key-btn.muted');
});

it('covers the live countdown, abnormal condition and stair-layout controls', () => {
  const left = fieldLeft(12, 67, 45, '<span class="danger">饥饿</span>',
    objectiveCard('在雪原设立第一个家', '距天亮 12时59分'), '');
  const right = fieldRight({
    zone:{ name:'守林人木屋阁楼', threatLevel:3 }, day:12, clock:'21:48', clockIcon:'indoor',
    mapSvg:'<svg data-test-map></svg>', fn:true, stairs:true, hasCoat:true, coat:true,
    activeCoat:true, muted:true, keys:{outfit:'V', bag:'I', map:'M'},
  });
  expect(left).toContain('width:67%');
  expect(left).toContain('距天亮 12时59分');
  expect(right).toContain('hud-top-right stair-hud');
  expect(right).toContain('data-test-map');
  for (const target of ['hud-minimap-btn','btn-hud-outfit','btn-hud-inv','btn-hud-map','btn-hud-mute','btn-hud-f1']) {
    expect(right).toContain('id="' + target + '"');
  }
  for (const token of ['night-countdown','night-condition','armor-icon-stat','clock-inline','zone-meta','hud-quick-btns','minimap-box']) {
    expect(left+right).toContain(token);
    expect(raw).toContain('.'+token);
  }
});
