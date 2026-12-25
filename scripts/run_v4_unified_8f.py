import argparse
import json
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_il_lora_8f as il
import run_v4_2_and_v4_6_8f as v4
import run_v4_elbow_8f as elb

PROJ = v4.PROJ
WORK = PROJ / "assets_raw" / "v4_unified_8f"
WORK.mkdir(parents=True, exist_ok=True)


def make_skirt_cover(width: int = 128, height: int = 62) -> tuple[Image.Image, tuple[int, int]]:
    """
    A clean pixel-art dark pleated/flared mini-skirt hem with crisp red bottom trim
    that sits cleanly OVER both hip joints, naturally concealing thigh rotation seams!
    """
    im = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Flared trapezoid skirt silhouette (wider at bottom so wide strides stay tucked under!)
    poly = [
        (int(width * 0.16), 4),
        (int(width * 0.84), 4),
        (int(width * 0.94), height - 8),
        (int(width * 0.06), height - 8),
    ]
    dr.polygon(poly, fill=(36, 28, 38, 255), outline=(18, 14, 22, 255))
    # Subtle dark pleat shading + crisp red bottom hem stripe matching V4-2 & V4-6 official skirt
    dr.line([(int(width * 0.38), 10), (int(width * 0.34), height - 14)], fill=(54, 44, 58, 255), width=4)
    dr.line([(int(width * 0.64), 10), (int(width * 0.68), height - 14)], fill=(24, 18, 26, 255), width=4)
    dr.polygon([
        (int(width * 0.08), height - 15),
        (int(width * 0.92), height - 15),
        (int(width * 0.94), height - 7),
        (int(width * 0.06), height - 7),
    ], fill=(196, 46, 48, 255), outline=(18, 14, 22, 255))
    # Thick outer outline edges
    dr.line([poly[0], poly[3]], fill=(18, 14, 22, 255), width=5)
    dr.line([poly[1], poly[2]], fill=(18, 14, 22, 255), width=5)
    dr.line([poly[3], poly[2]], fill=(18, 14, 22, 255), width=5)
    return im, (width // 2, 14)


def make_knee_cover() -> tuple[Image.Image, tuple[int, int]]:
    """
    Rounded dark reddish-black tights knee joint + Frostleaf's official dark star-shaped
    knee guard (with subtle crimson X accent) placed right on the bending knee pivot
    at the bisector angle `(a_thigh + a_shin)/2` so knee bends never crack or look jagged!
    """
    size = 76
    cx, cy = size // 2, size // 2
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # 1. Rounded tights joint cap underneath (seamlessly bridges thigh & shin!)
    dr.ellipse([cx - 26, cy - 26, cx + 26, cy + 26], fill=(82, 48, 58, 255), outline=(22, 16, 24, 255), width=4)
    # 2. Official dark angular/star knee guard on front of knee (facing right: +x side)
    guard = [
        (cx - 2, cy - 24),
        (cx + 16, cy - 16),
        (cx + 28, cy - 2),
        (cx + 18, cy + 16),
        (cx - 2, cy + 24),
        (cx - 14, cy + 8),
        (cx - 14, cy - 8),
    ]
    dr.polygon(guard, fill=(32, 26, 36, 255), outline=(16, 12, 20, 255))
    dr.line(guard + [guard[0]], fill=(16, 12, 20, 255), width=4)
    # Subtle highlight facet + tiny official crimson X accent on knee pad
    dr.line([(cx + 6, cy - 6), (cx + 16, cy + 6)], fill=(188, 44, 52, 255), width=3)
    dr.line([(cx + 16, cy - 6), (cx + 6, cy + 6)], fill=(188, 44, 52, 255), width=3)
    return im, (cx, cy)


def build_unified_parts():
    """
    Build BOTH V4-2 (Red-Black Jacket) and V4-6 (Sleeveless Tank) with:
      1) 100% UNIFIED larger Q-version head from V4-6 (#04) — identical head size, KEE, ears, headphones & face!
      2) 2-segment bending arms (upper arm + forearm)
      3) Natural skirt hip-cover & articulated star knee-guard cover for seamless legs!
    """
    p2 = elb.enrich_parts_with_elbow(v4.build_v4_2_parts(), fill_rgb=(210, 56, 48))
    p6 = elb.enrich_parts_with_elbow(v4.build_v4_6_parts(), fill_rgb=(248, 224, 212))

    # UNIFY HEADS: Use V4-6's cuter larger Q-scale head on BOTH V4-2 and V4-6!
    unified_head, unified_head_piv = p6["head"]
    p2["head"] = (unified_head, unified_head_piv)
    p6["head"] = (unified_head, unified_head_piv)

    # Match overall scale tightly so V4-2 and V4-6 have identical head size & height (~790px on 1024 canvas)!
    p2["scale"] = 1.02
    p6["scale"] = 1.02
    # Seat the unified V4-6 head cleanly right atop V4-2's collar (no floating, no neck gap!)
    p2["offsets"] = dict(p2["offsets"])
    p2["offsets"]["neck"] = (8, -264)
    p2["offsets"]["sh_far"] = (40, -210)
    p2["offsets"]["sh_near"] = (-24, -210)
    p2["offsets"]["tail"] = (-62, -44)

    p6["offsets"] = dict(p6["offsets"])
    p6["offsets"]["neck"] = (18, -206)
    p6["offsets"]["sh_far"] = (36, -180)
    p6["offsets"]["sh_near"] = (-28, -180)
    p6["offsets"]["tail"] = (-58, -34)

    # Add natural hip-skirt cover & articulated knee-guard cover to BOTH!
    skirt = make_skirt_cover(width=126, height=58)
    knee = make_knee_cover()
    for p, sk_y, chin_r in [(p2, -16, 0.44), (p6, -24, 0.44)]:
        p["skirt_cover"] = skirt
        p["skirt_offset"] = (0, sk_y)
        p["knee_cover"] = knee
        p["chin_ratio"] = chin_r

    return p2, p6


# Biomechanically accurate 8-frame Walk:
#   - BACKWARD swinging arm stays naturally extended (farm ≈ uarm + 8°..12°, NOT hooked forward!)
#   - FORWARD swinging arm bends smoothly forward/upward at the elbow (farm ≈ uarm + 26°..34°)!
WALK_8_FIXED = [
    # Half 1: Right leg forward -> Right arm BACK (straight/relaxed), Left arm FORWARD (bent!)
    {"lift": 0,  "lean_deg": -4, "r_thigh":  36, "r_shin":  24, "l_thigh": -30, "l_shin": -44,
     "r_uarm": -34, "r_farm": -24, "l_uarm":  32, "l_farm":  62, "tail_deg":   0},
    {"lift": 0,  "lean_deg": -5, "r_thigh":  16, "r_shin":   4, "l_thigh": -16, "l_shin": -56,
     "r_uarm": -22, "r_farm": -14, "l_uarm":  20, "l_farm":  44, "tail_deg":  -6},
    {"lift": 0,  "lean_deg": -3, "r_thigh":  -4, "r_shin":  -6, "l_thigh":  24, "l_shin": -18,
     "r_uarm":   2, "r_farm":  16, "l_uarm":  -4, "l_farm":   4, "tail_deg":   4},
    {"lift": 5,  "lean_deg": -2, "r_thigh": -22, "r_shin": -32, "l_thigh":  42, "l_shin":   8,
     "r_uarm":  24, "r_farm":  52, "l_uarm": -26, "l_farm": -18, "tail_deg":  10},
    # Half 2: Exact mirror swap (Left leg forward -> Right arm FORWARD bent, Left arm BACK extended!)
    {"lift": 0,  "lean_deg": -4, "r_thigh": -30, "r_shin": -44, "l_thigh":  36, "l_shin":  24,
     "r_uarm":  32, "r_farm":  62, "l_uarm": -34, "l_farm": -24, "tail_deg":   0},
    {"lift": 0,  "lean_deg": -5, "r_thigh": -16, "r_shin": -56, "l_thigh":  16, "l_shin":   4,
     "r_uarm":  20, "r_farm":  44, "l_uarm": -22, "l_farm": -14, "tail_deg":  -6},
    {"lift": 0,  "lean_deg": -3, "r_thigh":  24, "r_shin": -18, "l_thigh":  -4, "l_shin":  -6,
     "r_uarm":  -4, "r_farm":   4, "l_uarm":   2, "l_farm":  16, "tail_deg":   4},
    {"lift": 5,  "lean_deg": -2, "r_thigh":  42, "r_shin":   8, "l_thigh": -22, "l_shin": -32,
     "r_uarm": -26, "r_farm": -18, "l_uarm":  24, "l_farm":  52, "tail_deg":  10},
]

# Biomechanically accurate 8-frame Sprint Run:
#   - ONLY the FORWARD-swinging arm bends upward strongly at the elbow (uarm +48°..+54° -> farm +106°..+116°)!
#   - The BACKWARD-swinging arm swings far back naturally extended/relaxed (uarm -58°..-64° -> farm -44°..-50°, ZERO awkward forward hook behind back!)
RUN_8_FIXED = [
    # Half 1: Right leg lead -> Right arm swings FAR BACK relaxed, Left arm pumps HIGH FORWARD bent up!
    {"lift": 18, "lean_deg": -15, "r_thigh":  50, "r_shin":  16, "l_thigh": -44, "l_shin": -76,
     "r_uarm": -62, "r_farm": -48, "l_uarm":  52, "l_farm": 114, "tail_deg": -20},
    {"lift": 0,  "lean_deg": -13, "r_thigh":  22, "r_shin":  -4, "l_thigh": -22, "l_shin": -82,
     "r_uarm": -38, "r_farm": -24, "l_uarm":  32, "l_farm":  88, "tail_deg": -10},
    {"lift": 4,  "lean_deg": -12, "r_thigh": -12, "r_shin": -24, "l_thigh":  28, "l_shin": -40,
     "r_uarm":  14, "r_farm":  52, "l_uarm": -14, "l_farm":  -4, "tail_deg": -15},
    {"lift": 22, "lean_deg": -17, "r_thigh": -40, "r_shin": -58, "l_thigh":  54, "l_shin":  -4,
     "r_uarm":  48, "r_farm": 108, "l_uarm": -54, "l_farm": -40, "tail_deg": -26},
    # Half 2: Exact mirror swap (Left leg lead -> Right arm pumps HIGH FORWARD bent up, Left arm swings FAR BACK relaxed!)
    {"lift": 18, "lean_deg": -15, "r_thigh": -44, "r_shin": -76, "l_thigh":  50, "l_shin":  16,
     "r_uarm":  52, "r_farm": 114, "l_uarm": -62, "l_farm": -48, "tail_deg": -20},
    {"lift": 0,  "lean_deg": -13, "r_thigh": -22, "r_shin": -82, "l_thigh":  22, "l_shin":  -4,
     "r_uarm":  32, "r_farm":  88, "l_uarm": -38, "l_farm": -24, "tail_deg": -10},
    {"lift": 4,  "lean_deg": -12, "r_thigh":  28, "r_shin": -40, "l_thigh": -12, "l_shin": -24,
     "r_uarm": -14, "r_farm":  -4, "l_uarm":  14, "l_farm":  52, "tail_deg": -15},
    {"lift": 22, "lean_deg": -17, "r_thigh":  54, "r_shin":  -4, "l_thigh": -40, "l_shin": -58,
     "r_uarm": -54, "r_farm": -40, "l_uarm":  48, "l_farm": 108, "tail_deg": -26},
]


def render_unified_frame(parts: dict, size: int, ground_y: int, pose: dict) -> Image.Image:
    scale = parts["scale"]
    offs = parts["offsets"]
    frame = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    hip_x = size * 0.53
    lean_deg = pose["lean_deg"]
    thigh_len = parts["thigh"][2] * scale
    shin_len = parts["shin"][2] * scale
    uarm_img, uarm_piv, uarm_len_raw = parts["arm_2seg"]["uarm"]
    farm_img, farm_piv = parts["arm_2seg"]["farm"]
    uarm_len = uarm_len_raw * scale
    skirt_img, skirt_piv = parts["skirt_cover"]
    knee_img, knee_piv = parts["knee_cover"]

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
    def torso_pt(pt):
        dx, dy = pt[0] * scale, pt[1] * scale
        return (
            hip_x + dx * math.cos(lean_rad) - dy * math.sin(lean_rad),
            hip_y + dx * math.sin(lean_rad) + dy * math.cos(lean_rad),
        )

    sh_far = torso_pt(offs["sh_far"])
    sh_near = torso_pt(offs["sh_near"])
    neck = torso_pt(offs["neck"])
    tail_anchor = torso_pt(offs["tail"])
    skirt_pos = torso_pt(parts["skirt_offset"])

    def draw_leg_covered(hip_pos, a_thigh, a_shin, bright):
        r1 = math.radians(a_thigh)
        knee = (hip_pos[0] + math.sin(r1) * thigh_len, hip_pos[1] + math.cos(r1) * thigh_len)
        paste_smooth(parts["shin"][0], parts["shin"][1], knee, a_shin, bright)
        paste_smooth(parts["thigh"][0], parts["thigh"][1], hip_pos, a_thigh, bright)
        # Articulated star knee-guard at exact knee bisector covers thigh-to-shin joint seamlessly!
        paste_smooth(knee_img, knee_piv, knee, 0.5 * (a_thigh + a_shin), bright)

    def draw_arm_2seg(sh_pos, a_uarm, a_farm, bright):
        r1 = math.radians(a_uarm)
        elbow = (sh_pos[0] + math.sin(r1) * uarm_len, sh_pos[1] + math.cos(r1) * uarm_len)
        paste_smooth(farm_img, farm_piv, elbow, a_farm, bright)
        paste_smooth(uarm_img, uarm_piv, sh_pos, a_uarm, bright)

    # Layer order (back to front):
    paste_smooth(parts["tail"][0], parts["tail"][1], tail_anchor, pose["tail_deg"], 1.0)
    draw_arm_2seg(sh_far, pose["l_uarm"], pose["l_farm"], 0.76)
    draw_leg_covered((hip_x + 14 * scale, hip_y), pose["l_thigh"], pose["l_shin"], 0.74)
    # Near leg drawn BEFORE skirt cover so BOTH hip joints tuck naturally under the flared mini-skirt!
    draw_leg_covered((hip_x - 10 * scale, hip_y), pose["r_thigh"], pose["r_shin"], 1.0)
    paste_smooth(parts["torso"][0], parts["torso"][1], (hip_x, hip_y), lean_deg, 1.0)
    # Draped flared mini-skirt hem smoothly covers the hip-thigh seam!
    paste_smooth(skirt_img, skirt_piv, skirt_pos, lean_deg * 0.5, 1.0)
    paste_smooth(parts["head"][0], parts["head"][1], neck, lean_deg * 0.22, 1.0)
    draw_arm_2seg(sh_near, pose["r_uarm"], pose["r_farm"], 1.0)
    return frame


def build_drafts(tag: str, parts: dict):
    for act, poses in [("walk", WALK_8_FIXED), ("run", RUN_8_FIXED)]:
        sheet = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        for i, pose in enumerate(poses):
            im_rgba = render_unified_frame(parts, 1024, ground_y=934, pose=pose)
            im_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
            im_rgb.paste(im_rgba, (0, 0), im_rgba)
            im_rgb.save(WORK / f"rig_{tag}_{act}_{i}.png")
            r, c = divmod(i, 4)
            sheet.paste(im_rgb.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))
        sheet.save(WORK / f"rig_{tag}_{act}_2x4.png")
    print(f"Built unified Q-head + natural arm + leg-covered drafts for {tag}!")


