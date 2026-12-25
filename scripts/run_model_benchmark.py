import base64
import json
import math
import time
import urllib.request
from collections import deque
from pathlib import Path
from PIL import Image

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
OUT_ROOT = PROJ / "public" / "compare"
REF_IMG = Path(r"F:\OpenCodeWorkingDirectory\game_demo\html_demo\assets_raw\character_ref\霜叶\图片和附件\image 6.png")
NB_WALK = Path(r"C:\Users\FebFrost\.gemini\antigravity\brain\27ef921d-f5cd-4e7a-8971-c49039d61c8f\frostleaf_walk_nanobanana_1798176792439.jpg")
OLD_CHAR_DIR = PROJ / "public" / "assets" / "characters"

OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))

STUDIOS = [
    {"id": "moss", "name": "MOSS Image (本地 · 参考图编辑)", "studio_port": 8220, "engine_port": 8219, "engine_prefix": "/api/"},
    {"id": "qwen21", "name": "Qwen Image 2.1 Turbo (本地 · 参考图编辑)", "studio_port": 8230, "engine_port": 8229, "engine_prefix": "/"},
    {"id": "zturbo", "name": "Z-Image Turbo (本地 · 文生图)", "studio_port": 8240, "engine_port": 8239, "engine_prefix": "/"},
    {"id": "krea2", "name": "Krea 2 (本地 · 文生图)", "studio_port": 8210, "engine_port": 8209, "engine_prefix": "/"},
    {"id": "anima", "name": "Anima (本地 · 二次元专精)", "studio_port": 8200, "engine_port": 8199, "engine_prefix": "/"},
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


def free_engine_vram(studio: dict):
    ep = studio["engine_port"]
    prefix = studio["engine_prefix"]
    url = f"http://127.0.0.1:{ep}{prefix}free"
    try:
        req = urllib.request.Request(
            url,
            data=json.dumps({"unload_models": True, "free_memory": True}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with OPENER.open(req, timeout=10) as r:
            r.read()
        print(f"  [VRAM] Freed models on {studio['id']} (:{ep})")
    except Exception as e:
        print(f"  [VRAM] Free skip on {studio['id']}: {e}")


def upload_ref(studio: dict, img_path: Path) -> str:
    port = studio["studio_port"]
    base = f"http://127.0.0.1:{port}"
    b64 = base64.b64encode(img_path.read_bytes()).decode("ascii")
    res = http_json(f"{base}/ref", f"127.0.0.1:{port}", origin=base, payload={"data": b64}, timeout=30)
    return res["file"]


def submit_and_wait(studio: dict, payload: dict, timeout_sec: int = 360) -> tuple[bytes, float]:
    port = studio["studio_port"]
    base = f"http://127.0.0.1:{port}"
    before = set(http_json(f"{base}/state", f"127.0.0.1:{port}")["files"])
    t0 = time.time()
    resp = http_json(f"{base}/render", f"127.0.0.1:{port}", origin=base, payload=payload, timeout=30)
    if "error" in resp:
        raise RuntimeError(f"Render error: {resp['error']}")
    prompt_id = resp.get("prompt_id")
    print(f"  Submitted to {studio['id']} (prompt_id={prompt_id})...")

    deadline = t0 + timeout_sec
    while time.time() < deadline:
        time.sleep(2.0)
        st = http_json(f"{base}/state", f"127.0.0.1:{port}")
        if prompt_id and prompt_id in (st.get("errors") or []):
            raise RuntimeError(f"Job {prompt_id} failed on {studio['id']}")
        new_files = [f for f in st["files"] if f not in before]
        if new_files:
            fname = new_files[0]
            elapsed = round(time.time() - t0, 1)
            img_req = urllib.request.Request(
                f"{base}/image?name={fname}",
                headers={"Host": f"127.0.0.1:{port}"},
            )
            with OPENER.open(img_req, timeout=30) as r:
                raw_png = r.read()
            print(f"  Done {studio['id']} -> {fname} in {elapsed}s")
            return raw_png, elapsed
    raise TimeoutError(f"Timeout waiting for {studio['id']}")


def auto_chroma_key(img: Image.Image) -> Image.Image:
    """Smart edge-seeded background removal (works for green screen, white, grey, or any flat studio bg)."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Sample corners to determine dominant background color
    samples = []
    for cx in (2, w - 3, w // 2):
        for cy in (2, h - 3):
            samples.append(px[cx, cy][:3])
    # Median corner color
    bg_r = sorted(s[0] for s in samples)[len(samples) // 2]
    bg_g = sorted(s[1] for s in samples)[len(samples) // 2]
    bg_b = sorted(s[2] for s in samples)[len(samples) // 2]
    is_green_bg = bg_g > 130 and (bg_g - max(bg_r, bg_b)) > 45

    def matches_bg(r, g, b, tol=42):
        if is_green_bg:
            return g > 110 and (g - max(r, b)) > 32
        return abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b) < tol * 2.2

    visited = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if matches_bg(r, g, b):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if matches_bg(r, g, b):
                    visited[y][x] = True
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if matches_bg(r, g, b, tol=36):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    if is_green_bg:
        # Remove enclosed green pockets + despill border pixels
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and g > 135 and (g - max(r, b)) > 52:
                    px[x, y] = (0, 0, 0, 0)
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a > 0 and g > max(r, b) + 16:
                    if any(px[nx, ny][3] == 0 for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))):
                        px[x, y] = (r, min(g, int((r + b) * 0.52)), b, 255)
    return rgba


def slice_4_frames(img: Image.Image, out_dir: Path, prefix: str):
    rgba = auto_chroma_key(img)
    w, h = rgba.size
    px = rgba.load()
    col_has = [False] * w
    for x in range(w):
        for y in range(h):
            if px[x, y][3] > 24:
                col_has[x] = True
                break

    segs = []
    in_s = False
    st = 0
    for x in range(w):
        if col_has[x] and not in_s:
            st = x
            in_s = True
        elif not col_has[x] and in_s:
            if x - st > max(16, w // 32):
                segs.append((st, x))
            in_s = False
    if in_s and w - st > max(16, w // 32):
        segs.append((st, w))

    # If model produced 4 clean segments use them, else uniform 4-column slice
    if len(segs) != 4:
        cw = w // 4
        segs = [(i * cw, (i + 1) * cw) for i in range(4)]

    crops = []
    heights = []
    for sx, ex in segs:
        sub = rgba.crop((sx, 0, ex, h))
        bb = sub.getbbox()
        if bb:
            t = sub.crop(bb)
            crops.append(t)
            heights.append(t.height)
        else:
            crops.append(Image.new("RGBA", (96, 128), (0, 0, 0, 0)))

    ref_h = max(heights) if heights else 96
    out_w, out_h, target_h, foot_y = 128, 128, 102, 118
    scale = target_h / float(ref_h)
    paths = []
    for idx, t in enumerate(crops):
        nw = max(1, int(round(t.width * scale)))
        nh = max(1, int(round(t.height * scale)))
        if nw > out_w - 8:
            s2 = (out_w - 8) / float(nw)
            nw = int(round(nw * s2))
            nh = int(round(nh * s2))
        rs = t.resize((nw, nh), Image.Resampling.NEAREST)
        canvas = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
        canvas.paste(rs, ((out_w - nw) // 2, foot_y - nh), rs)
        fname = f"{prefix}_{idx}.png"
        canvas.save(out_dir / fname)
        paths.append(fname)
    return paths


def build_prompts(studio_id: str, action: str, ref_file: str | None) -> tuple[dict, str]:
    is_walk = action == "walk"

    if studio_id == "moss":
        act_zh = (
            "4帧循环行走动画（从左到右：第1帧右脚迈出左臂前摆，第2帧重心下沉过渡，第3帧左脚迈出右臂前摆，第4帧抬步过渡回到第1帧）"
            if is_walk
            else "4帧循环高速奔跑动画（从左到右：身体明显前倾，第1帧右腿大步前跨腾空冲刺，第2帧前脚着地压缩，第3帧左腿大步前跨冲刺，第4帧后蹬腾空过渡，红黑衣摆与银色狐尾向后飘动）"
        )
        pos = (
            f"2D横版动作游戏二次元像素精灵表（Sprite Sheet），纯平横排1行4列共4个等距角色，严格纯侧视全部朝右。"
            f"参考图1主角外观：银白短发、黑色狐耳内红、毛绒银灰黑尖狐尾、红色头戴耳机、红黑拼色战术冬装帽衫、深灰绑腿裤与黑色作战短靴，3.5头身精致高密像素画风格（类似东来Eastward与合金弹头），清晰深色像素描边，2-3档明暗。"
            f"动作：{act_zh}。4个角色彼此留出充足间距绝不重叠，身高与脚底基线完全一致。"
            f"背景必须是100%纯平亮荧光绿（#00FF00），无渐变、无网格线、无地面阴影、无文字。"
        )
        payload = {
            "positive": pos,
            "width": 1280,
            "height": 640,
            "steps": 10,
            "cfg": 1,
            "turbo": 1,
            "seed": 4201 if is_walk else 4202,
            "references": [{"file": ref_file, "label": "主角霜叶的银发、黑狐耳、红耳机、红黑战术冬装外套与毛绒狐尾设定"}] if ref_file else [],
        }
        return payload, pos

    if studio_id == "qwen21":
        act_zh = (
            "从左到右4帧连贯侧视行走循环：第1帧右脚向前迈步、第2帧过渡下沉、第3帧左脚向前迈步、第4帧过渡抬脚"
            if is_walk
            else "从左到右4帧连贯侧视疾跑循环：身体前倾冲刺，第1帧右腿大幅前跨、第2帧着地缓冲、第3帧左腿大幅前跨、第4帧蹬地腾空，衣摆与狐尾随风后扬"
        )
        pos = (
            f"一张横版2D像素游戏角色序列帧精灵表（Sprite Sheet），单行水平排列4个独立角色帧，严格纯侧面全部朝向右方。"
            f"角色严格保持图1的二次元北极狐少女造型：银白短发、黑狐耳、红色耳机、红黑战术连帽冬装、深灰战术裤、黑短靴、银灰大狐尾，3.5头身动漫像素画风，像素边缘锐利无抗锯齿。"
            f"{act_zh}。四帧间隔均匀互不接触，人物高度与脚底水平线严格对齐。"
            f"背景为纯平实色荧光绿（#00FF00），无任何网格线、无地面阴影、无文字编号。"
        )
        payload = {
            "positive": pos,
            "negative": "模糊, 写实3D, 渐变背景, 地面投影, 网格线, 文字, 多余肢体, 角色重叠",
            "width": 1280,
            "height": 640,
            "steps": 8,
            "cfg": 1,
            "variant": "turbo",
            "seed": 5201 if is_walk else 5202,
            "references": [{"file": ref_file, "label": "主角霜叶外观：银发、黑狐耳、红耳机、红黑冬装帽衫与毛绒银尾"}] if ref_file else [],
        }
        return payload, pos

    if studio_id == "zturbo":
        act_en = (
            "4-frame seamless side-view walk cycle from left to right: frame 1 right foot forward left arm forward, frame 2 passing weight shift, frame 3 left foot forward right arm forward, frame 4 passing stride back to start"
            if is_walk
            else "4-frame dynamic side-view fast run cycle from left to right: leaning forward sprint, frame 1 wide right leg stride airborne, frame 2 landing compression, frame 3 wide left leg stride airborne, frame 4 push-off stride, coat and fluffy fox tail streaming behind"
        )
        pos = (
            f"2D side-scrolling anime pixel art game sprite sheet arranged in a single horizontal row of 4 evenly spaced full-body frames facing strictly right. "
            f"Subject: 3.5-head-tall chibi-anime arctic fox girl survivor with silver-white short hair, dark black fox ears with crimson inner ear, fluffy silver fox tail, red headphones, red-and-black oversized winter tactical hoodie jacket, dark grey tactical leggings with knee straps, black winter combat boots. "
            f"Action: {act_en}. "
            f"Authentic 32-bit HD pixel art style like Eastward and Metal Slug, crisp dark outlines, 2-tone cel shading, strict identical character proportions, invariant outfit and color palette across all 4 frames, unified foot baseline, generous empty space between sprites so they never overlap. "
            f"Background is 100% flat solid bright neon green #00FF00 chromakey, zero gradient, zero grid lines, zero floor shadows, zero text, sharp pixel edges without blur."
        )
        payload = {
            "positive": pos,
            "negative": "",
            "width": 1280,
            "height": 640,
            "steps": 8,
            "cfg": 1,
            "seed": 6201 if is_walk else 6202,
            "references": [],
        }
        return payload, pos

    if studio_id == "krea2":
        act_en = (
            "4-frame looping walk cycle from left to right: contact right leg forward, down passing, contact left leg forward, up passing"
            if is_walk
            else "4-frame looping fast sprint run cycle from left to right: forward-leaning sprint right leg extended, landing contact, left leg extended, airborne gallop with trailing hoodie and fox tail"
        )
        pos = (
            f"Crisp 2D anime pixel art character sprite sheet, 1 row by 4 columns horizontal strip, 4 separate full-body sprites facing strictly right with generous space between them. "
            f"Character: arctic fox girl post-apocalyptic survivor, silver-white hair, black fox ears with red inside, fluffy silver tail, red over-ear headphones, red and black tactical winter hoodie, dark grey leggings, black combat boots, 3.5-head-tall game sprite proportion. "
            f"Animation: {act_en}. Identical height and foot baseline across all 4 frames, crisp dark pixel outlines, flat cel pixel shading, solid flat pure bright neon green #00FF00 background, no grid lines, no ground shadows, no text."
        )
        payload = {
            "positive": pos,
            "width": 1280,
            "height": 640,
            "steps": 8,
            "cfg": 1,
            "seed": 7201 if is_walk else 7202,
            "references": [],
        }
        return payload, pos

    # Anima (anime booru specialist, CFG 5 + negative prompt!)
    act_tags = (
        "walk cycle, walking, 4 frames, sequential poses, alternating legs, steady stride"
        if is_walk
        else "run cycle, running, sprinting, leaning forward, 4 frames, dynamic stride, trailing jacket, flowing tail"
    )
    pos = (
        f"masterpiece, best quality, pixel art, sprite sheet, game asset, horizontal 4-frame strip, 1x4 grid, "
        f"strictly side view, facing right, profile, full body, chibi anime proportion, 3.5 heads tall, "
        f"1girl, arctic fox girl, silver white short hair, black animal ears, fox ears, fluffy silver fox tail, "
        f"red headphones, red and black hoodie jacket, winter tactical coat, dark grey leggings, black combat boots, "
        f"{act_tags}, consistent character design, equal spacing, same height, aligned feet, "
        f"crisp pixel outline, cel shading, solid flat bright green background, chromakey green, #00FF00, simple background, no shadow"
    )
    neg = "blurry, 3d, realistic, gradient background, drop shadow, cast shadow, grid lines, border, text, watermark, overlapping characters, multiple views, front view, extra limbs, cropped"
    payload = {
        "positive": pos,
        "negative": neg,
        "width": 1280,
        "height": 640,
        "steps": 24,
        "cfg": 5,
        "seed": 8201 if is_walk else 8202,
        "references": [],
    }
    return payload, pos


def main():
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    manifest = {"generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"), "models": []}

    # 1. Include Baseline (Old Demo Frostleaf)
    base_dir = OUT_ROOT / "baseline"
    base_dir.mkdir(exist_ok=True)
    for act in ("walk", "run"):
        for i in range(4):
            src = OLD_CHAR_DIR / f"frostleaf_{act}_{i}.png"
            if src.exists():
                Image.open(src).save(base_dir / f"{act}_{i}.png")
    manifest["models"].append({
        "id": "baseline",
        "name": "旧版基线 (游戏当前使用的霜叶帧)",
        "type": "legacy",
        "supportsRef": False,
        "params": "96×128 原生帧复用",
        "walk": {"status": "ok", "timeSec": 0, "frames": [f"baseline/walk_{i}.png" for i in range(4)], "raw": None, "prompt": "沿用旧仓库 godot/assets/characters/frostleaf/walk"},
        "run": {"status": "ok", "timeSec": 0, "frames": [f"baseline/run_{i}.png" for i in range(4)], "raw": None, "prompt": "沿用旧仓库 godot/assets/characters/frostleaf/run"},
    })

    # 2. Include Nano Banana (Walk already generated; Run noted as 429 quota cooldown)
    nb_dir = OUT_ROOT / "nanobanana"
    nb_dir.mkdir(exist_ok=True)
    nb_entry = {
        "id": "nanobanana",
        "name": "Nano Banana 3 (云端 · 直接调用)",
        "type": "cloud",
        "supportsRef": False,
        "params": "gemini-nano-banana-3 · 16:9 1×4 绿幕直出",
        "walk": {"status": "missing", "timeSec": None, "frames": [], "raw": None, "prompt": ""},
        "run": {"status": "quota_429", "timeSec": None, "frames": [], "raw": None, "prompt": "触发 429 配额冷却（约 2.5 小时后重置）"},
    }
    if NB_WALK.exists():
        nb_img = Image.open(NB_WALK).convert("RGB")
        nb_img.save(nb_dir / "walk_raw.png")
        frames = slice_4_frames(nb_img, nb_dir, "walk")
        nb_entry["walk"] = {
            "status": "ok",
            "timeSec": 18.0,
            "frames": [f"nanobanana/{f}" for f in frames],
            "raw": "nanobanana/walk_raw.png",
            "prompt": "1x4 horizontal walk cycle, 3.5-head anime pixel art Frostleaf, solid #00FF00 green background",
        }
    manifest["models"].append(nb_entry)

    # 3. Pre-clear idle VRAM across all 5 studios, then run sequentially!
    for studio in STUDIOS:
        free_engine_vram(studio)
    for studio in STUDIOS:
        sid = studio["id"]
        sdir = OUT_ROOT / sid
        sdir.mkdir(exist_ok=True)
        print(f"\n=== Running {studio['name']} ===")
        entry = {
            "id": sid,
            "name": studio["name"],
            "type": "local",
            "supportsRef": sid in ("moss", "qwen21"),
            "params": "",
            "walk": {"status": "error", "error": "", "timeSec": None, "frames": [], "raw": None, "prompt": ""},
            "run": {"status": "error", "error": "", "timeSec": None, "frames": [], "raw": None, "prompt": ""},
        }

        try:
            ref_file = None
            if sid in ("moss", "qwen21") and REF_IMG.exists():
                ref_file = upload_ref(studio, REF_IMG)
                print(f"  Uploaded Frostleaf ref -> {ref_file}")

            for act in ("walk", "run"):
                payload, pos = build_prompts(sid, act, ref_file)
                entry["params"] = f"{payload['width']}×{payload['height']} · {payload['steps']} steps · CFG {payload['cfg']}"
                try:
                    raw_bytes, elapsed = submit_and_wait(studio, payload, timeout_sec=360)
                    raw_path = sdir / f"{act}_raw.png"
                    raw_path.write_bytes(raw_bytes)
                    im = Image.open(raw_path).convert("RGB")
                    frames = slice_4_frames(im, sdir, act)
                    entry[act] = {
                        "status": "ok",
                        "timeSec": elapsed,
                        "frames": [f"{sid}/{f}" for f in frames],
                        "raw": f"{sid}/{act}_raw.png",
                        "prompt": pos,
                    }
                except Exception as ex:
                    print(f"  [ERR] {sid}/{act}: {ex}")
                    entry[act] = {"status": "error", "error": str(ex), "timeSec": None, "frames": [], "raw": None, "prompt": pos}
        except Exception as ex:
            print(f"  [ERR] {sid} setup: {ex}")
            entry["walk"]["error"] = str(ex)
            entry["run"]["error"] = str(ex)
        finally:
            free_engine_vram(studio)

        manifest["models"].append(entry)
        # Save manifest incrementally after each model so progress is never lost
        (OUT_ROOT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    print("\nALL BENCHMARK RUNS COMPLETE!")


if __name__ == "__main__":
    main()
