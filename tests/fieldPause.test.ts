import { expect, it } from 'vitest';
import { pausePanel } from '../src/ui/field/fragments';
import { fieldAttributes, uniformFieldPlan } from '../src/ui/field/theme';

// Vitest stubs stylesheets under Node. Read the two source files directly.
const fsModule='node:fs';
const {readFileSync}:{readFileSync(path:URL,encoding:'utf8'):string}=await import(fsModule);
const css=readFileSync(new URL('../src/ui/field/pause.css',import.meta.url),'utf8');
const dialog=readFileSync(new URL('../src/ui/settingsDialog.ts',import.meta.url),'utf8');

it.each([true,false])('uses the same focus order and controls in the real pause sheet (night=%s)',night=>{
  const markup = pausePanel(night);
  expect(markup).toContain('modal-backdrop field-pause');
  expect(markup).toContain('继续 [Esc]');
  expect(markup).toContain(night?'存档管理':'快速存档（槽位 #1）');
  expect([...markup.matchAll(/id="btn-pause-([a-z]+)"/g)].map(m=>m[1])).toEqual(['resume','settings','save','title']);
  expect(markup.match(/class="field-pause-icon"/g)).toHaveLength(4);
  expect(css).toContain(':hover,:focus-visible,.is-preview-focus,.is-selected');
  expect(css).not.toMatch(/pointer-events:\s*none[^}]*\.tac-btn|font-family\s*:|#title-root|#hud-root/);
});

it('limits dialog styling to the pause menu and leaves original title settings alone',()=>{
  expect(dialog).toContain('document.body.append(dialog)');
  expect(dialog).toContain("dialog.className = 'settings'");
  const selectors=css.split('\n').filter(line=>line.includes('dialog.settings'));
  expect(selectors.length).toBeGreaterThan(10);
  for(const line of selectors){
    expect(line).toContain(':has(#modal-root .field-pause) body > dialog.settings');
  }
});

it('scopes every selector, including compact layouts, to just its own part',()=>{
  const roots = css.matchAll(/(html)?(:is\(\[data-field-[^)]+\)|\[data-field-[^\]]+\])(:has\(#modal-root \.field-pause\) body > dialog\.settings| #modal-root \.field-pause)/g);
  let checked = 0;
  for(const [,html,attrs,target] of roots){
    const settings = target.includes('dialog.settings');
    expect(Boolean(html)).toBe(settings);
    for(const [attr] of attrs.matchAll(/\[data-field-[^\]]+\]/g)){
      expect(attr).toMatch(settings ? /^\[data-field-settings="[ACE]"\]$/ : /^\[data-field-pause="[ACE]"\]$/);
      checked++;
    }
  }
  expect(css.match(/data-field-/g)).toHaveLength(checked);
});

const skins = ['base','A','C','E'] as const;
const ink = {base:undefined,A:'#302c21',C:'#fff4cd',E:'#113b41'};
// The shared palette is followed by C and E overrides in cascade order.
const palettes = [...css.matchAll(/^(.+?) #modal-root \.field-pause, html(.+?):has\(#modal-root \.field-pause\) body > dialog\.settings \{\s*--fp-ink:(#[\da-f]+);/gm)];
it.each(skins)('resolves pause %s independently of all four settings choices',pause=>{
  for(const settings of skins){
    const attrs = fieldAttributes({...uniformFieldPlan('base'),pause,settings});
    const appliedInk = (side:1|2) => palettes.filter(rule=>
      [...rule[side].matchAll(/\[(data-field-[a-z]+)="([ACE])"\]/g)].some(([,key,value])=>attrs[key]===value)
    ).at(-1)?.[3];
    expect([appliedInk(1),appliedInk(2)]).toEqual([ink[pause],ink[settings]]);
  }
});

it('keeps the three distinct control surfaces and short-stage fallbacks',()=>{
  expect(css).toContain("url('/ui-skins/paper.png')");
  expect(css).toContain('grid-template-columns:31% minmax(0,1fr)');
  expect(css).toContain("url('/ui-skins/radio.png')");
  expect(css).toContain('var(--fp-station,12%)');
  expect(css).toContain('data:image/svg+xml');
  expect(css).toContain('display:grid !important');
  expect(css).toContain('container:field-stop / size');
  expect(css).toContain('@container field-stop (width < 580px)');
  expect(css).toContain('@media (max-height:490px)');
});
