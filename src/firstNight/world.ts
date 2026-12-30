import { GameWorld, type InputSnapshot, type InteractPrompt } from '../core/world';
import { MemoryStorage, type StorageBackend } from '../core/save';
import { InventorySystem } from '../core/inventory';
import type { WeaponId } from '../core/types';
import { CONFIG } from '../data/config';
import { autoPickup, canTakeLoot, inLootReach } from './autoPickup';
import { tutorialFinished, withTutorialProgress } from './tutorialProgress';
import { keyHints } from '../engine/settings';
import { NIGHT_MANUAL_SLOTS, TUTORIAL_ID, type NightItem, type NightManualSlot, type NightObject, type NightPit, type NightPoint, type NightSlot, type NightSpawn, type NightState, type NightZone } from './contracts';
import { coldSpeed, createSurvival, eatFood, FOOD_HEAL, stepRecovery, stepSurvival } from './survival';
import { createTutorial, tutorialHint, tutorialRefill } from './tutorial';
import { createSnow, randomSnowSeed } from './snow';
import { combatCover, equippedGear, equippedId, equipWeapon, gearSlots, NIGHT_WEAPONS, restoreGear, withinChopReach } from './combat';
import { NightJournal, type NightSnapshot } from './journal';
import { captureSaveCover } from '../engine/saveCover';
import { canUseRoomStairs, migrateRooms, roomHint } from './roomTransition';
import { acknowledgeItem, markNewItem } from './unreadItems';
import { itemReceipt, pickupReceipt } from './pickupReceipt';
import { advanceWorks, passWorks, restoreWorks, WORKS_SECONDS } from './works';
import { advanceMinutes, clockView, nextDawn, restoreMinutes, shouldComplete, START_MINUTES } from './journeyClock';
import { toggleHearth, warmsAt } from './hearth';

const FADE = 0.6, BLACK = 0.2;
export const FALL_DEATH_DEPTH = 152;
const BRIDGE_RETRY: NightSpawn = { zoneId:TUTORIAL_ID, x:850, z:560 };
function pitAt(zone: NightZone, p: NightPoint) {
  return zone.pits?.find(pit => p.x >= pit.x && p.x <= pit.x + pit.width &&
    p.z >= pit.zMin && p.z <= pit.zMax) ?? null;
}
const supplies = ['food', 'medicine', 'coat'];
const distance = (a: NightPoint, b: NightPoint) =>
  Math.hypot(a.x-b.x, (a.z-b.z)*CONFIG.INTERACT_Z_SCALE, (a.alt ?? 0)-(b.alt ?? 0));

function maps(seed: number, hunterInvited = false) {
  const snow = createSnow(seed,hunterInvited);
  const intro = createTutorial(snow.spawn);
  return { zones: { ...intro.zones, ...snow.zones }, spawn: intro.spawn, snowSpawn:snow.spawn };
}

export class FirstNightWorld extends GameWorld {
  night!: NightState;
  zones!: Record<string, NightZone>;
  private anchor!: NightSpawn;
  private snowSpawn!: NightSpawn;
  private journal: NightJournal;
  private saveDue = false;
  fallPit: NightPit | null = null;
  deathReason = '';

  get falling() { return this.fallPit !== null && !this.player.dead; }
  get fallDepth() { return this.fallPit ? -this.player.alt : 0; }
  private get canAct() { return !this.player.dead && !this.fallPit && !this.sleeping; }

  constructor(storage?: StorageBackend) {
    // Even inherited legacy slot methods cannot address the browser's prototype saves.
    super(new MemoryStorage(), false);
    this.journal = new NightJournal(storage ?? (typeof window === 'undefined' ? new MemoryStorage() : window.localStorage));
    this.startNew();
  }

