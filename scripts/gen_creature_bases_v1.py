import argparse
import json
import math
import shutil
import sys
import time
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_il_lora_8f as il
import run_v4_2_and_v4_6_8f as v4

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
WORK = PROJ / "assets_raw" / "creatures_v1"
WORK.mkdir(parents=True, exist_ok=True)
REF_DIR = PROJ / "assets_raw" / "refs" / "creatures" / "prts"
PUB_DIR = PROJ / "public" / "compare" / "creatures_v1"
PUB_DIR.mkdir(parents=True, exist_ok=True)

CKPT = "JANKUTrainedChenkinNoobai_v777.safetensors"
LORAS = [
    ("画风-AKchibi.safetensors", 0.72, 0.72),
    ("画风-pixel-Illustrius.safetensors", 0.85, 0.85),
]

COMMON_STYLE = (
    "masterpiece, best quality, pixel art, 2d game sprite, chibi, 2.5 head proportion, "
    "arknights chibi style, crisp dark pixel outline, clean cel shading, full body, "
    "standing side profile facing right, looking right, isolated on pure solid bright green background, "
    "flat #00ff00 chroma key background, no shadow on floor, centered"
)

COMMON_NEG = (
    "worst quality, low quality, blurry, jpeg artifacts, watermark, signature, text, "
    "multiple views, sprite sheet, turnaround, grid, background scenery, floor shadow, gradient background, "
    "realistic, 3d render, photorealistic, cropped, cut off, extra limbs, facing left, facing viewer, front view"
)

CREATURES = {
    "zombie": {
        "name": "感染者 · 宿主士兵（Possessed Soldier）",
        "code": "Z",
        "ref_file": "zombie_host.png",
        "ref_alt": "zombie_enraged.png",
        "target_h_ratio": 0.96,  # Matches Frostleaf standing height (~2.8 head)
        "prompt": (
            "1boy, arknights reunion possessed soldier, infected undead soldier, "
            "tattered white and light grey peaked tactical hood covering head, shadowed black face inside hood, "
            "two small glowing orange eyes in dark shadow, white cloth face wrap, "
            "dark grey tactical chest rig vest over grey combat jacket, orange wrist cuffs, dark gloves, "
            "jagged black and dark green originium crystal spikes growing out of back and shoulder, "
            "grey tattered coat hem, dark tactical pants, heavy black combat boots, "
            "hunched aggressive stance holding jagged dark crystal sword blade"
        ),
        "neg_extra": "cute girl, anime face, human skin face, smiling, fox ears, cat ears",
    },
    "hound": {
        "name": "霜原野狗 · 霜牙（Frostfang Hound）",
        "code": "H",
        "ref_file": "hound_frostfang.png",
        "target_h_ratio": 0.62,  # Quadruped lower stance than Frostleaf!
        "prompt": (
            "no humans, solo creature, arknights frostfang ice wolf hound, fierce white and silver arctic wolf dog, "
            "quadruped standing on four paws in crisp side profile facing right, pointed white wolf ears, "
            "glowing icy cyan eye with frost scar, bared fangs snarl, bushy silver white wolf tail, "
            "black tactical harness with glowing cyan trim strapped across chest and back, "
            "sharp light blue ice crystal shards sprouting from neck and back, "
            "small black and glowing cyan originium frost emitter box mounted on harness back"
        ),
        "neg_extra": "human, girl, boy, bipedal, anthropomorphic, furry humanoid, standing on two legs",
    },
    "raider": {
        "name": "废土掠夺者 · 鸡尾酒投掷者/暴徒（Reunion Raider）",
        "code": "R",
        "ref_file": "raider_cocktail.png",
        "ref_alt": "raider_thug.png",
        "target_h_ratio": 0.98,
        "prompt": (
            "1boy, arknights reunion thug cocktail thrower raider, "
            "oversized dark charcoal grey tactical hoodie jacket with white trim stripe and drawstrings, "
            "hood pulled up over head, shadowed dark face with white cloth mouth mask and single small white glowing eye dot, "
            "bright orange armband with white X emblem on upper sleeve, white t-shirt underneath with dark X print, "
            "dark fingerless tactical gloves, dark grey cargo pants, heavy dark combat boots, "
            "holding glass molotov bottle with cloth rag in one hand and iron pipe weapon in other hand"
        ),
        "neg_extra": "cute girl, exposed face, anime eyes, smiling, fox ears, cat ears",
    },
    "survivor": {
        "name": "北境生还者 · 乌萨斯平民（Ursus Civilian NPC）",
        "code": "S",
        "ref_file": "survivor_ursus.png",
        "target_h_ratio": 0.94,
        "prompt": (
            "1person, arknights ursus civilian survivor npc, friendly winter refugee, "
            "dark grey russian ushanka fur winter hat with white trim band, "
            "thick warm white knit winter scarf wrapped around neck and chin, "
            "warm brown double-breasted heavy winter wool coat over muted mustard yellow vest shirt, "
            "dark winter mittens gloves, dark warm trousers, sturdy dark winter snow boots, "
            "calm upright friendly standing pose facing right, unarmed"
        ),
        "neg_extra": "zombie, monster, weapon, gun, sword, blood, glowing eyes, scary, fox ears, cat ears",
    },
}


