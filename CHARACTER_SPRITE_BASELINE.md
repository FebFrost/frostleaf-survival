# 人物与生物序列帧重绘基准参考文档（CHARACTER_SPRITE_BASELINE）

> 归档日期：2026-12-26  
> 对应基准提交：`53af1d7`（含前期主角双皮肤与扩展提交 `cc5aab3` / `1f82d66` / `ea81898`）  
> 姊妹文档：[STILL_LIFE_PROPS_BASELINE.md](./STILL_LIFE_PROPS_BASELINE.md)（静物道具与 2.5D 跳台基准）、[SCENE_MUSIC.md](./SCENE_MUSIC.md)（六场景配乐）  
> 「白线末班车」玩家更新：**主角双皮肤 18 组动作 212 帧**。加上原四类生物 80 帧，本基准覆盖 292 张 `256×256` RGBA 序列帧。章节新敌人另计。

---

## 1. 阶段成果与资产清单

### 1.1 主角 · 霜叶 v2 双皮肤（`public/assets/characters/frostleaf_v2/`，共 **212 帧**）

两套皮肤严格对齐至统一 **2.8 头身 Q 版比例**（`#04` 大 Q 头、斜体正向 `KEE` 针织帽、修长深色北极狐耳无猫耳绒毛、黑红狐狸纹章耳机、暖淡红灰狐尾、无口罩/无背包、星标护膝 + 红边短裙）：
- **`base`（原始默认皮肤，`#04 / V4-6`）**：灰色无袖战术背心，未穿护甲或手动切回时显示。
- **`coat`（外套皮肤，`#02 / V4-2`）**：红黑冬装连帽外套，在背包装备护甲时（`outfitMode = 'auto'`）自动切换，亦可通过 `V` 键或右上角 `[V]` 图标随时手动切换。

| 动作目录 | 帧数 | 游戏内触发与渲染逻辑（`src/engine/renderer.ts`） |
|---|---:|---|
| `idle` | 4F × 2 | 待机呼吸循环（`4.5 FPS`） |
| `walk` | 8F × 2 | 常态行走 8 帧交替步态（`10 FPS`，仅前摆弯肘、后摆伸展） |
| `run` | 8F × 2 | 疾跑 8 帧大摆臂步态（`13 FPS`，保留腾空微浮感） |
| `jump` | 4F × 2 | 按垂直速度 `vAlt` 驱动：起跳蓄力（`>320`）→ 上升 → 滞空 → 下落 |
| `axe` | 6F × 2 | 1 号槽「霜刃战术手斧」近战挥砍（高举过头时走头部后层避免遮脸） |
| `crowbar` | 6F × 2 | 4 号槽「重型撬棍」红钢鹅颈挥击；撬松动地板 `[E]` 时同步触发 |
| `aim_pistol` | 4F × 2 | 2 号槽 P45 手枪站立瞄准（F0–F1 呼吸，开火后按冷却切 F2/F3 后坐帧） |
| `aim_walk_pistol` | 8F × 2 | 持手枪瞄准移动（`9.5 FPS`） |
| `reload_pistol` | 6F × 2 | P45 换弹：退空匣 → 腰间取新 `.45` 匣 → 装入 → 拍底板 → 拉套筒 → 回瞄（1:1 绑定头顶换弹圆环） |
| `aim_mp5` | 4F × 2 | 3 号槽 MP5 冲锋枪站立瞄准 + 连射后坐反馈 |
| `aim_walk_mp5` | 8F × 2 | 持 MP5 瞄准移动（`9.5 FPS`） |
| `reload_mp5` | 6F × 2 | MP5 换弹：卸弯匣露空井 → 取新 9mm 弯匣 → 锁入 → 经典 HK 拍栓 → 回瞄 |
| `hurt` | 4F × 2 | 受击硬直后仰与举臂护胸（`hurtFlashTimer = 0.32s`） |
| `death` | 6F × 2 | 受创踉跄 → 屈膝 → 倒地伏雪（前 `0.78s` 播完定格，落地阴影加宽，复活前 `0.25s` 淡出） |
| `throw` | 6F × 2 | 成功投雷后 0.27 秒，后摆、前送、甩臂、收势。手雷由原投射物即时显示，动作不延迟发射。 |
| `heal` | 6F × 2 | 快捷键或背包成功治疗后 0.60 秒，取包、抬手、贴身按压、收起。满血或消耗失败不播放。 |
| `land` | 6F × 2 | 从空中接触地面或平台时播放 0.18 秒，展臂、屈膝、回弹。再次离地即结束，保留正在进行的其他动作。 |
| `loot` | 6F × 2 | 物资箱、保险柜或空投成功收取后 0.48 秒，俯身、探手、取回、起身。地板仍用撬棍，阅读线索不触发。 |