  override activeCover(melee = false) { return combatCover(this, super.activeCover(), melee); }
  override useQuickHeal() { return this.canAct && super.useQuickHeal(); }
  override activateInventorySlot(index:number) {
    const id = this.inventory.slots[index]?.id;
    if (!this.canAct || !super.activateInventorySlot(index)) return false;
    if (id === 'medicine') this.emit('toast',itemReceipt(id,-1));
    return true;
  }
  override throwGrenade(moveZ = 0) {
    if (!this.canAct || this.transitionState !== 'none' || equippedGear(this) !== 'grenade' ||
        !super.throwGrenade(moveZ)) return false;
    if (!this.inventory.getCount('grenade')) {
      // Ordinary selection would also erase the final throw animation.
      this.night.gearSlots = [...gearSlots(this)];
      this.player.unarmed = true;
      this.player.aiming = false;
      this.player.crosshairSpread = 0;
      acknowledgeItem(this.night,'grenade');
    }
    return true;
  }
  override startReload() { return this.canAct && super.startReload(); }
  override enterAim() { if (this.canAct) super.enterAim(); }
  override resetNewGame() { this.startNew(); }
  override getZone(id = this.currentZoneId) { return this.zones[id]; }
  override getActiveSkin() { return this.night.coat ? 'coat' as const : 'base' as const; }
  override toggleOutfit() {
    if (!this.canAct) return this.getActiveSkin();
    if (!this.night.hasCoat) this.toast('还没找到外套');
    else {
      this.night.coat = !this.night.coat;
      this.toast(this.night.coat ? '已穿上外套' : '已脱下外套');
      this.emit('sfx', { name: 'ui_click' });
    }
    return this.getActiveSkin();
  }

  private toast(text:string) { this.emit('toast', { text }); }
  private resetMap(map: ReturnType<typeof maps>) {
    this.zones = map.zones;
    this.resetSession(this.zones);
    this.fallPit = null;
    this.deathReason = '';
    this.resetSleep();
    this.inventory = new InventorySystem();
    this.hitstopTimer = 0;
    this.saveDue = false;
    this.anchor = map.spawn;
    this.snowSpawn = map.snowSpawn;
  }

  protected override announceArrival() {
    if (this.currentZoneId !== 'fn_works' && this.currentZoneId !== 'fn_works_control') super.announceArrival();
  }

  override enterZoneImmediate(id:string, x:number, z?:number, alt=0) {
    super.enterZoneImmediate(id,x,z,alt);
    // The snow checkpoint belongs to the journey, not to the selected save slot.
    if (!this.getZone().tutorial) this.anchor = this.snowSpawn;
  }

  startNew(seed = randomSnowSeed(), intensity = 1) {
    seed = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : randomSnowSeed();
    this.resetMap(maps(seed));
    this.night = {
      seed, intensity: Number.isFinite(intensity) ? Math.max(0.5, Math.min(2, intensity)) : 1,
      stage:'collect', flags:{}, damage:{}, weapons:[], gearSlots:[null,null,null,null], hasCoat:false, coat:false,
      food:0, wood:0, survival:createSurvival(), home:null, elapsed:0, deaths:0, completed:false,
    };
    this.player.mags.pistol = this.player.mags.mp5 = 0;
    this.player.unarmed = true;
    this.player.hands = { main:null, off:null };
    this.player.flashlightOn = false;
    this.setMinutes(START_MINUTES);
    const a = this.anchor;
    this.enterZoneImmediate(a.zoneId, a.x, a.z, a.alt);
  }

  private get minutes() { return this.night.clockMinutes ?? START_MINUTES; }
  override getClockString() { return clockView(this.minutes).time; }
  get remaining() { return this.night.completed ? 0 : clockView(this.minutes).untilDawn; }
  get nearFire() {
    return this.getZone().objects.some(o => warmsAt(this.night,o,distance(o,this.player)));
  }
  get objective() {
    const n = this.night;
    if (n.home && !tutorialFinished(n))
      return n.home.zoneId === this.currentZoneId ? '到床边休息至清晨' : '回家上床休息';
    switch (n.stage) {
      case 'collect': return '收集物资 · ' + supplies.filter(id => n.flags['got_'+id]).length + '/3';
      case 'home': return '在雪原设立第一个家';
      case 'survive': return '活到次日清晨';
      case 'complete': return '第一夜完成 · 天亮了';
    }
  }
  get hint() {
    if (!this.canAct || this.transitionState !== 'none') return '';
    return withTutorialProgress(this, this.localHint());
  }

