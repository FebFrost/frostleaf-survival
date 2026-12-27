import { GameWorld, type InputSnapshot, type InteractPrompt } from '../core/world';
import { MemoryStorage, type StorageBackend } from '../core/save';
import { InventorySystem } from '../core/inventory';
import type { WeaponId } from '../core/types';
import { CONFIG } from '../data/config';
import { ITEM_DEFS } from '../data/items';
import { keyHints } from '../engine/settings';
import { TUTORIAL_ID, type NightObject, type NightPoint, type NightSlot, type NightSpawn, type NightState, type NightZone } from './contracts';
import { coldSpeed, createSurvival, eatFood, FOOD_HEAL, stepRecovery, stepSurvival } from './survival';
import { createTutorial, tutorialHint, tutorialRefill } from './tutorial';
import { createSnow, randomSnowSeed } from './snow';
import { combatCover, equipWeapon, NIGHT_WEAPONS } from './combat';
import { NightJournal } from './journal';

const DURATION = 180;
const supplies = ['food', 'medicine', 'coat'];
const distance = (a: NightPoint, b: NightPoint) =>
  Math.hypot(a.x-b.x, (a.z-b.z)*CONFIG.INTERACT_Z_SCALE, (a.alt ?? 0)-(b.alt ?? 0));

function maps(seed: number) {
  const snow = createSnow(seed);
  const intro = createTutorial(snow.spawn);
  return { zones: { ...intro.zones, ...snow.zones }, spawn: intro.spawn };
}

export class FirstNightWorld extends GameWorld {
  night!: NightState;
  zones!: Record<string, NightZone>;
  private anchor!: NightSpawn;
  private journal: NightJournal;
  private saveDue = false;

  constructor(storage?: StorageBackend) {
    // Even inherited legacy slot methods cannot address the browser's prototype saves.
    super(new MemoryStorage(), false);
    this.journal = new NightJournal(storage ?? (typeof window === 'undefined' ? new MemoryStorage() : window.localStorage));
    this.startNew();
  }

  override activeCover() { return combatCover(this, super.activeCover()); }
  override useQuickHeal() { return !this.player.dead && super.useQuickHeal(); }
  override activateInventorySlot(index:number) { return !this.player.dead && super.activateInventorySlot(index); }
  override throwGrenade(moveZ = 0) { return !this.player.dead && super.throwGrenade(moveZ); }
  override startReload() { return !this.player.dead && super.startReload(); }
  override resetNewGame() { this.startNew(); }
  override getZone(id = this.currentZoneId) { return this.zones[id]; }
  override getActiveSkin() { return this.night.coat ? 'coat' as const : 'base' as const; }
  override toggleOutfit() {
    if (this.player.dead) return this.getActiveSkin();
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
    this.resting = false;
    this.inventory = new InventorySystem();
    this.hitstopTimer = 0;
    this.saveDue = false;
    this.anchor = map.spawn;
  }

  startNew(seed = randomSnowSeed(), intensity = 1) {
    seed = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : randomSnowSeed();
    this.resetMap(maps(seed));
    this.night = {
      seed, intensity: Number.isFinite(intensity) ? Math.max(0.5, Math.min(2, intensity)) : 1,
      stage:'collect', flags:{}, damage:{}, weapons:[], hasCoat:false, coat:false,
      food:0, survival:createSurvival(), home:null, elapsed:0, deaths:0, completed:false,
    };
    this.player.mags.pistol = this.player.mags.mp5 = 0;
    this.player.unarmed = true;
    this.player.hands = { main:null, off:null };
    this.player.flashlightOn = false;
    this.dayNightCycle = 0.375;
    const a = this.anchor;
    this.enterZoneImmediate(a.zoneId, a.x, a.z, a.alt);
  }

