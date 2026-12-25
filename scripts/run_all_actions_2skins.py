import argparse
import json
import math
import shutil
import sys
import time
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_il_lora_8f as il
import run_v4_2_and_v4_6_8f as v4
import run_v4_unified_8f as uni

PROJ = v4.PROJ
WORK = PROJ / "assets_raw" / "actions_2skins"
WORK.mkdir(parents=True, exist_ok=True)
PUB_ROOT = PROJ / "public" / "compare" / "actions_v1"
PUB_ROOT.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# Crisp Pixel-Art Weapon Props (aligned to hand-grip pivot!)
# ---------------------------------------------------------------------------
def make_axe_prop() -> tuple[Image.Image, tuple[int, int]]:
    """Frostleaf's black-and-steel tactical survival axe (handle vertical, blade facing right, grip near bottom)."""
    W, H = 180, 260
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    hx = 68
    # Dark tactical wrapped shaft
    dr.rectangle([hx - 10, 42, hx + 10, 236], fill=(56, 46, 52, 255), outline=(18, 14, 22, 255), width=4)
    # Grip wrap bands + crimson tactical accent near bottom
    for y in range(165, 222, 14):
        dr.rectangle([hx - 11, y, hx + 11, y + 6], fill=(32, 26, 34, 255))
    dr.rectangle([hx - 10, 222, hx + 10, 234], fill=(190, 42, 46, 255), outline=(18, 14, 22, 255), width=3)
    # Upper collar & tactical spike
    dr.polygon([(hx - 14, 48), (hx, 14), (hx + 14, 48)], fill=(158, 166, 178, 255), outline=(18, 14, 22, 255))
    dr.line([(hx - 14, 48), (hx, 14), (hx + 14, 48)], fill=(18, 14, 22, 255), width=4)
    # Heavy angular steel axe head facing RIGHT (+x)
    head_poly = [
        (hx + 8, 52),
        (hx + 84, 34),
        (hx + 102, 72),
        (hx + 98, 120),
        (hx + 74, 148),
        (hx + 8, 118),
    ]
    dr.polygon(head_poly, fill=(138, 146, 158, 255), outline=(18, 14, 22, 255))
    # Bright honed blade edge
    edge_poly = [
        (hx + 72, 38),
        (hx + 86, 34),
        (hx + 102, 72),
        (hx + 98, 120),
        (hx + 74, 148),
        (hx + 64, 134),
        (hx + 84, 112),
        (hx + 86, 74),
    ]
    dr.polygon(edge_poly, fill=(224, 232, 240, 255))
    # Dark tactical inner housing + red stripe accent
    dr.polygon([(hx + 8, 62), (hx + 54, 58), (hx + 50, 114), (hx + 8, 110)], fill=(38, 34, 44, 255))
    dr.rectangle([hx + 18, 78, hx + 44, 88], fill=(208, 44, 48, 255))
    # Back counter-pick on left side
    back_poly = [(hx - 8, 64), (hx - 48, 76), (hx - 34, 98), (hx - 8, 98)]
    dr.polygon(back_poly, fill=(46, 42, 52, 255))
    # Bold dark pixel outline around blade
    dr.line(head_poly + [head_poly[0]], fill=(18, 14, 22, 255), width=5)
    dr.line(back_poly + [back_poly[0]], fill=(18, 14, 22, 255), width=4)
    return im, (hx, 188)  # Grip pivot near lower handle


def make_pistol_prop() -> tuple[Image.Image, tuple[int, int]]:
    """Crisp dark-gunmetal tactical pistol pointing RIGHT (+x), pivot at handle grip."""
    W, H = 136, 92
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Grip (angled slightly back-left)
    grip = [(28, 42), (54, 42), (44, 82), (20, 80)]
    dr.polygon(grip, fill=(36, 34, 42, 255))
    dr.line(grip + [grip[0]], fill=(16, 14, 20, 255), width=4)
    # Trigger guard
    dr.rectangle([48, 42, 68, 58], outline=(24, 22, 28, 255), width=4)
    # Slide & barrel pointing RIGHT
    dr.rectangle([22, 18, 122, 42], fill=(64, 68, 78, 255), outline=(16, 14, 20, 255), width=4)
    # Top metallic highlight & red tactical sight dot
    dr.rectangle([26, 22, 118, 28], fill=(124, 132, 146, 255))
    dr.rectangle([30, 14, 38, 19], fill=(210, 44, 48, 255))
    dr.rectangle([112, 14, 118, 19], fill=(210, 44, 48, 255))
    # Under-rail
    dr.rectangle([62, 42, 114, 48], fill=(40, 42, 50, 255), outline=(16, 14, 20, 255), width=3)
    return im, (36, 56)


