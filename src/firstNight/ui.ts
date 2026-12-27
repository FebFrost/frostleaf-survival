import { makeRime } from './rime';
import '../ui/styles.css';
import './night.css';
import type { GameEvent, WeaponId } from '../core/types';
import { keyLabel as key, settings } from '../engine/settings';
import type { SoundEngine } from '../engine/audio';
import { openSettings } from '../ui/settingsDialog';
import { SNOW_SAMPLES, randomSnowSeed } from './snow';
import { equippedId, equipWeapon, handWeapon, assignHand } from './combat';
import { temperatureBand, temperatureTrend, hungerBand, FROST_THRESHOLD } from './survival';
import type { FirstNightWorld } from './world';
import { NIGHT_SLOTS, type NightSlot } from './contracts';
import { mountNightBag } from './nightBag';
import { nightMap, localRoute } from './uiMap';

type Panel = 'pause' | 'map' | 'inventory' | 'load' | null;
const weapons: WeaponId[] = ['axe', 'pistol', 'mp5', 'crowbar'];
const names = { axe:'手斧', pistol:'手枪', mp5:'步枪', crowbar:'撬棍' };
const btn = (action:string, text:string, disabled=false, cls='') =>
  `<button class="${cls}" data-do="${action}" ${disabled ? 'disabled' : ''}>${text}</button>`;
const pic = (id:string) => `<img src="./assets/ui/${id}.png" alt="">`;
const escapeText = (value:unknown) => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const time = (n:number) => [Math.floor(n/60), n%60].map(v => String(v).padStart(2,'0')).join(':');

export class FirstNightUI {
  titleOpen = true;
  activeModal: Panel = null;
  onUiBlockingChanged?: (value:boolean) => void;
  private title = document.getElementById('title-root')!;
  private hud = document.getElementById('hud-root')!;
  private modal = document.getElementById('modal-root')!;
  private toast = document.getElementById('toast-root')!;
  private seed:number = SNOW_SAMPLES[0].seed;
  private intensity = 1;
  private prevHp = 0;
  private last = new Map<string,string>();
  private rime = makeRime();
  private frostTime = 0;
  private tick = 0;

  constructor(private world:FirstNightWorld, private sound:SoundEngine) {
    for (const root of [this.title,this.modal,this.hud,this.toast]) {
      root.classList.add('fn');
      root.onclick = event => {
        const target = (event.target as Element).closest<HTMLButtonElement>('button[data-do]');
        if (target) {
          target.blur();
          this.click(target.dataset.do!);
        }
      };
    }
    this.renderTitle();
  }

  isBlocked() { return this.titleOpen || !!this.activeModal; }
  togglePauseOrClose() {
    if (this.activeModal === 'load') this.show(this.titleOpen ? null : 'pause');
    else if (!this.titleOpen) this.show(this.activeModal ? null : 'pause');
  }
  toggleInventory() { if (!this.titleOpen) this.show(this.activeModal === 'inventory' ? null : 'inventory'); }
  toggleMap() { if (!this.titleOpen) this.show(this.activeModal === 'map' ? null : 'map'); }
  toggleDebug() { if (!this.titleOpen) this.show('pause'); }

  private renderTitle() {
    const has = NIGHT_SLOTS.some(slot => this.world.saveInfo(slot));
    this.title.onkeydown = e => { if (e.code === 'Tab') e.stopPropagation(); };
    this.title.innerHTML = `<div class="night-title">
      <div class="night-brand"><small>01　 /　 NORTHBOUND</small>
        <h1>第一夜</h1><p>收集物资　／　安家　／　等到天亮</p></div>
      <div class="night-launch">
        <small>雪原种子　 /　 SEED</small>
        <div class="night-options">${SNOW_SAMPLES.map(s => btn('seed:'+s.seed,s.name,false,this.seed===s.seed?'chosen':'')).join('')}${btn('random','随机 ↻')}</div>
        <input type="number" aria-label="雪原种子" min="1" max="4294967295" value="${this.seed}">
        <small>失温速度</small>
        <div class="night-options">${['缓慢','标准','严寒'].map((s,i)=>btn('cold:'+i,s,false,this.intensity===[.5,1,2][i]?'chosen':'')).join('')}</div>
        ${btn('new','开始第一夜　→',false,'gold')}
        <div class="night-options">${btn('continue','继续旅程',!has)}${btn('load','读取存档',!has)}</div>
        <div class="night-options">${btn('settings','游戏设置')}<a href="./">返回原版 ↗</a></div>
      </div>
      <div class="night-note">独立存档　 /　 新旅程会更新自动存档</div>
    </div>`;
    const input = this.title.querySelector('input')!;
    input.oninput = () => {
      if (input.checkValidity() && input.value) this.seed = input.valueAsNumber;
      this.title.querySelectorAll('[data-do^="seed:"]').forEach(el => el.classList.toggle('chosen',el.getAttribute('data-do') === 'seed:'+input.value));
    };
    input.required = true;
  }

