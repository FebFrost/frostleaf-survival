import {
  Application,
  Assets,
  Container,
  Graphics,
  Sprite,
  Text,
  TextStyle,
  Texture,
  TextureStyle,
  TilingSprite,
} from 'pixi.js';
import { CONFIG, VIEWPORT } from '../data/config';
import { ITEM_DEFS } from '../data/items';
import { MONSTER_SPECS } from '../core/monster';
import type { GameEvent, MonsterEntity, PlatformDef, ZoneDef } from '../core/types';
import type { GameWorld } from '../core/world';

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
  kind: 'snow' | 'dust' | 'spark' | 'casing' | 'explosion' | 'slash';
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
  ...buildFrostleafV2Manifest(),
  ...buildEnemiesV2Manifest(),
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
  prop_barricade_intact: './assets/props/barricade_intact.png',
  prop_barricade_broken: './assets/props/barricade_broken.png',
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
  prop_barricade_broken: 0.99,
  prop_barricade_intact: 0.99,
  prop_bed: 0.731,
  prop_bush: 0.982,
  prop_campfire: 0.992,
  prop_doorway_door: 0.869,
  prop_floorboard_loose: 0.964,
  prop_floorboard_pried: 0.929,
  prop_hospital_bed: 0.983,
  prop_lore_note: 0.985,
  prop_medical_supply_crate: 0.978,
  prop_quest_board: 0.99,
  prop_rock: 0.978,
  prop_safe_locked: 0.984,
  prop_safe_open: 0.984,
  prop_scavenge_crate: 0.812,
  prop_service_counter: 0.987,
  prop_stairs: 0.992,
  prop_street_lamp: 0.994,
  prop_table: 0.756,
  prop_tree: 0.994,
  prop_workbench: 0.987,
};

export class HD2DRenderer {
  app!: Application;
  private textures = new Map<string, Texture>();

  // Scene hierarchy (2.5D Belt-Scroller Depth Sorted!)
  private bgContainer = new Container();
  private skyOverlay = new Graphics();
  private bgTiling!: TilingSprite;
  private worldContainer = new Container();
  private groundContainer = new Container(); // Ground plane, AO seams, platform shadows, floorboards
  private depthContainer = new Container(); // Unified Z-sorted layer (props, platforms, player, monsters, loot, drops)
  private worldFxGraphics = new Graphics();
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
  private promptTitle!: Text;
  private promptSub!: Text;
  private curtainGraphics = new Graphics();

  // Entity pools
  private playerRoot = new Container();
  private playerShadow = new Graphics();
  private playerSprite!: Sprite;
  private reloadRing = new Graphics();
  private monsterNodes = new Map<string, { root: Container; shadow: Graphics; sprite: Sprite; hpBar: Graphics; badge: Text }>();
  private dropNodes = new Map<string, { root: Container; shadow: Graphics; glow: Graphics; sprite: Sprite }>();
  private lootSprites = new Map<string, Sprite>();
  private barricadeSprites = new Map<string, Sprite>();
  private supplyBeaconRoot = new Container();
  private supplyBeaconSprite!: Sprite;
  private supplyBeaconGlow = new Graphics();

  private builtZoneId = '';
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private transientLights: TransientLight[] = [];
  private shakeIntensity = 0;
  private shakeTimer = 0;
  private shakeDuration = 0.1;
  private animClock = 0;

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
            key.startsWith('en_') ||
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

    this.depthContainer.sortableChildren = true;
    this.worldContainer.addChild(this.groundContainer);
    this.worldContainer.addChild(this.depthContainer);
    this.worldContainer.addChild(this.worldFxGraphics);
    this.worldContainer.addChild(this.floatingTextContainer);

    // Player root (added inside depthContainer on every zone build)
    this.playerSprite = new Sprite(this.tex('fl_base_idle_0'));
    this.playerSprite.anchor.set(124 / 256, 242 / 256);
    this.playerRoot.addChild(this.playerShadow, this.playerSprite, this.reloadRing);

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

    this.screenOverlay.addChild(this.promptContainer, this.crosshairGraphics, this.curtainGraphics);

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

    // 1. Soft ground shadow directly under the platform footprint (in groundContainer)
    shadow
      .roundRect(plat.x + 6, plat.zMin + 2, plat.width - 12, deckDepth + 4, 6)
      .fill({ color: 0x05080f, alpha: 0.44 });