def build_txt2img_workflow(
    ckpt: str,
    loras: list[tuple[str, float, float]],
    positive: str,
    negative: str,
    seed: int,
    steps: int = 26,
    cfg: float = 5.5,
    width: int = 1024,
    height: int = 1024,
    sampler: str = "euler",
    scheduler: str = "normal",
) -> dict:
    wf = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt}},
        "3": {"class_type": "EmptyLatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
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
            "denoise": 1.0,
        },
    }
    wf["8"] = {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["1", 2]}}
    wf["9"] = {"class_type": "SaveImage", "inputs": {"images": ["8", 0], "filename_prefix": "creature_base"}}
    return wf


def draw_color_guide(kind: str) -> Image.Image:
    """Paint a clean 2.8-head Q-chibi color-blocked silhouette guide facing RIGHT on pure #00FF00 green screen."""
    im = Image.new("RGB", (1024, 1024), (0, 255, 0))
    dr = ImageDraw.Draw(im)

    if kind == "zombie":
        # Jagged black-green Originium crystal spikes erupting from back-left
        dr.polygon([(350, 440), (240, 270), (315, 340), (280, 210), (410, 390)], fill=(38, 46, 42), outline=(14, 18, 16))
        dr.polygon([(330, 410), (265, 290), (325, 355)], fill=(70, 140, 75))
        # Legs & boots (slightly hunched forward, standing right)
        dr.rounded_rectangle([415, 670, 485, 855], radius=16, fill=(46, 48, 54), outline=(18, 18, 22), width=6)
        dr.rounded_rectangle([515, 675, 588, 865], radius=16, fill=(58, 60, 68), outline=(18, 18, 22), width=6)
        dr.rounded_rectangle([408, 815, 505, 895], radius=14, fill=(28, 30, 36), outline=(14, 14, 18), width=6)
        dr.rounded_rectangle([512, 825, 616, 905], radius=14, fill=(34, 36, 44), outline=(14, 14, 18), width=6)
        # Torso grey coat + tattered hem + dark tactical chest rig
        dr.polygon([(400, 470), (595, 475), (618, 705), (375, 705)], fill=(138, 142, 150), outline=(20, 20, 26))
        dr.rounded_rectangle([460, 500, 595, 635], radius=12, fill=(44, 46, 54), outline=(18, 18, 22), width=6)
        # Near arm + orange wrist cuff + jagged dark blade pointing right
        dr.polygon([(605, 615), (785, 535), (815, 558), (640, 660)], fill=(74, 80, 88), outline=(18, 18, 24))
        dr.rounded_rectangle([485, 530, 615, 620], radius=18, fill=(130, 134, 142), outline=(18, 18, 24), width=6)
        dr.rectangle([572, 560, 605, 622], fill=(215, 92, 42), outline=(20, 18, 22), width=5)
        dr.ellipse([590, 565, 645, 625], fill=(38, 40, 46), outline=(16, 16, 20), width=5)
        # Large 2.8-head Q-chibi white-grey peaked Reunion hood + black shadow face + 2 glowing orange eyes
        dr.polygon([(355, 340), (495, 165), (645, 255), (655, 455), (385, 470)], fill=(224, 226, 232), outline=(20, 20, 26))
        dr.polygon([(485, 265), (632, 285), (635, 435), (495, 435)], fill=(24, 24, 30))
        dr.ellipse([545, 330, 578, 368], fill=(240, 118, 36))
        dr.ellipse([598, 335, 626, 370], fill=(240, 118, 36))
        # White cloth face wrap at bottom of hood
        dr.rounded_rectangle([420, 410, 648, 490], radius=22, fill=(210, 214, 222), outline=(20, 20, 26), width=6)

    elif kind == "hound":
        # Quadruped Frostfang wolf-hound facing RIGHT!
        # Bushy silver-white wolf tail (left)
        dr.polygon([(140, 560), (245, 515), (305, 585), (210, 645)], fill=(212, 224, 236), outline=(24, 30, 40))
        # Four legs grounded around y=865
        dr.rounded_rectangle([290, 640, 358, 865], radius=16, fill=(168, 182, 198), outline=(22, 28, 38), width=6)
        dr.rounded_rectangle([372, 650, 438, 872], radius=16, fill=(214, 224, 236), outline=(22, 28, 38), width=6)
        dr.rounded_rectangle([545, 645, 610, 865], radius=16, fill=(176, 190, 206), outline=(22, 28, 38), width=6)
        dr.rounded_rectangle([618, 650, 686, 875], radius=16, fill=(226, 234, 244), outline=(22, 28, 38), width=6)
        # Muscular white-silver wolf body
        dr.rounded_rectangle([268, 515, 692, 690], radius=70, fill=(224, 234, 244), outline=(22, 28, 38), width=7)
        # Black tactical harness + glowing cyan trim straps
        dr.rectangle([420, 512, 585, 682], fill=(32, 38, 48), outline=(16, 20, 28), width=5)
        dr.rectangle([430, 524, 575, 548], fill=(82, 222, 242))
        dr.rectangle([485, 516, 512, 680], fill=(82, 222, 242))
        # Icy cyan crystal shards on neck/back + frost emitter device box
        dr.polygon([(465, 515), (465, 385), (568, 385), (568, 515)], fill=(36, 42, 52), outline=(16, 20, 28))
        dr.rectangle([502, 405, 554, 462], fill=(96, 232, 248))
        dr.polygon([(580, 510), (618, 415), (648, 510)], fill=(138, 228, 248), outline=(24, 42, 60))
        dr.polygon([(350, 520), (392, 440), (425, 520)], fill=(138, 228, 248), outline=(24, 42, 60))
        # Wolf head (right) + pointed ears + glowing cyan eye + open muzzle
        dr.polygon([(632, 470), (668, 355), (728, 465)], fill=(236, 242, 248), outline=(22, 28, 38))
        dr.polygon([(690, 470), (735, 368), (775, 475)], fill=(222, 232, 242), outline=(22, 28, 38))
        dr.ellipse([610, 445, 818, 635], fill=(236, 242, 248), outline=(22, 28, 38), width=7)
        dr.polygon([(768, 510), (885, 536), (878, 598), (758, 608)], fill=(228, 236, 244), outline=(22, 28, 38))
        dr.ellipse([858, 535, 886, 560], fill=(32, 36, 44))
        dr.ellipse([725, 505, 768, 545], fill=(78, 230, 248))
        dr.ellipse([738, 516, 756, 534], fill=(235, 252, 255))

    elif kind == "raider":
        # Legs & combat boots
        dr.rounded_rectangle([422, 675, 490, 865], radius=16, fill=(44, 46, 52), outline=(16, 16, 20), width=6)
        dr.rounded_rectangle([518, 675, 588, 868], radius=16, fill=(52, 54, 60), outline=(16, 16, 20), width=6)
        dr.rounded_rectangle([412, 820, 505, 900], radius=14, fill=(28, 28, 34), outline=(14, 14, 18), width=6)
        dr.rounded_rectangle([515, 822, 616, 902], radius=14, fill=(32, 32, 38), outline=(14, 14, 18), width=6)
        # Charcoal grey Reunion jacket + white inner X shirt + bright orange X armband!
        dr.rounded_rectangle([395, 468, 612, 700], radius=24, fill=(58, 60, 68), outline=(18, 18, 22), width=7)
        dr.rectangle([488, 488, 588, 675], fill=(228, 230, 236))
        dr.line([(506, 535), (568, 610)], fill=(58, 60, 68), width=12)
        dr.line([(568, 535), (506, 610)], fill=(58, 60, 68), width=12)
        # Near sleeve with bright orange X armband + Molotov bottle in hand!
        dr.rounded_rectangle([418, 508, 528, 642], radius=20, fill=(54, 56, 64), outline=(18, 18, 22), width=6)
        dr.rectangle([420, 538, 524, 590], fill=(236, 98, 32), outline=(18, 18, 22), width=5)
        dr.line([(446, 548), (498, 580)], fill=(246, 246, 248), width=8)
        dr.line([(498, 548), (446, 580)], fill=(246, 246, 248), width=8)
        # Molotov bottle held forward-right
        dr.rounded_rectangle([610, 545, 676, 642], radius=14, fill=(148, 72, 40), outline=(22, 16, 14), width=5)
        dr.rectangle([632, 505, 656, 550], fill=(166, 86, 46), outline=(22, 16, 14), width=4)
        dr.polygon([(644, 506), (682, 466), (702, 492), (656, 514)], fill=(214, 212, 206), outline=(24, 24, 28))
        # Large 2.8-head Q-chibi oversized charcoal hood with light-grey rim + dark face + white mouth mask + dot eye
        dr.polygon([(332, 345), (465, 170), (650, 218), (662, 458), (370, 478)], fill=(86, 90, 100), outline=(18, 18, 24))
        dr.polygon([(475, 255), (636, 275), (638, 442), (475, 442)], fill=(26, 28, 34))
        dr.polygon([(495, 392), (630, 392), (620, 448), (505, 448)], fill=(216, 220, 226))
        dr.ellipse([580, 336, 608, 364], fill=(238, 242, 248))

    elif kind == "survivor":
        # Friendly Ursus civilian NPC standing upright facing right!
        # Boots & warm trousers
        dr.rounded_rectangle([435, 685, 498, 865], radius=16, fill=(56, 54, 58), outline=(20, 18, 22), width=6)
        dr.rounded_rectangle([518, 685, 582, 865], radius=16, fill=(64, 62, 66), outline=(20, 18, 22), width=6)
        dr.rounded_rectangle([428, 825, 510, 900], radius=14, fill=(38, 34, 36), outline=(16, 14, 16), width=6)
        dr.rounded_rectangle([515, 825, 604, 900], radius=14, fill=(44, 38, 40), outline=(16, 14, 16), width=6)
        # Warm brown double-breasted winter coat over mustard yellow vest
        dr.rounded_rectangle([398, 470, 616, 715], radius=24, fill=(116, 84, 72), outline=(24, 20, 22), width=7)
        dr.rectangle([508, 492, 582, 690], fill=(182, 166, 92))
        dr.polygon([(456, 475), (512, 515), (495, 590), (442, 545)], fill=(78, 76, 82), outline=(22, 20, 24))
        # Calm arm with dark winter glove
        dr.rounded_rectangle([436, 515, 518, 665], radius=20, fill=(106, 76, 66), outline=(24, 20, 22), width=6)
        dr.ellipse([442, 645, 512, 702], fill=(48, 48, 54), outline=(18, 18, 22), width=5)
        # Head (2.8-head chibi) + soft skin + dark-grey Russian ushanka fur hat with white band + thick white winter scarf!
        dr.ellipse([392, 225, 636, 468], fill=(232, 202, 182), outline=(26, 22, 24), width=6)
        dr.rounded_rectangle([376, 195, 648, 326], radius=34, fill=(76, 76, 82), outline=(20, 20, 24), width=7)
        dr.rectangle([386, 294, 640, 336], fill=(224, 228, 234), outline=(20, 20, 24), width=5)
        # Soft dark eye
        dr.ellipse([568, 354, 592, 386], fill=(42, 38, 46))
        # Thick white knit scarf around chin & neck
        dr.rounded_rectangle([388, 412, 642, 502], radius=28, fill=(232, 236, 242), outline=(24, 24, 30), width=6)

    return im.filter(ImageFilter.GaussianBlur(radius=2))


