import { expect, it } from 'vitest';
import { WEAPON_DEFS } from '../src/data/items';
import { previewWeaponDock, weaponDock } from '../src/ui/field/weaponDock';

it.each([0,1,2,3])('uses a single active icon for state %i', state => {
  const icon = ['axe','pistol','pistol','grenade'][state];
  const html=previewWeaponDock(state);
  expect(html.match(/class="active-slot-num"/g)).toHaveLength(1);
  expect(html.match(/weapon-ghost night-cycle/g)).toHaveLength(2);
  expect(html).toContain('./assets/ui/'+icon+'.png');
  expect(html).not.toMatch(/data-slot|左键|挥砍|近战|投掷准备|hud-bottom-compact|night-thermo/);
});

it('shows magazine capacity and real reload wording without a fake percentage',()=>{
  const ready=previewWeaponDock(1), loading=previewWeaponDock(2);
  expect(ready.match(/class="ammo-pip"/g)).toHaveLength(WEAPON_DEFS.pistol.magSize!);
  expect(ready).toContain('手枪弹');
  expect(loading.match(/class="ammo-pip empty"/g)).toHaveLength(WEAPON_DEFS.pistol.magSize!);
  expect(loading).toContain('装填中');
  expect(loading).not.toContain('%');
  expect(previewWeaponDock(3)).toContain('×2');
});

it('keeps custom bindings, current rounds, ghost cycling and the unarmed fallback',()=>{
  const view={weapon:WEAPON_DEFS.mp5,name:'步枪',slot:'3·X',mag:7,reserve:43,
    ammo:'步枪弹',reloading:false,cycle:true,ghosts:true,switching:true};
  const html=weaponDock(view);
  expect(html).toContain('3·X');
  expect(html).toContain('/ 43');
  expect(html.match(/class="ammo-pip"/g)).toHaveLength(7);
  expect(html.match(/class="ammo-pip empty"/g)).toHaveLength(23);
  expect(html.match(/night-cycle visible/g)).toHaveLength(2);
  expect(html).toContain('active-weapon-dock switching');
  const fists=weaponDock({...view,weapon:null,name:'徒手',slot:'',cycle:false});
  expect(fists).toContain('徒手');
  expect(fists).not.toMatch(/night-cycle|ammo-mag|出拳|近战/);
});
