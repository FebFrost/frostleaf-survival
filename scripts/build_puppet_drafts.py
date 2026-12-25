import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
WORK = PROJ / "assets_raw" / "moss_chibi_8f"
MASTER_PATH = WORK / "chibi_master_final.png"


def extract_clean_rgba(path: Path) -> Image.Image:
    img = Image.open(path).convert("RGBA")
    arr = np.array(img)
    r, g, b = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int)
    green_bg = (g > 140) & (g > np.maximum(r, b) * 1.35)
    arr[green_bg, 3] = 0
    # Slight fringe cleanup on 1px bright green edges
    fringe = (g > 110) & (g > r + 40) & (g > b + 40) & (arr[:, :, 3] > 0)
    arr[fringe, 3] = 0
    return Image.fromarray(arr, "RGBA")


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


def paste_rotated(
    canvas: Image.Image,
    part: Image.Image,
    pivot_local: tuple[float, float],
    target_pos: tuple[float, float],
    angle_deg: float,
    scale: float = 1.0,
    brightness: float = 1.0,
):
    """Rotate `part` around `pivot_local` by `angle_deg` (CCW in PIL, so +angle swings bottom RIGHT!), scale, and paste at `target_pos`."""
    p = part
    if brightness != 1.0:
        rgb = p.convert("RGB")
        a = p.getchannel("A")
        rgb = ImageEnhance.Brightness(rgb).enhance(brightness)
        p = rgb.convert("RGBA")
        p.putalpha(a)

    if scale != 1.0:
        nw = max(1, int(round(p.width * scale)))
        nh = max(1, int(round(p.height * scale)))
        p = p.resize((nw, nh), Image.NEAREST)
        px, py = pivot_local[0] * scale, pivot_local[1] * scale
    else:
        px, py = pivot_local

    # Expand canvas around pivot so rotation center is exact
    rad = int(math.ceil(math.hypot(p.width, p.height))) + 4
    tmp = Image.new("RGBA", (rad * 2, rad * 2), (0, 0, 0, 0))
    tmp.paste(p, (int(round(rad - px)), int(round(rad - py))), p)
    rot = tmp.rotate(angle_deg, resample=Image.NEAREST, expand=False)
    tx = int(round(target_pos[0] - rad))
    ty = int(round(target_pos[1] - rad))
    canvas.alpha_composite(rot, (tx, ty))


def build_parts():
    rgba = extract_clean_rgba(MASTER_PATH)

    # 1. Head + Ears + Hair (clean cut along chin/neck)
    head = crop_part(
        rgba,
        (258, 12, 552, 336),
        lambda gx, gy, a: (gy < 320) | ((gy < 334) & (gx > 380) & (gx < 490)),
    )
    head_pivot = (432 - 258, 318 - 12)

    # 2. Tail (fluffy silver-black plume on lower left)
    tail = crop_part(
        rgba,
        (196, 470, 355, 672),
        lambda gx, gy, a: (gx < 332) | ((gx < 350) & (gy > 505) & (gy < 610)),
    )
    tail_pivot = (336 - 196, 518 - 470)

    # 3. Torso + Backpack + Shorts (excluding tail and near arm)
    torso = crop_part(
        rgba,
        (240, 310, 508, 536),
        lambda gx, gy, a: ~(
            # Exclude tail region bottom-left
            ((gx < 330) & (gy > 480))
            # Exclude near red sleeve + hand (we re-attach it cleanly as rotating limb!)
            | ((gx >= 328) & (gx <= 402) & (gy >= 366) & (gy <= 528))
            # Exclude far right hand sticking out
            | ((gx >= 472) & (gy >= 460))
        ),
    )
    torso_pivot = (412 - 240, 505 - 310)  # hip center

    # 4. Near Arm (Red sleeve + hand, clean cutout without jacket sliver)
    arm = crop_part(
        rgba,
        (324, 356, 396, 524),
        lambda gx, gy, a: (gx <= 392) | (gy >= 460),
    )
    arm_pivot = (364 - 324, 374 - 356)

    # 5. Thigh (from near leg, x=350..418, y=514..602)
    thigh = crop_part(
        rgba,
        (350, 514, 418, 602),
        lambda gx, gy, a: (gx >= 352) & (gx <= 414),
    )
    thigh_pivot = (388 - 350, 522 - 514)  # hip joint
    thigh_len = 66.0

    # 6. Shin + Boot (from near leg, excluding far leg edge at x>412 above ankle)
    shin = crop_part(
        rgba,
        (326, 578, 424, 720),
        lambda gx, gy, a: (
            ~((gx < 342) & (gy < 615))
            & ~((gx > 410) & (gy < 668))
        ),
    )
    shin_pivot = (380 - 326, 588 - 578)  # knee joint
    shin_len = 122.0

    return {
        "head": (head, head_pivot),
        "tail": (tail, tail_pivot),
        "torso": (torso, torso_pivot),
        "arm": (arm, arm_pivot),
        "thigh": (thigh, thigh_pivot, thigh_len),
        "shin": (shin, shin_pivot, shin_len),
    }


