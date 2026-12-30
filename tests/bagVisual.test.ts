import {expect,it} from 'vitest';

// CSS imports are stubbed in the Node environment.
const fsModule='node:fs';
const {readFileSync}=await import(fsModule);
const css=(file:string):string=>readFileSync(new URL('../src/ui/'+file+'.css',import.meta.url),'utf8');
const bag=css('bag'),hud=css('styles');
function rule(sheet:string,selector:string) {
  const body=sheet.split(selector+' {')[1]?.split('}')[0];
  expect(body,selector).toBeTruthy();
  return body.replaceAll(/\s/g,'');
}

it('keeps cell, category, journal tab and HUD unread dots flat and solid',()=>{
  const mark=rule(bag,'.bag-cell.unread::after,.bag-rack nav button[data-unread]::before,.bag-shell [data-quest-unread]::after');
  const badge=rule(hud,'.unread-dot')+rule(hud,'.unread-badge.has-unread .unread-dot');
  for(const dot of [mark,badge]){
    expect(dot).toContain('border-radius:50%');
    expect(dot).toContain('background:var(--signal-red-bright)');
    expect(dot).not.toMatch(/gradient|shadow|outline|filter|border:|opacity:/);
  }
  expect(mark).toContain('width:var(--dot);height:var(--dot)');
  expect(mark).toContain('pointer-events:none');
  expect(badge).toContain('width:6px;height:6px');
  expect(rule(hud,'.unread-badge.has-unread')).toContain('text-shadow:none');
  expect(css('field/upper')).not.toContain('.unread-dot');
  for(const state of ['button','button:hover','button[aria-pressed=true]'])
    expect(rule(bag,'.bag-rack nav '+state)).not.toContain('opacity:');
});

it('uses the page radius for boxes and retains non-interactive drag corners',()=>{
  const shared=bag.match(/\.bag-shell :is\(([^)]+)\)\s*\{\s*border-radius:var\(--save-radius,var\(--fs-radius,1px\)\)/);
  for(const box of ['.bag-cell','.bag-context','.bag-info','.bag-actions .tac-btn','kbd'])
    expect(shared?.[1].split(',')).toContain(box);
  expect(bag).not.toMatch(/border-(?:top|bottom)-(?:left|right)-radius/);
  expect(bag).toContain('.bag-gear .bag-target::after { pointer-events:none }');
  expect(bag).toContain('.bag-cell.unread em { right:calc(var(--dot) + 2 * var(--inset)) }');
});
