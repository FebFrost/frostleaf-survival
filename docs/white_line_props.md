# 白线末班车 · 交互物、肖像与选型记录

[本地素材对比页](./model-comparison.html) 对照三张本次扣轨蟹候选和四组历史家具。页面图片、原始参数均来自本地，候选快照保存在 `docs/img/model-comparison/`。未调用新的 Nano Banana 服务。

## 本章交付

两张原始图集均由内置 ImageGen 生成，底稿按仓库规则保留在本机 `assets_raw/white_line_compare/`，没有可核查的 seed、steps 或耗时。三件静物在 `src/engine/propLayout.ts` 定义基准显示尺寸，纵深系数为 1 时如下。渲染器使用线性采样、横向中心和纵向 0.992 锚点。肖像在 `src/ui/whiteLine.ts` 中按人物加载。

| 原图与顺序 | 游戏文件 | 导出尺寸 | 用途 |
| --- | --- | ---: | --- |
| consoles.png 左 | [public/assets/props/ticket_desk.png](../public/assets/props/ticket_desk.png) | 220×240 | 打票台，76×83 |
| consoles.png 中 | [public/assets/props/pump_valve.png](../public/assets/props/pump_valve.png) | 209×240 | 回水阀，80×92 |
| consoles.png 右 | [public/assets/props/signal_radio.png](../public/assets/props/signal_radio.png) | 200×240 | 发报机，89×107 |
| portraits.png 左 | [public/assets/ui/cenmao.webp](../public/assets/ui/cenmao.webp) | 384×384 | 岑铆，轨道工 |
| portraits.png 右 | [public/assets/ui/chiyin.webp](../public/assets/ui/chiyin.webp) | 384×384 | 迟音，报务员 |

### 泵阀透明孔复核

`consoles.png` 原始尺寸 2172×724，RGBA 的 α 范围 104–251，没有全透明像素。`portraits.png` 为 1774×887 RGB。实测回水阀左侧钢管内孔在 80×92 的深色底上仍有亮白残块，右孔正常。用内置 ImageGen 的透明修正图定位孔后，在原始导出尺寸中限定近白连通区域，仅将 898 个像素的 α 置零。变化范围 x=36–68、y=176–221，全部 RGB 字节和范围外像素一致，积雪、阀盘高光、画布和锚点不变。核对点 (50,200) 从 RGBA (246,246,246,255) 变为 (246,246,246,0)。

[修正前](./img/model-comparison/pump_valve-before.png) · [修正后](./img/model-comparison/pump_valve.png)

### 交互物提示词

Use case: stylized-concept, original survival game asset sheet.
Create a single wide panoramic horizontal transparent PNG sprite atlas for a snowy, post-industrial 2.5D game. ONE aligned row of exactly THREE different isolated objects with wide empty gaps and transparent background, three equal square cells, no connecting ground. Center each item at the center of its cell, feet baseline aligned. Each object fills 74% of its cell height and stays within 75% of cell width. Entire silhouette visible, transparent holes between details. No borders, words, text, labels, digits, characters, floor, cast shadow or backdrop.
Left third: a charming stationary rail-yard ticket punch desk, small rusted teal riveted metal pedestal and broad slanted wooden desk with a clamped folded ivory work order with black scribble lines and orange corner, brass hole punch on top, and two little drawers below. Middle third: a boiler valve control, big front-facing bright chipped vermilion red five-spoke metal valve handwheel with dark hub attached to a steam pipe, two different sized old brass round cream-faced pressure gauges above, weathered cast iron steel pedestal, two short oxidized teal elbow pipes bolted into base with mustard safety stripes. Right third: a distinctive olive field radio transmitter on a squat weathered orange metal crate, warm amber tuning window, black dials and wire handset loop, small amber emergency beacon on top, thin slightly bent aerial. Comparable scale and visual weight.
Style: refined HD pixel art with chunky readable hand-clustered pixels, strong ink dark edge, bright icy rim and warm rust highlights, blue grey shadows and muted copper, side-view orthographic camera slightly above ground that shows just a little of the top, almost front facing. Each is a readable, tactile prop at 90 px tall. Avoid miniature noise or photorealism.

### 左侧孔透明修正提示词