  private localHint() {
    const z = this.getZone();
    if (z.tutorial) return tutorialHint(this);
    const {home} = this.night;
    if (home && !tutorialFinished(this.night)) {
      if (home.zoneId === z.id) return keyHints('走到床边 · [E] 休息至清晨');
      if (this.night.survival.temperature <= 33) return '极寒 · 找火堆或进屋';
      return '返回' + this.zones[home.zoneId].name + '，在床上休息至清晨';
    }
    const hearth = z.objects.find(o => o.kind === 'hearth' &&
      distance(o,this.player) <= (o.radius ?? CONFIG.INTERACT_RADIUS));
    if (hearth) {
      if (this.night.flags[hearth.id]) return '炉火旁可以回暖';
      return this.night.wood ? keyHints('[E] 点燃壁炉') : '去屋外拾取木材';
    }
    if (this.night.survival.temperature <= 33) return '极寒 · 找火堆或进屋';
    if (z.id === 'fn_timber' && z.objects.some(o => o.kind === 'chop_pile' &&
        !this.night.flags[o.id] && this.player.onGround && withinChopReach(this.player,o)))
      return equippedId(this) === 'axe' ? '靠近木堆挥斧劈柴' : '装备手斧可劈柴';
    if (z.id === 'fn_camp' && !this.night.flags.hunter_invited)
      return keyHints(this.night.home ? '[M] 查看家的方向' : '寻找空屋 · [M] 查看地图');
    if (z.id === 'fn_works' || z.id === 'fn_works_control') return '';
    const local = roomHint(z,this.zones,this.night,this.player);
    if (local) return keyHints(local);
    if (this.night.completed) return '已度过第一夜 · 可继续探索';
    if (z.id === 'fn_timber' && !this.night.home) {
      const left = (item:'wood'|'axe') => z.objects.some(o =>
        !this.night.flags[o.id] && o.items?.some(i => i.id === item));
      if (!left('wood')) return keyHints('[M] 寻找空屋');
      return left('axe') ? '拾取地上的木材 · 高台上有手斧' : '拾取地上的木材';
    }
    return keyHints(z.objects.some(o => o.kind === 'home')
      ? '靠近金色屋标终端按 [E] 设家' : '进入木屋设家 · [M] 查看地图');
  }

  private allowed(requires?:string[]) {
    return !requires || requires.every(id => this.night.flags[id]);
  }

  override getActiveInteractPrompt(): InteractPrompt | null {
    if (!this.canAct || this.transitionState !== 'none') return null;
    const zone = this.getZone();
    let best = super.getActiveInteractPrompt();
    if (best?.kind === 'exit' && !canUseRoomStairs(zone,best.id,this.player)) best = null;
    if (best?.id === 'fn_camp_enter' && !this.night.flags.hunter_invited)
      best = {...best, label:'猎人小屋', sublabel:'有人居住'};
    if (!this.night.flags.fn_works_passed &&
        (best?.id === 'fn_works_east' || best?.id === 'fn_siding_works_east')) best = null;
    let d = best ? distance(best, this.player) : Infinity;
    let loot: NightObject | undefined;
    let lootDistance = Infinity;
    for (const o of zone.objects) {
      if (o.kind === 'loot') {
        if (this.night.flags[o.id] || !this.allowed(o.requires) || !inLootReach(this,o)) continue;
        const dist = distance(o,this.player);
        if (dist < lootDistance) {
          loot = o;
          lootDistance = dist;
        }
        continue;
      }
      if (o.kind !== 'bed' && o.kind !== 'switch' && o.kind !== 'home' && o.kind !== 'hearth') continue;
      if (o.kind === 'home' && zone.id === 'fn_camp_room' && !this.night.flags.hunter_invited) continue;
      if (o.kind === 'bed' && (this.night.home?.zoneId !== zone.id || !this.player.onGround || this.player.alt !== 0)) continue;
      const atHome = o.kind === 'home' && this.night.home?.zoneId === zone.id;
      if (o.kind === 'switch' && this.night.flags[o.id]) continue;
      const dist = distance(o, this.player);
      if (dist > (o.radius ?? CONFIG.INTERACT_RADIUS) || dist >= d) continue;
      d = dist;
      best = { kind:'station', id:o.id, x:o.x, z:o.z,
        alt:o.alt ?? 0, y:o.z-(o.alt ?? 0), label:o.label, sublabel:atHome ? '已设为家' : '[E] ' +
          ({bed:'休息至清晨',switch:'启动',home:'设为家',
            hearth:this.night.flags[o.id] ? '熄灭' : '点火 · 木材 ×1'}[o.kind]) };
    }
    // Compatibility for direct interactions. Automatic pickups never take priority over a door or station.
    if (!best && loot) return {kind:'loot',id:loot.id,x:loot.x,z:loot.z,alt:loot.alt ?? 0,
      y:loot.z-(loot.alt ?? 0),label:loot.label,sublabel:canTakeLoot(this,loot)?'自动拾取':'背包已满'};
    return best;
  }