def run_lora_unified(tag: str, parts: dict, pos_base: str, neg_base: str, title_prefix: str, insert_pos: int):
    v4.wait_comfy_ready()
    loras = [
        ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.78, 0.78),
        ("画风-AKchibi.safetensors", 0.58, 0.58),
        ("画风-pixel-Illustrius.safetensors", 0.85, 0.85),
    ]
    rig_rgba, hyb_rgba = {"walk": [], "run": []}, {"walk": [], "run": []}
    rig_sheets, hyb_sheets = {}, {}
    timings = {"walk": 0.0, "run": 0.0}

    for act, act_tag in [
        ("walk", "walking, natural arm swing, forward arm slightly bent, back arm relaxed straight, stride, side view"),
        ("run", "running, sprinting, leaning forward, forward arm bent upward at elbow, back arm swinging back naturally extended, smooth knee guards, dynamic stride"),
    ]:
        s_rig = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        s_hyb = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        for i in range(8):
            rig_im = Image.open(WORK / f"rig_{tag}_{act}_{i}.png").convert("RGB")
            in_name = il.comfy_upload_image(rig_im, f"uni_{tag}_{act}_{i}.png")
            wf = il.build_img2img_workflow(
                input_name=in_name,
                ckpt="JANKUTrainedChenkinNoobai_v777.safetensors",
                loras=loras,
                positive=f"{pos_base}, {act_tag}",
                negative=neg_base,
                seed=636301,
                steps=24,
                cfg=5.5,
                denoise=0.31,
                sampler="euler",
                scheduler="normal",
            )
            out_im, el = il.comfy_run_prompt(wf)
            out_im.save(WORK / f"out_{tag}_{act}_{i}.png")
            timings[act] = round(timings[act] + el, 1)
            print(f"  [{tag}_uni {act} F{i+1}/8] {el}s")

            rig_ck = il.chroma_key_hd(rig_im)
            out_ck = il.chroma_key_hd(out_im)
            rig_rgba[act].append(rig_ck)

            # Hybrid: protect unified razor-sharp Q-head/KEE/ears/headphones/eyes + LoRA healed limbs/skirt/knees/tail!
            r_arr = np.array(rig_ck).astype(np.float32)
            o_arr = np.array(out_ck).astype(np.float32)
            ys = np.where(r_arr[:, :, 3] > 0)[0]
            y_top, y_bot = int(ys.min()), int(ys.max())
            chin_y = y_top + int((y_bot - y_top) * parts["chin_ratio"])
            yy = np.arange(1024, dtype=np.float32)[:, None]
            w_head = np.clip((chin_y + 10.0 - yy) / 22.0, 0.0, 1.0)
            m = w_head[:, :, None]
            hyb = r_arr * m + o_arr * (1.0 - m)
            hyb[:, :, 3] = np.where(hyb[:, :, 3] >= 128, 255, 0)
            hyb_im = Image.fromarray(np.clip(np.round(hyb), 0, 255).astype(np.uint8), "RGBA")
            hyb_rgba[act].append(hyb_im)

            r, c = divmod(i, 4)
            s_rig.paste(rig_im.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))
            hyb_bg = Image.new("RGB", (1024, 1024), (0, 255, 0))
            hyb_bg.paste(hyb_im, (0, 0), hyb_im)
            s_hyb.paste(hyb_bg.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))

        sp_r = WORK / f"{tag}_uni_rig_2x4_{act}.png"
        sp_h = WORK / f"{tag}_uni_hyb_2x4_{act}.png"
        s_rig.save(sp_r)
        s_hyb.save(sp_h)
        rig_sheets[act], hyb_sheets[act] = sp_r, sp_h

    p_w = f"Positive: {pos_base}, walking, forward-only elbow bend\nNegative: {neg_base}"
    p_r = f"Positive: {pos_base}, running, forward-only upward forearm bend, back arm relaxed\nNegative: {neg_base}"

    v4.save_compare_entry(
        hyb_rgba, hyb_sheets, 512,
        entry_id=f"{tag}_uni_hybrid_512",
        entry_name=f"{title_prefix} · 统一Q头+前摆屈肘+护膝裙摆遮缝精修 · 8帧 512×512（最新）",
        entry_params="统一对齐#04大Q头 + 仅前摆屈肘(后摆自然舒展) + 裙摆/星形护膝关节遮盖 + JankuNoob/pixel-IL(d=0.31) · 512×512",
        prompt_walk=p_w, prompt_run=p_r,
        time_walk=timings["walk"], time_run=timings["run"],
        insert_pos=insert_pos,
    )
    v4.save_compare_entry(
        rig_rgba, rig_sheets, 512,
        entry_id=f"{tag}_uni_rig_512",
        entry_name=f"{title_prefix} · 统一Q头+前摆屈肘骨骼基底 · 8帧 512×512",
        entry_params="统一对齐#04大Q头 + 仅前摆屈肘 + 裙摆/护膝关节遮盖 零闪烁骨骼对照 · 512×512",
        prompt_walk=p_w, prompt_run=p_r,
        time_walk=0.5, time_run=0.5,
        insert_pos=insert_pos + 1,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--drafts-only", action="store_true")
    args = ap.parse_args()

    p2, p6 = build_unified_parts()
    build_drafts("v4_2", p2)
    build_drafts("v4_6", p6)

    if args.drafts_only:
        return

    # Insert right at #02–#05 (preserving ALL 31 previous cards cleanly at #06–#35!)
    run_lora_unified("v4_2", p2, v4.POS_V4_2, v4.NEG_V4_2, "V4-2 红黑外套", insert_pos=1)
    run_lora_unified("v4_6", p6, v4.POS_V4_6, v4.NEG_V4_6, "V4-6 无袖背心", insert_pos=3)
    print("ALL unified Q-head + natural forward-bend + leg-covered 8F suites exported!")


if __name__ == "__main__":
    main()
