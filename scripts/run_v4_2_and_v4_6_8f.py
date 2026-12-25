import argparse
import json
import math
import shutil
import sys
import time
import urllib.request
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_il_lora_8f as il

PROJ = il.PROJ
SRC_DIR = PROJ / "assets_raw" / "master_v4_candidates"
WORK = PROJ / "assets_raw" / "v4_2_6_8f"
WORK.mkdir(parents=True, exist_ok=True)
MANIFEST_PATH = PROJ / "public" / "compare" / "manifest.json"
MANIFEST_JS_PATH = PROJ / "public" / "compare" / "manifest.js"


def wait_comfy_ready(timeout_sec: int = 45):
    t0 = time.time()
    while time.time() - t0 < timeout_sec:
        try:
            urllib.request.urlopen(f"{il.COMFY}/system_stats", timeout=2).read()
            return
        except Exception:
            time.sleep(0.5)
    raise RuntimeError("ComfyUI :8269 not ready!")


def draw_pixel_kee_on_beanie(im_rgba: Image.Image, center_xy: tuple[int, int], angle_deg: float, scale_px: int = 7) -> Image.Image:
    """
    After horizontally mirroring a left-facing Frostleaf sprite to face right, restore
    crisp forward-reading pixel 'KEE' lettering slanted neatly along her black beanie band.
    """
    glyphs = {
        "K": [
            "1001",
            "1010",
            "1100",
            "1010",
            "1001",
        ],
        "E": [
            "1111",
            "1000",
            "1110",
            "1000",
            "1111",
        ],
    }
    text = "KEE"
    gw, gh = 4, 5
    gap = 1
    total_w = len(text) * gw + (len(text) - 1) * gap
    pad = 2
    bmp = Image.new("RGBA", ((total_w + pad * 2) * scale_px, (gh + pad * 2) * scale_px), (0, 0, 0, 0))
    dr = ImageDraw.Draw(bmp)
    # Dark beanie backing strip so the old mirrored text underneath is 100% cleanly covered
    dr.rectangle([0, 0, bmp.width - 1, bmp.height - 1], fill=(54, 44, 58, 255))
    ox = pad * scale_px
    oy = pad * scale_px
    for idx, ch in enumerate(text):
        g = glyphs[ch]
        for r, row in enumerate(g):
            for c, val in enumerate(row):
                if val == "1":
                    x0 = ox + (idx * (gw + gap) + c) * scale_px
                    y0 = oy + r * scale_px
                    dr.rectangle([x0, y0, x0 + scale_px - 1, y0 + scale_px - 1], fill=(244, 244, 248, 255))

    rot = bmp.rotate(angle_deg, resample=Image.NEAREST, expand=True)
    out = im_rgba.copy()
    cx, cy = center_xy
    out.alpha_composite(rot, (cx - rot.width // 2, cy - rot.height // 2))
    return out


def warm_tail_rosy_grey(tail_rgba: Image.Image) -> Image.Image:
    """Subtly warm cool blue-white/black tail shading into Frostleaf's authentic '白偏红灰' warm rosy-ash gradient."""
    arr = np.array(tail_rgba).copy()
    alpha = arr[:, :, 3] > 0
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)
    luma = 0.299 * r + 0.587 * g + 0.114 * b

    # Keep outer 2px ink outline dark warm-charcoal
    fg = alpha.astype(np.uint8)
    pad = np.pad(fg, 1)
    er1 = (pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]).astype(np.uint8)
    pad2 = np.pad(er1, 1)
    er2 = (pad2[:-2, 1:-1] & pad2[2:, 1:-1] & pad2[1:-1, :-2] & pad2[1:-1, 2:]).astype(bool)
    is_outline = alpha & (~er2) & (luma < 52.0)

    interior = alpha & (~is_outline)
    # Map luma cleanly to warm rosy-grey/off-white ramp: shadow=(138, 122, 126), mid=(202, 188, 192), hi=(242, 234, 236)
    t = np.clip((luma[interior] - 24.0) / 225.0, 0.0, 1.0)
    t_s = np.power(t, 0.72)
    out_r = np.where(t_s < 0.5, 138 + (202 - 138) * (t_s * 2.0), 202 + (242 - 202) * ((t_s - 0.5) * 2.0))
    out_g = np.where(t_s < 0.5, 122 + (188 - 122) * (t_s * 2.0), 188 + (234 - 188) * ((t_s - 0.5) * 2.0))
    out_b = np.where(t_s < 0.5, 126 + (192 - 126) * (t_s * 2.0), 192 + (236 - 192) * ((t_s - 0.5) * 2.0))

    arr[interior, 0] = np.clip(np.round(out_r), 0, 255).astype(np.uint8)
    arr[interior, 1] = np.clip(np.round(out_g), 0, 255).astype(np.uint8)
    arr[interior, 2] = np.clip(np.round(out_b), 0, 255).astype(np.uint8)
    arr[is_outline, 0] = 40
    arr[is_outline, 1] = 32
    arr[is_outline, 2] = 36
    return Image.fromarray(arr, "RGBA")