Make a precise alpha matte correction to this original 209×240 pump valve game sprite. Inside the LOWER LEFT elbow pipe, a small single enclosed white background remnant at (50,200) floats between the blue pipe and the main pedestal. Remove that white island to transparency like the existing lower right hole. Preserve all other pixels, highlights, snow and outlines, dimensions, framing and position. Only that one trapped white island, do not repaint the asset.

### 肖像提示词

Use case: stylized-concept, two portraits for an original snowy rail survival videogame. Make a wide horizontal 2:1 diptych of two square bust portrait paintings, no frame, no written words, no symbols or logos, no lettering. Each half a different original adult NPC, clear eyes, face large and at the same height, heads fully in frame. Gritty Japanese tactical RPG portrait illustration in beautiful finely clustered high-definition pixel art, limited cold shadow colours deep ink navy and stormy teal, sharp pixel highlights, warm amber rim light across cheekbones. Tight, graphic silhouette readable even at 100px wide, strong human expressions.
LEFT square: grizzled East Asian male railroad fitter age 52, sturdy, sun-weathered tan face, short greying black stubble, one thick eyebrow with a scar, faded mustard orange wool dock cap dusted with snow, circular copper welding goggles pushed up on the forehead, heavy navy utility jacket with orange collar. Turned slightly right, eyes watching right, protective yet weary. Behind him out-of-focus snow and the shadow of riveted blue railway metal.
RIGHT square: adult East Asian female radio operator age 32, strong dark eyebrows, short black blunt bob with uneven bangs under a hood, chestnut eyes looking left with tired, attentive expression. Wearing chunky vintage olive headphones with a boom mic, faded red wool scarf and weathered pale arctic canvas winter coat. Warm radio amber light from left. Behind her faint abstract backlit teal instrument panels, no text.
Exactly two equally wide edge-to-edge portraits, hard cut at center, no white margins, no dividing bar. Same illustration style on both. No animal ears, no magic, no futuristic armor, no chibi, no text anywhere.

## 扣轨蟹与历史家具

扣轨蟹使用 [ImageGen 透明底稿和动作记录](./white_line_creatures.md)。本地单张白底回执见 [Krea 2](./img/model-comparison/krea2.json) 与 [MOSS](./img/model-comparison/moss.json)。三张原图的主体提示相同，背景要求不同。实装取 [clacker_idle.png](../public/assets/white_line_creatures/clacker_idle.png) 的 256×256 帧，可见非零 α 外框 181×107。对比页中 1× 按 0.51 模拟，另两种仅为候选。

家具旧批次取自 `public/still_life_compare/{nanobanana,krea2,moss}/{bed,table}.png`，批次记录见 `public/still_life_compare/manifest.json`（2026-12-26 17:42:08）。旧本地生成配置可查 `scripts/run_still_life_benchmark.py`，Nano Banana 床与桌分别来自 base 和 explore 图集。现行 [行军床](../public/assets/props/bed.png) 和 [木桌](../public/assets/props/table.png) 为后续内置 ImageGen 补绘，原图 1254×1254，按上下两行取可见区域，分别缩至 252×75、232×92，四边各留 2 px。不同批次并非同提示复测。

### 现行床桌历史提示词

One square transparent sprite atlas with TWO horizontal rows separated by a wide empty transparent gap at the exact midpoint. For a gritty winter survival side-scroller. First row: one simple low military camp cot, dark chipped tubular steel frame with four legs, worn olive canvas blanket folded over the end and a single ivory pillow, small red fabric patch, width 2.55x its height. Bottom row: one slightly narrower abandoned cabin table of weathered warm brown thick wooden planks, iron corner plates and bolts, four chunky wood legs, single shallow drawer half pulled out with a brass handle, one battered closed book on the left, width twice height. Both sprites exactly straight-on orthographic side elevation, barely see top surfaces from 6 degrees above, horizontal lines parallel, feet flush on same baseline per sprite. Carefully crafted HD-2D chunky pixel art with crisp dark outlines, pixel clusters of broken highlights, muted desaturated cool steel blue shadows, pale cool rim light upper left. Must read at 120 pixels wide. No floor or cast shadow, no environment, no text, no framing, no extra objects.
