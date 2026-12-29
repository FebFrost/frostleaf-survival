import { expect, it } from 'vitest';
import { pausePanel } from '../src/ui/field/fragments';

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
  expect(new Set([...css.matchAll(/data-field-skin="(.)"/g)].map(m=>m[1]))).toEqual(new Set(['A','C','E']));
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