def extract_mirrored_clean(code: str, peel_white_halo: bool, shadow_fn) -> Image.Image:
    im = Image.open(SRC_DIR / f"{code}.png").convert("RGB").transpose(Image.FLIP_LEFT_RIGHT)
    arr = np.array(im)
    H, W = arr.shape[:2]
    bg_col = arr[10, 10].astype(np.int16)

    diff = np.abs(arr.astype(np.int16) - bg_col).max(axis=2)
    is_bg = diff < 34
    bg = np.zeros((H, W), dtype=bool)
    q = deque()
    for sx, sy in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)]:
        if is_bg[sy, sx]:
            bg[sy, sx] = True
            q.append((sx, sy))
    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < W and 0 <= ny < H and not bg[ny, nx] and is_bg[ny, nx]:
                bg[ny, nx] = True
                q.append((nx, ny))

    fg = ~bg
    yy, xx = np.mgrid[0:H, 0:W]
    fg[shadow_fn(xx, yy, arr)] = False

    # Keep main connected component centered near torso
    vis = np.zeros((H, W), dtype=bool)
    cy, cx = 480, 540
    while not fg[cy, cx]:
        cx -= 1
    q = deque([(cx, cy)])
    vis[cy, cx] = True
    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < W and 0 <= ny < H and not vis[ny, nx] and fg[ny, nx]:
                vis[ny, nx] = True
                q.append((nx, ny))

    if peel_white_halo:
        luma = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
        for _ in range(4):
            pad = np.pad((~vis).astype(np.uint8), 1, constant_values=1)
            touches = (pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]).astype(bool)
            halo = vis & touches & (
                (luma > 228)
                | ((arr[:, :, 1].astype(int) > arr[:, :, 0].astype(int) + 18) & (arr[:, :, 1].astype(int) > arr[:, :, 2].astype(int) + 18))
            )
            if not halo.any():
                break
            vis[halo] = False

    rgba = np.zeros((H, W, 4), dtype=np.uint8)
    rgba[:, :, :3] = arr
    rgba[vis, 3] = 255
    out = Image.fromarray(rgba, "RGBA")
    out.save(WORK / f"{code}_clean_mirrored.png")
    return out


def crop_part(rgba: Image.Image, box: tuple[int, int, int, int], mask_fn=None) -> Image.Image:
    x0, y0, x1, y1 = box
    part = rgba.crop(box).copy()
    if mask_fn is not None:
        arr = np.array(part)
        h, w = arr.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        keep = mask_fn(xx + x0, yy + y0, arr)
        arr[~keep, 3] = 0
        part = Image.fromarray(arr, "RGBA")
    return part


