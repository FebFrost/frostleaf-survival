import {expect,it,vi} from 'vitest';
import {HudController} from '../src/ui/hud';

vi.mock('../src/ui/whiteLine',()=>({renderRail:vi.fn()}));
vi.mock('../src/firstNight/rime',()=>({makeRime:()=>''}));

// Exercise the real routing and cleanup without starting a game or a renderer.
function fixture(root:object|null) {
  const hud:HudController=Object.create(HudController.prototype);
  const skip=()=>{};
  Object.assign(hud,{
    modalRoot:root,renderInventoryModal:skip,renderRecipeModal:skip,renderQuestBoardModal:skip,
    renderMapModal:skip,renderPasscodeModal:skip,renderLoreModal:skip,renderDialogueModal:skip,
    renderDebugModal:skip,renderPauseModal:skip,bindModalClose:skip,notifyBlocking:skip,forceHudRefresh:skip,
  });
  return hud;
}

it('routes modal styles on every redraw and drops old markers for pause, inventory and closed panels',()=>{
  const attrs=new Map<string,string>();
  const hud=fixture({setAttribute:attrs.set.bind(attrs),removeAttribute:attrs.delete.bind(attrs)});
  for (const [kind,part] of [
    ['workbench','craft'],['merchant','shop'],['quest_board','board'],['map','map'],
    ['passcode','passcode'],['lore','lore'],['dialogue','story'],['rail','story'],
    ['debug','travel'],['pause',undefined],['map','map'],['inventory',undefined],
  ] as const) {
    hud.activeModal=kind;
    hud['renderModal']();
    expect(attrs.get('data-field-panel')).toBe(part);
  }
  hud.activeModal='debug';
  hud['renderModal']();
  hud.closeModal();
  expect(attrs.size).toBe(0);
});

it.each([{},null])('retains support for minimal modal sinks without attribute APIs',root=>{
  const hud=fixture(root);
  hud.activeModal='map';
  hud['renderModal']();
  hud.closeModal();
  expect(hud.activeModal).toBeNull();
});
