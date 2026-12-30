import { FieldPlate } from './fieldPlates';
import { bindSaveCover, saveCoverFrame } from './saveCover';
import { drawThrowGuide, grenadeGrips, holdGrenade, type Grip } from './heldGrenade';
import { equippedGear, nightCombat, PUNCH_CONTACT } from '../firstNight/combat';
import { RELAY_TOWER } from '../data/relayTower';
import { NightScenery } from '../firstNight/scenery';
import { makeMarker } from '../firstNight/markerMotion';
import { forestFraming, sceneArt } from '../firstNight/sceneArt';
import { backgroundTravel, roomKey } from '../firstNight/roomView';
import { tutorialWall } from '../firstNight/tutorialWall';
import { RoomPainting } from '../firstNight/roomPainting';
import type { FirstNightWorld } from '../firstNight/world';
import { pitProjection } from './pitProjection';
import { relayHardware } from './relayHardware';
import { keyHints } from './settings';
import {
  Application,
  Assets,
  Container,
  Graphics,
  Rectangle,
  Sprite,
  Text,
  TextStyle,
  Texture,
  TextureStyle,
  TilingSprite,
} from 'pixi.js';
import { CONFIG, VIEWPORT } from '../data/config';
import { WHITE_LINE_ZONES } from '../data/whiteLineZones';
import { drawRailMarkers } from './railMarkers';
import { clearCover, createCoverTexture, updateCover, type ForegroundCover } from './foregroundCover';
import { coverForZone, timberPosts } from '../data/cover';
import { CoverFeedback } from './coverFeedback';
import { ITEM_DEFS } from '../data/items';
import { MONSTER_SPECS } from '../core/monster';
import type { GameEvent, MonsterEntity, PlatformDef, ZoneDef } from '../core/types';
import type { GameWorld } from '../core/world';
import { StillLifeEffects } from './stillLifeEffects';
import { doorBoards, roomWall } from './roomDoors';
import { alignPropLights, beaconSize, doorScale, lootSize, propFootZ, stationSize } from './propLayout';
import { drawStairFrame, stairAnchor } from './stairway';
import { drawCombatFx } from './combatFx';
import { sampleHoundGait } from './houndGait';
import { drawColdlight, drawRailWarning, railFrame, railTextures } from './railEnemyArt';
import { isCivilian, isInfected } from '../core/northExtra';
import { civilianFrame } from '../core/civilianPatrol';
import { drawNorthAttack, northTextures } from './northExtraArt';

interface Particle {
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  alpha: number;
  gravity: number;
  kind: 'snow' | 'dust' | 'spark' | 'casing' | 'explosion' | 'slash' | 'muzzle';
  angle?: number;
  facing?: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  node: Text;
}

interface TransientLight {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

const FROSTLEAF_V2_ACTIONS: Record<string, number> = {
  throw: 6,
  heal: 6,
  land: 6,
  loot: 6,
  idle: 4,
  walk: 8,
  run: 8,
  jump: 4,
  axe: 6,
  crowbar: 6,
  hurt: 4,
  death: 6,
  aim_pistol: 4,
  aim_walk_pistol: 8,
  reload_pistol: 6,
  aim_mp5: 4,
  aim_walk_mp5: 8,
  reload_mp5: 6,
};

function buildFrostleafV2Manifest(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const skin of ['base', 'coat'] as const) {
    for (const [act, count] of Object.entries(FROSTLEAF_V2_ACTIONS)) {
      for (let i = 0; i < count; i++) {
        out[`fl_${skin}_${act}_${i}`] = `./assets/characters/frostleaf_v2/${skin}/${act}/${act}_${i}.png`;
      }
    }
  }
  return out;
}

// Notch only the fingertips of throw_2. Coordinates are in the original
// 256px frame; the rest of the arm and the hair above the hand stay intact.
function punchClip(edge: number[]) {
  const clip = new Graphics().poly([0, 0, 256, 0, ...edge, 256, 256, 0, 256]).fill(0xffffff);
  clip.pivot.set(124, 242);
  clip.visible = false;
  return clip;
}

const PLAYER_SPRITE_SCALE = 0.51;
const ENEMY_SPRITE_SCALE = 0.51;

const ENEMIES_V2_ACTIONS: Record<string, Record<string, number>> = {
  zombie: { idle: 4, move: 6, attack: 6, death: 4 },
  hound: { idle: 4, move: 8, attack: 6, death: 4 },
  raider: { idle: 4, move: 6, attack: 6, death: 4 },
  survivor: { idle: 4, move: 6, attack: 4, death: 4 },
};

function buildEnemiesV2Manifest(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [kind, acts] of Object.entries(ENEMIES_V2_ACTIONS)) {
    for (const [act, count] of Object.entries(acts)) {
      for (let i = 0; i < count; i++) {
        out[`en_${kind}_${act}_${i}`] = `./assets/enemies_v2/${kind}/${act}/${act}_${i}.png`;
      }
    }
  }
  return out;
}

const TEXTURE_MANIFEST: Record<string, string> = {
  bg_relay_tower: RELAY_TOWER.background,
  ...Object.fromEntries(Object.values(WHITE_LINE_ZONES).flatMap(z => [
    ['bg_' + z.id, z.background], ['ground_' + z.id, z.groundPlane],
  ])),
  prop_ticket_desk: './assets/props/ticket_desk.png',
  prop_pump_valve: './assets/props/pump_valve.png',
  prop_signal_radio: './assets/props/signal_radio.png',
  ...buildFrostleafV2Manifest(),
  punch_round: './assets/firstNight/punch_round.png',
  ...buildEnemiesV2Manifest(),
  ...railTextures,
  ...northTextures,
  // Backgrounds
  bg_outpost: './assets/backgrounds/bg_outpost.png',
  bg_village: './assets/backgrounds/bg_village.png',
  bg_base_1f: './assets/backgrounds/bg_base_1f.png',
  bg_base_2f: './assets/backgrounds/bg_base_2f.png',
  bg_forest: './assets/backgrounds/bg_forest.png',
  bg_highway: './assets/backgrounds/bg_highway.png',
  bg_hospital: './assets/backgrounds/bg_hospital.png',
  bg_house: './assets/backgrounds/bg_house.png',
  bg_bunker: './assets/backgrounds/bg_bunker.png',

  // 2.5D Perspective Ground Planes (bespoke per biome)
  ground_outpost: './assets/grounds/ground_outpost.png',
  ground_forest: './assets/grounds/ground_forest.png',
  ground_highway: './assets/grounds/ground_highway.png',
  ground_village: './assets/grounds/ground_village.png',
  ground_base_indoor: './assets/grounds/ground_base_indoor.png',
  ground_roof: './assets/grounds/ground_roof.png',
  ground_house: './assets/grounds/ground_house.png',
  ground_hospital: './assets/grounds/ground_hospital.png',
  ground_bunker: './assets/grounds/ground_bunker.png',

  // Fallback legacy tiles
  tile_plain: './assets/backgrounds/plain_grass.png',
  tile_forest: './assets/backgrounds/forest_moss.png',
  tile_road: './assets/backgrounds/roadside_gravel.png',
  tile_indoor: './assets/backgrounds/indoor_concrete.png',

  // Frostleaf animations
  fl_idle_0: './assets/characters/frostleaf_idle_0.png',
  fl_idle_1: './assets/characters/frostleaf_idle_1.png',
  fl_idle_2: './assets/characters/frostleaf_idle_2.png',
  fl_idle_3: './assets/characters/frostleaf_idle_3.png',
  fl_walk_0: './assets/characters/frostleaf_walk_0.png',
  fl_walk_1: './assets/characters/frostleaf_walk_1.png',
  fl_walk_2: './assets/characters/frostleaf_walk_2.png',
  fl_walk_3: './assets/characters/frostleaf_walk_3.png',
  fl_run_0: './assets/characters/frostleaf_run_0.png',
  fl_run_1: './assets/characters/frostleaf_run_1.png',
  fl_run_2: './assets/characters/frostleaf_run_2.png',
  fl_run_3: './assets/characters/frostleaf_run_3.png',
  fl_jump_0: './assets/characters/frostleaf_jump_0.png',
  fl_jump_1: './assets/characters/frostleaf_jump_1.png',
  fl_aim_pistol_0: './assets/characters/frostleaf_aim_pistol_0.png',
  fl_aim_pistol_1: './assets/characters/frostleaf_aim_pistol_1.png',
  fl_aim_mp5_0: './assets/characters/frostleaf_aim_mp5_0.png',
  fl_aim_mp5_1: './assets/characters/frostleaf_aim_mp5_1.png',
  fl_aim_walk_pistol_0: './assets/characters/frostleaf_aim_walk_pistol_0.png',
  fl_aim_walk_pistol_1: './assets/characters/frostleaf_aim_walk_pistol_1.png',
  fl_aim_walk_pistol_2: './assets/characters/frostleaf_aim_walk_pistol_2.png',
  fl_aim_walk_pistol_3: './assets/characters/frostleaf_aim_walk_pistol_3.png',
  fl_aim_walk_mp5_0: './assets/characters/frostleaf_aim_walk_mp5_0.png',
  fl_aim_walk_mp5_1: './assets/characters/frostleaf_aim_walk_mp5_1.png',
  fl_aim_walk_mp5_2: './assets/characters/frostleaf_aim_walk_mp5_2.png',
  fl_aim_walk_mp5_3: './assets/characters/frostleaf_aim_walk_mp5_3.png',
  fl_axe_0: './assets/characters/frostleaf_axe_0.png',
  fl_axe_1: './assets/characters/frostleaf_axe_1.png',
  fl_axe_2: './assets/characters/frostleaf_axe_2.png',
  fl_axe_3: './assets/characters/frostleaf_axe_3.png',

  // Enemies
  zombie_0: './assets/enemies/zombie_0.png',
  zombie_1: './assets/enemies/zombie_1.png',
  zombie_2: './assets/enemies/zombie_2.png',
  zombie_3: './assets/enemies/zombie_3.png',
  hound_0: './assets/enemies/hound_0.png',
  hound_1: './assets/enemies/hound_1.png',
  hound_2: './assets/enemies/hound_2.png',
  hound_3: './assets/enemies/hound_3.png',
  raider_0: './assets/enemies/raider_0.png',
  raider_1: './assets/enemies/raider_1.png',
  raider_2: './assets/enemies/raider_2.png',
  raider_3: './assets/enemies/raider_3.png',
  survivor_0: './assets/enemies/survivor_0.png',
  survivor_1: './assets/enemies/survivor_1.png',
  survivor_2: './assets/enemies/survivor_2.png',
  survivor_3: './assets/enemies/survivor_3.png',

  // Props & Exploration
  prop_tree: './assets/props/tree.png',
  prop_bush: './assets/props/bush.png',
  prop_rock: './assets/props/rock.png',
  prop_street_lamp: './assets/props/street_lamp.png',
  prop_barrel: './assets/props/barrel.png',
  prop_campfire: './assets/props/campfire.png',
  prop_workbench: './assets/props/workbench.png',
  prop_quest_board: './assets/props/quest_board.png',
  prop_service_counter: './assets/props/service_counter.png',
  prop_bed: './assets/props/bed.png',
  prop_hospital_bed: './assets/props/hospital_bed.png',
  prop_table: './assets/props/table.png',
  prop_stairs: './assets/props/stairs.png',
  prop_doorway_door: './assets/props/doorway_door.png',
  prop_scavenge_crate: './assets/props/scavenge_crate.png',
  prop_medical_supply_crate: './assets/props/medical_supply_crate.png',
  prop_safe_locked: './assets/props/safe_locked.png',
  prop_safe_open: './assets/props/safe_open.png',
  prop_floorboard_loose: './assets/props/floorboard_loose.png',
  prop_floorboard_pried: './assets/props/floorboard_pried.png',
  prop_lore_note: './assets/props/lore_note.png',
  prop_platform_steel_top: './assets/props/platform_steel_top.png',
  prop_platform_steel_face: './assets/props/platform_steel_face.png',
  prop_platform_wood_top: './assets/props/platform_wood_top.png',
  prop_platform_wood_face: './assets/props/platform_wood_face.png',
  prop_vehicle_suv: './assets/props/vehicle_suv.png',
  prop_vehicle_sedan: './assets/props/vehicle_sedan.png',
  fx_beacon: './assets/props/supply_beacon.png',
  fx_slash: './assets/props/melee_slash.png',
  fx_muzzle: './assets/props/muzzle_flash.png',
  fx_explosion: './assets/props/explosion_burst.png',

  // Item icons for drops
  item_material: './assets/ui/material_scrap.png',
  item_ammo_9mm: './assets/ui/ammo_9mm.png',
  item_ammo_45: './assets/ui/ammo_45.png',
  item_medicine: './assets/ui/medicine.png',
  item_grenade: './assets/ui/grenade.png',
  item_protective_vest: './assets/ui/protective_vest.png',
  item_frost_core_vest: './assets/ui/protective_vest.png',
  item_rhodes_blackbox: './assets/ui/medical_beacon_crate.png',
};

const ADOPTED_HD_PROPS = new Set([
  'prop_bed',
  'prop_ticket_desk',
  'prop_pump_valve',
  'prop_signal_radio',
  'prop_table',
  'prop_doorway_door',
  'prop_scavenge_crate',
  'prop_safe_open',
  'prop_floorboard_pried',
  'prop_street_lamp',
  'prop_campfire',
  'prop_tree',
  'prop_bush',
  'prop_rock',
  'prop_barrel',
  'prop_workbench',
  'prop_service_counter',
  'prop_quest_board',
  'prop_hospital_bed',
  'prop_stairs',
  'prop_safe_locked',
  'prop_medical_supply_crate',
  'prop_floorboard_loose',
  'prop_lore_note',
  'prop_platform_steel_top',
  'prop_platform_steel_face',
  'prop_platform_wood_top',
  'prop_platform_wood_face',
  'prop_vehicle_suv',
  'prop_vehicle_sedan',
  'fx_beacon',
]);

