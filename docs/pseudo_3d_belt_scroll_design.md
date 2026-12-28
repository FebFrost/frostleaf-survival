# 伪 3D 平面化（2.5D Belt-Scroller）架构与改动范围设计文档

> 文档版本：v1.1（已完成实施与走查验收）  
> 日期：2026-12-25  
> 参考范式：《热血物语》《双截龙》《怒之铁拳》2.5D 带状卷轴地面平面体系  

---

## 1. 改造目标与核心坐标体系

将现有纯 2D 横版单线地面（`y = floorY`）全面升级为 **2.5D 伪 3D 平面（Belt-Scroller）**，使玩家、怪物、道具、跳台与光照在真实纵深平面上交互。

### 1.1 三轴世界坐标 `(x, z, alt)`

| 轴向 | 定义 | 数值范围 | 屏幕投影映射 |
|---|---|---|---|
| **`x`** | 横向街道/走廊位置 | `0 .. zone.width` | `screenX = x - cameraX` |
| **`z`** | 地面纵深位置（远端墙脚 → 近端前缘） | `zone.zMin .. zone.zMax` | 地面基准线 `groundScreenY = z` |
| **`alt`** | 离地高度（跳跃/高台高度） | `>= 0` | 实体视觉位置 `screenY = z - alt` |

- **深度排序（Z-Sorting）**：世界层所有实体、怪物、道具、交互点、立体跳台、门框、阴影统一按 `zIndex = z` 排序（近处自然遮挡远处）。
- **纵深透视缩放**：`depthScale(z) = 0.88 + 0.16 * ((z - zMin) / (zMax - zMin))`，远端 `0.88×` → 近端 `1.04×`，在保持像素清晰的前提下呈现真实空间远近感。
- **阴影锚定**：地面阴影固定贴合在 `(x, z - supportAlt)`，跳跃时阴影缩小变淡且不随人物起飞，提供精确落点参照。
- **操作映射升级**：
  - `A / D` 或 `← / →`：横向移动（`vx`）
  - `W / S` 或 `↑ / ↓`：**纵深前后移动**（`vz`，速率为横向的 `0.62×`，斜向归一化防超速）
  - `Space` 起跳，走离 X/Z 边缘自然下落，站在跳台上按 `C + Space` 或 `左 Ctrl + Space` 可穿台下落。

---

## 2. 10 个场景纵深长度与定制透视地面规划

根据各区域空间语义差异化配置可行走纵深区间（`zMax <= 658`，确保角色脚底始终位于底部紧凑武器栏上方，无遮挡）：

| 区域 ID | 场景名称 | 空间类型 | `zMin .. zMax` | 纵深跨度 | 透视地面素材 (`public/assets/grounds/`) |
|---|---|---|---|---|---|
| `base_exterior` | 罗德岛前沿驻地 | 室外前哨庭院 | `496 .. 656` | **160 px** | `ground_outpost.png`（雪覆碎石庭院 + 车辙 + 边缘护石） |
| `base_1f` | 罗德岛办事处 1F | 室内补给大厅 | `516 .. 650` | **134 px** | `ground_base_indoor.png`（暖灯反光工业地砖 + 警示条） |
| `base_2f` | 罗德岛办事处 2F | 室内战术工坊 | `520 .. 648` | **128 px** | `ground_base_indoor.png` |
| `base_roof` | 办事处天台哨塔 3F | 室外高台 | `504 .. 624` | **120 px** | `ground_roof.png`（积雪水泥天台 + 金属排水格栅） |
| `frost_forest` | 霜冻松林 | 室外宽雪原林道 | `474 .. 658` | **184 px** | `ground_forest.png`（深雪冻苔林间泥径 + 树根雪辙） |
| `desolate_highway` | 荒废雪原公路 | 室外宽双车道 | `466 .. 658` | **192 px** | `ground_highway.png`（龟裂积雪双车道沥青 + 斑驳黄线） |
| `ruined_village` | 霜叶村废墟 | 室外村落土路 | `480 .. 658` | **178 px** | `ground_village.png`（霜雪碎石土路 + 车辙残木） |
| `village_house` | 霜叶村屋（双层立体） | 室内老屋木地板 | `524 .. 646` | **122 px** | `ground_house.png`（做旧积灰裂纹木地板） |
| `abandoned_hospital` | 沦陷医疗中心 | 室内医院长廊 | `528 .. 646` | **118 px** | `ground_hospital.png`（冷青破损方砖走廊 + 碎玻璃积雪） |
| `underground_bunker` | B1 地下避难所 | 室内狭窄地下通道 | `536 .. 644` | **108 px** | `ground_bunker.png`（重型铆接钢格栅 + 潮湿混凝土） |