def make_mp5_prop() -> tuple[Image.Image, tuple[int, int]]:
    """Crisp dark tactical MP5 SMG pointing RIGHT (+x), pivot at rear grip."""
    W, H = 228, 116
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Collapsible stock (left)
    dr.rectangle([8, 30, 56, 52], fill=(38, 38, 46, 255), outline=(16, 14, 20, 255), width=4)
    dr.rectangle([8, 26, 20, 62], fill=(28, 28, 36, 255), outline=(16, 14, 20, 255), width=4)
    # Pistol grip
    grip = [(56, 56), (78, 56), (70, 96), (48, 94)]
    dr.polygon(grip, fill=(36, 36, 44, 255))
    dr.line(grip + [grip[0]], fill=(16, 14, 20, 255), width=4)
    # Curved magazine (signature MP5 silhouette!)
    mag = [(114, 58), (134, 58), (144, 108), (124, 110)]
    dr.polygon(mag, fill=(44, 46, 54, 255))
    dr.line(mag + [mag[0]], fill=(16, 14, 20, 255), width=4)
    # Main upper receiver + handguard
    dr.rectangle([48, 24, 182, 58], fill=(56, 60, 70, 255), outline=(16, 14, 20, 255), width=4)
    dr.rectangle([54, 28, 176, 36], fill=(116, 124, 138, 255))
    # Red dot optic on top rail
    dr.rectangle([84, 10, 120, 24], fill=(38, 40, 48, 255), outline=(16, 14, 20, 255), width=4)
    dr.rectangle([96, 14, 108, 20], fill=(214, 44, 48, 255))
    # Barrel + suppressor/flash hider
    dr.rectangle([182, 32, 222, 46], fill=(42, 44, 52, 255), outline=(16, 14, 20, 255), width=4)
    dr.rectangle([136, 40, 178, 54], fill=(32, 34, 42, 255))
    return im, (66, 68)


WEAPONS = {
    "axe": make_axe_prop(),
    "pistol": make_pistol_prop(),
    "mp5": make_mp5_prop(),
}


# ---------------------------------------------------------------------------
# Action Pose Definitions (using exact same unified 2-seg arms & legs!)
# ---------------------------------------------------------------------------
# Note on angles:
#   0 = straight down
#   +90 = horizontal pointing RIGHT (+x)
#   +135 = pointing UP-RIGHT
#   -90 = horizontal pointing LEFT (-x)
#   weapon_deg = PIL CCW rotation of weapon (axe vertical->0=+up, -90=pointing right; pistol/mp5 horizontal right->0=right, +15=recoil up!)

IDLE_4 = [
    {"lift": 0, "lean_deg": -1, "r_thigh": 6, "r_shin": 2, "l_thigh": -8, "l_shin": -4,
     "r_uarm": -4, "r_farm": 6, "l_uarm": 6, "l_farm": 14, "tail_deg": 0, "head_bob": 0},
    {"lift": 0, "lean_deg": -2, "r_thigh": 8, "r_shin": 1, "l_thigh": -9, "l_shin": -5,
     "r_uarm": -6, "r_farm": 8, "l_uarm": 8, "l_farm": 16, "tail_deg": -5, "head_bob": 4},
    {"lift": 0, "lean_deg": -1, "r_thigh": 6, "r_shin": 2, "l_thigh": -8, "l_shin": -4,
     "r_uarm": -3, "r_farm": 7, "l_uarm": 5, "l_farm": 13, "tail_deg": 3, "head_bob": 2},
    {"lift": 0, "lean_deg": 0,  "r_thigh": 5, "r_shin": 2, "l_thigh": -7, "l_shin": -4,
     "r_uarm": -2, "r_farm": 5, "l_uarm": 4, "l_farm": 12, "tail_deg": 6, "head_bob": -2},
]