![双皮肤动作对照，左列为原待机姿势](./docs/player-actions.png)

`PlayerState.actionPose` 随模拟时间推进。死亡、受击、近战、换弹优先。开火、切武器或进入新区域会清除短动作。动作不锁输入，不改变移速、伤害、治疗量或冷却。搜刮手中的零件仅表示取得物资，实际奖励以背包为准。

### 1.2 四大生物 v2（`public/assets/enemies_v2/`，共 **80 帧**）

#### 人形像素比例与气质验收

- **生还者、感染者、掠夺者沿用主角的 2–3 头身像素比例，直立设计以 2.8 头身为目标。** 保持大头、短躯干、短腿和厚靴。压低可爱感时保留这个比例，禁止以四至六头身的写实人体替代。四足与非人形生物单独校对。
- **测量**。用自然站立的正侧或微侧底图，全高从帽顶到靴底，头高从同一帽顶到下颌。全高除以头高即头身比。帽子与兜帽计入，额外尖刺、兽耳、武器和飘带不计；围巾遮挡时按下颌位置估计。2.8 头身约为头高占全高 36%。前倾、屈膝或倒地帧不单独反推骨架比例。
- **尺寸参照**。在现用 `idle_0.png` 上取 alpha ≥ 128 的占用行，S4 为 y=48–241（194 px），Z3 为 y=45–241（197 px），R3 为 y=40–241（202 px）。在深度系数 1、世界缩放 0.51 时分别约高 99、100、103 px。统一脚底 y=242，先按原尺寸与主角并排检查，再放大看细节。
- **像素语言**。用深色阶梯轮廓、成块阴影和少量亮色辨识身份。旧帧缩放后的外轮廓常见 1–3 px 台阶，不要求每个色块等宽。避免用密集写实纹理、柔光渐变和细碎噪点塑形。
- **气质**。生还者用压低帽檐、疲惫窄眼、遮面围巾、抱臂或护伤姿势表现寒冷与戒备。感染者用不对称破损、前倾肩线、狭长琥珀色眼缝和钩爪或短刃表现威胁。避免腮红、圆亮双眼、笑脸。旧生成脚本中的 `cute`、`friendly`、`warm blush` 不作为本轮表情要求。
- **选型与回放**。本地 `public/compare/north-v3/index.html` 保留底图对比，`sequences/index.html` 为同目录动作台。S10、Z9 沿用原有游戏键，旧 S4、Z3 帧在动作台的 `original` 目录。其余六款使用独立资源目录 `public/assets/north_extra/`。详见第 7 节。

#### 现用动作集

彻底淘汰早期写实丧尸及换色克隆体，统一对齐至与霜叶相同的 `256×256`、`anchor(0.5, 242/256)` 与 `0.51` 世界缩放：

| 生物 (`MonsterKind`) | 定版底图 | 参考原型与预处理 | 动作集与帧数 | 合计 |
|---|---|---|---|---:|
| `zombie`（感染者） | **`Z9`** | 裂盔持刃（白灰兜帽、琥珀眼缝、黑冰尖刺、锈色短刃） | `idle`(4) · `move`(6) · `attack`(6) · `death`(4) | **20F** |
| `hound`（霜原野狗） | **`H2`** | 霜牙（朝右镜像、清除脚底暗影与碎冰、两段式弯折四足） | `idle`(4) · `move`(8) · `attack`(6) · `death`(4) | **22F** |
| `raider`（废土掠夺者） | **`R3`** | 鸡尾酒投掷者/暴徒（补齐帽顶抠图孔、橙袖标、燃烧瓶） | `idle`(4) · `move`(6) · `attack`(6) · `death`(4) | **20F** |
| `survivor`（北境生还者） | **`S10`** | 铁路值守（深蓝帽、红围巾、黄铜扣、斜挎包） | `idle`(4) · `move`(6) · `attack`(4) · `death`(4) | **18F** |

