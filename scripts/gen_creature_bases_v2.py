import json
import sys
import time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_il_lora_8f as il
import run_v4_2_and_v4_6_8f as v4
import gen_creature_bases_v1 as v1

PROJ = v1.PROJ
WORK = PROJ / "assets_raw" / "creatures_v2"
WORK.mkdir(parents=True, exist_ok=True)
PUB_DIR = v1.PUB_DIR

CKPT = v1.CKPT
# Exact Z3/H3 crisp pixel-art LoRA balance (AKchibi 0.72 + pixel-Illustrius 0.90 for bold crisp pixel blocks!)
LORAS = [
    ("画风-AKchibi.safetensors", 0.72, 0.72),
    ("画风-pixel-Illustrius.safetensors", 0.90, 0.90),
]

COMMON_STYLE_V2 = (
    "masterpiece, best quality, crisp pixel art, 2d game sprite, chibi, 2.5 head proportion, "
    "arknights chibi style, bold dark pixel outline, clean flat pixel shading, full body, "
    "standing side profile facing right, looking right, isolated on pure solid bright green background, "
    "flat #00ff00 chroma key background, no shadow on floor, centered"
)

COMMON_NEG_V2 = (
    "worst quality, low quality, blurry, jpeg artifacts, watermark, signature, text, "
    "multiple views, sprite sheet, turnaround, grid, background scenery, floor shadow, gradient background, "
    "realistic, 3d render, photorealistic, painterly, cropped, cut off, extra limbs, facing left, front view, "
    "drinking glass, cup, napkin, holes on hood, dots on hood"
)