def build_v4_2_parts() -> dict:
    # V4-2 mirrored right: strip flat black ground shadow at y >= 908 outside boots [486..600]
    rgba = extract_mirrored_clean(
        "V4-2",
        peel_white_halo=False,
        shadow_fn=lambda xx, yy, a: (yy >= 912) | ((yy >= 904) & ((xx < 484) | (xx > 602))),
    )
    # Restore forward-reading slanted 'KEE' on beanie! (mirrored text was around x=538, y=248, angled +40deg)
    rgba = draw_pixel_kee_on_beanie(rgba, center_xy=(536, 246), angle_deg=38, scale_px=6)
    rgba.save(WORK / "V4-2_clean_mirrored_kee.png")

    head = crop_part(
        rgba,
        (350, 134, 654, 540),
        lambda gx, gy, a: (gy <= 426) | ((gx <= 538) & (gy <= 534)) | ((gx >= 578) & (gy <= 462)),
    )
    head_pivot = (536 - 350, 424 - 134)

    tail_raw = crop_part(
        rgba,
        (284, 626, 488, 858),
        lambda gx, gy, a: (gx <= 478) & ~((gx > 416) & (gy < 658)),
    )
    tail = warm_tail_rosy_grey(tail_raw)
    tail_pivot = (464 - 284, 658 - 626)

    torso_raw = crop_part(
        rgba,
        (398, 412, 624, 728),
        lambda gx, gy, a: (
            ~((gx < 462) & (gy > 654))  # exclude tail
            & ~((gx >= 482) & (gx <= 564) & (gy >= 502) & (gy <= 676))  # exclude near sleeve + hand
        ),
    )
    patch = Image.new("RGBA", torso_raw.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(patch)
    # Dark charcoal jacket lining behind near red sleeve
    dr.rounded_rectangle([84, 92, 174, 266], radius=16, fill=(38, 30, 40, 255), outline=(20, 16, 24, 255), width=4)
    dr.rectangle([88, 252, 174, 268], fill=(198, 52, 48, 255))
    torso = Image.alpha_composite(patch, torso_raw)
    torso_pivot = (542 - 398, 704 - 412)

    arm = crop_part(
        rgba,
        (480, 496, 568, 680),
        lambda gx, gy, a: (gx >= 482) & (gx <= 564),
    )
    arm_pivot = (522 - 480, 514 - 496)

    thigh_raw = crop_part(
        rgba,
        (492, 704, 586, 822),
        lambda gx, gy, a: (gx >= 496) & (gx <= 582) & (gy >= 716),
    )
    th_cap = Image.new("RGBA", thigh_raw.size, (0, 0, 0, 0))
    dr_t = ImageDraw.Draw(th_cap)
    dr_t.rounded_rectangle([12, 2, 78, 36], radius=14, fill=(84, 48, 60, 255), outline=(22, 16, 24, 255), width=4)
    thigh = Image.alpha_composite(th_cap, thigh_raw)
    thigh_pivot = (538 - 492, 714 - 704)
    thigh_len = 86.0

    shin = crop_part(
        rgba,
        (482, 786, 602, 916),
        lambda gx, gy, a: (gx >= 486),
    )
    shin_pivot = (538 - 482, 800 - 786)
    shin_len = 112.0

    return {
        "head": (head, head_pivot),
        "tail": (tail, tail_pivot),
        "torso": (torso, torso_pivot),
        "arm": (arm, arm_pivot),
        "thigh": (thigh, thigh_pivot, thigh_len),
        "shin": (shin, shin_pivot, shin_len),
        # Raised shoulder attachment (20px higher than original slumped sleeve!)
        "offsets": {
            "sh_far": (42, -214),
            "sh_near": (-24, -214),
            "neck": (-6, -280),
            "tail": (-62, -44),
        },
        "scale": 1.04,
        "chin_ratio": 0.415,
    }


def build_v4_6_parts() -> dict:
    # V4-6 mirrored right: strip teal-green ground grass below y >= 884 outside boots & green grass pixels
    rgba = extract_mirrored_clean(
        "V4-6",
        peel_white_halo=True,
        shadow_fn=lambda xx, yy, a: (
            (yy >= 902)
            | ((yy >= 868) & ((a[:, :, 1].astype(int) > a[:, :, 0].astype(int) + 16) & (a[:, :, 1].astype(int) > a[:, :, 2].astype(int) + 6)))
            | ((yy >= 878) & ((xx < 492) | (xx > 612)))
        ),
    )
    # Restore crisp forward-reading slanted 'KEE' on V4-6 beanie! (mirrored text around x=562, y=276, angle +36deg)
    rgba = draw_pixel_kee_on_beanie(rgba, center_xy=(560, 274), angle_deg=36, scale_px=6)
    rgba.save(WORK / "V4-6_clean_mirrored_kee.png")

    head = crop_part(
        rgba,
        (336, 116, 724, 578),
        lambda gx, gy, a: (gy <= 466) | ((gx <= 534) & (gy <= 574)) | ((gx >= 626) & (gy <= 550)),
    )
    head_pivot = (574 - 336, 464 - 116)

    tail_raw = crop_part(
        rgba,
        (232, 598, 502, 846),
        lambda gx, gy, a: (gx <= 494) & ~((gx > 466) & (gy < 616)),
    )
    tail = warm_tail_rosy_grey(tail_raw)
    tail_pivot = (486 - 232, 636 - 598)

    torso_raw = crop_part(
        rgba,
        (468, 444, 642, 696),
        lambda gx, gy, a: ~((gx >= 496) & (gx <= 556) & (gy >= 474) & (gy <= 686)),
    )
    patch = Image.new("RGBA", torso_raw.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(patch)
    # Back-fill grey sleeveless tank top & black red-hem mini skirt cleanly behind the swinging bare arm!
    dr.rounded_rectangle([28, 34, 116, 178], radius=14, fill=(172, 166, 170, 255), outline=(28, 22, 28, 255), width=4)
    dr.rectangle([28, 174, 116, 232], fill=(38, 30, 38, 255))
    dr.rectangle([28, 222, 116, 234], fill=(198, 50, 48, 255))
    torso = Image.alpha_composite(patch, torso_raw)
    torso_pivot = (554 - 468, 672 - 444)

    arm = crop_part(
        rgba,
        (494, 472, 560, 692),
        lambda gx, gy, a: (gx >= 496) & (gx <= 556),
    )
    arm_pivot = (526 - 494, 496 - 472)

    thigh_raw = crop_part(
        rgba,
        (498, 668, 608, 804),
        lambda gx, gy, a: (gx >= 502) & (gx <= 604) & (gy >= 682),
    )
    th_cap = Image.new("RGBA", thigh_raw.size, (0, 0, 0, 0))
    dr_t = ImageDraw.Draw(th_cap)
    dr_t.rounded_rectangle([14, 2, 94, 42], radius=16, fill=(84, 48, 60, 255), outline=(24, 18, 24, 255), width=4)
    thigh = Image.alpha_composite(th_cap, thigh_raw)
    thigh_pivot = (554 - 498, 678 - 668)
    thigh_len = 94.0

    shin = crop_part(
        rgba,
        (492, 760, 616, 902),
        lambda gx, gy, a: (gx >= 494),
    )
    shin_pivot = (554 - 492, 774 - 760)
    shin_len = 122.0

    return {
        "head": (head, head_pivot),
        "tail": (tail, tail_pivot),
        "torso": (torso, torso_pivot),
        "arm": (arm, arm_pivot),
        "thigh": (thigh, thigh_pivot, thigh_len),
        "shin": (shin, shin_pivot, shin_len),
        "offsets": {
            "sh_far": (36, -182),
            "sh_near": (-28, -182),
            "neck": (20, -208),
            "tail": (-58, -34),
        },
        "scale": 1.02,
        "chin_ratio": 0.455,
    }


WALK_8 = [
    {"lift": 0,  "lean_deg": -4, "r_thigh":  36, "r_shin":  24, "l_thigh": -30, "l_shin": -44, "r_arm": -28, "l_arm":  30, "tail_deg":   0},
    {"lift": 0,  "lean_deg": -5, "r_thigh":  16, "r_shin":   4, "l_thigh": -16, "l_shin": -56, "r_arm": -18, "l_arm":  20, "tail_deg":  -6},
    {"lift": 0,  "lean_deg": -3, "r_thigh":  -4, "r_shin":  -6, "l_thigh":  24, "l_shin": -18, "r_arm":   4, "l_arm":  -4, "tail_deg":   4},
    {"lift": 5,  "lean_deg": -2, "r_thigh": -22, "r_shin": -32, "l_thigh":  42, "l_shin":   8, "r_arm":  24, "l_arm": -22, "tail_deg":  10},
    # Exact mirror half 2 (Left leg forward!)
    {"lift": 0,  "lean_deg": -4, "r_thigh": -30, "r_shin": -44, "l_thigh":  36, "l_shin":  24, "r_arm":  30, "l_arm": -28, "tail_deg":   0},
    {"lift": 0,  "lean_deg": -5, "r_thigh": -16, "r_shin": -56, "l_thigh":  16, "l_shin":   4, "r_arm":  20, "l_arm": -18, "tail_deg":  -6},
    {"lift": 0,  "lean_deg": -3, "r_thigh":  24, "r_shin": -18, "l_thigh":  -4, "l_shin":  -6, "r_arm":  -4, "l_arm":   4, "tail_deg":   4},
    {"lift": 5,  "lean_deg": -2, "r_thigh":  42, "r_shin":   8, "l_thigh": -22, "l_shin": -32, "r_arm": -22, "l_arm":  24, "tail_deg":  10},
]

RUN_8 = [
    {"lift": 18, "lean_deg": -15, "r_thigh":  52, "r_shin":  16, "l_thigh": -46, "l_shin": -78, "r_arm": -46, "l_arm":  48, "tail_deg": -20},
    {"lift": 0,  "lean_deg": -13, "r_thigh":  22, "r_shin":  -4, "l_thigh": -22, "l_shin": -84, "r_arm": -24, "l_arm":  28, "tail_deg": -10},
    {"lift": 4,  "lean_deg": -12, "r_thigh": -12, "r_shin": -24, "l_thigh":  30, "l_shin": -42, "r_arm":  14, "l_arm": -12, "tail_deg": -15},
    {"lift": 22, "lean_deg": -17, "r_thigh": -42, "r_shin": -60, "l_thigh":  56, "l_shin":  -4, "r_arm":  44, "l_arm": -40, "tail_deg": -26},
    # Exact mirror half 2 (Left leg lead sprint!)
    {"lift": 18, "lean_deg": -15, "r_thigh": -46, "r_shin": -78, "l_thigh":  52, "l_shin":  16, "r_arm":  48, "l_arm": -46, "tail_deg": -20},
    {"lift": 0,  "lean_deg": -13, "r_thigh": -22, "r_shin": -84, "l_thigh":  22, "l_shin":  -4, "r_arm":  28, "l_arm": -24, "tail_deg": -10},
    {"lift": 4,  "lean_deg": -12, "r_thigh":  30, "r_shin": -42, "l_thigh": -12, "l_shin": -24, "r_arm": -12, "l_arm":  14, "tail_deg": -15},
    {"lift": 22, "lean_deg": -17, "r_thigh":  56, "r_shin":  -4, "l_thigh": -42, "l_shin": -60, "r_arm": -40, "l_arm":  44, "tail_deg": -26},
]


def render_rig_frame(parts: dict, size: int, ground_y: int, pose: dict) -> Image.Image:
    scale = parts["scale"]
    offs = parts["offsets"]
    frame = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    hip_x = size * 0.53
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

    paste_smooth(parts["tail"][0], parts["tail"][1], tail_anchor, pose["tail_deg"], 1.0)
    paste_smooth(parts["arm"][0], parts["arm"][1], sh_far, pose["l_arm"], 0.76)
    draw_leg((hip_x + 14 * scale, hip_y), pose["l_thigh"], pose["l_shin"], 0.74)
    paste_smooth(parts["torso"][0], parts["torso"][1], (hip_x, hip_y), lean_deg, 1.0)
    draw_leg((hip_x - 12 * scale, hip_y), pose["r_thigh"], pose["r_shin"], 1.0)
    paste_smooth(parts["head"][0], parts["head"][1], neck, lean_deg * 0.25, 1.0)
    paste_smooth(parts["arm"][0], parts["arm"][1], sh_near, pose["r_arm"], 1.0)
    return frame


def save_compare_entry(
    rgba_frames: dict[str, list[Image.Image]],
    raw_sheets: dict[str, Path],
    out_size: int,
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
    crop_box = (80, 96, 944, 960)  # Locked 864x864 window across all 16 frames!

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
            "prompt": prompt_walk,
        },
        "run": {
            "status": "ok",
            "timeSec": time_run,
            "nativeSize": out_size,
            "frames": saved["run"],
            "raw": f"{entry_id}/run_raw_2x4.png",
            "prompt": prompt_run,
        },
    }
    models.insert(min(insert_pos, len(models)), entry)
    manifest["models"] = models
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    txt = json.dumps(manifest, ensure_ascii=False, indent=2)
    MANIFEST_PATH.write_text(txt, encoding="utf-8")
    # Also keep manifest.js synced so direct file:// opening works identically!
    MANIFEST_JS_PATH.write_text("window.__COMPARE_MANIFEST__ = " + txt + ";\n", encoding="utf-8")


def build_drafts_for(tag: str, parts: dict):
    for act, poses in [("walk", WALK_8), ("run", RUN_8)]:
        sheet = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        for i, pose in enumerate(poses):
            im_rgba = render_rig_frame(parts, 1024, ground_y=934, pose=pose)
            im_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
            im_rgb.paste(im_rgba, (0, 0), im_rgba)
            im_rgb.save(WORK / f"rig_{tag}_{act}_{i}.png")
            r, c = divmod(i, 4)
            sheet.paste(im_rgb.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))
        sheet.save(WORK / f"rig_{tag}_{act}_2x4.png")
    print(f"Built clean 8F rig drafts for {tag}!")