JUMP_4 = [
    # F1: Crouch anticipation / takeoff push
    {"lift": 0,  "lean_deg": -12, "r_thigh": 34, "r_shin": -18, "l_thigh": 14, "l_shin": -32,
     "r_uarm": -36, "r_farm": -12, "l_uarm": 28, "l_farm": 68, "tail_deg": -12},
    # F2: Rising upward (knee tucked up high, arms lifting)
    {"lift": 42, "lean_deg": -8,  "r_thigh": 62, "r_shin": -16, "l_thigh": -16, "l_shin": -44,
     "r_uarm": 38, "r_farm": 98, "l_uarm": -28, "l_farm": -12, "tail_deg": -28},
    # F3: Apex hang (both knees tucked, tail floating up)
    {"lift": 54, "lean_deg": -6,  "r_thigh": 48, "r_shin": -36, "l_thigh": 12, "l_shin": -56,
     "r_uarm": 22, "r_farm": 74, "l_uarm": -38, "l_farm": -22, "tail_deg": -16},
    # F4: Falling descent (legs reaching down to land, arms raised slightly for balance, tail streaming up)
    {"lift": 24, "lean_deg": -4,  "r_thigh": 28, "r_shin": 12, "l_thigh": -22, "l_shin": -36,
     "r_uarm": -44, "r_farm": -24, "l_uarm": 32, "l_farm": 76, "tail_deg": 24},
]

AXE_6 = [
    # F1: Wind-up pull back (axe swung behind shoulder, face 100% clear!)
    {"lift": 0, "lean_deg": 6,   "r_thigh": 24, "r_shin": 12, "l_thigh": -24, "l_shin": -18,
     "r_uarm": -78, "r_farm": -116, "l_uarm": 24, "l_farm": 66, "tail_deg": 14,
     "weapon": "axe", "weapon_deg": 52, "weapon_scale": 1.18, "weapon_fwd": 18, "arm_behind_head": True},
    # F2: High overhead anticipation (arm & axe raised high ABOVE-BEHIND head, face 100% clear!)
    {"lift": 6, "lean_deg": 9,   "r_thigh": 18, "r_shin": 8,  "l_thigh": -26, "l_shin": -24,
     "r_uarm": -128, "r_farm": -156, "l_uarm": 40, "l_farm": 96, "tail_deg": 20,
     "weapon": "axe", "weapon_deg": 16, "weapon_scale": 1.24, "weapon_fwd": 24, "arm_behind_head": True},
    # F3: Explosive downward cleave! (leaning forward hard, big axe slashing forward!)
    {"lift": 4, "lean_deg": -18, "r_thigh": 44, "r_shin": 16, "l_thigh": -38, "l_shin": -42,
     "r_uarm": 78, "r_farm": 96, "l_uarm": -48, "l_farm": -36, "tail_deg": -26,
     "weapon": "axe", "weapon_deg": -72, "weapon_scale": 1.28, "weapon_fwd": 26},
    # F4: Impact follow-through (axe sweeping low-forward with power!)
    {"lift": 0, "lean_deg": -20, "r_thigh": 42, "r_shin": 14, "l_thigh": -40, "l_shin": -46,
     "r_uarm": 46, "r_farm": 56, "l_uarm": -56, "l_farm": -42, "tail_deg": -22,
     "weapon": "axe", "weapon_deg": -118, "weapon_scale": 1.24, "weapon_fwd": 24},
    # F5: Low recovery pause
    {"lift": 0, "lean_deg": -12, "r_thigh": 30, "r_shin": 10, "l_thigh": -28, "l_shin": -30,
     "r_uarm": 28, "r_farm": 42, "l_uarm": -30, "l_farm": -18, "tail_deg": -10,
     "weapon": "axe", "weapon_deg": -104, "weapon_scale": 1.18, "weapon_fwd": 20},
    # F6: Return toward ready stance
    {"lift": 0, "lean_deg": -4,  "r_thigh": 14, "r_shin": 6,  "l_thigh": -14, "l_shin": -10,
     "r_uarm": 14, "r_farm": 46, "l_uarm": -10, "l_farm": 6, "tail_deg": -2,
     "weapon": "axe", "weapon_deg": -62, "weapon_scale": 1.16, "weapon_fwd": 18},
]

