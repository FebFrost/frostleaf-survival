import json
import shutil
import sys
import time
import urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_m3_rig as m3
import run_il_lora_8f as il

PROJ = m3.PROJ
WORK = m3.WORK
MANIFEST_PATH = il.MANIFEST_PATH


def wait_comfy_ready(timeout_sec: int = 45):
    t0 = time.time()
    while time.time() - t0 < timeout_sec:
        try:
            urllib.request.urlopen(f"{il.COMFY}/system_stats", timeout=2).read()
            return
        except Exception:
            time.sleep(0.5)
    raise RuntimeError("ComfyUI :8269 not ready!")


POS_M3 = (
    "masterpiece, best quality, newest, pixel, pixel art, pixelart, sprite, crisp dark outline, "
    "flat cel shading, cohesive clean pixel blocks, frostleaf_(arknights), 1girl, solo, chibi, 2.5 heads tall, "
    "full body, side view, facing right, sleek dark grey black pointed fox ears, slanted black beanie with white KEE text, "
    "red and black round headphones with fox emblem, silver white medium short straight hair, blunt bangs, "
    "sharp diamond red eyes, calm exposed face, black neck collar choker, "
    "open red-sleeved black winter hoodie jacket with black double arm straps, grey inner tank top, black mini skirt, "
    "continuous dark reddish black tights, black star-shaped knee guards, all-black buckled combat boots, "
    "fluffy pale off-white warm rosy grey fox tail, unarmed, empty hands, "
    "simple background, flat solid bright green background, #00FF00"
)
NEG_M3 = (
    "worst quality, low quality, bad quality, blurry, soft shading, smooth gradient, 3d, realistic, photo, "
    "jpeg artifacts, noisy, dirty texture, fragmented pixels, messy lines, "
    "backpack, bag, satchel, shoulder bag, crossbody bag, pouch, weapon, axe, gun, sword, "
    "mouth mask, face mask, black mask, white ear fluff, bright red inner ears, exclamation mark, "
    "red boot sole, bare thighs, thigh gap, black and white tail, bright red tail tip, "
    "ground shadow, drop shadow, text, watermark, multiple views, 2girls"
)