def run_lora_for(tag: str, parts: dict, pos_base: str, neg_base: str, title_prefix: str, insert_pos: int):
    wait_comfy_ready()
    loras = [
        ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.78, 0.78),
        ("画风-AKchibi.safetensors", 0.56, 0.56),
        ("画风-pixel-Illustrius.safetensors", 0.85, 0.85),
    ]
    rig_rgba, lora_rgba, hyb_rgba = {"walk": [], "run": []}, {"walk": [], "run": []}, {"walk": [], "run": []}
    rig_sheets, hyb_sheets = {}, {}
    timings = {"walk": 0.0, "run": 0.0}

    for act, act_tag in [("walk", "walking, stride, side view"), ("run", "running, sprinting, leaning forward, dynamic stride")]:
        s_rig = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        s_hyb = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        for i in range(8):
            rig_im = Image.open(WORK / f"rig_{tag}_{act}_{i}.png").convert("RGB")
            in_name = il.comfy_upload_image(rig_im, f"rig_{tag}_{act}_{i}.png")
            wf = il.build_img2img_workflow(
                input_name=in_name,
                ckpt="JANKUTrainedChenkinNoobai_v777.safetensors",
                loras=loras,
                positive=f"{pos_base}, {act_tag}",
                negative=neg_base,
                seed=616101,
                steps=24,
                cfg=5.5,
                denoise=0.30,
                sampler="euler",
                scheduler="normal",
            )
            out_im, el = il.comfy_run_prompt(wf)
            out_im.save(WORK / f"out_{tag}_{act}_{i}.png")
            timings[act] = round(timings[act] + el, 1)
            print(f"  [{tag} {act} F{i+1}/8] {el}s")

            rig_ck = il.chroma_key_hd(rig_im)
            out_ck = il.chroma_key_hd(out_im)
            rig_rgba[act].append(rig_ck)
            lora_rgba[act].append(out_ck)

            # Hybrid: protect crisp KEE/head/ears/headphones/eyes from rig + LoRA healed body/limbs/tail!
            r_arr = np.array(rig_ck).astype(np.float32)
            o_arr = np.array(out_ck).astype(np.float32)
            ys = np.where(r_arr[:, :, 3] > 0)[0]
            y_top, y_bot = int(ys.min()), int(ys.max())
            chin_y = y_top + int((y_bot - y_top) * parts["chin_ratio"])
            yy = np.arange(1024, dtype=np.float32)[:, None]
            w_head = np.clip((chin_y + 12.0 - yy) / 24.0, 0.0, 1.0)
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

        sp_r = WORK / f"{tag}_rig_2x4_{act}.png"
        sp_h = WORK / f"{tag}_hyb_2x4_{act}.png"
        s_rig.save(sp_r)
        s_hyb.save(sp_h)
        rig_sheets[act], hyb_sheets[act] = sp_r, sp_h

    p_w = f"Positive: {pos_base}, walking\nNegative: {neg_base}"
    p_r = f"Positive: {pos_base}, running, leaning forward\nNegative: {neg_base}"

    save_compare_entry(
        hyb_rgba, hyb_sheets, 512,
        entry_id=f"{tag}_hybrid_512",
        entry_name=f"{title_prefix}融合精修版 · 8帧 512×512（高肩长腿 + 完美KEE + 白偏红灰尾）",
        entry_params=f"基于 {tag.upper()} 镜像修字主图 · 8帧 512×512 · JankuNoob + Frostleaf + AKchibi(0.56) + pixel-IL(d=0.30)",
        prompt_walk=p_w, prompt_run=p_r,
        time_walk=timings["walk"], time_run=timings["run"],
        insert_pos=insert_pos,
    )
    save_compare_entry(
        rig_rgba, rig_sheets, 512,
        entry_id=f"{tag}_rig_512",
        entry_name=f"{title_prefix}骨骼基底 · 8帧 512×512（零闪烁对照）",
        entry_params=f"基于 {tag.upper()} 镜像修字主图直接 2D 骨骼绑定 · 8帧 512×512",
        prompt_walk=p_w, prompt_run=p_r,
        time_walk=0.5, time_run=0.5,
        insert_pos=insert_pos + 1,
    )