- **状态机映射（`src/engine/renderer.ts -> pickMonsterTexKey`）**：
  - `dead`：`death_0..3`（`0.44s` 内完成倒地并平躺于地面，最后 `0.22s` 淡出）
  - `stun`：复用 `death_0` 受击后仰帧 + 短暂受击高光
  - `windup`：`attack_0..2`（生还者为 `0..1`）前摇蓄力预警
  - `attack`：`attack_3..5`（生还者为 `2..3`）挥砍/飞扑/投掷出招
  - `chase` / `patrol`：`move_0..(N-1)`。霜牙按位移推进 8 帧疾驰，标准速度下追击平均每秒 13.5 帧、巡逻 8.5 帧。掠夺者、感染者、生还者的追击帧率分别为 9.5、8.0、6.5。
  - `idle`：`idle_0..3` 循环
- **补充储备（未入游戏，仅留本地选型）**：`public/compare/creatures_v1/zombie/zombie_Z5..Z8.png` 保留了 4 张末世雪原 Q 版经典丧尸（破损防寒服绷带 / 源石侵蚀冻尸）候选底图，后续需要扩充“普通雪地丧尸”敌种时可直接启用。

---

## 2. 已验证的最优生成模型栈与参数基准

### 2.1 模型与 LoRA 配方（本地 `F:\shared-models`）

下表记录旧版设置。2026-12-27 实测旧 AKchibi 文件的部分交叉注意力权重输入为 768 维，XL 需要 2048 维，ComfyUI 会跳过不匹配的权重。新版 S10 / Z9 使用第 7 节配方。

| 用途 | Checkpoint | LoRA 组合与权重 | 采样参数 | Denoise |
|---|---|---|---|---|
| **主角霜叶动作精修** | `JANKUTrainedChenkinNoobai_v777.safetensors` | `人物-FrostleafIllustrious Lora  v1.1-4.safetensors (0.78)`<br>`画风-AKchibi.safetensors (0.56–0.58)`<br>`画风-pixel-Illustrius.safetensors (0.85)` | `euler` / `normal`<br>`steps=24` · `cfg=5.5`<br>固定种子 `717101` | 武器动作 `0.28`<br>常规动作 `0.30` |
| **生物底图选型（色块轮廓引导）** | `JANKUTrainedChenkinNoobai_v777.safetensors` | `画风-AKchibi.safetensors (0.72)`<br>`画风-pixel-Illustrius.safetensors (0.85–0.90)` | `euler` / `normal`<br>`steps=26` · `cfg=5.5` | `0.68–0.80`（`0.74` 像素块最利落） |
| **生物多动作精修** | `JANKUTrainedChenkinNoobai_v777.safetensors` | `画风-AKchibi.safetensors (0.68)`<br>`画风-pixel-Illustrius.safetensors (0.85)` | `euler` / `normal`<br>`steps=24` · `cfg=5.5`<br>按生物固定种子 | 双足 `0.30`<br>四足奔跑/飞扑 `0.34` |

### 2.2 临时无头 ComfyUI 标准运行与显存纪律
- 使用 ComfyUI 虚拟环境无头启动至 `127.0.0.1:8269`，显式传入 `--extra-model-paths-config <scratch>/models_shared.yaml --disable-auto-launch --disable-all-custom-nodes --offline` 避免自定义节点冲突与自动弹窗。
- RTX 4070 Ti SUPER（16GB VRAM）预热后单帧 `1024×1024` 耗时约 **6–16 秒**；每次批量渲染完毕必须立刻终止临时进程以完全释放显存。