  get remaining() { return Math.max(0, DURATION - this.night.elapsed); }
  get nearFire() {
    return this.getZone().objects.some(o => o.kind === 'fire' && distance(o,this.player) <= (o.radius ?? 150));
  }
  get objective() {
    const n = this.night;
    switch (n.stage) {
      case 'collect': return '收集物资 · ' + supplies.filter(id => n.flags['got_'+id]).length + '/3';
      case 'home': return '在雪原设立第一个家';
      case 'survive': return '活到次日清晨';
      case 'complete': return '第一夜完成 · 天亮了';
    }
  }
  get hint() {
    const z = this.getZone();
    if (z.tutorial) return tutorialHint(this);
    if (this.night.survival.temperature <= 33) return '极寒 · 找火堆或进屋';
    if (this.night.completed) return '已度过第一夜 · 可继续探索';
    if (!this.night.home) return keyHints(z.objects.some(o => o.kind === 'home')
      ? '靠近床边金色屋标按 [E] 设家' : '进入木屋设家 · [M] 查看地图');
    if (this.resting) return '休息中 · 移动即可起身';
    if (this.night.home.zoneId === z.id && distance(this.player,this.night.home) < CONFIG.INTERACT_RADIUS)
      return keyHints('家已设好 · 再按 [E] 休息至清晨');
    if (this.nearFire) return '炉火旁可以回暖';
    return z.zoneType === 'indoor' ? '屋内避寒 · 静止休息可回血' : keyHints('[M] 查看家的方向');
  }

  private allowed(requires?:string[]) {
    return !requires || requires.every(id => this.night.flags[id]);
  }

