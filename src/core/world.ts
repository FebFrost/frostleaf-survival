import { captureSaveCover } from '../engine/saveCover';
import { markNewItem } from '../firstNight/unreadItems';
import { isNightItem, itemReceipt } from '../firstNight/pickupReceipt';
import { AMMO_NAMES, equippedGear, equippedId, FISTS, NIGHT_WEAPONS, nightCombat, nightTrigger, PUNCH_CONTACT, slideOnTimber, switchNightWeapon, traceDisk } from '../firstNight/combat';
import { grenadeLaunch, grenadeStep, THROW_FOCUS, THROW_SPREAD } from '../firstNight/grenade';
import { CONFIG, VIEWPORT } from '../data/config';
import { roomKey, roomView } from '../firstNight/roomView';
import { coverForZone, type CoverBox } from '../data/cover';
import { bounceCover, firstCover, traceShot } from './coverRay';
import { clearGroundSpawn, moveWithCover } from './coverMotion';
import { coverUnderfoot, meleeBlocked, meleeCover, blastTargets } from './coverActions';
import { CRAFTING_RECIPES, ITEM_DEFS, MERCHANT_OFFERS, SLOT_TO_WEAPON, WEAPON_DEFS } from '../data/items';
import { QUEST_DEFS } from '../data/quests';
import { ZONE_DEFS } from '../data/zones';
import { InventorySystem } from './inventory';
import { ordinaryCache, rollContents, takeAvailable } from './autoLoot';
import { WhiteLine, railLock } from './whiteLine';
import { applyDamageToMonster, createMonster, MONSTER_SPECS, rollMonsterDrops } from './monster';
import { tickRailEnemy } from './railEnemies';
import { advanceMask, aid, isCivilian, isInfected, northStrike, travellerHint } from './northExtra';
import { advanceCivilian, northWalks } from './civilianPatrol';
import { SaveManager, type StorageBackend } from './save';
import type {
  CostEntry,
  ExitDef,
  GameEvent,
  LootNodeDef,
  MonsterEntity,
  MonsterKind,
  OutfitMode,
  OutfitSkin,
  PendingBreach,
  PlayerState,
  ProjectileEntity,
  QuestProgress,
  SaveSlotPayload,
  StationDef,
  SupplyDropState,
  WeaponDef,
  WorldDropEntity,
  ZoneDef,
  ZoneRuntime,
} from './types';

export interface InputSnapshot {
  moveX: number; // -1, 0, 1
  moveZ?: number; // -1 (deeper/back), 0, 1 (closer/front)
  downHeld: boolean;
  sprintHeld: boolean;
  sprintJustPressed: boolean;
  jumpJustPressed: boolean;
  leftClickJustPressed: boolean;
  leftHeld: boolean;
  rightHeld?: boolean;
  rightClickJustPressed: boolean;
  aimDeltaX: number;
  aimScreen?: { x: number; y: number };
  leftPressScreen?: { x: number; y: number };
  aimDeltaY: number;
  reloadJustPressed: boolean;
  grenadeJustPressed: boolean;
  interactJustPressed: boolean;
  healJustPressed: boolean;
  flashlightJustPressed: boolean;
  toggleOutfitJustPressed?: boolean;
  weaponSlotJustPressed: 1 | 2 | 3 | 4 | null;
  weaponWheelDelta?: number;
}

export interface InteractPrompt {
  kind: 'exit' | 'loot' | 'station' | 'supply' | 'npc';
  x: number;
  y: number; // screen-space anchor Y (= z - alt)
  z: number;
  alt: number;
  label: string;
  sublabel?: string;
  id: string;
}

let uidCounter = 1;

const MAIN_VAULT = 'bunker_vault_safe';
// A partial claim survives turn-in and reload through the existing v2 loot flags.
const BLACKBOX_TAKEN = 'bunker_vault_safe:blackbox';


type CampaignSave = SaveSlotPayload & {
  pendingLoot?: Record<string, CostEntry[]>;
  activeSupply?: SupplyDropState;
  supplyDropTimer?: number;
  groundDrops?: Record<string, WorldDropEntity[]>;
};

export class GameWorld {
  private pendingLoot: Record<string, CostEntry[]> = {};
  private lootReceipt?: { prompt: InteractPrompt; until: number };
  player: PlayerState;
  inventory: InventorySystem;
  saveManager: SaveManager;
  currentZoneId = 'base_exterior';
  zoneRuntimes: Record<string, ZoneRuntime> = {};
  projectiles: ProjectileEntity[] = [];
  events: GameEvent[] = [];

  time = 0;
  dayCount = 1;
  dayNightCycle = 0.24; // Crisp morning start
  nightSpawnTimer = 0;
  supplyDropTimer = 38;
  autoSaveTimer = 0;

  supplyDrop: SupplyDropState = {
    active: false,
    zoneId: '',
    x: 0,
    y: 0,
    z: 0,
    timeRemaining: 0,
    looted: false,
  };

  pendingBreaches: PendingBreach[] = [];
  quests: Record<string, QuestProgress> = {};
  readonly unreadQuestIds = new Set<string>();
  rail = new WhiteLine(this);
  discoveredCodes: Record<string, string> = {};
  killCounts: Record<string, number> = {};

  transitionAlpha = 0;
  transitionState: 'none' | 'fade_out' | 'fade_in' = 'none';
  private pendingTransition: { targetZone: string; targetX: number; targetZ?: number; targetAlt?: number } | null = null;
  cameraX = 0;
  cameraY = 0;
  cameraZoom = 1;
  private requestedZoom = 1;

  get viewWidth(): number { return VIEWPORT.WIDTH / this.cameraZoom; }
  get viewHeight(): number { return VIEWPORT.HEIGHT / this.cameraZoom; }

  setCameraZoom(zoom: number): void {
    this.requestedZoom = Math.max(1, Math.min(1.55, zoom));
    this.followPlayer(0, true);
  }

  get cameraTop(): number { return this.currentZoneId === 'relay_tower' ? -620 : 0; }

  private followPlayer(dt: number, snap = false): void {
    const zone = this.getZone();
    if (nightCombat(this) && roomKey(zone)) {
      const room = roomView(zone);
      this.cameraZoom = room.zoom;
      this.cameraX = 0;
      this.cameraY = room.top;
      return;
    }
    this.cameraZoom = this.requestedZoom;
    const p = this.player;
    const lead = p.aiming && !nightCombat(this)
      ? Math.max(-130, Math.min(130, p.aimOffsetX * 0.32))
      : p.facing * 45;
    const maxX = Math.max(0, zone.width - this.viewWidth);
    let targetX = Math.max(0, Math.min(maxX, p.x + lead - this.viewWidth / 2));
    // Let the player cross the floor without bobbing the camera on each jump.
    const maxY = VIEWPORT.HEIGHT - this.viewHeight;
    const tower = this.cameraTop < 0;
    // Allow a short arc within the frame, then settle on the new deck.
    const centerY = p.y - this.viewHeight * 0.59;
    const climbY = snap || p.onGround ? centerY
      : Math.max(centerY - 36, Math.min(this.cameraY, centerY + 62));
    let targetY = tower
      ? Math.max(this.cameraTop, Math.min(maxY, climbY))
      : Math.max(0, Math.min(maxY, p.z - this.viewHeight * 0.73, p.y - 185));
    if (nightCombat(this)) {
      if (zone.id === 'fn_range') {
        // Ease into a stable sightline before the firing stripe. The player
        // can turn or back up without pushing the gate lamp under the HUD.
        const t = Math.max(0, Math.min(1, (p.x - 550) / 320, (1300 - p.x) / 245));
        const weight = t * t * (3 - 2 * t);
        const right = zone.exits[0].x + 108;
        targetX += (Math.max(0, Math.min(maxX, right - this.viewWidth)) - targetX) * weight;
        const sightline = 304 - 196 / this.cameraZoom;
        const feet = Math.min(p.z - this.viewHeight + 36, 304 - 164 / this.cameraZoom);
        targetY += (Math.max(0, Math.min(maxY, Math.max(sightline, feet))) - targetY) * weight;
      } else if (zone.id === 'fn_control') {
        targetY = Math.max(0, zone.zMax + 72 - this.viewHeight);
      }
    }
    this.cameraX += (targetX - this.cameraX) * (snap ? 1 : 1 - Math.exp(-9 * dt));
    this.cameraY += (targetY - this.cameraY) * (snap ? 1 : 1 - Math.exp(-6 * dt));
    // Catch long falls before the player's feet pass beneath the HUD.
    const floorLimit = tower ? Math.min(maxY, p.y - this.viewHeight + 86) : 0;
    this.cameraY = Math.max(this.cameraTop, floorLimit, Math.min(this.cameraY, p.y - 133));
  }

  private holdingThrowFacing(): boolean {
    // The last throw clears its slot immediately. Tie facing to the pose
    // itself so switching, interruptions and loading cannot leave a lock.
    return this.player.actionPose?.kind === 'throw' && !this.player.dead && nightCombat(this);
  }

  private updateAim(input: InputSnapshot, applyDelta: boolean): void {
    const p = this.player;
    const shoulder = p.y - 52;
    const scale = this.cameraZoom;
    const sensitivity = applyDelta ? CONFIG.AIM_MOUSE_SENS / scale : 0;
    const point = input.leftClickJustPressed && input.leftPressScreen && nightCombat(this) && p.aiming
      ? input.leftPressScreen : input.aimScreen;
    const x = point ? this.cameraX + point.x / scale
      : p.x + p.aimOffsetX + input.aimDeltaX * sensitivity;
    const y = point ? this.cameraY + point.y / scale
      : shoulder + p.aimOffsetY + input.aimDeltaY * sensitivity;
    const pad = CONFIG.AIM_EDGE_PADDING / scale;
    p.aimOffsetX = Math.max(this.cameraX + pad, Math.min(this.cameraX + this.viewWidth - pad, x)) - p.x;
    p.aimOffsetY = Math.max(this.cameraY + pad, Math.min(this.cameraY + this.viewHeight - pad, y)) - shoulder;
    if (!this.holdingThrowFacing()) {
      if (p.aimOffsetX > CONFIG.AIM_FLIP_EPSILON) p.facing = 1;
      else if (p.aimOffsetX < -CONFIG.AIM_FLIP_EPSILON) p.facing = -1;
    }
    p.aimAngle = Math.atan2(p.aimOffsetY, p.aimOffsetX);
  }
  hitstopTimer = 0;
  outfitMode: OutfitMode = 'auto';

  getActiveSkin(): OutfitSkin {
    if (this.outfitMode === 'base') return 'base';
    if (this.outfitMode === 'coat') return 'coat';
    return this.inventory.getArmorReduction() > 0 ? 'coat' : 'base';
  }

  toggleOutfit(): OutfitSkin {
    const next: OutfitSkin = this.getActiveSkin() === 'base' ? 'coat' : 'base';
    this.outfitMode = next;
    this.emit('sfx', { name: 'ui_click', volume: 0.5 });
    this.emit('toast', {
      text: next === 'coat' ? '外观切换：红黑外套皮肤（#02）' : '外观切换：原始无袖皮肤（#04）',
    });
    return next;
  }

  constructor(storage?: StorageBackend, private readonly prototypeCampaign = true) {
    this.inventory = new InventorySystem();
    this.saveManager = new SaveManager(storage);
    this.player = this.createInitialPlayer();
    if (prototypeCampaign) this.resetNewGame();
  }

  private createInitialPlayer(): PlayerState {
    const startZone = ZONE_DEFS.base_exterior;
    return {
      x: 680,
      y: startZone.floorY,
      z: startZone.floorY,
      alt: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      vAlt: 0,
      facing: 1,
      onGround: true,
      locomotion: 'IDLE',
      hp: CONFIG.PLAYER_BASE_HP,
      maxHp: CONFIG.PLAYER_BASE_HP,
      xp: 0,
      level: 1,
      weaponSlot: 1,
      mags: {
        axe: 0,
        pistol: WEAPON_DEFS.pistol.magSize ?? 8,
        mp5: WEAPON_DEFS.mp5.magSize ?? 30,
        crowbar: 0,
      },
      aiming: false,
      aimOffsetX: CONFIG.AIM_INITIAL_DIST,
      aimOffsetY: -44,
      aimAngle: 0,
      crosshairSpread: WEAPON_DEFS.pistol.spreadMax ?? 0.24,
      attackCooldown: 0,
      meleeAnimTimer: 0,
      meleeAnimDuration: 0.28,
      reloading: false,
      reloadTimer: 0,
      reloadDuration: 1.25,
      movementHoldTimer: 0,
      invulnTimer: 0,
      hurtFlashTimer: 0,
      dropThroughTimer: 0,
      dead: false,
      respawnTimer: 0,
      flashlightOn: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      stepTimer: 0,
    };
  }

  protected resetSession(zones: Record<string, ZoneDef>): void {
    this.pendingLoot = {};
    this.lootReceipt = undefined;
    this.rail = new WhiteLine(this);
    this.quests = {};
    this.unreadQuestIds.clear();
    this.player = this.createInitialPlayer();
    this.currentZoneId = 'base_exterior';
    this.zoneRuntimes = {};
    this.projectiles = [];
    this.events = [];
    this.pendingBreaches = [];
    this.discoveredCodes = {};
    this.killCounts = {};
    this.time = 0;
    this.dayCount = 1;
    this.dayNightCycle = 0.22;
    this.nightSpawnTimer = 0;
    this.supplyDropTimer = 38;
    this.autoSaveTimer = 0;
    this.transitionAlpha = 0;
    this.transitionState = 'none';
    this.pendingTransition = null;
    this.supplyDrop = { active: false, zoneId: '', x: 0, y: 0, z: 0, timeRemaining: 0, looted: false };

    for (const z of Object.values(zones)) {
      const barricadeHp: Record<string, number> = {};
      for (const ex of z.exits) {
        if (ex.barricadeMaxHp) barricadeHp[ex.id] = ex.barricadeMaxHp;
      }
      this.zoneRuntimes[z.id] = {
        visited: false,
        spawned: false,
        monsters: [],
        drops: [],
        lootedNodes: {},
        barricadeHp,
        coverHp: {},
      };
    }

  }

