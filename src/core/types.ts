export type WeaponId = 'axe' | 'pistol' | 'mp5' | 'crowbar';
export type OutfitSkin = 'base' | 'coat';
export type OutfitMode = 'auto' | 'base' | 'coat';
export type AmmoId = 'ammo_45' | 'ammo_9mm';
export type ItemCategory = 'material' | 'ammo' | 'consumable' | 'throwable' | 'armor' | 'quest';
export type LocomotionState = 'IDLE' | 'WALK' | 'RUN' | 'AIRBORNE' | 'RUN_JUMP';
export type MonsterKind = 'zombie' | 'hound' | 'raider' | 'survivor' | 'clacker' | 'wisp'
  | 'quilter' | 'traveller' | 'worker' | 'miner' | 'blackice' | 'mask';
export type ZoneType = 'outdoor' | 'indoor';
export type BiomeId =
  | 'outpost'
  | 'base_1f'
  | 'base_2f'
  | 'base_roof'
  | 'forest'
  | 'highway'
  | 'village'
  | 'house'
  | 'hospital'
  | 'white_yard'
  | 'thaw_pump'
  | 'wind_signal'
  | 'bunker';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  stackMax: number;
  icon: string;
  description: string;
  value: number;
  heal?: number;
  defense?: number;
  damage?: number;
  speed?: number;
}

export interface InventoryItem {
  id: string;
  count: number;
}

export interface WeaponDef {
  id: WeaponId;
  slot: 1 | 2 | 3 | 4;
  name: string;
  type: 'melee' | 'ranged';
  damage: number;
  range: number;
  arc?: number;
  cooldown: number;
  knockback: number;
  auto?: boolean;
  ammoId?: AmmoId;
  magSize?: number;
  reloadTime?: number;
  spreadMax?: number;
  spreadMin?: number;
  shrinkRate?: number;
  shotBloom?: number;
  icon: string;
  description: string;
}

export interface CostEntry {
  id: string;
  count: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  description: string;
  costs: CostEntry[];
  outputs: CostEntry[];
}

export interface QuestDef {
  id: string;
  title: string;
  isMain: boolean;
  level: number;
  location: string;
  description: string;
  objectiveType: 'kill' | 'deliver' | 'explore' | 'rail';
  targetId: string;
  targetCount: number;
  rewards: {
    xp: number;
    items: CostEntry[];
  };
}

export type QuestStatus = 'available' | 'active' | 'done' | 'claimed';

export interface QuestProgress {
  status: QuestStatus;
  count: number;
}

export interface PlatformDef {
  x: number;
  width: number;
  zMin: number;
  zMax: number;
  height: number; // elevation above ground plane (alt)
  style: 'concrete' | 'wood' | 'steel' | 'car';
  vehicle?: 'suv' | 'sedan';
}

export interface LightDef {
  x: number;
  y: number;
  z?: number;
  radius: number;
  color: number;
  intensity: number;
  flicker?: boolean;
  nightOnly?: boolean;
}

export interface ExitDef {
  id: string;
  x: number;
  z?: number; // defaults to zMin + 10 for wall doors/stairs, full depth for edge exits
  alt?: number;
  width: number;
  targetZone: string;
  targetX: number;
  targetZ?: number;
  targetAlt?: number;
  label: string;
  kind: 'edge' | 'door' | 'stairs_up' | 'stairs_down' | 'hatch';
  barricadeMaxHp?: number;
}

export interface LootNodeDef {
  id: string;
  x: number;
  z?: number;
  alt?: number;
  kind: 'crate' | 'medical_crate' | 'safe' | 'floorboard' | 'lore';
  label: string;
  passcode?: string;
  codeHint?: string;
  loreTitle?: string;
  loreText?: string;
  requiresCrowbar?: boolean;
  guaranteedItems?: CostEntry[];
  lootTable?: Array<{ id: string; min: number; max: number; weight: number }>;
}

export interface StationDef {
  id: string;
  x: number;
  z?: number;
  alt?: number;
  kind: 'workbench' | 'merchant' | 'medbay' | 'quest_board' | 'rail';
  label: string;
  prop: string;
}

export interface PropDef {
  x: number;
  z?: number;
  alt?: number;
  type: string;
  width: number;
  height: number;
  flip?: boolean;
}

export interface ZoneDef {
  id: string;
  name: string;
  subtitle: string;
  zoneType: ZoneType;
  biome: BiomeId;
  background: string;
  groundPlane: string;
  groundTile: string;
  width: number;
  floorY: number; // default spawn depth (mid-lane)
  zMin: number;   // back walkable boundary (wall base / horizon curb)
  zMax: number;   // front walkable boundary (foreground edge)
  threatLevel: number; // 0-5
  resourceTier: string;
  isSafe: boolean;
  ambientDarkness: number; // base indoor darkness 0..0.92
  weather: 'snow' | 'blizzard' | 'dust' | 'none';
  mapPos: { x: number; y: number }; // minimap / world map coordinates
  platforms: PlatformDef[];
  lights: LightDef[];
  exits: ExitDef[];
  lootNodes: LootNodeDef[];
  stations: StationDef[];
  props: PropDef[];
  initialSpawns: Array<{ kind: MonsterKind; x: number; z?: number; alt?: number; neutral?: boolean; dialogue?: string; giftId?: string }>;
  nightSpawnKinds?: MonsterKind[];
}