  override getActiveInteractPrompt(): InteractPrompt | null {
    if (this.player.dead || this.transitionState !== 'none') return null;
    const zone = this.getZone();
    let best = super.getActiveInteractPrompt();
    let d = best ? distance(best, this.player) : Infinity;
    for (const o of zone.objects) {
      if (!['loot','switch','home','save'].includes(o.kind)) continue;
      const atHome = o.kind === 'home' && this.night.home?.zoneId === zone.id;
      if (atHome && this.night.completed) continue;
      if ((o.kind === 'switch' || o.kind === 'loot') && this.night.flags[o.id]) continue;
      const dist = distance(o, this.player);
      if (dist > (o.radius ?? CONFIG.INTERACT_RADIUS) || dist >= d) continue;
      d = dist;
      best = { kind:o.kind === 'loot' ? 'loot' : 'station', id:o.id, x:o.x, z:o.z,
        alt:o.alt ?? 0, y:o.z-(o.alt ?? 0), label:o.label, sublabel:'[E] ' +
          ({loot:'拾取',switch:'启动',home:atHome ? (this.resting ? '起身' : '休息至清晨') : '设为家',save:'保存进度'}[o.kind as 'loot'|'switch'|'home'|'save']) };
    }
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
      case 'loot': if (!this.pickup(o)) return false; break;
      case 'switch': this.toast('电源接通 · 门锁打开'); break;
      case 'home':
        if (n.stage === 'collect') return false;
        if (n.home?.zoneId === zone.id) {
          this.resting = !n.completed && !this.resting;
          this.toast(this.resting ? '开始休息 · 移动即可起身' : '已起身');
          return true;
        }
        n.home = { zoneId:zone.id, x:o.x, z:o.z, alt:o.alt };
        if (!n.completed) n.stage = 'survive';
        this.saveDue = true;
        this.toast('家已设在' + zone.name + ' · 倒下后在此醒来');
        break;
      case 'save':
        n.flags[o.id] = true;
        this.anchor = {zoneId:zone.id, x:o.x, z:o.z, alt:o.alt};
        this.toast(this.persist('manual') ? '已手动存档' : '无法写入存档 · 本次仍可通行');
        break;
      default: return false;
    }
    n.flags[o.id] = true;
    this.emit('sfx', {name: o.kind === 'loot' ? 'pickup' : 'ui_click'});
    return true;
  }

  private pickup(o: NightObject) {
    const items = o.items ?? [], n = this.night;
    if (!this.inventory.canAddItems(items.filter(i => ITEM_DEFS[i.id]))) {
      this.toast('背包已满');
      return false;
    }
    for (const {id,count} of items) {
      n.flags['got_'+id] = true;
      if (id === 'food') n.food += count;
      else if (id === 'coat') n.hasCoat = n.coat = true;
      else if (id in NIGHT_WEAPONS) {
        const weapon = id as WeaponId;
        if (!n.weapons.includes(weapon)) {
          n.weapons.push(weapon);
          this.player.mags[weapon] = NIGHT_WEAPONS[weapon].magSize ?? 0;
          equipWeapon(this,weapon);
        }
      } else this.inventory.addItem(id,count);
    }
    if (n.stage === 'collect' && supplies.every(id => n.flags['got_'+id])) n.stage = 'home';
    this.player.actionPose = { kind:'loot', remaining:0.48, duration:0.48 };
    this.toast('获得 · ' + o.label);
    return true;
  }

  eat() {
    if (this.player.dead || !this.night.food) return false;
    this.night.food--;
    eatFood(this.night.survival);
    this.player.hp = Math.min(this.player.maxHp,this.player.hp + FOOD_HEAL);
    this.emit('sfx',{ name:'heal' });
    this.toast('吃下口粮');
    return true;
  }

  hitObject(id:string, damage:number) {
    if (this.player.dead) return;
    const o = this.getZone().objects.find(obj => obj.id === id);
    const n = this.night;
    if (!o || !['barrier','target_near','target_far'].includes(o.kind) || n.flags[id]
      || !this.allowed(o.requires) || !Number.isFinite(damage) || damage <= 0) return;
    n.damage[id] = (n.damage[id] ?? 0) + damage;
    if (n.damage[id] >= (o.hp ?? 1)) {
      n.flags[id] = true;
      this.toast(o.kind === 'barrier' ? '木障已破' : '命中 · ' + o.label);
    }
  }

  resting = false;

  protected override groundSpeedFactor() { return coldSpeed(this.night.survival); }

  protected override onPlayerDeath() {
    const p = this.player, n = this.night;
    if (p.dead) return;
    p.hp = 0;
    p.dead = true;
    p.aiming = false;
    this.cancelReload();
    this.resting = false;

    this.transitionState = 'none';
    this.transitionAlpha = 0;
    p.respawnTimer = CONFIG.RESPAWN_DELAY;
    n.deaths++;
    if (!n.completed) n.elapsed = 0;
    this.syncClock();
    this.emit('sfx',{name:'player_death'});
    this.toast(n.home ? '你倒下了 · 回家重试' : '你倒下了 · 返回安全点');
  }

  protected override completeRespawn() {
    const n = this.night, a = n.home ?? this.anchor;
    const p = this.player;
    p.dead = false;
    p.respawnTimer = 0;
    p.hp = p.maxHp;
    p.invulnTimer = 3;
    p.jumpBufferTimer = p.movementHoldTimer = p.hurtFlashTimer = 0;
    n.survival = { ...createSurvival(), hunger:n.survival.hunger };
    this.enterZoneImmediate(a.zoneId,a.x,a.z,a.alt);
    this.saveDue = true;
  }

  private syncClock() {
    const n = this.night;
    this.dayCount = n.completed ? 2 : 1;
    this.dayNightCycle = n.completed ? 0 : n.home ? 0.5 + 0.5*n.elapsed/DURATION
      : this.getZone().tutorial ? 0.375 : 0.44;
  }

  override step(dt:number, input:InputSnapshot) {
    const p = this.player, n = this.night;
    const before = this.currentZoneId, hp = p.hp;
    const paused = p.dead || this.hitstopTimer > 0 || this.transitionState !== 'none';
    super.step(dt,input);
    if (before !== this.currentZoneId) {
      this.resting = false;
      this.saveDue = true;
      this.syncClock();
    }
    if (p.dead) this.projectiles = [];
    if (paused || p.dead || this.transitionState !== 'none') return;
    const zone = this.getZone();
    if (p.onGround && p.alt <= 0 && zone.pits?.some(pit => p.x >= pit.x && p.x <= pit.x + pit.width &&
      p.z >= pit.zMin && p.z <= pit.zMax)) {
      if (zone.id === TUTORIAL_ID) this.anchor = {zoneId:zone.id,x:850,z:560};
      this.onPlayerDeath();
      return;
    }

    if (zone.tutorial) tutorialRefill(this);
    const fire = this.nearFire;
    if (fire) for (const o of zone.objects) {
      if (o.kind === 'fire' && distance(o,p) <= (o.radius ?? 150)) n.flags[o.id] = true;
    }
    const moving = !p.onGround || Math.hypot(p.vx,p.vz) > 1 || !!input.moveX || !!input.moveZ;
    if (moving || hp > p.hp || input.leftClickJustPressed || p.aiming || p.reloading) this.resting = false;
    const seconds = Math.min(dt,0.05) * (this.resting ? 10 : 1);
    const damage = stepSurvival(n.survival,{
      outdoor:zone.zoneType === 'outdoor', blizzard:zone.weather === 'blizzard',
      coat:n.coat, fire, night:this.getNightFactor(), sprint:p.locomotion === 'RUN', intensity:n.intensity,
    },seconds);
    if (damage) {
      p.hp = Math.max(zone.tutorial ? 1 : 0, p.hp - damage);
      p.hurtFlashTimer = 0.32;
      this.emit('sfx',{name:'player_hurt'});
      this.emit('damage_number',{x:p.x,y:p.y-92,value:damage,playerHit:true});
      this.toast('极寒冻伤 · 靠近火堆或进屋');
      if (p.hp <= 0) { this.onPlayerDeath(); return; }
    }
    p.hp += stepRecovery(n.survival,moving,damage > 0 || hp > p.hp,p.maxHp-p.hp,seconds);

    if (n.stage === 'survive') {
      n.elapsed = Math.min(DURATION, n.elapsed + seconds);
      if (this.remaining < 1e-7) {
        n.elapsed = DURATION;
        n.stage = 'complete';
        n.completed = true;
        this.resting = false;
        this.emit('sfx',{ name:'level_up' });
        this.toast('清晨 06:00 · 你活过了第一夜');
        this.saveDue = true;
      }
    }
    this.syncClock();
    this.autoSaveTimer += Math.min(dt,0.05);
    if ((this.saveDue || this.autoSaveTimer >= 30) && p.onGround && p.hp > 0) {
      this.saveDue = false;
      this.autoSaveTimer = 0;
      if (!this.persist('auto')) this.toast('自动存档失败');
    }
  }

  private persist(slot:NightSlot) {
    return this.journal.write(slot,{
      night:this.night, player:this.player, inventory:this.inventory.serialize(),
      zoneId:this.currentZoneId, zoneName:this.getZone().name, anchor:this.anchor,
      runtime:this.zoneRuntimes, time:this.time,
    });
  }

  saveInfo(slot:NightSlot) {
    const data = this.journal.read(slot);
    return data ? {savedAt:new Date(data.ms).toLocaleString('zh-CN',{hour12:false}),
      zoneName:data.zoneName, seed:data.night.seed} : null;
  }

  continueGame(slot?:NightSlot) {
    const data = this.journal.read(slot);
    if (!data) return false;
    const map = maps(data.night.seed);
    if (!map.zones[data.zoneId] || !map.zones[data.anchor.zoneId] ||
        (data.night.home && !map.zones[data.night.home.zoneId])) return false;
    for (const id of Object.keys(map.zones)) {
      const rt = data.runtime[id];
      if (rt && (!Array.isArray(rt.monsters) || !Array.isArray(rt.drops) || !rt.coverHp || !rt.lootedNodes)) return false;
    }
    this.resetMap(map);
    this.time = data.time;
    this.night = data.night;
    this.anchor = data.anchor;
    this.inventory.deserialize(data.inventory);
    for (const id of Object.keys(this.zones)) {
      if (data.runtime[id]) this.zoneRuntimes[id] = data.runtime[id];
    }
    const p = data.player;
    this.player = p;
    this.enterZoneImmediate(data.zoneId,p.x,p.z,p.alt);
    this.syncClock();
    this.toast('已读取 · ' + this.getZone().name);
    return true;
  }
}
