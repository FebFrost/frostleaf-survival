import json
import sys
import time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_il_lora_8f as il
import run_v4_2_and_v4_6_8f as v4
import gen_creature_bases_v1 as v1
import gen_creature_bases_v2 as v2

PROJ = v1.PROJ
WORK = PROJ / "assets_raw" / "creatures_v2"
WORK.mkdir(parents=True, exist_ok=True)
PUB_DIR = v1.PUB_DIR


def draw_snow_zombie_guide(variant: str) -> Image.Image:
    """2.8-head Q-chibi post-apocalyptic snow-zombie facing RIGHT on pure #00FF00 green screen."""
    im = Image.new("RGB", (1024, 1024), (0, 255, 0))
    dr = ImageDraw.Draw(im)

    # Shuffling zombie legs & tattered snow boots (slightly hunched forward!)
    dr.rounded_rectangle([404, 682, 476, 864], radius=16, fill=(48, 52, 56), outline=(14, 16, 18), width=7)
    dr.rounded_rectangle([510, 684, 582, 868], radius=16, fill=(56, 60, 66), outline=(14, 16, 18), width=7)
    dr.rounded_rectangle([396, 824, 492, 902], radius=14, fill=(30, 32, 36), outline=(12, 12, 16), width=7)
    dr.rounded_rectangle([506, 826, 608, 904], radius=14, fill=(34, 36, 40), outline=(12, 12, 16), width=7)

    if variant == "parka":
        # Tattered olive-slate winter parka with ripped fur collar & bandage wraps
        torso = [(384, 476), (594, 470), (618, 708), (368, 704)]
        dr.polygon(torso, fill=(84, 94, 82), outline=(16, 18, 16))
        dr.line(torso + [torso[0]], fill=(16, 18, 16), width=7)
        # Torn patches & dirty beige fur collar
        dr.polygon([(412, 466), (592, 466), (576, 514), (424, 514)], fill=(154, 144, 124), outline=(18, 18, 20))
        dr.rectangle([498, 540, 564, 622], fill=(176, 174, 164), outline=(22, 22, 24), width=4)
        # Outstretched shambling zombie arms reaching forward-right!
        dr.rounded_rectangle([538, 526, 712, 594], radius=20, fill=(76, 86, 74), outline=(16, 18, 16), width=6)
        dr.ellipse([692, 534, 746, 592], fill=(142, 166, 154), outline=(16, 18, 18), width=5)
        dr.rounded_rectangle([466, 542, 664, 622], radius=22, fill=(88, 98, 86), outline=(16, 18, 16), width=7)
        dr.ellipse([644, 554, 704, 618], fill=(150, 174, 160), outline=(16, 18, 18), width=6)
        # Large 2.8-head Q-chibi pale frostbitten zombie head (tilted slightly forward!)
        dr.ellipse([408, 214, 654, 468], fill=(148, 172, 160), outline=(16, 18, 18), width=7)
        # Messy dark ragged hair + tattered winter beanie/bandage
        dr.polygon([(396, 304), (432, 210), (546, 194), (636, 232), (646, 316), (558, 286), (446, 326)], fill=(44, 48, 50), outline=(14, 16, 18))
        # Glowing eerie amber-yellow zombie eyes + dark eye sockets + gaping mouth!
        dr.ellipse([546, 328, 588, 368], fill=(24, 24, 28))
        dr.ellipse([558, 338, 578, 358], fill=(248, 184, 54))
        dr.ellipse([604, 330, 642, 368], fill=(24, 24, 28))
        dr.ellipse([614, 340, 632, 358], fill=(248, 184, 54))
        dr.rounded_rectangle([558, 396, 626, 434], radius=10, fill=(44, 24, 28), outline=(16, 14, 16), width=5)
    else:
        # Variant B: Originium-crystallized snow zombie (tattered frost-grey hood + jagged dark-amber crystal spikes + pale undead face!)
        # Crystal spikes erupting from back & shoulder
        dr.polygon([(354, 456), (258, 294), (330, 358), (306, 224), (422, 412)], fill=(32, 34, 42), outline=(14, 14, 18))
        dr.polygon([(334, 426), (280, 316), (344, 374)], fill=(214, 108, 36))
        torso = [(384, 476), (594, 470), (618, 708), (368, 704)]
        dr.polygon(torso, fill=(68, 74, 84), outline=(16, 18, 22))
        dr.line(torso + [torso[0]], fill=(16, 18, 22), width=7)
        # Exposed bandage & crystal chest crack
        dr.polygon([(476, 514), (566, 514), (548, 634), (484, 624)], fill=(192, 190, 184), outline=(22, 22, 26))
        dr.polygon([(516, 548), (544, 526), (534, 594)], fill=(230, 118, 38))
        # Outstretched clawed arms
        dr.rounded_rectangle([534, 528, 716, 596], radius=20, fill=(62, 68, 78), outline=(16, 18, 22), width=6)
        dr.ellipse([696, 536, 750, 594], fill=(138, 152, 158), outline=(16, 18, 22), width=5)
        dr.rounded_rectangle([464, 542, 666, 622], radius=22, fill=(74, 80, 92), outline=(16, 18, 22), width=7)
        dr.ellipse([646, 554, 706, 618], fill=(144, 160, 166), outline=(16, 18, 22), width=6)
        # Tattered dark-grey hood pulled half-back revealing pale undead chibi face & glowing orange eyes!
        dr.ellipse([386, 202, 652, 468], fill=(78, 84, 94), outline=(16, 18, 22), width=7)
        dr.ellipse([446, 240, 646, 456], fill=(146, 164, 168), outline=(16, 18, 22), width=6)
        dr.ellipse([546, 326, 588, 366], fill=(24, 24, 28))
        dr.ellipse([558, 336, 578, 356], fill=(246, 112, 34))
        dr.ellipse([604, 328, 642, 366], fill=(24, 24, 28))
        dr.ellipse([614, 338, 632, 356], fill=(246, 112, 34))
        dr.rounded_rectangle([558, 394, 626, 434], radius=10, fill=(40, 22, 26), outline=(16, 14, 16), width=5)

    return im.filter(ImageFilter.GaussianBlur(radius=1.5))