export interface PlayerState {
  /** Short visual actions only. Gameplay effects still resolve immediately. */
  actionPose?: { kind: 'throw' | 'heal' | 'land' | 'loot'; remaining: number; duration: number };
  x: number;
  y: number;   // derived screen-space feet Y = z - alt
  z: number;   // ground-plane depth axis (zone.zMin .. zone.zMax)
  alt: number; // height above ground plane (>= 0)
  vx: number;
  vy: number;  // derived vertical screen velocity = -vAlt
  vz: number;
  vAlt: number;
  facing: 1 | -1;
  onGround: boolean;
  locomotion: LocomotionState;
  hp: number;
  maxHp: number;
  xp: number;
  level: number;
  hands?: { main: WeaponId | null; off: WeaponId | null };
  unarmed?: boolean;
  weaponSlot: 1 | 2 | 3 | 4;
  mags: Record<WeaponId, number>;
  aiming: boolean;
  aimOffsetX: number;
  aimOffsetY: number;
  aimAngle: number;
  crosshairSpread: number;
  attackCooldown: number;
  recoilWeapon?: WeaponId;
  meleeAnimTimer: number;
  meleeAnimDuration: number;
  reloading: boolean;
  reloadTimer: number;
  reloadDuration: number;
  movementHoldTimer: number;
  invulnTimer: number;
  hurtFlashTimer: number;
  dropThroughTimer: number;
  dead: boolean;
  respawnTimer: number;
  flashlightOn: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  stepTimer: number;
}

export interface MonsterEntity {
  signalWave?: boolean;
  uid: string;
  kind: MonsterKind;
  x: number;
  y: number;   // derived screen-space feet Y = z - alt
  z: number;
  alt: number;
  vx: number;
  vy: number;
  vz: number;
  vAlt: number;
  laneOffset: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  detectRange: number;
  width: number;
  height: number;
  knockbackTaken: number;
  xpReward: number;
  state: 'idle' | 'patrol' | 'chase' | 'windup' | 'attack' | 'stun' | 'dead';
  neutral: boolean;
  dialogue?: string;
  giftId?: string;
  gifted?: boolean;
  aiTimer: number;
  attackCooldown: number;
  windupTimer: number;
  stunTimer: number;
  flashTimer: number;
  animTime: number;
  targetX: number | null;
  targetZ: number | null;
  patrolOriginX: number;
  patrolOriginZ: number;
  deathTimer: number;
  rangedCooldown: number;
  voiceCooldown?: number;
  waitingBelowTarget?: boolean;
  targetAlt?: number;
}

export interface ProjectileEntity {
  launchX?: number;
  focused?: boolean;
  origin?: { x: number; z: number; alt: number };
  uid: string;
  kind: 'bullet' | 'stone' | 'grenade' | 'coldlight';
  fromPlayer: boolean;
  x: number;
  y: number;   // derived screen Y = z - alt
  z: number;
  alt: number;
  vx: number;
  vy: number;
  vz: number;
  vAlt: number;
  damage: number;
  knockback: number;
  life: number;
  maxLife: number;
  radius: number;
  exploded?: boolean;
}

export interface WorldDropEntity {
  uid: string;
  itemId: string;
  count: number;
  x: number;
  y: number;   // derived screen Y = z - alt
  z: number;
  alt: number;
  vAlt: number;
  bobPhase: number;
  age: number;
}

export interface PendingBreach {
  exitId: string;
  sourceZoneId: string;
  targetZoneId: string;
  monsterKind: MonsterKind;
  remainingTime: number;
  maxTime: number;
}

export interface SupplyDropState {
  active: boolean;
  zoneId: string;
  x: number;
  y: number;
  z: number;
  timeRemaining: number;
  looted: boolean;
}

export interface ZoneRuntime {
  visited: boolean;
  spawned: boolean;
  monsters: MonsterEntity[];
  drops: WorldDropEntity[];
  lootedNodes: Record<string, boolean>;
  barricadeHp: Record<string, number>;
  coverHp: Record<string, number>;
}

export interface GameEvent {
  type:
    | 'rail_panel'
    | 'sfx'
    | 'toast'
    | 'damage_number'
    | 'bullet_trace'
    | 'muzzle_flash'
    | 'slash'
    | 'explosion'
    | 'hit_spark'
    | 'cover_hit'
    | 'pickup'
    | 'level_up'
    | 'shake'
    | 'hitstop'
    | 'shell_casing'
    | 'breach_warning'
    | 'breach_broken'
    | 'lore_open'
    | 'passcode_prompt'
    | 'station_open'
    | 'dialogue'
    | 'weapon_switched'
    | 'quest_received';
  payload?: Record<string, unknown>;
}

export interface SaveSlotPayload {
  cover?: string;
  unreadQuestIds?: string[];
  heatRoute?: 'carriage' | 'shelters';
  version: number;
  savedAt: string;
  savedAtMs?: number;
  zoneId: string;
  zoneName: string;
  dayCount: number;
  dayNightCycle: number;
  player: {
    x: number;
    y: number;
    z?: number;
    alt?: number;
    vAlt?: number;
    hp: number;
    maxHp: number;
    xp: number;
    level: number;
    weaponSlot: 1 | 2 | 3 | 4;
    mags: Record<WeaponId, number>;
    flashlightOn: boolean;
  };
  inventory: {
    slots: Array<InventoryItem | null>;
    armor: Array<InventoryItem | null>;
    storedArmor?: Record<string, number>;
  };
  zones: Record<
    string,
    {
      visited: boolean;
      spawned: boolean;
      lootedNodes: Record<string, boolean>;
      barricadeHp: Record<string, number>;
      coverHp?: Record<string, number>;
    }
  >;
  quests: Record<string, QuestProgress>;
  discoveredCodes: Record<string, string>;
  killCounts: Record<string, number>;
}
