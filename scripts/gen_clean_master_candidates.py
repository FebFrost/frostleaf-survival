import io
import json
import sys
import time
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm
import run_moss_v5_exact as v5
import run_il_lora_8f as il

PROJ = bm.PROJ
OUT = PROJ / "assets_raw" / "master_v3_candidates"
OUT.mkdir(parents=True, exist_ok=True)
MOSS = next(s for s in bm.STUDIOS if s["id"] == "moss")


def build_t2i_workflow(
    ckpt: str,
    loras: list[tuple[str, float, float]],
    positive: str,
    negative: str,
    seed: int,
    width: int = 1024,
    height: int = 1024,
    steps: int = 28,
    cfg: float = 5.5,
) -> dict:
    wf = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt}},
        "2": {"class_type": "EmptyLatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
    }
    m_ref, c_ref = ["1", 0], ["1", 1]
    nid = 10
    for lname, sm, sc in loras:
        wf[str(nid)] = {
            "class_type": "LoraLoader",
            "inputs": {"model": m_ref, "clip": c_ref, "lora_name": lname, "strength_model": sm, "strength_clip": sc},
        }
        m_ref, c_ref = [str(nid), 0], [str(nid), 1]
        nid += 1

    wf["4"] = {"class_type": "CLIPSetLastLayer", "inputs": {"clip": c_ref, "stop_at_clip_layer": -2}}
    wf["5"] = {"class_type": "CLIPTextEncode", "inputs": {"text": positive, "clip": ["4", 0]}}
    wf["6"] = {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["4", 0]}}
    wf["7"] = {
        "class_type": "KSampler",
        "inputs": {
            "model": m_ref,
            "positive": ["5", 0],
            "negative": ["6", 0],
            "latent_image": ["2", 0],
            "seed": seed,
            "steps": steps,
            "cfg": cfg,
            "sampler_name": "euler_ancestral",
            "scheduler": "normal",
            "denoise": 1.0,
        },
    }
    wf["8"] = {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["1", 2]}}
    wf["9"] = {"class_type": "SaveImage", "inputs": {"images": ["8", 0], "filename_prefix": "master_v3"}}
    return wf


