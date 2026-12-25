import math
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
M3_SRC = PROJ / "assets_raw" / "master_v3_candidates" / "M3.png"
WORK = PROJ / "assets_raw" / "m3_8f"
WORK.mkdir(parents=True, exist_ok=True)


def extract_m3_clean_rgba() -> Image.Image:
    """
    Cleanly extract M3 from its lime-green background, removing:
      1) top-right pixel text (disconnected component)
      2) flat pale-grey oval ground shadow under boots
      3) 1-2px white outer sticker halo around the dark silhouette
    """
    im = Image.open(M3_SRC).convert("RGB")
    arr = np.array(im)
    H, W = arr.shape[:2]
    bg_col = arr[10, 10].astype(np.int16)

    # 1. Flood-fill lime background from corners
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
    # 2. Keep ONLY the main character connected component (automatically drops top-right text!)
    vis = np.zeros((H, W), dtype=bool)
    cy, cx = 480, 500
    while not fg[cy, cx]:
        cx += 1
    q = deque([(cx, cy)])
    vis[cy, cx] = True
    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < W and 0 <= ny < H and not vis[ny, nx] and fg[ny, nx]:
                vis[ny, nx] = True
                q.append((nx, ny))

    # 3. Strip the flat pale-grey/white ground oval shadow below y >= 926
    luma = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    yy, xx = np.mgrid[0:H, 0:W]
    shadow_zone = (yy >= 924) & ((xx < 422) | (xx > 555) | (luma > 135))
    vis[shadow_zone] = False
    # Also strip any pale shadow row below y >= 954
    vis[yy >= 954] = False

    # 4. Peel off the 2-3px pure-white outer sticker border touching transparent background
    # (only very bright white/pale-lime border pixels adjacent to transparent space, NEVER interior hair/KEE!)
    for _ in range(4):
        pad = np.pad((~vis).astype(np.uint8), 1, constant_values=1)
        touches_bg = (
            pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
        ).astype(bool)
        is_halo = vis & touches_bg & (
            (luma > 228)
            | ((arr[:, :, 1].astype(int) > arr[:, :, 0].astype(int) + 18) & (arr[:, :, 1].astype(int) > arr[:, :, 2].astype(int) + 18))
        )
        # Protect front white hair fringe (x=545..612, y=310..395) if needed — actually M3 hair has dark pixel outline!
        if not is_halo.any():
            break
        vis[is_halo] = False

    # Re-run largest connected component to ensure zero floating specs
    vis2 = np.zeros((H, W), dtype=bool)
    q = deque([(cx, cy)])
    vis2[cy, cx] = True
    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < W and 0 <= ny < H and not vis2[ny, nx] and vis[ny, nx]:
                vis2[ny, nx] = True
                q.append((nx, ny))

    rgba = np.zeros((H, W, 4), dtype=np.uint8)
    rgba[:, :, :3] = arr
    rgba[vis2, 3] = 255
    out = Image.fromarray(rgba, "RGBA")
    out.save(WORK / "m3_clean_cutout.png")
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


