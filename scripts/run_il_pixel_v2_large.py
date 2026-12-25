import json
import shutil
import sys
import time
import urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_puppet_drafts as puppet
import run_il_lora_8f as il

PROJ = il.PROJ
WORK = PROJ / "assets_raw" / "il_lora_v2_large"
WORK.mkdir(parents=True, exist_ok=True)
MANIFEST_PATH = il.MANIFEST_PATH


def recolor_tail_rosy_grey(tail_rgba: Image.Image) -> Image.Image:
    """
    Recolor the black-and-white fox tail into official Arknights Frostleaf's
    '白偏红灰' (warm pale off-white -> soft rosy ash-grey -> muted dusty mauve-grey shadow),
    preserving the crisp dark outer outline!
    """
    arr = np.array(tail_rgba).copy()
    alpha = arr[:, :, 3] > 0
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)
    luma = 0.299 * r + 0.587 * g + 0.114 * b

    # Detect outer boundary pixels so we keep a clean dark-taupe outline on silhouette edges only
    fg = alpha.astype(np.uint8)
    pad = np.pad(fg, 1)
    eroded = (
        pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
        & pad[:-2, :-2] & pad[:-2, 2:] & pad[2:, :-2] & pad[2:, 2:]
    ).astype(bool)
    # 2px border check (keep outline strokes dark warm-charcoal)
    pad2 = np.pad(eroded.astype(np.uint8), 1)
    eroded2 = (pad2[:-2, 1:-1] & pad2[2:, 1:-1] & pad2[1:-1, :-2] & pad2[1:-1, 2:]).astype(bool)
    is_outline = alpha & (~eroded2) & (luma < 48.0)

    # Interior tail fur: remap luma [18..255] smoothly onto Frostleaf's authentic '白偏红灰' ramp!
    # Low luma (previously dark black upper tail) -> soft warm rosy-grey (#a9999c)
    # Mid luma -> light warm pinkish-silver (#d4c7c9)
    # High luma (fluffy tip/underside) -> warm creamy off-white (#f1e9ea)
    interior = alpha & (~is_outline)
    t = np.clip((luma[interior] - 20.0) / 225.0, 0.0, 1.0)
    # Slight S-curve emphasizing bright pale rosy-ash fur (not dark!)
    t_soft = np.power(t, 0.65)

    # Color stops: shadow=(152, 136, 140), mid=(210, 196, 199), tip=(243, 235, 236)
    out_r = np.where(t_soft < 0.5, 152 + (210 - 152) * (t_soft * 2.0), 210 + (243 - 210) * ((t_soft - 0.5) * 2.0))
    out_g = np.where(t_soft < 0.5, 136 + (196 - 136) * (t_soft * 2.0), 196 + (235 - 196) * ((t_soft - 0.5) * 2.0))
    out_b = np.where(t_soft < 0.5, 140 + (199 - 140) * (t_soft * 2.0), 199 + (236 - 199) * ((t_soft - 0.5) * 2.0))

    arr[interior, 0] = np.clip(np.round(out_r), 0, 255).astype(np.uint8)
    arr[interior, 1] = np.clip(np.round(out_g), 0, 255).astype(np.uint8)
    arr[interior, 2] = np.clip(np.round(out_b), 0, 255).astype(np.uint8)

    # Soften harsh pure-black outline on tail to warm dark taupe-ink (#2c2428)
    arr[is_outline, 0] = 44
    arr[is_outline, 1] = 36
    arr[is_outline, 2] = 40
    return Image.fromarray(arr, "RGBA")


def wait_comfy_ready(timeout_sec: int = 45):
    t0 = time.time()
    while time.time() - t0 < timeout_sec:
        try:
            urllib.request.urlopen(f"{il.COMFY}/system_stats", timeout=2).read()
            return
        except Exception:
            time.sleep(0.6)
    raise RuntimeError("ComfyUI :8269 not ready!")