def main():
    # Clean crop of official_sd_chibi (inside brackets, without Chinese title text)
    sd_raw = Image.open(OUT / "official_sd_chibi.png").convert("RGB")
    sw, sh = sd_raw.size
    sd_inner = sd_raw.crop((int(sw * 0.25), int(sh * 0.36), int(sw * 0.78), int(sh * 0.94)))
    sd_sq = Image.new("RGB", (768, 768), (245, 245, 245))
    s = min(680 / sd_inner.width, 680 / sd_inner.height)
    nw, nh = int(sd_inner.width * s), int(sd_inner.height * s)
    sd_sq.paste(sd_inner.resize((nw, nh), Image.LANCZOS), ((768 - nw) // 2, (768 - nh) // 2))
    sd_clean_path = OUT / "clean_ref_official_sd.png"
    sd_sq.save(sd_clean_path)

    # First run the 2 clean 1-shot MOSS drafts (M5 & M6) and then free MOSS VRAM before ComfyUI!
    for st in bm.STUDIOS:
        bm.free_engine_vram(st)

    ref_fig3 = bm.upload_ref(MOSS, OUT / "clean_ref_fig3_full.png")
    ref_img1 = bm.upload_ref(MOSS, OUT / "clean_ref_image1.png")
    ref_sd = bm.upload_ref(MOSS, sd_clean_path)

    moss_common = (
        "单个居中的2D游戏Q版像素角色立绘（画面中只能有1个角色，站立待机姿态，严格朝向右方侧视/微侧三分之二视角）。"
        "严格2.5头身可爱Q版比例（类似《明日方舟》官方基建Q版小人），精致干净的像素画风格，锐利1px深色描边与清爽赛璐璐色块。"
        "严格100%还原官方《明日方舟》霜叶外观细节，绝不添加任何多余配件："
        "1.完全不带任何背包、完全不带双肩包、完全不带斜挎包、双手完全空手无任何武器；"
        "2.一对干净利落的深灰黑色尖狐耳（耳廓暗灰，不要夸张鲜红或大团白绒毛）；"
        "3.微斜扣在头顶的薄黑色针织帽，帽檐一侧有白色KEE字样；"
        "4.黑红圆罩头戴式耳机（耳罩上是细线几何徽记，不要画感叹号）；"
        "5.银白齐肩中短直发与平刘海、清冷红色菱形眼、完整露脸白皙小脸与平静小嘴、颈部戴黑色围脖颈环；"
        "6.敞开穿着的宽松红袖黑身外套（红袖上有黑色双横绑带，不要白色条纹或数字贴布），内搭灰色背心与黑色短裙；"
        "7.整条连贯的黑色偏红连裤袜直接连到短裙下方（大腿绝不露肤），膝盖有黑色尖角星形护膝配小红×；"
        "8.全黑色金属搭扣中筒短靴（鞋底灰黑，绝不要鲜红鞋底）；"
        "9.蓬松的灰白渐变暖红灰大狐尾（不要黑白条纹）。"
        "背景100%纯平亮荧光绿（#00FF00），无阴影、无文字、无边框。"
    )

    moss_jobs = [
        (
            "M5_moss_raw",
            [
                {"file": ref_fig3, "label": "图1：官方设定集霜叶常服立绘（完全无背包、无武器、严格按此红黑敞开外套、全黑狐耳、连贯黑偏红裤袜与全黑短靴）"},
                {"file": ref_img1, "label": "图2：官方精一霜叶立绘（参考菱形红瞳、KEE斜帽、黑红耳机徽记与白偏红灰狐尾质感，去掉斧头和斜挎包）"},
            ],
            6601,
        ),
        (
            "M6_moss_raw",
            [
                {"file": ref_sd, "label": "图1：官方《明日方舟》霜叶基建Q版小人（严格还原2.5头身比例、KEE斜帽、菱形眼、黑狐耳、黑短靴，但必须彻底去掉腰间斜挎包和背带）"},
                {"file": ref_fig3, "label": "图2：官方霜叶常服配色参考（完全无包、敞开红黑外套+黑双横绑带、灰内搭、全黑短靴与白偏红灰尾）"},
            ],
            6602,
        ),
    ]
    for name, refs, seed in moss_jobs:
        payload = {
            "positive": moss_common,
            "width": 768,
            "height": 768,
            "steps": 10,
            "cfg": 1,
            "turbo": 1,
            "seed": seed,
            "references": refs,
        }
        raw, el = v5.submit_and_wait_exact(MOSS, payload, timeout_sec=120)
        (OUT / f"{name}.png").write_bytes(raw)
        print(f"  [{name}] {el}s")
    bm.free_engine_vram(MOSS)

    # Now run pure Illustrious/NoobAI LoRA candidates (M1-M4) + light pixel-Illustrius polish on M5 & M6 on :8269!
    pos_il = (
        "masterpiece, best quality, newest, pixel, pixel art, pixelart, sprite, crisp dark outline, flat cel shading, "
        "frostleaf_(arknights), 1girl, solo, chibi, 2.5 heads tall, full body, standing, side view, facing right, "
        "grey black pointed fox ears, black beanie with white KEE text, red and black headphones, "
        "silver white medium short straight hair, blunt bangs, sharp diamond red eyes, calm expression, exposed face, "
        "black neck warmer choker, open red-sleeved black winter jacket with black arm straps, grey inner tank top, "
        "black mini skirt, full dark reddish grey-black tights, black star-shaped knee pads with small red x, "
        "all-black buckled combat boots, fluffy pale off-white warm rosy grey fox tail, empty hands, unarmed, "
        "simple background, flat solid bright green background, #00FF00"
    )
    neg_il = (
        "worst quality, low quality, blurry, smooth gradient, 3d, realistic, photo, messy pixels, noisy, "
        "backpack, bag, satchel, shoulder bag, crossbody bag, pouch, weapon, axe, halberd, polearm, gun, sword, "
        "mouth mask, face mask, black mask, white ear fluff, red inner ears, exclamation mark, "
        "red boot sole, thigh gap, zettai ryouiki, bare thighs, black and white tail, "
        "ground shadow, drop shadow, text, watermark, multiple views, 2girls"
    )

    results = []
    # M1 & M2: HassakuXL Illustrious pure LoRA
    for tag, ckpt, loras, seed in [
        (
            "M1 · HassakuXL 纯LoRA #1",
            "hassakuXLIllustrious_v22.safetensors",
            [
                ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.90, 0.90),
                ("画风-AKchibi.safetensors", 0.85, 0.85),
                ("画风-pixel-Illustrius.safetensors", 0.80, 0.80),
            ],
            3101,
        ),
        (
            "M2 · HassakuXL 纯LoRA #2",
            "hassakuXLIllustrious_v22.safetensors",
            [
                ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.90, 0.90),
                ("画风-AKchibi.safetensors", 0.85, 0.85),
                ("画风-pixel-Illustrius.safetensors", 0.80, 0.80),
            ],
            3108,
        ),
        (
            "M3 · JankuNoobAI 纯LoRA #1",
            "JANKUTrainedChenkinNoobai_v777.safetensors",
            [
                ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.90, 0.90),
                ("画风-AKchibi.safetensors", 0.85, 0.85),
                ("画风-pixel-Illustrius.safetensors", 0.80, 0.80),
            ],
            3201,
        ),
        (
            "M4 · JankuNoobAI 纯LoRA #2",
            "JANKUTrainedChenkinNoobai_v777.safetensors",
            [
                ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.90, 0.90),
                ("画风-AKchibi.safetensors", 0.85, 0.85),
                ("画风-pixel-Illustrius.safetensors", 0.80, 0.80),
            ],
            3209,
        ),
    ]:
        wf = build_t2i_workflow(ckpt, loras, pos_il, neg_il, seed=seed)
        im, el = il.comfy_run_prompt(wf)
        fname = tag.split()[0] + ".png"
        im.save(OUT / fname)
        print(f"  [{tag}] {el}s -> {fname}")
        results.append((tag, im))

    # M5 & M6: Light pixel-Illustrius polish (denoise=0.28) over the clean 1-shot MOSS refs
    for tag, src_name, seed in [
        ("M5 · Fig3+Img1 一次直出+IL精修", "M5_moss_raw.png", 3301),
        ("M6 · 官方基建SD+Fig3+IL精修", "M6_moss_raw.png", 3302),
    ]:
        src_im = Image.open(OUT / src_name).convert("RGB").resize((1024, 1024), Image.LANCZOS)
        in_name = il.comfy_upload_image(src_im, src_name)
        wf = il.build_img2img_workflow(
            input_name=in_name,
            ckpt="hassakuXLIllustrious_v22.safetensors",
            loras=[
                ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.75, 0.75),
                ("画风-AKchibi.safetensors", 0.60, 0.60),
                ("画风-pixel-Illustrius.safetensors", 0.85, 0.85),
            ],
            positive=pos_il,
            negative=neg_il,
            seed=seed,
            steps=24,
            cfg=5.5,
            denoise=0.28,
            sampler="euler",
            scheduler="normal",
        )
        im, el = il.comfy_run_prompt(wf)
        fname = tag.split()[0] + ".png"
        im.save(OUT / fname)
        print(f"  [{tag}] {el}s -> {fname}")
        results.append((tag, im))

    # Build clean 2x3 labeled comparison grid (1536x1080)
    grid = Image.new("RGB", (512 * 3, 540 * 2), (16, 18, 24))
    dr = ImageDraw.Draw(grid)
    for idx, (tag, im) in enumerate(results):
        r, c = divmod(idx, 3)
        x0, y0 = c * 512, r * 540
        grid.paste(im.resize((512, 512), Image.LANCZOS), (x0, y0 + 28))
        dr.rectangle([x0, y0, x0 + 512, y0 + 28], fill=(22, 26, 34))
        dr.text((x0 + 10, y0 + 8), tag, fill=(245, 248, 255))
    grid_path = OUT / "candidates_2x3.png"
    grid.save(grid_path)
    # Also copy into public/compare/ so user can view live in browser if desired
    pub = PROJ / "public" / "compare" / "master_v3"
    pub.mkdir(parents=True, exist_ok=True)
    grid.save(pub / "candidates_2x3.png")
    for tag, im in results:
        im.resize((512, 512), Image.LANCZOS).save(pub / f"{tag.split()[0]}.png")
    print(f"Saved 6-candidate comparison grid -> {grid_path}")


if __name__ == "__main__":
    main()