AIM_PISTOL_4 = [
    # F1: Steady tactical pistol aim
    {"lift": 0, "lean_deg": -6, "r_thigh": 20, "r_shin": 8, "l_thigh": -20, "l_shin": -14,
     "r_uarm": 78, "r_farm": 90, "l_uarm": 72, "l_farm": 92, "tail_deg": -4,
     "weapon": "pistol", "weapon_deg": 0, "weapon_scale": 1.04, "weapon_fwd": 26},
    # F2: Breathing settle (slight dip)
    {"lift": 0, "lean_deg": -7, "r_thigh": 22, "r_shin": 7, "l_thigh": -21, "l_shin": -15,
     "r_uarm": 76, "r_farm": 88, "l_uarm": 70, "l_farm": 90, "tail_deg": -8,
     "weapon": "pistol", "weapon_deg": -1, "weapon_scale": 1.04, "weapon_fwd": 26},
    # F3: Fire recoil kick! (wrist/pistol kicks up +14 deg, slight lean back)
    {"lift": 0, "lean_deg": -2, "r_thigh": 18, "r_shin": 8, "l_thigh": -22, "l_shin": -16,
     "r_uarm": 84, "r_farm": 106, "l_uarm": 78, "l_farm": 106, "tail_deg": 4,
     "weapon": "pistol", "weapon_deg": 14, "weapon_scale": 1.04, "weapon_fwd": 26},
    # F4: Re-acquire target
    {"lift": 0, "lean_deg": -5, "r_thigh": 20, "r_shin": 8, "l_thigh": -20, "l_shin": -14,
     "r_uarm": 80, "r_farm": 94, "l_uarm": 74, "l_farm": 95, "tail_deg": -2,
     "weapon": "pistol", "weapon_deg": 3, "weapon_scale": 1.04, "weapon_fwd": 26},
]

AIM_MP5_4 = [
    # F1: Two-handed shouldered MP5 steady aim
    {"lift": 0, "lean_deg": -9, "r_thigh": 24, "r_shin": 10, "l_thigh": -22, "l_shin": -18,
     "r_uarm": 44, "r_farm": 92, "l_uarm": 66, "l_farm": 102, "tail_deg": -6,
     "weapon": "mp5", "weapon_deg": 0, "weapon_scale": 1.02, "weapon_fwd": 26},
    # F2: Breathing settle
    {"lift": 0, "lean_deg": -10, "r_thigh": 26, "r_shin": 9, "l_thigh": -23, "l_shin": -19,
     "r_uarm": 42, "r_farm": 90, "l_uarm": 64, "l_farm": 100, "tail_deg": -10,
     "weapon": "mp5", "weapon_deg": -1, "weapon_scale": 1.02, "weapon_fwd": 26},
    # F3: Burst recoil kick!
    {"lift": 0, "lean_deg": -6, "r_thigh": 22, "r_shin": 10, "l_thigh": -24, "l_shin": -20,
     "r_uarm": 48, "r_farm": 100, "l_uarm": 70, "l_farm": 110, "tail_deg": 2,
     "weapon": "mp5", "weapon_deg": 8, "weapon_scale": 1.02, "weapon_fwd": 26},
    # F4: Recoil settle
    {"lift": 0, "lean_deg": -8, "r_thigh": 24, "r_shin": 10, "l_thigh": -22, "l_shin": -18,
     "r_uarm": 45, "r_farm": 94, "l_uarm": 67, "l_farm": 104, "tail_deg": -4,
     "weapon": "mp5", "weapon_deg": 2, "weapon_scale": 1.02, "weapon_fwd": 26},
]

# Aim-Walk 8 frames: Exact 8-frame alternating walk legs + steady tactical aiming upper body!
AIM_WALK_PISTOL_8 = [
    {
        "lift": w["lift"], "lean_deg": w["lean_deg"] - 2,
        "r_thigh": w["r_thigh"], "r_shin": w["r_shin"], "l_thigh": w["l_thigh"], "l_shin": w["l_shin"],
        "r_uarm": 78, "r_farm": 90 + (1 if i % 2 == 0 else -1),
        "l_uarm": 72, "l_farm": 92 + (1 if i % 2 == 0 else -1),
        "tail_deg": w["tail_deg"],
        "weapon": "pistol", "weapon_deg": 0, "weapon_scale": 1.04, "weapon_fwd": 26,
    }
    for i, w in enumerate(uni.WALK_8_FIXED)
]

