import { expect, it } from 'vitest';
import { fieldLeft, fieldRight, objectiveCard } from '../src/ui/field/fragments';

// Vitest replaces CSS imports with empty stubs in the Node environment.
const fsModule = 'node:fs';
const { readFileSync }: { readFileSync(path:URL, encoding:'utf8'):string } = await import(fsModule);
const raw = readFileSync(new URL('../src/ui/field/upper.css', import.meta.url),'utf8');

it('loads only the three field materials and preserves the existing typefaces', () => {
  expect(raw).toContain('paper.png');
  expect(raw).toContain('radio.png');
  expect(raw).toContain('--up-contours');
  expect(raw).not.toMatch(/font(-family)?\s*:|data-field-skin=["']?[BD]/);
  for (const skin of ['A','C','E']) expect(raw).toContain('[data-field-skin="'+skin+'"] #hud-root');
});

it('scopes every upper rule to the real corner mounts even in compact layouts', () => {
  const rules = raw.replace(/\/\*[\s\S]*?\*\//g,'').split(/[{}]/);
  const selectors = rules.filter(r => r.trim() && !r.includes(';') && !r.trim().startsWith('@'));
  expect(selectors.length).toBeGreaterThan(30);
  for (const selector of selectors) {
    expect(selector).toContain('data-field-skin');
    expect(selector).toContain('#hud-root :is(.hud-top-left,.hud-top-right)');
  }
  expect(raw).not.toMatch(/#title-root|\.hud-bottom|\.hp-sil|\.modal-|\.night-thermo/);
});

it('leaves hit targets, quest timer, XP width and stair grid under game control', () => {
  for (const rule of raw.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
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
