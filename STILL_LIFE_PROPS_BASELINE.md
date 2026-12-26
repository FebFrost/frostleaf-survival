# Frostleaf Survival · 静物素材与 2.5D 场景结构基准文档

- **基准日期**：2026-12-26
- **资产与代码基线 Commit**：`e6fb60b`（`feat(art,world): adopt HD-2D still-life props, sprite vehicles, and 2.5D aligned platforms`）
- **验证状态**：`Vitest 17/17` 通过、`tsc && vite build` 零报错、实机浏览器核验 `0` 控制台报错 / `0` 资源加载失败。

---

## 1. 核心比例尺基准（以实装主角 Frostleaf V2 为 1:1 原点）

本作所有静物、建筑构件与载具的显示尺寸，均以当前游戏实装主角 **Frostleaf V2** 作为统一视觉标尺：

| 参考角色 | 贴图路径 | 原图尺寸 | 实机缩放 | 脚底→头顶可见身高 | 说明 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **霜叶 V2（基础装）** | `public/assets/characters/frostleaf_v2/base/idle/idle_0.png` | `256×256` | `0.51` | **`106.6 px`** | **全项目静物 1:1 比例尺基准** |
| **霜叶 V2（大衣装）** | `public/assets/characters/frostleaf_v2/coat/idle/idle_0.png` | `256×256` | `0.51` | **`111.7 px`** | 寒冷外装略高 5px |
| *旧版霜叶（已弃用作尺）* | `public/assets/characters/frostleaf_idle_0.png` | `96×128` | — | *`85.8 px`* | 早期挑选页误用导致道具显得偏大，现已全面替换为 V2 |

### 关键比例校准原则
1. **严格锁定原生宽高比**：所有新导入的 `public/assets/props/*.png` 均按真实裁切内容宽高比导出，渲染层（`zones.ts` / `renderer.ts`）设置 `width / height` 时与贴图宽高比完全一致，杜绝拉伸或压扁。
2. **2× 视网膜导出 + `linear` 采样**：高密 HD-2D / 厚涂贴图按目标实机尺寸的 **2×** 以 `LANCZOS` 缩放导出，四周保留 **2px 透明防渗边**，在 `renderer.ts` 中加入 `ADOPTED_HD_PROPS` 使用 `scaleMode = 'linear'`，与 `frostleaf_v2` 保持一致的边缘平滑度。
3. **背景体量协调**：
   - 路灯按真实室外公共设施拉高至 **`106×264 px`**（后排景深下约 `2.2×~2.4×` 人物身高），匹配哨塔围墙与背景电线杆体量，并同步将路灯动态光源 `y` 抬升到灯罩处；
   - 油桶与篝火桶统一为同套 55 加仑钢桶粗细（油桶 `56×68 px`，篝火桶含火焰 `58×98 px`）；
   - 前景 `tree` 贴图已升级并保留在资产库中，但因室外背景已包含高大雪松林，为避免近景小树比例穿帮，已从当前 3 张室外地图摆放中移除，留待后续需要独立单棵树的场景复用。

---

## 2. 已实装 HD-2D 资产总表（22 个贴图文件）

### 2.1 静物与交互设施（16 项）

| 资产 ID | 文件 | 来源模型 | 导出尺寸 (px) | 实机显示尺寸 (px) | 相对人高 | `PROP_ANCHOR_Y` | 实装状态 / 备注 |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `street_lamp` | `street_lamp.png` | Nano Banana 3 | `138×343` | `106×264` | `2.47×` | `0.994` | 室外前哨/公路/松林/天台，光源已对齐灯头 |
| `campfire` | `campfire.png` | Nano Banana 3 | `145×244` | `58×98` | `0.92×` | `0.992` | 穿孔锈铁篝火桶，与 `barrel` 同套材质语言 |
| `barrel` | `barrel.png` | Nano Banana 3 | `134×162` | `56×68` | `0.64×` | `0.988` | 55 加仑蓝灰锈蚀油桶 |
| `rock` | `rock.png` | Nano Banana 3 | `181×92` | `98×50` | `0.47×` | `0.978` | 覆雪碎混凝土与弯折钢筋堆 |
| `bush` | `bush.png` | Krea 2 | `157×112` | `84×60` | `0.56×` | `0.982` | 冻霜枯枝灌木 |
| `tree` | `tree.png` | Nano Banana 3 | `218×340` | *(107×168)* | *(1.58×)* | `0.994` | **资产已升级并保留，地图中暂移除** |
| `workbench` | `workbench.png` | Nano Banana 3 | `222×156` | `109×76` | `0.71×` | `0.987` | 基地 2F 制作台（台钳+工具箱+暖光台灯） |
| `service_counter` | `service_counter.png` | Nano Banana 3 | `255×156` | `126×76` | `0.71×` | `0.987` | 基地 1F 商贩柜台（青色提灯+弹药箱） |
| `quest_board` | `quest_board.png` | Nano Banana 3 | `219×192` | `108×94` | `0.88×` | `0.990` | 基地 1F 任务悬赏公告板 |
| `hospital_bed` | `hospital_bed.png` | Nano Banana 3 | `241×120` | `118×58` | `0.54×` | `0.983` | 废弃医院走廊锈病床 |
| `stairs` | `stairs.png` | Krea 2 | `266×236` | `131×116` | `1.09×` | `0.992` | 基地 1F/2F/天台/地堡侧视钢木楼梯 |
| `safe_locked` | `safe_locked.png` | MOSS Image | `95×126` | `46×61` | `0.57×` | `0.984` | 加密机械保险箱（开启切图时锁定宽高清不缩小） |
| `medical_supply_crate` | `medical_supply_crate.png` | MOSS Image | `128×92` | `62×44` | `0.41×` | `0.978` | 医疗应急物资箱（红十字+顶警示灯） |
| `floorboard_loose` | `floorboard_loose.png` | Nano Banana 3 | `186×56` | `91×26` | `0.24×` | `0.964` | 撬动松动地板暗格（微露蓝光，开启切图锁定尺寸） |
| `lore_note` | `lore_note.png` | Nano Banana 3 | `99×136` | `48×66` | `0.62×` | `0.985` | 军用复古情报数据终端台 |
| `supply_beacon` | `supply_beacon.png` | Nano Banana 3 | `119×116` | `58×56` | `0.52×` | `0.983` | 空投绿色信标补给箱 |