AIM_WALK_MP5_8 = [
    {
        "lift": w["lift"], "lean_deg": w["lean_deg"] - 4,
        "r_thigh": w["r_thigh"], "r_shin": w["r_shin"], "l_thigh": w["l_thigh"], "l_shin": w["l_shin"],
        "r_uarm": 44, "r_farm": 92 + (1 if i % 2 == 0 else -1),
        "l_uarm": 66, "l_farm": 102 + (1 if i % 2 == 0 else -1),
        "tail_deg": w["tail_deg"],
        "weapon": "mp5", "weapon_deg": 0, "weapon_scale": 1.02, "weapon_fwd": 26,
    }
    for i, w in enumerate(uni.WALK_8_FIXED)
]

ACTIONS = {
    "idle": {
        "label": "IDLE · 待机",
        "poses": IDLE_4,
        "fps": 5,
        "prompt": "standing idle, breathing gently, relaxed arms at side, calm side profile",
    },
    "jump": {
        "label": "JUMP · 跳跃/滞空",
        "poses": JUMP_4,
        "fps": 6,
        "prompt": "jumping in midair, dynamic leap pose, knees tucked, flowing hair and fluffy tail",
    },
    "axe": {
        "label": "AXE · 战术斧近战",
        "poses": AXE_6,
        "fps": 11,
        "prompt": "melee attack, swinging black and steel tactical survival axe with power, dynamic combat pose",
        "allow_weapon": True,
    },
    "aim_pistol": {
        "label": "AIM PISTOL · 手枪瞄准射击",
        "poses": AIM_PISTOL_4,
        "fps": 7,
        "prompt": "aiming dark tactical pistol forward, steady two-hand tactical stance, combat ready",
        "allow_weapon": True,
    },
    "aim_mp5": {
        "label": "AIM MP5 · 冲锋枪瞄准射击",
        "poses": AIM_MP5_4,
        "fps": 7,
        "prompt": "aiming dark tactical MP5 submachine gun forward with both hands, tactical shooting stance",
        "allow_weapon": True,
    },
    "aim_walk_pistol": {
        "label": "AIM WALK PISTOL · 持手枪移动",
        "poses": AIM_WALK_PISTOL_8,
        "fps": 9,
        "prompt": "walking forward while aiming dark tactical pistol steadily, alternating legs stride",
        "allow_weapon": True,
    },
    "aim_walk_mp5": {
        "label": "AIM WALK MP5 · 持冲锋枪移动",
        "poses": AIM_WALK_MP5_8,
        "fps": 9,
        "prompt": "walking forward while aiming dark tactical MP5 submachine gun steadily, alternating legs stride",
        "allow_weapon": True,
    },
}