  override tryInteract() {
    const prompt = this.getActiveInteractPrompt();
    if (!prompt) return false;
    const zone = this.getZone(), n = this.night;
    const ex = zone.exits.find(e => e.id === prompt.id);
    const o = zone.objects.find(obj => obj.id === prompt.id);
    if (!this.allowed(ex?.requires ?? o?.requires)) {
      this.toast(keyHints(ex?.hint ?? o?.hint ?? '还没有解锁'));
      return false;
    }
    if (ex) {
      if (zone.tutorial && !this.zones[ex.targetZone].tutorial && n.stage === 'collect') {
        this.toast('还缺口粮、药包或外套');
        return false;
      }
      this.beginTransition(ex.targetZone, ex.targetX, ex.targetZ, ex, ex.targetAlt);
      return true;
    }
    if (!o) return super.tryInteract();
    switch (o.kind) {
      case 'loot':
        return this.claimLoot(o);
      case 'switch':
        if (o.id === 'fn_works_power') {
          n.flags.fn_works_power = true;
          n.worksSeconds = WORKS_SECONDS;
          this.saveDue = true;
          this.emit('sfx',{name:'works_start'});
          return true;
        }
        this.toast('电源接通 · 门锁打开');
        break;
      case 'hearth': {
        const change = toggleHearth(n,o);
        if (change.result === 'noWood') this.toast('缺少木材 · 去屋外拾取');
        if (change.result !== 'lit' && change.result !== 'extinguished') return false;
        n.wood = change.wood;
        if (change.result === 'lit') {
          if (n.wood === 0) acknowledgeItem(n,'wood');
          this.emit('toast',itemReceipt('wood',-1));
        }
        n.flags = change.flags;
        this.saveDue = true;
        this.emit('sfx',{name:'ui_click'});
        return true;
      }
      case 'bed':
        n.flags[o.id] = true;
        this.sleepPhase = 'fade_out';
        this.emit('sfx',{name:'ui_click'});
        return true;
      case 'home':
        if (n.stage === 'collect' || n.home?.zoneId === zone.id) return false;
        n.home = { zoneId:zone.id, x:o.x, z:o.z, alt:o.alt };
        if (!n.completed) n.stage = 'survive';
        this.saveDue = true;
        this.toast('家已设在' + zone.name + ' · 倒下后在此醒来');
        this.checkDawn();
        break;
      default: return false;
    }
    n.flags[o.id] = true;
    this.emit('sfx', {name:'ui_click'});
    return true;
  }

  private claimLoot(o:NightObject) {
    if (o.kind !== 'loot' || this.night.flags[o.id] || !this.allowed(o.requires)) return false;
    const weaponsBefore = this.night.weapons.length;
    const firstGrenade = this.canDiscoverGrenade();
    if (!this.pickup(o)) return false;
    const acquired = this.night.weapons.length > weaponsBefore || (firstGrenade && this.inventory.getCount('grenade') > 0);
    this.night.flags[o.id] = true;
    if (this.currentZoneId === 'fn_works' || o.items?.some(i => i.id === 'wood')) this.saveDue = true;
    this.emit('sfx',{name:acquired ? 'weapon_pickup' : 'pickup'});
    return true;
  }

