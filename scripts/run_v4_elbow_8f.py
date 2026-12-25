import argparse
import json
import math
import sys
import time
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_il_lora_8f as il
import run_v4_2_and_v4_6_8f as v4

PROJ = v4.PROJ
WORK = PROJ / "assets_raw" / "v4_elbow_8f"
WORK.mkdir(parents=True, exist_ok=True)


def split_arm_into_upper_and_forearm(arm_img: Image.Image, arm_pivot: tuple[int, int], fill_rgb: tuple[int, int, int]) -> dict:
    """
    Split a 1-piece arm cutout cleanly at the elbow (~50% down from shoulder pivot)
    into articulated `upper_arm` (shoulder -> elbow) and `forearm` (elbow -> hand),
    adding a clean rounded elbow overlap cap so bending up to 90 deg leaves ZERO gap!
    """
    w, h = arm_img.size
    sx, sy = arm_pivot
    elbow_y = sy + int((h - sy) * 0.48)
    uarm_len = float(elbow_y - sy)

    # 1. Upper arm: top down to elbow_y + 12px (with rounded elbow endcap)
    u_bot = min(h, elbow_y + 14)
    uarm_raw = arm_img.crop((0, 0, w, u_bot)).copy()
    # Softly round bottom corners of upper arm outside elbow circle
    u_arr = np.array(uarm_raw)
    yy, xx = np.mgrid[0:uarm_raw.height, 0:w]
    rad_e = max(14.0, w * 0.34)
    # Keep everything above elbow_y OR inside rounded elbow circle
    keep_u = (yy <= elbow_y) | (((xx - sx) ** 2 + (yy - elbow_y) ** 2) <= rad_e ** 2)
    u_arr[~keep_u, 3] = 0
    uarm = Image.fromarray(u_arr, "RGBA")

    # 2. Forearm: from elbow_y - 14px down to hand bottom (with rounded elbow cap at top)
    f_top = max(0, elbow_y - 16)
    farm_raw = arm_img.crop((0, f_top, w, h)).copy()
    f_elbow_local_y = elbow_y - f_top
    f_arr = np.array(farm_raw)
    yy2, xx2 = np.mgrid[0:farm_raw.height, 0:w]
    keep_f = (yy2 >= f_elbow_local_y) | (((xx2 - sx) ** 2 + (yy2 - f_elbow_local_y) ** 2) <= rad_e ** 2)
    f_arr[~keep_f, 3] = 0
    farm_cut = Image.fromarray(f_arr, "RGBA")

    # Add a subtle inner joint fill disk behind the forearm elbow pivot so sharp 85° bends never crack open!
    cap = Image.new("RGBA", farm_cut.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(cap)
    r_cap = max(12, int(rad_e * 0.78))
    dr.ellipse(
        [sx - r_cap, f_elbow_local_y - r_cap, sx + r_cap, f_elbow_local_y + r_cap],
        fill=(*fill_rgb, 255),
        outline=(24, 18, 24, 255),
        width=4,
    )
    farm = Image.alpha_composite(cap, farm_cut)

    return {
        "uarm": (uarm, (sx, sy), uarm_len),
        "farm": (farm, (sx, f_elbow_local_y)),
    }


def enrich_parts_with_elbow(parts: dict, fill_rgb: tuple[int, int, int]) -> dict:
    arm_img, arm_piv = parts["arm"]
    parts = dict(parts)
    parts["arm_2seg"] = split_arm_into_upper_and_forearm(arm_img, arm_piv, fill_rgb)
    return parts


# Upgraded 8-frame Walk: wider natural arm swing + soft natural forward-bent forearm!
# (angle in deg: 0 = straight down, +90 = horizontal forward right, +125 = bent UPWARD toward chest, -60 = swung back left)
WALK_8_ELBOW = [
    # Half 1: Right leg forward -> Right arm swings BACK, Left arm swings FORWARD (softly bent upward!)
    {"lift": 0,  "lean_deg": -4, "r_thigh":  36, "r_shin":  24, "l_thigh": -30, "l_shin": -44,
     "r_uarm": -36, "r_farm": -16, "l_uarm":  34, "l_farm":  62, "tail_deg":   0},
    {"lift": 0,  "lean_deg": -5, "r_thigh":  16, "r_shin":   4, "l_thigh": -16, "l_shin": -56,
     "r_uarm": -22, "r_farm":  -4, "l_uarm":  22, "l_farm":  48, "tail_deg":  -6},
    {"lift": 0,  "lean_deg": -3, "r_thigh":  -4, "r_shin":  -6, "l_thigh":  24, "l_shin": -18,
     "r_uarm":   4, "r_farm":  22, "l_uarm":  -4, "l_farm":  16, "tail_deg":   4},
    {"lift": 5,  "lean_deg": -2, "r_thigh": -22, "r_shin": -32, "l_thigh":  42, "l_shin":   8,
     "r_uarm":  26, "r_farm":  52, "l_uarm": -26, "l_farm":  -8, "tail_deg":  10},
    # Half 2: Exact mirror swap (Left leg forward -> Right arm FORWARD bent up, Left arm BACK!)
    {"lift": 0,  "lean_deg": -4, "r_thigh": -30, "r_shin": -44, "l_thigh":  36, "l_shin":  24,
     "r_uarm":  34, "r_farm":  62, "l_uarm": -36, "l_farm": -16, "tail_deg":   0},
    {"lift": 0,  "lean_deg": -5, "r_thigh": -16, "r_shin": -56, "l_thigh":  16, "l_shin":   4,
     "r_uarm":  22, "r_farm":  48, "l_uarm": -22, "l_farm":  -4, "tail_deg":  -6},
    {"lift": 0,  "lean_deg": -3, "r_thigh":  24, "r_shin": -18, "l_thigh":  -4, "l_shin":  -6,
     "r_uarm":  -4, "r_farm":  16, "l_uarm":   4, "l_farm":  22, "tail_deg":   4},
    {"lift": 5,  "lean_deg": -2, "r_thigh":  42, "r_shin":   8, "l_thigh": -22, "l_shin": -32,
     "r_uarm": -26, "r_farm":  -8, "l_uarm":  26, "l_farm":  52, "tail_deg":  10},
]

# Upgraded 8-frame Sprint Run: BIG athletic upper-arm pump (-60° to +56°) + CLEAR UPWARD-BENT FOREARMS (65°–85° elbow bend)!
RUN_8_ELBOW = [
    # Half 1: Right leg stride forward -> Right arm pumps FAR BACK (elbow bent ~75°), Left arm drives HIGH FORWARD (forearm bent UPWARD ~118°!)
    {"lift": 18, "lean_deg": -15, "r_thigh":  52, "r_shin":  16, "l_thigh": -46, "l_shin": -78,
     "r_uarm": -68, "r_farm":  14, "l_uarm":  56, "l_farm": 124, "tail_deg": -20},
    {"lift": 0,  "lean_deg": -13, "r_thigh":  22, "r_shin":  -4, "l_thigh": -22, "l_shin": -84,
     "r_uarm": -38, "r_farm":  42, "l_uarm":  32, "l_farm": 104, "tail_deg": -10},
    {"lift": 4,  "lean_deg": -12, "r_thigh": -12, "r_shin": -24, "l_thigh":  30, "l_shin": -42,
     "r_uarm":  18, "r_farm":  90, "l_uarm": -16, "l_farm":  56, "tail_deg": -15},
    {"lift": 22, "lean_deg": -17, "r_thigh": -42, "r_shin": -60, "l_thigh":  56, "l_shin":  -4,
     "r_uarm":  54, "r_farm": 122, "l_uarm": -60, "l_farm":  20, "tail_deg": -26},
    # Half 2: Exact mirror swap (Left leg stride forward -> Right arm drives HIGH FORWARD bent UP, Left arm pumps FAR BACK!)
    {"lift": 18, "lean_deg": -15, "r_thigh": -46, "r_shin": -78, "l_thigh":  52, "l_shin":  16,
     "r_uarm":  56, "r_farm": 124, "l_uarm": -68, "l_farm":  14, "tail_deg": -20},
    {"lift": 0,  "lean_deg": -13, "r_thigh": -22, "r_shin": -84, "l_thigh":  22, "l_shin":  -4,
     "r_uarm":  32, "r_farm": 104, "l_uarm": -38, "l_farm":  42, "tail_deg": -10},
    {"lift": 4,  "lean_deg": -12, "r_thigh":  30, "r_shin": -42, "l_thigh": -12, "l_shin": -24,
     "r_uarm": -16, "r_farm":  56, "l_uarm":  18, "l_farm":  90, "tail_deg": -15},
    {"lift": 22, "lean_deg": -17, "r_thigh":  56, "r_shin":  -4, "l_thigh": -42, "l_shin": -60,
     "r_uarm": -60, "r_farm":  20, "l_uarm":  54, "l_farm": 122, "tail_deg": -26},
]


def render_elbow_rig_frame(parts: dict, size: int, ground_y: int, pose: dict) -> Image.Image:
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

    def draw_leg(hip_pos, a_thigh, a_shin, bright):
        r1 = math.radians(a_thigh)
        knee = (hip_pos[0] + math.sin(r1) * thigh_len, hip_pos[1] + math.cos(r1) * thigh_len)
        paste_smooth(parts["shin"][0], parts["shin"][1], knee, a_shin, bright)
        paste_smooth(parts["thigh"][0], parts["thigh"][1], hip_pos, a_thigh, bright)

    def draw_arm_2seg(sh_pos, a_uarm, a_farm, bright):
        r1 = math.radians(a_uarm)
        elbow = (sh_pos[0] + math.sin(r1) * uarm_len, sh_pos[1] + math.cos(r1) * uarm_len)
        # Draw forearm first (or upper arm over elbow joint) so cuff/forearm smoothly connects!
        paste_smooth(farm_img, farm_piv, elbow, a_farm, bright)
        paste_smooth(uarm_img, uarm_piv, sh_pos, a_uarm, bright)

    # Back-to-front layer order:
    paste_smooth(parts["tail"][0], parts["tail"][1], tail_anchor, pose["tail_deg"], 1.0)
    draw_arm_2seg(sh_far, pose["l_uarm"], pose["l_farm"], 0.76)
    draw_leg((hip_x + 14 * scale, hip_y), pose["l_thigh"], pose["l_shin"], 0.74)
    paste_smooth(parts["torso"][0], parts["torso"][1], (hip_x, hip_y), lean_deg, 1.0)
    draw_leg((hip_x - 12 * scale, hip_y), pose["r_thigh"], pose["r_shin"], 1.0)
    paste_smooth(parts["head"][0], parts["head"][1], neck, lean_deg * 0.25, 1.0)
    draw_arm_2seg(sh_near, pose["r_uarm"], pose["r_farm"], 1.0)
    return frame


def build_drafts(tag: str, parts: dict):
    for act, poses in [("walk", WALK_8_ELBOW), ("run", RUN_8_ELBOW)]:
        sheet = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        for i, pose in enumerate(poses):
            im_rgba = render_elbow_rig_frame(parts, 1024, ground_y=934, pose=pose)
            im_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
            im_rgb.paste(im_rgba, (0, 0), im_rgba)
            im_rgb.save(WORK / f"rig_{tag}_{act}_{i}.png")
            r, c = divmod(i, 4)
            sheet.paste(im_rgb.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))
        sheet.save(WORK / f"rig_{tag}_{act}_2x4.png")
    print(f"Built 2-segment bent-elbow 8F drafts for {tag}!")