def render_action_frame(parts: dict, size: int, ground_y: int, pose: dict) -> Image.Image:
    scale = parts["scale"]
    offs = parts["offsets"]
    frame = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    hip_x = size * 0.49  # Slightly left-of-center so forward-aimed MP5 / axe swings have generous right headroom!
    lean_deg = pose["lean_deg"]
    thigh_len = parts["thigh"][2] * scale
    shin_len = parts["shin"][2] * scale
    uarm_img, uarm_piv, uarm_len_raw = parts["arm_2seg"]["uarm"]
    farm_img, farm_piv = parts["arm_2seg"]["farm"]
    uarm_len = uarm_len_raw * scale
    # Hand distance from elbow along forearm
    farm_len = max(40.0, (farm_img.height - farm_piv[1] - 18) * scale)
    skirt_img, skirt_piv = parts["skirt_cover"]
    knee_img, knee_piv = parts["knee_cover"]

    def paste_smooth(part, pivot_local, target_pos, angle_deg, bright=1.0, extra_scale=1.0):
        p = part
        if bright != 1.0:
            rgb = ImageEnhance.Brightness(p.convert("RGB")).enhance(bright)
            a = p.getchannel("A")
            p = rgb.convert("RGBA")
            p.putalpha(a)
        sc = scale * extra_scale
        nw = max(1, int(round(p.width * sc)))
        nh = max(1, int(round(p.height * sc)))
        p = p.resize((nw, nh), Image.LANCZOS)
        px, py = pivot_local[0] * sc, pivot_local[1] * sc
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
    hip_y = raw_hip_y + (ground_y - pose["lift"] * (size / 512.0) - lowest) + pose.get("head_bob", 0)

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
        paste_smooth(knee_img, knee_piv, knee, 0.5 * (a_thigh + a_shin), bright)

    def hand_pos_of(sh_pos, a_uarm, a_farm):
        r1 = math.radians(a_uarm)
        ex = sh_pos[0] + math.sin(r1) * uarm_len
        ey = sh_pos[1] + math.cos(r1) * uarm_len
        r2 = math.radians(a_farm)
        return (ex, ey), (ex + math.sin(r2) * farm_len, ey + math.cos(r2) * farm_len)

    def draw_arm_2seg(sh_pos, a_uarm, a_farm, bright):
        elbow, _ = hand_pos_of(sh_pos, a_uarm, a_farm)
        paste_smooth(farm_img, farm_piv, elbow, a_farm, bright)
        paste_smooth(uarm_img, uarm_piv, sh_pos, a_uarm, bright)

    # Layer order (back to front):
    paste_smooth(parts["tail"][0], parts["tail"][1], tail_anchor, pose["tail_deg"], 1.0)
    draw_arm_2seg(sh_far, pose["l_uarm"], pose["l_farm"], 0.76)
    draw_leg_covered((hip_x + 14 * scale, hip_y), pose["l_thigh"], pose["l_shin"], 0.74)
    draw_leg_covered((hip_x - 10 * scale, hip_y), pose["r_thigh"], pose["r_shin"], 1.0)
    paste_smooth(parts["torso"][0], parts["torso"][1], (hip_x, hip_y), lean_deg, 1.0)
    paste_smooth(skirt_img, skirt_piv, skirt_pos, lean_deg * 0.5, 1.0)

    # For overhead/back axe wind-up (arm_behind_head=True), draw weapon & arm cleanly BEHIND head so face stays 100% clear!
    w_key = pose.get("weapon")
    _, near_hand_raw = hand_pos_of(sh_near, pose["r_uarm"], pose["r_farm"])
    fwd = pose.get("weapon_fwd", 0) * scale
    r_f = math.radians(pose["r_farm"])
    near_hand = (near_hand_raw[0] + math.sin(r_f) * fwd, near_hand_raw[1] + math.cos(r_f) * fwd)

    if pose.get("arm_behind_head"):
        if w_key:
            w_img, w_piv = WEAPONS[w_key]
            paste_smooth(w_img, w_piv, near_hand, pose["weapon_deg"], 1.0, extra_scale=pose.get("weapon_scale", 1.0))
        draw_arm_2seg(sh_near, pose["r_uarm"], pose["r_farm"], 1.0)
        paste_smooth(parts["head"][0], parts["head"][1], neck, lean_deg * 0.22, 1.0)
    else:
        paste_smooth(parts["head"][0], parts["head"][1], neck, lean_deg * 0.22, 1.0)
        if w_key:
            w_img, w_piv = WEAPONS[w_key]
            paste_smooth(w_img, w_piv, near_hand, pose["weapon_deg"], 1.0, extra_scale=pose.get("weapon_scale", 1.0))
        draw_arm_2seg(sh_near, pose["r_uarm"], pose["r_farm"], 1.0)

    return frame


def make_neg_for_action(base_neg: str, allow_weapon: bool) -> str:
    if not allow_weapon:
        return base_neg
    # Strip weapon-banning tokens when the character is holding axe/pistol/MP5!
    toks = [t.strip() for t in base_neg.split(",")]
    ban = {"weapon", "axe", "gun", "sword", "unarmed", "empty hands"}
    return ", ".join(t for t in toks if t.lower() not in ban)


def make_pos_for_action(base_pos: str, act_prompt: str, allow_weapon: bool) -> str:
    if allow_weapon:
        toks = [t.strip() for t in base_pos.split(",")]
        toks = [t for t in toks if t.lower() not in {"unarmed", "empty hands"}]
        base_pos = ", ".join(toks)
    return f"{base_pos}, {act_prompt}"