def draw_raider_guide(variant: str) -> Image.Image:
    """Clean 2.8-head Arknights Reunion Thug / Cocktail Thrower matching Z3's exact silhouette & proportions."""
    im = Image.new("RGB", (1024, 1024), (0, 255, 0))
    dr = ImageDraw.Draw(im)

    # Chunky Q-chibi boots & dark cargo legs (matching Z3's sturdy stance)
    dr.rounded_rectangle([420, 680, 488, 862], radius=16, fill=(44, 46, 52), outline=(14, 14, 18), width=7)
    dr.rounded_rectangle([512, 680, 582, 865], radius=16, fill=(52, 54, 62), outline=(14, 14, 18), width=7)
    dr.rounded_rectangle([410, 822, 502, 902], radius=14, fill=(24, 26, 32), outline=(12, 12, 16), width=7)
    dr.rounded_rectangle([508, 825, 610, 905], radius=14, fill=(28, 30, 36), outline=(12, 12, 16), width=7)

    # Flared dark charcoal zip-up Reunion hoodie jacket + white inner tee with dark X
    dr.polygon([(392, 468), (598, 468), (618, 705), (374, 705)], fill=(54, 58, 66), outline=(14, 14, 18))
    dr.line([(392, 468), (598, 468), (618, 705), (374, 705), (392, 468)], fill=(14, 14, 18), width=7)
    # White inner shirt visible on right-front chest
    dr.rectangle([504, 486, 584, 686], fill=(230, 234, 240), outline=(18, 18, 22), width=5)
    dr.line([(522, 545), (568, 602)], fill=(48, 50, 58), width=10)
    dr.line([(568, 545), (522, 602)], fill=(48, 50, 58), width=10)
    # White vertical racing stripe on jacket edge
    dr.rectangle([490, 480, 504, 692], fill=(214, 218, 226))

    # Weapon held in right/front hand!
    if variant == "pipe":
        # Heavy dark steel iron pipe / crowbar bat held ready forward-right
        dr.polygon([(604, 626), (792, 546), (806, 574), (618, 654)], fill=(116, 124, 136), outline=(14, 14, 18))
        dr.line([(604, 626), (792, 546), (806, 574), (618, 654), (604, 626)], fill=(14, 14, 18), width=6)
        dr.polygon([(744, 566), (792, 546), (806, 574), (758, 594)], fill=(184, 194, 206))
    else:
        # Classic Arknights Molotov bottle with blazing orange flame wick!
        dr.rounded_rectangle([618, 552, 680, 646], radius=16, fill=(134, 62, 34), outline=(18, 14, 14), width=6)
        dr.rectangle([636, 512, 662, 556], fill=(154, 78, 42), outline=(18, 14, 14), width=5)
        # Burning cloth wick + bright orange/yellow flame tip
        dr.polygon([(648, 512), (682, 456), (710, 492), (664, 518)], fill=(246, 134, 34), outline=(22, 16, 14))
        dr.polygon([(658, 502), (680, 470), (696, 492)], fill=(255, 224, 96))

    # Near sleeve with iconic bright ORANGE X armband + gloved fist!
    dr.rounded_rectangle([420, 506, 526, 646], radius=22, fill=(52, 56, 64), outline=(14, 14, 18), width=7)
    dr.rectangle([422, 534, 524, 588], fill=(238, 96, 28), outline=(14, 14, 18), width=6)
    dr.line([(446, 544), (498, 578)], fill=(248, 248, 250), width=9)
    dr.line([(498, 544), (446, 578)], fill=(248, 248, 250), width=9)
    dr.ellipse([580, 588, 638, 646], fill=(32, 34, 40), outline=(14, 14, 18), width=6)

    # Large clean 2.8-head pointed dark-grey Reunion hood (ZERO dots/holes!) with crisp light-grey front rim!
    hood = [(336, 354), (464, 168), (648, 214), (656, 458), (376, 474)]
    dr.polygon(hood, fill=(76, 80, 90), outline=(14, 14, 18))
    dr.line(hood + [hood[0]], fill=(14, 14, 18), width=8)
    # Light-grey hood opening rim band + two white drawstrings
    dr.polygon([(588, 206), (648, 214), (656, 458), (618, 458)], fill=(154, 160, 170), outline=(14, 14, 18))
    # Pure black shadowed face inside hood + crisp white lower cloth mask + single bright glowing eye dot!
    dr.polygon([(476, 256), (622, 272), (624, 440), (476, 440)], fill=(20, 22, 26))
    dr.polygon([(488, 386), (620, 386), (614, 448), (496, 448)], fill=(224, 228, 234), outline=(16, 16, 20))
    dr.ellipse([562, 326, 594, 358], fill=(244, 248, 255))
    # Crisp white hood drawstrings hanging down chest
    dr.rectangle([504, 456, 514, 524], fill=(230, 234, 240))
    dr.rectangle([592, 456, 602, 518], fill=(230, 234, 240))

    return im.filter(ImageFilter.GaussianBlur(radius=1.5))


