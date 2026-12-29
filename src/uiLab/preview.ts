import { mountLive } from './live';
import { renderMenus } from './menus';
import { renderEvents } from './events';
import { renderPanels } from './panels';
import { renderScene } from './scenes';
import type { View } from './catalog';
import type { FieldPlan } from '../ui/field/theme';

let seq = 0;
export function paint(host:HTMLElement, view:View, plan?:FieldPlan) {
  const {area,skin,scene,state}=view;
  if(area===8 || area===9 || area===14) {
    mountLive(host,plan ?? skin,scene,area===8?'weapon':area===9?'temperature':'records',state);
    return;
  }
  if(typeof area!=='number') {
    mountLive(host,plan ?? skin,scene,area,state);
    return;
  }
  // Only secondary reference drawings use the earlier SVG studies.
  if(host.shadowRoot) host.shadowRoot.innerHTML='<slot></slot>';
  if(skin==='base') { host.innerHTML=''; return; }
  const render=area===3?renderMenus:area<=12?renderEvents:renderPanels;
  const prefix='Study'+(++seq);
  host.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1280 720" aria-hidden="true">
    ${renderScene(scene,prefix+'G',area,state)}${render(area,skin,state,prefix+'U')}</svg>`;
}
