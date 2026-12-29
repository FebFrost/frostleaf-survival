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
const rules=[...night.matchAll(/@container \(width (<=?) (\d+)px\) \{([\s\S]*?)\r?\n\}/g)];
function geometry(w:number) {
  const css=rules.filter(([,op,b])=>op==='<'?w<+b:w<=+b).map(m=>m[3]).join('\n');
  function declarations(selector:string){
    const blocks=css.split('}').map(b=>b.trim()).filter(b=>b.startsWith(selector+' {')).map(b=>b.split('{')[1]);
    return Object.fromEntries(blocks.flatMap(b=>b.split(';').filter(d=>d.includes(':')).map(d=>d.trim().split(':'))));
  }
  const hp=declarations('.night-hud .hud-bottom-left');
  const s=Number(hp.scale??1), left=parseFloat(hp.left??'18'), bottom=parseFloat(hp.bottom??'14');
  const font=parseFloat(declarations('.night-hud .hp-sil-cur')['font-size']??'58');
  const cold=Number(declarations('.night-hud:has(.night-thermo.freezing) .hp-sil-readout').scale??1);
  const expr=hp['--hp-room']??hp['--hp-size'];
  const terms=expr?.match(/(\d+)cqw - (\d+)px/);
  const size=terms?Math.min(177,Math.max(54,w*Number(terms[1])/100-Number(terms[2]))):177;
  const limit=parseFloat(hp['--hp-limit']??'177');
  const dock=declarations('.night-hud .hud-bottom-compact');
  const ds=Number(dock.transform?.match(/scale\((.+)\)/)?.[1]??1);
  const dockTop=parseFloat(dock.bottom??'10')+ds*parseFloat(declarations('.night-hud .active-weapon-dock').height??'46');
  return {s,left,bottom,font,cold,size,limit,ds,dockTop,gap:parseFloat(hp.gap??'12')};
}

it('leaves room for the dock, freeze warning and wide tutorial through the compact breakpoints',()=>{
  expect(night).toContain('.journey-effects:has(.journey-cue:not(:empty)) ~ .night-hud .hud-bottom-left');
  const failures:number[]=[];
  for(let w=318;w<=1280;w++){
    const {s,left,bottom,font,cold,size,limit,ds,dockTop,gap}=geometry(w);
    // Reserve 3 tabular digits including italic overhang, plus hit displacement.
    const x=left+(size+gap+3)*s, digits=(1.98*font+4)*s;
    const height=(font+(w<=405?23:32.5))*s;
    const alert=w/2-(Math.max(101,.12*w)+6.4*Math.max(13,.0123*w))*ds;
    const cue=dockTop+(w<=460?23:26)*ds+2;
    if(x+digits>w/2-133*ds || x>alert ||
      (x+digits*cold>alert && bottom+height*cold+2*s>dockTop) ||
      (w<=600 ? bottom+Math.max(Math.min(size,limit)*s,height)+2*s>cue : x>w*.27))
      failures.push(w);
  }
  expect(failures).toEqual([]);
  expect([1280,960,790,640,390,320].map(width=>{
    const {size,s}=geometry(width-2);
    return Math.round(size*s);
  })).toEqual([177,145,122,117,45,29]);
});