def render_puppet_frame(parts: dict, cell_w: int, cell_h: int, ground_y: int, scale: float, pose: dict) -> Image.Image:
    frame = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    hip_x = cell_w * 0.52
    lean_deg = pose["lean_deg"]  # negative = lean forward right (CW in PIL!)
    thigh_len = parts["thigh"][2] * scale
    shin_len = parts["shin"][2] * scale

    # Compute foot bottom Y to lock planted foot on ground_y - lift
    def leg_bottom(hip_y, a1, a2):
        r1 = math.radians(a1)
        r2 = math.radians(a2)
        return hip_y + math.cos(r1) * thigh_len + math.cos(r2) * shin_len

    raw_hip_y = ground_y - (thigh_len + shin_len)
    lowest = max(
        leg_bottom(raw_hip_y, pose["r_thigh"], pose["r_shin"]),
        leg_bottom(raw_hip_y, pose["l_thigh"], pose["l_shin"]),
    )
    hip_y = raw_hip_y + (ground_y - pose["lift"] - lowest)

    # Shoulder & Neck offsets from hip, rotated by torso lean
    lean_rad = math.radians(-lean_deg)  # + = lean forward right
    def torso_pt(dx_raw, dy_raw):
        dx = dx_raw * scale
        dy = dy_raw * scale
        rx = dx * math.cos(lean_rad) - dy * math.sin(lean_rad)
        ry = dx * math.sin(lean_rad) + dy * math.cos(lean_rad)
        return (hip_x + rx, hip_y + ry)

    sh_far = torso_pt(42, -126)
    sh_near = torso_pt(-38, -132)
    neck = torso_pt(16, -182)
    tail_anchor = torso_pt(-72, 10)

    def draw_leg(hip_pos, a_thigh, a_shin, bright):
        # PIL rotate(+) is CCW = bottom swings RIGHT (+x)!
        r1 = math.radians(a_thigh)
        knee_x = hip_pos[0] + math.sin(r1) * thigh_len
        knee_y = hip_pos[1] + math.cos(r1) * thigh_len
        paste_rotated(frame, parts["shin"][0], parts["shin"][1], (knee_x, knee_y), a_shin, scale, bright)
        paste_rotated(frame, parts["thigh"][0], parts["thigh"][1], hip_pos, a_thigh, scale, bright)

    # Layer order (back to front):
    # 1. Tail
    paste_rotated(frame, parts["tail"][0], parts["tail"][1], tail_anchor, pose["tail_deg"], scale, 1.0)
    # 2. Far Arm (Left arm, darkened for depth)
    paste_rotated(frame, parts["arm"][0], parts["arm"][1], sh_far, pose["l_arm"], scale, 0.76)
    # 3. Far Leg (Left leg, darkened 0.72 so near/far alternation is 100% unmistakable!)
    draw_leg((hip_x + 12 * scale, hip_y), pose["l_thigh"], pose["l_shin"], 0.72)
    # 4. Torso + Backpack
    paste_rotated(frame, parts["torso"][0], parts["torso"][1], (hip_x, hip_y), lean_deg, scale, 1.0)
    # 5. Near Leg (Right leg, full brightness)
    draw_leg((hip_x - 10 * scale, hip_y), pose["r_thigh"], pose["r_shin"], 1.0)
    # 6. Head (keeps upright gaze with slight nod)
    paste_rotated(frame, parts["head"][0], parts["head"][1], neck, pose.get("head_deg", lean_deg * 0.25), scale, 1.0)
    # 7. Near Arm (Right arm, full brightness)
    paste_rotated(frame, parts["arm"][0], parts["arm"][1], sh_near, pose["r_arm"], scale, 1.0)

    return frame