def build_m3_parts() -> dict:
    rgba = extract_m3_clean_rgba()

    # 1. Head + Fox Ears + Slanted KEE Beanie + Red-Black Headphones + Silver Flowing Hair
    # Clean cut right below chin/collar in front (y <= 500 for x > 490) while keeping back flowing hair down to y=566!
    head = crop_part(
        rgba,
        (304, 190, 628, 572),
        lambda gx, gy, a: (gy <= 496) | ((gx <= 494) & (gy <= 566)) | ((gx >= 522) & (gy <= 548)),
    )
    head_pivot = (496 - 304, 486 - 190)

    # 2. Official Warm Rosy-Grey Arctic Fox Tail (cleanly stripped of red jacket edge overlap)
    tail = crop_part(
        rgba,
        (218, 698, 434, 888),
        lambda gx, gy, a: (gx <= 422) & ~((gx > 350) & (gy < 756)) & ~((gx > 416) & (gy > 840)),
    )
    tail_pivot = (412 - 218, 748 - 698)

    # 3. Torso (Open red-edged black hoodie + grey inner tank + exposed shoulder + black skirt)
    # Exclude tail on lower-left and near red sleeve on mid-left; then back-fill dark jacket lining behind near arm!
    torso_raw = crop_part(
        rgba,
        (322, 476, 612, 788),
        lambda gx, gy, a: (
            ~((gx < 418) & (gy > 708))                     # exclude tail
            & ~((gx >= 384) & (gx <= 480) & (gy >= 580) & (gy <= 764))  # exclude near sleeve + hand
        ),
    )
    # Paint dark charcoal jacket lining behind the near-sleeve gap so green NEVER leaks through when arm swings!
    patch = Image.new("RGBA", torso_raw.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(patch)
    # Local coords inside (322, 476)
    dr.rounded_rectangle([62, 108, 168, 280], radius=18, fill=(38, 30, 38, 255), outline=(22, 18, 24, 255), width=5)
    # Red jacket bottom hem continuity across the back-filled gap
    dr.rectangle([66, 266, 168, 282], fill=(195, 52, 48, 255))
    torso = Image.alpha_composite(patch, torso_raw)
    torso_pivot = (484 - 322, 760 - 476)

    # 4. Near Arm (Oversized red sleeve with black double horizontal straps + little hand, zero jacket hem sliver)
    arm = crop_part(
        rgba,
        (380, 578, 486, 766),
        lambda gx, gy, a: (gx >= 384) & (gx <= 482) & ~((gx > 466) & (gy > 736)) & ~((gx < 444) & (gy > 738)),
    )
    arm_pivot = (434 - 380, 598 - 578)

    # 5. Thigh (Continuous dark reddish-black tights + dark star knee pad, zero red hem sliver at top!)
    thigh_raw = crop_part(
        rgba,
        (430, 760, 514, 858),
        lambda gx, gy, a: (gx >= 434) & (gx <= 510) & (gy >= 776),
    )
    # Fill top hip cap (under skirt) with authentic reddish-black tights color so hip rotation never shows a gap!
    th_cap = Image.new("RGBA", thigh_raw.size, (0, 0, 0, 0))
    dr_t = ImageDraw.Draw(th_cap)
    dr_t.rounded_rectangle([12, 2, 74, 34], radius=14, fill=(78, 45, 58, 255), outline=(24, 18, 24, 255), width=4)
    thigh = Image.alpha_composite(th_cap, thigh_raw)
    thigh_pivot = (472 - 430, 770 - 760)
    thigh_len = 70.0

    # 6. Shin + All-Black Buckled Combat Boot (near leg x=414..524, excluding far boot toe sticking right at x>518)
    shin = crop_part(
        rgba,
        (414, 822, 530, 954),
        lambda gx, gy, a: (gx >= 416) & ~((gx > 514) & (gy < 918)),
    )
    shin_pivot = (472 - 414, 834 - 822)
    shin_len = 112.0

    # Save debug part sheet so we can visually inspect every single cutout!
    dbg = Image.new("RGBA", (1024, 512), (24, 28, 36, 255))
    dbg.alpha_composite(head.resize((220, 260), Image.LANCZOS), (10, 10))
    dbg.alpha_composite(torso.resize((220, 240), Image.LANCZOS), (250, 10))
    dbg.alpha_composite(arm, (500, 20))
    dbg.alpha_composite(tail, (630, 20))
    dbg.alpha_composite(thigh, (500, 260))
    dbg.alpha_composite(shin, (620, 260))
    dbg.convert("RGB").save(WORK / "debug_m3_parts.png")

    return {
        "head": (head, head_pivot),
        "tail": (tail, tail_pivot),
        "torso": (torso, torso_pivot),
        "arm": (arm, arm_pivot),
        "thigh": (thigh, thigh_pivot, thigh_len),
        "shin": (shin, shin_pivot, shin_len),
    }


# Authentic 8-frame Richard Williams Walk & Run cycles tailored to M3's 2.6-head chibi proportion!
WALK_8 = [
    {"lift": 0,  "lean_deg": -4, "r_thigh":  36, "r_shin":  24, "l_thigh": -30, "l_shin": -44, "r_arm": -26, "l_arm":  28, "tail_deg":   0},
    {"lift": 0,  "lean_deg": -5, "r_thigh":  16, "r_shin":   4, "l_thigh": -16, "l_shin": -56, "r_arm": -16, "l_arm":  18, "tail_deg":  -6},
    {"lift": 0,  "lean_deg": -3, "r_thigh":  -4, "r_shin":  -6, "l_thigh":  24, "l_shin": -18, "r_arm":   4, "l_arm":  -4, "tail_deg":   4},
    {"lift": 5,  "lean_deg": -2, "r_thigh": -22, "r_shin": -32, "l_thigh":  42, "l_shin":   8, "r_arm":  22, "l_arm": -20, "tail_deg":  10},
    # Exact mirror half 2 (Left leg leads forward!)
    {"lift": 0,  "lean_deg": -4, "r_thigh": -30, "r_shin": -44, "l_thigh":  36, "l_shin":  24, "r_arm":  28, "l_arm": -26, "tail_deg":   0},
    {"lift": 0,  "lean_deg": -5, "r_thigh": -16, "r_shin": -56, "l_thigh":  16, "l_shin":   4, "r_arm":  18, "l_arm": -16, "tail_deg":  -6},
    {"lift": 0,  "lean_deg": -3, "r_thigh":  24, "r_shin": -18, "l_thigh":  -4, "l_shin":  -6, "r_arm":  -4, "l_arm":   4, "tail_deg":   4},
    {"lift": 5,  "lean_deg": -2, "r_thigh":  42, "r_shin":   8, "l_thigh": -22, "l_shin": -32, "r_arm": -20, "l_arm":  22, "tail_deg":  10},
]

RUN_8 = [
    {"lift": 18, "lean_deg": -15, "r_thigh":  52, "r_shin":  16, "l_thigh": -46, "l_shin": -78, "r_arm": -44, "l_arm":  46, "tail_deg": -20},
    {"lift": 0,  "lean_deg": -13, "r_thigh":  22, "r_shin":  -4, "l_thigh": -22, "l_shin": -84, "r_arm": -22, "l_arm":  26, "tail_deg": -10},
    {"lift": 4,  "lean_deg": -12, "r_thigh": -12, "r_shin": -24, "l_thigh":  30, "l_shin": -42, "r_arm":  12, "l_arm": -10, "tail_deg": -15},
    {"lift": 22, "lean_deg": -17, "r_thigh": -42, "r_shin": -60, "l_thigh":  56, "l_shin":  -4, "r_arm":  42, "l_arm": -38, "tail_deg": -26},
    # Exact mirror half 2 (Left leg lead sprint!)
    {"lift": 18, "lean_deg": -15, "r_thigh": -46, "r_shin": -78, "l_thigh":  52, "l_shin":  16, "r_arm":  46, "l_arm": -44, "tail_deg": -20},
    {"lift": 0,  "lean_deg": -13, "r_thigh": -22, "r_shin": -84, "l_thigh":  22, "l_shin":  -4, "r_arm":  26, "l_arm": -22, "tail_deg": -10},
    {"lift": 4,  "lean_deg": -12, "r_thigh":  30, "r_shin": -42, "l_thigh": -12, "l_shin": -24, "r_arm": -10, "l_arm":  12, "tail_deg": -15},
    {"lift": 22, "lean_deg": -17, "r_thigh":  56, "r_shin":  -4, "l_thigh": -42, "l_shin": -60, "r_arm": -38, "l_arm":  42, "tail_deg": -26},
]


def render_m3_rig_frame(parts: dict, size: int, ground_y: int, scale: float, pose: dict) -> Image.Image:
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
    def torso_pt(dx_raw, dy_raw):
        dx, dy = dx_raw * scale, dy_raw * scale
        return (
            hip_x + dx * math.cos(lean_rad) - dy * math.sin(lean_rad),
            hip_y + dx * math.sin(lean_rad) + dy * math.cos(lean_rad),
        )

    # Offsets directly from M3.png native coords relative to torso hip (484, 760)
    sh_far = torso_pt(52, -162)
    sh_near = torso_pt(-50, -162)
    neck = torso_pt(12, -274)
    tail_anchor = torso_pt(-70, -18)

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


def build_rig_drafts():
    parts = build_m3_parts()
    for act, poses in [("walk", WALK_8), ("run", RUN_8)]:
        sheet = Image.new("RGB", (256 * 4, 256 * 2), (0, 255, 0))
        for i, pose in enumerate(poses):
            im_rgba = render_m3_rig_frame(parts, 1024, ground_y=934, scale=1.08, pose=pose)
            im_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
            im_rgb.paste(im_rgba, (0, 0), im_rgba)
            im_rgb.save(WORK / f"rig_m3_{act}_{i}.png")
            r, c = divmod(i, 4)
            sheet.paste(im_rgb.resize((256, 256), Image.LANCZOS), (c * 256, r * 256))
        sheet.save(WORK / f"m3_rig_{act}_2x4.png")
    print("Built M3 clean cutout, parts debug, and 8-frame walk/run rig drafts!")


if __name__ == "__main__":
    build_rig_drafts()
