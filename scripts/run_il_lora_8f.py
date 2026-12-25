import argparse
import io
import json
import math
import shutil
import sys
import time
import urllib.request
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_puppet_drafts as puppet

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
WORK = PROJ / "assets_raw" / "il_lora_8f"
WORK.mkdir(parents=True, exist_ok=True)
COMFY = "http://127.0.0.1:8269"
MANIFEST_PATH = PROJ / "public" / "compare" / "manifest.json"


def comfy_post(path: str, data: dict) -> dict:
    req = urllib.request.Request(
        f"{COMFY}{path}",
        data=json.dumps(data).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def comfy_upload_image(img: Image.Image, filename: str) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    raw = buf.getvalue()
    boundary = "----AntigravityBoundary7741"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="image"; filename="{filename}"\r\n'
        f"Content-Type: image/png\r\n\r\n"
    ).encode("utf-8") + raw + (
        f"\r\n--{boundary}\r\n"
        f'Content-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n'
        f"--{boundary}--\r\n"
    ).encode("utf-8")
    req = urllib.request.Request(
        f"{COMFY}/upload/image",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        res = json.loads(r.read())
    return res["name"]


def comfy_run_prompt(workflow: dict, timeout_sec: int = 180) -> tuple[Image.Image, float]:
    t0 = time.time()
    resp = comfy_post("/prompt", {"prompt": workflow})
    pid = resp["prompt_id"]
    while time.time() - t0 < timeout_sec:
        with urllib.request.urlopen(f"{COMFY}/history/{pid}", timeout=10) as r:
            hist = json.loads(r.read())
        if pid in hist:
            entry = hist[pid]
            status = entry.get("status", {})
            if status.get("status_str") == "error":
                raise RuntimeError(f"ComfyUI error: {status}")
            outputs = entry.get("outputs", {})
            for out_node in outputs.values():
                imgs = out_node.get("images")
                if imgs:
                    info = imgs[0]
                    fn = urllib.request.quote(info["filename"])
                    sf = urllib.request.quote(info.get("subfolder", ""))
                    tp = urllib.request.quote(info.get("type", "output"))
                    url = f"{COMFY}/view?filename={fn}&subfolder={sf}&type={tp}"
                    with urllib.request.urlopen(url, timeout=20) as ir:
                        im = Image.open(io.BytesIO(ir.read())).convert("RGB")
                    return im, round(time.time() - t0, 2)
        time.sleep(0.25)
    raise TimeoutError(f"ComfyUI prompt {pid} timed out")


def build_img2img_workflow(
    input_name: str,
    ckpt: str,
    loras: list[tuple[str, float, float]],
    positive: str,
    negative: str,
    seed: int,
    steps: int,
    cfg: float,
    denoise: float,
    sampler: str = "euler",
    scheduler: str = "normal",
) -> dict:
    wf = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt}},
        "2": {"class_type": "LoadImage", "inputs": {"image": input_name}},
        "3": {"class_type": "VAEEncode", "inputs": {"pixels": ["2", 0], "vae": ["1", 2]}},
    }
    model_ref = ["1", 0]
    clip_ref = ["1", 1]
    nid = 10
    for lora_name, sm, sc in loras:
        wf[str(nid)] = {
            "class_type": "LoraLoader",
            "inputs": {
                "model": model_ref,
                "clip": clip_ref,
                "lora_name": lora_name,
                "strength_model": sm,
                "strength_clip": sc,
            },
        }
        model_ref = [str(nid), 0]
        clip_ref = [str(nid), 1]
        nid += 1

    wf["4"] = {"class_type": "CLIPSetLastLayer", "inputs": {"clip": clip_ref, "stop_at_clip_layer": -2}}
    wf["5"] = {"class_type": "CLIPTextEncode", "inputs": {"text": positive, "clip": ["4", 0]}}
    wf["6"] = {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["4", 0]}}
    wf["7"] = {
        "class_type": "KSampler",
        "inputs": {
            "model": model_ref,
            "positive": ["5", 0],
            "negative": ["6", 0],
            "latent_image": ["3", 0],
            "seed": seed,
            "steps": steps,
            "cfg": cfg,
            "sampler_name": sampler,
            "scheduler": scheduler,
            "denoise": denoise,
        },
    }
    wf["8"] = {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["1", 2]}}
    wf["9"] = {"class_type": "SaveImage", "inputs": {"images": ["8", 0], "filename_prefix": "il_chibi_8f"}}
    return wf