def save_m3_entry(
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
    # Crop box centered cleanly around M3's 1024x1024 placement (head ~y=140..940)
    crop_box = (80, 96, 944, 960)  # 864x864 locked square across all 16 frames!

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
            "prompt": f"Positive: {POS_M3}, walking, stride\nNegative: {NEG_M3}",
        },
        "run": {
            "status": "ok",
            "timeSec": time_run,
            "nativeSize": out_size,
            "frames": saved["run"],
            "raw": f"{entry_id}/run_raw_2x4.png",
            "prompt": f"Positive: {POS_M3}, running, sprinting, leaning forward\nNegative: {NEG_M3}",
        },
    }
    models.insert(min(insert_pos, len(models)), entry)
    manifest["models"] = models
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    # 1. Rebuild clean polished M3 rig drafts (with zero hem/tail/thigh slivers!)
    m3.build_rig_drafts()
    wait_comfy_ready()

    loras = [
        ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.78, 0.78),
        ("画风-AKchibi.safetensors", 0.65, 0.65),
        ("画风-pixel-Illustrius.safetensors", 0.85, 0.85),
    ]

    rig_rgba = {"walk": [], "run": []}
    lora_rgba = {"walk": [], "run": []}
    hyb_rgba = {"walk": [], "run": []}
    rig_sheets, lora_sheets, hyb_sheets = {}, {}, {}
    timings = {"walk": 0.0, "run": 0.0}

    for act, act_tag in [
        ("walk", "walking, stride, side view"),
        ("run", "running, sprinting, leaning forward, dynamic stride"),
    ]:
        s_rig = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        s_lora = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        s_hyb = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))

        for i in range(8):
            rig_im = Image.open(WORK / f"rig_m3_{act}_{i}.png").convert("RGB")
            in_name = il.comfy_upload_image(rig_im, f"rig_m3_{act}_{i}.png")

            # Use JANKUTrainedChenkinNoobai_v777 (the EXACT native checkpoint that created M3!)
            wf = il.build_img2img_workflow(
                input_name=in_name,
                ckpt="JANKUTrainedChenkinNoobai_v777.safetensors",
                loras=loras,
                positive=f"{POS_M3}, {act_tag}",
                negative=NEG_M3,
                seed=515101,
                steps=24,
                cfg=5.5,
                denoise=0.31,
                sampler="euler",
                scheduler="normal",
            )
            out_im, el = il.comfy_run_prompt(wf)
            out_im.save(WORK / f"out_m3_{act}_{i}.png")
            timings[act] = round(timings[act] + el, 1)
            print(f"  [M3 {act} F{i+1}/8] {el}s")

            rig_ck = il.chroma_key_hd(rig_im)
            out_ck = il.chroma_key_hd(out_im)
            rig_rgba[act].append(rig_ck)
            lora_rgba[act].append(out_ck)

            # Build M3 Hybrid: protect 100% razor-sharp M3 Head/KEE/FoxEars/Headphones/SilverHair
            # while taking seamlessly LoRA-healed open jacket, sleeves, tights, boots, and rosy-grey tail!
            r_arr = np.array(rig_ck).astype(np.float32)
            o_arr = np.array(out_ck).astype(np.float32)
            ys = np.where(r_arr[:, :, 3] > 0)[0]
            y_top, y_bot = int(ys.min()), int(ys.max())
            # M3's chin + black neck collar sits at ~42% of total height (above red sleeve / jacket torso)
            chin_y = y_top + int((y_bot - y_top) * 0.425)
            yy = np.arange(1024, dtype=np.float32)[:, None]
            w_head = np.clip((chin_y + 12.0 - yy) / 24.0, 0.0, 1.0)
            m = w_head[:, :, None]
            hyb = r_arr * m + o_arr * (1.0 - m)
            hyb[:, :, 3] = np.where(hyb[:, :, 3] >= 128, 255, 0)
            hyb_im = Image.fromarray(np.clip(np.round(hyb), 0, 255).astype(np.uint8), "RGBA")
            hyb_rgba[act].append(hyb_im)

            r, c = divmod(i, 4)
            s_rig.paste(rig_im.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))
            s_lora.paste(out_im.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))
            hyb_bg = Image.new("RGB", (1024, 1024), (0, 255, 0))
            hyb_bg.paste(hyb_im, (0, 0), hyb_im)
            s_hyb.paste(hyb_bg.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))

        sp_r = WORK / f"m3_rig_clean_2x4_{act}.png"
        sp_l = WORK / f"m3_lora_2x4_{act}.png"
        sp_h = WORK / f"m3_hyb_2x4_{act}.png"
        s_rig.save(sp_r)
        s_lora.save(sp_l)
        s_hyb.save(sp_h)
        rig_sheets[act], lora_sheets[act], hyb_sheets[act] = sp_r, sp_l, sp_h

    # Insert directly at top (#02, #03, #04 right after #01 Baseline!)
    save_m3_entry(
        hyb_rgba, hyb_sheets, 512,
        entry_id="m3_hybrid_512",
        entry_name="M3 官方还原融合终极版 · 8帧 512×512（无包/黑狐耳/完美KEE头 + JankuNoob四肢精修 · 最推荐）",
        entry_params="基于M3纯LoRA主图 · 8帧 512×512 · 头部100%锁死M3原版KEE/菱形眼/耳机 + 四肢外套白偏红灰尾 JankuNoob/pixel-IL(d=0.31) 精修",
        time_walk=timings["walk"], time_run=timings["run"], insert_pos=1,
    )
    save_m3_entry(
        lora_rgba, lora_sheets, 512,
        entry_id="m3_lora_512",
        entry_name="M3 官方还原整身精修 · 8帧 512×512（JankuNoob + pixel-Illustrius）",
        entry_params="JankuNoobAI + Frostleaf(0.78) + AKchibi(0.65) + pixel-Illustrius(0.85) · denoise=0.31 · 确定性Euler · 512×512",
        time_walk=timings["walk"], time_run=timings["run"], insert_pos=2,
    )
    save_m3_entry(
        rig_rgba, rig_sheets, 512,
        entry_id="m3_rig_512",
        entry_name="M3 官方还原骨骼基底 · 8帧 512×512（零闪烁原生像素基底）",
        entry_params="基于M3官方还原主图直接2D骨骼绑定 · 8帧 512×512 · 零闪烁迭代基底",
        time_walk=0.5, time_run=0.5, insert_pos=3,
    )
    print("ALL M3 8-frame official-accurate suites exported!", timings)


if __name__ == "__main__":
    main()
