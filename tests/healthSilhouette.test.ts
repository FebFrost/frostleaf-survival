import { expect, it } from 'vitest';
import { healthSilhouette } from '../src/ui/field/fragments';

// Vitest stubs CSS imports in Node.
const fsModule='node:fs';
const fs=await import(fsModule);
const base:string=fs.readFileSync(new URL('../src/ui/styles.css',import.meta.url),'utf8');
const night:string=fs.readFileSync(new URL('../src/firstNight/hudExtras.css',import.meta.url),'utf8');

it('sizes the square JK-05 mask independently from the hit and critical animations',()=>{
  const block=base.split('.hp-sil-box {')[1].split('}')[0];
  expect(base).toContain('--hp-size: 177px');
  expect(block).toContain('width: var(--hp-size)');
  expect(block).toContain('height: var(--hp-size)');
  expect(block).not.toMatch(/transform:|scale:/);
  for(const token of ['animation: hpHudHitShake','animation: hpCriticalSilPulse',
    'height: var(--hp-pct','height: var(--trail-pct','opacity: var(--edge-vis','mask-size: contain'])
    expect(base).toContain(token);
  const hit=healthSilhouette(24,120,20,75,1,true);
  for(const token of ['生命值 24 / 120','is-hit','is-critical','--hp-pct: 20.00%',
    '--trail-pct: 75.00%','--edge-vis: 1','frostleaf_hp_silhouette.png'])
    expect(hit).toContain(token);
  expect(healthSilhouette(120,120,100,100,0,false)).toContain('is-full');
});

// Read the production container thresholds and lengths. This is a geometry
// budget for the first-night dock, not a font renderer or a screenshot test.
const rules=[...night.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/@container \(width (<=?) (\d+)px\) \{([\s\S]*?)\r?\n\}/g)];
function baseRule(selector:string, prop:string) {
  const block=base.split(selector+' {')[1].split('}')[0];
  return block.split(prop+':')[1].split(';')[0].trim();
}
function geometry(w:number) {
  const css=rules.filter(([,op,b])=>op==='<'?w<+b:w<=+b).map(m=>m[3]).join('\n');
  function declarations(selector:string){
    const blocks=css.split('}').map(b=>b.trim()).filter(b=>b.startsWith(selector+' {')).map(b=>b.split('{')[1]);
    return Object.fromEntries(blocks.flatMap(b=>b.split(';').filter(d=>d.includes(':')).map(d=>d.trim().split(':'))));
  }
  const hp=declarations('.night-hud .hud-bottom-left');
  const s=Number(hp.scale??1), left=parseFloat(hp.left??'18'), bottom=parseFloat(hp.bottom??'14');
  const value=declarations('.night-hud .hp-sil-cur')['font-size']??baseRule('.hp-sil-cur','font-size');
  const fluid=value.match(/(min|max)\((\d+)px, ([\d.]+)cqw - (\d+)px\)/);
  const font=fluid?(fluid[1]==='min'?Math.min:Math.max)(+fluid[2],w*Number(fluid[3])/100-Number(fluid[4])):parseFloat(value);
  const max=parseFloat(declarations('.night-hud .hp-sil-max-val')['font-size']??baseRule('.hp-sil-max-val','font-size'));
  const inset=declarations('.night-hud .hp-sil-readout')['margin-left']??baseRule('.hp-sil-readout','margin-left');
  const offset=Number(inset.match(/-\.\d+/)![0]);
  const cold=Number(declarations('.night-hud:has(.night-thermo.freezing) .hp-sil-readout').scale??1);
  const expr=hp['--hp-room']??hp['--hp-size'];
  const terms=expr?.match(/(\d+)cqw - (\d+)px/);
  const size=terms?Math.min(177,Math.max(54,w*Number(terms[1])/100-Number(terms[2]))):177;
  const limit=parseFloat(hp['--hp-limit']??'177');
  const dock=declarations('.night-hud .hud-bottom-compact');
  const ds=Number(dock.transform?.match(/scale\((.+)\)/)?.[1]??1);
  const dockTop=parseFloat(dock.bottom??'10')+ds*parseFloat(declarations('.night-hud .active-weapon-dock').height??'46');
  const shift=declarations('.night-hud .hp-sil-max-row').translate??baseRule('.hp-sil-max-row','translate');
  return {s,left,bottom,font,max,cold,size,limit,ds,dockTop,offset,maxShift:shift==='none'?0:parseFloat(shift)};
}

