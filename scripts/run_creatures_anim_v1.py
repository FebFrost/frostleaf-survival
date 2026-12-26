import argparse
import json
import math
import shutil
import sys
import time
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_il_lora_8f as il
import run_v4_2_and_v4_6_8f as v4

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
SRC_BASE = PROJ / "public" / "compare" / "creatures_v1"
WORK = PROJ / "assets_raw" / "creatures_anim_v1"
WORK.mkdir(parents=True, exist_ok=True)
PUB_PREV = PROJ / "public" / "compare" / "creatures_anim_v1"
PUB_PREV.mkdir(parents=True, exist_ok=True)
DST_GAME = PROJ / "public" / "assets" / "enemies_v2"

CKPT = "JANKUTrainedChenkinNoobai_v777.safetensors"
LORAS = [
    ("画风-AKchibi.safetensors", 0.68, 0.68),
    ("画风-pixel-Illustrius.safetensors", 0.85, 0.85),
]

OUT_GAME_SIZE = 256
FOOT_Y_256 = 242


# ---------------------------------------------------------------------------
# Base Sprite Auto-Cleaning (H2 mirror + shadow strip, R3 hood holes, S4 green spill)
# ---------------------------------------------------------------------------
def clean_hound_h2(im: Image.Image) -> Image.Image:
    """Mirror H2 to face RIGHT (+x) and strip baked floor shadow + isolated ground ice specks!"""
    im = im.convert("RGBA").transpose(Image.FLIP_LEFT_RIGHT)
    arr = np.array(im).copy()
    h, w, _ = arr.shape

    # 1. Remove ground ice puddle/shadow below paw soles (y > 446)
    arr[448:, :, 3] = 0

    # 2. Remove dark greenish ground shadow mat sitting strictly between paws (y=414..448)
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    a = arr[:, :, 3]
    yy = np.arange(h)[:, None]
    # Dark teal-green shadow puddle pixels right on ground plane
    shadow_mask = (yy >= 416) & (a > 0) & (r < 58) & (g < 88) & (b < 88) & ((g - r) >= 6)
    arr[shadow_mask, 3] = 0
    # Isolated bright cyan/white ice chips sitting on the ground line (y >= 430)
    # Remove via connected-component filter: keep ONLY main body component (largest CC)!
    vis = np.zeros((h, w), dtype=np.bool_)
    mask = arr[:, :, 3] > 24
    best_cc = []
    for y0 in range(h):
        xs = np.where(mask[y0] & (~vis[y0]))[0]
        for x0 in xs:
            if vis[y0, x0]:
                continue
            q = deque([(y0, int(x0))])
            vis[y0, x0] = True
            cc = []
            while q:
                cy, cx = q.popleft()
                cc.append((cy, cx))
                for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not vis[ny, nx]:
                        vis[ny, nx] = True
                        q.append((ny, nx))
            if len(cc) > len(best_cc):
                best_cc = cc
    keep = np.zeros((h, w), dtype=np.bool_)
    for cy, cx in best_cc:
        keep[cy, cx] = True
    # Also keep tiny glowing cyan eye sparks strictly above y < 290
    keep = keep | (mask & (yy < 290))
    arr[~keep, 3] = 0

    # Re-anchor bottom of paws cleanly to y = 474 so scale matches all other sprites
    ys, xs = np.where(arr[:, :, 3] > 24)
    y0, y1 = int(ys.min()), int(ys.max())
    x0, x1 = int(xs.min()), int(xs.max())
    crop = Image.fromarray(arr, "RGBA").crop((x0, y0, x1 + 1, y1 + 1))
    # Target quadruped height ~275px on 512 canvas (matches ~63% of Frostleaf's 437px standing height!)
    sc = min(275.0 / max(1, crop.height), 410.0 / max(1, crop.width))
    nw, nh = int(round(crop.width * sc)), int(round(crop.height * sc))
    res = crop.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    out.alpha_composite(res, ((512 - nw) // 2, 474 - nh))
    return out


def clean_raider_r3(im: Image.Image) -> Image.Image:
    """Fill the 2 tiny enclosed chroma-key holes inside R3's upper charcoal hood."""
    im = im.convert("RGBA")
    arr = np.array(im).copy()
    h, w, _ = arr.shape
    # Flood-fill exterior transparent region from canvas border
    trans = arr[:, :, 3] < 128
    ext = np.zeros((h, w), dtype=np.bool_)
    q = deque()
    for x in range(w):
        if trans[0, x]:
            ext[0, x] = True
            q.append((0, x))
        if trans[h - 1, x]:
            ext[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if trans[y, 0]:
            ext[y, 0] = True
            q.append((y, 0))
        if trans[y, w - 1]:
            ext[y, w - 1] = True
            q.append((y, w - 1))
    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and trans[ny, nx] and not ext[ny, nx]:
                ext[ny, nx] = True
                q.append((ny, nx))
    # Any enclosed transparent hole in the upper hood zone (y < 210) -> fill with charcoal hood color!
    yy = np.arange(h)[:, None]
    holes = trans & (~ext) & (yy < 210)
    arr[holes] = [80, 86, 90, 255]
    return Image.fromarray(arr, "RGBA")


def clean_survivor_s4(im: Image.Image) -> Image.Image:
    """Neutralize the tiny green chroma-spill smudge on S4's brown winter coat sleeve."""
    im = im.convert("RGBA")
    arr = np.array(im).copy()
    sub = arr[252:320, 190:246]
    r = sub[:, :, 0].astype(np.float32)
    g = sub[:, :, 1].astype(np.float32)
    b = sub[:, :, 2].astype(np.float32)
    a = sub[:, :, 3]
    spill = (a > 128) & (g > r * 0.88) & (r > 50) & (r < 140)
    sub[spill, 0] = 104
    sub[spill, 1] = 76
    sub[spill, 2] = 60
    arr[252:320, 190:246] = sub
    return Image.fromarray(arr, "RGBA")


def crop_part(im: Image.Image, box: tuple[int, int, int, int], pivot_global: tuple[float, float]) -> tuple[Image.Image, tuple[float, float]]:
    x0, y0, x1, y1 = box
    part = im.crop((x0, y0, x1, y1)).copy()
    return part, (pivot_global[0] - x0, pivot_global[1] - y0)


def fill_torso_armpit(torso: Image.Image, local_rect: tuple[int, int, int, int], color: tuple[int, int, int, int]) -> Image.Image:
    patch = Image.new("RGBA", torso.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(patch)
    dr.rounded_rectangle(list(local_rect), radius=8, fill=color)
    return Image.alpha_composite(patch, torso)


# ---------------------------------------------------------------------------
# Build Articulated 2D Puppet Parts from Each Cleaned 512x512 Base Sprite
# ---------------------------------------------------------------------------
def build_humanoid_rig(kind: str) -> dict:
    if kind == "zombie":
        base = Image.open(SRC_BASE / "zombie" / "zombie_Z3.png").convert("RGBA")
        base.save(WORK / "clean_zombie.png")
        head = crop_part(base, (86, 42, 344, 240), (242, 224))
        torso_img, torso_piv = crop_part(base, (178, 212, 306, 352), (242, 338))
        torso_img = fill_torso_armpit(torso_img, (4, 14, 52, 120), (62, 68, 70, 255))
        near_arm = crop_part(base, (144, 210, 212, 362), (182, 232))
        far_arm = crop_part(base, (282, 242, 434, 348), (294, 298))
        near_leg = crop_part(base, (158, 334, 236, 480), (202, 346))
        far_leg = crop_part(base, (226, 334, 312, 474), (260, 346))
        return {
            "base": base, "type": "biped",
            "head": head, "torso": (torso_img, torso_piv),
            "near_arm": near_arm, "far_arm": far_arm,
            "near_leg": near_leg, "far_leg": far_leg,
            "offsets": {
                "neck": (0, -114), "sh_near": (-56, -104), "sh_far": (48, -42),
                "hip_near": (-36, 8), "hip_far": (20, 8),
            },
            "leg_len": 126.0, "hip_x_base": 242,
            "pos": (
                "masterpiece, best quality, crisp pixel art, 2d game sprite, chibi, arknights chibi style, "
                "reunion possessed soldier, tattered white and grey hood, shadowed dark face with two glowing orange eyes, "
                "white cloth scarf, dark grey tactical chest vest, jagged glowing dark crystal sword blade, combat boots, "
                "bold dark pixel outline, clean flat pixel shading, side profile facing right, solid pure #00ff00 green background"
            ),
            "neg": "blurry, painterly, realistic, watermark, text, shadow on floor, cute girl, fox ears, facing left, extra limbs",
            "seed": 73101,
        }
    elif kind == "raider":
        base = clean_raider_r3(Image.open(SRC_BASE / "raider" / "raider_R3.png"))
        base.save(WORK / "clean_raider.png")
        head = crop_part(base, (142, 38, 356, 238), (252, 224))
        torso_img, torso_piv = crop_part(base, (186, 214, 322, 358), (252, 344))
        torso_img = fill_torso_armpit(torso_img, (6, 18, 56, 118), (64, 68, 72, 255))
        near_arm = crop_part(base, (176, 212, 258, 338), (218, 238))
        far_arm = crop_part(base, (300, 222, 366, 326), (308, 266))
        near_leg = crop_part(base, (184, 342, 258, 480), (222, 354))
        far_leg = crop_part(base, (246, 342, 322, 474), (278, 354))
        return {
            "base": base, "type": "biped",
            "head": head, "torso": (torso_img, torso_piv),
            "near_arm": near_arm, "far_arm": far_arm,
            "near_leg": near_leg, "far_leg": far_leg,
            "offsets": {
                "neck": (0, -120), "sh_near": (-34, -106), "sh_far": (56, -78),
                "hip_near": (-28, 10), "hip_far": (24, 10),
            },
            "leg_len": 122.0, "hip_x_base": 252,
            "pos": (
                "masterpiece, best quality, crisp pixel art, 2d game sprite, chibi, arknights chibi style, "
                "reunion hooded raider thug, dark charcoal hood, shadowed face with glowing orange eye and white cross mask, "
                "dark grey hoodie jacket with bright orange armband, white inner shirt, holding amber molotov bottle, dark cargo pants, combat boots, "
                "bold dark pixel outline, clean flat pixel shading, side profile facing right, solid pure #00ff00 green background"
            ),
            "neg": "blurry, painterly, realistic, watermark, text, shadow on floor, cute girl, fox ears, facing left, extra limbs",
            "seed": 73303,
        }
    else:  # survivor (S4)
        base = clean_survivor_s4(Image.open(SRC_BASE / "survivor" / "survivor_S4.png"))
        base.save(WORK / "clean_survivor.png")
        head = crop_part(base, (166, 52, 344, 256), (254, 234))
        torso_img, torso_piv = crop_part(base, (192, 224, 328, 376), (258, 364))
        torso_img = fill_torso_armpit(torso_img, (4, 18, 46, 128), (104, 76, 60, 255))
        near_arm = crop_part(base, (182, 230, 246, 368), (214, 248))
        # Subtle far sleeve (mirror darkened near arm)
        far_arm_img = ImageEnhance.Brightness(near_arm[0].convert("RGB")).enhance(0.72).convert("RGBA")
        far_arm_img.putalpha(near_arm[0].getchannel("A"))
        far_arm = (far_arm_img, near_arm[1])
        near_leg = crop_part(base, (198, 364, 264, 480), (232, 372))
        far_leg = crop_part(base, (254, 364, 316, 480), (278, 372))
        return {
            "base": base, "type": "biped",
            "head": head, "torso": (torso_img, torso_piv),
            "near_arm": near_arm, "far_arm": far_arm,
            "near_leg": near_leg, "far_leg": far_leg,
            "offsets": {
                "neck": (-4, -130), "sh_near": (-44, -116), "sh_far": (38, -112),
                "hip_near": (-26, 8), "hip_far": (20, 8),
            },
            "leg_len": 106.0, "hip_x_base": 258,
            "pos": (
                "masterpiece, best quality, crisp pixel art, 2d game sprite, chibi, arknights chibi style, "
                "friendly ursus winter civilian survivor npc, dark brown ushanka fur hat with gold emblem, "
                "calm chibi face, thick white winter scarf, double-breasted brown winter wool coat with gold buttons, "
                "dark mittens, dark trousers, snow boots, bold dark pixel outline, clean flat pixel shading, "
                "side profile facing right, solid pure #00ff00 green background"
            ),
            "neg": "blurry, painterly, realistic, watermark, text, shadow on floor, zombie, weapon, gun, sword, blood, facing left, extra limbs",
            "seed": 73404,
        }


def split_leg_2seg(base: Image.Image, box: tuple[int, int, int, int], top_piv: tuple[float, float], split_ratio: float = 0.48):
    """Split a quadruped leg into articulated upper segment + lower forearm/paw segment with overlap pad."""
    x0, y0, x1, y1 = box
    h = max(2, y1 - y0)
    mid_y = int(round(y0 + h * split_ratio))
    # Slight 6px vertical overlap around knee/elbow so sharp bends never leave a hollow gap
    u_box = (x0, y0, x1, min(y1, mid_y + 6))
    l_box = (x0, max(y0, mid_y - 6), x1, y1)
    u_part = crop_part(base, u_box, top_piv)
    knee_piv = (top_piv[0], float(mid_y))
    l_part = crop_part(base, l_box, knee_piv)
    u_len = max(12.0, float(mid_y - top_piv[1]))
    return u_part, l_part, u_len


def build_hound_rig() -> dict:
    base = clean_hound_h2(Image.open(SRC_BASE / "hound" / "hound_H2.png"))
    base.save(WORK / "clean_hound.png")
    # Measure exact cleaned hound bounding box on 512x512 canvas!
    arr = np.array(base)
    ys, xs = np.where(arr[:, :, 3] > 24)
    y0, y1, x0, x1 = int(ys.min()), int(ys.max()), int(xs.min()), int(xs.max())
    w = x1 - x0
    h = y1 - y0
    # Normalized ratios relative to cleaned mirrored-right H2 wolf!
    head_box = (int(x0 + w * 0.48), max(0, y0 - 4), min(512, x1 + 6), int(y0 + h * 0.64))
    head_piv = (x0 + w * 0.58, y0 + h * 0.48)
    torso_box = (int(x0 + w * 0.22), int(y0 + h * 0.24), int(x0 + w * 0.78), int(y0 + h * 0.72))
    torso_piv = (x0 + w * 0.48, y0 + h * 0.52)
    tail_box = (max(0, x0 - 4), int(y0 + h * 0.30), int(x0 + w * 0.34), int(y0 + h * 0.80))
    tail_piv = (x0 + w * 0.30, y0 + h * 0.46)

    # Four 2-segment articulated quadruped legs (upper + lower paw bending cleanly at elbow/hock!)
    fl_near_box = (int(x0 + w * 0.50), int(y0 + h * 0.56), int(x0 + w * 0.72), min(512, y1 + 4))
    fl_near_piv = (x0 + w * 0.60, y0 + h * 0.60)
    fl_far_box = (int(x0 + w * 0.66), int(y0 + h * 0.54), int(x0 + w * 0.86), min(512, y1 + 4))
    fl_far_piv = (x0 + w * 0.73, y0 + h * 0.58)
    hl_near_box = (int(x0 + w * 0.24), int(y0 + h * 0.54), int(x0 + w * 0.48), min(512, y1 + 4))
    hl_near_piv = (x0 + w * 0.34, y0 + h * 0.58)
    hl_far_box = (int(x0 + w * 0.38), int(y0 + h * 0.56), int(x0 + w * 0.56), min(512, y1 + 4))
    hl_far_piv = (x0 + w * 0.46, y0 + h * 0.60)

    cx, cy = torso_piv
    return {
        "base": base, "type": "quadruped",
        "head": crop_part(base, head_box, head_piv),
        "torso": crop_part(base, torso_box, torso_piv),
        "tail": crop_part(base, tail_box, tail_piv),
        "fl_near_2": split_leg_2seg(base, fl_near_box, fl_near_piv, 0.46),
        "fl_far_2": split_leg_2seg(base, fl_far_box, fl_far_piv, 0.46),
        "hl_near_2": split_leg_2seg(base, hl_near_box, hl_near_piv, 0.48),
        "hl_far_2": split_leg_2seg(base, hl_far_box, hl_far_piv, 0.48),
        "offsets": {
            "head": (head_piv[0] - cx, head_piv[1] - cy),
            "tail": (tail_piv[0] - cx, tail_piv[1] - cy),
            "fl_near": (fl_near_piv[0] - cx, fl_near_piv[1] - cy),
            "fl_far": (fl_far_piv[0] - cx, fl_far_piv[1] - cy),
            "hl_near": (hl_near_piv[0] - cx, hl_near_piv[1] - cy),
            "hl_far": (hl_far_piv[0] - cx, hl_far_piv[1] - cy),
        },
        "leg_len": float(y1 - fl_near_piv[1]),
        "torso_y_base": float(cy),
        "pos": (
            "masterpiece, best quality, crisp pixel art, 2d game sprite, arknights frostfang ice wolf hound, "
            "fierce white arctic wolf dog, glowing icy cyan eyes with frost lightning, black tactical harness backpack with cyan lights, "
            "bushy silver white tail, four wolf paws, bold dark pixel outline, clean cel shading, "
            "side profile facing right, solid pure #00ff00 green background, no ground shadow, no ice on floor"
        ),
        "neg": "blurry, watermark, text, ground shadow, ice puddle on ground, floor, human, girl, facing left, extra legs",
        "seed": 73202,
    }


# ---------------------------------------------------------------------------
# Animation Pose Tables (Biped & Quadruped)
# ---------------------------------------------------------------------------
BIPED_IDLE_4 = [
    {"lift": 0, "lean": -2, "head": 0,  "n_arm": -2, "f_arm": 0,  "n_leg": 3,  "f_leg": -4, "bob": 0},
    {"lift": 0, "lean": -4, "head": -2, "n_arm": -5, "f_arm": 5,  "n_leg": 4,  "f_leg": -5, "bob": 4},
    {"lift": 0, "lean": -2, "head": 1,  "n_arm": -1, "f_arm": 2,  "n_leg": 3,  "f_leg": -4, "bob": 2},
    {"lift": 0, "lean": 0,  "head": 2,  "n_arm": 2,  "f_arm": -3, "n_leg": 2,  "f_leg": -3, "bob": -2},
]

BIPED_MOVE_6 = [
    {"lift": 0,  "lean": -8,  "head": -2, "n_arm": 28,  "f_arm": -24, "n_leg": -24, "f_leg": 26,  "bob": 2},
    {"lift": 8,  "lean": -10, "head": -3, "n_arm": 14,  "f_arm": -10, "n_leg": -10, "f_leg": 12,  "bob": -4},
    {"lift": 2,  "lean": -7,  "head": -1, "n_arm": -12, "f_arm": 14,  "n_leg": 14,  "f_leg": -14, "bob": 0},
    {"lift": 0,  "lean": -8,  "head": -2, "n_arm": -28, "f_arm": 26,  "n_leg": 26,  "f_leg": -24, "bob": 2},
    {"lift": 8,  "lean": -10, "head": -3, "n_arm": -14, "f_arm": 12,  "n_leg": 12,  "f_leg": -10, "bob": -4},
    {"lift": 2,  "lean": -7,  "head": -1, "n_arm": 12,  "f_arm": -12, "n_leg": -12, "f_leg": 14,  "bob": 0},
]

BIPED_ATTACK_6 = [
    # F1-F3: Windup telegraph pull-back!
    {"lift": 0,  "lean": 6,   "head": 4,  "n_arm": -26, "f_arm": 34,  "n_leg": 12,  "f_leg": -12, "bob": 2},
    {"lift": 4,  "lean": 12,  "head": 8,  "n_arm": -44, "f_arm": 68,  "n_leg": 18,  "f_leg": -18, "bob": 0},
    {"lift": 6,  "lean": 15,  "head": 10, "n_arm": -54, "f_arm": 84,  "n_leg": 22,  "f_leg": -22, "bob": -2},
    # F4-F5: Explosive lunge & cleave/throw forward!
    {"lift": 4,  "lean": -20, "head": -10,"n_arm": 42,  "f_arm": -44, "n_leg": -24, "f_leg": 32,  "bob": 4},
    {"lift": 0,  "lean": -16, "head": -8, "n_arm": 32,  "f_arm": -56, "n_leg": -18, "f_leg": 26,  "bob": 6},
    # F6: Recovery
    {"lift": 0,  "lean": -6,  "head": -2, "n_arm": 8,   "f_arm": -14, "n_leg": -6,  "f_leg": 10,  "bob": 2},
]

SURVIVOR_ATTACK_4 = [
    {"lift": 0, "lean": 10,  "head": 6,  "n_arm": -38, "f_arm": 26,  "n_leg": 12,  "f_leg": -12, "bob": 0},
    {"lift": 2, "lean": -14, "head": -6, "n_arm": 58,  "f_arm": -24, "n_leg": -16, "f_leg": 22,  "bob": 2},
    {"lift": 0, "lean": -10, "head": -4, "n_arm": 44,  "f_arm": -18, "n_leg": -12, "f_leg": 16,  "bob": 4},
    {"lift": 0, "lean": -2,  "head": 0,  "n_arm": 10,  "f_arm": -4,  "n_leg": -4,  "f_leg": 6,   "bob": 0},
]

BIPED_DEATH_4 = [
    # F1: Stagger hit (doubles as stun frame!)
    {"lift": 10, "hip_drop": 0,   "hip_dx": -6,  "lean": 20,  "head": 16,  "n_arm": 38,  "f_arm": -32, "n_leg": 20,  "f_leg": -18, "bob": 0},
    # F2: Dropping to knee
    {"lift": 0,  "hip_drop": 52,  "hip_dx": -22, "lean": -28, "head": -22, "n_arm": 24,  "f_arm": 18,  "n_leg": -24, "f_leg": -56, "bob": 0},
    # F3: Pitching forward to snow
    {"lift": 0,  "hip_drop": 146, "hip_dx": -48, "lean": -62, "head": -50, "n_arm": 38,  "f_arm": 46,  "n_leg": -68, "f_leg": -82, "bob": 0},
    # F4: Collapsed flat on snow
    {"lift": 0,  "hip_drop": 176, "hip_dx": -66, "lean": -80, "head": -68, "n_arm": 58,  "f_arm": 64,  "n_leg": -84, "f_leg": -90, "bob": 0},
]

# Quadruped Frostfang Wolf-Hound Poses!
HOUND_IDLE_4 = [
    {"lift": 0, "pitch": 0,  "head": 0,  "tail": 0,   "fl_n": 0,  "fl_f": 0,  "hl_n": 0,  "hl_f": 0,  "bob": 0},
    {"lift": 0, "pitch": -3, "head": -5, "tail": 10,  "fl_n": 3,  "fl_f": -2, "hl_n": -3, "hl_f": 2,  "bob": 6},
    {"lift": 0, "pitch": -1, "head": -2, "tail": -8,  "fl_n": 1,  "fl_f": -1, "hl_n": -1, "hl_f": 1,  "bob": 2},
    {"lift": 0, "pitch": 2,  "head": 4,  "tail": -14, "fl_n": -2, "fl_f": 2,  "hl_n": 2,  "hl_f": -2, "bob": -2},
]

# True 8-Frame Muybridge Rotary Wolf Gallop! (2-segment bent elbows/hocks, wide stride reach, staggered lead/trail legs — ZERO pacing/顺拐!)
# Angles: +deg = forward (+x), -deg = backward (-x). Each leg has (upper, lower) angles!
HOUND_RUN_8 = [
    # F1: Gathered Airborne Coil — front paws tucked tight under chest, hind legs reaching WAY forward under belly!
    {"lift": 18, "pitch": -11, "head": -4, "tail": 18, "bob": 0, "stretch": 0.96,
     "fl_n": (-44, -92), "fl_f": (-16, -68), "hl_n": (54, 10),   "hl_f": (28, -14)},
    # F2: Hind-Far Touchdown & Launch — far hind plants under belly, near hind driving forward, front legs unfolding forward!
    {"lift": 4,  "pitch": 6,   "head": 4,  "tail": 4,  "bob": 2, "stretch": 1.00,
     "fl_n": (18, -32),  "fl_f": (46, 12),   "hl_n": (38, 18),   "hl_f": (6, -12)},
    # F3: Explosive Hind Push-Off — hind legs kicking hard backward staggered, front legs reaching wide forward!
    {"lift": 24, "pitch": 13,  "head": 8,  "tail": -18,"bob": 0, "stretch": 1.06,
     "fl_n": (58, 36),   "fl_f": (70, 56),   "hl_n": (-14, -36), "hl_f": (-44, -64)},
    # F4: Full Extended Airborne Suspension — MAXIMUM wolf leap span! Front paws way out front, hind paws blasted straight back!
    {"lift": 42, "pitch": 4,   "head": 2,  "tail": -28,"bob": 0, "stretch": 1.10,
     "fl_n": (72, 62),   "fl_f": (42, 22),   "hl_n": (-62, -74), "hl_f": (-38, -56)},
    # F5: Front-Near Landing Strike — front near paw slams down far ahead, front far pulling under, hind legs whipping forward!
    {"lift": 12, "pitch": -9,  "head": -6, "tail": -12,"bob": 0, "stretch": 1.04,
     "fl_n": (48, 42),   "fl_f": (12, 6),    "hl_n": (-34, -68), "hl_f": (-4, -42)},
    # F6: Front-Lead Pull & Dip — body plunges low over planted front legs, hind legs surging under belly!
    {"lift": 0,  "pitch": -14, "head": -10,"tail": 8,  "bob": 6, "stretch": 0.98,
     "fl_n": (-10, -14), "fl_f": (-38, -62), "hl_n": (6, -34),   "hl_f": (32, -8)},
    # F7: Front Kick-Off into Tuck — front legs snapping sharply back under chest, hind legs reaching deep forward!
    {"lift": 14, "pitch": -10, "head": -6, "tail": 22, "bob": 0, "stretch": 0.95,
     "fl_n": (-48, -86), "fl_f": (-60, -104),"hl_n": (32, -4),   "hl_f": (56, 22)},
    # F8: Deep Mid-Air Spring Tuck — tightly coiled wolf ready to uncoil into F1!
    {"lift": 24, "pitch": -6,  "head": -2, "tail": 26, "bob": 0, "stretch": 0.94,
     "fl_n": (-54, -98), "fl_f": (-28, -76), "hl_n": (58, 24),   "hl_f": (38, 0)},
]

HOUND_ATTACK_6 = [
    # F1-F2: Deep predatory crouch — front elbows bent low, hind legs coiled tight like springs!
    {"lift": 0,  "pitch": -10, "head": -14, "tail": 18, "bob": 18, "stretch": 0.95,
     "fl_n": (22, -26),  "fl_f": (36, -12),  "hl_n": (24, -22),  "hl_f": (10, -34)},
    {"lift": 0,  "pitch": -16, "head": -18, "tail": 30, "bob": 32, "stretch": 0.92,
     "fl_n": (32, -42),  "fl_f": (44, -28),  "hl_n": (38, -32),  "hl_f": (20, -44)},
    # F3: Explosive spring launch off hind legs!
    {"lift": 22, "pitch": 16,  "head": 14,  "tail": -18,"bob": 0,  "stretch": 1.06,
     "fl_n": (62, 34),   "fl_f": (74, 52),   "hl_n": (-34, -56), "hl_f": (-52, -70)},
    # F4: Peak airborne lunge bite!
    {"lift": 52, "pitch": 10,  "head": 16,  "tail": -30,"bob": 0,  "stretch": 1.12,
     "fl_n": (76, 66),   "fl_f": (52, 36),   "hl_n": (-66, -78), "hl_f": (-48, -64)},
    # F5: Hard forward landing impact!
    {"lift": 12, "pitch": -10, "head": -6,  "tail": -10,"bob": 0,  "stretch": 1.04,
     "fl_n": (46, 40),   "fl_f": (18, 12),   "hl_n": (-28, -54), "hl_f": (-8, -34)},
    # F6: Snappy recovery stance
    {"lift": 0,  "pitch": -4,  "head": -2,  "tail": 6,  "bob": 6,  "stretch": 1.00,
     "fl_n": (10, 4),    "fl_f": (-6, -8),   "hl_n": (-6, -10),  "hl_f": (6, 2)},
]

HOUND_DEATH_4 = [
    # F1: Recoil yelp (doubles as stun!)
    {"lift": 16, "drop": 0,   "dx": -10, "pitch": 18,  "head": 20,  "tail": -20, "fl_n": 28,  "fl_f": 18,  "hl_n": -12, "hl_f": -18, "bob": 0},
    # F2: Legs buckling down
    {"lift": 0,  "drop": 54,  "dx": -20, "pitch": -14, "head": -18, "tail": -34, "fl_n": 54,  "fl_f": 44,  "hl_n": -46, "hl_f": -54, "bob": 0},
    # F3: Flopping onto side/snow
    {"lift": 0,  "drop": 96,  "dx": -26, "pitch": -22, "head": -32, "tail": -48, "fl_n": 78,  "fl_f": 70,  "hl_n": -72, "hl_f": -78, "bob": 0},
    # F4: Downed flat on snow
    {"lift": 0,  "drop": 114, "dx": -30, "pitch": -26, "head": -38, "tail": -56, "fl_n": 86,  "fl_f": 80,  "hl_n": -82, "hl_f": -86, "bob": 0},
]

CREATURE_ACTIONS = {
    "zombie": {
        "idle":  {"poses": BIPED_IDLE_4,   "fps": 5,  "prompt": "standing idle menacingly, eerie glowing orange eyes"},
        "move":  {"poses": BIPED_MOVE_6,   "fps": 8,  "prompt": "shambling stalking forward, alternating legs walking gait"},
        "attack":{"poses": BIPED_ATTACK_6, "fps": 11, "prompt": "ferocious melee slash attack swinging glowing crystal sword forward"},
        "death": {"poses": BIPED_DEATH_4,  "fps": 7,  "prompt": "staggering back and collapsing defeated onto ground"},
    },
    "hound": {
        "idle":  {"poses": HOUND_IDLE_4,   "fps": 6,  "prompt": "alert snarling crouched wolf stance, glowing icy cyan eyes"},
        "move":  {"poses": HOUND_RUN_8,    "fps": 13, "prompt": "dynamic fast wolf full gallop sprinting stride, wide outstretched legs and folded paws, ferocious running motion"},
        "attack":{"poses": HOUND_ATTACK_6, "fps": 11, "prompt": "deep predatory crouch and explosive airborne lunging pounce bite attack forward, fierce wolf fangs"},
        "death": {"poses": HOUND_DEATH_4,  "fps": 7,  "prompt": "yelping hit recoil and collapsing fallen onto ground"},
    },
    "raider": {
        "idle":  {"poses": BIPED_IDLE_4,   "fps": 5,  "prompt": "alert hooded raider standing guard holding amber molotov bottle"},
        "move":  {"poses": BIPED_MOVE_6,   "fps": 9,  "prompt": "brisk tactical jogging forward, alternating legs and swinging arms"},
        "attack":{"poses": BIPED_ATTACK_6, "fps": 11, "prompt": "winding up and forcefully swinging throwing molotov bottle forward"},
        "death": {"poses": BIPED_DEATH_4,  "fps": 7,  "prompt": "staggering back and collapsing defeated onto ground"},
    },
    "survivor": {
        "idle":  {"poses": BIPED_IDLE_4,      "fps": 4,  "prompt": "calm friendly standing idle in winter coat, warm peaceful posture"},
        "move":  {"poses": BIPED_MOVE_6,      "fps": 7,  "prompt": "gentle casual winter walk forward, alternating snow boots"},
        "attack":{"poses": SURVIVOR_ATTACK_4, "fps": 9,  "prompt": "defensive self-defense forward shove swing"},
        "death": {"poses": BIPED_DEATH_4,     "fps": 7,  "prompt": "staggering back and collapsing onto ground"},
    },
}


# ---------------------------------------------------------------------------
# Articulated Rig Frame Renderer (1024x1024 RGBA + Exact Head Mask!)
# ---------------------------------------------------------------------------
def render_creature_frame(rig: dict, pose: dict, size: int = 1024, ground_y: int = 926):
    frame = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    head_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sc = size / 512.0  # 2.0 on 1024 canvas

    def paste_part(part_tuple, target_pos, angle_deg, bright=1.0, dst=None):
        part, piv = part_tuple
        p = part
        if bright != 1.0:
            rgb = ImageEnhance.Brightness(p.convert("RGB")).enhance(bright)
            p = rgb.convert("RGBA")
            p.putalpha(part.getchannel("A"))
        nw = max(1, int(round(p.width * sc)))
        nh = max(1, int(round(p.height * sc)))
        p = p.resize((nw, nh), Image.LANCZOS)
        px, py = piv[0] * sc, piv[1] * sc
        rad = int(math.ceil(math.hypot(p.width, p.height))) + 8
        tmp = Image.new("RGBA", (rad * 2, rad * 2), (0, 0, 0, 0))
        tmp.paste(p, (int(round(rad - px)), int(round(rad - py))), p)
        rot = tmp.rotate(angle_deg, resample=Image.BICUBIC, expand=False)
        arr = np.array(rot)
        arr[:, :, 3] = np.where(arr[:, :, 3] >= 128, 255, 0).astype(np.uint8)
        rot = Image.fromarray(arr, "RGBA")
        out_im = frame if dst is None else dst
        out_im.alpha_composite(rot, (int(round(target_pos[0] - rad)), int(round(target_pos[1] - rad))))

    offs = rig["offsets"]

    if rig["type"] == "biped":
        lean = pose["lean"]
        hip_x = size * 0.50 + pose.get("hip_dx", 0) * sc
        leg_len = rig["leg_len"] * sc
        raw_hip_y = ground_y - leg_len
        if "hip_drop" in pose:
            hip_y = min(ground_y - 34 * sc, raw_hip_y + pose["hip_drop"] * sc - pose["lift"] * sc)
        else:
            low = max(math.cos(math.radians(pose["n_leg"])), math.cos(math.radians(pose["f_leg"]))) * leg_len
            hip_y = raw_hip_y + (leg_len - low) - pose["lift"] * sc + pose.get("bob", 0) * sc

        rad_l = math.radians(-lean)
        def tpt(k):
            dx, dy = offs[k][0] * sc, offs[k][1] * sc
            return (
                hip_x + dx * math.cos(rad_l) - dy * math.sin(rad_l),
                hip_y + dx * math.sin(rad_l) + dy * math.cos(rad_l),
            )

        # Back to front layer order!
        paste_part(rig["far_arm"], tpt("sh_far"), pose["f_arm"], 0.90)
        paste_part(rig["far_leg"], tpt("hip_far"), pose["f_leg"], 0.86)
        paste_part(rig["near_leg"], tpt("hip_near"), pose["n_leg"], 1.0)
        paste_part(rig["torso"], (hip_x, hip_y), lean, 1.0)
        paste_part(rig["head"], tpt("neck"), pose.get("head", lean * 0.25), 1.0)
        paste_part(rig["head"], tpt("neck"), pose.get("head", lean * 0.25), 1.0, dst=head_layer)
        paste_part(rig["near_arm"], tpt("sh_near"), pose["n_arm"], 1.0)
    else:
        # Quadruped Frostfang Wolf-Hound with 2-segment articulated legs & dynamic spine stretch!
        pitch = pose["pitch"]
        stretch = pose.get("stretch", 1.0)
        cx = size * 0.50 + pose.get("dx", 0) * sc
        leg_len = rig["leg_len"] * sc
        base_cy = ground_y - leg_len - offs["fl_near"][1] * sc
        if "drop" in pose:
            cy = min(ground_y - 36 * sc, base_cy + pose["drop"] * sc - pose["lift"] * sc)
        else:
            cy = base_cy - pose["lift"] * sc + pose.get("bob", 0) * sc

        rad_p = math.radians(-pitch)
        def qpt(k):
            dx, dy = offs[k][0] * stretch * sc, offs[k][1] * sc
            return (
                cx + dx * math.cos(rad_p) - dy * math.sin(rad_p),
                cy + dx * math.sin(rad_p) + dy * math.cos(rad_p),
            )

        def draw_qleg(rig_key: str, anchor_pos: tuple[float, float], spec, bright: float):
            u_part, l_part, u_len_raw = rig[rig_key]
            if isinstance(spec, (tuple, list)):
                a_u, a_l = spec
            else:
                a_u, a_l = spec, spec
            u_len = u_len_raw * sc
            ru = math.radians(a_u)
            knee = (anchor_pos[0] + math.sin(ru) * u_len, anchor_pos[1] + math.cos(ru) * u_len)
            paste_part(l_part, knee, a_l, bright)
            paste_part(u_part, anchor_pos, a_u, bright)

        # Back to front: tail -> far legs -> torso -> near legs -> wolf head!
        paste_part(rig["tail"], qpt("tail"), pose["tail"], 0.96)
        draw_qleg("hl_far_2", qpt("hl_far"), pose["hl_f"], 0.80)
        draw_qleg("fl_far_2", qpt("fl_far"), pose["fl_f"], 0.82)
        paste_part(rig["torso"], (cx, cy), pitch, 1.0)
        draw_qleg("hl_near_2", qpt("hl_near"), pose["hl_n"], 1.0)
        draw_qleg("fl_near_2", qpt("fl_near"), pose["fl_n"], 1.0)
        paste_part(rig["head"], qpt("head"), pose["head"], 1.0)
        paste_part(rig["head"], qpt("head"), pose["head"], 1.0, dst=head_layer)

    return frame, (np.array(head_layer)[:, :, 3] >= 128)


def build_drafts(kinds: list[str]):
    for kind in kinds:
        rig = build_hound_rig() if kind == "hound" else build_humanoid_rig(kind)
        acts = CREATURE_ACTIONS[kind]
        max_f = max(len(v["poses"]) for v in acts.values())
        sheet = Image.new("RGB", (192 * max_f, 192 * len(acts)), (20, 24, 32))
        for r, (act, cfg) in enumerate(acts.items()):
            for i, pose in enumerate(cfg["poses"]):
                im_rgba, _ = render_creature_frame(rig, pose, 1024, ground_y=926)
                im_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
                im_rgb.paste(im_rgba, (0, 0), im_rgba)
                im_rgb.save(WORK / f"rig_{kind}_{act}_{i}.png")
                sheet.paste(im_rgb.resize((192, 192), Image.LANCZOS), (i * 192, r * 192))
        sheet.save(WORK / f"draft_overview_{kind}.png")
        print(f"Saved creature draft overview [{kind}] -> {WORK / f'draft_overview_{kind}.png'}")


def run_render_and_stage(kinds: list[str]):
    v4.wait_comfy_ready()
    manifest_path = PUB_PREV / "creatures_anim_manifest.json"
    manifest_js = PUB_PREV / "creatures_anim_manifest.js"
    if manifest_path.exists():
        mf = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        mf = {"generatedAt": "", "creatures": {}}

    crop_box = (52, 74, 972, 994)  # Identical 920x920 framing as Frostleaf v2!
    prev_size = 512

    for kind in kinds:
        rig = build_hound_rig() if kind == "hound" else build_humanoid_rig(kind)
        acts = CREATURE_ACTIONS[kind]
        mf["creatures"].setdefault(kind, {"actions": {}})

        # Compute exact game-staging scale from standing idle_0 so height matches Frostleaf v2!
        # Frostleaf v2 standing height in 256x256 is 204px (with feet at y=242).
        # Target heights: zombie ~198px, raider ~202px, survivor ~194px, hound ~130px!
        target_h_map = {"zombie": 198.0, "raider": 202.0, "survivor": 194.0, "hound": 132.0}
        idle_ref_pose = HOUND_IDLE_4[0] if kind == "hound" else BIPED_IDLE_4[0]
        idle0_rig, _ = render_creature_frame(rig, idle_ref_pose, 1024, ground_y=926)
        idle0_sub = idle0_rig.crop(crop_box)
        arr0 = np.array(idle0_sub)
        ys0, xs0 = np.where(arr0[:, :, 3] > 24)
        ref_h_512 = (int(ys0.max()) - int(ys0.min()) + 1) * (512.0 / 920.0)
        ref_gnd_512 = int(ys0.max()) * (512.0 / 920.0)
        ref_cx_512 = float(np.median(xs0)) * (512.0 / 920.0)
        game_sc = target_h_map[kind] / max(1.0, ref_h_512)

        for act, cfg in acts.items():
            poses = cfg["poses"]
            prev_dir = PUB_PREV / kind / act
            prev_dir.mkdir(parents=True, exist_ok=True)
            game_dir = DST_GAME / kind / act
            game_dir.mkdir(parents=True, exist_ok=True)

            contact = Image.new("RGBA", (192 * len(poses), 192), (24, 28, 36, 255))
            flist = []
            for i, pose in enumerate(poses):
                rig_rgba, head_bool = render_creature_frame(rig, pose, 1024, ground_y=926)
                rig_rgb = Image.new("RGB", (1024, 1024), (0, 255, 0))
                rig_rgb.paste(rig_rgba, (0, 0), rig_rgba)
                rig_rgb.save(WORK / f"rig_{kind}_{act}_{i}.png")

                in_name = il.comfy_upload_image(rig_rgb, f"cr_{kind}_{act}_{i}.png")
                pos = f"{rig['pos']}, {cfg['prompt']}"
                den = 0.34 if (kind == "hound" and act in ("move", "attack")) else (0.28 if kind == "hound" else 0.30)
                wf = il.build_img2img_workflow(
                    input_name=in_name,
                    ckpt=CKPT,
                    loras=LORAS,
                    positive=pos,
                    negative=rig["neg"],
                    seed=rig["seed"],
                    steps=24,
                    cfg=5.5,
                    denoise=den,
                    sampler="euler",
                    scheduler="normal",
                )
                out_im, el = il.comfy_run_prompt(wf)
                out_im.save(WORK / f"out_{kind}_{act}_{i}.png")
                print(f"  [{kind} | {act} F{i+1}/{len(poses)}] {el}s")

                rig_ck = il.chroma_key_hd(rig_rgb)
                out_ck = il.chroma_key_hd(out_im)

                # Exact head-layer mask hybrid protection -> ZERO flicker on eyes/hood/face/ears!
                r_arr = np.array(rig_ck).astype(np.float32)
                o_arr = np.array(out_ck).astype(np.float32)
                hm_im = Image.fromarray((head_bool.astype(np.uint8) * 255), "L").filter(ImageFilter.GaussianBlur(radius=3))
                w_head = np.array(hm_im, dtype=np.float32) / 255.0
                m = w_head[:, :, None]
                hyb = r_arr * m + o_arr * (1.0 - m)
                hyb[:, :, 3] = np.where(hyb[:, :, 3] >= 128, 255, 0)
                hyb_im = Image.fromarray(np.clip(np.round(hyb), 0, 255).astype(np.uint8), "RGBA")

                # 512x512 preview frame
                sub = hyb_im.crop(crop_box)
                rgb = sub.convert("RGB").resize((prev_size, prev_size), Image.LANCZOS)
                a = sub.getchannel("A").resize((prev_size, prev_size), Image.BILINEAR)
                a_bin = np.where(np.array(a) >= 128, 255, 0).astype(np.uint8)
                prev_im = rgb.convert("RGBA")
                prev_im.putalpha(Image.fromarray(a_bin, "L"))
                fname = f"{act}_{i}.png"
                prev_im.save(prev_dir / fname)
                flist.append(f"creatures_anim_v1/{kind}/{act}/{fname}")
                contact.alpha_composite(prev_im.resize((192, 192), Image.LANCZOS), (i * 192, 0))

                # Stage normalized 256x256 game-ready sprite anchored at (x=128, footY=242)!
                nw = max(1, int(round(prev_im.width * game_sc)))
                nh = max(1, int(round(prev_im.height * game_sc)))
                res_g = prev_im.resize((nw, nh), Image.LANCZOS)
                px = int(round(128.0 - ref_cx_512 * game_sc))
                py = int(round(FOOT_Y_256 - ref_gnd_512 * game_sc))
                canvas = Image.new("RGBA", (OUT_GAME_SIZE, OUT_GAME_SIZE), (0, 0, 0, 0))
                canvas.alpha_composite(res_g, (px, py))
                canvas.save(game_dir / fname)

            contact.convert("RGB").save(WORK / f"contact_{kind}_{act}.png")
            mf["creatures"][kind]["actions"][act] = {"fps": cfg["fps"], "frames": flist}

            mf["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
            txt = json.dumps(mf, ensure_ascii=False, indent=2)
            manifest_path.write_text(txt, encoding="utf-8")
            manifest_js.write_text("window.__CREATURES_ANIM_MANIFEST__ = " + txt + ";\n", encoding="utf-8")
            print(f"==> Staged [{kind}/{act}] ({len(poses)}F) to enemies_v2 & preview manifest!")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--drafts-only", action="store_true")
    ap.add_argument("--kinds", nargs="+", default=["zombie", "hound", "raider", "survivor"])
    ap.add_argument("--actions", nargs="+", default=None)
    args = ap.parse_args()
    if args.actions:
        for k in args.kinds:
            CREATURE_ACTIONS[k] = {a: CREATURE_ACTIONS[k][a] for a in args.actions if a in CREATURE_ACTIONS[k]}
    if args.drafts_only:
        build_drafts(args.kinds)
    else:
        run_render_and_stage(args.kinds)


if __name__ == "__main__":
    main()
