import json
import sys
import time
import urllib.request
from collections import deque
from datetime import datetime
from pathlib import Path
from PIL import Image

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
OUT_ROOT = PROJ / "public" / "still_life_compare"
OLD_PROPS = PROJ / "public" / "assets" / "props"
MANIFEST_PATH = OUT_ROOT / "manifest.json"

ARTIFACTS = Path(r"C:\Users\FebFrost\.gemini\antigravity\brain\7faadc2a-a9f1-429b-8d73-b9c64df54792")
NB_ATLASES = {
    "outdoor": {
        "src": ARTIFACTS / "nb_still_outdoor_atlas_1798277505576.jpg",
        "raw_name": "outdoor_atlas_raw.jpg",
        "grid": [
            ["street_lamp", "campfire", "tree"],
            ["bush", "rock", "barrel"],
        ],
    },
    "base": {
        "src": ARTIFACTS / "nb_still_base_atlas_v2_1798277531017.jpg",
        "raw_name": "base_atlas_raw.jpg",
        "grid": [
            ["workbench", "service_counter", "quest_board"],
            ["bed", "hospital_bed", "stairs"],
        ],
    },
    "explore": {
        "src": ARTIFACTS / "nb_still_explore_atlas_1798277509014.jpg",
        "raw_name": "explore_atlas_raw.jpg",
        "grid": [
            ["table", "medical_supply_crate", "safe_locked"],
            ["floorboard_loose", "lore_note", "supply_beacon"],
        ],
    },
}

OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))

STUDIOS = [
    {
        "id": "moss",
        "name": "MOSS Image (本地 · HD-2D 像素)",
        "studio_port": 8220,
        "engine_port": 8219,
        "engine_prefix": "/api/",
    },
    {
        "id": "krea2",
        "name": "Krea 2 (本地 · 文生图)",
        "studio_port": 8210,
        "engine_port": 8209,
        "engine_prefix": "/",
    },
    {
        "id": "anima",
        "name": "Anima (本地 · 二次元像素)",
        "studio_port": 8200,
        "engine_port": 8199,
        "engine_prefix": "/",
    },
]