def build_drafts(skins: dict, action_names: list[str]):
    for skin_id, sdata in skins.items():
        parts = sdata["parts"]
        # Create one combined preview contact sheet per skin for fast visual inspection!
        max_f = max(len(ACTIONS[a]["poses"]) for a in action_names)
        sheet_all = Image.new("RGB", (192 * max_f, 192 * len(action_names)), (20, 24, 32))
        for row_i, act in enumerate(action_names):
            poses = ACTIONS[act]["poses"]
            for i, pose in enumerate(poses):
                im_rgba = render_action_frame(parts, 1024, ground_y=926, pose=pose)
                im_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
                im_rgb.paste(im_rgba, (0, 0), im_rgba)
                im_rgb.save(WORK / f"rig_{skin_id}_{act}_{i}.png")
                sheet_all.paste(im_rgb.resize((192, 192), Image.LANCZOS), (i * 192, row_i * 192))
        sheet_all.save(WORK / f"draft_overview_{skin_id}.png")
        print(f"Saved draft overview for skin [{skin_id}] -> {WORK / f'draft_overview_{skin_id}.png'}")


def run_batch(skins: dict, action_names: list[str]):
    v4.wait_comfy_ready()
    loras = [
        ("人物-FrostleafIllustrious Lora  v1.1-4.safetensors", 0.78, 0.78),
        ("画风-AKchibi.safetensors", 0.58, 0.58),
        ("画风-pixel-Illustrius.safetensors", 0.85, 0.85),
    ]
    crop_box = (52, 74, 972, 994)  # 920x920 generous square (captures overhead axe & long MP5 cleanly!)
    out_size = 512

    manifest_path = PUB_ROOT / "actions_manifest.json"
    manifest_js = PUB_ROOT / "actions_manifest.js"
    if manifest_path.exists():
        am = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        am = {
            "generatedAt": "",
            "skins": [
                {"id": "base", "name": "原始皮肤 · 无袖背心 (#04 V4-6)", "desc": "官方常服无袖背心 + 统一大Q头 + 护膝裙摆"},
                {"id": "coat", "name": "外套皮肤 · 红黑外套 (#02 V4-2)", "desc": "官方红黑冬装外套 + 统一大Q头 + 护膝裙摆"},
            ],
            "actions": {},
        }

    # Ensure existing finalized walk & run (8F) from #04 (base) and #02 (coat) are linked in actions_manifest!
    for act_k, label, fps_v in [("walk", "WALK · 行走 (8F)", 10), ("run", "RUN · 奔跑 (8F)", 12)]:
        if act_k not in am["actions"]:
            am["actions"][act_k] = {"label": label, "fps": fps_v, "frames": {"base": [], "coat": []}}
        for skin_id, src_folder in [("base", "v4_6_uni_hybrid_512"), ("coat", "v4_2_uni_hybrid_512")]:
            dst_dir = PUB_ROOT / skin_id / act_k
            dst_dir.mkdir(parents=True, exist_ok=True)
            flist = []
            for i in range(8):
                shutil.copyfile(PROJ / "public" / "compare" / src_folder / f"{act_k}_{i}.png", dst_dir / f"{act_k}_{i}.png")
                flist.append(f"actions_v1/{skin_id}/{act_k}/{act_k}_{i}.png")
            am["actions"][act_k]["frames"][skin_id] = flist

    for act in action_names:
        acfg = ACTIONS[act]
        poses = acfg["poses"]
        allow_w = acfg.get("allow_weapon", False)
        if act not in am["actions"]:
            am["actions"][act] = {"label": f"{acfg['label']} ({len(poses)}F)", "fps": acfg["fps"], "frames": {"base": [], "coat": []}}

        for skin_id, sdata in skins.items():
            parts = sdata["parts"]
            pos_str = make_pos_for_action(sdata["pos"], acfg["prompt"], allow_w)
            neg_str = make_neg_for_action(sdata["neg"], allow_w)
            dst_dir = PUB_ROOT / skin_id / act
            dst_dir.mkdir(parents=True, exist_ok=True)

            contact = Image.new("RGBA", (192 * len(poses), 192), (24, 28, 36, 255))
            flist = []
            for i, pose in enumerate(poses):
                rig_path = WORK / f"rig_{skin_id}_{act}_{i}.png"
                if not rig_path.exists():
                    im_rgba = render_action_frame(parts, 1024, ground_y=926, pose=pose)
                    im_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
                    im_rgb.paste(im_rgba, (0, 0), im_rgba)
                    im_rgb.save(rig_path)
                rig_im = Image.open(rig_path).convert("RGB")
                in_name = il.comfy_upload_image(rig_im, f"act_{skin_id}_{act}_{i}.png")

                # Slightly gentler denoise (0.28) on weapon actions so gun/axe silhouettes stay razor-crisp!
                den = 0.28 if allow_w else 0.30
                wf = il.build_img2img_workflow(
                    input_name=in_name,
                    ckpt="JANKUTrainedChenkinNoobai_v777.safetensors",
                    loras=loras,
                    positive=pos_str,
                    negative=neg_str,
                    seed=717101,
                    steps=24,
                    cfg=5.5,
                    denoise=den,
                    sampler="euler",
                    scheduler="normal",
                )
                out_im, el = il.comfy_run_prompt(wf)
                out_im.save(WORK / f"out_{skin_id}_{act}_{i}.png")
                print(f"  [{skin_id} | {act} F{i+1}/{len(poses)}] {el}s")

                rig_ck = il.chroma_key_hd(rig_im)
                out_ck = il.chroma_key_hd(out_im)

                # Hybrid head protection (for axe F2 overhead swing, skip high-head overwrite above beanie so axe blade stays intact!)
                r_arr = np.array(rig_ck).astype(np.float32)
                o_arr = np.array(out_ck).astype(np.float32)
                ys = np.where(r_arr[:, :, 3] > 0)[0]
                y_top, y_bot = int(ys.min()), int(ys.max())
                # Keep head protection strictly over head band [head_top..chin_y]
                chin_y = y_top + int((y_bot - y_top) * (0.39 if act == "axe" and i == 1 else parts["chin_ratio"]))
                yy = np.arange(1024, dtype=np.float32)[:, None]
                w_head = np.clip((chin_y + 10.0 - yy) / 22.0, 0.0, 1.0)
                if act == "axe" and i == 1:
                    # Don't overwrite the axe blade raised above the head on F2
                    w_head = w_head * np.clip((yy - (y_top + 95.0)) / 20.0, 0.0, 1.0)
                m = w_head[:, :, None]
                hyb = r_arr * m + o_arr * (1.0 - m)
                hyb[:, :, 3] = np.where(hyb[:, :, 3] >= 128, 255, 0)
                hyb_im = Image.fromarray(np.clip(np.round(hyb), 0, 255).astype(np.uint8), "RGBA")

                sub = hyb_im.crop(crop_box)
                rgb = sub.convert("RGB").resize((out_size, out_size), Image.LANCZOS)
                a = sub.getchannel("A").resize((out_size, out_size), Image.BILINEAR)
                a_arr = np.where(np.array(a) >= 128, 255, 0).astype(np.uint8)
                final_im = rgb.convert("RGBA")
                final_im.putalpha(Image.fromarray(a_arr, "L"))

                fname = f"{act}_{i}.png"
                final_im.save(dst_dir / fname)
                flist.append(f"actions_v1/{skin_id}/{act}/{fname}")
                contact.alpha_composite(final_im.resize((192, 192), Image.LANCZOS), (i * 192, 0))

            contact.convert("RGB").save(WORK / f"contact_{skin_id}_{act}.png")
            am["actions"][act]["frames"][skin_id] = flist

        # Persist manifest after every completed action so progress is always live!
        am["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
        txt = json.dumps(am, ensure_ascii=False, indent=2)
        manifest_path.write_text(txt, encoding="utf-8")
        manifest_js.write_text("window.__ACTIONS_MANIFEST__ = " + txt + ";\n", encoding="utf-8")
        print(f"==> Saved action [{act}] for both skins to actions_manifest.json/.js!")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--drafts-only", action="store_true")
    ap.add_argument("--actions", nargs="+", default=list(ACTIONS.keys()))
    args = ap.parse_args()

    p2, p6 = uni.build_unified_parts()
    skins = {
        "base": {"parts": p6, "pos": v4.POS_V4_6, "neg": v4.NEG_V4_6},  # #04 Sleeveless = Base Skin!
        "coat": {"parts": p2, "pos": v4.POS_V4_2, "neg": v4.NEG_V4_2},  # #02 Red-Black Jacket = Alt Skin!
    }

    build_drafts(skins, args.actions)
    if args.drafts_only:
        return
    run_batch(skins, args.actions)


if __name__ == "__main__":
    main()
