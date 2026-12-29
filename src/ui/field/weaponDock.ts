import type { WeaponDef } from '../../core/types';
import { ITEM_DEFS, WEAPON_DEFS } from '../../data/items';
import { NIGHT_ITEM_NAMES } from '../../firstNight/pickupReceipt';

interface WeaponView {
  weapon: WeaponDef | null;
  name: string;
  slot: string;
  mag: number;
  reserve: number;
  ammo?: string;
  grenades?: number;
  reloading: boolean;
  cycle: boolean;
  ghosts?: boolean;
  switching?: boolean;
  title?: string;
  icon?: string;
}

function readout(v: WeaponView) {
  if (v.grenades !== undefined) {
    return `<div class="night-stock"><span>${v.name}</span><strong class="chroma-hud">×${v.grenades}</strong></div>`;
  }
  const w = v.weapon;
  if (w?.type !== 'ranged' || !w.magSize) {
    return `<div class="chroma-hud" style="font-family:var(--font-display);font-size:14px;font-weight:900;color:#ffffff;line-height:1.1;letter-spacing:0.6px;">${v.name}</div>`;
  }
  const pips = Array.from({length:Math.min(w.magSize,30)}, (_,i) =>
    `<span class="ammo-pip${i<v.mag?'':' empty'}"></span>`).join('');
  const label = v.ammo
    ? `<span class="night-ammo">${v.reloading?'装填中':v.ammo}</span>`
    : v.reloading?'RELOAD':w.id.toUpperCase();
  return `<div class="ammo-top-line">
    <div><span class="ammo-mag chroma-hud">${v.mag}</span><span class="ammo-res">/ ${v.reserve}</span></div>
    <span class="ammo-label${v.reloading?' loading':''}" style="font-family:var(--font-mono);font-size:10px;color:${v.reloading?'#f5c445':'#ff4754'};font-weight:800;">${label}</span>
  </div><div class="ammo-pips">${pips}</div>`;
}

// Live HUD reattaches its preloaded images and handlers after mounting.
export function weaponDock(v: WeaponView): string {
  const visible = v.ghosts?' visible':'';
  const side = (label:string) => v.cycle
    ? `<button type="button" class="weapon-ghost night-cycle${visible}" aria-label="${label}"></button>`
    : `<div class="weapon-ghost${visible}"></div>`;
  const kind = v.grenades !== undefined?' night-grenade':!v.weapon?' night-unarmed':'';
  const melee = v.grenades === undefined && v.weapon?.type !== 'ranged';
  return `<div class="weapon-carousel-stage">
    ${side('上一件武器')}
    <div class="active-weapon-dock${v.switching?' switching':''}${kind}" id="active-weapon-dock"${v.title?` title="${v.title}"`:''}>
      <div class="active-weapon-icon-wrap"><span class="active-slot-num">${v.slot}</span>${v.icon?`<img src="${v.icon}" alt="${v.name}">`:''}</div>
      <div class="active-weapon-meta"${melee?' style="min-width:86px;"':''}>${readout(v)}</div>
    </div>
    ${side('下一件武器')}
  </div>`;
}

export function previewWeaponDock(state:number):string {
  const id = state===0?'axe':state===3?'grenade':'pistol';
  const weapon = id==='grenade'?null:WEAPON_DEFS[id];
  return weaponDock({
    weapon, name:NIGHT_ITEM_NAMES[id], icon:weapon?.icon ?? ITEM_DEFS.grenade.icon,
    slot:String(weapon?.slot ?? 4), cycle:true, reloading:state===2,
    mag:state===2?0:weapon?.magSize ?? 0, reserve:16,
    ammo:weapon?.ammoId && NIGHT_ITEM_NAMES[weapon.ammoId],
    grenades:id==='grenade'?2:undefined,
  });
}