def draw_survivor_guide(variant: str) -> Image.Image:
    """True 2.8-head Arknights Q-chibi Ursus Civilian NPC matching Frostleaf & Z3 proportions!"""
    im = Image.new("RGB", (1024, 1024), (0, 255, 0))
    dr = ImageDraw.Draw(im)

    # Sturdy chibi snow boots & dark winter pants (short cute legs matching Z3/Frostleaf!)
    dr.rounded_rectangle([432, 700, 492, 858], radius=16, fill=(52, 52, 60), outline=(16, 16, 20), width=7)
    dr.rounded_rectangle([512, 700, 574, 860], radius=16, fill=(60, 60, 68), outline=(16, 16, 20), width=7)
    dr.rounded_rectangle([422, 822, 504, 898], radius=14, fill=(32, 30, 36), outline=(14, 14, 18), width=7)
    dr.rounded_rectangle([510, 824, 598, 900], radius=14, fill=(38, 34, 40), outline=(14, 14, 18), width=7)

    if variant == "ushanka":
        # Flared A-line warm brown Ursus winter overcoat + dark lapels + mustard inner vest
        coat = [(404, 486), (596, 486), (626, 728), (372, 728)]
        dr.polygon(coat, fill=(118, 82, 68), outline=(18, 16, 18))
        dr.line(coat + [coat[0]], fill=(18, 16, 18), width=7)
        # Warm mustard-yellow inner shirt peeking at center-right front
        dr.rectangle([520, 504, 586, 718], fill=(196, 174, 92), outline=(22, 20, 22), width=5)
        # Dark grey collar lapel
        dr.polygon([(470, 492), (528, 536), (512, 604), (456, 558)], fill=(72, 74, 82), outline=(18, 16, 20))
        # Cute relaxed chibi sleeve & mitten
        dr.rounded_rectangle([426, 524, 508, 672], radius=22, fill=(104, 72, 60), outline=(18, 16, 18), width=7)
        dr.ellipse([434, 650, 502, 706], fill=(46, 46, 54), outline=(16, 16, 20), width=6)
        # Large 2.8-head Q-chibi head (matching Z3/Frostleaf scale!)
        dr.ellipse([386, 222, 646, 484], fill=(244, 214, 194), outline=(20, 18, 22), width=7)
        # Soft dark hair peeking under ushanka on back-left
        dr.polygon([(380, 326), (446, 320), (434, 444), (376, 424)], fill=(58, 52, 54))
        # Cozy Russian fur ushanka hat with crisp white trim band & side earflap!
        dr.rounded_rectangle([364, 184, 658, 330], radius=44, fill=(74, 76, 84), outline=(16, 16, 20), width=8)
        dr.rounded_rectangle([376, 290, 648, 336], radius=10, fill=(232, 236, 244), outline=(16, 16, 20), width=6)
        dr.rounded_rectangle([368, 296, 434, 412], radius=18, fill=(68, 70, 78), outline=(16, 16, 20), width=6)
        # Gentle friendly anime chibi eye + warm blush
        dr.ellipse([562, 356, 594, 404], fill=(38, 36, 44))
        dr.ellipse([568, 364, 580, 378], fill=(246, 250, 255))
        # Big fluffy white knit winter scarf wrapped snugly around chin/neck with trailing scarf end!
        dr.rounded_rectangle([386, 422, 652, 514], radius=32, fill=(236, 240, 248), outline=(20, 20, 26), width=7)
        dr.polygon([(402, 486), (464, 496), (434, 592), (376, 574)], fill=(224, 230, 240), outline=(20, 20, 26))
    else:
        # Variant B: Warm tan/camel northern winter parka with fluffy white hood trim + teal/white scarf + cozy chibi hair!
        coat = [(402, 486), (598, 486), (628, 730), (370, 730)]
        dr.polygon(coat, fill=(148, 114, 84), outline=(18, 16, 18))
        dr.line(coat + [coat[0]], fill=(18, 16, 18), width=7)
        # Dark winter trim at hem & cuffs
        dr.rectangle([376, 704, 622, 728], fill=(234, 238, 246), outline=(18, 18, 22), width=5)
        dr.rectangle([528, 502, 578, 704], fill=(72, 78, 88))
        dr.rounded_rectangle([428, 524, 508, 672], radius=22, fill=(136, 102, 74), outline=(18, 16, 18), width=7)
        dr.ellipse([436, 650, 502, 706], fill=(54, 52, 58), outline=(16, 16, 20), width=6)
        # Fluffy white parka fur hood framing big cute Q-chibi head!
        dr.ellipse([362, 186, 654, 482], fill=(128, 96, 72), outline=(16, 16, 20), width=8)
        dr.ellipse([406, 212, 648, 476], fill=(236, 240, 248), outline=(18, 18, 24), width=6)
        dr.ellipse([430, 238, 636, 464], fill=(244, 216, 196), outline=(20, 18, 22), width=6)
        # Warm chestnut chibi bangs
        dr.polygon([(428, 246), (624, 246), (636, 336), (522, 318), (434, 344)], fill=(86, 64, 54), outline=(20, 18, 22))
        dr.ellipse([562, 354, 594, 402], fill=(42, 36, 46))
        dr.ellipse([568, 362, 580, 376], fill=(246, 250, 255))
        # Thick cozy blue-grey/white knit scarf
        dr.rounded_rectangle([396, 424, 646, 512], radius=30, fill=(232, 238, 246), outline=(20, 20, 26), width=7)
        dr.rectangle([420, 456, 622, 476], fill=(186, 68, 68))

    return im.filter(ImageFilter.GaussianBlur(radius=1.5))