POS_V4_2 = (
    "masterpiece, best quality, newest, pixel, pixel art, pixelart, sprite, crisp dark outline, flat cel shading, "
    "frostleaf_(arknights), 1girl, solo, chibi, 2.8 heads tall, well-proportioned longer legs, full body, "
    "side view, facing right, sleek dark grey black pointed fox ears, slanted black beanie with white KEE text, "
    "red and black round headphones with fox emblem, silver white medium short straight hair, blunt bangs, "
    "sharp diamond red eyes, calm exposed face, black neck collar choker, "
    "open red-sleeved black winter jacket worn higher on shoulders with black double arm straps, grey inner tank top, "
    "black mini skirt, continuous dark reddish black tights, black star-shaped knee guards, "
    "all-black buckled combat boots, fluffy pale off-white warm rosy grey fox tail, unarmed, empty hands, "
    "simple background, flat solid bright green background, #00FF00"
)
NEG_V4_2 = (
    "worst quality, low quality, blurry, smooth gradient, 3d, realistic, photo, noisy, fragmented pixels, "
    "backpack, bag, satchel, crossbody bag, weapon, axe, gun, sword, mouth mask, face mask, black mask, "
    "white ear fluff, bright red inner ears, exclamation mark, red boot sole, bare thighs, thigh gap, "
    "black and white tail, bright red tail tip, ground shadow, drop shadow, watermark, multiple views, 2girls"
)