const PROP_ANCHOR_Y: Record<string, number> = {
  prop_barrel: 0.988,
  prop_ticket_desk: 0.992,
  prop_pump_valve: 0.992,
  prop_signal_radio: 0.992,
  prop_bed: 77 / 79,
  prop_bush: 0.982,
  prop_campfire: 0.992,
  prop_doorway_door: 290 / 292,
  prop_floorboard_loose: 0.964,
  prop_floorboard_pried: 0.964,
  prop_hospital_bed: 0.983,
  prop_lore_note: 0.985,
  prop_medical_supply_crate: 0.978,
  prop_quest_board: 0.99,
  prop_rock: 0.978,
  prop_safe_locked: 0.984,
  prop_safe_open: 0.984,
  prop_scavenge_crate: 74 / 76,
  prop_service_counter: 0.987,
  prop_stairs: stairAnchor,
  prop_street_lamp: 0.994,
  prop_table: 94 / 96,
  prop_tree: 0.994,
  prop_workbench: 0.987,
};

export class HD2DRenderer {
  app!: Application;
  private textures = new Map<string, Texture>();

  // Scene hierarchy (2.5D Belt-Scroller Depth Sorted!)
  private bgContainer = new Container();
  private skyOverlay = new Graphics();
  private relayLayer?: Container;
  private bgTiling!: TilingSprite;
  private forestView = false;
  private worldContainer = new Container();
  private groundContainer = new Container(); // Ground plane, AO seams, platform shadows, floorboards
  private depthContainer = new Container(); // Unified Z-sorted layer (props, platforms, player, monsters, loot, drops)
  private worldFxGraphics = new Graphics();
  private foregroundContainer = new Container();
  private weatherGraphics = new Graphics();
  private floatingTextContainer = new Container();

  // Dynamic Lighting (2D multiply lightmap canvas + soft radial additive bloom sprites)
  private lightCanvas!: HTMLCanvasElement;
  private lightCtx!: CanvasRenderingContext2D;
  private lightTexture!: Texture;
  private lightSprite!: Sprite;
  private glowContainer = new Container();
  private softGlowTexture!: Texture;
  private glowPool: Sprite[] = [];

  // Screen overlay (crosshair, prompt bubble, transition curtain, low-HP vignette)
  private screenOverlay = new Container();
  private crosshairGraphics = new Graphics();
  private promptContainer = new Container();
  private promptBg = new Graphics();
  private promptFrame = new FieldPlate(this.promptBg);
  private promptTitle!: Text;
  private promptSub!: Text;
  private curtainGraphics = new Graphics();
  private causePlate = new Container();
  private causeBg = new Graphics();
  private causeFrame = new FieldPlate(this.causeBg);
  private causeText!: Text;

  // Entity pools
  private playerRoot = new Container();
  private playerShadow = new Graphics();
  private pitMask = new Graphics();
  private playerSprite!: Sprite;
  private knuckles = new Sprite();
  private heldGrenade = new Sprite();
  private punchMasks = {
    base: punchClip([256,121, 180,121, 180,124, 177,124, 177,126, 181,126, 181,134, 177,134, 177,139, 256,139]),
    coat: punchClip([256,124, 182,124, 182,127, 183,127, 183,139, 256,139]),
  };
  private traces: { x: number; y: number; tx: number; ty: number; age: number }[] = [];
  private reloadRing = new Graphics();
  private monsterNodes = new Map<string, { root: Container; shadow: Graphics; sprite: Sprite; hpBar: Graphics; badge: Text }>();
  private dropNodes = new Map<string, { root: Container; shadow: Graphics; item: Container; flash: ReturnType<typeof makeMarker> }>();
  private lootSprites = new Map<string, Sprite>();
  // World-space extents are constant between map changes. Avoid Pixi bounds queries per frame.
  private cover: ForegroundCover[] = [];
  private readonly coverFeedback = new CoverFeedback();
  private coverTexture!: Texture;
  private readonly stillLifeEffects = new StillLifeEffects();
  private barricadeSprites = new Map<string, Container>();
  private paintedWall?: Container;
  private sceneLights: ZoneDef['lights'] = [];
  private supplyBeaconRoot = new Container();
  private supplyBeaconSprite!: Sprite;
  private supplyBeaconGlow = new Graphics();

  private builtZoneId = '';
  private coverScene?: { world: GameWorld; zone: ZoneDef; player: GameWorld['player'] };
  private nightScenery?: NightScenery;
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private transientLights: TransientLight[] = [];
  private shakeIntensity = 0;
  private shakeTimer = 0;
  private shakeDuration = 0.1;
  private animClock = 0;

  private mountWorldLayers() {
    this.depthContainer.sortableChildren = true;
    this.foregroundContainer.sortableChildren = true;
    this.worldContainer.addChild(this.groundContainer, this.depthContainer, this.worldFxGraphics,
      this.foregroundContainer, this.floatingTextContainer);
  }

