# 白线末班车 · 场景美术交接

三幅远景和一张三层地面图集均用内置 ImageGen 原创生成，使用不透明背景。导出时以 CPU 双三次重采样分离镜头远景与行走面。六张 PNG 均为独立资源。

| 场景 | 远景 | 行走面 | 可见远景纵坐标 | 地面循环宽 |
| --- | --- | --- | --- | ---: |
| 白线编组场 | [1700×720](../public/assets/backgrounds/bg_white_yard.png) | [1536×256](../public/assets/grounds/ground_white_yard.png) | 85–559 | 1359.3 px |
| 回水泵房 | [1760×720](../public/assets/backgrounds/bg_thaw_pump.png) | [1536×256](../public/assets/grounds/ground_thaw_pump.png) | 53–559 | 1048.8 px |
| 风标信号所 | [1552×720](../public/assets/backgrounds/bg_wind_signal.png) | [1536×256](../public/assets/grounds/ground_wind_signal.png) | 71–559 | 1283.4 px |

## 镜头与落点

按 1280×720 视口、室外 0.35 和室内 0.82 视差，三张背景图均覆盖全程。当前三组区域参数依次为 2450 / 480–655、1830 / 512–642、2050 / 494–658。背景底线在源图 y=559，行走面从 zMin−6 起铺。下表为图中像素坐标。背景随视差移动，须将亮点从背景坐标转换为屏幕坐标后再叠加光效。

| 场景 | 画面地标 | 源图与导出方式 |
| --- | --- | --- |
| 编组场 | 左侧调度楼窗 (255,282)，右侧车窗 (1355,447) | 1942×809，取 1942×822.494，底边镜像延展至画布外 |
| 泵房 | 冷灯 (497,80) 与 (1283,80)，压力表 (805,330)，橙灯 (907,254)，阀门 (1134,422) | 1962×801 缩至 1760×719，上移 19 px，底部余量用末 22 行缩至 20 px 补齐 |
| 信号所 | 天线红灯 (970,100)，主灯 (970,210)，左侧旧电车呼应起点 | 1870×841，从 (−60,−35) 取 2016×935.258，边缘镜像延展 |

地面图集为 1774×887。从上到下截取半开区间 [0,294)、[296,590)、[593,887)，分别用于编组场的积雪双轨、泵房的排水槽铆钉板、信号所的暮光冻石。各条缩至 1536×256，左右各 24、18、24 px 采用二次渐变对称混合，首尾列逐像素相等。

## 检查

运行 `python scripts/check_white_line_art.py` 核对 PNG、不透明度、视差覆盖与接缝。加 `--preview .git/white-line-preview` 使用 Playwright 与无头 Chrome 的 CPU 画布输出三地左、中、右共九张比例预览，包含项目已有的霜叶 V2 基础装。该检查独立于游戏运行时，不加载任务摆放、动态光照或 HUD。

## ImageGen 原始提示词

### 编组场

Create an original panoramic 2.4:1 wide side-scrolling game background painting, edge to edge, no border. "Last tram of the White Line": abandoned alpine electric tram marshalling yard after snowfall, a quiet, melancholy but hopeful winter morning. Orthographic side-on 2.5D belt-scroller view. Absolutely straight horizontal rails run left to right across the screen. Composition for gameplay: upper quarter pale smoky blue cloud cover; distinct layered depth of hazy mountain ridges and silent industrial apartment silhouettes in the upper middle distance. At the left third, a compact brick dispatch cabin with warmly lit amber windows above a rust lattice girder gantry. Along the middle-right in profile, a memorable single derelict retro electric streetcar, dull faded vermilion red lower panels and ivory upper panels with a single broad faded white stripe, snow cap, pantograph, dark broken windows; its lower wheels at 72% image height. Its length occupies 32% canvas width, height only 21%. One small faint warm window, a wisp of steam and sagging overhead copper trolley wires crossing silhouetted masts tie the composition together. Flanking frost-covered pines, distant dark train sheds, rusty switch signals. A low continuous snow berm at 76% height screens the wheels, lower 22% ONLY quiet flat snow-covered rail yard clearing with subtle horizontal tracks, no foreground objects, no converging rails. Keep the key visuals in the middle vertical band (25% to 72%) so the sky and foreground can be cropped. No people, no creatures, no words or numbering, no logos, no HUD. Art direction: high-end hand-painted HD-2D pixel art for a gritty anime survival game, muted slate blues, ink-blue broken contours, crisp chunky painterly pixel clusters and stepped edges, sparse individual snow flecks and hard white snow highlights. Restrained chroma, low contrast near ground so gameplay sprites read. No photorealism or 3D render.

### 泵房