### 2.2 平台与废弃载具结构件（6 项）

| 纹理 Key | 文件 | 来源模型 | 导出尺寸 (px) | 用途与拼接规则 |
| :--- | :--- | :--- | :---: | :--- |
| `prop_platform_steel_top` | `platform_steel_top.png` | 程序化配套 Krea 2 色板 | `128×64` | 2.5D 钢制/混凝土平台顶面无缝钢格栅（铺满 `[deckBackY..deckFrontY]`） |
| `prop_platform_steel_face` | `platform_steel_face.png` | Krea 2 (`platform_v1` 切带) | `360×42` | 钢制/混凝土平台前立面铆钉黄黑警示钢梁（从 `deckFrontY` 下挂 `22px`） |
| `prop_platform_wood_top` | `platform_wood_top.png` | 程序化配套 Krea 2 色板 | `128×64` | 2.5D 木质平台顶面无缝木板（铺满 `[deckBackY..deckFrontY]`） |
| `prop_platform_wood_face` | `platform_wood_face.png` | Krea 2 (`platform_v2` 切带) | `360×38` | 木质平台前立面铁包角木大梁（从 `deckFrontY` 下挂 `20px`） |
| `prop_vehicle_suv` | `vehicle_suv.png` | Krea 2 (`vehicle_v1`) | `484×241` | 荒废公路废弃雪顶越野车（与轿车按 `x` 坐标交替出现） |
| `prop_vehicle_sedan` | `vehicle_sedan.png` | Krea 2 (`vehicle_v2`) | `504×176` | 荒废公路废弃老式旅行车 |

---

## 3. 2.5D 纵深平台与载具渲染架构改造

在 `src/engine/renderer.ts` 的 `drawPlatformPrism()` 中，彻底移除了旧版纯色矢量矩形/圆形绘制，并解决了纯侧视整图直接贴在 2.5D 纵深平台上导致的「人物踩在前梁/半空」及「截断双腿」问题：

1. **三层几何严格对齐**：
   - **可站立顶面层（`[deckBackY .. deckFrontY]`）**：使用 `TilingSprite` 按 `deckDepth = zMax - zMin` 完整铺满整个可行走纵深带；确保霜叶无论贴近后沿、居中还是贴近前沿站立，脚底与影子始终稳稳落在顶面材质上。
   - **前立面大梁（`[deckFrontY .. deckFrontY + faceH]`）**：使用从 Krea 2 平台原图裁出的纯水平梁带纹理，按 `faceH / tex.height` 等比水平平铺，在 `680px` 超宽室内阁楼（`village_house`）上也不会出现横向拉伸。
   - **连续落地立柱（`[deckFrontY + faceH - 2 .. zMax]`）**：立柱顶部嵌入大梁下沿 2px 并笔直落地至 `zMax`，宽平台每 `~230px` 自动增加中间承重立柱。
2. **室内外环境自适应**：仅 `zone.zoneType === 'outdoor'` 在平台后沿绘制霜雪边；室内木阁楼（`village_house` 等）保持纯木结构，不出现违和的室内积雪。
3. **废弃车辆碰撞带校准**：在 `src/data/zones.ts` 的 `desolate_highway` 中将两辆车的可站立纵深收窄至 `34px`（与车顶实际宽度一致），并加宽平台至 `224px` / `248px` 匹配车体原生宽高比。

---

## 4. 多模型适配度数据统计与后续管线规范