def normalize_creature_512(im_rgba: Image.Image, target_h_ratio: float) -> Image.Image:
    """Trim transparent margin and normalize onto 512x512 canvas with foot baseline y=474 matching Frostleaf!"""
    arr = np.array(im_rgba)
    ys, xs = np.where(arr[:, :, 3] > 24)
    if len(ys) == 0:
        return Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    y0, y1 = int(ys.min()), int(ys.max())
    x0, x1 = int(xs.min()), int(xs.max())
    crop = im_rgba.crop((x0, y0, x1 + 1, y1 + 1))

    # Frostleaf v2 standing height on 512 canvas is ~437px with feet at y=474
    target_h = int(round(437 * target_h_ratio))
    max_w = 450
    sc = min(target_h / max(1, crop.height), max_w / max(1, crop.width))
    nw = max(1, int(round(crop.width * sc)))
    nh = max(1, int(round(crop.height * sc)))
    rgb = crop.convert("RGB").resize((nw, nh), Image.LANCZOS)
    a = crop.getchannel("A").resize((nw, nh), Image.BILINEAR)
    a_bin = np.where(np.array(a) >= 128, 255, 0).astype(np.uint8)
    res = rgb.convert("RGBA")
    res.putalpha(Image.fromarray(a_bin, "L"))

    canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    px = (512 - nw) // 2
    py = 474 - nh
    canvas.alpha_composite(res, (px, py))
    return canvas


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kinds", nargs="+", default=list(CREATURES.keys()))
    args = ap.parse_args()

    v4.wait_comfy_ready()

    manifest_path = PUB_DIR / "creatures_manifest.json"
    manifest_js = PUB_DIR / "creatures_manifest.js"
    if manifest_path.exists():
        mf = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        mf = {"generatedAt": "", "creatures": {}}

    # Copy small PRTS reference portraits to local gitignored compare dir for side-by-side reference badge only
    ref_pub = PUB_DIR / "refs"
    ref_pub.mkdir(parents=True, exist_ok=True)
    for k, cfg in CREATURES.items():
        for rk in ("ref_file", "ref_alt"):
            rf = cfg.get(rk)
            if rf and (REF_DIR / rf).exists():
                shutil.copyfile(REF_DIR / rf, ref_pub / rf)

    # Candidate recipes: 2 pure txt2img (T1, T2) + 2 silhouette-guided img2img (R1 den=0.74, R2 den=0.80)
    recipes = [
        ("T1", "txt2img", 88101, 1.00, "纯文生 · 自由像素发挥 A"),
        ("T2", "txt2img", 88202, 1.00, "纯文生 · 自由像素发挥 B"),
        ("R1", "img2img", 88303, 0.74, "色块轮廓引导 · 强特征锁形 (den=0.74)"),
        ("R2", "img2img", 88404, 0.80, "色块轮廓引导 · 细节精修平衡 (den=0.80)"),
    ]

    for kind in args.kinds:
        cfg = CREATURES[kind]
        pos = f"{COMMON_STYLE}, {cfg['prompt']}"
        neg = f"{COMMON_NEG}, {cfg['neg_extra']}"
        guide = draw_color_guide(kind)
        guide_path = WORK / f"guide_{kind}.png"
        guide.save(guide_path)
        in_name = il.comfy_upload_image(guide, f"creature_guide_{kind}.png")

        dst_dir = PUB_DIR / kind
        dst_dir.mkdir(parents=True, exist_ok=True)
        items = []
        contact = Image.new("RGBA", (256 * len(recipes), 256), (22, 26, 34, 255))

        for idx, (tag, mode, seed, den, desc) in enumerate(recipes):
            code = f"{cfg['code']}{idx + 1}"
            if mode == "txt2img":
                wf = build_txt2img_workflow(CKPT, LORAS, pos, neg, seed=seed, steps=26, cfg=5.5)
            else:
                wf = il.build_img2img_workflow(
                    input_name=in_name,
                    ckpt=CKPT,
                    loras=LORAS,
                    positive=pos,
                    negative=neg,
                    seed=seed,
                    steps=26,
                    cfg=5.5,
                    denoise=den,
                    sampler="euler",
                    scheduler="normal",
                )
            raw_im, el = il.comfy_run_prompt(wf)
            raw_im.save(WORK / f"raw_{kind}_{code}.png")
            ck = il.chroma_key_hd(raw_im)
            norm = normalize_creature_512(ck, cfg["target_h_ratio"])
            fname = f"{kind}_{code}.png"
            norm.save(dst_dir / fname)
            contact.alpha_composite(norm.resize((256, 256), Image.LANCZOS), (idx * 256, 0))
            print(f"  [{kind} | {code} ({tag})] {el}s -> {fname}")

            items.append({
                "code": code,
                "tag": tag,
                "mode": mode,
                "seed": seed,
                "denoise": den,
                "desc": desc,
                "src": f"creatures_v1/{kind}/{fname}",
            })

        contact.convert("RGB").save(WORK / f"contact_{kind}.png")
        mf["creatures"][kind] = {
            "name": cfg["name"],
            "code": cfg["code"],
            "ref": f"creatures_v1/refs/{cfg['ref_file']}",
            "refAlt": f"creatures_v1/refs/{cfg['ref_alt']}" if cfg.get("ref_alt") else None,
            "targetHRatio": cfg["target_h_ratio"],
            "candidates": items,
        }

        mf["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
        txt = json.dumps(mf, ensure_ascii=False, indent=2)
        manifest_path.write_text(txt, encoding="utf-8")
        manifest_js.write_text("window.__CREATURES_MANIFEST__ = " + txt + ";\n", encoding="utf-8")
        print(f"==> Saved creature [{kind}] candidates to creatures_manifest.json/.js!")


if __name__ == "__main__":
    main()