# Authentic 8-frame Richard Williams Walk Cycle (angle > 0 = forward right, angle < 0 = backward left)
WALK_8 = [
    # Row 1: Right leg leads forward (Contact -> Down -> Passing -> Up)
    {"lift": 0,  "lean_deg": -5, "r_thigh":  38, "r_shin":  26, "l_thigh": -32, "l_shin": -46, "r_arm": -28, "l_arm":  30, "tail_deg":  0},
    {"lift": 0,  "lean_deg": -6, "r_thigh":  16, "r_shin":   4, "l_thigh": -18, "l_shin": -60, "r_arm": -18, "l_arm":  20, "tail_deg": -6},
    {"lift": 0,  "lean_deg": -4, "r_thigh":  -4, "r_shin":  -6, "l_thigh":  26, "l_shin": -20, "r_arm":   4, "l_arm":  -4, "tail_deg":  4},
    {"lift": 5,  "lean_deg": -3, "r_thigh": -24, "r_shin": -34, "l_thigh":  44, "l_shin":  10, "r_arm":  24, "l_arm": -22, "tail_deg": 10},
    # Row 2: EXACT mirror swap — Left leg leads forward (Contact -> Down -> Passing -> Up)
    {"lift": 0,  "lean_deg": -5, "r_thigh": -32, "r_shin": -46, "l_thigh":  38, "l_shin":  26, "r_arm":  30, "l_arm": -28, "tail_deg":  0},
    {"lift": 0,  "lean_deg": -6, "r_thigh": -18, "r_shin": -60, "l_thigh":  16, "l_shin":   4, "r_arm":  20, "l_arm": -18, "tail_deg": -6},
    {"lift": 0,  "lean_deg": -4, "r_thigh":  26, "r_shin": -20, "l_thigh":  -4, "l_shin":  -6, "r_arm":  -4, "l_arm":   4, "tail_deg":  4},
    {"lift": 5,  "lean_deg": -3, "r_thigh":  44, "r_shin":  10, "l_thigh": -24, "l_shin": -34, "r_arm": -22, "l_arm":  24, "tail_deg": 10},
]

# Authentic 8-frame Dynamic Sprint Run Cycle
RUN_8 = [
    # Row 1: Right leg lead sprint
    {"lift": 18, "lean_deg": -17, "r_thigh":  56, "r_shin":  18, "l_thigh": -50, "l_shin": -82, "r_arm": -48, "l_arm":  50, "tail_deg": -22},
    {"lift": 0,  "lean_deg": -15, "r_thigh":  24, "r_shin":  -4, "l_thigh": -24, "l_shin": -88, "r_arm": -24, "l_arm":  28, "tail_deg": -12},
    {"lift": 4,  "lean_deg": -14, "r_thigh": -14, "r_shin": -26, "l_thigh":  32, "l_shin": -44, "r_arm":  14, "l_arm": -12, "tail_deg": -16},
    {"lift": 24, "lean_deg": -19, "r_thigh": -44, "r_shin": -62, "l_thigh":  60, "l_shin":  -4, "r_arm":  46, "l_arm": -42, "tail_deg": -28},
    # Row 2: Exact mirror swap — Left leg lead sprint
    {"lift": 18, "lean_deg": -17, "r_thigh": -50, "r_shin": -82, "l_thigh":  56, "l_shin":  18, "r_arm":  50, "l_arm": -48, "tail_deg": -22},
    {"lift": 0,  "lean_deg": -15, "r_thigh": -24, "r_shin": -88, "l_thigh":  24, "l_shin":  -4, "r_arm":  28, "l_arm": -24, "tail_deg": -12},
    {"lift": 4,  "lean_deg": -14, "r_thigh":  32, "r_shin": -44, "l_thigh": -14, "l_shin": -26, "r_arm": -12, "l_arm":  14, "tail_deg": -16},
    {"lift": 24, "lean_deg": -19, "r_thigh":  60, "r_shin":  -4, "l_thigh": -44, "l_shin": -62, "r_arm": -42, "l_arm":  46, "tail_deg": -28},
]


def build_all():
    parts = build_parts()
    # Build 2x4 = 1280x896 sheets (each cell 320x448) AND also 1x4 Part1/Part2 (1280x640) for flexibility
    for name, poses in [("walk", WALK_8), ("run", RUN_8)]:
        sheet2x4 = Image.new("RGB", (1280, 896), (0, 255, 0))
        for idx, pose in enumerate(poses):
            r, c = divmod(idx, 4)
            cell = render_puppet_frame(parts, 320, 448, ground_y=414, scale=0.52, pose=pose)
            sheet2x4.paste(cell, (c * 320, r * 448), cell)
        sheet2x4.save(WORK / f"puppet_{name}_2x4.png")

        for half in (0, 1):
            sheet1x4 = Image.new("RGB", (1280, 640), (0, 255, 0))
            for i in range(4):
                cell = render_puppet_frame(parts, 320, 640, ground_y=575, scale=0.62, pose=poses[half * 4 + i])
                sheet1x4.paste(cell, (i * 320, 0), cell)
            sheet1x4.save(WORK / f"puppet_{name}_part{half + 1}.png")

    print("Saved 2D skeletal puppet 8-frame drafts!")


if __name__ == "__main__":
    build_all()