  resetNewGame(): void {
    this.resetSession(ZONE_DEFS);
    this.inventory.resetStarterKit();
    for (const q of QUEST_DEFS) {
      this.quests[q.id] = {
        status: q.isMain ? 'active' : 'available',
        count: 0,
      };
    }
    this.enterZoneImmediate('base_exterior', 680, ZONE_DEFS.base_exterior.floorY, 0);
    this.emit('quest_received', { questId: 'main_blackbox' });
    this.emit('toast', { text: '欢迎回到罗德岛北境前哨！' });
  }

  emit(type: GameEvent['type'], payload?: Record<string, unknown>): void {
    if (type === 'quest_received' && typeof payload?.questId === 'string' && this.quests[payload.questId]) {
      this.unreadQuestIds.add(payload.questId);
    }
    this.events.push({ type, payload });
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  getZone(id = this.currentZoneId): ZoneDef {
    return ZONE_DEFS[id] ?? ZONE_DEFS.base_exterior;
  }

  getRuntime(id = this.currentZoneId): ZoneRuntime {
    return this.zoneRuntimes[id];
  }

  getCoverHp(id: string): number | undefined {
    return this.getRuntime().coverHp[id] ?? coverForZone(this.getZone()).find(b => b.id === id)?.maxHp;
  }

  activeCover(_melee = false): readonly CoverBox[] {
    const hp = this.getRuntime().coverHp;
    return coverForZone(this.getZone()).filter(b => hp[b.id] !== 0);
  }

  damageCover(box: CoverBox, damage: number, x: number, y: number): void {
    const { id, maxHp } = box;
    if (maxHp === undefined || !Number.isFinite(damage) || damage <= 0) return;
    const state = this.getRuntime().coverHp;
    const previous = state[id] ?? maxHp;
    if (previous <= 0) return;
    const hp = Math.max(0, previous - Math.ceil(damage));
    state[id] = hp;
    this.emit('cover_hit', { id, x, y, destroyed: hp === 0, hp, maxHp });
  }

  isUnarmed(): boolean {
    return nightCombat(this) && !equippedGear(this);
  }

  getEquippedWeapon(): WeaponDef {
    if (nightCombat(this)) {
      const id = equippedId(this);
      return id ? NIGHT_WEAPONS[id] : FISTS;
    }
    return WEAPON_DEFS[SLOT_TO_WEAPON[this.player.weaponSlot]];
  }

  getXpForNextLevel(level = this.player.level): number {
    return Math.round(CONFIG.XP_BASE * Math.pow(CONFIG.XP_GROWTH, level - 1));
  }

  getDepthScale(z: number, zone = this.getZone()): number {
    const span = Math.max(1, zone.zMax - zone.zMin);
    const t = Math.max(0, Math.min(1, (z - zone.zMin) / span));
    return CONFIG.DEPTH_SCALE_MIN + t * (CONFIG.DEPTH_SCALE_MAX - CONFIG.DEPTH_SCALE_MIN);
  }

  getSupportHeight(x: number, z: number, curAlt: number, zone = this.getZone()): number {
    let support = 0;
    for (const plat of zone.platforms) {
      if (x >= plat.x - 10 && x <= plat.x + plat.width + 10 && z >= plat.zMin && z <= plat.zMax) {
        if (curAlt >= plat.height - 6 && plat.height > support) {
          support = plat.height;
        }
      }
    }
    for (const box of coverForZone(zone)) {
      if (box.solid && !box.platformPart && box.top <= curAlt && box.top > support &&
          this.getRuntime(zone.id).coverHp[box.id] !== 0 && coverUnderfoot(box, x, z, 0)) support = box.top;
    }
    return support;
  }

  getNightFactor(): number {
    const c = this.dayNightCycle;
    if (c < 0.42) return 0;
    if (c < 0.56) return (c - 0.42) / 0.14;
    if (c < 0.88) return 1;
    return Math.max(0, 1 - (c - 0.88) / 0.12);
  }

  getDuskFactor(): number {
    const c = this.dayNightCycle;
    if (c > 0.36 && c < 0.58) {
      return 1 - Math.abs(c - 0.47) / 0.11;
    }
    if (c > 0.86 && c < 0.98) {
      return 1 - Math.abs(c - 0.92) / 0.06;
    }
    return 0;
  }

  getZoneDarkness(): number {
    const zone = this.getZone();
    if (zone.zoneType === 'indoor') return zone.ambientDarkness;
    return this.getNightFactor() * 0.78;
  }

  getClockString(): string {
    const totalMinutes = Math.floor(((this.dayNightCycle * 24 + 6) % 24) * 60);
    const hh = Math.floor(totalMinutes / 60);
    const mm = totalMinutes % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  enterZoneImmediate(zoneId: string, spawnX: number, spawnZ?: number, spawnAlt = 0): void {
    const zone = this.getZone(zoneId);
    this.currentZoneId = zone.id;
    this.lootReceipt = undefined;
    if (this.prototypeCampaign) {
      // The optional roll call opens without a second notification.
      const roll = this.quests.white_roll;
      const locked = roll?.status === 'available';
      this.rail.enter(zone.id);
      if (locked && this.quests.white_roll.status === 'active') this.unreadQuestIds.add('white_roll');
    }
    this.projectiles = [];
    this.player.x = Math.max(40, Math.min(zone.width - 40, spawnX));
    const zVal = spawnZ ?? zone.floorY;
    this.player.z = Math.max(zone.zMin, Math.min(zone.zMax, zVal));
    this.player.alt = Math.max(0, spawnAlt);
    this.player.y = this.player.z - this.player.alt;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.vAlt = 0;
    this.player.vy = 0;
    this.player.onGround = true;
    this.player.actionPose = undefined;
    this.player.aiming = false;
    this.cancelReload();

    const rt = this.getRuntime(zone.id);
    rt.visited = true;
    if (!rt.spawned) {
      rt.spawned = true;
      const spawnCover = this.activeCover();
      for (const s of zone.initialSpawns) {
        const mz = Math.max(zone.zMin, Math.min(zone.zMax, s.z ?? zone.floorY));
        const monster = createMonster(s.kind, s.x, mz, zone.threatLevel, {
          neutral: s.neutral,
          dialogue: s.dialogue,
          alt: s.alt ?? 0,
        });
        monster.giftId = s.giftId;
        clearGroundSpawn(monster, zone, spawnCover);
        rt.monsters.push(monster);
      }
    }

    for (const npc of rt.monsters) {
      if (npc.giftId) npc.gifted = !!rt.lootedNodes[npc.giftId];
    }

    // Center camera immediately
    this.followPlayer(0, true);
  }

  protected announceArrival() {
    this.emit('toast', { text: this.getZone().name });
  }

  beginTransition(
    targetZone: string,
    targetX: number,
    targetZ?: number,
    sourceExit?: ExitDef,
    targetAlt = 0,
  ): void {
    if (this.transitionState !== 'none') return;

    // Indoor-outdoor pursuit check! If fleeing an outdoor zone into an indoor zone while hostile monsters are chasing nearby, schedule a door breach!
    const curZone = this.getZone();
    const dstZone = this.getZone(targetZone);
    if (curZone.zoneType === 'outdoor' && dstZone.zoneType === 'indoor' && !dstZone.isSafe) {
      const chasers = this.getRuntime().monsters.filter(
        (m) =>
          m.state !== 'dead' &&
          !m.neutral && !m.signalWave &&
          Math.abs(m.alt - this.player.alt) <= CONFIG.MONSTER_LOSE_ALT_RANGE &&
          Math.hypot(m.x - this.player.x, m.z - this.player.z) < 380 &&
          (m.state === 'chase' || m.state === 'windup' || m.state === 'attack'),
      );
      if (chasers.length > 0) {
        const returnExit = dstZone.exits.find((e) => e.targetZone === curZone.id);
        if (returnExit) {
          this.pendingBreaches.push({
            exitId: returnExit.id,
            sourceZoneId: curZone.id,
            targetZoneId: dstZone.id,
            monsterKind: chasers[0].kind,
            remainingTime: 5.5,
            maxTime: 5.5,
          });
          chasers[0].state = 'dead';
          chasers[0].deathTimer = 0;
        }
      }
    }

    this.pendingTransition = { targetZone, targetX, targetZ, targetAlt };
    this.transitionState = 'fade_out';
    const isStairs = sourceExit?.kind === 'stairs_up' || sourceExit?.kind === 'stairs_down';
    this.emit('sfx', { name: isStairs ? 'stairs_step' : 'door_transition', volume: 0.65 });
  }

  step(dt: number, input: InputSnapshot): void {
    const safeDt = Math.min(dt, 0.05);
    this.time += safeDt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - safeDt);
      return;
    }

    // Handle zone fade transitions
    if (this.transitionState === 'fade_out') {
      this.transitionAlpha = Math.min(1, this.transitionAlpha + safeDt * 4.2);
      if (this.transitionAlpha >= 1 && this.pendingTransition) {
        const pt = this.pendingTransition;
        this.pendingTransition = null;
        this.enterZoneImmediate(pt.targetZone, pt.targetX, pt.targetZ, pt.targetAlt ?? 0);
        this.transitionState = 'fade_in';
        this.announceArrival();
      }
      return;
    } else if (this.transitionState === 'fade_in') {
      this.transitionAlpha = Math.max(0, this.transitionAlpha - safeDt * 4.2);
      if (this.transitionAlpha <= 0) {
        this.transitionState = 'none';
      }
    }

    if (this.prototypeCampaign) this.updateCampaignClock(safeDt);

    // Death & respawn sequence
    if (this.player.dead) {
      this.player.respawnTimer -= safeDt;
      if (this.player.respawnTimer <= 0) this.completeRespawn();
      return;
    }

    this.updatePlayer(safeDt, input);
    this.updateBreaches(safeDt);
    this.updateMonsters(safeDt);
    this.updateProjectiles(safeDt);
    if (this.prototypeCampaign) this.rail.update(safeDt);
    this.updateDrops(safeDt);
    if (this.prototypeCampaign) {
      this.collectNearby();
      this.updateNightSpawns(safeDt);
      this.updateSupplyDrop(safeDt);
    }

    this.followPlayer(safeDt);
    if (this.player.aiming) {
      this.updateAim(input, false);
    }
  }

  private updateCampaignClock(safeDt: number): void {
    // Auto-save timer (slot 18 reserved for quick auto-save)
    this.autoSaveTimer += safeDt;
    if (this.autoSaveTimer >= CONFIG.AUTO_SAVE_INTERVAL) {
      this.autoSaveTimer = 0;
      this.saveToSlot(CONFIG.MAX_SAVE_SLOTS);
    }

    // Day/night clock advances outdoors only (per init.md)
    const zone = this.getZone();
    if (zone.zoneType === 'outdoor') {
      const prev = this.dayNightCycle;
      this.dayNightCycle += safeDt / CONFIG.DAY_NIGHT_DURATION;
      if (this.dayNightCycle >= 1) {
        this.dayNightCycle -= 1;
        this.dayCount += 1;
        this.emit('toast', { text: `第 ${this.dayCount} 天黎明到来` });
      }
      if (prev < CONFIG.NIGHT_START && this.dayNightCycle >= CONFIG.NIGHT_START) {
        this.emit('toast', { text: '夜幕降临！室外危险度提升，请开启手电筒 [F] 警戒！' });
      }
    }

  }

  protected groundSpeedFactor(): number { return 1; }

  private playActionPose(kind: NonNullable<PlayerState['actionPose']>['kind']): void {
    const duration = { throw: 0.27, heal: 0.6, land: 0.18, loot: 0.48 }[kind];
    this.player.actionPose = { kind, remaining: duration, duration };
  }

  private updatePlayer(dt: number, input: InputSnapshot): void {
    const p = this.player;
    const moveZ = input.moveZ ?? 0;

    // Timers
    if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    if (p.meleeAnimTimer > 0) {
      const before = p.meleeAnimTimer;
      p.meleeAnimTimer = Math.max(0, before - dt);
      const contact = p.meleeAnimDuration * (1 - PUNCH_CONTACT);
      if (before > contact && p.meleeAnimTimer <= contact && this.isUnarmed()) this.resolveMelee();
    }
    if (p.actionPose) {
      p.actionPose.remaining -= dt;
      if (p.actionPose.remaining <= 0) p.actionPose = undefined;
    }
    if (p.movementHoldTimer > 0) p.movementHoldTimer = Math.max(0, p.movementHoldTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hurtFlashTimer > 0) p.hurtFlashTimer = Math.max(0, p.hurtFlashTimer - dt);
    if (p.dropThroughTimer > 0) p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);
    if (p.coyoteTimer > 0) p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    if (p.jumpBufferTimer > 0) p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    // Flashlight toggle [F]
    if (input.flashlightJustPressed) {
      p.flashlightOn = !p.flashlightOn;
      this.emit('sfx', { name: 'flashlight_click', volume: 0.6 });
    }

    // Outfit skin toggle [V] (Base sleeveless #04 <-> Red-black winter coat #02)
    if (input.toggleOutfitJustPressed) {
      this.toggleOutfit();
    }

    // Quick heal [H]
    if (input.healJustPressed) {
      this.useQuickHeal();
    }