  private pickup(o: NightObject) {
    const items = o.items ?? [], n = this.night;
    if (!items.length || items.some(i => !Number.isSafeInteger(i.count) || i.count <= 0)) {
      this.toast('没有可拾取的物资');
      return false;
    }
    if (!canTakeLoot(this,o)) {
      this.toast('背包已满');
      return false;
    }
    const changes = new Map<NightItem,number>();
    const p = this.player;
    const busy = p.aiming || p.reloading || p.attackCooldown > 0 || p.meleeAnimTimer > 0 ||
      p.actionPose?.kind === 'throw' || p.actionPose?.kind === 'heal';
    for (const {id,count} of items) {
      n.flags['got_'+id] = true;
      let added = count;
      if (id === 'food') n.food += count;
      else if (id === 'wood') n.wood = (n.wood ?? 0) + count;
      else if (id === 'coat') {
        const owned = n.hasCoat;
        n.hasCoat = n.coat = true;
        added = owned ? 0 : 1;
      }
      else if (id in NIGHT_WEAPONS) {
        const weapon = id as WeaponId;
        added = n.weapons.includes(weapon) ? 0 : 1;
        if (added) {
          n.weapons.push(weapon);
          this.player.mags[weapon] = NIGHT_WEAPONS[weapon].magSize ?? 0;
          if (busy) {
            // Bind a free slot without selecting it: selecting cancels the current action.
            const slots = [...gearSlots(this)];
            const preferred = NIGHT_WEAPONS[weapon].slot - 1;
            const index = slots[preferred] ? slots.indexOf(null) : preferred;
            if (index >= 0 && !slots.includes(weapon)) {
              slots[index] = weapon;
              n.gearSlots = slots;
            }
          } else equipWeapon(this,weapon,'pickup');
        }
      } else added = this.inventory.addItem(id,count);
      changes.set(id,(changes.get(id) ?? 0) + added);
      if (added > 0) markNewItem(n,id);
    }
    if (n.stage === 'collect' && supplies.every(id => n.flags['got_'+id])) n.stage = 'home';
    if (!busy && !p.actionPose && !p.vx && !p.vz)
      p.actionPose = { kind:'loot', remaining:0.48, duration:0.48 };
    this.emit('toast',pickupReceipt(o.label,changes));
    return true;
  }

  eat() {
    if (!this.canAct || !this.night.food) return false;
    this.night.food--;
    eatFood(this.night.survival);
    this.player.hp = Math.min(this.player.maxHp,this.player.hp + FOOD_HEAL);
    this.emit('sfx',{ name:'heal' });
    this.emit('toast',itemReceipt('food',-1,'吃下口粮'));
    return true;
  }

  private addTimberDrop(zone:NightZone, pile:NightObject) {
    const id = pile.id+'_wood';
    if (this.night.flags[id] || zone.objects.some(o=>o.id===id)) return;
    zone.objects.push({id,kind:'loot',label:'木材 ×2',x:pile.x,z:pile.z,items:[{id:'wood',count:2}]});
  }

  hitObject(id:string, damage:number) {
    if (!this.canAct) return;
    const o = this.getZone().objects.find(obj => obj.id === id);
    const n = this.night;
    if (!o || !['barrier','target_near','target_far','chop_pile'].includes(o.kind) || n.flags[id]
      || !this.allowed(o.requires) || !Number.isFinite(damage) || damage <= 0) return;
    if (o.kind === 'chop_pile') {
      if (equippedId(this) !== 'axe' || !withinChopReach(this.player,o)) return;
      damage = 1;
      this.saveDue = true;
    }
    n.damage[id] = (n.damage[id] ?? 0) + damage;
    if (n.damage[id] >= (o.hp ?? 1)) {
      n.flags[id] = true;
      if (o.kind === 'chop_pile') {
        this.addTimberDrop(this.getZone(),o);
        return;
      }
      this.toast(o.kind === 'barrier' ? '木障已破' : '命中 · ' + o.label);
    }
  }

  sleepPhase: 'idle'|'fade_out'|'black'|'fade_in' = 'idle';
  private sleepTime = 0;
  get sleeping() { return this.sleepPhase !== 'idle'; }
  get resting() { return this.sleeping; }
  get sleepAlpha() {
    if (this.sleepPhase === 'black') return 1;
    if (this.sleepPhase === 'fade_in') return Math.min(1,(2*FADE+BLACK-this.sleepTime)/FADE);
    return this.sleepTime/FADE;
  }

  private resetSleep() {
    this.sleepPhase = 'idle';
    this.sleepTime = 0;
  }

  private advanceSleep(dt:number) {
    this.sleepTime += dt;
    const t = this.sleepTime + 1e-9;
    if (this.sleepPhase === 'fade_out' && t >= FADE) {
      this.sleepPhase = 'black';
      this.setMinutes(nextDawn(this.minutes));
      this.night.flags.fn_rested = true;
      this.checkDawn();
      this.autoSave();
    } else if (t >= 2*FADE+BLACK) this.resetSleep();
    else if (t >= FADE+BLACK) this.sleepPhase = 'fade_in';
  }