### 2.3 参考源获取与合规边界
- **本地 `.ab` 拆包验证**：本机客户端 `E:\Hypergryph Launcher\games\Arknights\Arknights_Data\StreamingAssets\AB\Windows\` 采用自定义 `lz4ak` 压缩标记，通过开源 `Ark-Unpacker` 的 `decompress_lz4ak` 补丁注入 `UnityPy`（隔离在 scratch 虚拟环境）可无报错解析。
- **PRTS Wiki 礼貌接口**：仅经标准 MediaWiki API（`https://prts.wiki/api.php`）批量低频查询（`>=1.2s` 间隔、声明非商业研究 `User-Agent`、本地缓存）。
- **仓库隔离原则**：一切外部参考图、拆包中间图与选型预览均仅存于 `.gitignore` 忽略目录（`assets_raw/`、`public/compare/`、`public/*.html`），公开仓库 `public/assets/` 中仅入库经本机模型重绘对齐的成品序列帧。

---

## 3. 核心技术规范（确保零闪烁、零漂移）

1. **精确头部图层遮罩保护（Exact Head-Mask Hybrid Compositing）**
   - 2D 骨骼渲染时把头部单独输出到 `head_layer` 提取布尔遮罩并做 `radius=3` 轻度羽化；AI 精修完成后将骨骼原图头部按遮罩回融，在任意姿态（包括 `death` 平躺伏雪、`axe/crowbar` 高举过头）下同时保证 **0 五官/字体闪烁** 与 **0 武器裁切**。
2. **2D 关节骨骼规范**
   - **双足人物**：两段式上臂/前臂（仅前摆上弯、后摆伸展），裙摆与星标护膝覆盖大腿/膝关节接缝；高举武器动作设置 `arm_behind_head=True` 保证脸部完全清晰。
   - **四足生物（霜牙）**：两段式肘/膝弯折（上下段重叠 `6px` 防弯折露缝）+ 8 帧旋转疾驰错相步态（前后左右腿 `22°–35°` 相位差 + 脊柱伸缩俯仰），显著缓解单段直棍腿与顺拐僵硬问题。
3. **统一画布与游戏内归一化标准**
   - 全部角色与生物最终统一归一化至 **`256×256` RGBA**，脚底基线锁死 **`y = 242`**（PixiJS 锚点：霜叶 `124/256, 242/256`，生物 `0.5, 242/256`），统一世界缩放 `0.51`，纹理过滤统一采用 `linear`（`fl_base_*` / `fl_coat_*` / `en_*`）。
   - 站立高度基准（`256×256` 画布内像素）：霜叶 `204px`、掠夺者 `202px`、宿主士兵 `198px`、生还者 `194px`、霜牙 `132px`。
   - `hurt` 与 `death` 序列锚定至对应角色站立 `idle` 的 `(cx_ref, gnd_ref)`，避免受击/倒地瞬间发生水平瞬移。

---

## 4. 关键代码、脚本与提交映射

### 4.1 核心提交记录
- `cc5aab3`：霜叶 v2 双皮肤 9 组基础动作（108 帧）与核心管线脚本。
- `1f82d66`：接入双皮肤切换（`V` 键 / 右上角 `[V]` 图标 / 护甲联动自动穿外套）与 8F/6F/4F 动画状态机。
- `7cb612e`：修复平台脚下野狗高频狂吠（平台高度迟滞死区 + 单怪语音冷却 + 全局 SFX 节流 + Vitest 回归测试）。
- `ea81898`：补齐霜叶 5 组高频双皮肤动作（+56 帧：`crowbar` / `hurt` / `death` / `reload_pistol` / `reload_mp5`）与精确头部图层遮罩。
- `e6fb60b` & `53af1d7`：接入四大生物 80 帧 `enemies_v2` 渲染状态机（含霜牙 8F 两段式疾驰）、4 套生物生成脚本及 `vite.config.ts` 忽略 `assets_raw/` 文件监听防止 Windows `EBUSY` 崩溃。