    if (nightCombat(this)) switchNightWeapon(this, input);
    else this.switchLegacyWeapon(input);
    this.updateCombat(input, dt, moveZ);
    this.updateMovement(input, dt, moveZ);
  }

  private switchLegacyWeapon(input: InputSnapshot) {
    const p = this.player;
    let targetSlot: 1 | 2 | 3 | 4 | null = input.weaponSlotJustPressed;
    let switchDir = 0;
    if (!targetSlot && input.weaponWheelDelta && input.weaponWheelDelta !== 0) {
      switchDir = input.weaponWheelDelta > 0 ? 1 : -1;
      const next = ((((p.weaponSlot - 1 + switchDir) % 4) + 4) % 4) + 1;
      targetSlot = next as 1 | 2 | 3 | 4;
    }
    if (targetSlot && targetSlot !== p.weaponSlot) {
      const prevSlot = p.weaponSlot;
      if (switchDir === 0) switchDir = targetSlot > prevSlot ? 1 : -1;
      p.weaponSlot = targetSlot;
      p.meleeAnimTimer = 0;
      p.actionPose = undefined;
      p.recoilWeapon = undefined;
      this.cancelReload();
      const w = this.getEquippedWeapon();
      if (w.type !== 'ranged') {
        p.aiming = false;
      } else {
        p.crosshairSpread = w.spreadMax ?? 0.22;
      }
      this.emit('sfx', { name: 'weapon_switch', volume: 0.55 });
      this.emit('weapon_switched', { slot: targetSlot, prevSlot, dir: switchDir });
    }

  }

  private updateCombat(input: InputSnapshot, dt: number, moveZ: number) {
    const p = this.player;
    const weapon = this.getEquippedWeapon();

    // Shift pressed during aim cancels aim immediately and enters sprint if moving
    if (p.aiming && input.sprintJustPressed) {
      p.aiming = false;
    }

    // Reloading
    if (input.reloadJustPressed && weapon.type === 'ranged') {
      this.startReload();
    }
    if (p.reloading) {
      p.reloadTimer += dt;
      if (p.reloadTimer >= p.reloadDuration) {
        this.completeReload();
      }
    }

    // Throwables have their own trigger. A quick toss never latches gun aim.
    if (nightCombat(this) && equippedGear(this) === 'grenade') {
      if (input.rightClickJustPressed && !input.sprintJustPressed) {
        if (p.aiming) p.aiming = false;
        else this.enterAim();
      }
      p.crosshairSpread = p.aiming ? Math.max(THROW_FOCUS, p.crosshairSpread - .24 * dt) : THROW_SPREAD;
      if (p.aiming || input.leftClickJustPressed) {
        const click = input.leftClickJustPressed && input.leftPressScreen;
        this.updateAim(click ? { ...input, aimScreen: click } : input, true);
      }
      if (input.leftClickJustPressed && p.attackCooldown <= 0 && !input.sprintJustPressed) {
        if (this.throwGrenade(moveZ) && p.aiming) p.crosshairSpread = THROW_SPREAD;
      }
    } else if (weapon.type === 'ranged') {
      const night = nightCombat(this);
      const wasAiming = p.aiming;
      if (input.rightClickJustPressed && !(night && input.sprintJustPressed)) {
        if (p.aiming) p.aiming = false;
        else this.enterAim();
      } else if (night && !p.aiming && input.leftClickJustPressed && !input.sprintJustPressed) {
        this.enterAim();
      }

      const shoot = night
        ? nightTrigger(p, input, !!weapon.auto, wasAiming)
        : weapon.auto ? input.leftHeld : input.leftClickJustPressed;
      if (p.aiming) {
        this.updateAim(input, true);
        // A fresh left click fires with the full spread set by enterAim().
        if (!(night && !wasAiming && shoot)) {
          const spreadMin = weapon.spreadMin ?? 0.03;
          const shrinkRate = weapon.shrinkRate ?? 0.36;
          p.crosshairSpread = Math.max(spreadMin, p.crosshairSpread - shrinkRate * dt);
        }
        if (shoot && !p.reloading && p.attackCooldown <= 0) this.fireRangedWeapon();
      } else if (night) {
        const max = weapon.spreadMax ?? 0.22;
        p.crosshairSpread = Math.min(max, (p.crosshairSpread || max) + dt * 1.2);
      } else if (input.leftClickJustPressed) {
        this.enterAim();
      }
    } else {
      if (input.leftClickJustPressed && p.attackCooldown <= 0) {
        if (this.isUnarmed() && input.aimScreen) this.updateAim(input, true);
        this.performMeleeAttack();
      }
    }

    // Grenade [Q]
    if (input.grenadeJustPressed && !nightCombat(this)) {
      this.throwGrenade(moveZ);
    }

    // Interact [E]
    if (input.interactJustPressed) {
      this.tryInteract();
    }

  }

  private updateMovement(input: InputSnapshot, dt: number, moveZ: number) {
    const zone = this.getZone();
    const p = this.player;
    // 2.5D Plane movement (X horizontal + Z depth, normalized diagonally!)
    const isMovingInput = input.moveX !== 0 || moveZ !== 0;
    const wantsSprint = input.sprintHeld && isMovingInput && !p.aiming && !p.reloading;
    let maxSpeed: number = wantsSprint ? CONFIG.RUN_SPEED : CONFIG.WALK_SPEED;
    if (p.aiming) maxSpeed = CONFIG.WALK_SPEED * CONFIG.AIM_WALK_MULTIPLIER;
    else if (p.reloading) maxSpeed = CONFIG.WALK_SPEED * CONFIG.RELOAD_WALK_MULTIPLIER;
    if (p.onGround && !input.jumpJustPressed) maxSpeed *= this.groundSpeedFactor();

    const heldX = p.movementHoldTimer > 0 ? 0 : input.moveX;
    const heldZ = p.movementHoldTimer > 0 ? 0 : moveZ;
    const diagNorm = heldX !== 0 && heldZ !== 0 ? Math.SQRT1_2 : 1;
    const targetVx = heldX * diagNorm * maxSpeed;
    const targetVz = heldZ * diagNorm * maxSpeed * CONFIG.Z_SPEED_RATIO;

    if (heldX !== 0 && !p.aiming && !this.holdingThrowFacing()) {
      p.facing = heldX > 0 ? 1 : -1;
    }

    const accel = p.onGround ? CONFIG.GROUND_ACCEL : CONFIG.AIR_ACCEL;
    const decel = p.onGround ? CONFIG.GROUND_DECEL : CONFIG.AIR_DECEL;

    // X velocity approach
    if (Math.abs(targetVx) > 0.1) {
      const rate = Math.sign(targetVx) === Math.sign(p.vx) || Math.abs(p.vx) < 1 ? accel : decel * 1.4;
      if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + rate * dt);
      else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - rate * dt);
    } else {
      if (p.vx > 0) p.vx = Math.max(0, p.vx - decel * dt);
      else if (p.vx < 0) p.vx = Math.min(0, p.vx + decel * dt);
    }

    // Z depth velocity approach
    const zAccel = accel * 0.85;
    const zDecel = decel * 0.9;
    if (Math.abs(targetVz) > 0.1) {
      const rate = Math.sign(targetVz) === Math.sign(p.vz) || Math.abs(p.vz) < 1 ? zAccel : zDecel * 1.4;
      if (p.vz < targetVz) p.vz = Math.min(targetVz, p.vz + rate * dt);
      else if (p.vz > targetVz) p.vz = Math.max(targetVz, p.vz - rate * dt);
    } else {
      if (p.vz > 0) p.vz = Math.max(0, p.vz - zDecel * dt);
      else if (p.vz < 0) p.vz = Math.min(0, p.vz + zDecel * dt);
    }

    const cover = this.activeCover();
    const radius = CONFIG.PLAYER_WIDTH / 2;
    // Only one-way decks allow drop-through. Solid roofs and props require walking off.
    if (input.jumpJustPressed) {
      if (input.downHeld && p.onGround && p.alt > 4) {
        if (!cover.some(b => b.solid && !b.platformPart && coverUnderfoot(b, p.x, p.z, radius) &&
          (b.top === p.alt || (b.platformIndex != null && zone.platforms[b.platformIndex].height === p.alt)))) {
          p.dropThroughTimer = 0.22;
          p.onGround = false;
          p.alt = Math.max(0, p.alt - 4);
        }
      } else {
        p.jumpBufferTimer = CONFIG.JUMP_BUFFER_TIME;
      }
    }

    if (p.onGround) {
      p.coyoteTimer = CONFIG.COYOTE_TIME;
    }

    const planarSpeed = Math.hypot(p.vx, p.vz / CONFIG.Z_SPEED_RATIO);

    // Execute jump along altitude axis!
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      const isRunJump = wantsSprint || planarSpeed > CONFIG.WALK_SPEED * 1.35;
      p.vAlt = isRunJump ? CONFIG.RUN_JUMP_VELOCITY : CONFIG.JUMP_VELOCITY;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.locomotion = isRunJump ? 'RUN_JUMP' : 'AIRBORNE';
      this.emit('sfx', { name: 'jump', volume: 0.5 });
    }

    // Integrate 3 axes: X, Z, Alt
    const startX = p.x, startZ = p.z, startAlt = p.alt, startVAlt = p.vAlt;
    p.alt += (p.vAlt - CONFIG.GRAVITY * dt / 2) * dt;
    p.vAlt -= CONFIG.GRAVITY * dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;

    // Clamp to walkable 2.5D ground plane
    p.x = Math.max(28, Math.min(zone.width - 28, p.x));
    p.z = Math.max(zone.zMin, Math.min(zone.zMax, p.z));
    const moved = moveWithCover(cover, { x: startX, z: startZ, alt: startAlt }, p,
      radius, CONFIG.PLAYER_HEIGHT, p.dropThroughTimer > 0);
    if (Math.abs(moved.x - p.x) > 1e-7 || moved.x === startX) p.vx = 0;
    if (Math.abs(moved.z - p.z) > 1e-7 || moved.z === startZ) p.vz = 0;
    p.x = moved.x;
    p.z = moved.z;

    // Check 3D platform support landing (must match X AND Z footprint AND cross height while falling!)
    let landed = false;
    if (p.vAlt <= 0) {
      let bestPlatH = -1;
      for (const box of cover) {
        if (!box.solid || box.platformPart || box.top > startAlt || box.top < p.alt || box.top <= bestPlatH) continue;
        if (!coverUnderfoot(box, p.x, p.z, radius)) continue;
        if ('roundedTimber' in box) slideOnTimber(p,box,zone.zMin,dt);
        else bestPlatH = box.top;
      }
      for (const plat of zone.platforms) {
        if (p.dropThroughTimer > 0) break;
        const inX = p.x >= plat.x - 10 && p.x <= plat.x + plat.width + 10;
        const inZ = p.z >= plat.zMin && p.z <= plat.zMax;
        if (!inX || !inZ || p.alt > plat.height || plat.height <= bestPlatH) continue;
        // A jump from below cannot land inside a prop sitting on the deck.
        if (cover.some(b => b.solid && b.propIndex != null && b.bottom === plat.height &&
          coverUnderfoot(b, p.x, p.z, radius))) continue;
        // Solve for the descending crossing. At low FPS the player can move
        // into the footprint after already passing below the platform.
        const speedSquared = startVAlt ** 2 + 2 * CONFIG.GRAVITY * (startAlt - plat.height);
        if (speedSquared < 0) continue;
        const t = (startVAlt + Math.sqrt(speedSquared)) / CONFIG.GRAVITY;
        if (t < 0 || t > dt + 1e-9) continue;
        const fraction = dt > 0 ? t / dt : 0;
        const x = startX + (p.x - startX) * fraction;
        const z = startZ + (p.z - startZ) * fraction;
        if (x < plat.x - 10 || x > plat.x + plat.width + 10 || z < plat.zMin || z > plat.zMax) continue;
        bestPlatH = plat.height;
      }
      if (bestPlatH >= 0) {
        p.alt = bestPlatH;
        p.vAlt = 0;
        landed = true;
      }
    }

    // Ground plane floor collision (alt = 0)
    if (!landed && p.alt <= 0) {
      p.alt = 0;
      p.vAlt = 0;
      landed = true;
    }

    // Sync screen-space compat fields
    p.y = p.z - p.alt;
    p.vy = -p.vAlt;

    const wasInAir = !p.onGround;
    p.onGround = landed;
    if (!landed && p.actionPose?.kind === 'land') p.actionPose = undefined;

    const isSnowSurface = zone.zoneType === 'outdoor' && zone.biome !== 'highway' && zone.biome !== 'base_roof';
    if (wasInAir && landed) {
      if (!p.actionPose) this.playActionPose('land');
      if (p.locomotion !== 'RUN_JUMP') {
        p.movementHoldTimer = Math.max(p.movementHoldTimer, CONFIG.LAND_HOLD_TIME);
      }
      this.emit('sfx', { name: isSnowSurface ? 'land_snow' : 'land_concrete', volume: 0.48 });
    }

    // Update locomotion state
    const moveMag = Math.hypot(p.vx, p.vz / CONFIG.Z_SPEED_RATIO);
    if (!p.onGround) {
      if (p.locomotion !== 'RUN_JUMP') p.locomotion = 'AIRBORNE';
    } else if (moveMag > CONFIG.WALK_SPEED * 1.35) {
      p.locomotion = 'RUN';
    } else if (moveMag > 10) {
      p.locomotion = 'WALK';
    } else {
      p.locomotion = 'IDLE';
    }

    // Surface-aware footsteps!
    if (p.onGround && moveMag > 25) {
      const nightRun = p.locomotion === 'RUN' && nightCombat(this);
      if (nightRun && wasInAir) {
        // The landing sound above already covers this contact.
        p.stepTimer = 0.37;
      } else if (nightRun) {
        // Keep the shared walk timer's phase, with a fixed 280 ms running beat.
        p.stepTimer -= dt * (0.37 / 0.28);
      } else {
        p.stepTimer -= dt * (p.locomotion === 'RUN' ? 1.72 : 1.0);
      }
      if (p.stepTimer <= 0) {
        // Carry overshoot across running steps to prevent frame-rate drift.
        p.stepTimer = nightRun ? p.stepTimer + 0.37 : 0.37;
        this.emit('sfx', {
          name: isSnowSurface ? 'step_snow' : 'step_concrete',
          volume: p.locomotion === 'RUN' ? 0.38 : 0.24,
        });
      }
    }
  }

  enterAim(): void {
    const p = this.player;
    const w = this.getEquippedWeapon();
    const grenade = nightCombat(this) && equippedGear(this) === 'grenade';
    if (!grenade && w.type !== 'ranged') return;
    p.aiming = true;
    p.aimOffsetX = p.facing * CONFIG.AIM_INITIAL_DIST;
    p.aimOffsetY = -8;
    p.aimAngle = Math.atan2(p.aimOffsetY, p.aimOffsetX);
    p.crosshairSpread = grenade ? THROW_SPREAD : w.spreadMax ?? 0.22;
    this.emit('sfx', { name: 'aim_enter', volume: 0.45 });
  }

  startReload(): boolean {
    const p = this.player;
    const w = this.getEquippedWeapon();
    if (w.type !== 'ranged' || !w.ammoId || !w.magSize || p.reloading) return false;
    if (p.mags[w.id] >= w.magSize) return false;
    if (this.inventory.getCount(w.ammoId) <= 0) {
      this.emit('sfx', { name: 'gun_empty' });
      this.emit('toast', { text: nightCombat(this) ? AMMO_NAMES[w.ammoId] + "已耗尽" : `${ITEM_DEFS[w.ammoId].name} 已耗尽！请返回基地制作或购买` });
      return false;
    }
    p.reloading = true;
    p.actionPose = undefined;
    p.reloadTimer = 0;
    p.reloadDuration = w.reloadTime ?? 1.3;
    this.emit('sfx', { name: 'reload_start' });
    return true;
  }

  cancelReload(): void {
    if (!this.player.reloading) return;
    this.player.reloading = false;
    this.player.reloadTimer = 0;
  }

  private completeReload(): void {
    const p = this.player;
    const w = this.getEquippedWeapon();
    p.reloading = false;
    p.reloadTimer = 0;
    if (!w.ammoId || !w.magSize) return;
    const needed = w.magSize - p.mags[w.id];
    const available = this.inventory.getCount(w.ammoId);
    const loadCount = Math.min(needed, available);
    if (loadCount > 0) {
      this.inventory.consumeItem(w.ammoId, loadCount);
      p.mags[w.id] += loadCount;
      this.emit('sfx', { name: 'reload_end' });
    }
  }

  private performMeleeAttack(): void {
    const p = this.player;
    const w = this.getEquippedWeapon();
    p.attackCooldown = w.cooldown;
    p.meleeAnimTimer = p.meleeAnimDuration;
    p.actionPose = undefined;
    if (this.isUnarmed()) {
      p.movementHoldTimer = Math.max(p.movementHoldTimer, 0.12);
      this.emit('sfx', { name: 'swing', volume: 0.28 });
      return;
    }
    this.emit('sfx', { name: 'swing' });
    // The sweep pivots at the grip. The blade radius is added by the renderer.
    this.emit('slash', { x: p.x + p.facing * 12, y: p.z - p.alt - 46, z: p.z, facing: p.facing, weaponId: w.id });
    this.resolveMelee();
  }

  private resolveMelee() {
    const p = this.player;
    const w = this.getEquippedWeapon();
    const fist = this.isUnarmed();

    const zone = this.getZone();
    const rt = this.getRuntime();
    const zRange = fist ? 18 : w.id === 'axe' ? CONFIG.MELEE_Z_RANGE_AXE : CONFIG.MELEE_Z_RANGE_CROWBAR;
    // Snapshot blockers for the whole swing, including the blow that breaks a prop.
    const cover = this.activeCover(true);
    const obstacle = meleeCover(cover, p, w.range, zRange);
    let hitAny = false;
    if (obstacle) {
      const { box, point } = obstacle;
      this.combatImpact(box, w.damage, point.x, point.z - point.alt, fist);
      hitAny = true;
    }

    for (const m of rt.monsters) {
      if (m.state === 'dead' || (zone.isSafe && m.neutral)) continue;
      const dx = m.x - p.x;
      const dz = Math.abs(m.z - p.z);
      const dAlt = Math.abs(m.alt - p.alt);
      // 3rd-axis Z-lane & altitude checks!
      if (dz > zRange || dAlt > 64) continue;
      if (fist && (m.alt > p.alt + 58 || m.alt + m.height < p.alt + 44)) continue;
      const inFront = Math.sign(dx) === p.facing && Math.abs(dx) <= w.range + m.width * 0.5;
      const inCore = fist ? dx === 0 : Math.abs(dx) <= 34;
      if (inFront || inCore) {
        if (meleeBlocked(cover, { x: p.x, z: p.z, alt: p.alt + 38 },
          { x: m.x, z: m.z, alt: m.alt + m.height * 0.45 })) continue;
        const dir = dx === 0 ? p.facing : Math.sign(dx);
        const killed = applyDamageToMonster(m, w.damage, dir, w.knockback);
        this.emit('damage_number', { x: m.x, y: m.y - m.height - 8, value: w.damage, crit: !fist && w.id === 'axe' });
        this.emit('hit_spark', { x: m.x, y: m.y - m.height * 0.55, color: 0x8beeff });
        hitAny = true;
        if (killed) this.handleMonsterDeath(m);
      }
    }

    if (hitAny) {
      this.hitstopTimer = 0.036;
      this.emit('sfx', { name: 'melee_hit' });
      this.emit('shake', { intensity: fist ? 1.6 : 5.5, duration: 0.14 });
    }
  }

  private combatImpact(box: CoverBox, damage: number, x: number, y: number, fist = false) {
    if (nightCombat(this) && 'nightBarrier' in box) {
      this.hitObject(box.id, fist && box.maxHp === 2 ? 1 : damage);
    } else this.damageCover(box, damage, x, y);
  }

  private fireRangedWeapon(): void {
    const p = this.player;
    const w = this.getEquippedWeapon();
    const zone = this.getZone();
    if (!w.ammoId || !w.magSize) return;

    if (p.mags[w.id] <= 0) {
      this.emit('sfx', { name: 'gun_empty' });
      this.startReload();
      return;
    }

    p.mags[w.id] -= 1;
    p.recoilWeapon = w.id;
    p.actionPose = undefined;
    p.attackCooldown = w.cooldown;
    p.movementHoldTimer = Math.max(p.movementHoldTimer, CONFIG.SHOT_HOLD_TIME);

    const ammoDef = ITEM_DEFS[w.ammoId];
    const damage = ammoDef?.damage ?? w.damage;
    const originalSpeed = ammoDef?.speed ?? 820;
    const speed = originalSpeed * 9;
    const lifetime = (nightCombat(this) ? w.range : originalSpeed * 1.5) / speed;
    const spreadOffset = (Math.random() * 2 - 1) * p.crosshairSpread;
    const angle = p.aimAngle + spreadOffset;

    const muzzleX = p.x + Math.cos(p.aimAngle) * 34;
    const muzzleAlt = p.alt + 52 - Math.sin(p.aimAngle) * 34;
    const muzzleZ = p.z;
    const muzzleScreenY = muzzleZ - muzzleAlt;

    // Derive gentle 2.5D depth aim velocity if crosshair points toward another lane on the ground band
    const crossScreenY = p.z - p.alt - 52 + p.aimOffsetY;
    let vz = 0;
    const aimedGroundZ = crossScreenY + 46;
    if (aimedGroundZ >= zone.zMin - 18 && aimedGroundZ <= zone.zMax + 18 && Math.abs(p.aimOffsetX) > 40) {
      const clampedTargetZ = Math.max(zone.zMin, Math.min(zone.zMax, aimedGroundZ));
      const horizTime = Math.max(0.08 / 9, (Math.hypot(p.aimOffsetX, p.aimOffsetY) - 34) / speed);
      vz = Math.max(-speed * 0.42, Math.min(speed * 0.42, (clampedTargetZ - muzzleZ) / horizTime));
    }
    // Projected Y is z - alt. Preserve the firing ray even when shooting
    // from a raised platform into another depth lane.
    const vAlt = vz - Math.sin(angle) * speed;

    this.projectiles.push({
      uid: `b_${uidCounter++}`,
      kind: 'bullet',
      launchX: p.x,
      focused: p.aiming && p.crosshairSpread <= 0.045,
      fromPlayer: true,
      origin: { x: p.x, z: p.z, alt: p.alt + 52 },
      x: muzzleX,
      z: muzzleZ,
      alt: muzzleAlt,
      y: muzzleScreenY,
      vx: Math.cos(angle) * speed,
      vz,
      vAlt,
      vy: vz - vAlt,
      damage,
      knockback: w.knockback,
      life: lifetime,
      maxLife: lifetime,
      radius: 5,
    });

    p.crosshairSpread = Math.min(w.spreadMax ?? 0.25, p.crosshairSpread + (w.shotBloom ?? 0.06));
    this.emit('sfx', { name: w.id === 'mp5' ? 'smg' : 'pistol' });
    this.emit('muzzle_flash', { x: muzzleX, y: muzzleScreenY, angle: p.aimAngle });
    this.emit('shell_casing', { x: p.x + p.facing * 10, y: p.z - p.alt - 52, z: p.z, facing: p.facing });
    this.emit('shake', { intensity: w.id === 'pistol' ? 4.2 : 2.6, duration: 0.09 });

    if (p.mags[w.id] === 0 && this.inventory.getCount(w.ammoId) > 0) {
      this.startReload();
    }
  }

  throwGrenade(moveZ = 0): boolean {
    const night = nightCombat(this);
    if (night && (equippedGear(this) !== 'grenade' || this.player.attackCooldown > 0)) return false;
    if (!this.inventory.consumeItem('grenade', 1)) {
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: nightCombat(this) ? '没有手榴弹' : '没有手榴弹了！可在 2F 制作台制造' });
      return false;
    }
    const p = this.player;
    const dir = p.aiming ? Math.cos(p.aimAngle) : p.facing;
    const launch = night ? grenadeLaunch(this, Math.random() * 2 - 1, Math.random() * 2 - 1) : {
      origin: { x: p.x, z: p.z, alt: p.alt + 56 },
      x: p.x + p.facing * 18, z: p.z, alt: p.alt + 56,
      vx: (dir >= 0 ? 1 : -1) * CONFIG.GRENADE_THROW_VX + p.vx * 0.35,
      vz: moveZ * 95 + p.vz * 0.4, vAlt: -CONFIG.GRENADE_THROW_VY,
    };
    this.projectiles.push({
      uid: `g_${uidCounter++}`,
      kind: 'grenade',
      fromPlayer: true,
      ...launch,
      y: launch.z - launch.alt,
      vy: launch.vz - launch.vAlt,
      damage: CONFIG.GRENADE_DAMAGE,
      knockback: 310,
      life: CONFIG.GRENADE_FUSE,
      maxLife: CONFIG.GRENADE_FUSE,
      radius: 8,
    });
    this.playActionPose('throw');
    if (night && p.actionPose) {
      if (Math.abs(launch.vx) > 1e-6) p.facing = launch.vx > 0 ? 1 : -1;
      p.attackCooldown = p.actionPose.duration;
    }
    this.emit('sfx', { name: 'grenade_throw' });
    return true;
  }

  useQuickHeal(): boolean {
    const p = this.player;
    if (p.hp >= p.maxHp) {
      this.emit('toast', { text: '当前生命值已满' });
      return false;
    }
    if (!this.inventory.consumeItem('medicine', 1)) {
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: '背包中没有战地急救包' });
      return false;
    }
    const before = p.hp;
    const strength = ITEM_DEFS.medicine.heal ?? 45;
    p.hp = Math.min(p.maxHp, before + strength);
    const heal = nightCombat(this) ? Number((p.hp - before).toFixed(10)) : strength;
    this.playActionPose('heal');
    this.emit('sfx', { name: 'heal' });
    this.emit('damage_number', { x: p.x, y: p.y - 90, value: heal, heal: true });
    const text = `使用战地急救包，恢复 ${heal} HP`;
    this.emit('toast', nightCombat(this) ? itemReceipt('medicine',-1,text) : { text });
    return true;
  }

  activateInventorySlot(slotIdx: number): boolean {
    const item = this.inventory.slots[slotIdx];
    if (!item) return false;
    const def = ITEM_DEFS[item.id];
    if (!def) return false;
    if (def.category === 'consumable' && def.heal) {
      if (this.player.hp >= this.player.maxHp) {
        this.emit('toast', { text: '生命值已满，无需使用急救包' });
        return false;
      }
      const before = this.player.hp;
      this.player.hp = Math.min(this.player.maxHp, before + def.heal);
      const heal = nightCombat(this) ? Number((this.player.hp - before).toFixed(10)) : def.heal;
      this.playActionPose('heal');
      item.count -= 1;
      if (item.count <= 0) this.inventory.slots[slotIdx] = null;
      this.emit('sfx', { name: 'heal' });
      this.emit('damage_number', { x: this.player.x, y: this.player.y - 90, value: heal, heal: true });
      return true;
    }
    if (def.category === 'armor') {
      if (this.inventory.equipArmorFromSlot(slotIdx)) {
        this.outfitMode = 'auto';
        this.emit('sfx', { name: 'pickup' });
        this.emit('toast', { text: `已装备 ${def.name} · 切换红黑外套（总减伤 ${Math.round(this.inventory.getArmorReduction() * 100)}%）` });
        return true;
      }
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: '护甲栏已满（最多 4 件）' });
      return false;
    }
    return false;
  }

  craftRecipe(recipeId: string): boolean {
    const rec = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!rec) return false;
    const res = this.inventory.transact(rec.costs, rec.outputs);
    if (!res.ok) {
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: res.reason === 'inventory_full' ? '背包空间不足，未扣除材料' : '材料不足，无法制作' });
      return false;
    }
    this.emit('sfx', { name: 'pickup' });
    this.emit('toast', { text: `制作完成：${rec.name}` });
    return true;
  }

  buyOffer(offerId: string): boolean {
    const off = MERCHANT_OFFERS.find((r) => r.id === offerId);
    if (!off) return false;
    const res = this.inventory.transact(off.costs, off.outputs);
    if (!res.ok) {
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: res.reason === 'inventory_full' ? '背包空间不足，未扣除材料' : '废金属材料不足' });
      return false;
    }
    this.emit('sfx', { name: 'pickup' });
    this.emit('toast', { text: `交易成功：${off.name}` });
    return true;
  }

  private withinPickup(x: number, z: number, alt: number): boolean {
    const p = this.player;
    return Math.abs(p.alt - alt) <= 8 &&
      Math.hypot(p.x - x, (p.z - z) * CONFIG.PICKUP_Z_SCALE) <= CONFIG.PICKUP_RADIUS;
  }

  private collectNearby(manualNode?: LootNodeDef): boolean {
    if (!this.prototypeCampaign || this.player.dead || this.transitionState !== 'none') return false;
    const zone = this.getZone(), rt = this.getRuntime();
    let received = false;
    for (const node of manualNode ? [manualNode] : zone.lootNodes) {
      if (!ordinaryCache(node) || rt.lootedNodes[node.id]) continue;
      const z = node.z ?? zone.floorY, alt = node.alt ?? 0;
      if (!this.withinPickup(node.x, z, alt)) continue;
      const key = zone.id + ':' + node.id;
      const remaining = this.pendingLoot[key] ??= rollContents(node);
      // Direct callers of tryInteract historically expect an atomic crate transaction.
      if (manualNode && !this.inventory.canAddItems(remaining)) continue;
      const taken = takeAvailable(this.inventory, remaining);
      if (!remaining.length) {
        rt.lootedNodes[node.id] = true;
        delete this.pendingLoot[key];
      }
      if (!taken.length) continue;
      received = true;
      this.lootReceipt = {
        until: this.time + 2,
        prompt: { kind: 'loot', id: node.id, label: node.label, x: node.x, y: z - alt, z, alt,
          sublabel: taken.map(g => `+${g.count} ${ITEM_DEFS[g.id].name}`).join('、') },
      };
      this.emit('sfx', { name: 'pickup' });
    }
    if (manualNode) return received;
    const supply = this.supplyDrop;
    if (supply.active && !supply.looted && supply.zoneId === zone.id &&
        this.withinPickup(supply.x, supply.z, 0)) {
      const remaining = this.pendingLoot.supply_drop ??= [
        { id: 'material', count: 6 }, { id: 'ammo_9mm', count: 24 },
        { id: 'medicine', count: 1 }, { id: 'grenade', count: 1 },
      ];
      const taken = takeAvailable(this.inventory, remaining);
      if (!remaining.length) {
        supply.looted = true;
        supply.active = false;
        delete this.pendingLoot.supply_drop;
      }
      if (taken.length) {
        received = true;
        this.emit('sfx', { name: 'pickup' });
        this.emit('toast', { text: '已回收空投：' + taken.map(g => `${ITEM_DEFS[g.id].name}×${g.count}`).join('、') });
      }
    }
    return received;
  }

  getActiveInteractPrompt(): InteractPrompt | null {
    const p = this.player;
    const zone = this.getZone();
    const rt = this.getRuntime();
    let best: InteractPrompt | null = null;
    let bestDist: number = CONFIG.INTERACT_RADIUS;

    const consider = (cand: InteractPrompt, dist: number) => {
      if (dist < bestDist) {
        bestDist = dist;
        best = cand;
      }
    };

    const dist25D = (tx: number, tz: number, tAlt: number): number => {
      if (Math.abs(p.alt - tAlt) > 64) return 9999;
      return Math.hypot(p.x - tx, (p.z - tz) * CONFIG.INTERACT_Z_SCALE);
    };

    // Neutral Survivor NPCs
    for (const m of rt.monsters) {
      if (m.state !== 'dead' && m.neutral) {
        const d = dist25D(m.x, m.z, m.alt);
        consider(
          {
            kind: 'npc',
            id: m.uid,
            x: m.x,
            y: m.y,
            z: m.z,
            alt: m.alt,
            label: MONSTER_SPECS[m.kind].name,
            sublabel: '[E] 对话交流',
          },
          d,
        );
      }
    }

    // Base Stations
    for (const st of zone.stations) {
      if (st.id === 'wl_radio' && this.rail.hold) continue;
      const sz = st.z ?? zone.zMin + 14;
      const sAlt = st.alt ?? 0;
      const d = dist25D(st.x, sz, sAlt);
      consider(
        {
          kind: 'station',
          id: st.id,
          x: st.x,
          y: sz - sAlt,
          z: sz,
          alt: sAlt,
          label: st.label,
          sublabel: st.kind === 'rail' ? '[E] ' + (st.prop === 'pump_valve' ? '转动手轮' : '接通线路') : '[E] 使用设施',
        },
        d,
      );
    }

    // Manual loot interactions only. Ordinary caches have lower-priority status text.
    for (const node of zone.lootNodes) {
      if (this.prototypeCampaign && ordinaryCache(node)) continue;
      if (rt.lootedNodes[node.id] && node.kind !== 'lore') continue;
      const nz = node.z ?? zone.floorY;
      const nAlt = node.alt ?? 0;
      const d = dist25D(node.x, nz, nAlt);
      let sub = '[E] 交互';
      if (node.id === MAIN_VAULT && rt.lootedNodes[BLACKBOX_TAKEN]) sub = '[E] 补领金库物资';
      else if (node.kind === 'safe') sub = '[E] 输入密码解锁';
      else if (node.kind === 'floorboard') sub = '[E] 用撬棍 [4] 撬开';
      else if (node.kind === 'lore') sub = '[E] 阅读记录';
      consider(
        {
          kind: 'loot',
          id: node.id,
          x: node.x,
          y: nz - nAlt,
          z: nz,
          alt: nAlt,
          label: node.label,
          sublabel: sub,
        },
        d,
      );
    }

    // Edge exits span the full depth plane. Doors, stairs and hatches check Z proximity.
    for (const ex of zone.exits) {
      const dx = Math.abs(p.x - ex.x);
      const eAlt = ex.alt ?? 0;
      if (Math.abs(p.alt - eAlt) > 68) continue;
      if (ex.kind === 'edge') {
        if (dx <= ex.width * 0.72) {
          consider(
            {
              kind: 'exit',
              id: ex.id,
              x: ex.x,
              y: p.z,
              z: p.z,
              alt: 0,
              label: ex.label,
              sublabel: '[E] 前往',
            },
            dx * 0.55,
          );
        }
      } else {
        // First Night wall doors use the rendered sill. Hatches and stairs retain their own Z.
        const wallDoor = ex.kind === 'door' && nightCombat(this);
        const ez = ex.z ?? (wallDoor ? zone.zMin : zone.zMin + 12);
        const dz = Math.abs(p.z - ez);
        // The cabin jambs span 126 of 630 source pixels, drawn at 315 wide and scaled by 1.11.
        const frameWidth = zone.zoneType === 'outdoor' ? Math.min(70, ex.width) : ex.width;
        const halfWidth = wallDoor ? frameWidth * this.getDepthScale(ez, zone) / 2 : ex.width * 0.68;
        if (dx <= halfWidth && dz <= (wallDoor ? 30 : 58)) {
          consider(
            {
              kind: 'exit',
              id: ex.id,
              x: ex.x,
              y: ez - eAlt,
              z: ez,
              alt: eAlt,
              label: ex.label,
              sublabel: '[E] 前往',
            },
            Math.hypot(dx, dz) * 0.65,
          );
        }
      }
    }

    // A short receipt is informational only. Real interactions always take priority.
    if (best) return best;
    const receipt = this.lootReceipt;
    if (receipt && receipt.until > this.time) {
      const { x, z, alt } = receipt.prompt;
      if (this.withinPickup(x, z, alt)) return receipt.prompt;
    }
    if (this.prototypeCampaign) {
      for (const node of zone.lootNodes) {
        if (!ordinaryCache(node) || rt.lootedNodes[node.id]) continue;
        const z = node.z ?? zone.floorY, alt = node.alt ?? 0;
        if (this.withinPickup(node.x, z, alt)) {
          return { kind: 'loot', id: node.id, x: node.x, z, alt, y: z - alt, label: node.label,
            sublabel: this.pendingLoot[zone.id + ':' + node.id] ? '背包空间不足' : '自动拾取' };
        }
      }
    }
    return null;
  }

  tryInteract(): boolean {
    const prompt = this.getActiveInteractPrompt();
    if (!prompt || prompt === this.lootReceipt?.prompt) return false;
    const zone = this.getZone();
    const rt = this.getRuntime();

    if (prompt.kind === 'exit') {
      const ex = zone.exits.find((e) => e.id === prompt.id);
      if (ex) {
        this.beginTransition(ex.targetZone, ex.targetX, ex.targetZ, ex, ex.targetAlt ?? 0);
        return true;
      }
    }

    if (prompt.kind === 'station') {
      const st = zone.stations.find((s) => s.id === prompt.id) as StationDef | undefined;
      if (!st) return false;
      if (st.kind === 'rail') return this.rail.interact(st.id);
      if (st.kind === 'medbay') {
        this.player.hp = this.player.maxHp;
        this.emit('sfx', { name: 'heal' });
        this.emit('toast', { text: '已在罗德岛医疗舱恢复全部生命值！' });
        return true;
      }
      this.emit('station_open', { stationKind: st.kind, label: st.label });
      return true;
    }

    if (prompt.kind === 'npc') {
      const npc = rt.monsters.find((m) => m.uid === prompt.id);
      if (npc) {
        let extra = '';
        // Use the persistent zone ledger even for NPCs spawned before loading a slot.
        if (npc.giftId && !rt.lootedNodes[npc.giftId]) {
          const gift = npc.kind === 'worker' || npc.kind === 'quilter' ? aid[npc.kind] : aid.survivor;
          if (this.inventory.transact([], gift).ok) {
            rt.lootedNodes[npc.giftId] = true;
            npc.gifted = true;
            extra = npc.kind === 'survivor' ? '\n\n[获得补给：废金属材料 ×3、9mm 弹药 ×12]'
              : '\n\n[获得补给：' + gift.map(item => ITEM_DEFS[item.id].name + ' ×' + item.count).join('、') + ']';
            this.emit('sfx', { name: 'pickup' });
          } else {
            extra = '\n\n[背包空间不足，整理后再来交谈领取补给。]';
          }
        }
        const dialogue = npc.kind === 'traveller' ? travellerHint(this) : npc.dialogue;
        this.emit('dialogue', {
          speaker: MONSTER_SPECS[npc.kind].name,
          text: (dialogue ?? '「祝你好运，干员。夜晚尽量留在灯光或室内。」') + extra,
        });
        return true;
      }
    }

    if (prompt.kind === 'loot') {
      const node = zone.lootNodes.find((n) => n.id === prompt.id) as LootNodeDef | undefined;
      if (!node) return false;
      if (this.prototypeCampaign && ordinaryCache(node)) {
        const taken = this.collectNearby(node);
        if (taken) this.playActionPose('loot');
        return taken;
      }

      if (node.kind === 'lore') {
        if (!rt.lootedNodes[node.id] && node.id.startsWith('wl_tag_')) this.rail.recordTag();
        if (node.codeHint) {
          this.discoveredCodes[node.id] = node.codeHint;
        }
        rt.lootedNodes[node.id] = true;
        this.emit('sfx', { name: 'pickup' });
        this.emit('lore_open', {
          title: node.loreTitle ?? node.label,
          text: node.loreText ?? '',
          code: node.codeHint,
        });
        return true;
      }

      if (node.kind === 'safe') {
        if (node.id === MAIN_VAULT && rt.lootedNodes[BLACKBOX_TAKEN]) return this.grantLootNode(node);
        this.emit('passcode_prompt', { nodeId: node.id, label: node.label });
        return true;
      }

      if (node.kind === 'floorboard' && node.requiresCrowbar) {
        if (this.getEquippedWeapon().id !== 'crowbar') {
          this.emit('sfx', { name: 'error' });
          this.emit('toast', { text: '需要按 [4] 切换至「重型撬棍」才能撬开松动地板！' });
          return false;
        }
      }

      return this.grantLootNode(node);
    }

    return false;
  }

  tryUnlockSafe(nodeId: string, enteredCode: string): boolean {
    const prompt = this.getActiveInteractPrompt();
    if (prompt?.kind !== 'loot' || prompt.id !== nodeId) return false;
    const zone = this.getZone();
    const node = zone.lootNodes.find((n) => n.id === nodeId && n.kind === 'safe');
    if (!node) return false;
    if (enteredCode.trim() !== node.passcode) {
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: '密码错误！请仔细查看探索区域的终端与笔记线索。' });
      return false;
    }
    return this.grantLootNode(node);
  }

  private grantLootNode(node: LootNodeDef): boolean {
    const rt = this.getRuntime();
    if (rt.lootedNodes[node.id]) return false;

    const collectingRemainder = node.id === MAIN_VAULT && rt.lootedNodes[BLACKBOX_TAKEN];
    let granted = rollContents(node);
    if (collectingRemainder) granted = granted.filter(item => item.id !== 'rhodes_blackbox');

    let partial = false;
    if (!this.inventory.canAddItems(granted)) {
      const box = node.id === MAIN_VAULT && granted.find(g => g.id === 'rhodes_blackbox');
      if (!box || !this.inventory.canAddItems([box])) {
        this.emit('sfx', { name: 'error' });
        this.emit('toast', { text: collectingRemainder ? '空间不足，护甲与弹药仍保存在金库中。' : '背包已满，无法取出物资！' });
        return false;
      }
      granted = [box];
      partial = true;
    }

    for (const g of granted) this.inventory.addItem(g.id, g.count);
    rt.lootedNodes[partial ? BLACKBOX_TAKEN : node.id] = true;
    if (node.kind === 'floorboard') {
      this.player.actionPose = undefined;
      this.player.meleeAnimTimer = this.player.meleeAnimDuration;
    } else {
      this.playActionPose('loot');
    }
    const lootSfx = node.kind === 'floorboard' ? 'crowbar_pry' : node.kind === 'safe' ? 'safe_unlock' : 'loot_open';
    this.emit('sfx', { name: lootSfx, volume: 0.72 });
    const summary = granted.map((g) => `${ITEM_DEFS[g.id]?.name ?? g.id}×${g.count}`).join('、');
    this.emit('toast', { text: partial ? '已取出黑匣子。护甲与弹药留在金库，可稍后补领。' : `搜刮成功：获得 ${summary}` });
    return true;
  }

  private updateBreaches(dt: number): void {
    const zone = this.getZone();
    const rt = this.getRuntime();
    for (let i = this.pendingBreaches.length - 1; i >= 0; i--) {
      const b = this.pendingBreaches[i];
      if (b.targetZoneId !== zone.id) continue;
      const prevSec = Math.ceil(b.remainingTime);
      b.remainingTime -= dt;
      const curSec = Math.ceil(b.remainingTime);
      if (curSec !== prevSec && curSec > 0 && curSec <= 4) {
        this.emit('sfx', { name: 'breach_bang', volume: 0.72 });
        this.emit('shake', { intensity: 3.5, duration: 0.12 });
        this.emit('breach_warning', { exitId: b.exitId, remaining: curSec });
      }
      if (b.remainingTime <= 0) {
        const ex = zone.exits.find((e) => e.id === b.exitId);
        if (ex) {
          rt.barricadeHp[ex.id] = 0;
          const ez = Math.max(zone.zMin, Math.min(zone.zMax, (ex.z ?? zone.zMin + 12) + 18));
          const intruder = createMonster(b.monsterKind, ex.x + 24, ez, zone.threatLevel);
          clearGroundSpawn(intruder, zone, this.activeCover());
          intruder.state = 'chase';
          rt.monsters.push(intruder);
          this.emit('sfx', { name: 'breach_break', volume: 0.55 });
          this.emit('shake', { intensity: 8, duration: 0.25 });
          this.emit('breach_broken', { exitId: ex.id });
          this.emit('toast', { text: `警告！追击的${MONSTER_SPECS[b.monsterKind].name}撞破了门板闯入室内！` });
        }
        this.pendingBreaches.splice(i, 1);
      }
    }
  }

  private updateMonsters(dt: number): void {
    const p = this.player;
    const zone = this.getZone();
    const rt = this.getRuntime();
    const boxes = this.activeCover();
    const blockedStrike = (m: MonsterEntity) => meleeBlocked(boxes,
      { x: m.x, z: m.z, alt: m.alt + m.height * 0.45 },
      { x: p.x, z: p.z, alt: p.alt + 38 });

    for (let i = rt.monsters.length - 1; i >= 0; i--) {
      const m = rt.monsters[i];
      m.animTime += dt;
      if (m.flashTimer > 0) m.flashTimer = Math.max(0, m.flashTimer - dt);
      if (m.attackCooldown > 0) m.attackCooldown = Math.max(0, m.attackCooldown - dt);
      if (m.rangedCooldown > 0) m.rangedCooldown = Math.max(0, m.rangedCooldown - dt);
      if ((m.voiceCooldown ?? 0) > 0) m.voiceCooldown = Math.max(0, (m.voiceCooldown ?? 0) - dt);

      if (m.state === 'dead') {
        m.deathTimer -= dt;
        if (m.kind === 'wisp') {
          m.vAlt -= CONFIG.GRAVITY * dt;
          m.alt = Math.max(this.getSupportHeight(m.x, m.z, m.alt, zone), m.alt + m.vAlt * dt);
          m.y = m.z - m.alt;
        }
        if (m.deathTimer <= 0) rt.monsters.splice(i, 1);
        continue;
      }

      const start = { x: m.x, z: m.z, alt: m.alt };
      if (m.stunTimer > 0) {
        m.stunTimer -= dt;
        m.x += m.vx * dt;
        m.vx *= Math.pow(0.08, dt);
        this.resolveMonsterMovement(m, zone, dt, start, boxes);
        if (m.stunTimer <= 0) m.state = m.neutral ? 'idle' : 'chase';
        continue;
      }

      // Neutral survivor gentle 2.5D patrol
      if (m.neutral) {
        if (isCivilian(m.kind)) {
          advanceCivilian(m, p, zone, boxes, northWalks[m.kind], dt,
            () => this.resolveMonsterMovement(m, zone, dt, start, boxes));
          continue;
        }
        const driftX = Math.sin(this.time * 0.7 + i) * 55;
        const driftZ = Math.cos(this.time * 0.5 + i) * 14;
        const goalX = m.patrolOriginX + driftX;
        const goalZ = Math.max(zone.zMin + 8, Math.min(zone.zMax - 8, m.patrolOriginZ + driftZ));
        const diffX = goalX - m.x;
        const diffZ = goalZ - m.z;
        if (Math.hypot(diffX, diffZ) > 6) {
          m.facing = diffX >= 0 ? 1 : -1;
          const len = Math.hypot(diffX, diffZ);
          m.vx = (diffX / len) * 32;
          m.vz = (diffZ / len) * 20;
          m.x += m.vx * dt;
          m.z += m.vz * dt;
          m.state = 'patrol';
        } else {
          m.vx = 0;
          m.vz = 0;
          m.state = 'idle';
        }
        this.resolveMonsterMovement(m, zone, dt, start, boxes);
        continue;
      }

      const dx = p.x - m.x;
      const dz = p.z - m.z;
      const dAlt = Math.abs(p.alt - m.alt);
      const distX = Math.abs(dx);
      const distZ = Math.abs(dz);
      const dist = Math.hypot(dx, dz * 1.25);

      if (m.kind === 'clacker' || m.kind === 'wisp') {
        // Resolve the swept dash before applying contact damage. Its proposed
        // endpoint may be on the far side of a thin obstacle in a long frame.
        let contact = false;
        tickRailEnemy(m, p, zone, dt, this.projectiles, () => { contact = true; });
        const proposedX = m.x;
        this.resolveMonsterMovement(m, zone, dt, start, boxes);
        if (contact && Math.abs(m.x - proposedX) < 1e-6 && !blockedStrike(m)) {
          this.damagePlayer(m.damage, m.facing);
        }
        continue;
      }

      // Windup telegraph before 3-axis melee hit
      if (m.state === 'windup') {
        m.vx = 0;
        m.vz = 0;
        m.windupTimer -= dt;
        if (m.kind === 'mask') {
          advanceMask(m, zone, dt);
          this.resolveMonsterMovement(m, zone, dt, start, boxes);
        }
        if (m.windupTimer <= 0) {
          m.state = 'attack';
          m.attackCooldown = MONSTER_SPECS[m.kind].attackCooldown;
          const hit = isInfected(m.kind) ? northStrike(m, p) :
            distX <= m.attackRange + 14 && distZ <= CONFIG.MONSTER_ATTACK_Z_RANGE + 8 &&
            dAlt <= CONFIG.MONSTER_ATTACK_ALT_RANGE;
          if (hit && !blockedStrike(m)) {
            this.damagePlayer(m.damage, Math.sign(dx) || m.facing);
          }
        }
        m.y = m.z - m.alt;
        continue;
      }

      if (m.state === 'attack') {
        m.vx = 0;
        m.vz = 0;
        if (m.attackCooldown <= MONSTER_SPECS[m.kind].attackCooldown * 0.65) {
          m.state = 'chase';
        }
        m.y = m.z - m.alt;
        continue;
      }

      // Standing still below a platform changes the pose, but retains the target.
      const wasWaiting = m.state === 'idle' && m.waitingBelowTarget;
      const tracking = m.state === 'chase' || wasWaiting;
      const activeDetect = tracking ? m.detectRange * 1.45 : m.detectRange;
      const activeAltDetect = tracking ? CONFIG.MONSTER_LOSE_ALT_RANGE : CONFIG.MONSTER_DETECT_ALT_RANGE;
      m.waitingBelowTarget = false;

      if (dist <= activeDetect && dAlt <= activeAltDetect) {
        const minStandOff = (m.width + CONFIG.PLAYER_WIDTH) * 0.45;
        const desiredZ =
          distX > m.attackRange * 2.2
            ? Math.max(zone.zMin + 6, Math.min(zone.zMax - 6, p.z + m.laneOffset))
            : p.z;
        const goalDz = desiredZ - m.z;
        // Hysteresis deadzone when waiting underneath an elevated platform to prevent idle<->chase jitter!
        const underPlatformIdle = wasWaiting && dAlt > CONFIG.MONSTER_ATTACK_ALT_RANGE;
        const xThreshold = underPlatformIdle ? minStandOff + 26 : minStandOff;
        const zThreshold = underPlatformIdle ? 20 : 8;
        const needX = distX > xThreshold ? Math.sign(dx) : 0;
        const needZ = Math.abs(goalDz) > zThreshold ? Math.sign(goalDz) : 0;

        m.facing = dx >= 0 ? 1 : -1;

        // Raider ranged stone throw in 3D (x, z, alt)
        if (m.kind === 'raider' && distX > 130 && distX < 390 && distZ < 120 && m.rangedCooldown <= 0) {
          m.rangedCooldown = 2.5;
          const flightT = Math.max(0.35, distX / 310);
          const svx = dx / flightT;
          const svz = dz / flightT;
          const startAlt = m.alt + 52;
          const targetAlt = p.alt + 46;
          const svAlt = (targetAlt - startAlt) / flightT + 0.5 * CONFIG.GRAVITY * 0.32 * flightT;
          this.projectiles.push({
            uid: `st_${uidCounter++}`,
            kind: 'stone',
            fromPlayer: false,
            origin: { x: m.x, z: m.z, alt: startAlt },
            x: m.x + m.facing * 18,
            z: m.z,
            alt: startAlt,
            y: m.z - startAlt,
            vx: svx,
            vz: svz,
            vAlt: svAlt,
            vy: svz - svAlt,
            damage: Math.round(m.damage * 0.75),
            knockback: 120,
            life: 1.8,
            maxLife: 1.8,
            radius: 6,
          });
          this.emit('sfx', { name: 'swing', volume: 0.45 });
        }

        // Melee windup trigger requires ALL 3 AXES alignment!
        if (
          distX <= m.attackRange &&
          distZ <= CONFIG.MONSTER_ATTACK_Z_RANGE &&
          dAlt <= CONFIG.MONSTER_ATTACK_ALT_RANGE &&
          (m.kind !== 'blackice' || northStrike(m, p)) &&
          m.attackCooldown <= 0 && !blockedStrike(m)
        ) {
          m.state = 'windup';
          m.windupTimer = MONSTER_SPECS[m.kind].windupDuration;
          if (m.kind === 'mask') m.targetX = p.x;
          if (m.kind !== 'survivor' && !isCivilian(m.kind) && (m.voiceCooldown ?? 0) <= 0) {
            this.emit('sfx', { name: isInfected(m.kind) ? 'monster_zombie' : `monster_${m.kind}`, volume: 0.45 });
            m.voiceCooldown = m.kind === 'hound' ? 2.8 + Math.random() * 1.4 : 3.5 + Math.random() * 1.8;
          }
          m.vx = 0;
          m.vz = 0;
          m.y = m.z - m.alt;
          continue;
        }

        // Approach player on 2.5D plane; if (x, z) is already closed in but altitude is unreachable, stand idle instead of running in place!
        if (needX !== 0 || needZ !== 0) {
          if (!tracking && m.kind !== 'survivor' && !isCivilian(m.kind) && (m.voiceCooldown ?? 0) <= 0) {
            this.emit('sfx', { name: isInfected(m.kind) ? 'monster_zombie' : `monster_${m.kind}`, volume: 0.42 });
            const unreachableAbove = dAlt > CONFIG.MONSTER_ATTACK_ALT_RANGE;
            m.voiceCooldown = unreachableAbove
              ? 5.0 + Math.random() * 2.5
              : m.kind === 'hound'
                ? 3.5 + Math.random() * 2.0
                : 4.5 + Math.random() * 2.5;
          }
          m.state = 'chase';
          const norm = needX !== 0 && needZ !== 0 ? Math.SQRT1_2 : 1;
          m.vx = needX * norm * m.speed;
          m.vz = needZ * norm * m.speed * CONFIG.Z_SPEED_RATIO;
          m.x += m.vx * dt;
          m.z += m.vz * dt;
        } else {
          m.vx = 0;
          m.vz = 0;
          m.waitingBelowTarget = dAlt > CONFIG.MONSTER_ATTACK_ALT_RANGE;
          m.state = m.waitingBelowTarget ? 'idle' : 'chase';
        }
      } else {
        // Gentle 2.5D idle/patrol
        m.aiTimer -= dt;
        if (m.aiTimer <= 0) {
          m.aiTimer = 1.6 + Math.random() * 2.2;
          m.targetX = m.patrolOriginX + (Math.random() * 2 - 1) * 140;
          m.targetZ = Math.max(
            zone.zMin + 8,
            Math.min(zone.zMax - 8, m.patrolOriginZ + (Math.random() * 2 - 1) * 42),
          );
        }
        const tx = m.targetX ?? m.x;
        const tz = m.targetZ ?? m.z;
        const pdx = tx - m.x;
        const pdz = tz - m.z;
        if (Math.hypot(pdx, pdz) > 12) {
          m.facing = pdx >= 0 ? 1 : -1;
          const len = Math.hypot(pdx, pdz);
          m.vx = (pdx / len) * m.speed * 0.38;
          m.vz = (pdz / len) * m.speed * 0.25;
          m.x += m.vx * dt;
          m.z += m.vz * dt;
          m.state = 'patrol';
        } else {
          m.vx = 0;
          m.vz = 0;
          m.state = 'idle';
        }
      }

      this.resolveMonsterMovement(m, zone, dt, start, boxes);
    }
  }

  private resolveMonsterMovement(m: MonsterEntity, zone: ZoneDef, dt: number,
    start: { x: number; z: number; alt: number }, boxes: readonly CoverBox[]): void {
    const point = moveWithCover(boxes, start, m, m.width * 0.4, m.height, false);
    const wantedX = m.x;
    m.x = Math.max(36, Math.min(zone.width - 36, point.x));
    m.z = Math.max(zone.zMin, Math.min(zone.zMax, point.z));
    const attemptedMove = m.vx !== 0 || m.vz !== 0;
    if (m.x === start.x) m.vx = 0;
    if (m.z === start.z) m.vz = 0;
    if (m.kind === 'clacker' && m.state === 'attack' && Math.abs(m.x - wantedX) > 1e-6) {
      m.vx = 0;
      m.state = 'idle';
      m.attackCooldown = MONSTER_SPECS.clacker.attackCooldown;
    }
    if (attemptedMove && m.vx === 0 && m.vz === 0 && (m.state === 'patrol' || m.state === 'chase')) {
      m.waitingBelowTarget = m.state === 'chase';
      m.state = 'idle';
    }
    if (m.alt > 0 && m.kind !== 'wisp') {
      const sup = this.getSupportHeight(m.x, m.z, m.alt, zone);
      if (sup < m.alt) {
        m.vAlt -= CONFIG.GRAVITY * dt;
        m.alt = Math.max(sup, m.alt + m.vAlt * dt);
        if (m.alt <= sup) m.vAlt = 0;
      }
    }
    m.y = m.z - m.alt;
    m.vy = -m.vAlt;
  }

  private damagePlayer(rawDamage: number, knockDir: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.dead) return;
    const reduction = this.inventory.getArmorReduction();
    const dmg = Math.max(1, Math.round(rawDamage * (1 - reduction)));
    p.hp = Math.max(0, p.hp - dmg);
    p.invulnTimer = CONFIG.INVULN_TIME;
    p.hurtFlashTimer = 0.32;
    p.actionPose = undefined;
    p.vx = knockDir * 190;
    this.emit('sfx', { name: 'player_hurt' });
    this.emit('damage_number', { x: p.x, y: p.y - 92, value: dmg, playerHit: true });
    this.emit('shake', { intensity: 6.5, duration: 0.2 });

    if (p.hp <= 0) this.onPlayerDeath();
  }

  protected onPlayerDeath(): void {
    const p = this.player;
    p.dead = true;
    p.respawnTimer = CONFIG.RESPAWN_DELAY;
    p.aiming = false;
    this.cancelReload();
    this.emit('sfx', { name: 'player_death' });
    this.emit('toast', { text: '你倒下了！正在紧急撤回罗德岛驻地医疗恢复...' });
  }

  protected completeRespawn(): void {
    const p = this.player;
    p.dead = false;
    p.hp = p.maxHp;
    p.invulnTimer = 1.2;
    this.enterZoneImmediate('base_exterior', 680, ZONE_DEFS.base_exterior.floorY, 0);
    this.emit('sfx', { name: 'heal' });
    this.emit('toast', { text: '已在罗德岛前沿驻地满血复苏' });
  }

  private handleMonsterDeath(m: MonsterEntity): void {
    // Radio waves can be restarted indefinitely by leaving the station.
    if (m.signalWave) return;
    this.killCounts[m.kind] = (this.killCounts[m.kind] ?? 0) + 1;
    this.recordQuestKill(m.kind);
    this.grantXp(m.xpReward);

    const zone = this.getZone();
    const drops = rollMonsterDrops(m.kind);
    const rt = this.getRuntime();
    for (let i = 0; i < drops.length; i++) {
      const dz = Math.max(zone.zMin + 6, Math.min(zone.zMax - 6, m.z + (i % 2 === 0 ? -6 : 6)));
      const dAlt = m.alt + 16;
      rt.drops.push({
        uid: `d_${uidCounter++}`,
        itemId: drops[i].id,
        count: drops[i].count,
        x: m.x + (i - (drops.length - 1) * 0.5) * 24,
        z: dz,
        alt: dAlt,
        y: dz - dAlt,
        vAlt: 140 + Math.random() * 50,
        bobPhase: Math.random() * Math.PI * 2,
        age: 0,
      });
    }
  }

  grantXp(amount: number): void {
    const p = this.player;
    p.xp += amount;
    let needed = this.getXpForNextLevel();
    while (p.xp >= needed) {
      p.xp -= needed;
      p.level += 1;
      p.maxHp += CONFIG.HP_PER_LEVEL;
      p.hp = p.maxHp;
      needed = this.getXpForNextLevel();
      this.emit('level_up', { level: p.level });
      this.emit('sfx', { name: 'heal' });
      this.emit('toast', { text: `等级提升至 Lv.${p.level}！最大生命值提升至 ${p.maxHp}` });
    }
  }

  private updateProjectiles(dt: number): void {
    const zone = this.getZone();
    const rt = this.getRuntime();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const travel = Math.min(dt, pr.life);
      pr.life -= dt;
      // A previous projectile may have broken a barrier in this tick.
      const boxes = this.activeCover();
      const origin = pr.origin;
      pr.origin = undefined;
      const gravity = CONFIG.GRAVITY * (pr.kind === 'grenade' ? 0.85 : pr.kind === 'stone' ? 0.32 : 0);
      const arc = pr.kind === 'grenade' && nightCombat(this) ? grenadeStep(pr, travel, boxes, origin) : undefined;
      const end = arc?.target ?? {
        x: pr.x + pr.vx * travel,
        z: pr.z + pr.vz * travel,
        alt: pr.alt + (pr.vAlt - gravity * travel / 2) * travel,
      };
      pr.vAlt = arc?.vAlt ?? (pr.vAlt - gravity * travel);
      if (pr.kind === 'grenade') {
        const handHit = !arc && origin ? firstCover(boxes, origin, pr) : undefined;
        const hit = arc ? arc.hit : handHit ?? firstCover(boxes, pr, end);
        let impact = 0;
        if (origin && handHit) {
          impact = bounceCover(pr, origin, pr, handHit);
        } else if (hit) {
          impact = bounceCover(pr, arc?.start ?? pr, end, hit);
        } else {
          Object.assign(pr, end);
        }
        if (pr.alt <= 6) {
          pr.alt = 6;
          impact = Math.max(impact, -pr.vAlt);
          pr.vAlt = Math.abs(pr.vAlt) * 0.42;
          // Night throws target first contact. Bleed horizontal momentum on
          // the ground so a long throw won't bounce beyond its blast radius.
          const retention = arc ? 0.27 : 0.62;
          pr.vx *= retention;
          pr.vz *= retention;
        }
        if (impact > 145 && pr.life > 0) {
          this.emit('sfx', { name: 'grenade_bounce', volume: Math.min(0.5, impact / 1100) });
        }
        pr.x = Math.max(24, Math.min(zone.width - 24, pr.x));
        pr.z = Math.max(zone.zMin, Math.min(zone.zMax, pr.z));
        pr.y = pr.z - pr.alt;
        pr.vy = pr.vz - pr.vAlt;
        if (pr.life <= 0) {
          this.explodeGrenade(pr);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Check the shoulder-to-muzzle segment too: a nearby wall may lie
      // entirely behind the spawned projectile.
      const handHit = origin && traceShot(boxes, origin, pr, pr.fromPlayer, rt.monsters, this.player, zone.isSafe);
      const hit = handHit ?? traceShot(boxes, pr, end, pr.fromPlayer, rt.monsters, this.player, zone.isSafe);
      if (pr.kind === 'bullet' && pr.fromPlayer && nightCombat(this)) {
        const stop = hit?.point ?? end;
        const close = origin && traceDisk(this, pr, origin, handHit?.point ?? pr);
        const disk = close ?? (handHit ? undefined : traceDisk(this, pr, pr, stop));
        if (!handHit && !close) {
          this.emit('bullet_trace', { x: pr.x, y: pr.y, tx: disk?.x ?? stop.x, ty: disk?.y ?? stop.z - stop.alt });
        }
        if (disk) {
          this.emit('hit_spark', { x: disk.x, y: disk.y, color: 0xffd166 });
          this.emit('sfx', { name: 'bullet_hit' });
          if (disk.hint) this.emit('toast', { text: disk.hint });
          else this.hitObject(disk.id, pr.damage);
          this.projectiles.splice(i, 1);
          continue;
        }
      }
      if (hit) {
        const { x, z, alt } = hit.point;
        const y = z - alt;
        const dir = Math.sign(pr.vx) || 1;
        if (hit.box) {
          if (hit.box.maxHp === undefined) this.emit('hit_spark', { x, y, color: 0xffd166 });
          else this.combatImpact(hit.box, pr.damage, x, y);
        } else if (hit.monster) {
          const m = hit.monster;
          const killed = applyDamageToMonster(m, pr.damage, dir, pr.knockback);
          this.emit('sfx', { name: 'bullet_hit' });
          this.emit('hit_spark', { x, y, color: 0xffd166 });
          this.emit('damage_number', { x: m.x, y: m.y - m.height - 6, value: pr.damage });
          if (killed) this.handleMonsterDeath(m);
        } else {
          this.damagePlayer(pr.damage, dir);
          if (pr.kind === 'coldlight') this.emit('hit_spark', { x, y, color: 0x63faff });
        }
        this.projectiles.splice(i, 1);
        continue;
      }
      Object.assign(pr, end);
      pr.y = pr.z - pr.alt;
      pr.vy = pr.vz - pr.vAlt;
      if (pr.life <= 0 || pr.x < 0 || pr.x > zone.width || pr.alt < -12 ||
          pr.alt > 620 - this.cameraTop || pr.z < zone.zMin - 40 || pr.z > zone.zMax + 40) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private explodeGrenade(pr: ProjectileEntity): void {
    const rt = this.getRuntime();
    const zone = this.getZone();
    this.emit('sfx', { name: 'explosion' });
    this.emit('explosion', { x: pr.x, y: pr.z - pr.alt, z: pr.z, radius: CONFIG.GRENADE_RADIUS });
    this.emit('shake', { intensity: 11, duration: 0.34 });
    const cover = this.activeCover();
    for (const { box, point, distance } of blastTargets(cover, pr)) {
      const damage = pr.damage * (1 - 0.45 * distance / CONFIG.GRENADE_RADIUS);
      this.combatImpact(box, damage, point.x, point.z - point.alt);
    }

    for (const m of rt.monsters) {
      if (m.state === 'dead' || (zone.isSafe && m.neutral)) continue;
      // 2.5D elliptical ground blast check + vertical altitude check!
      const dist = Math.hypot(m.x - pr.x, (m.z - pr.z) * CONFIG.GRENADE_Z_SCALE);
      if (dist <= CONFIG.GRENADE_RADIUS && Math.abs(m.alt - pr.alt) <= 130) {
        if (firstCover(cover, pr, { x: m.x, z: m.z, alt: m.alt + m.height * 0.45 })) continue;
        const falloff = 1 - (dist / CONFIG.GRENADE_RADIUS) * 0.45;
        const dmg = Math.round(pr.damage * falloff);
        const dir = m.x >= pr.x ? 1 : -1;
        const killed = applyDamageToMonster(m, dmg, dir, pr.knockback);
        this.emit('damage_number', { x: m.x, y: m.y - m.height - 8, value: dmg, crit: true });
        if (killed) this.handleMonsterDeath(m);
      }
    }
  }

  // Both authored caches and monster drops can grant the first equippable grenade.
  protected canDiscoverGrenade() {
    return nightCombat(this) && !this.night.flags.got_grenade && this.inventory.getCount('grenade') === 0;
  }

  private updateDrops(dt: number): void {
    const zone = this.getZone();
    const rt = this.getRuntime();
    const p = this.player;

    for (let i = rt.drops.length - 1; i >= 0; i--) {
      const d = rt.drops[i];
      d.bobPhase += dt * 4;
      const sup = this.getSupportHeight(d.x, d.z, d.alt, zone);
      d.vAlt -= CONFIG.GRAVITY * 0.7 * dt;
      d.alt += d.vAlt * dt;
      if (d.alt <= sup) {
        d.alt = sup;
        d.vAlt = 0;
      }
      d.y = d.z - d.alt;

      const nearby = this.prototypeCampaign
        ? !p.dead && this.transitionState === 'none' && this.withinPickup(d.x, d.z, d.alt)
        : Math.abs(p.alt - d.alt) <= 56 &&
          Math.hypot(p.x - d.x, (p.z - d.z) * CONFIG.PICKUP_Z_SCALE) <= CONFIG.PICKUP_RADIUS;
      if (!this.prototypeCampaign || !nearby) d.age += dt;
      if (d.age > CONFIG.DROP_LIFETIME) {
        rt.drops.splice(i, 1);
        continue;
      }
      if (nearby) {
        const firstGrenade = d.itemId === 'grenade' && this.canDiscoverGrenade();
        const added = this.inventory.addItem(d.itemId, d.count);
        if (added > 0) {
          this.emit('sfx', { name: firstGrenade ? 'weapon_pickup' : 'pickup' });
          if (nightCombat(this) && isNightItem(d.itemId)) {
            if (d.itemId === 'grenade') this.night.flags.got_grenade = true;
            markNewItem(this.night,d.itemId);
            this.emit('toast',itemReceipt(d.itemId,added));
          } else {
            this.emit('pickup', { x: d.x, y: d.y - 12, text: `+${added} ${ITEM_DEFS[d.itemId]?.name ?? d.itemId}` });
          }
          if (added >= d.count) {
            rt.drops.splice(i, 1);
          } else {
            d.count -= added;
          }
        }
      }
    }
  }

  private updateNightSpawns(dt: number): void {
    if (this.rail.hold) return;
    const zone = this.getZone();
    if (zone.zoneType !== 'outdoor' || zone.isSafe || !zone.nightSpawnKinds?.length) return;
    if (this.dayNightCycle < CONFIG.NIGHT_START) return;

    this.nightSpawnTimer += dt;
    if (this.nightSpawnTimer < CONFIG.NIGHT_SPAWN_INTERVAL) return;
    this.nightSpawnTimer = 0;

    const rt = this.getRuntime();
    const alive = rt.monsters.filter((m) => m.state !== 'dead' && !m.neutral).length;
    if (alive >= CONFIG.MAX_ZONE_MONSTERS) return;

    const kind = zone.nightSpawnKinds[Math.floor(Math.random() * zone.nightSpawnKinds.length)];
    const spawnLeft = this.cameraX - 80;
    const spawnRight = this.cameraX + this.viewWidth + 80;
    const x =
      Math.random() < 0.5 && spawnLeft > 60
        ? spawnLeft
        : spawnRight < zone.width - 60
          ? spawnRight
          : Math.max(80, Math.min(zone.width - 80, this.player.x + (Math.random() < 0.5 ? -480 : 480)));
    const z = zone.zMin + 16 + Math.random() * Math.max(10, zone.zMax - zone.zMin - 32);
    const enemy = createMonster(kind, x, z, zone.threatLevel);
    clearGroundSpawn(enemy, zone, this.activeCover());
    rt.monsters.push(enemy);
  }

  private updateSupplyDrop(dt: number): void {
    if (this.supplyDrop.active) {
      // Do not expire a cache under a player who is making inventory space.
      if (this.pendingLoot.supply_drop && this.currentZoneId === this.supplyDrop.zoneId &&
          this.withinPickup(this.supplyDrop.x, this.supplyDrop.z, 0)) return;
      this.supplyDrop.timeRemaining -= dt;
      if (this.supplyDrop.timeRemaining <= 0) {
        this.supplyDrop.active = false;
        delete this.pendingLoot.supply_drop;
        this.emit('toast', { text: '空投补给信标信号已消失' });
      }
      return;
    }

    this.supplyDropTimer -= dt;
    if (this.supplyDropTimer <= 0) {
      this.supplyDropTimer = CONFIG.SUPPLY_DROP_INTERVAL;
      const outdoorDangerZones = ['frost_forest', 'desolate_highway', 'ruined_village'];
      const targetId = outdoorDangerZones[Math.floor(Math.random() * outdoorDangerZones.length)];
      const z = ZONE_DEFS[targetId];
      const dropZ = Math.round((z.zMin + z.zMax) * 0.52);
      this.supplyDrop = {
        active: true,
        zoneId: targetId,
        x: Math.round(z.width * (0.28 + Math.random() * 0.44)),
        y: dropZ,
        z: dropZ,
        timeRemaining: CONFIG.SUPPLY_DROP_LIFETIME,
        looted: false,
      };
      this.emit('toast', { text: `【无线电空投】补给信标已降落于「${z.name}」，限时 ${CONFIG.SUPPLY_DROP_LIFETIME} 秒！` });
    }
  }

  // ── Quest System ────────────────────────────────────────────────────────
  acceptQuest(questId: string): boolean {
    const qp = this.quests[questId];
    if (!qp || qp.status !== 'available' || railLock(questId)) return false;
    qp.status = 'active';
    this.emit('sfx', { name: 'pickup' });
    this.emit('quest_received', { questId });
    this.emit('toast', { text: `已接取任务：${QUEST_DEFS.find((q) => q.id === questId)?.title}` });
    return true;
  }

  recordQuestKill(kind: MonsterKind): void {
    for (const q of QUEST_DEFS) {
      const qp = this.quests[q.id];
      if (!qp || qp.status !== 'active') continue;
      if (q.objectiveType === 'kill' && (q.targetId === kind || (q.targetId === 'zombie' && isInfected(kind)))) {
        qp.count = Math.min(q.targetCount, qp.count + 1);
        if (qp.count >= q.targetCount) {
          qp.status = 'done';
          this.emit('toast', { text: `任务目标达成：「${q.title}」，可回 1F 任务板领取奖励！` });
        }
      }
    }
  }

  submitOrClaimQuest(questId: string): boolean {
    const q = QUEST_DEFS.find((d) => d.id === questId);
    const qp = this.quests[questId];
    if (!q || !qp) return false;

    if (qp.status === 'active' && q.objectiveType === 'deliver') {
      const check = this.inventory.previewTransaction(
        [{ id: q.targetId, count: q.targetCount }],
        q.rewards.items,
      );
      if (!check.ok) {
        this.emit('sfx', { name: 'error' });
        this.emit('toast', {
          text:
            check.reason === 'inventory_full'
              ? '背包空间不足以容纳任务奖励'
              : `提交物品不足（需要 ${ITEM_DEFS[q.targetId]?.name} ×${q.targetCount}）`,
        });
        return false;
      }
      this.inventory.transact([{ id: q.targetId, count: q.targetCount }], q.rewards.items);
      if (q.id === 'main_blackbox' && this.rail.route) {
        const count = this.quests.white_roll.count;
        const reply = count === 0 ? '沿线工号还没核对，先留着空位。'
          : count === 3 ? '三人的工号都补进转送名单了。'
          : '已把核对过的 ' + count + ' 个工号补进转送名单。';
        this.emit('toast', { text: '前哨回电 · 黑匣子收到。' + reply });
      }
      qp.count = q.targetCount;
      qp.status = 'claimed';
      this.grantXp(q.rewards.xp);
      this.emit('sfx', { name: 'heal' });
      this.emit('toast', { text: `任务完成并领取奖励：${q.title} (+${q.rewards.xp} XP)` });
      return true;
    }

    if (qp.status === 'done') {
      const items = this.rail.rewards(q);
      if (!this.inventory.canAddItems(items)) {
        this.emit('sfx', { name: 'error' });
        this.emit('toast', { text: '背包空间不足，无法领取任务奖励' });
        return false;
      }
      for (const r of items) this.inventory.addItem(r.id, r.count);
      qp.status = 'claimed';
      this.grantXp(q.rewards.xp);
      this.emit('sfx', { name: 'heal' });
      this.emit('toast', { text: `已领取任务奖励：${q.title} (+${q.rewards.xp} XP)` });
      return true;
    }

    return false;
  }

  getTrackedQuests(): Array<{ def: (typeof QUEST_DEFS)[number]; progress: QuestProgress; liveCount: number }> {
    return QUEST_DEFS.filter((q) => {
      const s = this.quests[q.id]?.status;
      return s === 'active' || s === 'done';
    })
      .sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.level - b.level)
      .slice(0, 3)
      .map((def) => {
        const progress = this.quests[def.id];
        const liveCount =
          def.objectiveType === 'deliver' ? this.inventory.getCount(def.targetId) : progress.count;
        return { def, progress, liveCount };
      });
  }

  // ── Save & Load (18 Slots) ──────────────────────────────────────────────
  captureSave(): CampaignSave {
    const zones: SaveSlotPayload['zones'] = {};
    for (const [id, rt] of Object.entries(this.zoneRuntimes)) {
      zones[id] = {
        visited: rt.visited,
        spawned: rt.spawned,
        lootedNodes: { ...rt.lootedNodes },
        barricadeHp: { ...rt.barricadeHp },
        coverHp: { ...rt.coverHp },
      };
    }
    return {
      version: 2,
      pendingLoot: structuredClone(this.pendingLoot),
      activeSupply: this.supplyDrop.active ? { ...this.supplyDrop } : undefined,
      supplyDropTimer: this.supplyDropTimer,
      groundDrops: Object.fromEntries(Object.entries(this.zoneRuntimes)
        .filter(([, rt]) => rt.drops.length).map(([id, rt]) => [id, structuredClone(rt.drops)])),
      savedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
      zoneId: this.currentZoneId,
      zoneName: this.getZone().name,
      dayCount: this.dayCount,
      dayNightCycle: this.dayNightCycle,
      player: {
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        alt: this.player.alt,
        vAlt: this.player.vAlt,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        xp: this.player.xp,
        level: this.player.level,
        weaponSlot: this.player.weaponSlot,
        mags: { ...this.player.mags },
        flashlightOn: this.player.flashlightOn,
      },
      inventory: this.inventory.serialize(),
      zones,
      quests: JSON.parse(JSON.stringify(this.quests)),
      unreadQuestIds: [...this.unreadQuestIds],
      heatRoute: this.rail.route,
      discoveredCodes: { ...this.discoveredCodes },
      killCounts: { ...this.killCounts },
    };
  }

  saveToSlot(slot: number): boolean {
    const ok = this.saveManager.save(slot, { ...this.captureSave(), cover: captureSaveCover(this) });
    if (ok) {
      this.emit('sfx', { name: 'pickup', volume: 0.4 });
      const text = slot === CONFIG.MAX_SAVE_SLOTS ? '已自动存档（槽位 18）' : `已保存进度至槽位 #${slot}`;
      this.emit('toast', { text });
    } else {
      this.emit('toast', { text: '存档失败，请检查可用空间' });
    }
    return ok;
  }

  loadFromSlot(slot: number): boolean {
    const data: CampaignSave | null = this.saveManager.load(slot);
    if (!data) {
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: `槽位 #${slot} 为空或存档损坏` });
      return false;
    }
    this.resetNewGame();
    this.pendingLoot = data.pendingLoot ?? {};
    if (data.activeSupply) this.supplyDrop = data.activeSupply;
    this.supplyDropTimer = data.supplyDropTimer ?? this.supplyDropTimer;
    this.dayCount = data.dayCount;
    this.dayNightCycle = data.dayNightCycle;
    this.player.hp = data.player.hp;
    this.player.maxHp = data.player.maxHp;
    this.player.xp = data.player.xp;
    this.player.level = data.player.level;
    this.player.weaponSlot = data.player.weaponSlot;
    this.player.mags = { ...data.player.mags };
    this.player.flashlightOn = data.player.flashlightOn;
    this.inventory.deserialize(data.inventory);
    // Older version 2 saves have no railway contracts. Keep their new defaults.
    this.quests = { ...this.quests, ...data.quests };
    this.unreadQuestIds.clear();
    if (Array.isArray(data.unreadQuestIds)) {
      for (const q of QUEST_DEFS) if (data.unreadQuestIds.includes(q.id)) this.unreadQuestIds.add(q.id);
    }
    if (data.heatRoute === 'carriage' || data.heatRoute === 'shelters') this.rail.route = data.heatRoute;
    this.events = [];
    this.discoveredCodes = data.discoveredCodes ?? {};
    this.killCounts = data.killCounts ?? {};

    for (const [id, zData] of Object.entries(data.zones)) {
      if (this.zoneRuntimes[id]) {
        this.zoneRuntimes[id].visited = zData.visited;
        this.zoneRuntimes[id].drops = (data.groundDrops?.[id] ?? []).map(d => ({ ...d, uid: `d_${uidCounter++}` }));
        this.zoneRuntimes[id].lootedNodes = { ...zData.lootedNodes };
        this.zoneRuntimes[id].barricadeHp = { ...zData.barricadeHp };
        for (const box of coverForZone(this.getZone(id))) {
          const hp = zData.coverHp?.[box.id];
          if (box.maxHp !== undefined && hp !== undefined && Number.isFinite(hp)) {
            this.zoneRuntimes[id].coverHp[box.id] = Math.max(0, Math.min(box.maxHp, hp));
          }
        }
      }
    }

    const loadZ = data.player.z ?? data.player.y;
    const loadAlt = data.player.alt ?? 0;
    // An autosave during evacuation must resume at the outpost, never alive at zero HP.
    if (data.player.hp <= 0) this.completeRespawn();
    else {
      this.enterZoneImmediate(data.zoneId, data.player.x, loadZ, loadAlt);
      const p = this.player;
      // A save is not a fresh spawn. Only grant a jump when supported by
      // today's geometry, after restoring destroyed props. Old v2 saves
      // lack vertical velocity and fall from their saved height.
      p.vAlt = Number.isFinite(data.player.vAlt) ? data.player.vAlt! : 0;
      p.vy = -p.vAlt;
      p.onGround = p.vAlt === 0 && (p.alt === 0 || this.getZone().platforms.some(plat =>
        plat.height === p.alt && p.x >= plat.x - 10 && p.x <= plat.x + plat.width + 10 &&
        p.z >= plat.zMin && p.z <= plat.zMax) || this.activeCover().some(b =>
        b.solid && !b.platformPart && b.top === p.alt && coverUnderfoot(b, p.x, p.z, CONFIG.PLAYER_WIDTH / 2)));
      p.coyoteTimer = p.jumpBufferTimer = 0;
      if (!p.onGround) p.locomotion = 'AIRBORNE';
    }
    this.emit('sfx', { name: 'loot_open' });
    this.emit('toast', { text: `已读取存档槽位 #${slot}（${data.zoneName}）` });
    return true;
  }

  // ── Debug helpers (F1 Panel) ────────────────────────────────────────────
  debugSpawnMonster(kind: MonsterKind): void {
    const zone = this.getZone();
    const x = Math.max(80, Math.min(zone.width - 80, this.player.x + this.player.facing * 260));
    const z = Math.max(zone.zMin + 10, Math.min(zone.zMax - 10, this.player.z));
    this.getRuntime().monsters.push(createMonster(kind, x, z, Math.max(1, zone.threatLevel)));
    this.emit('toast', { text: `[F1] 已生成 ${MONSTER_SPECS[kind].name}` });
  }

  debugToggleDayNight(): void {
    this.dayNightCycle = this.dayNightCycle < CONFIG.NIGHT_START ? 0.68 : 0.22;
    this.emit('toast', { text: `[F1] 已切换为${this.dayNightCycle >= CONFIG.NIGHT_START ? '黑夜' : '白昼'}` });
  }

  debugGrantSupplies(): void {
    this.inventory.addItem('material', 15);
    this.inventory.addItem('ammo_9mm', 45);
    this.inventory.addItem('ammo_45', 24);
    this.inventory.addItem('medicine', 2);
    this.inventory.addItem('grenade', 3);
    this.emit('sfx', { name: 'pickup' });
    this.emit('toast', { text: '[F1] 已发放测试补给物资' });
  }
}