def run_lora_elbow(tag: str, parts: dict, pos_base: str, neg_base: str, title_prefix: str, insert_pos: int):
    v4.wait_comfy_ready()
    loras = [
        ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.78, 0.78),
        ("画风-AKchibi.safetensors", 0.56, 0.56),
        ("画风-pixel-Illustrius.safetensors", 0.85, 0.85),
    ]
    rig_rgba, hyb_rgba = {"walk": [], "run": []}, {"walk": [], "run": []}
    rig_sheets, hyb_sheets = {}, {}
    timings = {"walk": 0.0, "run": 0.0}

    for act, act_tag in [
        ("walk", "walking, natural wide arm swing, softly bent elbows, stride, side view"),
        ("run", "running, sprinting, leaning forward, dynamic wide arm pump, bent elbows with forearms raised upward, dynamic stride"),
    ]:
        s_rig = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        s_hyb = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        for i in range(8):
            rig_im = Image.open(WORK / f"rig_{tag}_{act}_{i}.png").convert("RGB")
            in_name = il.comfy_upload_image(rig_im, f"elbow_{tag}_{act}_{i}.png")
            wf = il.build_img2img_workflow(
                input_name=in_name,
                ckpt="JANKUTrainedChenkinNoobai_v777.safetensors",
                loras=loras,
                positive=f"{pos_base}, {act_tag}",
                negative=neg_base,
                seed=626201,
                steps=24,
                cfg=5.5,
                denoise=0.31,
                sampler="euler",
                scheduler="normal",
            )
            out_im, el = il.comfy_run_prompt(wf)
            out_im.save(WORK / f"out_{tag}_{act}_{i}.png")
            timings[act] = round(timings[act] + el, 1)
            print(f"  [{tag}_elbow {act} F{i+1}/8] {el}s")

            rig_ck = il.chroma_key_hd(rig_im)
            out_ck = il.chroma_key_hd(out_im)
            rig_rgba[act].append(rig_ck)

            # Hybrid: protect crisp KEE/head/ears/headphones/eyes from rig + LoRA healed bent elbows, limbs & tail!
            r_arr = np.array(rig_ck).astype(np.float32)
            o_arr = np.array(out_ck).astype(np.float32)
            ys = np.where(r_arr[:, :, 3] > 0)[0]
            y_top, y_bot = int(ys.min()), int(ys.max())
            # Keep head blend slightly ABOVE the raised forward forearm fist during sprint!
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

        sp_r = WORK / f"{tag}_elbow_rig_2x4_{act}.png"
        sp_h = WORK / f"{tag}_elbow_hyb_2x4_{act}.png"
        s_rig.save(sp_r)
        s_hyb.save(sp_h)
        rig_sheets[act], hyb_sheets[act] = sp_r, sp_h

    p_w = f"Positive: {pos_base}, walking, wide arm swing, bent elbows\nNegative: {neg_base}"
    p_r = f"Positive: {pos_base}, running, wide arm pump, forearms bent upward\nNegative: {neg_base}"

    v4.save_compare_entry(
        hyb_rgba, hyb_sheets, 512,
        entry_id=f"{tag}_elbow_hybrid_512",
        entry_name=f"{title_prefix} · 屈肘大摆臂精修版 · 8帧 512×512（最新）",
        entry_params=f"二段式屈肘骨骼（大摆臂+前臂上弯）+ JankuNoob/Frostleaf/AKchibi/pixel-IL(d=0.31) · 512×512",
        prompt_walk=p_w, prompt_run=p_r,
        time_walk=timings["walk"], time_run=timings["run"],
        insert_pos=insert_pos,
    )
    v4.save_compare_entry(
        rig_rgba, rig_sheets, 512,
        entry_id=f"{tag}_elbow_rig_512",
        entry_name=f"{title_prefix} · 屈肘大摆臂骨骼基底 · 8帧 512×512",
        entry_params=f"二段式屈肘骨骼绑定（大摆臂+前臂上弯）零闪烁对照 · 512×512",
        prompt_walk=p_w, prompt_run=p_r,
        time_walk=0.5, time_run=0.5,
        insert_pos=insert_pos + 1,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--drafts-only", action="store_true")
    args = ap.parse_args()

    p2 = enrich_parts_with_elbow(v4.build_v4_2_parts(), fill_rgb=(210, 56, 48))
    p6 = enrich_parts_with_elbow(v4.build_v4_6_parts(), fill_rgb=(248, 224, 212))
    # Keep chin blend safely clear of the raised running forearm!
    p2["chin_ratio"] = 0.39
    p6["chin_ratio"] = 0.425

    build_drafts("v4_2", p2)
    build_drafts("v4_6", p6)

    if args.drafts_only:
        return

    # Place right at the VERY FRONT (#02, #03, #04, #05 right beside #01 Baseline!), keeping ALL older cards!
    run_lora_elbow("v4_2", p2, v4.POS_V4_2, v4.NEG_V4_2, "V4-2 红黑外套高肩版", insert_pos=1)
    run_lora_elbow("v4_6", p6, v4.POS_V4_6, v4.NEG_V4_6, "V4-6 无袖背心版", insert_pos=3)
    print("ALL V4-2 & V4-6 bent-elbow wide-swing 8F suites exported at top!")


if __name__ == "__main__":
    main()