  private enterGame() {
    this.titleOpen = false;
    this.title.replaceChildren();
    this.toast.replaceChildren();
    this.prevHp = this.world.player.hp;
    this.frostTime = 0;
    this.mountHud();
    this.show(null);
  }

  private click(action:string) {
    const w = this.world;
    if (!this.titleOpen && w.player.dead && /^(inventory|map|medicine|eat|coat|equip|main|off|grenade)(:|$)/.test(action)) return;
    this.sound.unlock();
    if (action === 'settings') {
      openSettings(this.sound, () => {
        if (!this.titleOpen) this.show('pause');
      });
      return;
    }
    this.sound.play('ui_click',.38);
    const [cmd, arg] = action.split(':');
    switch(cmd) {
      case 'seed': this.seed = Number(arg); return this.renderTitle();
      case 'random': this.seed = randomSnowSeed(); return this.renderTitle();
      case 'cold': this.intensity = [.5,1,2][Number(arg)]; return this.renderTitle();
      case 'new':
      case 'continue':
        if (cmd === 'new') {
          if (!this.title.querySelector('input')!.reportValidity()) return;
          w.startNew(this.seed,this.intensity);
        } else if (!w.continueGame(arg as NightSlot | undefined)) return this.notify('无法读取该存档');
        return this.enterGame();
      case 'title':
        this.titleOpen = true;
        this.hud.replaceChildren();
        this.toast.replaceChildren();
        this.renderTitle();
        return this.show(null);
      case 'back': return this.togglePauseOrClose();
      case 'pause': case 'inventory': case 'map': case 'load': return this.show(cmd);
      case 'eat': if (!w.eat()) this.notify('当前无需进食'); break;
      case 'medicine': if (!w.useQuickHeal()) this.notify('当前无需治疗'); break;
      case 'coat': w.toggleOutfit(); break;
      case 'main': case 'off': assignHand(w,cmd,arg ? arg as WeaponId : null); break;
      case 'equip': equipWeapon(w, arg ? arg as WeaponId : null); break;
      case 'grenade': if (!this.isBlocked()) w.throwGrenade(); break;
    }
    if (this.activeModal === 'inventory') this.show('inventory');
    this.tick = 0;
  }