### 4.2 可复用脚本与本地对比页索引
| 文件 | 作用 |
|---|---|
| `scripts/run_all_actions_2skins.py` | 霜叶双皮肤原 14 组动作骨骼渲染 + ComfyUI 精修 + 精确头部遮罩合成 |
| `scripts/stage_field_actions.py` | 在项目根目录运行 `python scripts/stage_field_actions.py`，从现有 V4 本地骨骼与项目 UI 道具仅重建新增 48 帧和对照图，使用 CPU。依赖旧脚本配置的本地工程路径与 `assets_raw/master_v4_candidates/`。旧版全量归一化脚本会重建输出目录，若执行过它，需最后运行本脚本。 |
| `scripts/stage_game_sprites_v2.py` | 霜叶 164 帧统一归一化至 `256×256`（`y=242`）并输出对齐校验条 |
| `scripts/gen_creature_bases_v1.py` / `v2.py` / `gen_zombie_v2_z5_z8.py` | 四大生物底图生成（纯文生 + 色块轮廓引导）及 `Z5–Z8` 末世雪原丧尸补充 |
| `scripts/run_creatures_anim_v1.py` | 四大生物底图预处理、双足/两段式四足骨骼渲染、ComfyUI 精修与 `enemies_v2/` 归一化入库 |
| `src/engine/renderer.ts` | `FROSTLEAF_V2_ACTIONS`（212F）与 `ENEMIES_V2_ACTIONS` 清单加载、缩放与状态机帧挑选 |
| `src/core/world.ts` / `src/core/types.ts` / `src/engine/input.ts` / `src/ui/hud.ts` | `OutfitSkin` / `OutfitMode`、`KeyV` 切装、撬地板触发撬棍动画、受击硬直 `0.32s` |
| `public/actions.html` / `creatures.html` / `creatures_anim.html`（gitignored） | 本地离线/在线双兼容动作实验室与带 `localStorage` 勾选/备注/导出清单的底图选型页 |

---

## 5. 试错避坑总结（后续迭代不要重复踩坑）

1. **勿用高去噪逐帧直出（如 MOSS `denoise=1.0`）做序列帧**：会导致像素碎裂、丝袜/面部随机闪烁及口罩/背包/猫耳等非设定幻觉；必须走「2D 骨骼定型 + 低去噪 `0.28–0.34` + 头部遮罩锁死」。
2. **勿强行压缩至 `80×80` 或混用 `PixelArt_Perfect_IL`**：内部像素会发脏破碎；保持 `512` 预览 + `256×256` 游戏入库（`linear` 过滤）与 `pixel-Illustrius` 效果最干净。
3. **纯文生易生成杂乱场景底图与多余人物**：生物底图应优先用色块轮廓引导（`img2img`，`denoise=0.70–0.80`）锁定纯 `#00FF00` 绿幕、朝右正侧面与 2.8 头身比例。
4. **本地离线 HTML 预览避开 `file://` CORS 限制**：所有 `*_manifest.json` 必须同步写出一份 `*_manifest.js`（挂载至 `window.__*_MANIFEST__`），并由轮询在内容变化时才重绘 DOM，防止打断用户输入备注。
5. **Windows 下 Vite 监听海量临时图会报 `EBUSY` 退出**：已在 `vite.config.ts` 中配置 `server.watch.ignored: ['**/assets_raw/**']`。

---

## 6. 2026-12-27 接续核验与后续方向

### 6.1 已接入的改动

- 保留双皮肤、Z3 / H2 / R3 / S4 共 244 张 PNG。换武器会中断挥击动画，后坐仅由当前枪械实际开火触发，攻击冷却不变。生还者从中立直接进入死亡时立即隐藏交互提示。
- [霜牙步态](./src/engine/houndGait.ts) 以每只霜牙的实际 X/Z 位移推进，按巡逻、追击各轴的速度系数折算。换速保留相位，停步或攻击后从接地姿态重新起步。以 alpha ≥ 128 的足底下边界为准，帧 0、1、4、5 对齐 y=242，帧 2、3、6、7 保留 12、22、12、17 个纹理像素的离地高度。只偏移精灵，碰撞位置、阴影和 AI 速度不变。
- [战斗特效](./src/engine/combatFx.ts) 使用预计算矢量序列，在 `renderWorldFx` 按粒子寿命取帧。手斧冰刃和撬棍暖色弧光各 9 帧（0.24 秒），按朝向镜像。枪口焰 6 帧（0.105 秒），跟随发射坐标与瞄准角。手雷爆炸 16 帧（0.35 秒），火球从爆点升起，冲击波投影到地面。保留原有火星与瞬时光照，以上帧数不计入 244 张 PNG。
- 专测命令为 `pnpm exec vitest run tests/characterSprites.test.js tests/houndGait.test.ts tests/combatFx.test.ts`。另用无头 Chrome 加载实际 Pixi 纹理，核验双向射击、斩击、空中爆点、霜牙完整循环和粒子回收。