  protected override groundSpeedFactor() { return coldSpeed(this.night.survival); }

  private beginFall(pit: NightPit, descent: number) {
    const p = this.player;
    this.fallPit = pit;
    this.projectiles = [];
    if (this.currentZoneId === TUTORIAL_ID) this.anchor = BRIDGE_RETRY;
    this.resetSleep();
    this.cancelReload();
    this.hitstopTimer = 0;
    p.aiming = p.onGround = false;
    p.actionPose = p.recoilWeapon = undefined;
    p.meleeAnimTimer = p.attackCooldown = p.jumpBufferTimer = p.coyoteTimer = 0;
    p.locomotion = 'AIRBORNE';
    p.alt = 0;
    // A missed jump retains downward momentum, capped so the fall stays readable.
    p.vAlt = -Math.min(48, Math.max(0, descent));
  }

  private advanceFall(dt:number) {
    const pit = this.fallPit!, p = this.player;
    // Horizontal momentum decays inside the opening. No ground solver or camera follow.
    const retain = Math.exp(-8 * dt);
    p.x = Math.max(pit.x, Math.min(pit.x + pit.width, p.x + p.vx * (1-retain)/8));
    p.z = Math.max(pit.zMin, Math.min(pit.zMax, p.z + p.vz * (1-retain)/8));
    p.vx *= retain;
    p.vz *= retain;
    p.alt = Math.max(-FALL_DEATH_DEPTH, p.alt + p.vAlt * dt - CONFIG.GRAVITY * dt * dt / 2);
    p.vAlt -= CONFIG.GRAVITY * dt;
    p.y = p.z - p.alt;
    p.vy = -p.vAlt;
    if (this.fallDepth >= FALL_DEATH_DEPTH) {
      p.vx = p.vz = p.vAlt = p.vy = 0;
      this.onPlayerDeath(this.currentZoneId === TUTORIAL_ID ? '断桥坠落'
        : this.getZone().nodeType === 'pond' ? '冰面塌陷' : '坠入冰隙');
    }
  }

  protected override onPlayerDeath(reason = '战斗负伤') {
    const p = this.player, n = this.night;
    if (p.dead) return;
    this.deathReason = reason;
    p.hp = 0;
    p.dead = true;
    p.aiming = false;
    this.cancelReload();
    this.resetSleep();

    this.transitionState = 'none';
    this.transitionAlpha = 0;
    p.respawnTimer = CONFIG.RESPAWN_DELAY;
    n.deaths++;
    this.emit('sfx',{name:'player_death'});
  }

  protected override completeRespawn() {
    const n = this.night, a = n.home ?? this.anchor;
    const p = this.player;
    this.fallPit = null;
    this.deathReason = '';
    p.dead = false;
    p.locomotion = 'IDLE';
    p.respawnTimer = 0;
    p.hp = p.maxHp;
    p.invulnTimer = 3;
    p.jumpBufferTimer = p.movementHoldTimer = p.hurtFlashTimer = 0;
    n.survival = { ...createSurvival(), hunger:n.survival.hunger };
    this.enterZoneImmediate(a.zoneId,a.x,a.z,a.alt);
    this.saveDue = true;
  }

  private setMinutes(minutes:number) {
    this.night.clockMinutes = minutes;
    const view = clockView(minutes);
    this.dayCount = view.dayCount;
    this.dayNightCycle = view.dayNightCycle;
  }

  private checkDawn() {
    const n = this.night;
    if (!shouldComplete(n,this.minutes)) return;
    n.stage = 'complete';
    n.completed = true;
    // A natural dawn wins the night but still leaves the bed lesson pending.
    // Older completed saves lack this key and remain free to explore.
    n.flags.fn_rested ??= false;
    this.emit('sfx',{ name:'level_up' });
    this.toast('你活过了第一夜');
    this.saveDue = true;
  }

