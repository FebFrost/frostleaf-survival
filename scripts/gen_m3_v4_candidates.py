import sys
import time
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_il_lora_8f as il
import gen_clean_master_candidates as gm

PROJ = il.PROJ
OUT = PROJ / "assets_raw" / "master_v4_candidates"
PUB = PROJ / "public" / "compare" / "master_v4"
OUT.mkdir(parents=True, exist_ok=True)
PUB.mkdir(parents=True, exist_ok=True)


def wait_comfy_ready(timeout_sec: int = 45):
    t0 = time.time()
    while time.time() - t0 < timeout_sec:
        try:
            urllib.request.urlopen(f"{il.COMFY}/system_stats", timeout=2).read()
            return
        except Exception:
            time.sleep(0.5)
    raise RuntimeError("ComfyUI :8269 not ready!")


COMMON_HEAD_LOWER = (
    "masterpiece, best quality, newest, pixel, pixel art, pixelart, sprite, crisp dark outline, flat cel shading, "
    "frostleaf_(arknights), 1girl, solo, chibi, 2.8 heads tall, well-proportioned longer legs, long slim legs, "
    "full body, standing, side view, profile, facing right, looking right, "
    "sleek dark grey black pointed fox ears, slanted black beanie with white KEE text, "
    "red and black round headphones with fox emblem, silver white medium short straight hair, blunt bangs, "
    "sharp diamond red eyes, calm expression, exposed face, black neck collar choker, "
    "black mini skirt, continuous dark reddish black tights, black star-shaped knee guards, "
    "all-black buckled combat boots, fluffy pale off-white warm rosy grey fox tail, empty hands, unarmed, "
    "simple background, flat solid bright green background, #00FF00"
)

POS_JACKET_HIGH = (
    COMMON_HEAD_LOWER
    + ", wearing open red-sleeved black jacket properly up on shoulders, high shoulder line, fitted neat red sleeves, "
    "black double arm straps, grey inner tank top, arms at natural shoulder height"
)
NEG_JACKET_HIGH = (
    "worst quality, low quality, blurry, smooth gradient, 3d, realistic, photo, messy pixels, noisy, "
    "off-shoulder jacket, jacket slipping off shoulders, slumped shoulders, drooping sleeves, oversized hanging sleeves, "
    "stubby legs, very short legs, tiny legs, 2 heads tall, "
    "backpack, bag, satchel, shoulder bag, crossbody bag, pouch, weapon, axe, halberd, gun, sword, "
    "mouth mask, face mask, black mask, white ear fluff, bright red inner ears, exclamation mark, "
    "red boot sole, bare thighs, thigh gap, black and white tail, bright red tail tip, "
    "ground shadow, drop shadow, text, watermark, signature, logo, multiple views, 2girls"
)

POS_SLEEVELESS = (
    COMMON_HEAD_LOWER
    + ", sleeveless grey tank top, bare arms, no jacket, no coat, no sleeves, clean slender arms at natural shoulder height"
)
NEG_SLEEVELESS = (
    "worst quality, low quality, blurry, smooth gradient, 3d, realistic, photo, messy pixels, noisy, "
    "jacket, coat, hoodie, sleeves, long sleeves, red sleeves, off-shoulder jacket, "
    "stubby legs, very short legs, tiny legs, 2 heads tall, "
    "backpack, bag, satchel, shoulder bag, crossbody bag, pouch, weapon, axe, halberd, gun, sword, "
    "mouth mask, face mask, black mask, white ear fluff, bright red inner ears, exclamation mark, "
    "red boot sole, bare thighs, thigh gap, black and white tail, bright red tail tip, "
    "ground shadow, drop shadow, text, watermark, signature, logo, multiple views, 2girls"
)


def main():
    wait_comfy_ready()
    ckpt = "JANKUTrainedChenkinNoobai_v777.safetensors"

    jobs = [
        # Row 1: Jacket worn properly UP on shoulders + longer balanced legs (AKchibi 0.58 / 0.50)
        ("V4-1", "V4-1 | Jacket High-Shoulder (AKchibi 0.58 · Seed A)", POS_JACKET_HIGH, NEG_JACKET_HIGH, 0.58, 7401),
        ("V4-2", "V4-2 | Jacket High-Shoulder (AKchibi 0.58 · Seed B)", POS_JACKET_HIGH, NEG_JACKET_HIGH, 0.58, 7412),
        ("V4-3", "V4-3 | Jacket High-Shoulder (AKchibi 0.50 · Longer Legs)", POS_JACKET_HIGH, NEG_JACKET_HIGH, 0.50, 7425),
        # Row 2: Sleeveless Official #2 Tank Top (NO hanging jacket sleeves!) + longer balanced legs
        ("V4-4", "V4-4 | Sleeveless Tank Top (AKchibi 0.58 · Seed A)", POS_SLEEVELESS, NEG_SLEEVELESS, 0.58, 7501),
        ("V4-5", "V4-5 | Sleeveless Tank Top (AKchibi 0.58 · Seed B)", POS_SLEEVELESS, NEG_SLEEVELESS, 0.58, 7514),
        ("V4-6", "V4-6 | Sleeveless Tank Top (AKchibi 0.50 · Longer Legs)", POS_SLEEVELESS, NEG_SLEEVELESS, 0.50, 7529),
    ]

    grid = Image.new("RGB", (512 * 3, 544 * 2), (16, 18, 24))
    dr = ImageDraw.Draw(grid)

    for idx, (code, label, pos, neg, chibi_w, seed) in enumerate(jobs):
        loras = [
            ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.90, 0.90),
            ("画风-AKchibi.safetensors", chibi_w, chibi_w),
            ("画风-pixel-Illustrius.safetensors", 0.82, 0.82),
        ]
        wf = gm.build_t2i_workflow(ckpt, loras, pos, neg, seed=seed, steps=28, cfg=5.5)
        im, el = il.comfy_run_prompt(wf)
        im.save(OUT / f"{code}.png")
        im.resize((512, 512), Image.LANCZOS).save(PUB / f"{code}.png")
        print(f"  [{code}] {el}s -> {code}.png")

        r, c = divmod(idx, 3)
        x0, y0 = c * 512, r * 544
        grid.paste(im.resize((512, 512), Image.LANCZOS), (x0, y0 + 32))
        dr.rectangle([x0, y0, x0 + 512, y0 + 32], fill=(28, 34, 46) if r == 0 else (38, 28, 42))
        dr.text((x0 + 12, y0 + 10), label, fill=(250, 252, 255))

    grid.save(OUT / "candidates_v4_2x3.png")
    grid.save(PUB / "candidates_v4_2x3.png")
    print(f"Saved 6 M3-v4 candidates -> {PUB / 'candidates_v4_2x3.png'}")


if __name__ == "__main__":
    main()