POS_V4_6 = (
    "masterpiece, best quality, newest, pixel, pixel art, pixelart, sprite, crisp dark outline, flat cel shading, "
    "frostleaf_(arknights), 1girl, solo, chibi, 2.8 heads tall, well-proportioned longer legs, full body, "
    "side view, facing right, sleek dark grey black pointed fox ears, slanted black beanie with white KEE text, "
    "red and black round headphones with fox emblem, silver white medium short straight hair, blunt bangs, "
    "sharp diamond red eyes, calm exposed face, black neck collar choker, "
    "sleeveless grey tank top, bare slender arms at natural shoulder height, no jacket, no sleeves, "
    "black red-trimmed mini skirt, continuous dark reddish black tights, black star-shaped knee guards, "
    "all-black buckled combat boots, fluffy pale off-white warm rosy grey fox tail, unarmed, empty hands, "
    "simple background, flat solid bright green background, #00FF00"
)
NEG_V4_6 = NEG_V4_2 + ", jacket, coat, hoodie, red sleeves, long sleeves"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--drafts-only", action="store_true")
    args = ap.parse_args()

    p2 = build_v4_2_parts()
    p6 = build_v4_6_parts()
    build_drafts_for("v4_2", p2)
    build_drafts_for("v4_6", p6)

    if args.drafts_only:
        return

    run_lora_for("v4_2", p2, POS_V4_2, NEG_V4_2, "V4-2 红黑外套高肩版", insert_pos=1)
    run_lora_for("v4_6", p6, POS_V4_6, NEG_V4_6, "V4-6 无袖背心版", insert_pos=3)
    print("ALL V4-2 & V4-6 8-frame suites exported cleanly!")


if __name__ == "__main__":
    main()