> 视觉衔接策略：背景图（`bg_*.png`）纵向精准对齐至 `zMin` 墙脚/地平线处，下方由水平无缝平铺的透视地面贴图（`ground_*.png`）精确覆盖 `[zMin, 720]`，并在 `zMin` 处叠加柔和环境光遮蔽（AO）墙脚阴影，消除背景墙与地面的生硬割裂感。

---

## 3. 第三轴（Z 轴）全系统判定规则

### 3.1 跳台（2.5D 立体平台）
- `PlatformDef` 升级为 `{ x, width, zMin, zMax, height, style }`（`height` 为离地高度）。
- 仅当玩家同时满足 `x ∈ [plat.x - 10, plat.x + plat.width + 10]` **且** `z ∈ [plat.zMin, plat.zMax]` **且** 下落穿过 `alt = plat.height` 时落于跳台顶面；
- 玩家可在跳台后方（`z < plat.zMin`，被跳台遮挡）或前方（`z > plat.zMax`，遮挡跳台）自由穿行；
- 站在跳台上走离任意 X 或 Z 边界时平滑下落至地面。
- 按匀加速公式求出下落穿过台面的时刻，检查该时刻和帧末的平面位置。普通跳约 88 px，疾跑跳约 119 px。公路 106 px 和医院 112 px 的跳台可从地面疾跑跳上。避难所可从右侧 92 px 台面左缘向左疾跑跳到 136 px 中台，公路可从 68 px 车顶向右后方跳到 146 px 高台。

### 3.2 近战、远程与手榴弹第三轴判定
- **近战攻击**需同时满足水平攻击距离、纵深厚度（斧 38 px、撬棍 30 px）和高度差上限 64 px。
- **远程枪械**按子弹在本帧剩余寿命内的轨迹检查三轴相交，命中最先碰到的目标。纵深允许偏差 36 px，高度区间为 `[m.alt - 8, m.alt + m.height + 10]`。
- **手榴弹**中心降至 6 px 时反弹，向下撞击速度超过 145 px/s 且引信未到期才播放反弹声。爆炸要求 `hypot(Δx, Δz * 1.45) <= GRENADE_RADIUS` 且高度差不超过 130 px。安全区中立角色免受三类攻击伤害。

### 3.3 怪物 AI 与怪物 UI 第三轴适配
- 高度差不超过 120 px 才能新索敌，追击或台下待机时放宽至 138 px。超过 138 px 后脱战，也不能触发跨门追击。平面贴近但高度差超过 56 px 时停止跑动并保留目标，恢复追击不会重复触发索敌声。近战起手和命中均检查 56 px 高差。
- 怪物实体新增 `z, vz, alt, vAlt, laneOffset`；索敌追击时在 `(x, z)` 平面双轴逼近玩家，多怪围攻时自动错开微弱纵深防完全重叠；攻击前需对齐至 `|m.z - p.z| <= 32` 且 `|m.alt - p.alt| <= 56`；
- 怪物 UI（血条、攻击前摇红色 `!` 预警、生还者 `[E]` 标识、地面落点阴影）均挂载于怪物 Z-Sorted 节点内，随 `depthScale(m.z)` 缩放并随 `m.alt` 抬升，确保高低与前后遮挡关系清晰无错位。

### 3.4 拾取、搜刮、设施与出入口第三轴判定
- **掉落物拾取**按下落前的高度寻找支撑面，避免低帧率穿台。拾取要求 `hypot(Δx, Δz * 1.35) <= PICKUP_RADIUS` 且 `|Δalt| <= 56`。
- **密码箱**提交时再次检查当前交互目标，离开范围后无法远程开箱。
- **交互点（箱子/密码箱/松动地板/终端/工作台/商人/医疗床/NPC）**：均赋予显式 `(x, z, alt)` 坐标，按 2.5D 椭圆距离与高度差触发 `[E]` 提示与交互；
- **出入口**：
  - `door / stairs_up / stairs_down / hatch` 贴靠背景墙脚（`z = zone.zMin + 10`），需走近后墙按 `[E]`；
  - `edge`（左右跨区边界）覆盖整个纵深带 `[zMin, zMax]`，玩家在任意纵深行进到路端均可按 `[E]` 跨区。