POS_V2 = (
    "masterpiece, best quality, newest, pixel, pixel art, pixelart, sprite, crisp clean outline, "
    "cohesive solid color blocks, flat cel shading, frostleaf_(arknights), 1girl, solo, chibi, full body, "
    "side view, facing right, silver white short hair, black fox ears, black beanie, white text KEE on beanie, "
    "red headphones, red eyes, calm face, small mouth, exposed face, red and black winter hoodie jacket, "
    "small black tactical backpack, dark reddish brown tights, red x on knees, black combat boots with red sole, "
    "fluffy pale off-white warm rosy grey fox tail, soft pinkish ash grey silver fox tail, light warm grey white tail, "
    "simple background, flat solid bright green background, #00FF00"
)
NEG_V2 = (
    "worst quality, low quality, bad quality, blurry, soft shading, smooth gradient, 3d, realistic, photo, "
    "jpeg artifacts, noisy, dirty texture, fragmented pixels, messy lines, mouth mask, face mask, black mask, "
    "black tail, black and white tail, dark black fur tail, striped tail, weapon, gun, axe, sword, "
    "ground shadow, drop shadow, watermark, multiple views, 2girls, chibi pair"
)


def save_sized_entry(
    rgba_frames: dict[str, list[Image.Image]],
    raw_sheets: dict[str, Path],
    out_size: int,
    entry_id: str,
    entry_name: str,
    entry_params: str,
    time_walk: float,
    time_run: float,
    insert_pos: int,
):
    out_dir = PROJ / "public" / "compare" / entry_id
    out_dir.mkdir(parents=True, exist_ok=True)
    crop_box = (80, 96, 944, 960)  # 864x864 centered crop locked across all 16 frames

    contact = Image.new("RGBA", (192 * 8, 192 * 2), (24, 28, 36, 255))
    saved = {"walk": [], "run": []}
    for r_idx, act in enumerate(("walk", "run")):
        for i, im in enumerate(rgba_frames[act]):
            sub = im.crop(crop_box)
            rgb = sub.convert("RGB").resize((out_size, out_size), Image.LANCZOS)
            a = sub.getchannel("A").resize((out_size, out_size), Image.BILINEAR)
            a_arr = np.where(np.array(a) >= 128, 255, 0).astype(np.uint8)
            out_im = rgb.convert("RGBA")
            out_im.putalpha(Image.fromarray(a_arr, "L"))

            fname = f"{act}_{i}.png"
            out_im.save(out_dir / fname)
            saved[act].append(f"{entry_id}/{fname}")
            contact.alpha_composite(out_im.resize((192, 192), Image.LANCZOS), (i * 192, r_idx * 192))

    shutil.copyfile(raw_sheets["walk"], out_dir / "walk_raw_2x4.png")
    shutil.copyfile(raw_sheets["run"], out_dir / "run_raw_2x4.png")
    cp = WORK / f"contact_{entry_id}.png"
    contact.convert("RGB").save(cp)
    print(f"Saved [{entry_id}] ({out_size}x{out_size}) -> {out_dir} & {cp}")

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
            "nativeSize": out_size,
            "frames": saved["walk"],
            "raw": f"{entry_id}/walk_raw_2x4.png",
            "prompt": f"Positive: {POS_V2}, walking, stride\nNegative: {NEG_V2}",
        },
        "run": {
            "status": "ok",
            "timeSec": time_run,
            "nativeSize": out_size,
            "frames": saved["run"],
            "raw": f"{entry_id}/run_raw_2x4.png",
            "prompt": f"Positive: {POS_V2}, running, sprinting, leaning forward\nNegative: {NEG_V2}",
        },
    }
    models.insert(min(insert_pos, len(models)), entry)
    # Tag existing 256px/128px entries with nativeSize if absent
    for m in models:
        for act_k in ("walk", "run"):
            if m.get(act_k) and "nativeSize" not in m[act_k]:
                if "256" in m["id"]:
                    m[act_k]["nativeSize"] = 256
                elif "384" in m["id"]:
                    m[act_k]["nativeSize"] = 384
                elif "512" in m["id"]:
                    m[act_k]["nativeSize"] = 512
                else:
                    m[act_k]["nativeSize"] = 128

    manifest["models"] = models
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    wait_comfy_ready()
    parts = il.build_parts_filled()
    # Apply authentic '白偏红灰' tail recolor BEFORE rendering the 16 1024x1024 rig frames!
    old_tail, tail_piv = parts["tail"]
    new_tail = recolor_tail_rosy_grey(old_tail)
    new_tail.save(WORK / "tail_rosy_grey_preview.png")
    parts["tail"] = (new_tail, tail_piv)

    out_rgba = {"walk": [], "run": []}
    raw_sheets = {}
    timings = {"walk": 0.0, "run": 0.0}

    loras = [
        ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.65, 0.65),
        ("画风-AKchibi.safetensors", 0.50, 0.50),
        ("画风-pixel-Illustrius.safetensors", 0.90, 0.90),
    ]

    for act, poses, act_tag in [
        ("walk", puppet.WALK_8, "walking, stride, side view"),
        ("run", puppet.RUN_8, "running, sprinting, leaning forward, dynamic stride"),
    ]:
        sheet = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        for i, pose in enumerate(poses):
            im_rgba = il.render_smooth_rig_frame(parts, 1024, ground_y=936, scale=1.18, pose=pose)
            im_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
            im_rgb.paste(im_rgba, (0, 0), im_rgba)
            in_path = WORK / f"rig_v2_{act}_{i}.png"
            im_rgb.save(in_path)
            in_name = il.comfy_upload_image(im_rgb, f"rig_v2_{act}_{i}.png")

            wf = il.build_img2img_workflow(
                input_name=in_name,
                ckpt="hassakuXLIllustrious_v22.safetensors",
                loras=loras,
                positive=f"{POS_V2}, {act_tag}",
                negative=NEG_V2,
                seed=424201,
                steps=24,
                cfg=5.5,
                denoise=0.34,
                sampler="euler",
                scheduler="normal",
            )
            im, el = il.comfy_run_prompt(wf)
            im.save(WORK / f"out_v2_{act}_{i}.png")
            timings[act] = round(timings[act] + el, 1)
            print(f"  [v2 {act} F{i+1}/8] {el}s")
            out_rgba[act].append(il.chroma_key_hd(im))
            r, c = divmod(i, 4)
            sheet.paste(im.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))

        sp = WORK / f"v2_2x4_{act}.png"
        sheet.save(sp)
        raw_sheets[act] = sp

    # Export 3 large resolutions side-by-side right at top (#02, #03, #04 right after #01 Baseline!)
    save_sized_entry(
        out_rgba, raw_sheets, 512,
        entry_id="il_pixel_v2_512",
        entry_name="Illustrious + pixel-Illustrius v2 · 8帧 512×512 超清大尺寸（白偏红灰尾 · 推荐）",
        entry_params="HassakuXL IL + Frostleaf(0.65) + AKchibi(0.5) + pixel-Illustrius(0.9) · denoise=0.34 · 512×512",
        time_walk=timings["walk"], time_run=timings["run"], insert_pos=1,
    )
    save_sized_entry(
        out_rgba, raw_sheets, 384,
        entry_id="il_pixel_v2_384",
        entry_name="Illustrious + pixel-Illustrius v2 · 8帧 384×384 高清大尺寸（白偏红灰尾）",
        entry_params="同上 v2 序列 · 输出 384×384（对比 512 / 384 / 256 尺寸清晰度）",
        time_walk=timings["walk"], time_run=timings["run"], insert_pos=2,
    )
    save_sized_entry(
        out_rgba, raw_sheets, 256,
        entry_id="il_pixel_v2_256",
        entry_name="Illustrious + pixel-Illustrius v2 · 8帧 256×256 标准大尺寸（白偏红灰尾）",
        entry_params="同上 v2 序列 · 输出 256×256（对比旧版黑白尾 256×256）",
        time_walk=timings["walk"], time_run=timings["run"], insert_pos=3,
    )
    print("ALL v2 large-size rosy-grey-tail 8-frame suites exported!", timings)


if __name__ == "__main__":
    main()