### 6.2 尚未替换的素材与储备

- **四足动物动画天花板说明**：当前两段式 2D 骨骼 + 低去噪重绘已将霜牙从僵硬顺拐提升至 8 帧旋转疾驰，但受限于单视角 3/4 侧前底图（`H2` 原图略偏 3/4 正侧）的 2D 切块形变，肢体透视仍不及逐帧手绘/骨骼 Spine 或正侧面底图。后续若追求更高流畅度，建议：
  1. 先重绘一张**纯 90° 正侧面**的霜牙底图，或引入 ControlNet OpenPose/AnimalPose + 逐帧关键帧手修；
  2. 本地 `public/compare/creatures_v1/zombie/` 内的 Z6、Z8 均已解码核验，为 512×512 透明底 RGBA 候选图。仅作储备，尚无完整动作，未加入加载清单或新增敌种。

篝火和空投信标等场景动态效果由静物组维护，见 [静物基准](./STILL_LIFE_PROPS_BASELINE.md)。

## 7. 北境八款人形序列 · 2026-12-27

四位生还者各 18 帧，四种感染者各 20 帧，共 152 帧。其中 38 帧更新既有角色，114 帧属于六种新增角色。待机、移动、倒地分别为 4、6、4 帧，攻击为生还者 4 帧、感染者 6 帧。

| 编号 | 游戏键 | 实机用途 |
|---|---|---|
| S9 / S10 | `quilter` / `survivor` | 旧棉衣提供材料，铁路值守沿用原生还者交互 |
| S11 / S12 | `traveller` / `worker` | 拄杖旅人提示线索，负伤工人提供急救包 |
| Z9 / Z10 | `zombie` / `miner` | 裂盔持刃沿用原感染者行为，矿灯工以灯束预警挥击 |
| Z11 / Z12 | `blackice` / `mask` | 黑冰侵蚀范围砸地，破面罩锁定后快扑 |

### 7.1 S10 / Z9 的对照与复现

两条路线使用同一获选造型和六步行走节奏。GPT Image 直接生成 3 列 × 2 行，帽章和眼缝保持较好，但 S10 两次跨步时近臂均偏后，Z9 远腿接近纯黑。正式版采用分层骨骼，以独立关节约束前后摆幅和持刃位置，头部由原图遮罩保护。旧脚本和本轮均未启用 ControlNet。

1. 本地 `public/compare/north-v3/` 保留 `s2.png`、`z2.png`、`pair.png` 和试验图。运行 `python scripts/north_v3_rig.py` 生成 1024 方形骨骼帧与头部遮罩。脚本依赖旧工程的本地模型路径和 Pillow、NumPy。
2. 按第 2.2 节启动空闲独立端口 8269。运行 `python scripts/north_v3_refine.py`，JANKU v777 配合 pixel-Illustrius 0.85，S10 种子 73404、Z9 种子 73101，Euler / normal、24 步、CFG 5.5、去噪 0.30。仅融合轮廓内部的亮度变化，限制色偏，头部遮罩内使用原始像素。`--legacy-test` 仅重放旧双 LoRA 的 S10 行走，供排查兼容性。
3. `python scripts/north_v3_stage.py prepare` 归一化两套 GPT 行走试验并保留已有旧版备份。`check` 检查 38 帧尺寸、唯一性、边界、脚底和目标文件变更。目视验收后才用 `promote` 更新现有纹理。旧版 `run_creatures_anim_v1.py` 的整批输出会覆盖新造型，复现时只复用其骨骼函数。
4. 其他六款通过 `scripts/extra_npc_stage.ps1` 与 `scripts/extra_infected.ps1` 分层装配。对照页和生成缓存为本地文件，正式游戏只读取 `public/assets/` 下的 PNG。
