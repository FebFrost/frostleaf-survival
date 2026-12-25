import base64
import json
import subprocess
import time
import urllib.request
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
OUT_ROOT = PROJ / "public" / "props_compare"
BG_OUTPOST = PROJ / "public" / "assets" / "backgrounds" / "bg_outpost.png"
BG_HIGHWAY = PROJ / "public" / "assets" / "backgrounds" / "bg_highway.png"
OLD_PROPS = PROJ / "public" / "assets" / "props"
OLD_BGS = PROJ / "public" / "assets" / "backgrounds"

OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))

STUDIOS = [
    {"id": "moss", "name": "MOSS Image (本地 · 场景风格参考)", "studio_port": 8220, "engine_port": 8219, "engine_prefix": "/api/", "supports_ref": True},
    {"id": "krea2", "name": "Krea 2 (本地 · 文生图)", "studio_port": 8210, "engine_port": 8209, "engine_prefix": "/", "supports_ref": False},
    {"id": "anima", "name": "Anima (本地 · 二次元像素专精)", "studio_port": 8200, "engine_port": 8199, "engine_prefix": "/", "supports_ref": False},
    {"id": "qwen21", "name": "Qwen Image 2.1 Turbo (本地 · 场景参考)", "studio_port": 8230, "engine_port": 8229, "engine_prefix": "/", "supports_ref": True},
]