  private show(panel:Panel) {
    if (this.world.player.dead && (panel === 'map' || panel === 'inventory')) return;
    this.activeModal = panel;
    this.onUiBlockingChanged?.(this.isBlocked());
    this.toast.hidden = panel === 'map';
    this.title.hidden = this.titleOpen && !!panel;
    this.modal.replaceChildren();
    this.tick = 0;
    if (!panel) return;
    const w = this.world, z = w.getZone(), n = w.night;
    let body = '';
    if (panel === 'load') {
      if (!this.titleOpen) {
        return mountNightBag(this.modal, w, () => this.show('pause'), slot => {
          if (!w.continueGame(slot)) return false;
          this.enterGame();
          return true;
        }, 'saves');
      }
      body = NIGHT_SLOTS.map((slot, index) => {
        const s = w.saveInfo(slot);
        return btn('continue:'+slot,(slot==='auto'?'自动':'手动 '+(index+1))+'存档　'+(s ?
          `${escapeText(s.zoneName)}<small>${s.savedAt}　 #${s.seed}</small>` : '空'), !s);
      }).join('');
    } else if (panel === 'pause') {
      body = `<p>${z.name}　 ·　 #${n.seed}</p>${btn('back','继续探索',false,'gold')}
        ${btn('settings','游戏设置')}${btn('load','存档管理')}
        ${btn('title','返回第一夜标题')}<small>切区时自动保存，返回标题会放弃未保存的进度。</small>`;
    } else if (panel === 'inventory') body = this.bag();
    else body = `<div class="night-map">${nightMap(w.zones,z,n.home?.zoneId,w.zoneRuntimes)}
      <aside><small>区域　 /　 #${n.seed}</small><h3>${z.name}</h3>
      ${localRoute(z,w.player.x,w.player.z)}<p>● 你　 ◇ 出口　 ⌂ 可安家</p>
      ${z.exits.map(e=>`<p>${e.label}${e.requires?.some(id=>!n.flags[id])?' · 未开':''}</p>`).join('')}
      <small>${z.tutorial?'通过暖房进入雪原':'虚线格未探索　 ·　 东侧通往村庄'}</small>
      <p>家　${n.home?w.zones[n.home.zoneId]?.name:'未设置'}</p></aside></div>`;
    this.modal.innerHTML = `<div class="night-veil"><section class="night-panel ${panel}">
      <header><strong>${({pause:'暂停',inventory:'随身背包',map:'雪原地图',load:'读取存档'})[panel]}</strong>
      ${btn('back','返回　Esc')}</header>${body}</section></div>`;
  }

  private bag() {
    const w = this.world, n = w.night, inv = w.inventory;
    const held = equippedId(w);
    return `<div class="night-kit">
      <section><small>装备　 /　 ${held?names[held]:'徒手'}</small>
      ${this.weaponButtons(true)}
      ${btn('equip',held?'切换至徒手':'徒手',!held)}</section>
      <section><small>补给　 /　 生命 ${Math.ceil(w.player.hp)}　饱食 ${Math.round(n.survival.hunger)}</small>
      ${btn('eat','口粮 ×'+n.food+'　 食用',!n.food)}
      ${btn('medicine',pic('medicine')+'医疗包 ×'+inv.getCount('medicine')+'　 治疗',!inv.getCount('medicine'))}
      ${btn('coat','防寒衣　'+(n.hasCoat?n.coat?'脱下':'穿上':'未获得'),!n.hasCoat)}
      <p>手榴弹 ×${inv.getCount('grenade')}　材料 ×${inv.getCount('material')}</p>
      <p>手枪弹 ×${inv.getCount('ammo_45')}　步枪弹 ×${inv.getCount('ammo_9mm')}</p></section></div>`;
  }

  private weaponButtons(bag=false) {
    const w = this.world, held = equippedId(w);
    const main = handWeapon(w,'main'), off = handWeapon(w,'off');
    return weapons.map((id,i) => {
      const has = w.night.weapons.includes(id);
      const ammo = id==='pistol' ? 'ammo_45' : id==='mp5' ? 'ammo_9mm' : null;
      const count = ammo && has ? ` ${w.player.mags[id]}/${w.inventory.getCount(ammo)}` : '';
      const hand = main===id?'主':off===id?'副':'';
      const item = btn('equip:'+id, `<kbd>${key((['Digit1','Digit2','Digit3','Digit4'] as const)[i])}</kbd>${has?pic(id):''}${hand?hand+'·':''}${names[id]}${count}`, !has,held===id?'chosen':'');
      if (!bag) return item;
      return `<div class="hand">${item}${btn(main===id?'main':'main:'+id,main===id?'卸主手':'主手',!has)}${btn(off===id?'off':'off:'+id,off===id?'卸副手':'副手',!has)}</div>`;
    }).join('');
  }