    // 2. 2.5D Elevated Platform / Wrecked Vehicle (strictly aligned: walkable deck = [deckBackY..deckFrontY], fascia hangs BELOW deckFrontY!)
    if (plat.style === 'car') {
      const useSuv = Math.round(plat.x / 500) % 2 === 0;
      const tex = this.tex(useSuv ? 'prop_vehicle_suv' : 'prop_vehicle_sedan');
      const sp = new Sprite(tex);
      sp.anchor.set(0.5, 0.99);
      const midZ = (plat.zMin + plat.zMax) * 0.5;
      const groundY = plat.zMax + 4;
      const roofY = midZ - plat.height;
      const targetH = Math.max(88, Math.round(groundY - roofY + 8));
      const ratio = tex.width > 0 && tex.height > 0 ? tex.width / tex.height : useSuv ? 2.03 : 2.91;
      sp.height = targetH;
      sp.width = Math.max(plat.width, Math.round(targetH * ratio));
      sp.position.set(plat.x + plat.width * 0.5, groundY);
      container.addChild(sp);
    } else if (plat.style === 'wood') {
      const faceH = 20;
      const legTopFront = deckFrontY + faceH - 2;
      const legHFront = Math.max(6, plat.zMax - legTopFront);
      const legTopBack = deckBackY + faceH - 2;
      const legHBack = Math.max(6, plat.zMin - legTopBack);

      // Compute support post X positions (outer posts + intermediate posts on wide lofts)
      const spans = Math.max(1, Math.round(plat.width / 230));
      const postXs: number[] = [];
      for (let i = 0; i <= spans; i++) {
        const px = i === 0 ? plat.x + 12 : i === spans ? plat.x + plat.width - 22 : plat.x + Math.round((plat.width * i) / spans) - 5;
        postXs.push(px);
      }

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

    // Detach persistent roots before clearing depthContainer
    if (this.playerRoot.parent) this.playerRoot.parent.removeChild(this.playerRoot);
    if (this.supplyBeaconRoot.parent) this.supplyBeaconRoot.parent.removeChild(this.supplyBeaconRoot);

    this.groundContainer.removeChildren();
    this.depthContainer.removeChildren();
    this.lootSprites.clear();
    this.barricadeSprites.clear();

    for (const n of this.monsterNodes.values()) n.root.destroy({ children: true });
    this.monsterNodes.clear();
    for (const d of this.dropNodes.values()) d.root.destroy({ children: true });
    this.dropNodes.clear();

    // 1. Align background vertically so wall/horizon base meets zone.zMin cleanly
    const bgTex = this.tex(this.bgKeyForZone(zone));
    this.bgTiling.texture = bgTex;
    const bgScale = VIEWPORT.HEIGHT / bgTex.height;
    this.bgTiling.tileScale.set(bgScale);
    // Original 1280x720 backgrounds place wall-base near y≈565; shift up gently so zMin connects naturally
    const bgShiftY = Math.max(-115, Math.min(0, zone.zMin - 565));
    this.bgTiling.position.set(0, bgShiftY);

    // 2. Render bespoke 2.5D Perspective Ground Plane spanning [zone.zMin .. zone.zMax + 14]
    const gTex = this.tex(this.groundKeyForZone(zone));
    const groundSpanH = Math.max(108, zone.zMax - zone.zMin + 22);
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
    // Soft multi-band wall-base contact shadow at zMin
    trim.rect(0, zone.zMin - 10, zone.width, 10).fill({ color: 0x090d16, alpha: 0.48 });
    trim.rect(0, zone.zMin, zone.width, 8).fill({ color: 0x090d16, alpha: 0.28 });
    trim.rect(0, zone.zMin + 8, zone.width, 10).fill({ color: 0x090d16, alpha: 0.12 });
    // Subtle frost/curb highlight right along the back boundary
    trim.rect(0, zone.zMin - 2, zone.width, 2).fill({
      color: zone.zoneType === 'outdoor' ? 0xd2e7f7 : 0x7b8b9e,
      alpha: 0.42,
    });

    // Foreground curb + dark subterranean apron below zMax + 12 (leaves clean space for compact weapon HUD)
    const frontEdgeY = zone.zMax + 12;
    trim.rect(0, frontEdgeY - 3, zone.width, 3).fill({
      color: zone.zoneType === 'outdoor' ? 0xa9c3d9 : 0x526072,
      alpha: 0.48,
    });
    trim.rect(0, frontEdgeY, zone.width, Math.max(0, VIEWPORT.HEIGHT - frontEdgeY + 20)).fill({
      color: 0x070a11,
      alpha: 0.86,
    });

    // Left & right zone edge boundary strips
    trim.rect(0, 0, 12, VIEWPORT.HEIGHT).fill({ color: 0x0b1019, alpha: 0.85 });
    trim.rect(zone.width - 12, 0, 12, VIEWPORT.HEIGHT).fill({ color: 0x0b1019, alpha: 0.85 });
    this.groundContainer.addChild(trim);

    // 4. 2.5D Elevated Platforms (ground shadows in groundContainer, prisms in depthContainer)
    for (const plat of zone.platforms) {
      const { shadow, body } = this.drawPlatformPrism(zone, plat);
      this.groundContainer.addChild(shadow);
      body.zIndex = plat.zMax;
      this.depthContainer.addChild(body);
    }

    // 5. Exits & Doors
    for (const ex of zone.exits) {
      const ez = ex.z ?? zone.zMin + 12;
      const eAlt = ex.alt ?? 0;
      const dScale = world.getDepthScale(ez, zone);
      if (ex.kind === 'door') {
        const door = new Sprite(this.tex('prop_doorway_door'));
        door.anchor.set(0.5, PROP_ANCHOR_Y.prop_doorway_door ?? 0.9);
        door.position.set(ex.x, ez - eAlt);
        door.width = 96 * dScale;
        door.height = 128 * dScale;
        door.zIndex = ez - 4;
        this.depthContainer.addChild(door);

        if (ex.barricadeMaxHp) {
          const bar = new Sprite(this.tex('prop_barricade_intact'));
          bar.anchor.set(0.5, PROP_ANCHOR_Y.prop_barricade_intact ?? 0.99);
          bar.position.set(ex.x, ez - eAlt);
          bar.width = 62 * dScale;
          bar.height = 114 * dScale;
          bar.zIndex = ez - 2;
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
        sign.rect(ex.x - 3, sz - 66, 6, 66).fill(0x2d3847);
        sign.roundRect(ex.x - 28, sz - 72, 56, 22, 3).fill(0x141923).stroke({ color: 0xe6323e, width: 1.5 });
        sign.zIndex = sz;
        this.depthContainer.addChild(sign);
      }
    }

    // 6. Static Props (with pixel-flush ground shadow + depth scale + Z-sort!)
    for (const pr of zone.props) {
      const pz = pr.z ?? zone.zMin + 16;
      const pAlt = pr.alt ?? 0;
      const dScale = world.getDepthScale(pz, zone);
      const texKey = `prop_${pr.type}`;
      const wrap = new Container();
      wrap.position.set(pr.x, pz);
      wrap.zIndex = this.computeEntityZIndex(zone, pr.x, pz, pAlt, 0);

      const sh = new Graphics();
      sh.ellipse(0, -pAlt + 1, Math.max(14, pr.width * 0.34 * dScale), Math.max(4, pr.width * 0.09 * dScale)).fill({
        color: 0x05080f,
        alpha: 0.38,
      });

      const sp = new Sprite(this.tex(texKey));
      sp.anchor.set(0.5, PROP_ANCHOR_Y[texKey] ?? 0.9);
      sp.position.set(0, -pAlt);
      sp.width = pr.width * dScale;
      sp.height = pr.height * dScale;
      if (pr.flip) sp.scale.x = -Math.abs(sp.scale.x);

      wrap.addChild(sh, sp);
      this.depthContainer.addChild(wrap);
    }

    // 7. Interactive Base Stations (depth-sorted + flush anchored!)
    for (const st of zone.stations) {
      const sz = st.z ?? zone.zMin + 14;
      const sAlt = st.alt ?? 0;
      const dScale = world.getDepthScale(sz, zone);
      const texKey = `prop_${st.prop}`;
      const w =
        (st.prop === 'service_counter'
          ? 126
          : st.prop === 'workbench'
            ? 109
            : st.prop === 'quest_board'
              ? 108
              : 104) * dScale;
      const h = (st.prop === 'quest_board' ? 94 : st.prop === 'bed' ? 74 : 76) * dScale;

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
    }

    // 8. Loot Nodes (Crates, Safes, Loose Floorboards, Lore Terminals — pixel-flush on ground/platforms!)
    for (const node of zone.lootNodes) {
      const nz = node.z ?? zone.floorY;
      const nAlt = node.alt ?? 0;
      const dScale = world.getDepthScale(nz, zone);
      let key = 'prop_scavenge_crate';
      let w = 56;
      let h = 54;
      if (node.kind === 'medical_crate') {
        key = 'prop_medical_supply_crate';
        w = 62;
        h = 44;
      } else if (node.kind === 'safe') {
        key = 'prop_safe_locked';
        w = 46;
        h = 61;
      } else if (node.kind === 'floorboard') {
        key = 'prop_floorboard_loose';
        w = 91;
        h = 26;
      } else if (node.kind === 'lore') {
        key = 'prop_lore_note';
        w = 48;
        h = 66;
      }

      const sp = new Sprite(this.tex(key));
      sp.anchor.set(0.5, PROP_ANCHOR_Y[key] ?? 0.9);
      sp.width = w * dScale;
      sp.height = h * dScale;

      if (node.kind === 'floorboard') {
        sp.position.set(node.x, nz + 4);
        this.groundContainer.addChild(sp);
      } else {
        const wrap = new Container();
        wrap.position.set(node.x, nz);
        wrap.zIndex = this.computeEntityZIndex(zone, node.x, nz, nAlt, 0.5);

        const sh = new Graphics();
        sh.ellipse(0, -nAlt + 1, w * 0.38 * dScale, 5.5 * dScale).fill({ color: 0x05080f, alpha: 0.42 });
        sp.position.set(0, -nAlt);

        wrap.addChild(sh, sp);
        this.depthContainer.addChild(wrap);
      }
      this.lootSprites.set(node.id, sp);
    }

    // Re-attach persistent entity roots into depthContainer
    this.depthContainer.addChild(this.playerRoot);
    this.depthContainer.addChild(this.supplyBeaconRoot);
  }

  consumeEvents(events: GameEvent[]): void {
    for (const ev of events) {
      const p = ev.payload ?? {};
      if (ev.type === 'shake') {
        const intensity = Number(p.intensity ?? 4);
        const dur = Number(p.duration ?? 0.14);
        if (intensity >= this.shakeIntensity || this.shakeTimer <= 0) {
          this.shakeIntensity = intensity;
          this.shakeDuration = dur;
          this.shakeTimer = dur;
        }
      } else if (ev.type === 'muzzle_flash') {
        const x = Number(p.x ?? 0);
        const y = Number(p.y ?? 0);
        this.transientLights.push({ x, y, radius: 145, color: 'rgba(255, 224, 130, 0.95)', life: 0.08, maxLife: 0.08 });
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
          life: 0.16,
          maxLife: 0.16,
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
    if (this.builtZoneId !== zone.id) {
      this.rebuildZoneVisuals(world);
    }

    // Camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const mag = this.shakeIntensity * (this.shakeTimer / this.shakeDuration);
      shakeX = (Math.random() * 2 - 1) * mag;
      shakeY = (Math.random() * 2 - 1) * mag;
    }

    const camX = world.cameraX;
    this.worldContainer.position.set(-Math.round(camX) + shakeX, shakeY);

    // Multi-layer Parallax Background (outdoor 0.35x scroll, indoor 0.82x scroll!)
    const parallaxRatio = zone.zoneType === 'outdoor' ? 0.35 : 0.82;
    this.bgTiling.tilePosition.x = -camX * parallaxRatio;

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
      bar.texture = this.tex(hp > 0 ? 'prop_barricade_intact' : 'prop_barricade_broken');
    }

    // Supply Drop Beacon (2.5D depth-sorted!)
    if (world.supplyDrop.active && !world.supplyDrop.looted && world.supplyDrop.zoneId === zone.id) {
      const dScale = world.getDepthScale(world.supplyDrop.z, zone);
      this.supplyBeaconRoot.visible = true;
      this.supplyBeaconRoot.position.set(world.supplyDrop.x, world.supplyDrop.z);
      this.supplyBeaconRoot.zIndex = world.supplyDrop.z + 0.6;
      this.supplyBeaconSprite.width = 58 * dScale;
      this.supplyBeaconSprite.height = 56 * dScale;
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

    // Render Player (Frostleaf)
    this.renderPlayer(world);

    // Render Monsters & Monster UI (2.5D depth-sorted!)
    this.renderMonsters(world);

    // Render Drops (2.5D depth-sorted!)
    this.renderDrops(world);

    // Render Projectiles, Particles, Breach Warnings & Floating Texts
    this.renderWorldFx(world, dt);
    this.renderWeather(zone, dt);

    // Render Dynamic Lighting & Glow!
    this.renderLighting(world, camX, dt);

    // Render Crosshair, World Interact Prompt & Zone Fade Curtain
    this.renderScreenOverlay(world, camX);
  }

  private renderPlayer(world: GameWorld): void {
    const p = world.player;
    const zone = world.getZone();
    const w = world.getEquippedWeapon();

    this.playerRoot.visible = true;

    const dScale = world.getDepthScale(p.z, zone);
    const skin = world.getActiveSkin(); // 'base' (#04 sleeveless) or 'coat' (#02 red-black jacket)

    // Pick crisp Frostleaf v2 dual-skin sprite frame (14 action sets: death, hurt, axe/crowbar, reload pistol/mp5, jump, aim, move, idle)
    let texKey = `fl_${skin}_idle_0`;
    let deathFrame = -1;
    if (p.dead) {
      const elapsed = Math.max(0, CONFIG.RESPAWN_DELAY - p.respawnTimer);
      deathFrame = Math.min(5, Math.floor((elapsed / 0.78) * 6));
      texKey = `fl_${skin}_death_${deathFrame}`;
    } else if (p.hurtFlashTimer > 0) {
      const prog = Math.max(0, Math.min(0.999, 1 - p.hurtFlashTimer / 0.32));
      const f = Math.min(3, Math.floor(prog * 4));
      texKey = `fl_${skin}_hurt_${f}`;
    } else if (p.meleeAnimTimer > 0) {
      const prog = Math.max(0, Math.min(0.999, 1 - p.meleeAnimTimer / p.meleeAnimDuration));
      const f = Math.min(5, Math.floor(prog * 6));
      const meleeAct = w.id === 'crowbar' ? 'crowbar' : 'axe';
      texKey = `fl_${skin}_${meleeAct}_${f}`;
    } else if (p.reloading && w.type === 'ranged') {
      const gun = w.id === 'mp5' ? 'mp5' : 'pistol';
      const prog = Math.max(0, Math.min(0.999, p.reloadTimer / Math.max(0.05, p.reloadDuration)));
      const f = Math.min(5, Math.floor(prog * 6));
      texKey = `fl_${skin}_reload_${gun}_${f}`;
    } else if (!p.onGround) {
      let jf = 1;
      if (p.vAlt > 320) jf = 0;
      else if (p.vAlt > 130) jf = 1;
      else if (p.vAlt > -130) jf = 2;
      else jf = 3;
      texKey = `fl_${skin}_jump_${jf}`;
    } else if (p.aiming && w.type === 'ranged') {
      const gun = w.id === 'mp5' ? 'mp5' : 'pistol';
      if (Math.hypot(p.vx, p.vz) > 8) {
        const f = Math.floor(this.animClock * 9.5) % 8;
        texKey = `fl_${skin}_aim_walk_${gun}_${f}`;
      } else {
        // Responsive recoil frame right after shot, subtle breathing otherwise
        let af = Math.floor(this.animClock * 3.2) % 2;
        if (w.cooldown > 0 && p.attackCooldown > w.cooldown * 0.52) af = 2;
        else if (w.cooldown > 0 && p.attackCooldown > w.cooldown * 0.24) af = 3;
        texKey = `fl_${skin}_aim_${gun}_${af}`;
      }
    } else if (p.locomotion === 'RUN') {
      const f = Math.floor(this.animClock * 13) % 8;
      texKey = `fl_${skin}_run_${f}`;
    } else if (p.locomotion === 'WALK') {
      const f = Math.floor(this.animClock * 10) % 8;
      texKey = `fl_${skin}_walk_${f}`;
    } else {
      const f = Math.floor(this.animClock * 4.5) % 4;
      texKey = `fl_${skin}_idle_${f}`;
    }

    this.playerRoot.position.set(p.x, p.z);
    this.playerRoot.zIndex = this.computeEntityZIndex(zone, p.x, p.z, p.alt, 1);

    this.playerSprite.texture = this.tex(texKey);
    this.playerSprite.position.set(0, -p.alt);
    this.playerSprite.scale.set(p.facing * dScale * PLAYER_SPRITE_SCALE, dScale * PLAYER_SPRITE_SCALE);
    if (p.dead) {
      const elapsed = Math.max(0, CONFIG.RESPAWN_DELAY - p.respawnTimer);
      this.playerSprite.tint = elapsed < 0.16 ? 0xff8a8a : 0xe4e8f0;
      this.playerSprite.alpha = p.respawnTimer < 0.25 ? Math.max(0.15, p.respawnTimer / 0.25) : 1;
    } else {
      this.playerSprite.tint = p.hurtFlashTimer > 0.18 ? 0xff8a8a : 0xffffff;
      this.playerSprite.alpha = p.invulnTimer > 0 && Math.floor(this.animClock * 20) % 2 === 0 ? 0.65 : 1;
    }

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
    this.reloadRing.clear();
    if (p.reloading && !p.dead) {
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
        const sprite = new Sprite(this.tex(`en_${m.kind}_idle_0`));
        sprite.anchor.set(0.5, 242 / 256);
        const hpBar = new Graphics();
        const badge = new Text({
          text: m.neutral ? '生还者 [E]' : '',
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
      const texKey = this.pickMonsterTexKey(m);

      node.root.position.set(m.x, m.z);
      node.root.zIndex = this.computeEntityZIndex(zone, m.x, m.z, m.alt, 1);

      node.sprite.texture = this.tex(texKey);
      node.sprite.position.set(0, -m.alt);
      node.sprite.scale.set(m.facing * finalScale, finalScale);

      const supportAlt = world.getSupportHeight(m.x, m.z, m.alt, zone);
      const lift = Math.max(0, m.alt - supportAlt);
      const sScale = Math.max(0.4, 1 - lift / 220) * dScale;

      if (m.state === 'dead') {
        const elapsed = Math.max(0, 0.7 - m.deathTimer);
        node.sprite.alpha = m.deathTimer < 0.22 ? Math.max(0, m.deathTimer / 0.22) : 1;
        node.sprite.tint = elapsed < 0.14 ? 0xff9a9a : 0xdde2ec;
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
        node.sprite.tint = 0xffdf9e;
      } else {
        node.sprite.tint = 0xffffff;
      }

      node.shadow.clear();
      node.shadow
        .ellipse(0, -supportAlt + 1, (m.kind === 'hound' ? 28 : 20) * sScale, 6.2 * sScale)
        .fill({ color: 0x06090f, alpha: 0.45 });

      // 3rd-axis aware Monster UI: tracks depth scale, altitude, and Z-lane alignment!
      node.hpBar.clear();
      const headY = -m.alt - m.height * dScale;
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
      if (m.state === 'windup') {
        const ey = headY - 26;
        node.hpBar.circle(0, ey, 6).fill(0xff4754);
        node.hpBar.rect(-1.5, ey - 4, 3, 5).fill(0xffffff);
      }

      if (m.neutral) {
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

  private pickMonsterTexKey(m: MonsterEntity): string {
    const spec = MONSTER_SPECS[m.kind];
    if (m.state === 'dead') {
      const elapsed = Math.max(0, 0.7 - m.deathTimer);
      const f = Math.min(3, Math.floor((elapsed / 0.44) * 4));
      return `en_${m.kind}_death_${f}`;
    }
    if (m.state === 'stun') {
      return `en_${m.kind}_death_0`;
    }
    if (m.state === 'windup') {
      const windupFrames = m.kind === 'survivor' ? 2 : 3;
      const prog = Math.max(0, Math.min(0.999, 1 - m.windupTimer / Math.max(0.05, spec.windupDuration)));
      const f = Math.min(windupFrames - 1, Math.floor(prog * windupFrames));
      return `en_${m.kind}_attack_${f}`;
    }
    if (m.state === 'attack') {
      if (m.kind === 'survivor') {
        const prog = Math.max(0, Math.min(0.999, (spec.attackCooldown - m.attackCooldown) / Math.max(0.05, spec.attackCooldown * 0.35)));
        const f = 2 + Math.min(1, Math.floor(prog * 2));
        return `en_${m.kind}_attack_${f}`;
      }
      const prog = Math.max(0, Math.min(0.999, (spec.attackCooldown - m.attackCooldown) / Math.max(0.05, spec.attackCooldown * 0.35)));
      const f = 3 + Math.min(2, Math.floor(prog * 3));
      return `en_${m.kind}_attack_${f}`;
    }
    if ((m.state === 'chase' || m.state === 'patrol') && Math.hypot(m.vx, m.vz) > 4) {
      const rate = m.kind === 'hound'
        ? (m.state === 'chase' ? 13.5 : 8.5)
        : m.kind === 'raider'
          ? (m.state === 'chase' ? 9.5 : 6.5)
          : m.kind === 'zombie'
            ? (m.state === 'chase' ? 8.0 : 5.5)
            : 6.5;
      const moveCount = ENEMIES_V2_ACTIONS[m.kind]?.move ?? 6;
      const f = Math.floor(m.animTime * rate) % moveCount;
      return `en_${m.kind}_move_${f}`;
    }
    const idleRate = m.kind === 'hound' ? 5.5 : 4.2;
    const f = Math.floor(m.animTime * idleRate) % 4;
    return `en_${m.kind}_idle_${f}`;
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
        const glow = new Graphics();
        const sprite = new Sprite(this.tex(`item_${d.itemId}`));
        sprite.anchor.set(0.5);
        sprite.width = 28;
        sprite.height = 28;
        root.addChild(shadow, glow, sprite);
        this.depthContainer.addChild(root);
        node = { root, shadow, glow, sprite };
        this.dropNodes.set(d.uid, node);
      }
      const dScale = world.getDepthScale(d.z, zone);
      const bob = Math.sin(d.bobPhase) * 4;
      node.root.position.set(d.x, d.z);
      node.root.zIndex = this.computeEntityZIndex(zone, d.x, d.z, d.alt, 0.8);

      node.shadow.clear();
      node.shadow.ellipse(0, 1, 13 * dScale, 4 * dScale).fill({ color: 0x05080f, alpha: 0.42 });

      const itemY = -d.alt - 14 * dScale + bob;
      node.sprite.position.set(0, itemY);
      node.sprite.width = 28 * dScale;
      node.sprite.height = 28 * dScale;

      node.glow.clear();
      node.glow
        .circle(0, itemY, 16 * dScale)
        .fill({ color: 0x62e8ff, alpha: 0.2 + 0.1 * Math.sin(d.bobPhase) });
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

    // Unlooted node gentle shimmer indicator so exploration targets stand out!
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

    // 2.5D Projectiles (bullets, grenades with ground shadow, thrown stones with ground shadow)
    for (const pr of world.projectiles) {
      const py = pr.z - pr.alt;
      if (pr.kind === 'bullet') {
        const screenVy = pr.vz - pr.vAlt;
        const spd = Math.hypot(pr.vx, screenVy) || 1;
        const tx = pr.x - (pr.vx / spd) * 26;
        const ty = py - (screenVy / spd) * 26;
        g.moveTo(tx, ty).lineTo(pr.x, py).stroke({ color: 0xffe482, width: 2.5, alpha: 0.92 });
        g.circle(pr.x, py, 3).fill(0xffffff);
      } else if (pr.kind === 'grenade') {
        const sScale = Math.max(0.35, 1 - pr.alt / 220);
        g.ellipse(pr.x, pr.z + 1, 9 * sScale, 3.2 * sScale).fill({ color: 0x05080f, alpha: 0.45 });
        g.circle(pr.x, py, 6).fill(0x4a6644).stroke({ color: 0x11171a, width: 1.5 });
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
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const ratio = pt.life / pt.maxLife;
      if (pt.kind === 'slash') {
        // Explicit moveTo before arc prevents stray diagonal connector lines (fixes GitHub Issue #1!)
        const dir = pt.facing ?? 1;
        const startA = dir > 0 ? -1.1 : Math.PI - 1.1;
        const endA = dir > 0 ? 1.05 : Math.PI + 1.05;
        const rad = pt.size * (1.2 - ratio * 0.25);
        g.moveTo(pt.x + Math.cos(startA) * rad, pt.y + Math.sin(startA) * rad)
          .arc(pt.x, pt.y, rad, startA, endA)
          .stroke({
            color: pt.color,
            width: 7 * ratio,
            alpha: ratio * 0.88,
          });
      } else if (pt.kind === 'explosion') {
        const r = pt.size * (1 - ratio * 0.55);
        const gz = pt.z ?? pt.y;
        // 2.5D elliptical ground shockwave + blast sphere
        g.ellipse(pt.x, gz, r, r * 0.45).stroke({ color: 0xffd166, width: 3.5 * ratio, alpha: ratio * 0.85 });
        g.circle(pt.x, pt.y, r * 0.72).fill({ color: 0xff8c32, alpha: ratio * 0.42 });
        g.circle(pt.x, pt.y, r * 0.72).stroke({ color: 0xffe28a, width: 5 * ratio, alpha: ratio });
      } else {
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
    if (p.aiming && !p.dead) {
      const sx = p.x + p.facing * 20;
      const sy = p.y - 52;
      const tx = p.x + p.aimOffsetX;
      const ty = sy + p.aimOffsetY;
      g.moveTo(sx, sy).lineTo(tx, ty).stroke({ color: 0x5ce1ff, width: 1.2, alpha: 0.28 });
    }
  }

  private renderWeather(zone: ZoneDef, dt: number): void {
    const wg = this.weatherGraphics;
    wg.clear();
    if (zone.weather === 'none') return;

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

  private renderLighting(world: GameWorld, camX: number, dt: number): void {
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
    for (const l of zone.lights) {
      if (l.nightOnly && night < 0.2) continue;
      const sx = l.x - camX;
      if (sx < -l.radius || sx > VIEWPORT.WIDTH + l.radius) continue;
      const flick = l.flicker ? 0.84 + 0.16 * Math.sin(this.animClock * 17 + l.x) : 1;
      const a = 0.28 * l.intensity * flick * (l.nightOnly ? night : 1);
      placeGlow(sx, l.y, l.radius * 1.15, l.color, a);
    }

    // Subtle enemy eye glint in deep darkness, aligned accurately to each creature's 2.5D scaled head!
    if (darkness > 0.3) {
      for (const m of world.getRuntime().monsters) {
        if (m.state === 'dead' || m.neutral) continue;
        const dScale = world.getDepthScale(m.z, zone);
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
    const S = 0.5;

    ctx.globalCompositeOperation = 'source-over';
    const baseR = Math.round(255 * (1 - darkness * 0.92));
    const baseG = Math.round(255 * (1 - darkness * 0.87));
    const baseB = Math.round(255 * (1 - darkness * 0.76));
    ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';

    const drawRadial = (wx: number, wy: number, radius: number, r: number, g: number, b: number, intensity: number) => {
      const sx = (wx - camX) * S;
      const sy = wy * S;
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

    for (const l of zone.lights) {
      if (l.nightOnly && night < 0.15) continue;
      const flick = l.flicker ? 0.8 + 0.2 * Math.sin(this.animClock * 15 + l.x * 0.3) : 1;
      const r = (l.color >> 16) & 255;
      const g = (l.color >> 8) & 255;
      const b = l.color & 255;
      const mult = l.nightOnly ? night : 1;
      drawRadial(l.x, l.y, l.radius, r, g, b, l.intensity * flick * mult);
    }

    const p = world.player;
    if (!p.dead) {
      drawRadial(p.x, p.y - 46, 130, 185, 220, 245, 0.75);

      if (p.flashlightOn && darkness > 0.18) {
        const angle = p.aiming ? p.aimAngle : p.facing > 0 ? 0 : Math.PI;
        const ox = (p.x + p.facing * 12 - camX) * S;
        const oy = (p.y - 52) * S;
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

  private renderScreenOverlay(world: GameWorld, camX: number): void {
    const p = world.player;

    // 1. Floating world-space [E] Interact Prompt
    const prompt = world.getActiveInteractPrompt();
    if (prompt && !p.dead) {
      this.promptContainer.visible = true;
      this.promptTitle.text = prompt.label;
      this.promptSub.text = prompt.sublabel ?? '[E] 交互';
      const padX = 12;
      const bw = Math.max(this.promptTitle.width, this.promptSub.width) + padX * 2;
      const bh = 42;
      const sx = Math.max(bw / 2 + 12, Math.min(VIEWPORT.WIDTH - bw / 2 - 12, prompt.x - camX));
      const sy = Math.max(60, prompt.y - 118 + Math.sin(this.animClock * 4.5) * 3);
      this.promptContainer.position.set(sx, sy);

      this.promptBg.clear();
      this.promptBg
        .rect(-bw / 2, -bh, bw, bh)
        .fill({ color: 0x0a0c10, alpha: 0.86 })
        .rect(-bw / 2, -bh, 3, bh)
        .fill({ color: 0xe6323e, alpha: 0.96 })
        .rect(-bw / 2, -1, bw, 1)
        .fill({ color: 0xffffff, alpha: 0.25 });
      this.promptTitle.position.set(-this.promptTitle.width / 2, -bh + 5);
      this.promptSub.position.set(-this.promptSub.width / 2, -bh + 22);
    } else {
      this.promptContainer.visible = false;
    }

    // 2. Dynamic Tactical Crosshair (Scheme III: stark white + subtle red reload/center dot)
    const cg = this.crosshairGraphics;
    cg.clear();
    if (p.aiming && !p.dead) {
      const cx = p.x + p.aimOffsetX - camX;
      const cy = p.y - 52 + p.aimOffsetY;
      const gap = 8 + p.crosshairSpread * 62;
      const len = 9;
      const col = p.reloading ? 0xf5c445 : 0xf8fbff;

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
  }
}

export { ITEM_DEFS, MONSTER_SPECS };
