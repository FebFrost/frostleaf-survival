import { expect, it } from 'vitest';
import { renderTitleLoadPanel } from '../src/ui/titleLoadPanel';
import { renderSaveGrid } from '../src/ui/saveGrid';

const fsModule='node:fs';
const { readFileSync }=await import(fsModule);
const css=(file:string):string=>readFileSync(new URL('../src/ui/'+file+'.css',import.meta.url),'utf8');
const grid=css('saveGrid'), title=css('titleLoads'), surfaces=css('field/surfaces');

it.each(['A','C','E'])('pairs the %s title reader and game grid with the same material',skin=>{
  const gate='[data-field-saves="'+skin+'"] ';
  const body=' > .modal-box[data-page="saves"] > .modal-body';
  const game=gate+'#modal-root > .bag-shell:not(.field-pause)'+body;
  const reader=gate+'dialog.title-loads[open]'+body;
  expect(surfaces.replaceAll('\r','')).toContain(game+',\n'+reader+' {');
  const material=surfaces.split(reader+' {')[1].split('}')[0];
  expect(material).toContain({A:'paper.png',C:'radio.png',E:'data:image/svg+xml'}[skin]);
  expect(grid).toContain(gate+'.modal-box[data-page="saves"]');
});

it.each(['night','prototype'] as const)('shows compact, distinct badges on both %s pages',mode=>{
  for (const page of [0,1]) {
    const html=renderTitleLoadPanel({mode,page,slots:[],allowPrototype:true});
    const badges=[...html.matchAll(/class="save-badge" role="img" title="([^"]+)" aria-label="\1">\s*<svg aria-hidden="true"[^>]*>(.*?)<\/svg>\s*(\d+)\s*<\/span>/gs)];
    const count=mode==='prototype' && page===1 ? 9 : 10;
    expect(badges).toHaveLength(count);
    expect(badges[0][1]).toMatch(/^自动存档/);
    expect(badges[0][3]).toBe(mode==='night'?'00':'18');
    expect(badges[0][2]).not.toBe(badges[1][2]);
    badges.slice(1).forEach((badge,i)=>{
      expect(badge[1]).toMatch(/^手动存档/);
      expect(badge[3]).toBe(String(page*9+i+1).padStart(2,'0'));
    });
    expect(html.replace(/<[^>]+>/g,'')).not.toMatch(/自动存档|手动存档|无封面/);
  }
});

it('uses one corner rule for the save frame, badges, actions, and cover mask',()=>{
  for (const [skin,radius] of Object.entries({A:3,C:5,E:13})) {
    const rule=grid.split('[data-field-saves="'+skin+'"] .modal-box[data-page="saves"] {')[1].split('}')[0];
    expect(rule).toContain('--save-radius:'+radius+'px');
  }
  expect(grid).toMatch(/:is\(\.save-card,\.save-badge,button,[^{]+\{\s*border-radius:var\(--save-radius,1px\)/);
  expect(title).toContain('border-radius:var(--save-radius,1px)');
  expect(grid).toMatch(/\.save-image:has\(img\)::after\s*\{[^}]*border-radius:inherit/);
});

it('keeps missing images silent, with slot details and enabled feedback only where loadable',()=>{
  const saved={slot:'manual',zoneName:'守林人木屋',savedAt:'2026/12/29 12:45:09'};
  const html=renderTitleLoadPanel({mode:'night',page:0,slots:[saved],allowPrototype:true});
  const game=renderSaveGrid({page:0,pages:1,cards:[{...saved,title:'手动存档 01',actions:''}]});
  for(const page of [game,html]){
    expect(page).toContain('<div class="save-image" aria-hidden="true"></div>');
    expect(page).toContain(saved.zoneName+'<small>'+saved.savedAt+'</small>');
    expect(page).not.toContain('无封面');
  }
  expect(html.match(/data-loadable/g)).toHaveLength(1);
  expect(title).toContain('.save-card[data-loadable]:is(:hover,:focus-within)');
  expect(grid).toContain('.save-image:empty { display:none; }');
  expect(grid).toContain('.save-image:has(img)::after');
});

it('uses a complete focus outline and avoids weighted single edges on save buttons and cards',()=>{
  expect(grid+title).not.toMatch(/border-(left|bottom|top):|inset 3px 0|signal-red/);
  expect(grid).toMatch(/button:focus-visible\s*\{\s*outline:2px solid/);
  expect(css('bag')).not.toMatch(/\.save-card[^{]*\{[^}]*border-left/);
  expect(surfaces).toContain('box-shadow: var(--save-hover,');
  expect(grid).toContain('--save-hover:');
});

it('reserves room for four-character confirmation actions, including with a 17px scrollbar',()=>{
  expect(grid).toContain('@container (width < 610px)');
  expect(grid).toContain('grid-template-columns:repeat(2,minmax(0,1fr))');
  expect(grid).toContain('grid-template-columns:minmax(0,1fr) minmax(4.6em,1fr)');
  expect(grid).toContain('overflow-y:auto');
  expect(title).toContain('@media (height < 340px)');
  expect(grid).toContain('@container (width < 430px)');
  for(const width of [320,390,499,610,645,890,1280,1920]){
    for(const titlePage of [false,true]){
      const w=titlePage?Math.min(1200,width*.96):Math.min(width,1280)-2;
      const cols=w<610?2:5;
      const panel=w*(titlePage?1:w<=610 ? .99 : .94);
      const inner=panel-2-2*Math.max(8,.015*w)-17;
      const content=w<890?inner:Math.min(inner,.81*w);
      const cell=(content-(cols-1)*Math.max(5,.0075*w))/cols;
      const font=Math.max(11,Math.min(17,.0115*w));
      const buttons=cell-2-2*Math.max(4,.0048*w)-4;
      expect(buttons-4.6*font).toBeGreaterThan(2*font+2);
      expect(4.6*font).toBeGreaterThan(4*font+2);
    }
  }
});
