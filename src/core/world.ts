import { CONFIG, VIEWPORT } from '../data/config';
import { CRAFTING_RECIPES, ITEM_DEFS, MERCHANT_OFFERS, SLOT_TO_WEAPON, WEAPON_DEFS } from '../data/items';
import { QUEST_DEFS } from '../data/quests';
import { ZONE_DEFS } from '../data/zones';
import { InventorySystem } from './inventory';
import { applyDamageToMonster, createMonster, MONSTER_SPECS, rollMonsterDrops } from './monster';
import { SaveManager, type StorageBackend } from './save';
import type {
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
  rightClickJustPressed: boolean;
  aimDeltaX: number;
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

export class GameWorld {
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
  discoveredCodes: Record<string, string> = {};
  killCounts: Record<string, number> = {};

  transitionAlpha = 0;
  transitionState: 'none' | 'fade_out' | 'fade_in' = 'none';
  private pendingTransition: { targetZone: string; targetX: number; targetZ?: number; targetAlt?: number } | null = null;
  cameraX = 0;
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

  constructor(storage?: StorageBackend) {
    this.inventory = new InventorySystem();
    this.saveManager = new SaveManager(storage);
    this.player = this.createInitialPlayer();
    this.resetNewGame();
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

  resetNewGame(): void {
    this.player = this.createInitialPlayer();
    this.inventory.resetStarterKit();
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

    for (const q of QUEST_DEFS) {
      this.quests[q.id] = {
        status: q.isMain ? 'active' : 'available',
        count: 0,
      };
    }

    for (const z of Object.values(ZONE_DEFS)) {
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
      };
    }

    this.enterZoneImmediate('base_exterior', 680, ZONE_DEFS.base_exterior.floorY, 0);
    this.emit('quest_received', { questId: 'main_blackbox' });
    this.emit('toast', { text: '欢迎回到罗德岛北境前哨！WASD 平面走位 · Space 跳跃 · [E] 交互' });
  }

  emit(type: GameEvent['type'], payload?: Record<string, unknown>): void {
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

  getEquippedWeapon(): WeaponDef {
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
    this.player.aiming = false;
    this.cancelReload();

    const rt = this.getRuntime(zone.id);
    rt.visited = true;
    if (!rt.spawned) {
      rt.spawned = true;
      for (const s of zone.initialSpawns) {
        const mz = Math.max(zone.zMin, Math.min(zone.zMax, s.z ?? zone.floorY));
        rt.monsters.push(
          createMonster(s.kind, s.x, mz, zone.threatLevel, {
            neutral: s.neutral,
            dialogue: s.dialogue,
            alt: s.alt ?? 0,
          }),
        );
      }
    }

    // Center camera immediately
    const maxCam = Math.max(0, zone.width - VIEWPORT.WIDTH);
    this.cameraX = Math.max(0, Math.min(maxCam, this.player.x - VIEWPORT.WIDTH * 0.5));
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
          !m.neutral &&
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
        this.emit('toast', { text: `进入区域：${this.getZone().name}` });
      }
      return;
    } else if (this.transitionState === 'fade_in') {
      this.transitionAlpha = Math.max(0, this.transitionAlpha - safeDt * 4.2);
      if (this.transitionAlpha <= 0) {
        this.transitionState = 'none';
      }
    }

    // Auto-save timer (slot 18 reserved for quick auto-save)
    this.autoSaveTimer += safeDt;
    if (this.autoSaveTimer >= CONFIG.AUTO_SAVE_INTERVAL) {
      this.autoSaveTimer = 0;
      this.saveToSlot(CONFIG.MAX_SAVE_SLOTS);
      this.emit('toast', { text: '已自动存档（槽位 18）' });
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

    // Death & respawn sequence
    if (this.player.dead) {
      this.player.respawnTimer -= safeDt;
      if (this.player.respawnTimer <= 0) {
        this.completeRespawn();
      }
      return;
    }

    this.updatePlayer(safeDt, input);
    this.updateBreaches(safeDt);
    this.updateMonsters(safeDt);
    this.updateProjectiles(safeDt);
    this.updateDrops(safeDt);
    this.updateNightSpawns(safeDt);
    this.updateSupplyDrop(safeDt);

    // Smooth camera follow clamped to zone bounds
    const maxCam = Math.max(0, zone.width - VIEWPORT.WIDTH);
    const lookAhead = this.player.aiming
      ? Math.max(-130, Math.min(130, this.player.aimOffsetX * 0.35))
      : this.player.facing * 45;
    const targetCamX = Math.max(0, Math.min(maxCam, this.player.x + lookAhead - VIEWPORT.WIDTH * 0.5));
    this.cameraX += (targetCamX - this.cameraX) * Math.min(1, safeDt * 9.5);
  }

  private updatePlayer(dt: number, input: InputSnapshot): void {
    const p = this.player;
    const zone = this.getZone();
    const moveZ = input.moveZ ?? 0;

    // Timers
    if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    if (p.meleeAnimTimer > 0) p.meleeAnimTimer = Math.max(0, p.meleeAnimTimer - dt);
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

    // Weapon switching via [1-4] OR Mouse Wheel!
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

    // Aim toggle & firing logic
    if (weapon.type === 'ranged') {
      if (input.rightClickJustPressed) {
        if (p.aiming) {
          p.aiming = false;
        } else {
          this.enterAim();
        }
      }

      if (p.aiming) {
        p.aimOffsetX += input.aimDeltaX * CONFIG.AIM_MOUSE_SENS;
        p.aimOffsetY += input.aimDeltaY * CONFIG.AIM_MOUSE_SENS;

        const shoulderY = p.z - p.alt - 52;
        const minWorldX = this.cameraX + CONFIG.AIM_EDGE_PADDING;
        const maxWorldX = this.cameraX + VIEWPORT.WIDTH - CONFIG.AIM_EDGE_PADDING;
        const worldCrossX = Math.max(minWorldX, Math.min(maxWorldX, p.x + p.aimOffsetX));
        const worldCrossY = Math.max(
          CONFIG.AIM_EDGE_PADDING,
          Math.min(VIEWPORT.HEIGHT - CONFIG.AIM_EDGE_PADDING, shoulderY + p.aimOffsetY),
        );
        p.aimOffsetX = worldCrossX - p.x;
        p.aimOffsetY = worldCrossY - shoulderY;

        if (p.aimOffsetX > CONFIG.AIM_FLIP_EPSILON) p.facing = 1;
        else if (p.aimOffsetX < -CONFIG.AIM_FLIP_EPSILON) p.facing = -1;

        p.aimAngle = Math.atan2(p.aimOffsetY, p.aimOffsetX);

        const spreadMin = weapon.spreadMin ?? 0.03;
        const shrinkRate = weapon.shrinkRate ?? 0.36;
        p.crosshairSpread = Math.max(spreadMin, p.crosshairSpread - shrinkRate * dt);

        if (!p.reloading && p.attackCooldown <= 0) {
          if ((weapon.auto && input.leftHeld) || (!weapon.auto && input.leftClickJustPressed)) {
            this.fireRangedWeapon();
          }
        }
      } else if (input.leftClickJustPressed) {
        this.enterAim();
      }
    } else {
      if (input.leftClickJustPressed && p.attackCooldown <= 0) {
        this.performMeleeAttack();
      }
    }

    // Grenade [Q]
    if (input.grenadeJustPressed) {
      this.throwGrenade(moveZ);
    }

    // Interact [E]
    if (input.interactJustPressed) {
      this.tryInteract();
    }

    // 2.5D Plane movement (X horizontal + Z depth, normalized diagonally!)
    const isMovingInput = input.moveX !== 0 || moveZ !== 0;
    const wantsSprint = input.sprintHeld && isMovingInput && !p.aiming && !p.reloading;
    let maxSpeed: number = wantsSprint ? CONFIG.RUN_SPEED : CONFIG.WALK_SPEED;
    if (p.aiming) maxSpeed = CONFIG.WALK_SPEED * CONFIG.AIM_WALK_MULTIPLIER;
    else if (p.reloading) maxSpeed = CONFIG.WALK_SPEED * CONFIG.RELOAD_WALK_MULTIPLIER;

    const heldX = p.movementHoldTimer > 0 ? 0 : input.moveX;
    const heldZ = p.movementHoldTimer > 0 ? 0 : moveZ;
    const diagNorm = heldX !== 0 && heldZ !== 0 ? Math.SQRT1_2 : 1;
    const targetVx = heldX * diagNorm * maxSpeed;
    const targetVz = heldZ * diagNorm * maxSpeed * CONFIG.Z_SPEED_RATIO;

    if (heldX !== 0 && !p.aiming) {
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

    // Drop down from elevated platform (C/Ctrl + Space) or Jump (Space)
    if (input.jumpJustPressed) {
      if (input.downHeld && p.onGround && p.alt > 4) {
        p.dropThroughTimer = 0.22;
        p.onGround = false;
        p.alt = Math.max(0, p.alt - 4);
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
    const prevAlt = p.alt;
    p.vAlt -= CONFIG.GRAVITY * dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.alt += p.vAlt * dt;

    // Clamp to walkable 2.5D ground plane
    p.x = Math.max(28, Math.min(zone.width - 28, p.x));
    p.z = Math.max(zone.zMin, Math.min(zone.zMax, p.z));

    // Check 3D platform support landing (must match X AND Z footprint AND cross height while falling!)
    let landed = false;
    if (p.vAlt <= 0 && p.dropThroughTimer <= 0) {
      let bestPlatH = -1;
      for (const plat of zone.platforms) {
        const inX = p.x >= plat.x - 10 && p.x <= plat.x + plat.width + 10;
        const inZ = p.z >= plat.zMin && p.z <= plat.zMax;
        if (inX && inZ && prevAlt >= plat.height - 6 && p.alt <= plat.height) {
          if (plat.height > bestPlatH) bestPlatH = plat.height;
        }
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

    const isSnowSurface = zone.zoneType === 'outdoor' && zone.biome !== 'highway' && zone.biome !== 'base_roof';
    if (wasInAir && landed) {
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
      p.stepTimer -= dt * (p.locomotion === 'RUN' ? 1.72 : 1.0);
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.37;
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
    if (w.type !== 'ranged') return;
    p.aiming = true;
    p.aimOffsetX = p.facing * CONFIG.AIM_INITIAL_DIST;
    p.aimOffsetY = -8;
    p.aimAngle = Math.atan2(p.aimOffsetY, p.aimOffsetX);
    p.crosshairSpread = w.spreadMax ?? 0.22;
    this.emit('sfx', { name: 'aim_enter', volume: 0.45 });
  }

  startReload(): boolean {
    const p = this.player;
    const w = this.getEquippedWeapon();
    if (w.type !== 'ranged' || !w.ammoId || !w.magSize || p.reloading) return false;
    if (p.mags[w.id] >= w.magSize) return false;
    if (this.inventory.getCount(w.ammoId) <= 0) {
      this.emit('sfx', { name: 'gun_empty' });
      this.emit('toast', { text: `${ITEM_DEFS[w.ammoId].name} 已耗尽！请返回基地制作或购买` });
      return false;
    }
    p.reloading = true;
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
    this.emit('sfx', { name: 'swing' });
    this.emit('slash', { x: p.x + p.facing * 36, y: p.z - p.alt - 46, z: p.z, facing: p.facing, weaponId: w.id });

    const zone = this.getZone();
    const rt = this.getRuntime();
    const zRange = w.id === 'axe' ? CONFIG.MELEE_Z_RANGE_AXE : CONFIG.MELEE_Z_RANGE_CROWBAR;
    let hitAny = false;

    for (const m of rt.monsters) {
      if (m.state === 'dead' || (zone.isSafe && m.neutral)) continue;
      const dx = m.x - p.x;
      const dz = Math.abs(m.z - p.z);
      const dAlt = Math.abs(m.alt - p.alt);
      // 3rd-axis Z-lane & altitude checks!
      if (dz > zRange || dAlt > 64) continue;
      const inFront = Math.sign(dx) === p.facing && Math.abs(dx) <= w.range + m.width * 0.5;
      const inCore = Math.abs(dx) <= 34;
      if (inFront || inCore) {
        const dir = dx === 0 ? p.facing : Math.sign(dx);
        const killed = applyDamageToMonster(m, w.damage, dir, w.knockback);
        this.emit('damage_number', { x: m.x, y: m.y - m.height - 8, value: w.damage, crit: w.id === 'axe' });
        this.emit('hit_spark', { x: m.x, y: m.y - m.height * 0.55, color: 0x8beeff });
        hitAny = true;
        if (killed) this.handleMonsterDeath(m);
      }
    }

    if (hitAny) {
      this.hitstopTimer = 0.036;
      this.emit('sfx', { name: 'melee_hit' });
      this.emit('shake', { intensity: 5.5, duration: 0.14 });
    }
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
    p.attackCooldown = w.cooldown;
    p.movementHoldTimer = Math.max(p.movementHoldTimer, CONFIG.SHOT_HOLD_TIME);

    const ammoDef = ITEM_DEFS[w.ammoId];
    const damage = ammoDef?.damage ?? w.damage;
    const speed = ammoDef?.speed ?? 820;
    const spreadOffset = (Math.random() * 2 - 1) * p.crosshairSpread;
    const angle = p.aimAngle + spreadOffset;

    const muzzleX = p.x + Math.cos(p.aimAngle) * 34;
    const muzzleAlt = Math.max(10, p.alt + 52 - Math.sin(p.aimAngle) * 26);
    const muzzleZ = p.z;
    const muzzleScreenY = muzzleZ - muzzleAlt;

    // Derive gentle 2.5D depth aim velocity if crosshair points toward another lane on the ground band
    const crossScreenY = p.z - p.alt - 52 + p.aimOffsetY;
    let vz = 0;
    let vAlt = -Math.sin(angle) * speed;
    const aimedGroundZ = crossScreenY + 46;
    if (aimedGroundZ >= zone.zMin - 18 && aimedGroundZ <= zone.zMax + 18 && Math.abs(p.aimOffsetX) > 40) {
      const clampedTargetZ = Math.max(zone.zMin, Math.min(zone.zMax, aimedGroundZ));
      const horizTime = Math.max(0.08, Math.abs(p.aimOffsetX) / Math.max(200, Math.abs(Math.cos(angle) * speed)));
      vz = Math.max(-speed * 0.42, Math.min(speed * 0.42, (clampedTargetZ - muzzleZ) / horizTime));
      // Keep bullet flying level along chest height when aiming across Z lanes on the floor!
      vAlt = Math.sin(spreadOffset) * speed * 0.35;
    }

    this.projectiles.push({
      uid: `b_${uidCounter++}`,
      kind: 'bullet',
      fromPlayer: true,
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
      life: 1.5,
      maxLife: 1.5,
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
    if (!this.inventory.consumeItem('grenade', 1)) {
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: '没有手榴弹了！可在 2F 制作台制造' });
      return false;
    }
    const p = this.player;
    const dir = p.aiming ? Math.cos(p.aimAngle) : p.facing;
    const gZ = p.z;
    const gAlt = p.alt + 56;
    const vz = moveZ * 95 + p.vz * 0.4;
    const vAlt = -CONFIG.GRENADE_THROW_VY; // positive upward launch (+290)
    this.projectiles.push({
      uid: `g_${uidCounter++}`,
      kind: 'grenade',
      fromPlayer: true,
      x: p.x + p.facing * 18,
      z: gZ,
      alt: gAlt,
      y: gZ - gAlt,
      vx: (dir >= 0 ? 1 : -1) * CONFIG.GRENADE_THROW_VX + p.vx * 0.35,
      vz,
      vAlt,
      vy: vz - vAlt,
      damage: CONFIG.GRENADE_DAMAGE,
      knockback: 310,
      life: CONFIG.GRENADE_FUSE,
      maxLife: CONFIG.GRENADE_FUSE,
      radius: 8,
    });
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
    const heal = ITEM_DEFS.medicine.heal ?? 45;
    p.hp = Math.min(p.maxHp, p.hp + heal);
    this.emit('sfx', { name: 'heal' });
    this.emit('damage_number', { x: p.x, y: p.y - 90, value: heal, heal: true });
    this.emit('toast', { text: `使用战地急救包，恢复 ${heal} HP` });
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
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + def.heal);
      item.count -= 1;
      if (item.count <= 0) this.inventory.slots[slotIdx] = null;
      this.emit('sfx', { name: 'heal' });
      this.emit('damage_number', { x: this.player.x, y: this.player.y - 90, value: def.heal, heal: true });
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

    // 1. Supply Drop
    if (this.supplyDrop.active && !this.supplyDrop.looted && this.supplyDrop.zoneId === zone.id) {
      const d = dist25D(this.supplyDrop.x, this.supplyDrop.z, 0);
      consider(
        {
          kind: 'supply',
          id: 'supply_drop',
          x: this.supplyDrop.x,
          y: this.supplyDrop.z,
          z: this.supplyDrop.z,
          alt: 0,
          label: '空投补给信标',
          sublabel: '[E] 开启空投补给',
        },
        d,
      );
    }

    // 2. Neutral Survivor NPCs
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

    // 3. Base Stations
    for (const st of zone.stations) {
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
          sublabel: '[E] 使用设施',
        },
        d,
      );
    }

    // 4. Loot Nodes (crates, safes, floorboards, lore terminals)
    for (const node of zone.lootNodes) {
      if (rt.lootedNodes[node.id] && node.kind !== 'lore') continue;
      const nz = node.z ?? zone.floorY;
      const nAlt = node.alt ?? 0;
      const d = dist25D(node.x, nz, nAlt);
      let sub = '[E] 搜刮';
      if (node.kind === 'safe') sub = '[E] 输入密码解锁';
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

    // 5. Exits (edge exits span full depth plane; wall doors/stairs/hatches check 2.5D Z proximity!)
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
        const ez = ex.z ?? zone.zMin + 12;
        const dz = Math.abs(p.z - ez);
        if (dx <= ex.width * 0.68 && dz <= 58) {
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

    return best;
  }

  tryInteract(): boolean {
    const prompt = this.getActiveInteractPrompt();
    if (!prompt) return false;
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
        if (!npc.gifted) {
          npc.gifted = true;
          this.inventory.addItem('material', 3);
          this.inventory.addItem('ammo_9mm', 12);
          extra = '\n\n[获得补给：废金属材料 ×3、9mm 弹药 ×12]';
          this.emit('sfx', { name: 'pickup' });
        }
        this.emit('dialogue', {
          speaker: '北境生还者',
          text: (npc.dialogue ?? '「祝你好运，干员。夜晚尽量留在灯光或室内。」') + extra,
        });
        return true;
      }
    }

    if (prompt.kind === 'supply') {
      const rewards = [
        { id: 'material', count: 6 },
        { id: 'ammo_9mm', count: 24 },
        { id: 'medicine', count: 1 },
        { id: 'grenade', count: 1 },
      ];
      if (!this.inventory.canAddItems(rewards)) {
        this.emit('sfx', { name: 'error' });
        this.emit('toast', { text: '背包空间不足，请先清理后再收取空投！' });
        return false;
      }
      for (const r of rewards) this.inventory.addItem(r.id, r.count);
      this.supplyDrop.looted = true;
      this.supplyDrop.active = false;
      this.emit('sfx', { name: 'loot_open' });
      this.emit('toast', { text: '已回收空投补给：材料×6、9mm×24、急救包×1、手榴弹×1！' });
      return true;
    }

    if (prompt.kind === 'loot') {
      const node = zone.lootNodes.find((n) => n.id === prompt.id) as LootNodeDef | undefined;
      if (!node) return false;

      if (node.kind === 'lore') {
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

    const granted: Array<{ id: string; count: number }> = [];
    if (node.guaranteedItems) {
      for (const g of node.guaranteedItems) granted.push({ ...g });
    } else if (node.lootTable && node.lootTable.length > 0) {
      const rolls = 2;
      const totalWeight = node.lootTable.reduce((acc, e) => acc + e.weight, 0);
      for (let i = 0; i < rolls; i++) {
        let r = Math.random() * totalWeight;
        for (const entry of node.lootTable) {
          r -= entry.weight;
          if (r <= 0) {
            const cnt = entry.min + Math.floor(Math.random() * (entry.max - entry.min + 1));
            const existing = granted.find((g) => g.id === entry.id);
            if (existing) existing.count += cnt;
            else granted.push({ id: entry.id, count: cnt });
            break;
          }
        }
      }
    }

    if (!this.inventory.canAddItems(granted)) {
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: '背包已满，无法取出物资！' });
      return false;
    }

    for (const g of granted) {
      this.inventory.addItem(g.id, g.count);
    }
    rt.lootedNodes[node.id] = true;
    if (node.kind === 'floorboard') {
      this.player.meleeAnimTimer = this.player.meleeAnimDuration;
    }
    const lootSfx = node.kind === 'floorboard' ? 'crowbar_pry' : node.kind === 'safe' ? 'safe_unlock' : 'loot_open';
    this.emit('sfx', { name: lootSfx, volume: 0.72 });
    const summary = granted.map((g) => `${ITEM_DEFS[g.id]?.name ?? g.id}×${g.count}`).join('、');
    this.emit('toast', { text: `搜刮成功：获得 ${summary}` });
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

    for (let i = rt.monsters.length - 1; i >= 0; i--) {
      const m = rt.monsters[i];
      m.animTime += dt;
      if (m.flashTimer > 0) m.flashTimer = Math.max(0, m.flashTimer - dt);
      if (m.attackCooldown > 0) m.attackCooldown = Math.max(0, m.attackCooldown - dt);
      if (m.rangedCooldown > 0) m.rangedCooldown = Math.max(0, m.rangedCooldown - dt);
      if ((m.voiceCooldown ?? 0) > 0) m.voiceCooldown = Math.max(0, (m.voiceCooldown ?? 0) - dt);

      if (m.state === 'dead') {
        m.deathTimer -= dt;
        if (m.deathTimer <= 0) rt.monsters.splice(i, 1);
        continue;
      }

      if (m.stunTimer > 0) {
        m.stunTimer -= dt;
        m.x += m.vx * dt;
        m.vx *= Math.pow(0.08, dt);
        m.x = Math.max(36, Math.min(zone.width - 36, m.x));
        m.y = m.z - m.alt;
        if (m.stunTimer <= 0) m.state = m.neutral ? 'idle' : 'chase';
        continue;
      }

      // Neutral survivor gentle 2.5D patrol
      if (m.neutral) {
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
        m.y = m.z - m.alt;
        continue;
      }

      const dx = p.x - m.x;
      const dz = p.z - m.z;
      const dAlt = Math.abs(p.alt - m.alt);
      const distX = Math.abs(dx);
      const distZ = Math.abs(dz);
      const dist = Math.hypot(dx, dz * 1.25);

      // Windup telegraph before 3-axis melee hit
      if (m.state === 'windup') {
        m.vx = 0;
        m.vz = 0;
        m.windupTimer -= dt;
        if (m.windupTimer <= 0) {
          m.state = 'attack';
          m.attackCooldown = MONSTER_SPECS[m.kind].attackCooldown;
          if (
            Math.abs(p.x - m.x) <= m.attackRange + 14 &&
            Math.abs(p.z - m.z) <= CONFIG.MONSTER_ATTACK_Z_RANGE + 8 &&
            Math.abs(p.alt - m.alt) <= 58
          ) {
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

      const activeDetect = m.state === 'chase' ? m.detectRange * 1.45 : m.detectRange;
      const activeAltDetect =
        m.state === 'chase' ? CONFIG.MONSTER_LOSE_ALT_RANGE : CONFIG.MONSTER_DETECT_ALT_RANGE;

      if (dist <= activeDetect && dAlt <= activeAltDetect) {
        const minStandOff = (m.width + CONFIG.PLAYER_WIDTH) * 0.45;
        const desiredZ =
          distX > m.attackRange * 2.2
            ? Math.max(zone.zMin + 6, Math.min(zone.zMax - 6, p.z + m.laneOffset))
            : p.z;
        const goalDz = desiredZ - m.z;
        // Hysteresis deadzone when waiting underneath an elevated platform to prevent idle<->chase jitter!
        const underPlatformIdle = m.state === 'idle' && dAlt > CONFIG.MONSTER_ATTACK_ALT_RANGE;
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
          m.attackCooldown <= 0
        ) {
          m.state = 'windup';
          m.windupTimer = MONSTER_SPECS[m.kind].windupDuration;
          if (m.kind !== 'survivor' && (m.voiceCooldown ?? 0) <= 0) {
            this.emit('sfx', { name: `monster_${m.kind}`, volume: 0.45 });
            m.voiceCooldown = m.kind === 'hound' ? 2.8 + Math.random() * 1.4 : 3.5 + Math.random() * 1.8;
          }
          m.vx = 0;
          m.vz = 0;
          m.y = m.z - m.alt;
          continue;
        }

        // Approach player on 2.5D plane; if (x, z) is already closed in but altitude is unreachable, stand idle instead of running in place!
        if (needX !== 0 || needZ !== 0) {
          if (m.state !== 'chase' && m.kind !== 'survivor' && (m.voiceCooldown ?? 0) <= 0) {
            this.emit('sfx', { name: `monster_${m.kind}`, volume: 0.42 });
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
          m.state = dAlt > CONFIG.MONSTER_ATTACK_ALT_RANGE ? 'idle' : 'chase';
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

      m.x = Math.max(36, Math.min(zone.width - 36, m.x));
      m.z = Math.max(zone.zMin, Math.min(zone.zMax, m.z));

      // Keep elevated monsters anchored to platform if standing on one, or drop cleanly if knocked off!
      if (m.alt > 0) {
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
  }

  private damagePlayer(rawDamage: number, knockDir: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.dead) return;
    const reduction = this.inventory.getArmorReduction();
    const dmg = Math.max(1, Math.round(rawDamage * (1 - reduction)));
    p.hp = Math.max(0, p.hp - dmg);
    p.invulnTimer = CONFIG.INVULN_TIME;
    p.hurtFlashTimer = 0.32;
    p.vx = knockDir * 190;
    this.emit('sfx', { name: 'player_hurt' });
    this.emit('damage_number', { x: p.x, y: p.y - 92, value: dmg, playerHit: true });
    this.emit('shake', { intensity: 6.5, duration: 0.2 });

    if (p.hp <= 0) {
      p.dead = true;
      p.respawnTimer = CONFIG.RESPAWN_DELAY;
      p.aiming = false;
      this.cancelReload();
      this.emit('sfx', { name: 'player_death' });
      this.emit('toast', { text: '你倒下了！正在紧急撤回罗德岛驻地医疗恢复...' });
    }
  }

  private completeRespawn(): void {
    const p = this.player;
    p.dead = false;
    p.hp = p.maxHp;
    p.invulnTimer = 1.2;
    this.enterZoneImmediate('base_exterior', 680, ZONE_DEFS.base_exterior.floorY, 0);
    this.emit('sfx', { name: 'heal' });
    this.emit('toast', { text: '已在罗德岛前沿驻地满血复苏' });
  }

  private handleMonsterDeath(m: MonsterEntity): void {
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
    const p = this.player;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;

      if (pr.kind === 'grenade') {
        pr.vAlt -= CONFIG.GRAVITY * 0.85 * dt;
        pr.x += pr.vx * dt;
        pr.z += pr.vz * dt;
        pr.alt += pr.vAlt * dt;
        pr.z = Math.max(zone.zMin, Math.min(zone.zMax, pr.z));
        if (pr.alt <= 6) {
          pr.alt = 6;
          const impactDown = -pr.vAlt;
          if (impactDown > 145 && pr.life > 0) {
            this.emit('sfx', { name: 'grenade_bounce', volume: Math.min(0.5, impactDown / 1100) });
          }
          pr.vAlt = -pr.vAlt * 0.42;
          pr.vx *= 0.62;
          pr.vz *= 0.62;
        }
        pr.x = Math.max(24, Math.min(zone.width - 24, pr.x));
        pr.y = pr.z - pr.alt;
        pr.vy = pr.vz - pr.vAlt;
        if (pr.life <= 0) {
          this.explodeGrenade(pr);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (pr.kind === 'stone') {
        pr.vAlt -= CONFIG.GRAVITY * 0.32 * dt;
      }

      pr.x += pr.vx * dt;
      pr.z += pr.vz * dt;
      pr.alt += pr.vAlt * dt;
      pr.y = pr.z - pr.alt;
      pr.vy = pr.vz - pr.vAlt;

      if (
        pr.life <= 0 ||
        pr.x < 0 ||
        pr.x > zone.width ||
        pr.alt < -12 ||
        pr.alt > 620 ||
        pr.z < zone.zMin - 40 ||
        pr.z > zone.zMax + 40
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (pr.fromPlayer) {
        let hit = false;
        for (const m of rt.monsters) {
          if (m.state === 'dead' || (zone.isSafe && m.neutral)) continue;
          const halfW = m.width * 0.55;
          // 3-axis bullet collision: X body + Z depth lane + Altitude height!
          if (
            pr.x >= m.x - halfW &&
            pr.x <= m.x + halfW &&
            Math.abs(pr.z - m.z) <= CONFIG.BULLET_Z_TOLERANCE &&
            pr.alt >= m.alt - 8 &&
            pr.alt <= m.alt + m.height + 10
          ) {
            const killed = applyDamageToMonster(m, pr.damage, Math.sign(pr.vx) || 1, pr.knockback);
            this.emit('sfx', { name: 'bullet_hit' });
            this.emit('hit_spark', { x: pr.x, y: pr.y, color: 0xffd166 });
            this.emit('damage_number', { x: m.x, y: m.y - m.height - 6, value: pr.damage });
            if (killed) this.handleMonsterDeath(m);
            hit = true;
            break;
          }
        }
        if (hit) this.projectiles.splice(i, 1);
      } else {
        // Enemy projectile vs player (3-axis!)
        if (
          Math.abs(pr.x - p.x) <= CONFIG.PLAYER_WIDTH * 0.55 &&
          Math.abs(pr.z - p.z) <= CONFIG.MONSTER_ATTACK_Z_RANGE &&
          pr.alt >= p.alt - 6 &&
          pr.alt <= p.alt + CONFIG.PLAYER_HEIGHT + 8
        ) {
          this.damagePlayer(pr.damage, Math.sign(pr.vx) || 1);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private explodeGrenade(pr: ProjectileEntity): void {
    const rt = this.getRuntime();
    this.emit('sfx', { name: 'explosion' });
    this.emit('explosion', { x: pr.x, y: pr.z - pr.alt, z: pr.z, radius: CONFIG.GRENADE_RADIUS });
    this.emit('shake', { intensity: 11, duration: 0.34 });

    for (const m of rt.monsters) {
      if (m.state === 'dead') continue;
      // 2.5D elliptical ground blast check + vertical altitude check!
      const dist = Math.hypot(m.x - pr.x, (m.z - pr.z) * CONFIG.GRENADE_Z_SCALE);
      if (dist <= CONFIG.GRENADE_RADIUS && Math.abs(m.alt - pr.alt) <= 130) {
        const falloff = 1 - (dist / CONFIG.GRENADE_RADIUS) * 0.45;
        const dmg = Math.round(pr.damage * falloff);
        const dir = m.x >= pr.x ? 1 : -1;
        const killed = applyDamageToMonster(m, dmg, dir, pr.knockback);
        this.emit('damage_number', { x: m.x, y: m.y - m.height - 8, value: dmg, crit: true });
        if (killed) this.handleMonsterDeath(m);
      }
    }
  }

  private updateDrops(dt: number): void {
    const zone = this.getZone();
    const rt = this.getRuntime();
    const p = this.player;

    for (let i = rt.drops.length - 1; i >= 0; i--) {
      const d = rt.drops[i];
      d.age += dt;
      d.bobPhase += dt * 4;
      d.vAlt -= CONFIG.GRAVITY * 0.7 * dt;
      d.alt += d.vAlt * dt;
      const sup = this.getSupportHeight(d.x, d.z, d.alt + 4, zone);
      if (d.alt <= sup) {
        d.alt = sup;
        d.vAlt = 0;
      }
      d.y = d.z - d.alt;

      if (d.age > CONFIG.DROP_LIFETIME) {
        rt.drops.splice(i, 1);
        continue;
      }

      // 3-axis pickup check: X + scaled Z ellipse + Altitude!
      const dist25 = Math.hypot(p.x - d.x, (p.z - d.z) * CONFIG.PICKUP_Z_SCALE);
      if (dist25 <= CONFIG.PICKUP_RADIUS && Math.abs(p.alt - d.alt) <= 56) {
        const added = this.inventory.addItem(d.itemId, d.count);
        if (added > 0) {
          this.emit('sfx', { name: 'pickup' });
          this.emit('pickup', { x: d.x, y: d.y - 12, text: `+${added} ${ITEM_DEFS[d.itemId]?.name ?? d.itemId}` });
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
    const spawnRight = this.cameraX + VIEWPORT.WIDTH + 80;
    const x =
      Math.random() < 0.5 && spawnLeft > 60
        ? spawnLeft
        : spawnRight < zone.width - 60
          ? spawnRight
          : Math.max(80, Math.min(zone.width - 80, this.player.x + (Math.random() < 0.5 ? -480 : 480)));
    const z = zone.zMin + 16 + Math.random() * Math.max(10, zone.zMax - zone.zMin - 32);
    rt.monsters.push(createMonster(kind, x, z, zone.threatLevel));
  }

  private updateSupplyDrop(dt: number): void {
    if (this.supplyDrop.active) {
      this.supplyDrop.timeRemaining -= dt;
      if (this.supplyDrop.timeRemaining <= 0) {
        this.supplyDrop.active = false;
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
    if (!qp || qp.status !== 'available') return false;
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
      if (q.objectiveType === 'kill' && q.targetId === kind) {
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
      qp.count = q.targetCount;
      qp.status = 'claimed';
      this.grantXp(q.rewards.xp);
      this.emit('sfx', { name: 'heal' });
      this.emit('toast', { text: `任务完成并领取奖励：${q.title} (+${q.rewards.xp} XP)` });
      return true;
    }

    if (qp.status === 'done') {
      if (!this.inventory.canAddItems(q.rewards.items)) {
        this.emit('sfx', { name: 'error' });
        this.emit('toast', { text: '背包空间不足，无法领取任务奖励' });
        return false;
      }
      for (const r of q.rewards.items) this.inventory.addItem(r.id, r.count);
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
  captureSave(): SaveSlotPayload {
    const zones: SaveSlotPayload['zones'] = {};
    for (const [id, rt] of Object.entries(this.zoneRuntimes)) {
      zones[id] = {
        visited: rt.visited,
        spawned: rt.spawned,
        lootedNodes: { ...rt.lootedNodes },
        barricadeHp: { ...rt.barricadeHp },
      };
    }
    return {
      version: 2,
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
      discoveredCodes: { ...this.discoveredCodes },
      killCounts: { ...this.killCounts },
    };
  }

  saveToSlot(slot: number): boolean {
    const ok = this.saveManager.save(slot, this.captureSave());
    if (ok) {
      this.emit('sfx', { name: 'pickup', volume: 0.4 });
      this.emit('toast', { text: `已保存进度至槽位 #${slot}` });
    }
    return ok;
  }

  loadFromSlot(slot: number): boolean {
    const data = this.saveManager.load(slot);
    if (!data) {
      this.emit('sfx', { name: 'error' });
      this.emit('toast', { text: `槽位 #${slot} 为空或存档损坏` });
      return false;
    }
    this.resetNewGame();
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
    this.quests = data.quests;
    this.discoveredCodes = data.discoveredCodes ?? {};
    this.killCounts = data.killCounts ?? {};

    for (const [id, zData] of Object.entries(data.zones)) {
      if (this.zoneRuntimes[id]) {
        this.zoneRuntimes[id].visited = zData.visited;
        this.zoneRuntimes[id].lootedNodes = { ...zData.lootedNodes };
        this.zoneRuntimes[id].barricadeHp = { ...zData.barricadeHp };
      }
    }

    const loadZ = data.player.z ?? data.player.y;
    const loadAlt = data.player.alt ?? 0;
    this.enterZoneImmediate(data.zoneId, data.player.x, loadZ, loadAlt);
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
