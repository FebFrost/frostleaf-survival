import { cropFor, family, hudIds, styles, type Choice, type Picks } from './catalog';
import { renderMenus } from './menus';
import { renderHud } from './hud';
import { renderEvents } from './events';
import { renderPanels } from './panels';
import { renderScene } from './scenes';

export interface Sample extends Choice { id:number; scene:number; state:number }
export function preview(sample:Sample, prefix:string, crop:boolean, mix?:Picks):string {
  const {id,state,scene,font}=sample;
  const view = (!mix && crop && cropFor(id,state)) || '0 0 1280 720';
  const svgFont = (i:number)=>family(i).replaceAll('"','&quot;');
  const layers = (mix ? hudIds : [id]).map(n=>{
    const c = mix?.[n] ?? sample;
    const render = n<=3 ? renderMenus : n<=9 ? renderHud : n<=12 ? renderEvents : renderPanels;
    const inner = render(n,styles[c.style][0],n===id ? state : 0,prefix+'U'+n+'X');
    return `<g font-family="${svgFont(c.font)}">${inner}</g>`;
  });
  const [x,y,w,h]=view.split(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${view}" font-family="${svgFont(font)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs><clipPath id="${prefix}Frame"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath></defs>
    <g clip-path="url(#${prefix}Frame)">${renderScene(scene,prefix+'G',mix?0:id,mix?0:state)}${layers.join('')}</g></svg>`;
}