PROPS = [
    # ---- Outdoor (6) ----
    {
        "id": "street_lamp",
        "name": "废土铁艺路灯",
        "group": "outdoor",
        "desc": "前哨与公路照明路灯，覆雪锈蚀铁柱、冰凌与暖黄灯头",
        "previewBg": "bg_outpost.png",
        "displayH": 148,
        "size": (512, 640),
        "zh": "2D横版末日雪原游戏单个独立场景素材：锈蚀旧铁艺街道路灯柱，灯帽积雪并垂挂细小冰凌，玻璃灯罩透出微弱暖琥珀色光，严格正侧面平视视角，高密HD-2D二次元像素艺术风格（Eastward/合金弹头质感），冷蓝雪原末日色调，清晰深色像素描边，居中完整留白。背景必须是100%纯平亮荧光绿（#00FF00），无渐变、无地面阴影、无文字、无人物。",
        "en": "Single isolated 2D side-scrolling post-apocalyptic winter game prop: weathered rusted cast-iron street lamp post with snow piled on lantern cap, tiny icicles, warm amber glow inside lantern glass, strictly flat orthographic side view, crisp HD-2D anime pixel art (Eastward / Metal Slug style), cold slate-blue winter palette, sharp dark pixel outlines, centered with margin, 100% flat solid bright neon green #00FF00 chromakey background, zero gradient, zero cast shadow, zero text.",
        "anima": "game asset, prop, single isolated object, weathered rusted iron street lamp post, snow on top, icicles, glowing warm amber lantern, strictly flat side view, 2d side-scroller, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "campfire",
        "name": "铁桶取暖篝火",
        "group": "outdoor",
        "desc": "废土穿孔铁桶取暖火堆，燃烧木柴与温暖橘红火光",
        "previewBg": "bg_outpost.png",
        "displayH": 106,
        "size": (512, 512),
        "zh": "2D横版末日雪原游戏单个独立场景素材：穿孔生锈铁油桶改造的取暖篝火桶，桶顶燃着橘红色火焰与燃烧木柴，底部积雪，严格正侧面平视视角，高密HD-2D二次元像素艺术，冷灰铁锈与温暖火光对比，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无渐变、无地面阴影、无文字、无人物。",
        "en": "Single isolated 2D side-scrolling post-apocalyptic winter survival game prop: rusted punctured steel burn barrel campfire with crackling warm orange-yellow flames and burning wood logs on top, dusted with frost at base, strictly flat orthographic side view, crisp HD-2D anime pixel art (Eastward / Metal Slug style), sharp dark pixel outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no gradient, no text.",
        "anima": "game asset, prop, single isolated object, rusted metal burn barrel campfire, punctured steel drum, crackling orange fire flames on top, burning logs, snow at bottom, strictly flat side view, 2d pixel art, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "tree",
        "name": "寒冬覆雪松树",
        "group": "outdoor",
        "desc": "雪原松林常绿针叶树，厚重蓝白积雪覆盖枝叶",
        "previewBg": "bg_forest.png",
        "displayH": 152,
        "size": (512, 640),
        "zh": "2D横版末日雪原游戏单个独立场景素材：一棵覆满厚重蓝白积雪的寒冬高大冷杉松树，深松绿针叶与斑驳深褐树干，严格正侧面平视视角，高密HD-2D二次元像素艺术风格，清晰深色像素描边，居中完整留白。背景必须是100%纯平亮荧光绿（#00FF00），无地面草坪、无渐变、无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling winter survival game prop: tall snow-laden evergreen pine spruce tree with deep cold-teal needles, thick blue-white snow drifts on layered branches, dark weathered trunk, strictly flat orthographic side view, crisp HD-2D anime pixel art (Eastward / Celeste style), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 chromakey background, no ground, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, snow-covered winter pine tree, evergreen fir tree, thick blue-white snow on branches, dark trunk, strictly flat side view, 2d side-scroller, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "bush",
        "name": "冻霜枯枝灌木",
        "group": "outdoor",
        "desc": "荒野冻霜灌木丛，枝条挂雪用于前景遮掩与环境点缀",
        "previewBg": "bg_forest.png",
        "displayH": 78,
        "size": (512, 512),
        "zh": "2D横版末日雪原游戏单个独立场景素材：一丛枯冻寒地灌木丛，暗灰褐枝干与深青灰残叶上挂满霜雪，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无渐变、无文字。",
        "en": "Single isolated 2D side-scrolling winter game foliage prop: frosty leafless-and-evergreen winter wasteland shrub bush dusted with clumps of blue-white snow on tangled dark twigs, strictly flat orthographic side view, crisp HD-2D anime pixel art (Eastward style), sharp dark pixel outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, zero shadow, zero text.",
        "anima": "game asset, prop, single isolated object, frosty winter shrub bush, snow-dusted dry twigs and dark winter foliage, strictly flat side view, 2d pixel art, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "rock",
        "name": "覆雪碎混凝土岩堆",
        "group": "outdoor",
        "desc": "荒野岩石与断裂钢筋混凝土碎块堆，顶部覆雪",
        "previewBg": "bg_highway.png",
        "displayH": 86,
        "size": (640, 512),
        "zh": "2D横版末日雪原游戏单个独立场景素材：一堆冷灰色废墟岩石与断裂钢筋混凝土碎块堆，外露弯折锈钢筋，顶部覆盖厚白雪，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无渐变、无文字。",
        "en": "Single isolated 2D side-scrolling post-apocalyptic winter game prop: pile of cracked grey concrete rubble slabs, jagged rocks, and bent rusted rebar topped with drifts of winter snow, strictly flat orthographic side view, crisp HD-2D anime pixel art (Metal Slug / Eastward style), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no cast shadow, no text.",
        "anima": "game asset, prop, single isolated object, pile of concrete rubble and grey rocks, rusted rebar sticking out, winter snow on top, strictly flat side view, 2d pixel art, crisp HD pixel art, Metal Slug style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "barrel",
        "name": "锈蚀工业油桶",
        "group": "outdoor",
        "desc": "前哨与公路常见蓝灰旧化钢制油桶，边缘挂霜与铁锈",
        "previewBg": "bg_highway.png",
        "displayH": 92,
        "size": (512, 640),
        "zh": "2D横版末日雪原游戏单个独立场景素材：一只褪色蓝灰色工业重型金属油桶，表面斑驳红褐锈迹与凹痕，桶顶覆着霜雪与细冰，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无渐变、无文字。",
        "en": "Single isolated 2D side-scrolling post-apocalyptic game prop: weathered industrial slate-blue steel 55-gallon oil drum barrel with rust patches, dents, ribbed rings, and frost snow on top rim, strictly flat orthographic side view, crisp HD-2D anime pixel art (Metal Slug / Eastward style), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, rusted slate-blue metal oil drum barrel, industrial steel barrel with frost and snow on top, strictly flat side view, 2d pixel art, crisp HD pixel art, Metal Slug style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    # ---- Base & Indoor (6) ----
    {
        "id": "workbench",
        "name": "改装制造工作台",
        "group": "base",
        "desc": "基地合成与改装交互台，含台钳、工具箱与暖光工作灯",
        "previewBg": "bg_base_1f.png",
        "displayH": 106,
        "size": (640, 512),
        "zh": "2D横版末日生存游戏单个独立室内交互道具：重型木钢结构工坊制造工作台，台面固定着黑色铁台钳、旧金属工具箱、扳手零件与一盏亮着暖黄光的鹅颈工作台灯，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无背景墙、无文字。",
        "en": "Single isolated 2D side-scrolling survival game indoor prop: sturdy weathered wood-and-steel crafting workbench table with heavy iron bench vise, rusted metal toolbox, wrenches, and a small glowing warm gooseneck desk lamp on top, strictly flat orthographic front-side view, crisp HD-2D anime pixel art (Eastward style), sharp dark pixel outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no wall, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, crafting workbench table, wooden top, metal legs, iron vise, toolbox, wrenches, warm glowing desk lamp, strictly flat front view, 2d side-scroller, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "service_counter",
        "name": "军需商贩柜台",
        "group": "base",
        "desc": "基地补给商交易柜台，铆钉钢板前挡、提灯与弹药箱",
        "previewBg": "bg_base_1f.png",
        "displayH": 102,
        "size": (640, 512),
        "zh": "2D横版末日生存游戏单个独立室内交互道具：废土营地加固交易柜台，水泥与铆钉钢板前挡板，台面左侧放着一盏微亮冰蓝色战术提灯，右侧堆着军绿小弹药盒与金属零件，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无背景墙、无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling survival game indoor prop: fortified wasteland merchant shop counter made of chipped concrete and riveted steel plates, a glowing cyan lantern on left side of countertop and stacked military olive ammo boxes on right, strictly flat orthographic front view, crisp HD-2D anime pixel art (Eastward style), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no wall, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, fortified wasteland merchant counter desk, concrete and riveted steel front, glowing cyan lantern, stacked military ammo boxes on top, strictly flat front view, 2d pixel art, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "quest_board",
        "name": "前哨任务悬赏板",
        "group": "base",
        "desc": "基地接取悬赏与情报任务的木铁公告板，钉满地图便签",
        "previewBg": "bg_base_1f.png",
        "displayH": 116,
        "size": (640, 512),
        "zh": "2D横版末日生存游戏单个独立室内交互道具：深木框架铁角加固的任务公告悬赏板，立在两条木支柱上，板面钉满泛黄纸质悬赏单、手绘地图与红绳图钉，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling survival game prop: standing weathered wooden quest bulletin notice board with riveted iron corner brackets on two sturdy wooden posts, covered in pinned yellowed parchment notes, field map, and red thumbtacks, strictly flat orthographic front view, crisp HD-2D anime pixel art (Eastward style), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no readable text.",
        "anima": "game asset, prop, single isolated object, standing wooden quest bulletin board, iron corners, pinned paper notes and weathered map, strictly flat front view, 2d side-scroller, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "bed",
        "name": "营地行军铁架床",
        "group": "base",
        "desc": "基地二楼休整回血的简易钢架行军床，配军绿旧毛毯",
        "previewBg": "bg_base_2f.png",
        "displayH": 86,
        "size": (640, 512),
        "zh": "2D横版末日生存游戏单个独立室内交互道具：老旧铁管行军单人床，深橄榄绿褶皱旧毛毯与灰白枕头，严格正侧面平视视角（横向摆放），高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无背景墙、无文字。",
        "en": "Single isolated 2D side-scrolling survival game indoor prop: weathered tubular steel-frame military camp cot bed seen in strictly flat side view, folded faded olive-green wool blanket and worn grey pillow on thin mattress, crisp HD-2D anime pixel art (Eastward style), sharp dark pixel outlines, centered horizontally with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, weathered steel frame camp cot bed, olive green blanket, grey pillow, strictly flat side view, 2d side-scroller, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "hospital_bed",
        "name": "沦陷医院锈病床",
        "group": "base",
        "desc": "废弃医院走廊可搜刮金属轮式护栏病床，带破旧床单",
        "previewBg": "bg_hospital.png",
        "displayH": 94,
        "size": (640, 512),
        "zh": "2D横版末日生存游戏单个独立室内场景道具：废弃医院生锈金属护栏滚轮病床，搭着发灰破旧凌乱床单与旧枕头，严格正侧面平视视角（横向摆放），高密HD-2D二次元像素艺术，冷灰荒凉末日色调，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无背景、无文字。",
        "en": "Single isolated 2D side-scrolling survival horror game prop: abandoned rusted metal hospital gurney bed with side guard rails, caster wheels, disheveled tattered grey-white sheet and worn pillow, strictly flat orthographic side view, crisp HD-2D anime pixel art (Eastward / Signalis style), sharp dark outlines, centered horizontally with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, abandoned rusted metal hospital bed, side rails, wheels, tattered grey bedsheet and pillow, strictly flat side view, 2d side-scroller, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "stairs",
        "name": "基地钢木工业楼梯",
        "group": "base",
        "desc": "连接基地一二楼与地堡的侧视钢梁木踏板阶梯与扶手",
        "previewBg": "bg_base_1f.png",
        "displayH": 134,
        "size": (640, 512),
        "zh": "2D横版末日生存游戏单个独立建筑构件：从左下斜向右上攀升的工业钢梁木踏板楼梯，配细长锈铁扶手与立柱，严格100%纯正侧面平视视角，高密HD-2D二次元像素艺术，冷灰钢铁与深褐木踏板，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无墙面、无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling game architectural prop: industrial riveted steel stringer staircase ascending cleanly from bottom-left to top-right with weathered wooden step treads and thin rusted metal handrail, strictly flat 100% orthographic side profile view, crisp HD-2D anime pixel art (Eastward / Metal Slug style), sharp dark pixel outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no wall, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, industrial steel and wood staircase ascending left to right, thin metal handrail, strictly flat side profile view, 2d platformer asset, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    # ---- Explore & Interactive (6) ----
    {
        "id": "table",
        "name": "废屋旧木搜刮桌",
        "group": "explore",
        "desc": "民宅与诊所内老旧拼接木桌，可搜刮或作为室内掩体",
        "previewBg": "bg_house.png",
        "displayH": 90,
        "size": (640, 512),
        "zh": "2D横版末日生存游戏单个独立室内道具：一张老旧风化厚实木板长桌，铁角件加固与微裂桌面，边角积着一点灰尘与霜屑，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无桌布背景、无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling survival game indoor prop: sturdy weathered rustic wooden table with rusted iron corner brackets, scratched timber planks, light dust and frost on edges, strictly flat orthographic front-side view, crisp HD-2D anime pixel art (Eastward style), sharp dark pixel outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, weathered wooden table with rusted iron brackets, scratched wooden planks, strictly flat side view, 2d side-scroller, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "medical_supply_crate",
        "name": "医疗应急物资箱",
        "group": "explore",
        "desc": "医院与前哨高价值医疗物资箱，白灰耐磨箱体、红十字与警示灯",
        "previewBg": "bg_hospital.png",
        "displayH": 88,
        "size": (512, 512),
        "zh": "2D横版末日生存游戏单个独立搜刮道具：斑驳冷白灰硬壳军用医疗应急物资箱，箱体正面印着醒目褪色红十字标志，金属卡扣与四角护片，顶部带一盏发红光的微型应急警示灯，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling survival game loot container: weathered off-white hard-shell tactical medical supply crate with bold worn red cross emblem on front, reinforced steel corners, latches, and a tiny glowing red emergency beacon dome on top, strictly flat orthographic front view, crisp HD-2D anime pixel art (Metal Slug / Eastward style), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, weathered white metal medical supply crate, red cross symbol on front, metal clasps, small glowing red beacon light on top, strictly flat front view, 2d pixel art, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "safe_locked",
        "name": "加密机械保险箱",
        "group": "explore",
        "desc": "需撬锁器开启的重型厚钢保险箱，带转盘锁、密码键盘与红灯",
        "previewBg": "bg_bunker.png",
        "displayH": 96,
        "size": (512, 640),
        "zh": "2D横版末日生存游戏单个独立交互道具：重型厚壁深灰钢制加密保险箱，正面带坚固机械手轮转盘、数字密码小键盘、厚钢铰链与一颗发光红灯指示器，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling survival game prop: heavy reinforced dark-steel security vault safe with mechanical circular vault wheel handle, small keypad, thick steel hinges, and glowing red lock LED indicator, strictly flat orthographic front view, crisp HD-2D anime pixel art (Metal Slug / Eastward style), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, heavy dark steel security safe box, circular vault wheel, keypad, red indicator light, weathered metal, strictly flat front view, 2d pixel art, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "floorboard_loose",
        "name": "松动暗格地板",
        "group": "explore",
        "desc": "民宅内可撬开的松动旧木地板暗格，缝隙透出微弱藏物冷光",
        "previewBg": "bg_house.png",
        "displayH": 68,
        "size": (640, 512),
        "zh": "2D横版末日生存游戏单个独立探索交互道具：一块略微翘起松动的废弃木地板拼接暗格，翘起木板与锈钉下方的暗格缝隙透出一丝冰蓝色隐藏反光，边角带少量冰霜，略带微俯2D横版地面透视，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无大面积地面背景、无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling survival game interactive floor prop: small patch of weathered wooden floorboards with one plank slightly pried loose and bent rusty nails, revealing a faint glowing cyan secret stash glint underneath, crisp HD-2D anime pixel art (Eastward style), sharp dark pixel outlines, centered with generous margin, 100% flat solid bright neon green #00FF00 background, no cast shadow, no text.",
        "anima": "game asset, prop, single isolated object, loose wooden floorboard planks, one plank pried up with rusty nails, faint glowing cyan light peeking from crack underneath, 2d game asset, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "lore_note",
        "name": "军用情报数据终端",
        "group": "explore",
        "desc": "记录世界观日志与任务线索的野外便携终端/加密数据台",
        "previewBg": "bg_bunker.png",
        "displayH": 98,
        "size": (512, 640),
        "zh": "2D横版末日生存游戏单个独立交互道具：末日地堡复古军用数据情报终端机，橄榄灰铁壳底座、略微倾斜的发光青绿色CRT小屏幕与机械按键键盘、短天线，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling sci-fi survival game interactive prop: compact retro-military field data terminal pedestal with weathered olive-grey steel housing, glowing cyan CRT radar display screen, chunky mechanical keyboard, and short antenna, strictly flat orthographic side-front view, crisp HD-2D anime pixel art (Eastward / Signalis style), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, retro military field computer terminal pedestal, glowing cyan CRT screen, mechanical keyboard, antenna, weathered steel, strictly flat front view, 2d pixel art, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
    {
        "id": "supply_beacon",
        "name": "空投信标补给箱",
        "group": "explore",
        "desc": "野外紧急空投军用信标箱，配短天线与顶部琥珀色定位信标灯",
        "previewBg": "bg_outpost.png",
        "displayH": 94,
        "size": (512, 512),
        "zh": "2D横版末日生存游戏单个独立高价值道具：军用空投重型橄榄灰装甲信标补给箱，防撞金属包角与厚重锁扣，箱顶装有细长无线电天线与一盏闪烁橙琥珀色光的信号信标灯，覆有薄雪，严格正侧面平视视角，高密HD-2D二次元像素艺术，清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无文字。",
        "en": "Single isolated 2D side-scrolling survival game prop: heavy military airdrop tactical supply beacon crate in weathered olive-slate steel with corner bumpers, latches, thin radio antenna, and a glowing warm amber signal beacon dome on top, light snow dust, strictly flat orthographic front view, crisp HD-2D anime pixel art (Metal Slug / Eastward style), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no text.",
        "anima": "game asset, prop, single isolated object, military airdrop supply beacon crate, weathered olive steel box, radio antenna, glowing amber beacon light on top, snow dusted, strictly flat front view, 2d pixel art, crisp HD pixel art, Metal Slug style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
    },
]

ANIMA_NEGATIVE = (
    "blurry, 3d render, photorealistic, realistic photo, perspective distortion, "
    "ground shadow, drop shadow, cast shadow, floor, scenery, gradient background, "
    "white background, grey background, text, watermark, signature, humans, character, multiple objects, grid"
)


def http_json(url: str, host: str, origin: str | None = None, payload: dict | None = None, timeout: int = 30):
    headers = {"Host": host}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        if origin:
            headers["Origin"] = origin
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers)
    with OPENER.open(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def free_vram(studio: dict):
    ep = studio["engine_port"]
    prefix = studio["engine_prefix"]
    try:
        req = urllib.request.Request(
            f"http://127.0.0.1:{ep}{prefix}free",
            data=json.dumps({"unload_models": True, "free_memory": True}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with OPENER.open(req, timeout=8) as r:
            r.read()
        print(f"  [VRAM] Freed {studio['id']} (:{ep})", flush=True)
    except Exception:
        pass


def submit_exact(studio: dict, payload: dict, timeout_sec: int = 90) -> tuple[bytes, float]:
    sp = studio["studio_port"]
    ep = studio["engine_port"]
    prefix = studio["engine_prefix"]
    base = f"http://127.0.0.1:{sp}"
    t0 = time.time()
    resp = http_json(f"{base}/render", f"127.0.0.1:{sp}", origin=base, payload=payload, timeout=30)
    if "error" in resp:
        raise RuntimeError(resp["error"])
    pid = resp["prompt_id"]
    deadline = t0 + timeout_sec
    while time.time() < deadline:
        time.sleep(1.2)
        try:
            hist = http_json(f"http://127.0.0.1:{ep}{prefix}history/{pid}", f"127.0.0.1:{ep}", timeout=8)
        except Exception:
            continue
        if pid in hist:
            job = hist[pid]
            if job.get("status", {}).get("status_str") == "error":
                raise RuntimeError(f"Job {pid} failed")
            for out in job.get("outputs", {}).values():
                imgs = out.get("images", [])
                if imgs:
                    fname = imgs[0]["filename"]
                    elapsed = round(time.time() - t0, 1)
                    req = urllib.request.Request(f"{base}/image?name={fname}", headers={"Host": f"127.0.0.1:{sp}"})
                    with OPENER.open(req, timeout=30) as r:
                        return r.read(), elapsed
    raise TimeoutError(f"Timeout {timeout_sec}s on {studio['id']}")


def chroma_key_and_trim(img: Image.Image, preserve_green_led: bool = False) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Sample border corners & edge midpoints
    samples = [px[cx, cy][:3] for cx in (2, w - 3, w // 2) for cy in (2, h - 3)]
    bg_r = sorted(s[0] for s in samples)[len(samples) // 2]
    bg_g = sorted(s[1] for s in samples)[len(samples) // 2]
    bg_b = sorted(s[2] for s in samples)[len(samples) // 2]
    is_green = bg_g > 125 and (bg_g - max(bg_r, bg_b)) > 36

    def is_bg_border(r, g, b):
        if is_green:
            return g > 108 and (g - max(r, b)) > 26
        return abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b) < 105

    def is_pure_chroma_pocket(r, g, b):
        if not is_green:
            return False
        if preserve_green_led:
            # Only delete unmistakable #00FF00 background pockets, preserving olive metal & glowing green LEDs
            return g > 198 and r < 60 and b < 60 and (g - max(r, b)) > 135
        return g > 170 and r < 82 and b < 82 and (g - max(r, b)) > 95

    visited = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_border(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_bg_border(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if is_bg_border(*px[nx, ny][:3]):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    if is_green:
        # Remove interior pure neon-green pockets (stair railings, bed bars, bush twigs)
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and is_pure_chroma_pocket(r, g, b):
                    px[x, y] = (0, 0, 0, 0)

        # Clean 1px neon-green fringe & despill adjacent to transparency
        for _pass in range(2):
            to_del = []
            for y in range(1, h - 1):
                for x in range(1, w - 1):
                    r, g, b, a = px[x, y]
                    if a == 0:
                        continue
                    has_trans_nb = any(
                        px[nx, ny][3] == 0
                        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                    )
                    if not has_trans_nb:
                        continue
                    if g > max(r, b) + 18:
                        if g > 135 and (r + b) < 155 and not (preserve_green_led and r > 55):
                            to_del.append((x, y))
                        else:
                            px[x, y] = (r, min(g, int((r + b) * 0.52)), b, 255)
            for x, y in to_del:
                px[x, y] = (0, 0, 0, 0)

    bb = rgba.getbbox()
    if bb:
        pad = 6
        x0, y0 = max(0, bb[0] - pad), max(0, bb[1] - pad)
        x1, y1 = min(w, bb[2] + pad), min(h, bb[3] + pad)
        rgba = rgba.crop((x0, y0, x1, y1))
    return rgba


def save_manifest(manifest: dict):
    manifest["generatedAt"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def prepare_baselines() -> None:
    base_dir = OUT_ROOT / "baseline"
    base_dir.mkdir(parents=True, exist_ok=True)
    for p in PROPS:
        src = OLD_PROPS / f"{p['id']}.png"
        dst = base_dir / f"{p['id']}.png"
        Image.open(src).convert("RGBA").save(dst)


def slice_nanobanana(nb_model_entry: dict) -> None:
    nb_dir = OUT_ROOT / "nanobanana"
    nb_dir.mkdir(parents=True, exist_ok=True)
    for grp, info in NB_ATLASES.items():
        src = info["src"]
        if not src.exists():
            print(f"  [WARN] Missing Nano Banana atlas: {src}", flush=True)
            continue
        raw_dst = nb_dir / info["raw_name"]
        raw_dst.write_bytes(src.read_bytes())
        atlas = Image.open(src).convert("RGB")
        W, H = atlas.size
        cell_w = W / 3.0
        cell_h = H / 2.0
        for row_i, row in enumerate(info["grid"]):
            for col_i, pid in enumerate(row):
                x0 = int(round(col_i * cell_w))
                x1 = int(round((col_i + 1) * cell_w))
                y0 = int(round(row_i * cell_h))
                y1 = int(round((row_i + 1) * cell_h))
                cell = atlas.crop((x0, y0, x1, y1))
                cut = chroma_key_and_trim(cell, preserve_green_led=(pid in ("supply_beacon", "service_counter", "lore_note")))
                cut_name = f"{pid}.png"
                cut.save(nb_dir / cut_name)
                nb_model_entry["items"][pid] = {
                    "status": "ok",
                    "file": f"nanobanana/{cut_name}",
                    "raw": f"nanobanana/{info['raw_name']}",
                    "timeSec": None,
                }
                print(f"  [NB] Sliced {pid} -> {cut.size}", flush=True)


def build_payload(studio_id: str, prop: dict, seed: int) -> dict:
    w, h = prop["size"]
    if studio_id == "moss":
        return {
            "positive": prop["zh"],
            "width": w,
            "height": h,
            "steps": 10,
            "cfg": 1,
            "turbo": 1,
            "seed": seed,
            "references": [],
        }
    if studio_id == "krea2":
        return {
            "positive": prop["en"],
            "width": w,
            "height": h,
            "steps": 8,
            "cfg": 1,
            "seed": seed,
        }
    if studio_id == "anima":
        return {
            "positive": prop["anima"],
            "negative": ANIMA_NEGATIVE,
            "width": w,
            "height": h,
            "steps": 22,
            "cfg": 5,
            "seed": seed,
        }
    raise ValueError(f"Unknown studio {studio_id}")


def main():
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    print("[1/5] Preparing 18 baseline sprites...", flush=True)
    prepare_baselines()

    nb_entry = {
        "id": "nanobanana",
        "name": "Nano Banana 3 (云端 · 2×3 像素图集)",
        "items": {},
    }
    studio_entries = {
        s["id"]: {"id": s["id"], "name": s["name"], "items": {}}
        for s in STUDIOS
    }

    manifest = {
        "generatedAt": "",
        "props": [
            {
                "id": p["id"],
                "name": p["name"],
                "group": p["group"],
                "desc": p["desc"],
                "previewBg": p["previewBg"],
                "displayH": p["displayH"],
                "baseline": f"baseline/{p['id']}.png",
            }
            for p in PROPS
        ],
        "models": [
            nb_entry,
            studio_entries["moss"],
            studio_entries["krea2"],
            studio_entries["anima"],
        ],
    }

    print("[2/5] Slicing & chroma-keying 18 Nano Banana 3 props...", flush=True)
    slice_nanobanana(nb_entry)
    save_manifest(manifest)

    # Free all studios before generation loop
    for s in STUDIOS:
        free_vram(s)

    for s_idx, studio in enumerate(STUDIOS, start=3):
        sid = studio["id"]
        sdir = OUT_ROOT / sid
        sdir.mkdir(parents=True, exist_ok=True)
        entry = studio_entries[sid]
        print(f"[{s_idx}/5] Generating 18 props on {studio['name']}...", flush=True)

        # Quick studio health check
        try:
            http_json(f"http://127.0.0.1:{studio['studio_port']}/state", f"127.0.0.1:{studio['studio_port']}", timeout=6)
        except Exception as ex:
            print(f"  [ERR] Studio {sid} unreachable: {ex}", flush=True)
            for p in PROPS:
                entry["items"][p["id"]] = {"status": "error", "error": f"画室未响应: {ex}"}
            save_manifest(manifest)
            continue

        for p_idx, prop in enumerate(PROPS):
            pid = prop["id"]
            seed = 7100 + s_idx * 100 + p_idx * 7
            payload = build_payload(sid, prop, seed)
            try:
                raw_bytes, elapsed = submit_exact(studio, payload, timeout_sec=90)
                raw_name = f"{pid}_raw.png"
                (sdir / raw_name).write_bytes(raw_bytes)
                im = Image.open(sdir / raw_name).convert("RGB")
                cut = chroma_key_and_trim(im, preserve_green_led=(pid in ("supply_beacon", "service_counter", "lore_note")))
                cut_name = f"{pid}.png"
                cut.save(sdir / cut_name)
                entry["items"][pid] = {
                    "status": "ok",
                    "file": f"{sid}/{cut_name}",
                    "raw": f"{sid}/{raw_name}",
                    "timeSec": elapsed,
                }
                print(f"  [OK] {sid}/{pid} ({elapsed}s, {cut.size})", flush=True)
            except Exception as ex:
                print(f"  [ERR] {sid}/{pid}: {ex}", flush=True)
                entry["items"][pid] = {"status": "error", "error": str(ex)}
            save_manifest(manifest)

        free_vram(studio)

    save_manifest(manifest)
    print("ALL STILL-LIFE BENCHMARK MODELS COMPLETE!", flush=True)


if __name__ == "__main__":
    main()