CATEGORIES = [
    {
        "id": "door",
        "label": "门 · Door",
        "previewBg": "bg_outpost.png",
        "size": (512, 640),
        "transparent": True,
        "ref": BG_OUTPOST,
        "versions": {
            "v1": {
                "tag": "V1 · 工业防爆钢门",
                "zh": "2D横版末日生存游戏单个独立场景素材：厚重锈蚀铆钉防爆钢门，镶嵌在斑驳裂纹混凝土厚门框内，门顶积雪并带一盏微弱暖黄金属壁灯，严格正侧面平视视角（无透视歪斜），精致高密HD-2D像素艺术风格，参考图1的冷蓝雪原末日色调与硬朗深色像素描边，居中完整构图，四周留白。背景必须是100%纯平亮荧光绿（#00FF00），无渐变、无地面阴影、无文字。",
                "en": "Single isolated 2D side-scrolling post-apocalyptic game prop: heavy rusted riveted steel blast door set inside a thick cracked concrete doorframe, snow piled on top ledge, dim warm amber bulkhead lamp above, strictly flat front-facing orthographic view for 2D platformer, crisp HD-2D anime pixel art style like Eastward and Metal Slug, cold slate-blue and weathered steel palette, sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 chromakey background, zero gradient, zero cast shadow, zero text.",
                "anima": "game asset, prop, single isolated object, heavy rusted steel blast door, thick cracked concrete frame, snow on top, warm bulkhead light, strictly orthographic front view, 2d side-scroller, crisp HD pixel art, Eastward style, Metal Slug style, dark outlines, weathered metal, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
            },
            "v2": {
                "tag": "V2 · 末日封板木铁门",
                "zh": "2D横版末日生存游戏单个独立场景素材：废弃建筑厚重木铁复合大门，斑驳冰霜砖石门框，门板斜钉着几根风化加固木条与铁皮包角，门框边缘挂着细小冰凌与薄雪，严格平视正视图，精致二次元高密像素画风，参考图1的像素质感与冷色末日色板，清晰深色描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无渐变、无地面投影、无文字。",
                "en": "Single isolated 2D side-scrolling survival game prop: weathered heavy wood-and-iron reinforced doorway inside a frosted cracked brick arch frame, diagonal wooden barricade planks nailed across door with iron corner plates and tiny icicles, strictly flat orthographic 2D game view, crisp HD anime pixel art, cohesive cold winter wasteland palette, sharp dark pixel outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no shadow, no gradient, no text.",
                "anima": "game asset, prop, single isolated object, weathered wooden door with iron plates, barricaded planks, cracked brick doorframe, snow and icicles, strictly flat front view, 2d pixel art, crisp HD pixel art, Eastward style, dark outline, cold winter colors, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
            },
        },
    },
    {
        "id": "crate",
        "label": "箱子 · Crate",
        "previewBg": "bg_outpost.png",
        "size": (640, 640),
        "transparent": True,
        "ref": BG_OUTPOST,
        "versions": {
            "v1": {
                "tag": "V1 · 军用战术金属补给箱",
                "zh": "2D横版末日生存游戏单个独立道具素材：军用深灰橄榄色重型金属战术补给箱，四角防撞钢包边、卡扣与磨损锈迹，箱顶覆着一层薄雪，正面带一处微弱青色发光状态指示条，严格横版正侧平视，精致高密HD-2D像素艺术，参考图1的像素密度、冷冽色调与清晰深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无渐变、无文字。",
                "en": "Single isolated 2D side-scrolling survival game loot container: heavy military slate-olive steel tactical supply case with reinforced corner bumpers, metal latches, weathered scratches, thin layer of snow on lid, small glowing cyan status indicator light on front, strictly flat side-scroller front view, crisp HD-2D anime pixel art (Eastward / Metal Slug style), sharp dark outlines, centered with generous margin, 100% flat solid bright neon green #00FF00 chromakey background, zero ground shadow, zero text.",
                "anima": "game asset, prop, single isolated object, heavy military steel supply crate, tactical case, metal clasps, snow on top, tiny glowing cyan LED, flat side-view orthographic, 2d pixel art, crisp HD pixel art, Metal Slug style, dark outlines, weathered steel, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
            },
            "v2": {
                "tag": "V2 · 铁箍雪埋木质物资箱",
                "zh": "2D横版末日生存游戏单个独立道具素材：重型旧化木板物资箱，黑色铆钉铁箍加固，箱体一侧搭着半块破损军绿防寒帆布，顶部覆盖松软白雪与霜花，严格2D横版平视，精致二次元高密像素风格，参考图1的厚重材质与深蓝炭黑描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无渐变、无文字。",
                "en": "Single isolated 2D side-scrolling survival game prop: sturdy weathered wooden supply crate bound with riveted dark iron straps, a tattered olive canvas tarp draped over one corner, dusted with winter snow and frost on top, strictly flat side-view 2D platformer perspective, crisp HD-2D anime pixel art, sharp dark outlines, 3-tone pixel shading, centered with margin, 100% flat solid bright neon green #00FF00 background, no cast shadow, no text.",
                "anima": "game asset, prop, single isolated object, wooden supply crate, riveted iron bands, tattered olive cloth draped on top, snow dusted, strictly flat front view, 2d pixel art, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
            },
        },
    },
    {
        "id": "ground",
        "label": "地面 · Ground Tile",
        "previewBg": "bg_highway.png",
        "size": (1024, 384),
        "transparent": False,
        "ref": BG_HIGHWAY,
        "versions": {
            "v1": {
                "tag": "V1 · 裂纹覆雪公路断面",
                "zh": "2D横版平台跳跃游戏无缝水平平铺地面横截面纹理条（Tileset Ground Strip）：满幅填满整张画布，顶部20%是平直的覆雪裂纹深灰柏油路面与霜雪碎石边缘，下方80%是厚重的深色混凝土地基、碎石块、冻土与锈蚀预埋钢筋断面，严格左右边缘可无缝衔接平铺，参考图1的冷雪末日公路画风与HD-2D高密像素质感，深色硬朗纹理，无天空留白、无人物、无文字。",
                "en": "Seamless horizontally tileable 2D side-scrolling platformer ground cross-section texture filling the entire frame edge to edge: top 22% is a flat level cracked dark asphalt road edge dusted with cold winter snow and gravel; bottom 78% is dense underground strata of cracked dark concrete slabs, frozen dark earth, embedded rocks, and rusted pipes/rebar. Strictly flat orthographic side-view cross section, crisp HD-2D anime pixel art (Metal Slug / Eastward style), cold slate-grey and frost palette, seamless left-to-right tile edges, no sky, no characters, no text.",
                "anima": "game asset, seamless texture, tileable ground cross section, side-scroller platformer floor tile, filling entire image, top edge cracked asphalt road with snow and ice, underground dark frozen soil and concrete rubble and rusted pipes, crisp HD pixel art, cold slate winter palette, flat side view, no sky, no characters, no text",
            },
            "v2": {
                "tag": "V2 · 冻原松林厚雪土层",
                "zh": "2D横版平台跳跃游戏无缝水平平铺地面横截面纹理条：满幅填满整张画布，顶部25%是平直的蓬松蓝白积雪层夹杂冰霜枯草与暗绿寒地苔藓，下方75%是深褐暗灰冻土、盘错树根、碎岩块与冰晶裂隙，左右边缘严格水平可无缝平铺，参考图1的HD-2D高密像素画风，无天空、无人物、无文字。",
                "en": "Seamless horizontally tileable 2D side-scrolling platformer ground cross-section strip filling 100% of the canvas edge to edge: top 25% is a flat snowy tundra surface with blue-white snow drift, frozen moss tufts, and withered grass; bottom 75% is deep dark frozen soil, tangled pine roots, layered slate rocks, and tiny icicles. Crisp HD-2D anime pixel art (Eastward / Blasphemous winter style), seamless left and right edges, no sky, no characters, no text.",
                "anima": "game asset, seamless texture, tileable ground cross section, side-scroller floor tile, filling entire image, top snow drift with frozen moss and grass, underground dark frozen earth with tree roots and grey rocks, crisp HD pixel art, Eastward style, cold winter palette, no sky, no characters, no text",
            },
        },
    },
    {
        "id": "platform",
        "label": "跳台 · Platform",
        "previewBg": "bg_outpost.png",
        "size": (896, 448),
        "transparent": True,
        "ref": BG_OUTPOST,
        "versions": {
            "v1": {
                "tag": "V1 · 工业钢格栅高架跳台",
                "zh": "2D横版动作游戏单个独立可站立高台跳台素材：水平工字钢与镂空防滑钢格栅搭建的工业空中栈道，左右带简短角铁斜撑，平台顶面平直并覆有薄雪与少量褪色黄黑警示条纹，严格正侧面平视，精致高密HD-2D像素画风，参考图1的冷灰钢铁质感与清晰像素描边，居中水平放置、四周留白。背景必须是100%纯平亮荧光绿（#00FF00），无立柱延伸到底、无阴影、无文字。",
                "en": "Single isolated 2D side-scrolling platformer elevated catwalk ledge prop: horizontal weathered dark steel I-beam and industrial metal grating walkway with short riveted steel corner brackets underneath, flat walkable top surface dusted with winter snow and faded hazard stripes on beam face, strictly flat orthographic side view, crisp HD-2D anime pixel art (Metal Slug / Eastward style), sharp dark outlines, floating horizontally centered with margin, 100% flat solid bright neon green #00FF00 background, no long legs, no cast shadow, no text.",
                "anima": "game asset, prop, single isolated floating platform ledge, horizontal industrial steel catwalk, riveted I-beam, snow dusted top, short metal support brackets, strictly flat side view, 2d platformer asset, crisp HD pixel art, cold steel grey palette, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
            },
            "v2": {
                "tag": "V2 · 废墟木钢加固栈道台",
                "zh": "2D横版动作游戏单个独立可站立高台跳台素材：厚实风化旧木板与铆钉铁片加固的废墟空中跳台，下方带三角形木铁斜撑，平台顶面平直且积着白雪，底沿挂着几根细小冰柱，严格正侧面平视，精致二次元高密像素画风，参考图1的色调与清晰深色描边，居中水平放置。背景必须是100%纯平亮荧光绿（#00FF00），无阴影、无文字。",
                "en": "Single isolated 2D side-scrolling platformer wooden-and-iron elevated ledge prop: sturdy weathered timber planks bolted with rusted iron brackets and short diagonal timber braces underneath, flat horizontal walkable top covered with patchy winter snow and tiny icicles hanging beneath, strictly flat orthographic side view, crisp HD-2D anime pixel art, sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 chromakey background, no cast shadow, no text.",
                "anima": "game asset, prop, single isolated floating platform ledge, horizontal weathered wooden plank walkway with iron bolts, snow on top, tiny icicles underneath, strictly flat side view, 2d platformer asset, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
            },
        },
    },
    {
        "id": "vehicle",
        "label": "车辆 · Wrecked Vehicle",
        "previewBg": "bg_highway.png",
        "size": (896, 512),
        "transparent": True,
        "ref": BG_HIGHWAY,
        "versions": {
            "v1": {
                "tag": "V1 · 锈蚀雪埋废土越野车",
                "zh": "2D横版末日生存游戏单个独立场景道具：正侧面废弃锈蚀硬派越野车/军用侦察吉普残骸，车顶平直可站立跳跃，车窗碎裂、车漆斑驳生锈、车顶与引擎盖覆着厚雪与霜冻，轮胎半瘪，严格100%纯侧面平视（水平朝右），精致高密HD-2D像素画风，参考图1的末日公路车残骸质感与深色像素描边，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无地面背景、无阴影、无文字。",
                "en": "Single isolated 2D side-scrolling post-apocalyptic game prop: abandoned rusted boxy off-road SUV / military utility jeep wreck seen in strictly flat 100% side profile facing right, flat roof suitable as a jumpable platform, shattered side windows, weathered olive-slate rusted body panels, snow piled on roof and hood, deflated tires, crisp HD-2D anime pixel art (Metal Slug / Eastward style), sharp dark pixel outlines, centered with generous margin, 100% flat solid bright neon green #00FF00 chromakey background, zero ground, zero cast shadow, zero text.",
                "anima": "game asset, prop, single isolated object, abandoned rusted military SUV jeep wreck, strictly 100% flat side profile view facing right, flat snow-covered roof, broken windows, weathered metal, 2d side-scroller prop, crisp HD pixel art, Metal Slug style, cold winter colors, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
            },
            "v2": {
                "tag": "V2 · 废弃老式雪原旅行轿车",
                "zh": "2D横版末日生存游戏单个独立场景道具：正侧面废弃老式末日旅行轿车残骸，褪色蓝灰与铁锈斑驳车身，车顶平直堆着积雪与冰棱，破碎车窗、微翘的引擎盖，严格100%纯侧面平视（朝右），精致二次元高密像素画风，参考图1的公路雪景配色与硬朗像素轮廓，居中完整。背景必须是100%纯平亮荧光绿（#00FF00），无地面背景、无阴影、无文字。",
                "en": "Single isolated 2D side-scrolling survival game prop: derelict 1990s station wagon sedan car wreck seen in strictly flat 100% side profile facing right, faded slate-blue paint with rust patches, flat snow-draped roof suitable as a platform ledge, cracked glass, slightly popped hood, worn tires, crisp HD-2D anime pixel art (Eastward / Metal Slug aesthetic), sharp dark outlines, centered with margin, 100% flat solid bright neon green #00FF00 background, no road, no shadow, no text.",
                "anima": "game asset, prop, single isolated object, derelict old station wagon car wreck, faded blue-grey rusted paint, snow on roof, shattered windows, strictly 100% flat side profile facing right, 2d side-scroller prop, crisp HD pixel art, Eastward style, dark outlines, solid flat bright neon green background, #00FF00, simple background, no shadow, no humans",
            },
        },
    },
]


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
        print(f"  [VRAM] Freed {studio['id']} (:{ep})")
    except Exception:
        pass