  consumeEvents(events:GameEvent[]) {
    if (this.titleOpen) return;
    for (const e of events) if (e.type==='toast' && e.payload?.text) this.notify(String(e.payload.text));
  }
  private notify(text:string) {
    const el = document.createElement('div');
    el.textContent = text;
    this.toast.append(el);
    if (this.toast.children.length>2) this.toast.firstElementChild?.remove();
    setTimeout(()=>el.remove(),2400);
  }
  private mountHud() {
    this.last.clear();
    this.hud.innerHTML = `<div class="night-ice"></div><div class="night-hurt"></div>
      <div class="night-vitals"></div><div class="night-goal"></div><div class="night-locator"></div>
      <div class="night-tools"></div><div class="night-items"></div><div class="night-hint"></div>`;
    this.hud.querySelector('.night-ice')!.append(this.rime);
  }
  private write(id:string,html:string) {
    if (this.last.get(id) === html) return;
    this.last.set(id,html);
    this.hud.querySelector('.night-'+id)!.innerHTML = html;
  }
  update(dt:number) {
    if (!this.titleOpen && this.world.player.dead && (this.activeModal === 'inventory' || this.activeModal === 'map')) this.show(null);
    this.tick -= dt;
    if (this.titleOpen || this.tick>0) return;
    this.tick = .1;
    const w = this.world, p = w.player, n = w.night, z = w.getZone(), s = n.survival;
    const t = temperatureBand(s), h = hungerBand(s), rate = temperatureTrend(s);
    const frost = s.temperature <= FROST_THRESHOLD;
    if (frost && p.hp < this.prevHp) this.frostTime = .85;
    this.prevHp = p.hp;
    this.frostTime = Math.max(0,this.frostTime-.1);
    const freeze = Math.sqrt(Math.min(1,Math.max(0,(36-s.temperature)/4)));
    this.hud.style.setProperty('--freeze',String(freeze));
    this.hud.style.setProperty('--depth', (12 + 148 * freeze) / 12.8 + 'cqw');
    this.hud.style.setProperty('--hurt',String(this.frostTime));
    this.write('vitals',`<div><b>生命　${Math.ceil(p.hp)} / ${p.maxHp}</b><meter min="0" max="${p.maxHp}" value="${p.hp}"></meter></div>
      <span class="${t}">${frost?'冻伤':({cold:'寒冷',normal:'正常',hot:'温热'})[t]} ${s.temperature.toFixed(1)}°C</span>
      <b class="${rate<0?'cold':rate>0?'hot':''}">${['↓↓','↓','→','↑','↑↑'][rate+2]}</b>　
      <span class="${h}">${({hungry:'饥饿',normal:'饱食',full:'充足'})[h]} ${Math.ceil(s.hunger)}</span>
      ${w.nearFire?'　火堆':n.coat?'　防寒衣':''}`);
    this.write('goal',`<small>${n.home&&!n.completed?'距天亮 '+time(Math.ceil(Math.max(0,w.remaining))):w.getClockString()}</small> ${w.objective}`);
    if (p.dead) {
      this.write('hint','返回' + (n.home?'家':'安全点') + '　' + Math.max(0,p.respawnTimer).toFixed(1) + ' 秒');
      this.write('tools','');
      this.write('items',btn('pause','暂停'));
      this.write('locator','');
      this.last.delete('pos');
      return;
    }
    this.write('hint',escapeText(w.hint));
    const mx = Math.round(24*p.x/z.width), mz = Math.round(8*(p.z-z.zMin)/(z.zMax-z.zMin));
    const sig = [z.id,n.home?.zoneId,key('KeyM'),mx,mz].join('/');
    if (this.last.get('pos')!==sig) {
      this.last.set('pos',sig);
      this.write('locator',btn('map',`${z.name}　[${key('KeyM')}]${localRoute(z,p.x,p.z)}${z.tutorial?'':nightMap(w.zones,z,n.home?.zoneId,w.zoneRuntimes)}`));
    }
    const id = equippedId(w);
    this.write('tools',btn('equip','拳',false,!id?'chosen':'')+this.weaponButtons()+
      (id==='mp5'||id==='pistol'?`<span>${id==='mp5'?'步枪弹':'手枪弹'}　${p.reloading?'装填…':'['+key('KeyR')+']'}</span>`:''));
    this.write('items',btn('eat',`口粮 ${n.food}${settings.resolve('KeyT')?'':' [T]'}`,!n.food)+
      btn('medicine',pic('medicine')+w.inventory.getCount('medicine')+' ['+key('KeyH')+']',!w.inventory.getCount('medicine'))+
      btn('grenade',pic('grenade')+w.inventory.getCount('grenade')+' ['+key('KeyQ')+']',!w.inventory.getCount('grenade'))+
      btn('inventory','背包 ['+key('KeyI')+']')+btn('pause','暂停'));
  }
}
