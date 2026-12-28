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

## 5. 静物增补与验收（2026-12-27）

第 2、4 节保留原批次统计。本次再替换 6 张，合计 28 张 HD 贴图。新增贴图全部使用线性采样，四周透明边各 2 px。下表显示尺寸含边距，实际绘制还会乘以所在位置的纵深缩放。

| 文件 | 来源 | 贴图 px | 显示 px | 纵向锚点 |
| --- | --- | ---: | ---: | ---: |
| bed.png | ImageGen 同板补绘，基地治疗床与废屋同尺寸 | 256×79 | 192×59.25 | 77/79 |
| table.png | ImageGen 同板补绘，四处木桌共用 | 236×96 | 106.2×43.2 | 94/96 |
| doorway_door.png | MOSS door_v1，仅用于室外入口 | 269×292 | 161.4×175.2 | 290/292 |
| scavenge_crate.png | MOSS crate_v2，搜空后透明度 0.38 | 136×76 | 68×38 | 74/76 |
| safe_open.png | ImageGen，沿用 safe_locked 外轮廓 | 95×126 | 46×61 | 0.984 |
| floorboard_pried.png | ImageGen，沿用 floorboard_loose 外轮廓 | 186×56 | 91×26 | 0.964 |

### 室内比例复核

行军床长度约为桌长的 1.81 倍，医院两张病床同步调至 168.7×84。废屋、医院、基地一层直接使用墙绘中的门。`src/engine/roomDoors.ts` 将门中心对准出口，门槛对准地面，只重复无门的窗墙区域。路障木板在破坏时移除。室内出口坐标与交互范围保持原值。

### 动态效果

`src/engine/stillLifeEffects.ts` 为每种效果缓存 6 帧 Pixi GraphicsContext，沿用底图锚点和缩放。篝火以 12 fps 播放，绿灯与现有信标光柱同步，每 π/3 秒循环，情报终端 CRT 扫描线以 6 fps 播放。换区时移除旧叠层，保留共享帧。

### 验收

- `python tests/test_still_life_assets.py` 检查尺寸、边距、开闭态透明轮廓及内部变化，2/2 通过。
- `npx vitest run tests/stillLifeEffects.test.ts` 检查循环、位置、翻转和跨区清理，3/3 通过。`npx tsc --noEmit` 通过。
- 无头 Chrome 直接调用游戏渲染器，遍历 10 张地图并回访基地外和废屋。7 个保险箱或暗格节点切换开闭态时坐标、尺寸、锚点稳定。强制显示信标后跨区未重复挂载。

近战挥砍飞线问题由机制组单独复核，见 GitHub Issue #1。

## 6. 场景素材实验室与第一轮复核

在项目目录运行 `npm run dev`，在本地 Vite 地址后加 `/prop-lab.html`。该页是开发工具，使用内存存档。左侧按地图筛选 26 类素材，95 个预览入口含开闭态、模拟空投和同类素材的不同位置。

- **比例台**以霜叶 V2 为参照，按实际尺寸比显示两件素材。滑杆试调保存在当前地址的浏览器本地存储，可导出百分比 JSON。保险箱与地板的开闭态分别共享试调比例。平台在比例台上是尺寸示意。
- **实机场景**使用项目当前渲染器和正式参数，可切换夜间、搜空、路障、落点标记和站上平台。试调值不自动应用到地图。渲染预览不推进战斗模拟。

下列显示尺寸覆盖第 2 节的历史记录。正式数值取自 `src/data/zones.ts` 和 `src/engine/propLayout.ts`。

| 类别 | 当前尺寸或处理 |
| --- | --- |
| 工作台、军需柜台、公告板 | 133.2×93.6、140.25×85.8、131.4×115.2 |
| 楼梯、情报终端 | 186.2×165.2、59.4×81.6 |
| 医疗箱、保险箱、暗格、信标 | 64×46、47.5×63、93×28、59.5×58 |
| 公路载具 | 明确指定 SUV 与轿车，宽 224 / 248，等比缩放，贴图顶部对准可站立带中线 |
| 天台暗格 | 按 148 px 高度绘制在高台上，搜空后保持高度 |
| 路灯与篝火 | 根据图中灯泡、火芯、镜像和景深校准光源。移开被平台挡住的三盏灯 |
| 场景 | 调整医院桌位，给路牌增加方向标识，补齐台面底色，按镜头行程计算背景覆盖范围 |

回归测试运行 `npx vitest run tests/propLayout.test.ts tests/roomDoors.test.ts tests/stillLifeEffects.test.ts` 及 `python tests/test_still_life_assets.py`。
