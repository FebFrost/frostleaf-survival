# 白线末班车 · 沿线生物

## 接入和战斗

在区域的 `initialSpawns` 或 `nightSpawnKinds` 使用 `clacker`、`wisp`。默认敌对，地面出生无需填写 alt。沿用 `createMonster`、威胁倍率、玩家护甲和无敌时间、击杀记录、经验与掉落系统。

| 类型 | 基础生命 / 伤害 | 玩家应对 | 掉落 |
| --- | --- | --- | --- |
| 扣轨蟹 | 116 / 21 | 靠近同排后抬钳 0.68 秒，沿橙色箭头横冲至多 280 像素。沿景深走出左右各 24 像素的预警带即可躲开。起冲后受击仍继续前进，撞中或冲完有急停空档。 | 材料、.45 弹药 |
| 鸣灯蛾 | 42 / 12 | 在离地 40–52 像素处振翅，亮灯 0.85 秒。光圈锁定蓄力开始时的位置。离开原射线或打断蓄力可避开冷光弹。 | 材料、药品 |

行为在 `src/core/railEnemies.ts`，动作、警告和冷光弹在 `src/engine/railEnemyArt.ts`。测试可用 `npx vitest run tests/railEnemies.test.ts tests/characterSprites.test.js`。

## 素材

使用内置 ImageGen 生成原创透明底稿及动作表。原图按仓库规则留在本地忽略目录。实机加载 `public/assets/white_line_creatures/` 内的 256 × 256 RGBA PNG，按右向姿势分帧，水平锚点 128。用透明画布对齐脚底或灯眼，保留振翅下拍空间。

- `assets_raw/white_line_compare/imagegen.png` 是原始对照图，对应 `clacker_idle.png`。
- `assets_raw/white_line_creatures/clacker.png` 从左到右逐行对应 `clacker_{step1,step2,brace,dash,stop,dead}.png`，脚底锚点 242。
- `assets_raw/white_line_creatures/wisp.png` 逐行对应 `wisp_{up,mid,down,cast}.png`，锚点 210。振翅按上、中、下、中循环。
- `assets_raw/white_line_creatures/wisp_finish.png` 对应 `wisp_{recoil,dead}.png`。死亡时先收翅下落，随后切换熄灯帧。

## ImageGen 提示词

### 扣轨蟹底稿

Original 2.5D HD pixel-art survival game sprite of a compact mutant railway crab, right-facing full body strict side profile. Domed steel-blue boiler shell with small worn ochre railway safety stripes, a single warm amber lamp eye, two large folded rail-clamp pincers and six short dark jointed feet. Chunky silhouette, hand-placed clean pixel clusters, dark ink outline, light snow rim at top. Cute but menacing, worn industrial arctic scavenger. Isolated and centered, feet aligned, no floor or cast shadow, no scenery, no text, no logo, full claws and legs in frame. Transparent background.

### 扣轨蟹动作表，参考底稿

Make a production animation sprite sheet of this exact railway crab, strict RIGHT-facing side view. Landscape 3:2 canvas, EXACTLY SIX isolated crabs in a regular 2 column by 3 row grid with transparent gaps and no lines. Equal scale, whole bodies. Top row two opposite running strides alternating lifted feet and planted legs. Middle left crouching low to charge with pincers raised and open, middle right lunging with pincer snapped shut. Bottom left brakes hard on splayed legs, bottom right dead collapsed on belly, legs curled and lamp dark. Keep SAME colors, pixel style and machinery. No ground, no lettering, no shadows, transparent background.

### 鸣灯蛾振翅及蓄光

Original 2.5D HD pixel-art survival game enemy animation sheet, 2x2 equal square cells without grid lines, four successive poses of ONE identical small arctic signal moth flying towards RIGHT in side view. Navy furry rounded thorax, single bright icy cyan lantern eye with brass bezel, two short feathery antennae, glowing turquoise striped abdomen, two broad pale ice-blue wings with bold midnight blue margins, one large turquoise concentric signal spot per wing, tiny dangling hooked legs. Cute yet eerie. Clean stepped clusters, strong ink outline. Top left wings high vertical, top right wings swept back diagonal, bottom left wings flapped down low, bottom right casting pose wings wide and eye shining white. Center same sized body in each quadrant with ample clear margins, all parts in frame, no overlap, no ground, no shadow, no text, transparent background.

### 鸣灯蛾收翅和倒地，参考振翅表

Same original icy cyan lantern moth enemy, right-facing side view, production pixel sprite sheet. Two poses only side by side in a horizontal wide image 2:1, two equal cells with clear margins. LEFT: recoil after firing, eye dim cyan, wings swept tightly back. RIGHT: dead moth lying on its side on ground, crumpled folded wings, legs curled, brass lamp eye completely dark, extinguished abdomen, antennae drooping. Preserve original design, scale, navy outline and style. Full bodies isolated on transparent background, no scenery, no marks, no floor, no shadow, no projectiles.
