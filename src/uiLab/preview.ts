import { mountLive } from './live';
import { renderMenus } from './menus';
import { renderHud } from './hud';
import { renderEvents } from './events';
import { renderPanels } from './panels';
import { renderScene } from './scenes';
import type { View } from './catalog';

let seq = 0;
export function paint(host:HTMLElement, view:View) {
  const {area,skin,scene,state}=view;
  if(typeof area!=='number') {
    mountLive(host,skin,scene,area,state);
    return;
  }
  // Only secondary reference drawings use the earlier SVG studies.
  if(skin==='base') return;
  const render=area===3?renderMenus:area<10?renderHud:area<=12?renderEvents:renderPanels;
  const prefix='Study'+(++seq);
  host.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1280 720" aria-hidden="true">
    ${renderScene(scene,prefix+'G',area,state)}${render(area,skin,state,prefix+'U')}</svg>`;
}