def main():
    v4.wait_comfy_ready()
    manifest_path = PUB_DIR / "creatures_manifest.json"
    manifest_js = PUB_DIR / "creatures_manifest.js"
    mf = json.loads(manifest_path.read_text(encoding="utf-8"))

    specs = [
        ("Z5", "parka", 93501, 0.68, "末世雪原丧尸 · 破损防寒棉衣 · 极简像素块 (den=0.68)",
         "1boy, chibi zombie, post-apocalyptic winter snow zombie, pale grey green frostbitten undead skin, "
         "dark messy hair, glowing amber yellow eyes in dark sockets, open zombie mouth, "
         "tattered olive winter parka coat with torn fur collar and dirty bandages, "
         "both arms outstretched shambling forward reaching right, torn dark pants, snow boots, crisp pixel art"),
        ("Z6", "parka", 93602, 0.75, "末世雪原丧尸 · 破损防寒棉衣 · 细节精修 (den=0.75)",
         "1boy, chibi zombie, post-apocalyptic winter snow zombie, pale grey green frostbitten undead skin, "
         "dark messy hair, glowing amber yellow eyes in dark sockets, open zombie mouth, "
         "tattered olive winter parka coat with torn fur collar and dirty bandages, "
         "both arms outstretched shambling forward reaching right, torn dark pants, snow boots, crisp pixel art"),
        ("Z7", "crystal", 93703, 0.70, "源石侵蚀冻尸 · 破帽晶体背刺 · 锁形像素 (den=0.70)",
         "1boy, chibi infected zombie, post-apocalyptic snow undead infected, tattered dark grey hood pulled back, "
         "pale frostbitten undead face, glowing orange eyes, open zombie mouth, "
         "jagged black and glowing orange originium crystals erupting from back and chest, dirty bandages, "
         "both clawed arms outstretched shambling right, tattered winter jacket, combat boots, crisp pixel art"),
        ("Z8", "crystal", 93804, 0.76, "源石侵蚀冻尸 · 破帽晶体背刺 · 细节精修 (den=0.76)",
         "1boy, chibi infected zombie, post-apocalyptic snow undead infected, tattered dark grey hood pulled back, "
         "pale frostbitten undead face, glowing orange eyes, open zombie mouth, "
         "jagged black and glowing orange originium crystals erupting from back and chest, dirty bandages, "
         "both clawed arms outstretched shambling right, tattered winter jacket, combat boots, crisp pixel art"),
    ]

    dst_dir = PUB_DIR / "zombie"
    dst_dir.mkdir(parents=True, exist_ok=True)
    ratio = v1.CREATURES["zombie"]["target_h_ratio"]
    new_items = []
    contact = Image.new("RGBA", (256 * len(specs), 256), (22, 26, 34, 255))
    uploaded = {}

    for idx, (code, variant, seed, den, desc, prompt) in enumerate(specs):
        if variant not in uploaded:
            g = draw_snow_zombie_guide(variant)
            g.save(WORK / f"guide_zombie_{variant}.png")
            uploaded[variant] = il.comfy_upload_image(g, f"zombie_v2_guide_{variant}.png")
        pos = f"{v2.COMMON_STYLE_V2}, {prompt}"
        neg = f"{v2.COMMON_NEG_V2}, cute girl, smiling, healthy skin, fox ears, cat ears, weapon, gun, sword"
        wf = il.build_img2img_workflow(
            input_name=uploaded[variant],
            ckpt=v2.CKPT,
            loras=v2.LORAS,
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
        raw_im.save(WORK / f"raw_zombie_{code}.png")
        ck = il.chroma_key_hd(raw_im)
        norm = v1.normalize_creature_512(ck, ratio)
        fname = f"zombie_{code}.png"
        norm.save(dst_dir / fname)
        contact.alpha_composite(norm.resize((256, 256), Image.LANCZOS), (idx * 256, 0))
        print(f"  [zombie | {code}] {el}s -> {fname}")
        new_items.append({
            "code": code,
            "tag": "V2-ZOMBIE",
            "mode": "img2img",
            "seed": seed,
            "denoise": den,
            "desc": desc,
            "src": f"creatures_v1/zombie/{fname}",
        })

    contact.convert("RGB").save(WORK / "contact_zombie_z5_z8.png")
    existing = [c for c in mf["creatures"]["zombie"]["candidates"] if c["code"] not in {x["code"] for x in new_items}]
    mf["creatures"]["zombie"]["candidates"] = existing + new_items
    mf["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    txt = json.dumps(mf, ensure_ascii=False, indent=2)
    manifest_path.write_text(txt, encoding="utf-8")
    manifest_js.write_text("window.__CREATURES_MANIFEST__ = " + txt + ";\n", encoding="utf-8")
    print("==> Added Z5-Z8 snow-zombie candidates to creatures_manifest.json/.js!")


if __name__ == "__main__":
    main()