  async init(mount: HTMLElement): Promise<HTMLCanvasElement> {
    TextureStyle.defaultOptions.scaleMode = 'nearest';
    this.app = new Application();
    await this.app.init({
      width: VIEWPORT.WIDTH,
      height: VIEWPORT.HEIGHT,
      backgroundColor: 0x0b101b,
      antialias: false,
      roundPixels: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    mount.appendChild(this.app.canvas);

    // Preload all textures
    const entries = Object.entries(TEXTURE_MANIFEST);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const tex = await Assets.load<Texture>(url);
          if (
            key.startsWith('bg_') ||
            key.startsWith('ground_') ||
            key.startsWith('fl_base_') ||
            key.startsWith('fl_coat_') ||
            key === 'punch_round' ||
            key.startsWith('en_') ||
            key in railTextures ||
            key in northTextures ||
            ADOPTED_HD_PROPS.has(key)
          ) {
            tex.source.scaleMode = 'linear';
          } else {
            tex.source.scaleMode = 'nearest';
          }
          this.textures.set(key, tex);
        } catch (err) {
          console.warn(`Texture load failed: ${key} (${url})`, err);
        }
      }),
    );

    // Setup scene layers
    this.bgTiling = new TilingSprite({
      texture: this.tex('bg_outpost'),
      width: VIEWPORT.WIDTH + 64,
      height: VIEWPORT.HEIGHT,
    });
    this.bgContainer.addChild(this.bgTiling);
    this.bgContainer.addChild(this.skyOverlay);

    this.mountWorldLayers();

    // Player root (added inside depthContainer on every zone build)
    this.playerSprite = new Sprite(this.tex('fl_base_idle_0'));
    this.playerSprite.anchor.set(124 / 256, 242 / 256);
    this.playerRoot.addChild(this.playerShadow, this.playerSprite, this.knuckles, this.heldGrenade, this.reloadRing, this.pitMask,
      this.punchMasks.base, this.punchMasks.coat);

    // Supply beacon root
    this.supplyBeaconSprite = new Sprite(this.tex('fx_beacon'));
    this.supplyBeaconSprite.anchor.set(0.5, 0.983);
    this.supplyBeaconRoot.addChild(this.supplyBeaconGlow, this.supplyBeaconSprite);
    this.supplyBeaconRoot.visible = false;

    // Dynamic lighting multiply canvas (half-res for silky 60+ FPS even on SwiftShader)
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = VIEWPORT.WIDTH / 2;
    this.lightCanvas.height = VIEWPORT.HEIGHT / 2;
    this.lightCtx = this.lightCanvas.getContext('2d')!;
    this.lightTexture = Texture.from(this.lightCanvas);
    this.lightTexture.source.scaleMode = 'linear';
    this.lightSprite = new Sprite(this.lightTexture);
    this.lightSprite.width = VIEWPORT.WIDTH;
    this.lightSprite.height = VIEWPORT.HEIGHT;
    this.lightSprite.blendMode = 'multiply';

    // Pre-bake silky smooth radial gradient bloom texture
    const gCanvas = document.createElement('canvas');
    gCanvas.width = 128;
    gCanvas.height = 128;
    const gCtx = gCanvas.getContext('2d')!;
    const grad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.52)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    gCtx.fillStyle = grad;
    gCtx.fillRect(0, 0, 128, 128);
    this.softGlowTexture = Texture.from(gCanvas);
    this.softGlowTexture.source.scaleMode = 'linear';
    this.coverTexture = createCoverTexture();

    // Screen overlay & interact prompt (Scheme III: stark white + crimson accent, zero blue borders!)
    this.promptTitle = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: '"Bahnschrift", "Segoe UI", "Microsoft YaHei", sans-serif',
        fontSize: 13,
        fontWeight: 'bold',
        fill: 0xf8fbff,
      }),
    });
    this.promptSub = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: '"Consolas", "Microsoft YaHei", monospace',
        fontSize: 11,
        fill: 0xff5a66,
      }),
    });
    this.promptContainer.addChild(this.promptBg, this.promptTitle, this.promptSub);
    this.promptContainer.visible = false;

    this.causeText = new Text({ text: '', style: {
      fontFamily: '"Bahnschrift", "Microsoft YaHei", sans-serif',
      fontSize: 19, fontWeight: 'bold', fill: 0xfff3f1, letterSpacing: 1,
    } });
    this.causeText.anchor.set(0.5);
    this.causePlate.addChild(this.causeBg, this.causeText);
    this.causePlate.visible = false;
    this.screenOverlay.addChild(this.promptContainer, this.crosshairGraphics, this.curtainGraphics, this.causePlate);

    this.app.stage.addChild(
      this.bgContainer,
      this.worldContainer,
      this.weatherGraphics,
      this.lightSprite,
      this.glowContainer,
      this.screenOverlay,
    );

    // Seed ambient weather particles
    for (let i = 0; i < 85; i++) {
      this.particles.push({
        x: Math.random() * VIEWPORT.WIDTH,
        y: Math.random() * VIEWPORT.HEIGHT,
        vx: -28 - Math.random() * 42,
        vy: 38 + Math.random() * 68,
        life: 999,
        maxLife: 999,
        size: 1.5 + Math.random() * 2.4,
        color: 0xe6f4ff,
        alpha: 0.35 + Math.random() * 0.55,
        gravity: 0,
        kind: 'snow',
      });
    }

    return this.app.canvas;
  }

  private tex(key: string): Texture {
    return this.textures.get(key) ?? Texture.WHITE;
  }

  private bgKeyForZone(zone: ZoneDef): string {
    if (zone.id === RELAY_TOWER.id) return 'bg_relay_tower';
    if (zone.id in WHITE_LINE_ZONES) return 'bg_' + zone.id;
    if (zone.biome === 'outpost' || zone.biome === 'base_roof') return 'bg_outpost';
    if (zone.biome === 'village') return 'bg_village';
    if (zone.biome === 'base_1f') return 'bg_base_1f';
    if (zone.biome === 'base_2f') return 'bg_base_2f';
    if (zone.biome === 'forest') return 'bg_forest';
    if (zone.biome === 'highway') return 'bg_highway';
    if (zone.biome === 'hospital') return 'bg_hospital';
    if (zone.biome === 'house') return 'bg_house';
    return 'bg_bunker';
  }

  private groundKeyForZone(zone: ZoneDef): string {
    if (zone.id in WHITE_LINE_ZONES) return 'ground_' + zone.id;
    if (zone.biome === 'outpost') return 'ground_outpost';
    if (zone.biome === 'forest') return 'ground_forest';
    if (zone.biome === 'highway') return 'ground_highway';
    if (zone.biome === 'village') return 'ground_village';
    if (zone.biome === 'base_1f' || zone.biome === 'base_2f') return 'ground_base_indoor';
    if (zone.biome === 'base_roof') return 'ground_roof';
    if (zone.biome === 'house') return 'ground_house';
    if (zone.biome === 'hospital') return 'ground_hospital';
    return 'ground_bunker';
  }

  private computeEntityZIndex(zone: ZoneDef, x: number, z: number, alt: number, bias = 1): number {
    let zi = z + bias;
    if (alt > 4) {
      for (const plat of zone.platforms) {
        if (
          x >= plat.x - 16 &&
          x <= plat.x + plat.width + 16 &&
          z >= plat.zMin - 8 &&
          z <= plat.zMax + 8 &&
          alt >= plat.height - 14
        ) {
          zi = Math.max(zi, plat.zMax + 4 + (z - plat.zMin) * 0.05 + bias);
        }
      }
    }
    return zi;
  }

  private drawPlatformPrism(zone: ZoneDef, plat: PlatformDef): { shadow: Graphics; body: Container } {
    const shadow = new Graphics();
    const container = new Container();
    const body = new Graphics();
    container.addChild(body);

    const deckBackY = plat.zMin - plat.height;
    const deckFrontY = plat.zMax - plat.height;
    const deckDepth = Math.max(16, plat.zMax - plat.zMin);
    // The grating and wood grain include translucent patches. Back them
    // with the deck material so distant windows cannot show through.
    if (plat.style !== 'car') {
      body.rect(plat.x, deckBackY, plat.width, deckDepth).fill(plat.style === 'wood' ? 0x503b2d : 0x27323c);
    }

    // 1. Soft ground shadow directly under the platform footprint (in groundContainer)
    shadow
      .roundRect(plat.x + 6, plat.zMin + 2, plat.width - 12, deckDepth + 4, 6)
      .fill({ color: 0x05080f, alpha: 0.44 });

    // 2. 2.5D Elevated Platform / Wrecked Vehicle (strictly aligned: walkable deck = [deckBackY..deckFrontY], fascia hangs BELOW deckFrontY!)
    if (plat.style === 'car') {
      const tex = this.tex(`prop_vehicle_${plat.vehicle ?? 'sedan'}`);
      const sp = new Sprite(tex);
      sp.scale.set(plat.width / tex.width);
      // The first two rows are transparent. Align the snow with the roof centre.
      sp.position.set(plat.x, (deckBackY + deckFrontY) / 2 - 2 * sp.scale.y);
      container.addChild(sp);
    } else if (plat.style === 'wood') {
      const faceH = 20;
      const legTopFront = deckFrontY + faceH - 2;
      const legHFront = Math.max(6, plat.zMax - legTopFront);
      const legTopBack = deckBackY + faceH - 2;
      const legHBack = Math.max(6, plat.zMin - legTopBack);

      // Compute support post X positions (outer posts + intermediate posts on wide lofts)
      const postXs = timberPosts(plat.x, plat.width);

      // Rear shaded timber support posts (continuous to zMin)
      for (const px of postXs) {
        body.rect(px + 3, legTopBack, 8, legHBack).fill({ color: 0x24170f, alpha: 0.9 });
      }
      // Front sturdy timber posts + diagonal knee braces (continuous to zMax, zero gap!)
      for (const px of postXs) {
        body.rect(px, legTopFront, 10, legHFront).fill(0x473020).stroke({ color: 0x160e09, width: 1.5 });
        body.rect(px + 2, legTopFront + 1, 2, Math.max(0, legHFront - 2)).fill({ color: 0x6b4b34, alpha: 0.65 });
      }
      // Subtle diagonal knee braces under outer corners
      const braceDrop = Math.min(26, Math.max(10, legHFront * 0.45));
      body
        .moveTo(plat.x + 20, legTopFront + braceDrop)
        .lineTo(plat.x + 42, legTopFront)
        .stroke({ color: 0x352216, width: 5 });
      body
        .moveTo(plat.x + plat.width - 20, legTopFront + braceDrop)
        .lineTo(plat.x + plat.width - 42, legTopFront)
        .stroke({ color: 0x352216, width: 5 });

      // Walkable 2.5D top plank surface covering EXACTLY [deckBackY .. deckFrontY]
      const topTex = this.tex('prop_platform_wood_top');
      const topTile = new TilingSprite({ texture: topTex, width: plat.width, height: deckDepth });
      topTile.position.set(plat.x, deckBackY);
      topTile.tileScale.set(1, 1);
      container.addChild(topTile);

      // Crisp HD-2D front timber beam with riveted iron tie-plates starting EXACTLY at deckFrontY
      const faceTex = this.tex('prop_platform_wood_face');
      const faceScale = faceTex.height > 0 ? faceH / faceTex.height : 1;
      const faceTile = new TilingSprite({ texture: faceTex, width: plat.width, height: faceH });
      faceTile.position.set(plat.x, deckFrontY);
      faceTile.tileScale.set(faceScale, faceScale);
      container.addChild(faceTile);

      // Deck outline + subtle outdoor snow rim along back edge only (never snow indoors!)
      const trim = new Graphics();
      trim.rect(plat.x, deckBackY, plat.width, deckDepth).stroke({ color: 0x1a110b, width: 1.5 });
      trim.rect(plat.x, deckFrontY, plat.width, faceH).stroke({ color: 0x160e09, width: 1.5 });
      if (roomKey(zone)) {
        // Stain the same timber and ironwork as the indoor stair rails.
        container.tint = 0xffb68f;
        faceTile.tint = 0xd99b78;
        trim.rect(plat.x + 1, deckFrontY, plat.width - 2, 1.3).fill(0xc98453);
        trim.rect(plat.x + 1, deckFrontY + faceH - 3, plat.width - 2, 2).fill(0x291710);
        for (const px of postXs) {
          trim.rect(px + 1, legTopFront + 3, 1.5, legHFront - 4).fill({ color: 0xbe804f, alpha: 0.55 });
        }
      }
      if (zone.zoneType === 'outdoor') {
        trim.rect(plat.x + 2, deckBackY + 1, plat.width - 4, 4).fill({ color: 0xdcf0ff, alpha: 0.88 });
        trim.rect(plat.x + 14, deckBackY + 4, Math.max(0, plat.width * 0.28), 3).fill({ color: 0xcbe4f8, alpha: 0.72 });
        trim.rect(plat.x + plat.width * 0.62, deckBackY + 4, Math.max(0, plat.width * 0.26), 3).fill({ color: 0xcbe4f8, alpha: 0.72 });
      }
      container.addChild(trim);
    } else if (plat.style === 'steel') {
      const faceH = 22;
      const legTopFront = deckFrontY + faceH - 2;
      const legHFront = Math.max(6, plat.zMax - legTopFront);
      const legTopBack = deckBackY + faceH - 2;
      const legHBack = Math.max(6, plat.zMin - legTopBack);

      // Rear & front continuous steel I-beam legs + truss X-bracing (zero gap!)
      body.rect(plat.x + 16, legTopBack, 7, legHBack).fill({ color: 0x18202b, alpha: 0.88 });
      body.rect(plat.x + plat.width - 23, legTopBack, 7, legHBack).fill({ color: 0x18202b, alpha: 0.88 });
      body.rect(plat.x + 10, legTopFront, 9, legHFront).fill(0x2d3a4b).stroke({ color: 0x0f151f, width: 1.5 });
      body.rect(plat.x + plat.width - 19, legTopFront, 9, legHFront).fill(0x2d3a4b).stroke({ color: 0x0f151f, width: 1.5 });
      if (legHFront > 14) {
        body
          .moveTo(plat.x + 19, legTopFront + 2)
          .lineTo(plat.x + plat.width - 19, plat.zMax - 3)
          .stroke({ color: 0x202b39, width: 3, alpha: 0.68 });
        body
          .moveTo(plat.x + plat.width - 19, legTopFront + 2)
          .lineTo(plat.x + 19, plat.zMax - 3)
          .stroke({ color: 0x202b39, width: 3, alpha: 0.68 });
      }

      // Walkable 2.5D steel grate top surface covering EXACTLY [deckBackY .. deckFrontY]
      const topTex = this.tex('prop_platform_steel_top');
      const topTile = new TilingSprite({ texture: topTex, width: plat.width, height: deckDepth });
      topTile.position.set(plat.x, deckBackY);
      topTile.tileScale.set(1, 1);
      container.addChild(topTile);

      // Crisp HD-2D front riveted steel I-beam with hazard stripes starting EXACTLY at deckFrontY
      const faceTex = this.tex('prop_platform_steel_face');
      const faceScale = faceTex.height > 0 ? faceH / faceTex.height : 1;
      const faceTile = new TilingSprite({ texture: faceTex, width: plat.width, height: faceH });
      faceTile.position.set(plat.x, deckFrontY);
      faceTile.tileScale.set(faceScale, faceScale);
      container.addChild(faceTile);

      const trim = new Graphics();
      trim.rect(plat.x, deckBackY, plat.width, deckDepth).stroke({ color: 0x111722, width: 1.5 });
      trim.rect(plat.x, deckFrontY, plat.width, faceH).stroke({ color: 0x0f151f, width: 1.5 });
      if (zone.zoneType === 'outdoor') {
        trim.rect(plat.x + 2, deckBackY + 1, plat.width - 4, 3.5).fill({ color: 0xd9eeff, alpha: 0.85 });
      }
      container.addChild(trim);
    } else {
      // Reinforced concrete support piers topped with aligned 2.5D industrial deck & fascia
      const faceH = 22;
      const legTopFront = deckFrontY + faceH - 2;
      const legHFront = Math.max(8, plat.zMax - legTopFront);
      const legTopBack = deckBackY + faceH - 2;
      const legHBack = Math.max(8, plat.zMin - legTopBack);
      const pillarW = Math.min(28, Math.max(18, Math.round(plat.width * 0.14)));

      body.rect(plat.x + 14, legTopBack, pillarW - 4, legHBack).fill({ color: 0x262d38, alpha: 0.9 });
      body.rect(plat.x + plat.width - 14 - (pillarW - 4), legTopBack, pillarW - 4, legHBack).fill({ color: 0x262d38, alpha: 0.9 });
      body
        .rect(plat.x + pillarW, legTopFront, plat.width - pillarW * 2, Math.min(14, legHFront * 0.35))
        .fill({ color: 0x181e27, alpha: 0.82 });
      body
        .rect(plat.x + 6, legTopFront, pillarW, legHFront)
        .fill(0x3c4552)
        .stroke({ color: 0x141820, width: 2 });
      body
        .rect(plat.x + plat.width - 6 - pillarW, legTopFront, pillarW, legHFront)
        .fill(0x3c4552)
        .stroke({ color: 0x141820, width: 2 });
      body.rect(plat.x + 8, legTopFront + 2, 3, Math.max(0, legHFront - 4)).fill({ color: 0x5c6878, alpha: 0.65 });
      body.rect(plat.x + plat.width - 6 - pillarW + 2, legTopFront + 2, 3, Math.max(0, legHFront - 4)).fill({ color: 0x5c6878, alpha: 0.65 });

      const topTex = this.tex('prop_platform_steel_top');
      const topTile = new TilingSprite({ texture: topTex, width: plat.width, height: deckDepth });
      topTile.position.set(plat.x, deckBackY);
      topTile.tint = 0xd6e0ec;
      container.addChild(topTile);

      const faceTex = this.tex('prop_platform_steel_face');
      const faceScale = faceTex.height > 0 ? faceH / faceTex.height : 1;
      const faceTile = new TilingSprite({ texture: faceTex, width: plat.width, height: faceH });
      faceTile.position.set(plat.x, deckFrontY);
      faceTile.tileScale.set(faceScale, faceScale);
      faceTile.tint = 0xd2dce8;
      container.addChild(faceTile);

      const trim = new Graphics();
      trim.rect(plat.x, deckBackY, plat.width, deckDepth).stroke({ color: 0x141922, width: 1.5 });
      trim.rect(plat.x, deckFrontY, plat.width, faceH).stroke({ color: 0x141922, width: 1.5 });
      if (zone.zoneType === 'outdoor') {
        trim.rect(plat.x + 2, deckBackY + 1, plat.width - 4, 4).fill({ color: 0xdcf0ff, alpha: 0.88 });
      }
      container.addChild(trim);
    }

    return { shadow, body: container };
  }

  private rebuildZoneVisuals(world: GameWorld): void {
    const zone = world.getZone();
    this.builtZoneId = zone.id;
    this.sceneLights = alignPropLights(zone, z => world.getDepthScale(z, zone));

    // Detach persistent roots before clearing depthContainer
    if (this.playerRoot.parent) this.playerRoot.parent.removeChild(this.playerRoot);
    if (this.supplyBeaconRoot.parent) this.supplyBeaconRoot.parent.removeChild(this.supplyBeaconRoot);

    this.relayLayer?.destroy({ children: true });
    this.relayLayer = undefined;
    this.groundContainer.removeChildren();
    this.cover.forEach(clearCover);
    this.coverFeedback.clear();
    this.depthContainer.removeChildren();
    this.lootSprites.clear();
    this.cover.length = 0;
    this.stillLifeEffects.clear();
    this.nightScenery?.destroy();
    this.nightScenery = undefined;
    this.barricadeSprites.clear();

    for (const n of this.monsterNodes.values()) n.root.destroy({ children: true });
    this.monsterNodes.clear();
    for (const d of this.dropNodes.values()) d.root.destroy({ children: true });
    this.dropNodes.clear();

    // 1. Align background vertically so wall/horizon base meets zone.zMin cleanly
    // Seeded cells keep the source biome but get their own zone IDs.
    const first = 'night' in world ? world as FirstNightWorld : undefined;
    const custom = first && sceneArt(first.zones, first.getZone(), () => {
      if (this.nightScenery?.zone === zone) this.builtZoneId = '';
    });
    const whiteLine = first && zone.biome in WHITE_LINE_ZONES;
    const bgTex = custom?.background ?? custom?.fallback ?? this.tex(whiteLine ? 'bg_' + zone.biome : this.bgKeyForZone(zone));
    this.paintedWall?.destroy({ children: true, texture: true, textureSource: false });
    const room = first && roomKey(zone);
    this.paintedWall = room && custom?.background ? new RoomPainting(zone, room, bgTex)
      : custom?.background || custom?.fallback ? undefined
      : (first && tutorialWall(zone, bgTex, this.tex(zone.id === 'fn_tutorial' ? 'bg_base_1f' : 'bg_bunker'), custom?.wall))
        ?? roomWall(zone, bgTex);
    this.bgTiling.visible = !this.paintedWall;
    if (this.paintedWall) this.groundContainer.addChild(this.paintedWall);
    this.bgTiling.texture = bgTex;
    // Cover the entire parallax travel with one painting, preserving aspect.
    const travel = Math.max(0, zone.width - VIEWPORT.WIDTH) * backgroundTravel(zone, !!first);
    this.forestView = !!custom?.forestView;
    const bgScale = Math.max(VIEWPORT.HEIGHT / bgTex.height, (VIEWPORT.WIDTH + travel) / bgTex.width);
    this.bgTiling.tileScale.set(bgScale);
    this.bgTiling.tilePosition.y = zone.zMin - 565 * bgScale;

    // 2. Render bespoke 2.5D Perspective Ground Plane spanning [zone.zMin .. zone.zMax + 14]
    const gTex = custom?.ground ?? this.tex(whiteLine ? 'ground_' + zone.biome : this.groundKeyForZone(zone));
    const groundSpanH = first && zone.id === 'fn_control' ? zone.zMax - zone.zMin + 18
      : Math.max(108, zone.zMax - zone.zMin + 22);
    if (!(this.paintedWall instanceof RoomPainting)) this.drawGround(world, zone, gTex, groundSpanH, !!custom?.ground);
    this.populateZone(world, zone, first);
  }

  private drawGround(world: GameWorld, zone: ZoneDef, gTex: Texture, groundSpanH: number, customGround: boolean) {
    const groundSprite = new TilingSprite({
      texture: gTex,
      width: zone.width,
      height: groundSpanH,
    });
    groundSprite.position.set(0, zone.zMin - 6);
    groundSprite.tileScale.set(groundSpanH / gTex.height * 1.15, groundSpanH / gTex.height);
    this.groundContainer.addChild(groundSprite);

    // 3. Wall-to-floor AO seam + crisp foreground apron below zMax (protects bottom weapon HUD clarity!)
    const trim = new Graphics();
    if (this.forestView) {
      // Carry the snow at the tree line onto the dark edge of ground_forest.
      for (let i = 0; i < 28; i++) {
        trim.rect(0, zone.zMin - 6 + i, zone.width, 1)
          .fill({ color: 0xb9ccdf, alpha: .94 * (1 - i / 28) ** 2 });
      }
    } else if (!customGround || zone.zoneType !== 'outdoor') {
      trim.rect(0, zone.zMin - 10, zone.width, 10).fill({ color: 0x090d16, alpha: 0.48 });
      trim.rect(0, zone.zMin, zone.width, 8).fill({ color: 0x090d16, alpha: 0.28 });
      trim.rect(0, zone.zMin + 8, zone.width, 10).fill({ color: 0x090d16, alpha: 0.12 });
      trim.rect(0, zone.zMin - 2, zone.width, 2).fill({
        color: zone.zoneType === 'outdoor' ? 0xd2e7f7 : 0x7b8b9e,
        alpha: 0.42,
      });
    }

    // Foreground curb + dark subterranean apron below zMax + 12 (leaves clean space for compact weapon HUD)
    const frontEdgeY = zone.zMax + 12;
    trim.rect(0, frontEdgeY - 3, zone.width, 3).fill({
      color: zone.zoneType === 'outdoor' ? 0xa9c3d9 : 0x526072,
      alpha: 0.48,
    });
    trim.rect(0, frontEdgeY, zone.width, Math.max(0, VIEWPORT.HEIGHT - frontEdgeY + 20)).fill({
      color: 0x070a11,
      alpha: this.paintedWall && zone.id === 'fn_control' ? 0.45 : 0.86,
    });

    // Left & right zone edge boundary strips
    trim.rect(0, world.cameraTop, 12, VIEWPORT.HEIGHT - world.cameraTop).fill({ color: 0x0b1019, alpha: 0.85 });
    trim.rect(zone.width - 12, world.cameraTop, 12, VIEWPORT.HEIGHT - world.cameraTop).fill({ color: 0x0b1019, alpha: 0.85 });
    if (zone.id === RELAY_TOWER.id || zone.id === 'base_roof') {
      this.relayLayer = this.groundContainer.addChild(relayHardware(zone));
    }
    this.groundContainer.addChild(trim);
  }

  private populateZone(world: GameWorld, zone: ZoneDef, first?: FirstNightWorld) {
    // 4. 2.5D Elevated Platforms (ground shadows in groundContainer, prisms in depthContainer)
    for (const plat of zone.platforms) {
      const { shadow, body } = this.drawPlatformPrism(zone, plat);
      this.groundContainer.addChild(shadow);
      body.zIndex = plat.zMax;
      this.depthContainer.addChild(body);
      this.cover.push({ node: body, left: plat.x, right: plat.x + plat.width,
        top: plat.zMin - plat.height, bottom: plat.zMax });
    }

    // 5. Exits & Doors
    if (first) {
      this.nightScenery = new NightScenery(first.getZone(), {
        ground: this.groundContainer, depth: this.depthContainer, foreground: this.foregroundContainer, cover: this.cover,
        lights: this.sceneLights, effects: this.stillLifeEffects,
        tex: key => this.tex(key), scale: z => world.getDepthScale(z, zone),
        order: (x,z,alt) => this.computeEntityZIndex(zone,x,z,alt,-1),
        zoneById: id => first.getZone(id),
      });
    }
    for (const ex of zone.exits) {
      if (this.nightScenery?.handlesExit(ex)) continue;
      const ez = ex.z ?? zone.zMin + 12;
      const eAlt = ex.alt ?? 0;
      const dScale = world.getDepthScale(ez, zone);
      if (ex.kind === 'door') {
        if (!this.paintedWall) {
          const door = new Sprite(this.tex('prop_doorway_door'));
          door.anchor.set(0.5, PROP_ANCHOR_Y.prop_doorway_door);
          door.position.set(ex.x, ez - eAlt);
          door.scale.set(doorScale * dScale);
          door.zIndex = ez - 4;
          this.depthContainer.addChild(door);
        }

        if (ex.barricadeMaxHp) {
          const bar = doorBoards(this.paintedWall ? 142 : 90 * dScale);
          bar.position.set(ex.x, this.paintedWall ? zone.zMin - 6 : ez - eAlt);
          bar.zIndex = this.paintedWall ? zone.zMin - 1 : ez - 2;
          this.depthContainer.addChild(bar);
          this.barricadeSprites.set(ex.id, bar);
        }
      } else if (ex.kind === 'hatch') {
        const g = new Graphics();
        g.roundRect(ex.x - 44, ez - 10, 88, 22, 4).fill(0x3a4859).stroke({ color: 0x121822, width: 2 });
        g.rect(ex.x - 32, ez - 5, 64, 7).fill(0xe6323e);
        this.groundContainer.addChild(g);
      } else if (ex.kind === 'edge') {
        // Directional signpost anchored along the back lane edge so it never blocks players!
        const sz = zone.zMin + 14;
        const sign = new Graphics();
        sign.ellipse(ex.x, sz + 2, 14, 4).fill({ color: 0x05080f, alpha: 0.4 });
        sign.rect(ex.x - 3, sz - 66, 6, 66).fill(0x333840);
        sign.rect(ex.x - 2, sz - 55, 2, 55).fill(0x787979);
        sign.roundRect(ex.x - 28, sz - 72, 56, 22, 3).fill(0x353d40).stroke({ color: 0x10181c, width: 2 });
        sign.rect(ex.x - 26, sz - 73, 52, 3).fill(0xc8d9e3);
        const direction = ex.x < zone.width / 2 ? -1 : 1;
        for (const offset of [-10, 4]) {
          const x = ex.x + direction * offset;
          sign.moveTo(x, sz - 67).lineTo(x + 7 * direction, sz - 61).lineTo(x, sz - 55)
            .stroke({ color: 0xffcc77, width: 4 });
        }
        sign.zIndex = sz;
        this.depthContainer.addChild(sign);
      }
    }

    // 6. Static Props (with pixel-flush ground shadow + depth scale + Z-sort!)
    const propBoxes = coverForZone(zone);
    for (const [index, pr] of zone.props.entries()) {
      const pz = propFootZ(zone, pr);
      const pAlt = pr.alt ?? 0;
      const dScale = world.getDepthScale(pz, zone);
      const texKey = `prop_${pr.type}`;
      const wrap = new Container();
      wrap.position.set(pr.x, pz);
      wrap.zIndex = this.computeEntityZIndex(zone, pr.x, pz, pAlt, 0);

      const sh = new Graphics();
      const furniture = roomKey(zone) && (pr.type === 'table' || pr.type === 'bed' || pr.type === 'hospital_bed');
      if (furniture) {
        // Front legs measured from the opaque feet in each source texture.
        const feet = pr.type === 'table' ? [-.42, .42] : pr.type === 'bed' ? [-.45, .45] : [-.37, .34];
        const width = pr.width * dScale;
        sh.ellipse(0, -pAlt - 1, width * .49, width * .047).fill({ color: 0x120a09, alpha: .28 });
        for (const x of feet) {
          sh.ellipse(x * width, -pAlt, width * .083, 3.2).fill({ color: 0x080607, alpha: .32 });
          sh.ellipse(x * width, -pAlt, width * .049, 1.5).fill({ color: 0x080607, alpha: .58 });
        }
      } else if (pr.type !== 'stairs') sh.ellipse(0, -pAlt + 1, Math.max(14, pr.width * 0.34 * dScale), Math.max(4, pr.width * 0.09 * dScale)).fill({
        color: 0x05080f,
        alpha: 0.38,
      });

      const sp = new Sprite(this.tex(texKey));
      sp.anchor.set(0.5, PROP_ANCHOR_Y[texKey] ?? 0.9);
      sp.position.set(0, -pAlt);
      sp.width = pr.width * dScale;
      sp.height = pr.height * dScale;
      if (pr.flip) sp.scale.x = -Math.abs(sp.scale.x);
      if (pr.type === 'stairs') drawStairFrame(sh, sp);

      wrap.addChild(sh, sp);
      if (pr.type === 'scavenge_crate') {
        // Braced cover uses the crate texture but cannot be looted.
        const braces = wrap.addChild(new Container());
        braces.position.set(-sp.width * 0.06, -pAlt - sp.height * 0.43);
        for (const tilt of [-0.45, 0.45]) {
          const plank = braces.addChild(new Graphics());
          plank.rotation = tilt;
          const half = sp.width * 0.35;
          plank.rect(-half, -4, half * 2, 9).fill(0x251e1c);
          plank.rect(-half, -3, half * 2, 6).fill(0x93643e);
          plank.rect(-half, -3, half * 2, 1).fill(0xe4b579);
          for (const x of [4 - half, half - 4]) plank.circle(x, 0, 1.5).fill(0x262a31);
        }
      }
      const box = propBoxes.find(b => b.propIndex === index);
      if (box?.maxHp) this.coverFeedback.bind(box.id, wrap, sp, box.maxHp);
      if (pr.type === 'campfire') this.stillLifeEffects.attach('campfire', sp);
      this.depthContainer.addChild(wrap);
      // The solid furniture is against the back wall. There is no rear lane,
      // and the broad cutout otherwise erases the nearest leg from the side.
      if (!furniture) this.cover.push({ node: wrap, left: pr.x - sp.width / 2, right: pr.x + sp.width / 2,
        top: pz - pAlt - sp.height * (pr.type === 'stairs' ? stairAnchor : 1), bottom: pz - pAlt });
    }

    // 7. Interactive Base Stations (depth-sorted + flush anchored!)
    for (const st of zone.stations) {
      const sz = st.z ?? zone.zMin + 14;
      const sAlt = st.alt ?? 0;
      const dScale = world.getDepthScale(sz, zone);
      const texKey = `prop_${st.prop}`;
      const [width, height] = stationSize[st.prop];
      const w = width * dScale;
      const h = height * dScale;

      const wrap = new Container();
      wrap.position.set(st.x, sz);
      wrap.zIndex = this.computeEntityZIndex(zone, st.x, sz, sAlt, 0.2);

      const sh = new Graphics();
      sh.ellipse(0, -sAlt + 1, w * 0.44, 7 * dScale).fill({ color: 0x05080f, alpha: 0.42 });

      const sp = new Sprite(this.tex(texKey));
      sp.anchor.set(0.5, PROP_ANCHOR_Y[texKey] ?? 0.85);
      sp.position.set(0, -sAlt);
      sp.width = w;
      sp.height = h;

      wrap.addChild(sh, sp);
      this.depthContainer.addChild(wrap);
      this.cover.push({ node: wrap, left: st.x - w / 2, right: st.x + w / 2, top: sz - sAlt - h, bottom: sz - sAlt });
    }

    // 8. Loot Nodes (Crates, Safes, Loose Floorboards, Lore Terminals — pixel-flush on ground/platforms!)
    for (const node of zone.lootNodes) {
      const nz = node.z ?? zone.floorY;
      const nAlt = node.alt ?? 0;
      const dScale = world.getDepthScale(nz, zone);
      const [asset, w, h] = lootSize[node.kind];
      const key = `prop_${asset}`;

      const sp = new Sprite(this.tex(key));
      sp.anchor.set(0.5, PROP_ANCHOR_Y[key] ?? 0.9);
      sp.width = w * dScale;
      sp.height = h * dScale;

      if (node.kind === 'floorboard') {
        sp.position.set(node.x, nz - nAlt + 4);
        if (nAlt > 0) {
          sp.zIndex = this.computeEntityZIndex(zone, node.x, nz, nAlt, 0);
          this.depthContainer.addChild(sp);
        } else this.groundContainer.addChild(sp);
      } else {
        const wrap = new Container();
        wrap.position.set(node.x, nz);
        wrap.zIndex = this.computeEntityZIndex(zone, node.x, nz, nAlt, 0.5);

        const sh = new Graphics();
        sh.ellipse(0, -nAlt + 1, w * 0.38 * dScale, 5.5 * dScale).fill({ color: 0x05080f, alpha: 0.42 });
        sp.position.set(0, -nAlt);

        wrap.addChild(sh, sp);
        if (node.kind === 'lore') this.stillLifeEffects.attach('lore_note', sp);
        this.depthContainer.addChild(wrap);
        this.cover.push({ node: wrap, left: node.x - sp.width / 2, right: node.x + sp.width / 2,
          top: nz - nAlt - sp.height, bottom: nz - nAlt });
      }
      this.lootSprites.set(node.id, sp);
    }

    // Re-attach persistent entity roots into depthContainer
    // Only worlds with hard foreground need the progress ring above it.
    // Both parents inherit the same camera; the player adds its foot offset.
    this.reloadRing.clear();
    if (this.foregroundContainer.children.length) this.floatingTextContainer.addChildAt(this.reloadRing, 0);
    else if (this.reloadRing.parent !== this.playerRoot) {
      this.playerRoot.addChild(this.reloadRing);
      this.reloadRing.position.set(0, 0);
    }
    this.depthContainer.addChild(this.playerRoot);
    this.depthContainer.addChild(this.supplyBeaconRoot);
    this.stillLifeEffects.attach('supply_beacon', this.supplyBeaconSprite);
  }

  consumeEvents(events: GameEvent[]): void {
    for (const ev of events) {
      const p = ev.payload ?? {};
      if (ev.type === 'cover_hit') this.coverFeedback.hit(p);
      if (ev.type === 'shake') {
        const intensity = Number(p.intensity ?? 4);
        const dur = Number(p.duration ?? 0.14);
        if (intensity >= this.shakeIntensity || this.shakeTimer <= 0) {
          this.shakeIntensity = intensity;
          this.shakeDuration = dur;
          this.shakeTimer = dur;
        }
      } else if (ev.type === 'bullet_trace') {
        this.traces.push({ x: Number(p.x), y: Number(p.y), tx: Number(p.tx), ty: Number(p.ty), age: 0 });
      } else if (ev.type === 'muzzle_flash') {
        const x = Number(p.x ?? 0);
        const y = Number(p.y ?? 0);
        this.transientLights.push({ x, y, radius: 145, color: 'rgba(255, 224, 130, 0.95)', life: 0.08, maxLife: 0.08 });
        this.particles.push({
          kind: 'muzzle', x, y, angle: Number(p.angle ?? 0),
          life: 0.105, maxLife: 0.105, size: 42, color: 0xffb347,
          alpha: 1, vx: 0, vy: 0, gravity: 0,
        });
        for (let i = 0; i < 6; i++) {
          const ang = Number(p.angle ?? 0) + (Math.random() - 0.5) * 0.6;
          const spd = 110 + Math.random() * 140;
          this.particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.12,
            maxLife: 0.12,
            size: 3.5,
            color: 0xffe484,
            alpha: 1,
            gravity: 0,
            kind: 'spark',
          });
        }
      } else if (ev.type === 'shell_casing') {
        const facing = Number(p.facing ?? 1);
        this.particles.push({
          x: Number(p.x ?? 0),
          y: Number(p.y ?? 0),
          z: Number(p.z ?? 580),
          vx: -facing * (55 + Math.random() * 45),
          vy: -115 - Math.random() * 55,
          life: 0.65,
          maxLife: 0.65,
          size: 3,
          color: 0xf0c254,
          alpha: 1,
          gravity: 540,
          kind: 'casing',
        });
      } else if (ev.type === 'hit_spark') {
        const x = Number(p.x ?? 0);
        const y = Number(p.y ?? 0);
        const color = Number(p.color ?? 0xffd166);
        for (let i = 0; i < 10; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 80 + Math.random() * 170;
          this.particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 40,
            life: 0.25 + Math.random() * 0.15,
            maxLife: 0.4,
            size: 2.5 + Math.random() * 2,
            color,
            alpha: 1,
            gravity: 420,
            kind: 'spark',
          });
        }
      } else if (ev.type === 'slash') {
        this.particles.push({
          x: Number(p.x ?? 0),
          y: Number(p.y ?? 0),
          vx: 0,
          vy: 0,
          life: 0.24,
          maxLife: 0.24,
          size: 56,
          color: p.weaponId === 'axe' ? 0x7de8ff : 0xf0b260,
          alpha: 0.9,
          gravity: 0,
          kind: 'slash',
          facing: Number(p.facing ?? 1),
        });
      } else if (ev.type === 'explosion') {
        const x = Number(p.x ?? 0);
        const y = Number(p.y ?? 0);
        const radius = Number(p.radius ?? 140);
        this.transientLights.push({ x, y, radius: radius * 2.1, color: 'rgba(255, 165, 65, 1)', life: 0.35, maxLife: 0.35 });
        this.particles.push({
          x,
          y,
          z: Number(p.z ?? y),
          vx: 0,
          vy: 0,
          life: 0.35,
          maxLife: 0.35,
          size: radius,
          color: 0xff9238,
          alpha: 0.95,
          gravity: 0,
          kind: 'explosion',
        });
        for (let i = 0; i < 24; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 90 + Math.random() * 260;
          this.particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 90,
            life: 0.4 + Math.random() * 0.3,
            maxLife: 0.7,
            size: 3 + Math.random() * 4,
            color: i % 2 === 0 ? 0xffb347 : 0xff5a36,
            alpha: 1,
            gravity: 520,
            kind: 'spark',
          });
        }
      } else if (ev.type === 'damage_number') {
        const isHeal = Boolean(p.heal);
        const isPlayerHit = Boolean(p.playerHit);
        const isCrit = Boolean(p.crit);
        const val = Number(p.value ?? 0);
        const text = isHeal ? `+${val}` : isPlayerHit ? `-${val}` : `${val}`;
        const fill = isHeal ? 0x5ef29b : isPlayerHit ? 0xff5252 : isCrit ? 0x7de8ff : 0xffe482;
        this.spawnFloatingText(Number(p.x ?? 0), Number(p.y ?? 0), text, fill, isCrit ? 19 : 15);
      } else if (ev.type === 'pickup') {
        this.spawnFloatingText(Number(p.x ?? 0), Number(p.y ?? 0) - 18, String(p.text ?? ''), 0x72f0ff, 12);
      } else if (ev.type === 'level_up') {
        this.spawnFloatingText(
          this.playerRoot.x,
          this.playerRoot.y - 118,
          `LEVEL UP! Lv.${p.level}`,
          0xffe670,
          20,
        );
      }
    }
  }

  private spawnFloatingText(x: number, y: number, label: string, color: number, fontSize: number): void {
    const node = new Text({
      text: label,
      style: new TextStyle({
        fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
        fontSize,
        fontWeight: 'bold',
        fill: color,
        stroke: { color: 0x0b1019, width: 3 },
      }),
    });
    node.anchor.set(0.5);
    node.position.set(x, y);
    this.floatingTextContainer.addChild(node);
    this.floatingTexts.push({ x, y, vy: -48, life: 0.9, maxLife: 0.9, node });
  }

  render(world: GameWorld, dt: number): void {
    this.animClock += dt;
    const zone = world.getZone();
    if (this.builtZoneId !== zone.id || (this.nightScenery && this.nightScenery.zone !== zone)) {
      this.rebuildZoneVisuals(world);
    }
    this.nightScenery?.update((world as FirstNightWorld).night, this.animClock, dt);
    if (this.paintedWall instanceof RoomPainting) this.paintedWall.drift(this.animClock);

    // Camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const mag = this.shakeIntensity * (this.shakeTimer / this.shakeDuration);
      shakeX = (Math.random() * 2 - 1) * mag;
      shakeY = (Math.random() * 2 - 1) * mag;
    }

    const zoom = world.cameraZoom;
    // Keep the pointer and the firing ray fixed during recoil. Clamp shake
    // at the level edges so every world layer covers the same viewport.
    const fixedRoom = this.nightScenery && roomKey(zone);
    const shakeScale = world.player.aiming || fixedRoom ? 0 : 1 / zoom;
    const camX = Math.max(0, Math.min(zone.width - world.viewWidth, world.cameraX - shakeX * shakeScale));
    const camY = Math.max(world.cameraTop, Math.min(VIEWPORT.HEIGHT - world.viewHeight, world.cameraY - shakeY * shakeScale));
    this.worldContainer.scale.set(zoom);
    this.worldContainer.position.set(-camX * zoom, -camY * zoom);
    this.bgContainer.scale.set(zoom);
    const tower = zone.id === RELAY_TOWER.id;
    this.bgContainer.position.set(0, tower ? 0 : -camY * zoom);
    this.glowContainer.scale.set(zoom);
    this.glowContainer.position.set(0, -camY * zoom);

    // First Night interiors share world coordinates with their doors and props.
    const parallaxRatio = backgroundTravel(zone, !!this.nightScenery);
    if (tower) {
      // Pan a single painting from the valley to the aurora. Leave a pixel
      // of bleed at each edge so linear sampling never wraps the panorama.
      const bg = this.bgTiling.texture;
      const scale = Math.max(1, (world.viewWidth + 4) / bg.width, (world.viewHeight + 4) / bg.height);
      const ascent = Math.min(1, Math.max(0, (VIEWPORT.HEIGHT - world.viewHeight - camY) / 632));
      this.bgTiling.tileScale.set(scale);
      this.bgTiling.tilePosition.set(
        -2 - (bg.width * scale - world.viewWidth - 4) * camX / (zone.width - world.viewWidth),
        -2 - (bg.height * scale - world.viewHeight - 4) * (1 - ascent));
    } else if (this.forestView && this.nightScenery) {
      const frame = forestFraming(this.nightScenery.zone, world.viewWidth, this.bgTiling.texture.width);
      this.bgTiling.tileScale.set(frame.scale);
      this.bgTiling.tilePosition.set(-camX * parallaxRatio - frame.inset, frame.top);
    } else this.bgTiling.tilePosition.x = -camX * parallaxRatio;

    // Atmospheric Day/Dusk/Night Sky Grade
    this.skyOverlay.clear();
    if (zone.zoneType === 'outdoor') {
      const night = world.getNightFactor();
      const dusk = world.getDuskFactor();
      if (dusk > 0.02) {
        this.skyOverlay.rect(0, 0, VIEWPORT.WIDTH, VIEWPORT.HEIGHT).fill({
          color: 0xc95a38,
          alpha: dusk * 0.2,
        });
      }
      if (night > 0.05) {
        this.skyOverlay.rect(0, 0, VIEWPORT.WIDTH, VIEWPORT.HEIGHT).fill({
          color: 0x081126,
          alpha: night * 0.45,
        });
        for (let i = 0; i < 36; i++) {
          const sx = (i * 197 + 53) % VIEWPORT.WIDTH;
          const sy = (i * 89 + 17) % 210;
          const tw = 0.45 + 0.55 * Math.sin(this.animClock * 2.5 + i * 1.7);
          this.skyOverlay.rect(sx, sy, 2, 2).fill({ color: 0xe6f2ff, alpha: night * tw * 0.85 });
        }
      }
    }

    // Sync Loot & Barricade visual states
    const rt = world.getRuntime();
    for (const node of zone.lootNodes) {
      const sp = this.lootSprites.get(node.id);
      if (!sp) continue;
      const looted = Boolean(rt.lootedNodes[node.id]);
      if (node.kind === 'safe') {
        const curW = sp.width;
        const curH = sp.height;
        const nextKey = looted ? 'prop_safe_open' : 'prop_safe_locked';
        const nextTex = this.tex(nextKey);
        if (sp.texture !== nextTex) {
          sp.texture = nextTex;
          sp.anchor.set(0.5, PROP_ANCHOR_Y[nextKey] ?? 0.984);
          sp.width = curW;
          sp.height = curH;
        }
      } else if (node.kind === 'floorboard') {
        const curW = sp.width;
        const curH = sp.height;
        const nextKey = looted ? 'prop_floorboard_pried' : 'prop_floorboard_loose';
        const nextTex = this.tex(nextKey);
        if (sp.texture !== nextTex) {
          sp.texture = nextTex;
          sp.anchor.set(0.5, PROP_ANCHOR_Y[nextKey] ?? 0.93);
          sp.width = curW;
          sp.height = curH;
        }
      } else if (node.kind !== 'lore') {
        sp.alpha = looted ? 0.38 : 1;
      }
    }
    for (const ex of zone.exits) {
      const bar = this.barricadeSprites.get(ex.id);
      if (!bar) continue;
      const hp = rt.barricadeHp[ex.id] ?? 0;
      bar.visible = hp > 0;
    }

    // Supply Drop Beacon (2.5D depth-sorted!)
    if (world.supplyDrop.active && !world.supplyDrop.looted && world.supplyDrop.zoneId === zone.id) {
      const dScale = world.getDepthScale(world.supplyDrop.z, zone);
      this.supplyBeaconRoot.visible = true;
      this.supplyBeaconRoot.position.set(world.supplyDrop.x, world.supplyDrop.z);
      this.supplyBeaconRoot.zIndex = world.supplyDrop.z + 0.6;
      this.supplyBeaconSprite.width = beaconSize[0] * dScale;
      this.supplyBeaconSprite.height = beaconSize[1] * dScale;
      this.supplyBeaconGlow.clear();
      const pulse = 0.25 + 0.2 * Math.sin(this.animClock * 6);
      this.supplyBeaconGlow
        .ellipse(0, 2, 26 * dScale, 8 * dScale)
        .fill({ color: 0x3ef0b4, alpha: pulse * 0.55 });
      this.supplyBeaconGlow
        .rect(-15 * dScale, -world.supplyDrop.z, 30 * dScale, world.supplyDrop.z)
        .fill({ color: 0x3ef0b4, alpha: pulse * 0.32 });
    } else {
      this.supplyBeaconRoot.visible = false;
    }
    this.stillLifeEffects.update(this.animClock);

    // Render Player (Frostleaf)
    this.renderPlayer(world);
    const actor = world.player;
    for (const box of this.cover) {
      updateCover(box, this.coverTexture, actor.x, actor.y, this.playerRoot.zIndex);
    }

    // Render Monsters & Monster UI (2.5D depth-sorted!)
    this.renderMonsters(world);

    // Render Drops (2.5D depth-sorted!)
    this.renderDrops(world);

    // Render Projectiles, Particles, Breach Warnings & Floating Texts
    this.renderWorldFx(world, dt);
    this.renderWeather(zone, dt);

    // Render Dynamic Lighting & Glow!
    this.renderLighting(world, camX, camY, dt);

    // Render Crosshair, World Interact Prompt & Zone Fade Curtain
    this.renderScreenOverlay(world, camX, camY);

    // Both game entries share this renderer. Register only after the scene
    // is populated, and never read pixels during the regular frame loop.
    if (this.coverScene?.world !== world || this.coverScene.zone !== zone || this.coverScene.player !== actor) {
      this.coverScene = { world, zone, player: actor };
      bindSaveCover(world, () => this.extractSaveCover(world));
    }
  }

  private extractSaveCover(world: GameWorld) {
    const scene = this.coverScene, p = world.player;
    if (!scene || scene.world !== world || scene.player !== p || scene.zone !== world.getZone() ||
        this.builtZoneId !== world.currentZoneId || p.dead || !this.playerRoot.visible || !this.playerSprite.visible ||
        [this.playerSprite.texture, this.bgTiling.texture].some(t => t === Texture.WHITE || t === Texture.EMPTY || t.destroyed) ||
        this.app.stage.destroyed || !this.app.renderer?.extract) return;

    // An autosave can run one simulation step before render(). Use the last
    // rendered pose and camera (including shake), but never a distant spawn.
    const x = this.playerRoot.x, y = this.playerRoot.y + this.playerSprite.y;
    if (Math.abs(x - p.x) > 24 || Math.abs(y - p.y) > 40) return;
    const layer = this.worldContainer;
    const centerY = y + (0.5 - this.playerSprite.anchor.y) * this.playerSprite.height;
    const crop = saveCoverFrame(layer.x + x * layer.scale.x,
      layer.y + centerY * layer.scale.y, VIEWPORT.WIDTH, VIEWPORT.HEIGHT);
    if (!crop) return;

    // Pixi re-renders the crop to a temporary texture, including the backdrop
    // and lights. The WebGL back buffer may already be empty while paused.
    const hidden = [this.screenOverlay, this.floatingTextContainer, this.reloadRing].filter(node => node.visible);
    try {
      for (const node of hidden) node.visible = false;
      return this.app.renderer.extract.canvas({
        target: this.app.stage, frame: new Rectangle(crop.x, crop.y, crop.width, crop.height),
        resolution: 0.5, clearColor: 0x0b101b,
      });
    } finally {
      for (const node of hidden) node.visible = true;
    }
  }

  private setPlayerMask(next: Graphics | null) {
    const current = this.playerSprite.mask ?? null;
    if (current === next) return;
    if (current instanceof Graphics) current.visible = false;
    if (next) next.visible = true;
    this.playerSprite.mask = next;
  }

  private renderPlayer(world: GameWorld): void {
    const p = world.player;
    const zone = world.getZone();
    const w = world.getEquippedWeapon();

    const first = 'night' in world ? world as FirstNightWorld : undefined;
    const pit = first?.fallPit;
    this.reloadRing.clear();
    this.knuckles.visible = false;
    this.heldGrenade.visible = false;
    this.playerRoot.visible = !(pit && p.dead);
    if (!this.playerRoot.visible) {
      this.setPlayerMask(null);
      return;
    }

    const dScale = world.getDepthScale(p.z, zone);
    const skin = world.getActiveSkin(); // 'base' (#04 sleeveless) or 'coat' (#02 red-black jacket)

    const grips = first && equippedGear(first) === 'grenade' ? grenadeGrips[skin] : undefined;
    let grip: Grip | undefined;
    // Combat interrupts the short field actions on either skin.
    let texKey = `fl_${skin}_idle_0`;
    let deathFrame = -1;
    let punch = false;
    // Emptying the last grenade restores bare hands before the throw finishes.
    const melee = p.meleeAnimTimer > 0 && !(world.isUnarmed() && p.actionPose?.kind === 'throw');
    this.playerRoot.position.set(p.x, p.z);
    this.playerRoot.zIndex = this.computeEntityZIndex(zone, p.x, p.z, p.alt, 1);
    if (pit && first) {
      this.playerShadow.clear();
      const fall = pitProjection(pit, p.x, p.z, first.fallDepth, !!first.getZone().tutorial);
      const { left, right, rim, bottom } = fall;
      this.pitMask.clear().rect(-128, -192, 256, 192 + rim);
      if (bottom > rim) this.pitMask.rect(left, rim, right - left, bottom - rim);
      this.pitMask.fill(0xffffff);
      this.setPlayerMask(this.pitMask);
      const scale = dScale * PLAYER_SPRITE_SCALE * fall.scale;
      this.playerSprite.texture = this.tex(`fl_${skin}_jump_${p.vAlt < -130 ? 3 : 2}`);
      this.playerSprite.position.set(fall.dx, fall.dy);
      this.playerSprite.scale.set(p.facing * scale, scale);
      this.playerSprite.alpha = fall.alpha;
      this.playerSprite.tint = 0xffffff;
      return;
    }
    if (p.dead) {
      const elapsed = Math.max(0, CONFIG.RESPAWN_DELAY - p.respawnTimer);
      deathFrame = Math.min(5, Math.floor((elapsed / 0.78) * 6));
      texKey = `fl_${skin}_death_${deathFrame}`;
    } else if (melee && world.isUnarmed()) {
      // Reuse the bent forearm and forward reach, skipping the overhand throw.
      const t = 1 - p.meleeAnimTimer / p.meleeAnimDuration;
      punch = t >= PUNCH_CONTACT && t < 0.62;
      texKey = `fl_${skin}_throw_${punch ? 2 : 1}`;
    } else if (p.hurtFlashTimer > 0) {
      const prog = Math.max(0, Math.min(0.999, 1 - p.hurtFlashTimer / 0.32));
      const f = Math.min(3, Math.floor(prog * 4));
      texKey = `fl_${skin}_hurt_${f}`;
    } else if (melee) {
      const prog = Math.max(0, Math.min(0.999, 1 - p.meleeAnimTimer / p.meleeAnimDuration));
      const f = Math.min(5, Math.floor(prog * 6));
      const meleeAct = w.id === 'crowbar' ? 'crowbar' : 'axe';
      texKey = `fl_${skin}_${meleeAct}_${f}`;
    } else if (p.reloading && w.type === 'ranged') {
      const gun = w.id === 'mp5' ? 'mp5' : 'pistol';
      const prog = Math.max(0, Math.min(0.999, p.reloadTimer / Math.max(0.05, p.reloadDuration)));
      const f = Math.min(5, Math.floor(prog * 6));
      texKey = `fl_${skin}_reload_${gun}_${f}`;
    } else if (p.actionPose) {
      const { kind, remaining, duration } = p.actionPose;
      const progress = Math.max(0, Math.min(0.999, 1 - remaining / duration));
      texKey = `fl_${skin}_${kind}_${Math.floor(progress * FROSTLEAF_V2_ACTIONS[kind])}`;
    } else if (!p.onGround) {
      let jf = 1;
      if (p.vAlt > 320) jf = 0;
      else if (p.vAlt > 130) jf = 1;
      else if (p.vAlt > -130) jf = 2;
      else jf = 3;
      texKey = `fl_${skin}_jump_${jf}`;
      grip = grips?.jump[jf];
    } else if (grips && p.aiming && p.locomotion === 'IDLE') {
      texKey = `fl_${skin}_throw_1`;
      grip = grips.ready[0];
    } else if (!grips && p.aiming && w.type === 'ranged') {
      const gun = w.id === 'mp5' ? 'mp5' : 'pistol';
      if (Math.hypot(p.vx, p.vz) > 8) {
        const f = Math.floor(this.animClock * 9.5) % 8;
        texKey = `fl_${skin}_aim_walk_${gun}_${f}`;
      } else {
        // Responsive recoil frame right after shot, subtle breathing otherwise
        let af = Math.floor(this.animClock * 3.2) % 2;
        if (p.recoilWeapon === w.id && w.cooldown > 0) {
          if (p.attackCooldown > w.cooldown * 0.52) af = 2;
          else if (p.attackCooldown > w.cooldown * 0.24) af = 3;
        }
        texKey = `fl_${skin}_aim_${gun}_${af}`;
      }
    } else if (p.locomotion === 'RUN') {
      const f = Math.floor(this.animClock * 13) % 8;
      texKey = `fl_${skin}_run_${f}`;
      grip = grips?.run[f];
    } else if (p.locomotion === 'WALK') {
      const f = Math.floor(this.animClock * 10) % 8;
      texKey = `fl_${skin}_walk_${f}`;
      grip = grips?.walk[f];
    } else {
      const f = Math.floor(this.animClock * 4.5) % 4;
      texKey = `fl_${skin}_idle_${f}`;
      grip = grips?.idle[f];
    }

    this.playerSprite.texture = this.tex(texKey);
    this.playerSprite.position.set(0, -p.alt);
    this.playerSprite.scale.set(p.facing * dScale * PLAYER_SPRITE_SCALE, dScale * PLAYER_SPRITE_SCALE);
    if (p.dead) {
      const elapsed = Math.max(0, CONFIG.RESPAWN_DELAY - p.respawnTimer);
      this.playerSprite.tint = elapsed < 0.16 ? 0xff8a8a : 0xe4e8f0;
      this.playerSprite.alpha = p.respawnTimer < 0.25 ? Math.max(0.15, p.respawnTimer / 0.25) : 1;
    } else {
      this.playerSprite.tint = p.hurtFlashTimer > (punch ? 0 : 0.18) ? 0xff8a8a : 0xffffff;
      this.playerSprite.alpha = p.invulnTimer > 0 && Math.floor(this.animClock * 20) % 2 === 0 ? 0.65 : 1;
    }

    const fist = punch && this.textures.get('punch_round');
    this.setPlayerMask(fist ? this.punchMasks[skin] : null);
    if (fist) {
      const clip = this.punchMasks[skin];
      clip.position.copyFrom(this.playerSprite.position);
      clip.scale.copyFrom(this.playerSprite.scale);
      const hand = this.knuckles;
      hand.texture = fist;
      // Anchor the opaque rim at reach and the wrist opening at the sleeve.
      hand.anchor.set(78 / 80, 34 / 64);
      hand.position.set(p.facing * 38 * dScale, -p.alt - (skin === 'coat' ? 56.8 : 57.2) * dScale);
      const scale = 10 * dScale / fist.width;
      hand.scale.set(p.facing * scale, scale);
      hand.tint = this.playerSprite.tint;
      hand.alpha = this.playerSprite.alpha;
      hand.visible = true;
    }

    const grenade = grip && this.textures.get('item_grenade');
    if (grip && grenade) holdGrenade(this.heldGrenade, grenade, this.playerSprite, grip);

    // Ground/platform contact shadow (widens cleanly when downed on snow, stays anchored below jumps!)
    this.playerShadow.clear();
    const supportAlt = world.getSupportHeight(p.x, p.z, p.alt, zone);
    const heightAboveSupport = Math.max(0, p.alt - supportAlt);
    const shadowScale = Math.max(0.38, 1 - heightAboveSupport / 240) * dScale;
    const shadowW = deathFrame >= 4 ? 32 : 22;
    this.playerShadow
      .ellipse(0, -supportAlt + 1, shadowW * shadowScale, 6.5 * shadowScale)
      .fill({ color: 0x05080f, alpha: 0.48 * Math.max(0.45, 1 - heightAboveSupport / 260) });

    // Overhead Reload Progress Ring (Scheme III: stark white ring on charcoal track, with safe moveTo!)
    if (p.reloading && !p.dead) {
      if (this.reloadRing.parent === this.floatingTextContainer) this.reloadRing.position.set(p.x, p.z);
      const prog = Math.min(1, p.reloadTimer / p.reloadDuration);
      const rx = 0;
      const ry = -p.alt - 108 * dScale;
      const rad = 11;
      const startA = -Math.PI / 2;
      const endA = startA + prog * Math.PI * 2;
      this.reloadRing.circle(rx, ry, rad).stroke({ color: 0x161920, width: 4 });
      this.reloadRing
        .moveTo(rx + Math.cos(startA) * rad, ry + Math.sin(startA) * rad)
        .arc(rx, ry, rad, startA, endA)
        .stroke({ color: 0xf8fbff, width: 3.2 });
    }
  }

  private renderMonsters(world: GameWorld): void {
    const zone = world.getZone();
    const rt = world.getRuntime();
    const activeIds = new Set<string>();

    for (const m of rt.monsters) {
      activeIds.add(m.uid);
      let node = this.monsterNodes.get(m.uid);
      if (!node) {
        const root = new Container();
        const shadow = new Graphics();
        const sprite = new Sprite(this.tex(this.pickMonsterTexKey(m)));
        sprite.anchor.set(0.5, (m.kind === 'wisp' ? 210 : 242) / 256);
        const hpBar = new Graphics();
        const badge = new Text({
          text: '',
          style: new TextStyle({
            fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
            fontSize: 11,
            fontWeight: 'bold',
            fill: 0x62f0ff,
            stroke: { color: 0x0a111c, width: 3 },
          }),
        });
        badge.anchor.set(0.5, 1);
        root.addChild(shadow, sprite, hpBar, badge);
        this.depthContainer.addChild(root);
        node = { root, shadow, sprite, hpBar, badge };
        this.monsterNodes.set(m.uid, node);
      }

      const dScale = world.getDepthScale(m.z, zone);
      const finalScale = ENEMY_SPRITE_SCALE * dScale;
      const gait = m.kind === 'hound' ? sampleHoundGait(m) : null;
      const texKey = this.pickMonsterTexKey(m, gait);

      node.root.position.set(m.x, m.z);
      node.root.zIndex = this.computeEntityZIndex(zone, m.x, m.z, m.alt, 1);

      node.sprite.texture = this.tex(texKey);
      node.sprite.position.set(0, -m.alt + (gait?.offsetY ?? 0) * finalScale);
      node.sprite.scale.set(m.facing * finalScale, finalScale);

      const supportAlt = world.getSupportHeight(m.x, m.z, m.alt, zone);
      const lift = Math.max(0, m.alt - supportAlt);
      const sScale = Math.max(0.4, 1 - lift / 220) * dScale;

      if (m.state === 'dead') {
        const elapsed = Math.max(0, 0.7 - m.deathTimer);
        node.sprite.alpha = m.deathTimer < 0.22 ? Math.max(0, m.deathTimer / 0.22) : 1;
        node.sprite.tint = elapsed < 0.14 ? 0xff9a9a : 0xdde2ec;
        node.badge.visible = false;
        node.hpBar.clear();
        node.shadow.clear();
        node.shadow
          .ellipse(0, -supportAlt + 1, (m.kind === 'hound' ? 32 : 28) * sScale, 6.2 * sScale)
          .fill({ color: 0x06090f, alpha: 0.38 * node.sprite.alpha });
        continue;
      }

      node.sprite.alpha = 1;
      if (m.flashTimer > 0) {
        node.sprite.tint = 0xffbbbb;
      } else if (m.state === 'windup') {
        node.sprite.tint = m.kind === 'wisp' ? 0xcfffff : 0xffdf9e;
      } else {
        node.sprite.tint = 0xffffff;
      }

      node.shadow.clear();
      node.shadow
        .ellipse(0, -supportAlt + 1, (m.kind === 'hound' ? 28 : 20) * sScale, 6.2 * sScale)
        .fill({ color: 0x06090f, alpha: 0.45 });

      // 3rd-axis aware Monster UI: tracks depth scale, altitude, and Z-lane alignment!
      node.hpBar.clear();
      if (m.kind === 'clacker' && m.state === 'attack') drawRailWarning(node.hpBar, m);
      const headY = -m.alt - (isCivilian(m.kind) || isInfected(m.kind) ? 100 : m.height) * dScale;
      const dzPlayer = Math.abs(world.player.z - m.z);
      const inCombatLane = dzPlayer <= 42;

      if (!m.neutral && m.hp < m.maxHp) {
        const bw = Math.round(44 * Math.max(0.88, dScale));
        const by = headY - 16;
        const ratio = Math.max(0, m.hp / m.maxHp);
        const uiAlpha = inCombatLane ? 0.94 : 0.68;
        node.hpBar.rect(-bw / 2, by, bw, 5).fill({ color: 0x0a0d12, alpha: uiAlpha });
        node.hpBar
          .rect(-bw / 2 + 1, by + 1, (bw - 2) * ratio, 3)
          .fill({ color: ratio > 0.5 ? 0xe6323e : ratio > 0.25 ? 0xffa726 : 0xff1744, alpha: uiAlpha });
      }
      if (m.neutral) {
        node.badge.text = keyHints((isCivilian(m.kind) ? MONSTER_SPECS[m.kind].name : '生还者') + ' [E]');
        node.badge.visible = true;
        node.badge.position.set(0, headY - 10);
        node.badge.scale.set(Math.max(0.88, dScale));
      } else {
        node.badge.visible = false;
      }
    }

    for (const [uid, node] of this.monsterNodes.entries()) {
      if (!activeIds.has(uid)) {
        node.root.destroy({ children: true });
        this.monsterNodes.delete(uid);
      }
    }
  }

  private pickMonsterTexKey(m: MonsterEntity, gait = m.kind === 'hound' ? sampleHoundGait(m) : null): string {
    if (m.kind === 'clacker' || m.kind === 'wisp') return railFrame(m);
    const civilian = m.kind === 'survivor' || isCivilian(m.kind);
    const prefix = (isCivilian(m.kind) || isInfected(m.kind) ? 'north_' : 'en_') + m.kind;
    const spec = MONSTER_SPECS[m.kind];
    if (m.state === 'dead') {
      const elapsed = Math.max(0, 0.7 - m.deathTimer);
      const f = Math.min(3, Math.floor((elapsed / 0.44) * 4));
      return `${prefix}_death_${f}`;
    }
    if (m.state === 'stun') {
      return `${prefix}_death_0`;
    }
    if (m.state === 'windup') {
      const windupFrames = civilian ? 2 : 3;
      const prog = Math.max(0, Math.min(0.999, 1 - m.windupTimer / Math.max(0.05, spec.windupDuration)));
      const f = Math.min(windupFrames - 1, Math.floor(prog * windupFrames));
      return `${prefix}_attack_${f}`;
    }
    if (m.state === 'attack') {
      if (civilian) {
        const prog = Math.max(0, Math.min(0.999, (spec.attackCooldown - m.attackCooldown) / Math.max(0.05, spec.attackCooldown * 0.35)));
        const f = 2 + Math.min(1, Math.floor(prog * 2));
        return `${prefix}_attack_${f}`;
      }
      const prog = Math.max(0, Math.min(0.999, (spec.attackCooldown - m.attackCooldown) / Math.max(0.05, spec.attackCooldown * 0.35)));
      const f = 3 + Math.min(2, Math.floor(prog * 3));
      return `${prefix}_attack_${f}`;
    }
    if ((m.state === 'chase' || m.state === 'patrol') && Math.hypot(m.vx, m.vz) > 4) {
      if (gait) return `en_hound_move_${gait.frame}`;
      const phase = civilianFrame(m);
      if (phase !== undefined) return `${prefix}_move_${phase}`;
      const rate = isInfected(m.kind) ? (m.state === 'chase' ? m.speed / 10 : 5.5) : m.kind === 'raider'
        ? (m.state === 'chase' ? 9.5 : 6.5)
        : m.kind === 'zombie'
          ? (m.state === 'chase' ? 8.0 : 5.5)
          : 6.5;
      const moveCount = ENEMIES_V2_ACTIONS[m.kind]?.move ?? 6;
      const f = Math.floor(m.animTime * rate) % moveCount;
      return `${prefix}_move_${f}`;
    }
    const idleRate = m.kind === 'hound' ? 5.5 : 4.2;
    const f = Math.floor(m.animTime * idleRate) % 4;
    return `${prefix}_idle_${f}`;
  }

  private renderDrops(world: GameWorld): void {
    const zone = world.getZone();
    const rt = world.getRuntime();
    const active = new Set<string>();
    for (const d of rt.drops) {
      active.add(d.uid);
      let node = this.dropNodes.get(d.uid);
      if (!node) {
        const root = new Container();
        const shadow = new Graphics();
        const item = new Container();
        const sprite = new Sprite(this.tex(`item_${d.itemId}`));
        sprite.anchor.set(0.5);
        sprite.width = 28;
        sprite.height = 28;
        sprite.y = -14;
        item.addChild(sprite);
        const flash = makeMarker(item, 'loot-glint', -42);
        root.addChild(shadow, item);
        this.depthContainer.addChild(root);
        node = { root, shadow, item, flash };
        this.dropNodes.set(d.uid, node);
      }
      const dScale = world.getDepthScale(d.z, zone);
      const bob = Math.sin(d.bobPhase) * 4;
      node.root.position.set(d.x, d.z);
      node.root.zIndex = this.computeEntityZIndex(zone, d.x, d.z, d.alt, 0.8);

      node.shadow.clear();
      node.shadow.ellipse(0, 1, 13 * dScale, 4 * dScale).fill({ color: 0x05080f, alpha: 0.42 });

      node.item.y = -d.alt + bob;
      node.item.scale.set(dScale);
      node.flash(this.animClock, true, d.count > 0 && Object.hasOwn(ITEM_DEFS, d.itemId));
    }

    for (const [uid, node] of this.dropNodes.entries()) {
      if (!active.has(uid)) {
        node.root.destroy({ children: true });
        this.dropNodes.delete(uid);
      }
    }
  }

  private renderWorldFx(world: GameWorld, dt: number): void {
    const g = this.worldFxGraphics;
    g.clear();
    this.coverFeedback.update(world, dt, g);

    // Unlooted node gentle shimmer indicator so exploration targets stand out!
    drawRailMarkers(g, world, this.animClock);
    const zone = world.getZone();
    const rt = world.getRuntime();
    const pulse = 0.35 + 0.35 * Math.sin(this.animClock * 4);
    for (const node of zone.lootNodes) {
      if (rt.lootedNodes[node.id] && node.kind !== 'lore') continue;
      const nz = node.z ?? zone.floorY;
      const nAlt = node.alt ?? 0;
      const ny = nz - nAlt - (node.kind === 'floorboard' ? 6 : 28);
      const col = node.kind === 'safe' ? 0xffc857 : node.kind === 'lore' ? 0x52e0ff : 0x8ef5c8;
      g.circle(node.x, ny, 8 + pulse * 6).stroke({ color: col, width: 1.5, alpha: pulse * 0.7 });
    }

    // Active Breach Warnings on doors!
    for (const b of world.pendingBreaches) {
      if (b.targetZoneId !== zone.id) continue;
      const ex = zone.exits.find((e) => e.id === b.exitId);
      if (!ex) continue;
      const ey = (ex.z ?? zone.zMin + 12) - (ex.alt ?? 0) - 134;
      const ratio = Math.max(0, b.remainingTime / b.maxTime);
      g.roundRect(ex.x - 42, ey, 84, 10, 3).fill(0x1a0b0e).stroke({ color: 0xff5252, width: 1.5 });
      g.rect(ex.x - 40, ey + 2, 80 * ratio, 6).fill(0xff5252);
    }

    // Warnings must remain readable in front of platforms and props.
    for (const m of rt.monsters) {
      if ((m.state === 'windup' || m.state === 'attack') && isInfected(m.kind)) {
        drawNorthAttack(g, m, world.getDepthScale(m.z, zone));
      }
      if (m.state !== 'windup') continue;
      const ey = m.z - m.alt - (isInfected(m.kind) ? 100 : m.height) * world.getDepthScale(m.z, zone) - 26;
      g.circle(m.x, ey, 6).fill(0xff4754);
      g.rect(m.x - 1.5, ey - 4, 3, 5).fill(0xffffff);
      if (m.kind === 'wisp') drawRailWarning(g, m);
      if (m.kind === 'clacker') {
        g.save().translateTransform(m.x, m.z);
        drawRailWarning(g, m);
        g.restore();
      }
    }
    for (let i = this.traces.length - 1; i >= 0; i--) {
      const t = this.traces[i];
      const dx = t.tx - t.x, dy = t.ty - t.y;
      const fraction = Math.min(1, 86 / (Math.hypot(dx, dy) || 1));
      g.moveTo(t.tx - dx * fraction, t.ty - dy * fraction).lineTo(t.tx, t.ty)
        .stroke({ color: 0xffedaf, width: 1.2, alpha: 0.34 * (1 - t.age / 0.054) });
      t.age += dt;
      if (t.age >= 0.054) this.traces.splice(i, 1);
    }

    // 2.5D Projectiles (bullets, grenades with ground shadow, thrown stones with ground shadow)
    for (const pr of world.projectiles) {
      const py = pr.z - pr.alt;
      if (pr.kind === 'coldlight') {
        drawColdlight(g, pr);
      } else if (pr.kind === 'bullet') {
        if (!nightCombat(world)) {
          const dtTrace = 76 / (Math.hypot(pr.vx, pr.vy) || 1);
          g.moveTo(pr.x - dtTrace * pr.vx, py - dtTrace * pr.vy).lineTo(pr.x, py)
            .stroke({ color: 0xffedaf, width: 1.2, alpha: 0.34 });
        }
      } else if (pr.kind === 'grenade') {
        const sScale = Math.max(0.35, 1 - pr.alt / 220);
        g.ellipse(pr.x, pr.z + 1, 9 * sScale, 3.2 * sScale).fill({ color: 0x05080f, alpha: 0.45 });
        const icon = nightCombat(world) && this.textures.get('item_grenade');
        if (icon) {
          // Graphics.texture inherits fill alpha. Reset it after the ground shadow.
          g.setFillStyle(0xffffff).texture(icon, 0xffffff, pr.x-9, py-9, 18, 18);
        } else {
          g.circle(pr.x, py, 6).fill(0x4a6644).stroke({ color: 0x11171a, width: 1.5 });
        }
        if (Math.floor(this.animClock * 16) % 2 === 0) {
          g.circle(pr.x, py - 3, 2.5).fill(0xff3b30);
        }
      } else {
        const sScale = Math.max(0.35, 1 - pr.alt / 220);
        g.ellipse(pr.x, pr.z + 1, 7 * sScale, 2.6 * sScale).fill({ color: 0x05080f, alpha: 0.4 });
        g.circle(pr.x, py, 5).fill(0x9ca3af).stroke({ color: 0x1b2029, width: 1.5 });
      }
    }

    // Combat particles (sparks, shell casings, slashes, 2.5D explosions)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      if (pt.kind === 'snow' || pt.kind === 'dust') continue;
      // Show the ignition frame even on slower ticks.
      const animated = pt.kind === 'slash' || pt.kind === 'muzzle' || pt.kind === 'explosion';
      if (animated) drawCombatFx(g, pt);
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const ratio = pt.life / pt.maxLife;
      if (!animated) {
        pt.vy += pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        const floorLine = pt.z ?? zone.floorY;
        if (pt.kind === 'casing' && pt.y > floorLine - 2) {
          pt.y = floorLine - 2;
          pt.vy *= -0.35;
          pt.vx *= 0.6;
        }
        g.rect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size).fill({
          color: pt.color,
          alpha: ratio * pt.alpha,
        });
      }
    }

    // Floating Damage & Pickup texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      ft.node.position.set(ft.x, ft.y);
      ft.node.alpha = Math.min(1, ft.life / (ft.maxLife * 0.4));
      if (ft.life <= 0) {
        ft.node.destroy();
        this.floatingTexts.splice(i, 1);
      }
    }

    // Aim laser guide line in world space when aiming
    const p = world.player;
    if (p.aiming && !p.dead && nightCombat(world) && equippedGear(world) === 'grenade' &&
        !world.falling && p.actionPose?.kind !== 'throw') {
      drawThrowGuide(g, world, this.heldGrenade, this.playerSprite);
    }
    if (!nightCombat(world) && p.aiming && !p.dead) {
      const sx = p.x + Math.cos(p.aimAngle) * 20;
      const sy = p.y - 52 + Math.sin(p.aimAngle) * 20;
      const tx = p.x + p.aimOffsetX;
      const ty = p.y - 52 + p.aimOffsetY;
      g.moveTo(sx, sy).lineTo(tx, ty).stroke({ color: 0x5ce1ff, width: 1.2, alpha: 0.28 });
    }
  }

  private renderWeather(zone: ZoneDef, dt: number): void {
    const wg = this.weatherGraphics;
    wg.clear();
    if (zone.weather === 'none' || (this.nightScenery && roomKey(zone))) return;

    const isSnow = zone.weather === 'snow' || zone.weather === 'blizzard';
    const mult = zone.weather === 'blizzard' ? 2.1 : 1.0;

    for (const pt of this.particles) {
      if (pt.kind !== 'snow') continue;
      if (isSnow) {
        pt.x += pt.vx * mult * dt;
        pt.y += pt.vy * mult * dt;
        if (pt.x < -10) pt.x = VIEWPORT.WIDTH + 10;
        if (pt.y > VIEWPORT.HEIGHT + 10) {
          pt.y = -10;
          pt.x = Math.random() * VIEWPORT.WIDTH;
        }
        wg.circle(pt.x, pt.y, pt.size).fill({ color: 0xeaf6ff, alpha: pt.alpha });
      } else {
        pt.x += Math.sin(this.animClock + pt.y * 0.02) * 12 * dt;
        pt.y -= 8 * dt;
        if (pt.y < 0) pt.y = VIEWPORT.HEIGHT;
        wg.circle(pt.x, pt.y, 1.4).fill({ color: 0xcbe2f5, alpha: pt.alpha * 0.35 });
      }
    }
  }

  private renderLighting(world: GameWorld, camX: number, camY: number, dt: number): void {
    const zone = world.getZone();
    const darkness = world.getZoneDarkness();

    for (let i = this.transientLights.length - 1; i >= 0; i--) {
      this.transientLights[i].life -= dt;
      if (this.transientLights[i].life <= 0) this.transientLights.splice(i, 1);
    }

    let usedGlows = 0;
    const placeGlow = (sx: number, sy: number, diameter: number, tint: number, alpha: number) => {
      let sp = this.glowPool[usedGlows];
      if (!sp) {
        sp = new Sprite(this.softGlowTexture);
        sp.anchor.set(0.5);
        sp.blendMode = 'add';
        this.glowContainer.addChild(sp);
        this.glowPool.push(sp);
      }
      sp.visible = true;
      sp.position.set(sx, sy);
      sp.width = diameter;
      sp.height = diameter;
      sp.tint = tint;
      sp.alpha = Math.max(0, Math.min(1, alpha));
      usedGlows += 1;
    };

    const night = world.getNightFactor();
    for (const l of this.sceneLights) {
      if (l.nightOnly && night < 0.2) continue;
      const sx = l.x - camX;
      if (sx < -l.radius || sx > world.viewWidth + l.radius) continue;
      const flick = l.flicker ? 0.84 + 0.16 * Math.sin(this.animClock * 17 + l.x) : 1;
      const a = 0.28 * l.intensity * flick * (l.nightOnly ? night : 1);
      placeGlow(sx, l.y, l.radius * 1.15, l.color, a);
    }

    // Subtle enemy eye glint in deep darkness, aligned accurately to each creature's 2.5D scaled head!
    if (darkness > 0.3) {
      for (const m of world.getRuntime().monsters) {
        if (m.state === 'dead' || m.neutral) continue;
        const dScale = world.getDepthScale(m.z, zone);
        if (m.kind === 'wisp' || m.kind === 'clacker') {
          const moth = m.kind === 'wisp';
          placeGlow(m.x - camX + m.facing * (moth ? 17 : 12) * dScale,
            m.y - (moth ? 19 : 29) * dScale, (m.state === 'windup' ? 38 : 21) * dScale,
            moth ? 0x42ffff : 0xffaa38, darkness * 0.8);
          continue;
        }
        const ex = m.x - camX + m.facing * (m.kind === 'hound' ? 24 : 9) * dScale;
        const ey = m.y - (m.kind === 'hound' ? 36 : 74) * dScale;
        placeGlow(ex, ey, 14 * dScale, 0xffaa38, darkness * 0.58);
      }
    }

    for (let i = usedGlows; i < this.glowPool.length; i++) {
      this.glowPool[i].visible = false;
    }

    if (darkness <= 0.03 && this.transientLights.length === 0) {
      this.lightSprite.visible = false;
      return;
    }

    this.lightSprite.visible = true;
    const ctx = this.lightCtx;
    const w = this.lightCanvas.width;
    const h = this.lightCanvas.height;
    const S = 0.5 * world.cameraZoom;

    ctx.globalCompositeOperation = 'source-over';
    const baseR = Math.round(255 * (1 - darkness * 0.92));
    const baseG = Math.round(255 * (1 - darkness * 0.87));
    const baseB = Math.round(255 * (1 - darkness * 0.76));
    ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';

    const drawRadial = (wx: number, wy: number, radius: number, r: number, g: number, b: number, intensity: number) => {
      const sx = (wx - camX) * S;
      const sy = (wy - camY) * S;
      const sr = radius * S;
      if (sx < -sr || sx > w + sr) return;
      const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
      grad.addColorStop(0, `rgba(${r},${g},${b},${Math.min(1, intensity)})`);
      grad.addColorStop(0.55, `rgba(${r},${g},${b},${Math.min(1, intensity * 0.45)})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    };

    for (const l of this.sceneLights) {
      if (l.nightOnly && night < 0.15) continue;
      const flick = l.flicker ? 0.8 + 0.2 * Math.sin(this.animClock * 15 + l.x * 0.3) : 1;
      const r = (l.color >> 16) & 255;
      const g = (l.color >> 8) & 255;
      const b = l.color & 255;
      const mult = l.nightOnly ? night : 1;
      drawRadial(l.x, l.y, l.radius, r, g, b, l.intensity * flick * mult);
    }

    const p = world.player;
    if (!p.dead && !('night' in world && (world as FirstNightWorld).fallPit)) {
      drawRadial(p.x, p.y - 46, 130, 185, 220, 245, 0.75);

      if (p.flashlightOn && darkness > 0.18) {
        const angle = p.aiming ? p.aimAngle : p.facing > 0 ? 0 : Math.PI;
        const ox = (p.x + p.facing * 12 - camX) * S;
        const oy = (p.y - 52 - camY) * S;
        const beamLen = 360 * S;
        const spread = 0.34;

        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(angle);
        const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, beamLen);
        grad.addColorStop(0, 'rgba(240, 248, 255, 0.98)');
        grad.addColorStop(0.55, 'rgba(180, 228, 255, 0.72)');
        grad.addColorStop(1, 'rgba(130, 195, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, beamLen, -spread, spread);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    if (world.supplyDrop.active && world.supplyDrop.zoneId === zone.id) {
      drawRadial(world.supplyDrop.x, world.supplyDrop.z - 40, 220, 80, 255, 195, 0.9);
    }

    for (const tl of this.transientLights) {
      const k = tl.life / tl.maxLife;
      drawRadial(tl.x, tl.y, tl.radius, 255, 200, 110, k);
    }

    this.lightTexture.source.update();
  }

  private renderScreenOverlay(world: GameWorld, camX: number, camY: number): void {
    const p = world.player;
    const zoom = world.cameraZoom;

    // 1. Floating world-space [E] Interact Prompt
    const first = 'night' in world ? world as FirstNightWorld : undefined;
    const pit = first?.fallPit;
    const prompt = pit ? null : world.getActiveInteractPrompt();
    if (prompt && !p.dead) {
      this.promptContainer.visible = true;
      this.promptTitle.text = keyHints(prompt.label);
      this.promptSub.text = keyHints(prompt.sublabel ?? '[E] 交互');
      const padX = 12;
      const bw = Math.max(this.promptTitle.width, this.promptSub.width) + padX * 2;
      const bh = 42;
      const sx = Math.max(bw / 2 + 12, Math.min(VIEWPORT.WIDTH - bw / 2 - 12, (prompt.x - camX) * zoom));
      const anchorY = Math.abs(sx - (p.x - camX) * zoom) < bw / 2 + 30 * zoom
        ? Math.min(prompt.y, p.y) : prompt.y;
      const sy = Math.max(60, (anchorY - 118 - camY) * zoom + Math.sin(this.animClock * 4.5) * 3);
      const highStair = first && prompt.kind === 'exit' && prompt.alt > 0 && roomKey(first.getZone()) &&
        first.getZone().exits.some(ex => ex.id === prompt.id && ex.kind === 'stairs_up');
      if (highStair) {
        // Empty wall between the lantern and the loft, just above the window.
        const right = Math.min((p.x - camX) * zoom - 94, VIEWPORT.WIDTH * 0.73);
        this.promptContainer.position.set(Math.round(right - bw / 2), Math.round(VIEWPORT.HEIGHT * .28));
      } else this.promptContainer.position.set(sx, sy);

      this.promptFrame.draw(bw, this.promptTitle, this.promptSub);
      this.promptTitle.position.set(-this.promptTitle.width / 2, -bh + 5);
      this.promptSub.position.set(-this.promptSub.width / 2, -bh + 22);
    } else {
      this.promptContainer.visible = false;
    }

    // 2. Dynamic Tactical Crosshair (Scheme III: stark white + subtle red reload/center dot)
    const cg = this.crosshairGraphics;
    cg.clear();
    if (p.aiming && !p.dead && !pit) {
      const nightSight = nightCombat(world) &&
        (world.getEquippedWeapon().type === 'ranged' || equippedGear(world) === 'grenade');
      const cx = (p.x + p.aimOffsetX - camX) * zoom;
      const cy = (p.y - 52 + p.aimOffsetY - camY) * zoom;
      const distance = Math.max(0, Math.hypot(p.aimOffsetX, p.aimOffsetY) - 34);
      const gap = nightSight ? Math.max(5, zoom * distance * Math.tan(p.crosshairSpread)) : 8 + p.crosshairSpread * 62;
      const len = 9;
      const col = p.reloading ? 0xf5c445 : nightSight && p.crosshairSpread <= 0.045 ? 0x87ffd4 : 0xf8fbff;

      cg.circle(cx, cy, 2).fill(0xff4754);
      cg.moveTo(cx - gap - len, cy).lineTo(cx - gap, cy).stroke({ color: col, width: 1.8 });
      cg.moveTo(cx + gap, cy).lineTo(cx + gap + len, cy).stroke({ color: col, width: 1.8 });
      cg.moveTo(cx, cy - gap - len).lineTo(cx, cy - gap).stroke({ color: col, width: 1.8 });
      cg.moveTo(cx, cy + gap).lineTo(cx, cy + gap + len).stroke({ color: col, width: 1.8 });
      cg.circle(cx, cy, gap).stroke({ color: col, width: 1, alpha: 0.28 });
    }

    // 3. Low-HP crimson pulse & Zone Transition Fade Curtain
    const cur = this.curtainGraphics;
    cur.clear();
    if (!p.dead && p.hp / p.maxHp < 0.32) {
      const pulse = 0.14 + 0.12 * Math.sin(this.animClock * 6);
      cur.rect(0, 0, VIEWPORT.WIDTH, 24).fill({ color: 0xd92638, alpha: pulse });
      cur.rect(0, VIEWPORT.HEIGHT - 24, VIEWPORT.WIDTH, 24).fill({ color: 0xd92638, alpha: pulse });
    }
    if (p.dead) {
      cur.rect(0, 0, VIEWPORT.WIDTH, VIEWPORT.HEIGHT).fill({ color: 0x1a060a, alpha: 0.65 });
    }
    if (world.transitionAlpha > 0.01) {
      cur.rect(0, 0, VIEWPORT.WIDTH, VIEWPORT.HEIGHT).fill({ color: 0x05080f, alpha: world.transitionAlpha });
    }

    // Above the death curtain for the full respawn timer. A pit death
    // remains anchored to the opening even after the actor is out of view.
    const reason = p.dead && first?.deathReason;
    const plate = this.causePlate;
    plate.visible = !!reason;
    if (reason) {
      this.causeText.text = reason;
      const half = this.causeText.width / 2 + 18;
      const x = pit ? Math.max(pit.x + 30, Math.min(p.x, pit.x + pit.width - 30)) : p.x;
      const y = pit ? Math.min(p.z - 84, pit.zMin - 14) : p.y - 115;
      plate.position.set(Math.round(Math.max(half + 8, Math.min(VIEWPORT.WIDTH - half - 8, (x - camX) * zoom))),
        Math.round(Math.max(64, Math.min(VIEWPORT.HEIGHT - 120, (y - camY) * zoom))));
      this.causeFrame.draw(half * 2, this.causeText);
    }
  }
}

export { ITEM_DEFS, MONSTER_SPECS };