本轮针对 **18 项静物 × 4 模型（72 张候选）** + **基础结构件（车/平台）** 进行了全量横评与实机筛选：

| 模型 | 运行环境 | 18 项静物最终采纳 | 结构件采纳 | 本地平均耗时 | 适配结论与分工建议 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Nano Banana 3** | 云端（2×3 图集） | **12 / 18 (66.7%)** *(含 campfire)* | — | ~15s / 6张 | **静物绝对主力**。像素粒度、描边粗细、冷雪光效与本作背景及霜叶 V2 最融合；2×3 图集天然保障同场景多道具风格统一。 |
| **Krea 2** | 本地 `:8210/:8209` | **2 / 18 (11.1%)** (`bush`, `stairs`) | **4 项** (车×2, 平台梁×2) | **7.8s / 张** | **自然植被、大型建筑构件与载具主力**。体积感与材质厚重度极佳，适合灌木、楼梯、废弃车辆与大型金属/木梁结构。 |
| **MOSS Image** | 本地 `:8220/:8219` | **2 / 18 (11.1%)** (`safe_locked`, `medical_supply_crate`) | — | **5.0s / 张** | **硬核工业/军械容器专精**。纯文生图（不挂载场景参考图）正侧视最稳、出图最快、零云端额度消耗，适合反复抽卡迭代金属箱/保险箱/防爆门。 |
| **Anima** | 本地 `:8200/:8199` | **0 / 18 (0.0%)** | — | **3.9s / 张** | **不用于本作静物线**。高饱和赛璐璐描边与 3/4 透视倾向与低饱和冷雪写实像素风格冲突。 |
| *Qwen 2.1 / Z-Image* | 本地 | *跳过* | — | — | 16GB 显存下 Qwen 2.1 单图耗时过长（>75s）；Z-Image 本地 `safetensors` 加载器触发 PyO3 Panic。 |

### 已沉淀的可复用自动化脚本（`scripts/`）
- [run_still_life_benchmark.py](file:///F:/AntiGravityWorkingDirectory/frostleaf-survival/scripts/run_still_life_benchmark.py)：18 项静物多模型批量调度、精确 `/history/{prompt_id}` 拉取（彻底杜绝与用户并发出图撞文件）、显存自动释放（`/free`）。
- [reslice_nanobanana_still_life.py](file:///F:/AntiGravityWorkingDirectory/frostleaf-survival/scripts/reslice_nanobanana_still_life.py)：2×3 图集**连通域聚类切分**（替代等分网格，彻底解决宽道具越界串位）+ 高亮绿信标防误抠。
- [cleanup_still_life_chroma.py](file:///F:/AntiGravityWorkingDirectory/frostleaf-survival/scripts/cleanup_still_life_chroma.py)：针对 Krea 2 暖黄绿幕镂空残留的二次清理，并对 `lore_note` / `supply_beacon` / `service_counter` 启用仅外边界漫水抠图以保护绿屏 CRT 与发光信标。
- [adopt_still_life_picks.py](file:///F:/AntiGravityWorkingDirectory/frostleaf-survival/scripts/adopt_still_life_picks.py) & [adopt_structural_and_scale_v2.py](file:///F:/AntiGravityWorkingDirectory/frostleaf-survival/scripts/adopt_structural_and_scale_v2.py)：按 2× 视网膜规格与 2px 透明防渗边批量导入正式游戏目录并输出精确 `PROP_ANCHOR_Y`。
- [slice_platform_bands.py](file:///F:/AntiGravityWorkingDirectory/frostleaf-survival/scripts/slice_platform_bands.py)：将侧视平台素材切分为 2.5D 可平铺顶面与前立面大梁贴图。

---

## 5. 后续待补齐清单（下一阶段基准）

以下仍沿用早期原版贴图或尚未做动态帧，可在后续批次按本基准管线定向补齐：

1. **未替换的 2 项静物**：`bed.png`（营地行军床）、`table.png`（废屋木桌）—— 建议用 **Nano Banana 3** 单批次同板补绘。
2. **基础结构剩余 2 项**：`doorway_door.png`（进出建筑大门）、`scavenge_crate.png`（常规搜刮木箱）—— 已在本地 `props-compare.html` 有现成 MOSS / Krea 2 候选可直接挑选合入。
3. **交互开启态配套贴图**：`safe_open.png`（保险箱开启态）、`floorboard_pried.png`（地板撬开态）—— 目前开启时已做尺寸锁定防止缩小，后续可基于已采纳的 `safe_locked` / `floorboard_loose` 生成配套开启态。
4. **可选动态序列帧**：`campfire` 火焰摇曳、`supply_beacon` 绿灯脉冲、`lore_note` CRT 扫描线（4~6 帧循环动画）。
5. **已知独立 Issue**：近战挥砍 `g.arc` 飞线问题已归档至 GitHub Issue #1（`09adf5c` 后可独立复查关闭）。