  override step(dt:number, input:InputSnapshot) {
    if (!(dt > 0)) return;
    dt = Math.min(dt,0.05);
    const p = this.player, n = this.night;
    const before = this.currentZoneId, hp = p.hp;
    if (this.sleeping) {
      this.advanceSleep(dt);
      return;
    }
    // Both clocks run through room fades. The prototype campaign clock is disabled.
    // HUD pause/map screens suspend world.step entirely.
    if (this.canAct && this.hitstopTimer <= 0)
      this.setMinutes(advanceMinutes(this.minutes,dt,this.getZone().zoneType === 'outdoor'));
    if (n.flags.fn_works_power && !n.flags.fn_works_gate && this.canAct && this.hitstopTimer <= 0) {
      const previous = Math.ceil(n.worksSeconds ?? 0);
      if (advanceWorks(n,dt)) this.emit('sfx',{name:'works_open'});
      // Preserve progress even if the player stays at the switch until the gate opens.
      if (Math.ceil(n.worksSeconds ?? 0) < previous) this.saveDue = true;
    }
    const paused = p.dead || this.hitstopTimer > 0 || this.transitionState !== 'none';
    if (!paused && !this.fallPit && p.onGround && p.alt <= 0) {
      const pit = pitAt(this.getZone(),p);
      if (pit) this.beginFall(pit,-p.vAlt);
    }
    if (this.falling) {
      this.time += dt;
      this.advanceFall(dt);
      return;
    }
    const descent = -p.vAlt;
    const firstEvent = this.events.length;
    // First Night uses consumables from the bag, regardless of key bindings.
    super.step(dt,input.healJustPressed || input.grenadeJustPressed
      ? {...input,healJustPressed:false,grenadeJustPressed:false} : input);
    if (before !== this.currentZoneId) this.saveDue = true;
    if (p.dead) this.projectiles = [];
    if (p.dead || this.sleeping || this.transitionState !== 'none') return;
    const zone = this.getZone();
    const pit = p.onGround && p.alt <= 0 && pitAt(zone,p);
    if (pit) {
      // The shared movement solver provisionally landed on the ground plane this tick.
      this.events = this.events.filter((ev,i) => i < firstEvent || ev.type !== 'sfx' ||
        !['land_snow','land_concrete','step_concrete','step_snow'].includes(String(ev.payload?.name)));
      this.beginFall(pit,descent);
      this.advanceFall(dt);
      return;
    }
    if (paused) return;

    if (zone.id === TUTORIAL_ID && p.onGround && !n.flags.fn_gap) {
      const gap = zone.pits?.[0];
      if (gap && p.x > gap.x + gap.width) n.flags.fn_gap = true;
    }
    autoPickup(this, o => this.claimLoot(o));
    if (passWorks(n,zone,p.x)) this.saveDue = true;
    if (zone.tutorial) tutorialRefill(this);
    const fire = this.nearFire;
    if (fire) for (const o of zone.objects) {
      if (o.kind === 'fire' && distance(o,p) <= (o.radius ?? 150)) n.flags[o.id] = true;
    }
    const moving = !p.onGround || Math.hypot(p.vx,p.vz) > 1 || !!input.moveX || !!input.moveZ;
    const damage = stepSurvival(n.survival,{
      outdoor:zone.zoneType === 'outdoor', blizzard:zone.weather === 'blizzard',
      coat:n.coat, fire, night:this.getNightFactor(), sprint:p.locomotion === 'RUN', intensity:n.intensity,
    },dt);
    if (damage) {
      p.hp = Math.max(zone.tutorial ? 1 : 0, p.hp - damage);
      p.hurtFlashTimer = 0.32;
      this.emit('sfx',{name:'player_hurt'});
      this.emit('damage_number',{x:p.x,y:p.y-92,value:damage,playerHit:true});
      if (p.hp <= 0) { this.onPlayerDeath('极寒失温'); return; }
      this.toast('极寒冻伤 · 靠近火堆或进屋');
    }
    p.hp += stepRecovery(n.survival,moving,damage > 0 || hp > p.hp,p.maxHp-p.hp,dt);
    this.checkDawn();
    this.autoSaveTimer += dt;
    if ((this.saveDue || this.autoSaveTimer >= 30) && p.onGround && p.hp > 0) {
      this.autoSave();
    }
  }

  private autoSave() {
    this.saveDue = false;
    this.autoSaveTimer = 0;
    if (!this.persist('auto')) this.toast('自动存档失败');
  }