def main():
    v4.wait_comfy_ready()

    manifest_path = PUB_DIR / "creatures_manifest.json"
    manifest_js = PUB_DIR / "creatures_manifest.js"
    mf = json.loads(manifest_path.read_text(encoding="utf-8"))

    jobs = [
        ("raider", [
            ("R5", "pipe", 91501, 0.68, "V2 暴徒 · 铁管近战 · 极简像素块 (den=0.68)",
             "1boy, arknights reunion thug soldier, clean dark charcoal hooded jacket with light grey hood rim and white drawstrings, "
             "black shadowed face inside hood, clean white cloth lower mouth mask, single bright glowing white dot eye, "
             "bright orange armband with white X emblem on sleeve, white shirt with dark X underneath, dark cargo pants, combat boots, "
             "holding heavy steel iron pipe weapon, crisp pixel art"),
            ("R6", "pipe", 91602, 0.74, "V2 暴徒 · 铁管近战 · 平衡精修 (den=0.74)",
             "1boy, arknights reunion thug soldier, clean dark charcoal hooded jacket with light grey hood rim and white drawstrings, "
             "black shadowed face inside hood, clean white cloth lower mouth mask, single bright glowing white dot eye, "
             "bright orange armband with white X emblem on sleeve, white shirt with dark X underneath, dark cargo pants, combat boots, "
             "holding heavy steel iron pipe weapon, crisp pixel art"),
            ("R7", "molotov", 91703, 0.70, "V2 鸡尾酒投掷者 · 燃烧瓶 · 锁形像素 (den=0.70)",
             "1boy, arknights reunion cocktail thrower soldier, clean dark charcoal hooded jacket with light grey hood rim and white drawstrings, "
             "black shadowed face inside hood, clean white cloth lower mouth mask, single bright glowing white dot eye, "
             "bright orange armband with white X emblem on sleeve, white shirt with dark X underneath, dark cargo pants, combat boots, "
             "holding glowing fiery molotov bottle weapon with flame wick, crisp pixel art"),
            ("R8", "molotov", 91804, 0.75, "V2 鸡尾酒投掷者 · 燃烧瓶 · 精修 (den=0.75)",
             "1boy, arknights reunion cocktail thrower soldier, clean dark charcoal hooded jacket with light grey hood rim and white drawstrings, "
             "black shadowed face inside hood, clean white cloth lower mouth mask, single bright glowing white dot eye, "
             "bright orange armband with white X emblem on sleeve, white shirt with dark X underneath, dark cargo pants, combat boots, "
             "holding glowing fiery molotov bottle weapon with flame wick, crisp pixel art"),
        ], "cute girl, exposed face, anime eyes, smiling, fox ears, cat ears"),
        ("survivor", [
            ("S5", "ushanka", 92501, 0.68, "V2 乌萨斯平民 · 毛皮雷锋帽白围巾 · 极简Q版 (den=0.68)",
             "1person, cute arknights chibi ursus winter civilian npc, friendly survivor, "
             "dark grey russian ushanka fur winter hat with white band, big fluffy white knit winter scarf around neck and chin, "
             "flared warm brown winter wool overcoat over mustard yellow shirt, dark mittens, dark pants, chunky winter boots, "
             "gentle calm anime chibi face looking right, unarmed, crisp pixel art"),
            ("S6", "ushanka", 92602, 0.74, "V2 乌萨斯平民 · 毛皮雷锋帽白围巾 · 精修Q版 (den=0.74)",
             "1person, cute arknights chibi ursus winter civilian npc, friendly survivor, "
             "dark grey russian ushanka fur winter hat with white band, big fluffy white knit winter scarf around neck and chin, "
             "flared warm brown winter wool overcoat over mustard yellow shirt, dark mittens, dark pants, chunky winter boots, "
             "gentle calm anime chibi face looking right, unarmed, crisp pixel art"),
            ("S7", "parka", 92703, 0.72, "V2 北境幸存者 · 白毛边冬装连帽大衣 · 锁形Q版 (den=0.72)",
             "1person, cute arknights chibi northern winter survivor npc, friendly refugee, "
             "warm tan winter parka coat with fluffy white fur hood pulled up framing head, thick white knit scarf with red stripe, "
             "brown bangs, gentle calm anime chibi eye looking right, dark mittens, winter snow boots, unarmed, crisp pixel art"),
            ("S8", "parka", 92804, 0.76, "V2 北境幸存者 · 白毛边冬装连帽大衣 · 精修Q版 (den=0.76)",
             "1person, cute arknights chibi northern winter survivor npc, friendly refugee, "
             "warm tan winter parka coat with fluffy white fur hood pulled up framing head, thick white knit scarf with red stripe, "
             "brown bangs, gentle calm anime chibi eye looking right, dark mittens, winter snow boots, unarmed, crisp pixel art"),
        ], "zombie, monster, weapon, gun, sword, blood, glowing eyes, scary, old man, beard, military soldier, fox ears, cat ears"),
    ]

    for kind, specs, neg_extra in jobs:
        dst_dir = PUB_DIR / kind
        dst_dir.mkdir(parents=True, exist_ok=True)
        ratio = v1.CREATURES[kind]["target_h_ratio"]
        new_items = []
        contact = Image.new("RGBA", (256 * len(specs), 256), (22, 26, 34, 255))

        uploaded = {}
        for idx, (code, variant, seed, den, desc, prompt) in enumerate(specs):
            if variant not in uploaded:
                g = draw_raider_guide(variant) if kind == "raider" else draw_survivor_guide(variant)
                g.save(WORK / f"guide_{kind}_{variant}.png")
                uploaded[variant] = il.comfy_upload_image(g, f"creature_v2_guide_{kind}_{variant}.png")

            pos = f"{COMMON_STYLE_V2}, {prompt}"
            neg = f"{COMMON_NEG_V2}, {neg_extra}"
            wf = il.build_img2img_workflow(
                input_name=uploaded[variant],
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
            norm = v1.normalize_creature_512(ck, ratio)
            fname = f"{kind}_{code}.png"
            norm.save(dst_dir / fname)
            contact.alpha_composite(norm.resize((256, 256), Image.LANCZOS), (idx * 256, 0))
            print(f"  [{kind} | {code}] {el}s -> {fname}")
            new_items.append({
                "code": code,
                "tag": "V2",
                "mode": "img2img",
                "seed": seed,
                "denoise": den,
                "desc": desc,
                "src": f"creatures_v1/{kind}/{fname}",
            })

        contact.convert("RGB").save(WORK / f"contact_{kind}_v2.png")
        # Place brand-new V2 candidates FIRST (so user sees them immediately at top of each section!) while keeping V1 for comparison
        existing = [c for c in mf["creatures"][kind]["candidates"] if c["code"] not in {x["code"] for x in new_items}]
        mf["creatures"][kind]["candidates"] = new_items + existing
        mf["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
        txt = json.dumps(mf, ensure_ascii=False, indent=2)
        manifest_path.write_text(txt, encoding="utf-8")
        manifest_js.write_text("window.__CREATURES_MANIFEST__ = " + txt + ";\n", encoding="utf-8")
        print(f"==> Updated [{kind}] with V2 candidates ({[x['code'] for x in new_items]})!")


if __name__ == "__main__":
    main()