def clear_zturbo_queue():
    try:
        req = urllib.request.Request(
            "http://127.0.0.1:8239/queue",
            data=json.dumps({"clear": True}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with OPENER.open(req, timeout=5) as r:
            r.read()
    except Exception:
        pass


def wake_qwen21_if_needed() -> bool:
    try:
        st = http_json("http://127.0.0.1:8230/state", "127.0.0.1:8230", timeout=5)
        if st.get("jobs") is not None:
            return True
    except Exception:
        return False
    # Launch Qwen21 ComfyUI backend cleanly using the exact documented command from server.py
    print("  [Qwen21] Backend was down, waking :8229...")
    py = r"F:\ComfyUIDesktop-Workspace\ComfyUI\ComfyUI\.venv\Scripts\python.exe"
    core = r"F:\ComfyUIDesktop-Workspace\ComfyUI\ComfyUI"
    with open(r"E:\Qwen21Local\studio\engine.log", "ab") as log:
        subprocess.Popen(
            [
                py, "main.py", "--listen", "127.0.0.1", "--port", "8229",
                "--base-directory", r"E:\Qwen21Local",
                "--disable-auto-launch", "--disable-all-custom-nodes",
                "--whitelist-custom-nodes", "ComfyUI-GGUF", "--offline",
                "--disable-mmap", "--disable-pinned-memory",
                "--disable-async-offload", "--disable-fast-disk", "--disable-dynamic-vram",
            ],
            cwd=core, stdout=log, stderr=log, creationflags=subprocess.CREATE_NO_WINDOW,
        )
    for _ in range(30):
        time.sleep(1.5)
        try:
            st = http_json("http://127.0.0.1:8230/state", "127.0.0.1:8230", timeout=4)
            if st.get("jobs") is not None:
                print("  [Qwen21] Engine :8229 is UP!")
                return True
        except Exception:
            pass
    print("  [Qwen21] Failed to wake :8229 in time")
    return False


def upload_ref(studio: dict, img_path: Path) -> str:
    port = studio["studio_port"]
    base = f"http://127.0.0.1:{port}"
    b64 = base64.b64encode(img_path.read_bytes()).decode("ascii")
    res = http_json(f"{base}/ref", f"127.0.0.1:{port}", origin=base, payload={"data": b64}, timeout=30)
    return res["file"]


def submit_and_wait(studio: dict, payload: dict, timeout_sec: int = 180) -> tuple[bytes, float]:
    port = studio["studio_port"]
    base = f"http://127.0.0.1:{port}"
    before = set(http_json(f"{base}/state", f"127.0.0.1:{port}")["files"])
    t0 = time.time()
    resp = http_json(f"{base}/render", f"127.0.0.1:{port}", origin=base, payload=payload, timeout=30)
    if "error" in resp:
        raise RuntimeError(resp["error"])
    pid = resp.get("prompt_id")
    deadline = t0 + timeout_sec
    while time.time() < deadline:
        time.sleep(1.5)
        st = http_json(f"{base}/state", f"127.0.0.1:{port}")
        if st.get("jobs") is None:
            raise RuntimeError("Engine disconnected/OOM")
        if pid and pid in (st.get("errors") or []):
            raise RuntimeError(f"Job {pid} errored")
        new_files = [f for f in st["files"] if f not in before]
        if new_files:
            fname = new_files[0]
            elapsed = round(time.time() - t0, 1)
            img_req = urllib.request.Request(f"{base}/image?name={fname}", headers={"Host": f"127.0.0.1:{port}"})
            with OPENER.open(img_req, timeout=30) as r:
                return r.read(), elapsed
    raise TimeoutError(f"Timeout {timeout_sec}s on {studio['id']}")


def chroma_key_and_trim(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Sample corners
    samples = [px[cx, cy][:3] for cx in (2, w - 3, w // 2) for cy in (2, h - 3)]
    bg_r = sorted(s[0] for s in samples)[len(samples) // 2]
    bg_g = sorted(s[1] for s in samples)[len(samples) // 2]
    bg_b = sorted(s[2] for s in samples)[len(samples) // 2]
    is_green = bg_g > 125 and (bg_g - max(bg_r, bg_b)) > 36

    def is_bg(r, g, b, strict=False):
        if is_green:
            if strict:
                return g > 130 and (g - max(r, b)) > 48
            return g > 102 and (g - max(r, b)) > 24
        tol = 36 if strict else 52
        return abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b) < tol * 2.1

    visited = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(*px[x, y][:3], strict=False):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_bg(*px[x, y][:3], strict=False):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if is_bg(*px[nx, ny][:3], strict=False):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    if is_green:
        # Remove interior green pockets (car windows / under platform brackets)
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and is_bg(r, g, b, strict=True):
                    px[x, y] = (0, 0, 0, 0)
        # Clean 1px green fringe & despill
        to_del = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if g > max(r, b) + 14 and any(px[nx, ny][3] == 0 for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))):
                    if g > 125 and (r + b) < 165:
                        to_del.append((x, y))
                    else:
                        px[x, y] = (r, min(g, int((r + b) * 0.52)), b, 255)
        for x, y in to_del:
            px[x, y] = (0, 0, 0, 0)

    bb = rgba.getbbox()
    if bb:
        pad = 6
        x0, y0, x1, y1 = max(0, bb[0] - pad), max(0, bb[1] - pad), min(w, bb[2] + pad), min(h, bb[3] + pad)
        rgba = rgba.crop((x0, y0, x1, y1))
    return rgba


def create_baseline_assets(base_dir: Path) -> dict:
    base_dir.mkdir(parents=True, exist_ok=True)
    # Copy existing door, crate, ground tile; render exact procedural screenshots of current abstract platform & car!
    Image.open(OLD_PROPS / "doorway_door.png").save(base_dir / "door.png")
    Image.open(OLD_PROPS / "scavenge_crate.png").save(base_dir / "crate.png")
    # Tile current 64x64 roadside_gravel into a ground strip for fair comparison
    tile = Image.open(OLD_BGS / "roadside_gravel.png").convert("RGBA")
    gstrip = Image.new("RGBA", (384, 128), (9, 13, 22, 255))
    for gx in range(0, 384, tile.width):
        for gy in range(0, 128, tile.height):
            gstrip.paste(tile, (gx, gy), tile)
    ImageDraw.Draw(gstrip).rectangle([0, 0, 384, 4], fill=(207, 228, 245, 220))
    gstrip.save(base_dir / "ground.png")

    # Current procedural steel platform (literal colored rectangles from renderer.ts!)
    plat = Image.new("RGBA", (260, 80), (0, 0, 0, 0))
    d = ImageDraw.Draw(plat)
    d.rectangle([24, 24, 34, 78], fill=(38, 49, 64, 210))
    d.rectangle([226, 24, 236, 78], fill=(38, 49, 64, 210))
    d.rectangle([10, 10, 250, 26], fill=(58, 74, 94, 255), outline=(19, 25, 36, 255), width=2)
    d.rectangle([14, 12, 246, 16], fill=(82, 200, 232, 255))
    plat.save(base_dir / "platform.png")

    # Current procedural wrecked car (literal roundRect + 2 black circles from renderer.ts!)
    car = Image.new("RGBA", (220, 100), (0, 0, 0, 0))
    dc = ImageDraw.Draw(car)
    dc.rounded_rectangle([24, 12, 196, 48], radius=6, fill=(54, 68, 84, 255))
    dc.rounded_rectangle([10, 36, 210, 82], radius=5, fill=(40, 50, 64, 255))
    dc.rectangle([34, 18, 186, 34], fill=(82, 117, 143, 255))
    dc.rectangle([18, 10, 202, 14], fill=(218, 240, 255, 255))
    dc.ellipse([30, 66, 62, 98], fill=(20, 24, 33, 255))
    dc.ellipse([158, 66, 190, 98], fill=(20, 24, 33, 255))
    car.save(base_dir / "vehicle.png")

    return {
        "door": "baseline/door.png",
        "crate": "baseline/crate.png",
        "ground": "baseline/ground.png",
        "platform": "baseline/platform.png",
        "vehicle": "baseline/vehicle.png",
    }


def make_payload(studio_id: str, cat: dict, ver_key: str, ref_file: str | None, seed: int) -> tuple[dict, str]:
    w, h = cat["size"]
    v = cat["versions"][ver_key]

    if studio_id == "moss":
        pos = v["zh"]
        return {
            "positive": pos,
            "width": w,
            "height": h,
            "steps": 10,
            "cfg": 1,
            "turbo": 1,
            "seed": seed,
            "references": [{"file": ref_file, "label": "仅参考画面HD-2D像素密度、冷蓝雪原色调、硬朗深色轮廓与废土材质质感，不要复制背景建筑"}] if ref_file else [],
        }, pos

    if studio_id == "qwen21":
        # Compact dimensions divisible by 32 for smooth 16GB VRAM execution
        qw = max(512, (int(w * 0.85) // 32) * 32)
        qh = max(384, (int(h * 0.85) // 32) * 32)
        pos = v["zh"]
        return {
            "positive": pos,
            "negative": "模糊, 写实3D, 倾斜透视, 地面阴影, 渐变背景, 文字, 人物",
            "width": qw,
            "height": qh,
            "steps": 8,
            "cfg": 1,
            "variant": "turbo",
            "seed": seed,
            "references": [{"file": ref_file, "label": "仅参考画风、像素密度、冷蓝雪原色调与硬朗材质"}] if ref_file else [],
        }, pos

    if studio_id == "krea2":
        pos = v["en"]
        return {
            "positive": pos,
            "width": w,
            "height": h,
            "steps": 8,
            "cfg": 1,
            "seed": seed,
            "references": [],
        }, pos

    # Anima
    pos = v["anima"]
    neg = "blurry, 3d, realistic, photo, isometric, angled perspective, drop shadow, cast shadow, gradient background, text, watermark, human, character, cropped"
    return {
        "positive": pos,
        "negative": neg,
        "width": w,
        "height": h,
        "steps": 22,
        "cfg": 5,
        "seed": seed,
        "references": [],
    }, pos


def save_manifest(manifest: dict):
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    (OUT_ROOT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    clear_zturbo_queue()
    for s in STUDIOS:
        free_vram(s)

    baselines = create_baseline_assets(OUT_ROOT / "baseline")
    manifest = {
        "generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "categories": [
            {
                "id": c["id"],
                "label": c["label"],
                "previewBg": c["previewBg"],
                "transparent": c["transparent"],
                "baseline": baselines[c["id"]],
                "v1Tag": c["versions"]["v1"]["tag"],
                "v2Tag": c["versions"]["v2"]["tag"],
            }
            for c in CATEGORIES
        ],
        "models": [],
    }
    save_manifest(manifest)

    for s_idx, studio in enumerate(STUDIOS):
        sid = studio["id"]
        sdir = OUT_ROOT / sid
        sdir.mkdir(exist_ok=True)

        if sid == "qwen21":
            if not wake_qwen21_if_needed():
                manifest["models"].append({
                    "id": sid,
                    "name": studio["name"],
                    "status": "offline",
                    "note": "Qwen 2.1 后端引擎未就绪",
                    "items": {},
                })
                save_manifest(manifest)
                continue

        print(f"\n=== Running {studio['name']} ===")
        entry = {
            "id": sid,
            "name": studio["name"],
            "status": "running",
            "note": "",
            "items": {c["id"]: {"v1": None, "v2": None} for c in CATEGORIES},
        }
        manifest["models"].append(entry)
        save_manifest(manifest)

        # Upload reference backgrounds once per ref-capable studio
        ref_cache: dict[str, str] = {}
        if studio["supports_ref"]:
            for ref_p in (BG_OUTPOST, BG_HIGHWAY):
                try:
                    ref_cache[str(ref_p)] = upload_ref(studio, ref_p)
                except Exception as ex:
                    print(f"  [WARN] ref upload failed for {sid}: {ex}")

        aborted = False
        for c_idx, cat in enumerate(CATEGORIES):
            if aborted:
                break
            cid = cat["id"]
            ref_file = ref_cache.get(str(cat["ref"])) if studio["supports_ref"] else None
            for v_idx, vkey in enumerate(("v1", "v2")):
                seed = 9000 + s_idx * 100 + c_idx * 10 + v_idx
                payload, pos = make_payload(sid, cat, vkey, ref_file, seed)
                try:
                    raw_bytes, elapsed = submit_and_wait(studio, payload, timeout_sec=160)
                    raw_fname = f"{cid}_{vkey}_raw.png"
                    (sdir / raw_fname).write_bytes(raw_bytes)
                    im = Image.open(sdir / raw_fname).convert("RGB")
                    if cat["transparent"]:
                        cut = chroma_key_and_trim(im)
                        cut_fname = f"{cid}_{vkey}.png"
                        cut.save(sdir / cut_fname)
                        final_rel = f"{sid}/{cut_fname}"
                    else:
                        final_rel = f"{sid}/{raw_fname}"
                    entry["items"][cid][vkey] = {
                        "status": "ok",
                        "file": final_rel,
                        "raw": f"{sid}/{raw_fname}",
                        "timeSec": elapsed,
                        "size": f"{payload['width']}×{payload['height']}",
                        "prompt": pos,
                    }
                    print(f"  [OK] {sid} {cid}/{vkey} in {elapsed}s")
                except Exception as ex:
                    print(f"  [ERR] {sid} {cid}/{vkey}: {ex}")
                    entry["items"][cid][vkey] = {"status": "error", "error": str(ex), "prompt": pos}
                    if "disconnected" in str(ex).lower() or "oom" in str(ex).lower():
                        entry["note"] = "显存受限导致后续项跳过"
                        aborted = True
                        break
                save_manifest(manifest)
                # For heavy Qwen21, free VRAM after each image to prevent OOM
                if sid == "qwen21":
                    free_vram(studio)

        entry["status"] = "done"
        free_vram(studio)
        save_manifest(manifest)

    # Record Z-Image Turbo diagnostic transparently
    manifest["models"].append({
        "id": "zturbo",
        "name": "Z-Image Turbo (本地 · 加载器异常)",
        "status": "error",
        "note": "本地 UNETLoader 加载 safetensors 触发 PyO3 Panic（需修复权重加载配置后可用）",
        "items": {},
    })
    save_manifest(manifest)
    print("\nALL PROP BENCHMARKS COMPLETE!")


if __name__ == "__main__":
    main()