---

## 4. 代码与资产改动范围清单

| 模块 | 文件 | 改动摘要 |
|---|---|---|
| 类型定义 | `src/core/types.ts` | 新增 `z, vz, alt, vAlt`, `ZoneDef.zMin/zMax/groundPlane`, `PlatformDef` 3D 体积字段与扩展存档字段 |
| 参数配置 | `src/data/config.ts` | 新增 `Z_SPEED_RATIO`, `MELEE_Z_RANGE`, `BULLET_Z_TOLERANCE`, `PICKUP_Z_SCALE` 等第三轴常量 |
| 场景配置 | `src/data/zones.ts` | 为全部 10 个区域设定差异化 `zMin..zMax`、`groundPlane` 及各平台/道具/交互点/怪物的 `z` 坐标 |
| 输入控制 | `src/engine/input.ts` | 拆分 `moveZ`（`W/S`、`ArrowUp/ArrowDown`）与 `jumpJustPressed`（仅 `Space`） |
| 怪物与核心逻辑 | `src/core/monster.ts`, `src/core/world.ts` | 三轴物理、立体跳台碰撞、Z 轴战斗/爆炸/拾取/交互/追击 AI、存档读写兼容 |
| 2.5D 渲染器 | `src/engine/renderer.ts` | 透视地面平铺、背景对齐 `zMin` + 墙脚 AO、全场景 `sortableChildren` Z-Sort、纵深缩放、3D 跳台绘制、光照/阴影/准心适配（并顺手修复近战弧线 `beginPath`） |
| 界面与文档 | `src/ui/hud.ts`, `README.md`, `REMAKE_PROGRESS.md` | 更新操作提示（`WASD` 平面移动 + `Space` 跳跃）、记录伪 3D 改造进度 |
| 美术资源 | `public/assets/grounds/*.png`, `scripts/generate_25d_grounds.py` | 调用本地 Krea 2 图像模型生成并处理 9 张水平无缝平铺伪 3D 透视地面贴图（`1024×256`） |
| 自动化测试 | `tests/simulation.test.ts` | 新增 Z 轴移动与夹紧、Z 轴近战/射击隔离、2.5D 立体跳台落脚与 Z 轴走离下落、Z 轴拾取隔离单测（共 12/12 通过） |

---

## 5. 首轮实施与验收记录

- **素材生成**：云端 Nano Banana 遇到临时 503 不可用、MOSS 参考背景图出现建筑穿帮后，切换至本机 **Krea 2 (`:8210`)** 纯满帧 45° 透视地面生成并自动做左右无缝过渡，一次性产出全部 9 张干净透视地面贴图，人工复核 `assets_raw/grounds_25d_krea/grounds_inspection_sheet.png` 全通过。
- **渲染与美术打磨**：
  - 统一 `depthContainer (sortableChildren = true)` 按 `computeEntityZIndex` 精确处理“跳台后方被遮挡 / 跳台前方遮挡跳台 / 站立跳台顶面及顶面物资箱正常叠加”全部四种深度关系；
  - 测量全部道具 PNG 的透明底边并引入 `PROP_ANCHOR_Y` 映射表，使箱子、病床、工作台、门框等严丝合缝贴地；
  - 升级混凝土支柱高台、锈蚀雪顶废车跳台与交叉桁架钢栈道绘制；
  - 在 `worldFxGraphics` 斩击弧与换弹圆环绘制前显式 `moveTo`，彻底修复 [GitHub Issue #1](https://github.com/FebFrost/frostleaf-survival/issues/1) 的近战挥斧斜线连至左上角问题。
- **自动化与实机验收**：
  - `pnpm test`：12/12 通过（覆盖原 8 项核心回归 + 4 项新增三轴测试）；
  - `pnpm build`：TypeScript 严格校验与 Vite 生产打包 0 错误；
  - 隔离沙盒浏览器走查 4 类典型纵深场景（`base_exterior` 160px / `desolate_highway` 192px / `abandoned_hospital` 118px / `underground_bunker` 108px），验证 W/S 纵深移动、跳跃上台、枪战/近战、怪物 UI 与手电光照，0 控制台错误、0 资源加载失败。