def build_parts_filled():
    """Patch the small hollow armpit gap inside torso where the near arm was cut out."""
    parts = puppet.build_parts()
    torso_img, torso_piv = parts["torso"]
    torso_copy = torso_img.copy()
    # Fill the cut-out near-arm area (local x=86..164, y=58..206) with dark jacket charcoal so green never leaks through!
    patch = Image.new("RGBA", torso_copy.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(patch)
    dr.rounded_rectangle([88, 60, 170, 202], radius=14, fill=(36, 36, 44, 255), outline=(18, 16, 22, 255), width=4)
    # Composite patch UNDER existing torso pixels
    merged = Image.alpha_composite(patch, torso_copy)
    parts["torso"] = (merged, torso_piv)
    return parts


def render_smooth_rig_frame(parts: dict, size: int, ground_y: int, scale: float, pose: dict) -> Image.Image:
    frame = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    hip_x = size * 0.52
    lean_deg = pose["lean_deg"]
    thigh_len = parts["thigh"][2] * scale
    shin_len = parts["shin"][2] * scale

    def paste_smooth(part, pivot_local, target_pos, angle_deg, bright=1.0):
        p = part
        if bright != 1.0:
            rgb = ImageEnhance.Brightness(p.convert("RGB")).enhance(bright)
            a = p.getchannel("A")
            p = rgb.convert("RGBA")
            p.putalpha(a)
        nw = max(1, int(round(p.width * scale)))
        nh = max(1, int(round(p.height * scale)))
        p = p.resize((nw, nh), Image.LANCZOS)
        px, py = pivot_local[0] * scale, pivot_local[1] * scale
        rad = int(math.ceil(math.hypot(p.width, p.height))) + 6
        tmp = Image.new("RGBA", (rad * 2, rad * 2), (0, 0, 0, 0))
        tmp.paste(p, (int(round(rad - px)), int(round(rad - py))), p)
        rot = tmp.rotate(angle_deg, resample=Image.BICUBIC, expand=False)
        arr = np.array(rot)
        arr[:, :, 3] = np.where(arr[:, :, 3] >= 128, 255, 0).astype(np.uint8)
        rot = Image.fromarray(arr, "RGBA")
        frame.alpha_composite(rot, (int(round(target_pos[0] - rad)), int(round(target_pos[1] - rad))))

    def leg_bottom(hip_y, a1, a2):
        return hip_y + math.cos(math.radians(a1)) * thigh_len + math.cos(math.radians(a2)) * shin_len

    raw_hip_y = ground_y - (thigh_len + shin_len)
    lowest = max(
        leg_bottom(raw_hip_y, pose["r_thigh"], pose["r_shin"]),
        leg_bottom(raw_hip_y, pose["l_thigh"], pose["l_shin"]),
    )
    hip_y = raw_hip_y + (ground_y - pose["lift"] * (size / 512.0) - lowest)

    lean_rad = math.radians(-lean_deg)
    def torso_pt(dx_raw, dy_raw):
        dx, dy = dx_raw * scale, dy_raw * scale
        return (
            hip_x + dx * math.cos(lean_rad) - dy * math.sin(lean_rad),
            hip_y + dx * math.sin(lean_rad) + dy * math.cos(lean_rad),
        )

    sh_far = torso_pt(42, -126)
    sh_near = torso_pt(-38, -132)
    neck = torso_pt(16, -182)
    tail_anchor = torso_pt(-72, 10)

    def draw_leg(hip_pos, a_thigh, a_shin, bright):
        r1 = math.radians(a_thigh)
        knee = (hip_pos[0] + math.sin(r1) * thigh_len, hip_pos[1] + math.cos(r1) * thigh_len)
        paste_smooth(parts["shin"][0], parts["shin"][1], knee, a_shin, bright)
        paste_smooth(parts["thigh"][0], parts["thigh"][1], hip_pos, a_thigh, bright)

    paste_smooth(parts["tail"][0], parts["tail"][1], tail_anchor, pose["tail_deg"], 1.0)
    paste_smooth(parts["arm"][0], parts["arm"][1], sh_far, pose["l_arm"], 0.78)
    draw_leg((hip_x + 12 * scale, hip_y), pose["l_thigh"], pose["l_shin"], 0.74)
    paste_smooth(parts["torso"][0], parts["torso"][1], (hip_x, hip_y), lean_deg, 1.0)
    draw_leg((hip_x - 10 * scale, hip_y), pose["r_thigh"], pose["r_shin"], 1.0)
    paste_smooth(parts["head"][0], parts["head"][1], neck, lean_deg * 0.25, 1.0)
    paste_smooth(parts["arm"][0], parts["arm"][1], sh_near, pose["r_arm"], 1.0)
    return frame


def chroma_key_hd(im: Image.Image) -> Image.Image:
    """Clean green-screen removal preserving crisp outlines & zero green spill."""
    arr = np.array(im.convert("RGBA"))
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    mx = np.maximum(r, b)
    bg = (
        ((g > 125) & (g > mx * 1.26))
        | ((g > 58) & (g > mx * 1.48) & (mx < 92))
        | ((g > 92) & ((g - r) > 30) & ((g - b) > 30))
    )
    arr[bg, 3] = 0

    # Strip isolated 1-2px dust specs
    fg = arr[:, :, 3] > 0
    pad = np.pad(fg.astype(np.uint8), 1)
    nb = (
        pad[:-2, :-2] + pad[:-2, 1:-1] + pad[:-2, 2:]
        + pad[1:-1, :-2] + pad[1:-1, 2:]
        + pad[2:, :-2] + pad[2:, 1:-1] + pad[2:, 2:]
    )
    arr[fg & (nb <= 2), 3] = 0

    # De-spill green edge tint on boundary pixels
    fg = arr[:, :, 3] > 0
    spill = fg & (g > mx + 8)
    arr[spill, 1] = mx[spill].astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


def save_resized_set(
    rgba_frames: dict[str, list[Image.Image]],
    raw_sheets: dict[str, Path],
    out_size: int,
    resample_mode: int,
    entry_id: str,
    entry_name: str,
    entry_params: str,
    prompt_walk: str,
    prompt_run: str,
    time_walk: float,
    time_run: float,
    insert_pos: int,
):
    out_dir = PROJ / "public" / "compare" / entry_id
    out_dir.mkdir(parents=True, exist_ok=True)

    # Measure consistent vertical/horizontal placement across all 16 frames (1024x1024 inputs already aligned!)
    # Just crop a uniform square window around the character [96..928] (832x832) -> out_size x out_size
    # so foot baseline & head position stay 100% locked with ZERO re-centering jitter!
    crop_box = (80, 96, 944, 960)  # 864x864 window centered on character, foot sits right near bottom!

    contact = Image.new("RGBA", (160 * 8, 160 * 2), (24, 28, 36, 255))
    saved = {"walk": [], "run": []}
    for r_idx, act in enumerate(("walk", "run")):
        for i, im in enumerate(rgba_frames[act]):
            sub = im.crop(crop_box)
            # Clean resize without semi-transparent alpha fringe
            rgb = sub.convert("RGB").resize((out_size, out_size), resample_mode)
            a = sub.getchannel("A").resize((out_size, out_size), Image.BILINEAR)
            a_arr = np.where(np.array(a) >= 128, 255, 0).astype(np.uint8)
            out_im = rgb.convert("RGBA")
            out_im.putalpha(Image.fromarray(a_arr, "L"))

            fname = f"{act}_{i}.png"
            out_im.save(out_dir / fname)
            saved[act].append(f"{entry_id}/{fname}")

            prev = out_im.resize((160, 160), Image.NEAREST if out_size <= 160 else Image.LANCZOS)
            contact.alpha_composite(prev, (i * 160, r_idx * 160))

    shutil.copyfile(raw_sheets["walk"], out_dir / "walk_raw_2x4.png")
    shutil.copyfile(raw_sheets["run"], out_dir / "run_raw_2x4.png")
    contact_path = WORK / f"contact_{entry_id}.png"
    contact.convert("RGB").save(contact_path)
    print(f"Saved [{entry_id}] ({out_size}x{out_size}) -> {out_dir} & {contact_path}")

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    models = [m for m in manifest["models"] if m["id"] != entry_id]
    entry = {
        "id": entry_id,
        "name": entry_name,
        "type": "local",
        "supportsRef": True,
        "params": entry_params,
        "walk": {
            "status": "ok",
            "timeSec": time_walk,
            "frames": saved["walk"],
            "raw": f"{entry_id}/walk_raw_2x4.png",
            "prompt": prompt_walk,
        },
        "run": {
            "status": "ok",
            "timeSec": time_run,
            "frames": saved["run"],
            "raw": f"{entry_id}/run_raw_2x4.png",
            "prompt": prompt_run,
        },
    }
    models.insert(min(insert_pos, len(models)), entry)
    manifest["models"] = models
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


POS_COMMON = (
    "masterpiece, best quality, newest, pixelart, 16bit, sprite, pixel art, crisp pixel blocks, "
    "clean dark outline, flat cel shading, frostleaf_(arknights), 1girl, solo, chibi, full body, "
    "side view, facing right, silver white short hair, black fox ears, black beanie, white text KEE on beanie, "
    "red headphones, red eyes, calm face, small mouth, exposed face, red and black winter hoodie jacket, "
    "small black tactical backpack, dark reddish brown tights, red x on knees, black combat boots with red sole, "
    "fluffy silver black fox tail, simple background, flat solid bright green background, #00FF00"
)
NEG_COMMON = (
    "worst quality, low quality, bad quality, blurry, soft shading, smooth gradient, 3d, realistic, photo, "
    "jpeg artifacts, noisy, fragmented pixels, messy lines, mouth mask, face mask, black mask, surgical mask, "
    "weapon, gun, axe, sword, ground shadow, drop shadow, watermark, multiple views, 2girls, chibi pair"
)


def render_suite(preset: str):
    parts = build_parts_filled()
    rig_rgba = {"walk": [], "run": []}
    rig_raw_sheets = {}

    # 1. Build clean 1024x1024 smooth-rig inputs (shared by all LoRA runs!)
    for act, poses in [("walk", puppet.WALK_8), ("run", puppet.RUN_8)]:
        sheet = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        for i, pose in enumerate(poses):
            im_rgba = render_smooth_rig_frame(parts, 1024, ground_y=936, scale=1.18, pose=pose)
            rig_rgba[act].append(im_rgba)
            im_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
            im_rgb.paste(im_rgba, (0, 0), im_rgba)
            im_rgb.save(WORK / f"rig1024_{act}_{i}.png")
            r, c = divmod(i, 4)
            sheet.paste(im_rgb.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))
        sp = WORK / f"rig_2x4_{act}.png"
        sheet.save(sp)
        rig_raw_sheets[act] = sp

    # Save direct 256x256 smooth Rig reference (Before-LoRA comparison at large size!)
    if preset in ("pixel_il", "all"):
        save_resized_set(
            rgba_frames=rig_rgba,
            raw_sheets=rig_raw_sheets,
            out_size=256,
            resample_mode=Image.LANCZOS,
            entry_id="rig_256_base",
            entry_name="2.5头身骨骼原图 · 256×256 大尺寸不压缩（LoRA 重绘前对照）",
            entry_params="8帧 · 1024→256 平滑旋转零闪烁基底（用于与 LoRA 版及 80×80 缩图直接对比）",
            prompt_walk="MOSS 2.5头身露脸主图 -> 1024高分平滑2D骨骼绑定 -> 256×256大尺寸直出",
            prompt_run="MOSS 2.5头身露脸主图 -> 1024高分平滑2D骨骼绑定 -> 256×256大尺寸直出",
            time_walk=0.5,
            time_run=0.5,
            insert_pos=3,
        )

    presets = {
        "pixel_il": {
            "ckpt": "hassakuXLIllustrious_v22.safetensors",
            "loras": [
                ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.65, 0.65),
                ("画风-AKchibi.safetensors", 0.50, 0.50),
                ("画风-pixel-Illustrius.safetensors", 0.90, 0.90),
            ],
            "denoise": 0.34,
            "tag": "pixel_il",
            "id_256": "il_pixel_il_256",
            "name_256": "Illustrious + pixel-Illustrius LoRA · 8帧 256×256 大尺寸（主推）",
            "params_256": "HassakuXL IL + Frostleaf(0.65) + AKchibi(0.5) + pixel-Illustrius(0.9) · denoise=0.34 · 确定性Euler · 256×256",
            "id_128": "il_pixel_il_128",
            "name_128": "Illustrious + pixel-Illustrius LoRA · 8帧 128×128 中尺寸对照",
            "params_128": "同上 LoRA 低重绘序列，输出 128×128 尺寸（对比 256×256 与 80×80 清晰度差异）",
            "pos_extra": "pixel, pixel art, crisp clean outline, cohesive solid color blocks",
            "insert_pos": 1,
        },
        "perfect16": {
            "ckpt": "hassakuXLIllustrious_v22.safetensors",
            "loras": [
                ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.65, 0.65),
                ("画风-AKchibi.safetensors", 0.50, 0.50),
                ("画风-PixelArt_Perfect_IL_V1.0_M.safetensors", 0.95, 0.95),
            ],
            "denoise": 0.35,
            "tag": "perfect16",
            "id_256": "il_perfect16_256",
            "name_256": "Illustrious + PixelArt_Perfect_IL LoRA · 8帧 256×256 复古粗颗粒像素块",
            "params_256": "HassakuXL IL + Frostleaf(0.65) + AKchibi(0.5) + PixelArt_Perfect_IL(0.95) · denoise=0.35 · 确定性Euler · 256×256",
            "id_128": None,
            "pos_extra": "pixelart, 8bit, 16bit, retro sprite, chunky crisp pixel blocks",
            "insert_pos": 2,
        },
    }

    run_keys = ["pixel_il", "perfect16"] if preset == "all" else [preset]
    for key in run_keys:
        cfg = presets[key]
        out_rgba = {"walk": [], "run": []}
        raw_sheets = {}
        timings = {"walk": 0.0, "run": 0.0}

        for act, act_tag in [("walk", "walking, stride, side view"), ("run", "running, sprinting, leaning forward, dynamic stride")]:
            sheet = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
            for i in range(8):
                in_img = Image.open(WORK / f"rig1024_{act}_{i}.png").convert("RGB")
                in_name = comfy_upload_image(in_img, f"rig1024_{act}_{i}.png")
                wf = build_img2img_workflow(
                    input_name=in_name,
                    ckpt=cfg["ckpt"],
                    loras=cfg["loras"],
                    positive=f"{POS_COMMON}, {cfg['pos_extra']}, {act_tag}",
                    negative=NEG_COMMON,
                    seed=424201,  # Fixed seed + deterministic euler sampler -> rock-solid temporal consistency!
                    steps=24,
                    cfg=5.5,
                    denoise=cfg["denoise"],
                    sampler="euler",
                    scheduler="normal",
                )
                im, el = comfy_run_prompt(wf)
                im.save(WORK / f"{cfg['tag']}_{act}_{i}.png")
                timings[act] = round(timings[act] + el, 1)
                print(f"  [{cfg['tag']} {act} F{i+1}/8] {el}s")
                out_rgba[act].append(chroma_key_hd(im))
                r, c = divmod(i, 4)
                sheet.paste(im.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))
            sp = WORK / f"{cfg['tag']}_2x4_{act}.png"
            sheet.save(sp)
            raw_sheets[act] = sp

        p_walk = f"Positive: {POS_COMMON}, {cfg['pos_extra']}, walking, stride\nNegative: {NEG_COMMON}"
        p_run = f"Positive: {POS_COMMON}, {cfg['pos_extra']}, running, sprinting, leaning forward\nNegative: {NEG_COMMON}"

        # Save 256x256 HIGH-RES version (no aggressive downscaling!)
        save_resized_set(
            rgba_frames=out_rgba,
            raw_sheets=raw_sheets,
            out_size=256,
            resample_mode=Image.LANCZOS if key == "pixel_il" else Image.NEAREST,
            entry_id=cfg["id_256"],
            entry_name=cfg["name_256"],
            entry_params=cfg["params_256"],
            prompt_walk=p_walk,
            prompt_run=p_run,
            time_walk=timings["walk"],
            time_run=timings["run"],
            insert_pos=cfg["insert_pos"],
        )

        # Also save 128x128 size comparison for pixel_il!
        if cfg.get("id_128"):
            save_resized_set(
                rgba_frames=out_rgba,
                raw_sheets=raw_sheets,
                out_size=128,
                resample_mode=Image.LANCZOS,
                entry_id=cfg["id_128"],
                entry_name=cfg["name_128"],
                entry_params=cfg["params_128"],
                prompt_walk=p_walk,
                prompt_run=p_run,
                time_walk=timings["walk"],
                time_run=timings["run"],
                insert_pos=cfg["insert_pos"] + 1,
            )


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--preset", choices=["pixel_il", "perfect16", "all"], default="all")
    args = ap.parse_args()
    render_suite(args.preset)