A single production background painting for an original 2.5D winter survival side-scroller, very wide panoramic 2.45:1 landscape. The return-water pump hall of an abandoned electric tram depot in a frozen alpine town. Level, perfectly straight-on orthographic side elevation of ONE long industrial back wall, absolutely horizontal, no side walls, no vanishing point. Fine HD pixel art like a meticulous hand-painted 16-bit JRPG industrial interior at 1760 px wide resolution, crisp broken charcoal outlines and small controlled clusters of pixel highlights, restrained detail, readable silhouettes. In the left third, a huge faded petrol-blue cast-iron centrifugal pump on a low plinth with a circular bolted volute, rust-streaked hub and white frost on the upper rim, thick frost-clad elbow pipes run to the overhead line; a few thin icicles. Centre: calm stained concrete wall, analog pressure dials and cable runs, a small amber caged light. In the right third a bank of ribbed copper heat exchangers and looping burnt-orange pipes with one red spoke valve, soft amber glow of recovered heat through narrow slits, a delicate wisp of steam. Across the upper wall, aged riveted beams and horizontal insulated pipes, weathered ivory stripe, two hooded cool cyan work lamps. Asymmetric, believable engineering. Cold slate and teal ambient shadows, local warm rust-orange pools, medium brightness for additional in-game darkening. Machines mounted flush against wall. IMPORTANT: entire lower edge of machinery and wall rests on ONE ruler-straight horizontal baseline at 78 percent image height. Below this a quiet empty band of dark steel floor. Keep front completely clear. No visible people, no creatures, no exit doors or hatches, no extra platforms, stairs, ladders or railings, no foreground objects, no UI, no words, no numbers, no signage, no watermark, no letterboxing.

### 信号所

Create one original ultra-wide 2.22:1 game environment background painting, 1600x720. "Wind Vane Signal Station" on a frozen mountain pass at violet dusk, side-scrolling HD-2D survival game. Match a restrained painterly pixel-art technique: crisp inked silhouettes, deliberate small pixel clusters, stepped color ramps, textured worn metal, subtle luminous atmosphere. Straight-on side elevation, level camera, zero tilt, horizontal ground, no vanishing street. Composition is critical: top 21 percent is uninterrupted dark periwinkle sky and layered thin clouds; all important landmarks inside the middle 54 percent of image height. At x=62% a distinctive old industrial relay lighthouse rises behind the station roof: sturdy tapered steel lattice, enclosed octagonal amber glass lantern, a broad subtle beam through icy haze pointing left, a tattered red windsock, antenna crown with a red pinlight at y=24%, entire top with lots of sky above. One large tilted parabolic dish on low building at right, sagging cables. Left third: a long abandoned, snow-capped, muted red-and-ivory vintage tram side silhouette with windows and pantograph on a distant elevated rail viaduct. Behind everything: jagged snowy alpine peaks in soft lavender shadow, golden rose alpenglow along their edges, blue pine trees in valley mist. Main cluster of weathered blue-steel communications sheds, louvers, warm slit windows, insulated rusted heat pipes, soft steam plumes. Near edge is a quiet, low, dark blue snow-capped retaining wall. Its perfectly horizontal base meets flat snow exactly 78 percent down the image, leaving bottom 22 percent as empty flat snow, no foreground objects. No people, no legible writing, no signs, no UI, no logos, no frames.

### 三层地面图集

A production game art texture sheet exactly TWO TO ONE landscape aspect ratio, arranged as THREE perfectly equal horizontal ribbon strips stacked vertically, each filling exactly one third of the image height, edge to edge. This is a FLAT GROUND TEXTURE atlas for a hand-painted HD-2D side scrolling beat em up game. Every strip must show ONLY walking surface seen from a very high angle, like an overhead seamless texture sample with modest foreshortening in the vertical axis. No text labels, no borders, no dividers, no signs or furniture, no objects, NO SCENERY, NO sky or walls, no vanishing lines. Seamlessly horizontally repeating surfaces; perfectly horizontal lines from left edge to right edge at identical height. Detailed yet quiet medium-dark surfaces with subtle low contrast painterly pixel clusters, muted winter colors, weathered patina and chipped edges. Keep center walking path readable.
TOP THIRD: frozen abandoned tram yard walking surface: exactly two narrow flush parallel steel tram rails running perfectly horizontally edge to edge across the whole strip at 25 and 75 percent of the strip height, set into rough icy faded blue gray paving blocks dusted with uneven patches of pale snow and frozen grit, slim broken white safety line along top rim. Rails embedded flush with the pavement, NO sleepers. 
MIDDLE THIRD: inside a heating pump station: medium dark cold greenish graphite industrial rectangular iron floor plates with seams and bolts, some faint rusty orange reflected light from upper edge in small puddles of melted ice. One continuous narrow bronze drainage grate along the VERY TOP of this strip. A thin worn ochre safety line along bottom. No snow indoors. 
BOTTOM THIRD: outdoor elevated alpine radio tower platform at twilight: weathered large blue violet concrete slabs, thin snow collected in the seams, windblown patches of snow along top and bottom, subtle dusty mauve sunset reflections on frozen wet patches. One long horizontal metal expansion joint near lower edge. Middle band subdued dark brushed concrete, keep the walking area relatively uncluttered. 
Three parallel long seamless floor textures one above the other with no spaces. Refined, grounded realistic game pixel art. NO TEXT.