it('keeps horizontal placement and numeral bearings for one to three digits',()=>{
  const {size,font,max,offset}=geometry(1280);
  expect([size,font,max]).toEqual([177,87,27]);
  expect(baseRule('.hud-bottom-left','gap')).toBe('0');
  expect(baseRule('.hp-sil-readout','align-self')).toBe('flex-start');
  // 512px JK-05 PNG at alpha >=128, projected to 177px. Right edge
  // at y=90..100 is 116px; at the original y=110..130 it was 129px.
  // Bahnschrift tnum glyphs 951..960: xMin 90..208 / 2048 em.
  for(const bearing of [90,135,208]){
    const before=size+12+58*bearing/2048-129;
    const after=size*(1+offset)+font*bearing/2048-116;
    expect(Math.abs(after-before/2)).toBeLessThan(3);
  }
  for(const hp of [1,24,120]){
    const html=healthSilhouette(hp,120,hp/1.2,100,1,true);
    expect(html).toContain(`class="hp-sil-cur">${hp}<`);
    expect(html).toContain('class="hp-sil-max-val">120<');
  }
});

function readoutTop(size:number) {
  const css=baseRule('.hp-sil-readout','padding-top');
  const [,cap,slope,subtract]=css.match(/^min\((\d+)px, var\(--hp-size\) \* ([\d.]+) - (\d+)px\)$/)!;
  return Math.min(+cap,size*Number(slope)-Number(subtract));
}

it('lowers the full readout 40 CSS px on the capped stage without moving the mask',()=>{
  const stageWidth=parseFloat(baseRule('#game-stage','max-width'));
  const stageHeight=parseFloat(baseRule('#game-stage','max-height'));
  expect([stageWidth,stageHeight]).toEqual([1280,720]);
  const border=parseFloat(baseRule('#game-stage','border'));
  for(const [width,height] of [[1920,1080],[1280,720],[1920,540],[960,540],[790,444]]){
    const inner=Math.min(width,height*16/9,stageWidth)-2*border;
    const {size,font,max,bottom,s}=geometry(inner);
    const top=readoutTop(size);
    const divider=parseFloat(baseRule('.hp-sil-divider','height'))+2*parseFloat(baseRule('.hp-sil-divider','margin'));
    const gap=bottom+(size-top-font-divider-max)*s;
    expect(size).toBe(177);
    expect((top-10)*s).toBeCloseTo(inner>=1030?40:inner>=790?32.8:27.6);
    expect(gap).toBeGreaterThanOrEqual(bottom);
    if(height>=720) expect(gap).toBeCloseTo(16.97);
  }
  for(let size=118;size<=177;size++){
    const height=readoutTop(size)+Math.min(87,size*.5)+10.5+Math.min(27,size*.16);
    expect(height).toBeLessThanOrEqual(size);
  }
});

it('clears the silhouette tip with only the maximum row and preserves the compact layout',()=>{
  const {maxShift}=geometry(1278);
  expect(maxShift).toBe(8);
  expect([318,390,600,601].map(w=>geometry(w).maxShift)).toEqual([0,0,0,8]);
  for(const selector of ['.hp-sil-readout','.hp-sil-cur','.hp-sil-divider']){
    expect(base.split(selector+' {')[1].split('}')[0]).not.toContain('translate:');
  }
  expect(base.split('.hp-sil-max-row {')[1].split('}')[0]).not.toMatch(/margin|padding|width/);
});

it('leaves room for the dock, freeze warning and wide tutorial through the compact breakpoints',()=>{
  expect(night).toContain('.journey-effects:has(.journey-cue:not(:empty)) ~ .night-hud .hud-bottom-left');
  const failures:number[]=[];
  for(let w=318;w<=1280;w++){
    const {s,left,bottom,font,max,cold,size,limit,ds,dockTop,offset,maxShift}=geometry(w);
    // Reserve 3 tabular digits including italic overhang, plus hit displacement.
    const x=left+(size*(1+offset)+3)*s;
    const digits=Math.max(1.98*font+4,maxShift+20+1.98*max)*s;
    const height=(font+max+(w<=405?4.5:w<=600?9.5:13.5))*s;
    const alert=w/2-(Math.max(101,.12*w)+6.4*Math.max(13,.0123*w))*ds;
    const cue=dockTop+(w<=460?23:26)*ds+2;
    const overflow=w>600 && readoutTop(size)+font+10.5+max>size;
    if(overflow || x+digits>w/2-133*ds || x>alert ||
      (x+digits*cold>alert && bottom+height*cold+2*s>dockTop) ||
      (w<=600 ? bottom+Math.max(Math.min(size,limit)*s,height)+2*s>cue : x+digits>w*.27))
      failures.push(w);
  }
  expect(failures).toEqual([]);
  expect([1280,960,790,640,390,320].map(width=>{
    const {size,s}=geometry(width-2);
    return Math.round(size*s);
  })).toEqual([177,145,122,117,45,29]);
});