  private persist(slot:NightSlot) {
    if (this.player.dead || this.fallPit || this.transitionState !== 'none' || this.player.hp <= 0 ||
        this.player.alt < 0 || pitAt(this.getZone(),this.player)) return false;
    return this.journal.write(slot,{
      cover:captureSaveCover(this),
      night:this.night, player:this.player, inventory:this.inventory.serialize(),
      zoneId:this.currentZoneId, zoneName:this.getZone().name, anchor:this.anchor,
      runtime:this.zoneRuntimes, time:this.time,
    });
  }

  saveManual(slot:NightManualSlot = 'manual') {
    return this.canAct && NIGHT_MANUAL_SLOTS.includes(slot) && this.persist(slot);
  }

  saveInfo(slot:NightSlot) {
    return this.journal.info(slot);
  }

  hasManualRecord(slot:NightManualSlot) {
    return this.journal.occupied(slot);
  }

  continueGame(slot?:NightSlot) {
    for (const candidate of slot ? [slot] : this.journal.byTime()) {
      const data = this.journal.read(candidate);
      if (!data) continue;
      if (data.night.home?.zoneId === 'fn_camp_room') data.night.flags.hunter_invited = true;
      const map = maps(data.night.seed,data.night.flags.hunter_invited === true);
      if (!map.zones[data.zoneId] || !map.zones[data.anchor.zoneId] ||
          (data.night.home && !map.zones[data.night.home.zoneId])) continue;
      this.restoreNight(data,map);
      return true;
    }
    return false;
  }

  private restoreNight(data:NightSnapshot, map:ReturnType<typeof maps>) {
    migrateRooms(data,map.zones);
    this.resetMap(map);
    this.time = data.time;
    this.night = data.night;
    const yard = this.zones.fn_timber;
    for (const o of yard.objects)
      if (o.kind === 'chop_pile' && this.night.flags[o.id]) this.addTimberDrop(yard,o);
    restoreWorks(this.night);
    // Older saves may use coordinates now occupied by a pit. Never respawn inside one.
    const safe = (id:string, point:NightPoint) => {
      const zone = this.zones[id];
      return point.x >= 28 && point.x <= zone.width-28 && point.z >= zone.zMin && point.z <= zone.zMax &&
        Number.isFinite(point.alt ?? 0) && (point.alt ?? 0) >= 0 && !pitAt(zone,point);
    };
    if (!map.zones[data.zoneId].tutorial) this.anchor = this.snowSpawn;
    else if (safe(data.anchor.zoneId,data.anchor)) this.anchor = data.anchor;
    const n = this.night;
    if (n.home && !safe(n.home.zoneId,n.home)) {
      n.home = null;
      if (!n.completed) {
        n.elapsed = 0;
        if (n.stage === 'survive') n.stage = 'home';
      }
    }
    this.inventory.deserialize(data.inventory);
    // Older monster drops did not record discovery. Remember them even after the last throw.
    if (this.inventory.getCount('grenade') > 0) n.flags.got_grenade = true;
    for (const id of Object.keys(this.zones)) {
      if (data.runtime[id]) this.zoneRuntimes[id] = data.runtime[id];
    }
    const p = data.player;
    this.player = p;
    restoreGear(this);
    if (safe(data.zoneId,p)) {
      // A normal jump saved from a menu must not become a grounded midair step.
      const {x,onGround,vx,vz,vAlt,vy} = p;
      this.enterZoneImmediate(data.zoneId,x,p.z,p.alt);
      p.x = x; // walking allows 28px at the edges, while door spawns reserve 40px
      if (!onGround) {
        // In pit rooms there is no held input after loading. Avoid coasting off
        // the bank before the player has control; continue the vertical arc.
        const pitRoom = !!this.getZone().pits?.length;
        Object.assign(p,{onGround,vx:pitRoom ? 0 : vx,vz:pitRoom ? 0 : vz,vAlt,vy});
      }
    }
    else {
      const retry = n.home ?? (data.zoneId === TUTORIAL_ID && n.flags.fn_boards ? BRIDGE_RETRY : this.anchor);
      p.locomotion = 'IDLE';
      p.jumpBufferTimer = p.movementHoldTimer = p.coyoteTimer = 0;
      this.enterZoneImmediate(retry.zoneId,retry.x,retry.z,retry.alt);
    }
    n.wood ??= 0;
    this.setMinutes(restoreMinutes(n,!!this.getZone().tutorial));
    this.checkDawn();
    this.toast('已读取 · ' + this.getZone().name);
  }
}
