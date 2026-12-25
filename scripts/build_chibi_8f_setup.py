import json
import math
import sys
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm
import run_moss_v5_exact as v5

PROJ = bm.PROJ
WORK_DIR = PROJ / "assets_raw" / "moss_chibi_8f"
WORK_DIR.mkdir(parents=True, exist_ok=True)
MOSS_STUDIO = next(s for s in bm.STUDIOS if s["id"] == "moss")
CLEAN_SINGLE = PROJ / "assets_raw" / "moss_v4_work" / "clean_frostleaf_single.png"


def draw_chibi_pose_figure(draw: ImageDraw.ImageDraw, cx: int, foot_y: int, pose: dict):
    """
    Draw a crystal-clear 2.7-head-tall chibi side-view mannequin facing RIGHT.
    Color-coded limbs so MOSS Image 100% distinguishes near/far (right/left) legs & arms!
      - Head: light cream-grey circle (large chibi ratio ~38% of height)
      - Torso: neutral mid-grey leaning forward by `lean`
      - FAR leg (Left leg): deep purple (#6b3fa0)
      - NEAR leg (Right leg): bright cyan-blue (#1e90ff)
      - FAR arm (Left arm): dark brown (#7a4b2a)
      - NEAR arm (Right arm): bright orange (#ff8c1a)
      - Tail: soft light-grey plume behind hip
    """
    bob = pose["bob"]
    lean = pose["lean"]
    hip_x = cx
    hip_y = foot_y - 120 + bob
    sh_x = hip_x + int(lean * 42)
    sh_y = hip_y - 88
    head_cx = sh_x + int(lean * 22)
    head_cy = sh_y - 84
    head_r = 78

    def limb(x0, y0, ang1, l1, ang2, l2, col, w_px):
        # ang in degrees from straight down (+90 = forward right, -90 = backward left)
        r1 = math.radians(ang1)
        kx = x0 + math.sin(r1) * l1
        ky = y0 + math.cos(r1) * l1
        r2 = math.radians(ang2)
        fx = kx + math.sin(r2) * l2
        fy = ky + math.cos(r2) * l2
        draw.line([(x0, y0), (kx, ky)], fill=col, width=w_px)
        draw.ellipse([kx - w_px // 2, ky - w_px // 2, kx + w_px // 2, ky + w_px // 2], fill=col)
        draw.line([(kx, ky), (fx, fy)], fill=col, width=w_px)
        # Boot / hand block
        draw.ellipse([fx - w_px * 0.65, fy - w_px * 0.45, fx + w_px * 0.85, fy + w_px * 0.55], fill=col)

    # Tail plume behind hip
    tail_lift = pose.get("tail", 0)
    draw.polygon([
        (hip_x - 10, hip_y - 6),
        (hip_x - 95, hip_y - 25 - tail_lift),
        (hip_x - 115, hip_y + 18 - tail_lift),
        (hip_x - 42, hip_y + 34),
    ], fill=(195, 195, 205), outline=(45, 45, 55))

    # 1. Far arm (Left arm) & Far leg (Left leg)
    limb(sh_x - 4, sh_y + 12, pose["l_arm1"], 48, pose["l_arm2"], 42, (122, 75, 42), 20)
    limb(hip_x - 6, hip_y, pose["l_leg1"], 62, pose["l_leg2"], 60, (107, 63, 160), 26)

    # 2. Chibi Torso
    draw.polygon([
        (sh_x - 28, sh_y - 6),
        (sh_x + 30, sh_y - 6),
        (hip_x + 34, hip_y + 12),
        (hip_x - 34, hip_y + 12),
    ], fill=(130, 134, 145), outline=(40, 42, 50))

    # 3. Near leg (Right leg)
    limb(hip_x + 6, hip_y, pose["r_leg1"], 62, pose["r_leg2"], 60, (30, 144, 255), 26)

    # 4. Large 2.7-head Chibi Head + Fox Ears facing RIGHT
    draw.ellipse(
        [head_cx - head_r, head_cy - head_r, head_cx + head_r, head_cy + head_r],
        fill=(228, 224, 218),
        outline=(40, 42, 50),
        width=4,
    )
    # Two pointed fox ears on top
    draw.polygon([(head_cx - 26, head_cy - 66), (head_cx - 4, head_cy - 132), (head_cx + 16, head_cy - 68)], fill=(60, 62, 72))
    draw.polygon([(head_cx + 12, head_cy - 64), (head_cx + 38, head_cy - 126), (head_cx + 50, head_cy - 60)], fill=(60, 62, 72))
    # Clear right-facing nose/eye direction marker
    draw.ellipse([head_cx + 34, head_cy - 12, head_cx + 52, head_cy + 14], fill=(210, 45, 55))

    # 5. Near arm (Right arm)
    limb(sh_x + 4, sh_y + 14, pose["r_arm1"], 48, pose["r_arm2"], 42, (255, 140, 26), 20)


# True 8-frame Richard Williams Animator's Survival Kit gait cycles!
WALK_8 = [
    # Half 1: Right leg leads forward -> passing
    {"bob": 0,   "lean": 0.08, "r_leg1":  34, "r_leg2":  24, "l_leg1": -28, "l_leg2": -42, "r_arm1": -26, "r_arm2": -12, "l_arm1":  28, "l_arm2":  42, "tail": 0},
    {"bob": 12,  "lean": 0.10, "r_leg1":  16, "r_leg2":   4, "l_leg1": -18, "l_leg2": -58, "r_arm1": -18, "r_arm2":  -4, "l_arm1":  20, "l_arm2":  34, "tail": -6},
    {"bob": 0,   "lean": 0.08, "r_leg1":  -4, "r_leg2":  -6, "l_leg1":  20, "l_leg2": -22, "r_arm1":   2, "r_arm2":  12, "l_arm1":  -2, "l_arm2":  10, "tail": 2},
    {"bob": -12, "lean": 0.06, "r_leg1": -20, "r_leg2": -26, "l_leg1":  38, "l_leg2":   4, "r_arm1":  18, "r_arm2":  30, "l_arm1": -18, "l_arm2":  -8, "tail": 8},
    # Half 2: Left leg leads forward -> passing (EXACT mirror swap of R & L!)
    {"bob": 0,   "lean": 0.08, "r_leg1": -28, "r_leg2": -42, "l_leg1":  34, "l_leg2":  24, "r_arm1":  28, "r_arm2":  42, "l_arm1": -26, "l_arm2": -12, "tail": 0},
    {"bob": 12,  "lean": 0.10, "r_leg1": -18, "r_leg2": -58, "l_leg1":  16, "l_leg2":   4, "r_arm1":  20, "r_arm2":  34, "l_arm1": -18, "l_arm2":  -4, "tail": -6},
    {"bob": 0,   "lean": 0.08, "r_leg1":  20, "r_leg2": -22, "l_leg1":  -4, "l_leg2":  -6, "r_arm1":  -2, "r_arm2":  10, "l_arm1":   2, "l_arm2":  12, "tail": 2},
    {"bob": -12, "lean": 0.06, "r_leg1":  38, "r_leg2":   4, "l_leg1": -20, "l_leg2": -26, "r_arm1": -18, "r_arm2":  -8, "l_arm1":  18, "l_arm2":  30, "tail": 8},
]

RUN_8 = [
    # Half 1: Dynamic forward sprint, right leg lead
    {"bob": -14, "lean": 0.34, "r_leg1":  58, "r_leg2":  18, "l_leg1": -54, "l_leg2": -82, "r_arm1": -52, "r_arm2":  15, "l_arm1":  48, "l_arm2": 105, "tail": 22},
    {"bob": 14,  "lean": 0.32, "r_leg1":  26, "r_leg2":  -6, "l_leg1": -26, "l_leg2": -95, "r_arm1": -24, "r_arm2":  42, "l_arm1":  24, "l_arm2":  88, "tail": 8},
    {"bob": 4,   "lean": 0.30, "r_leg1": -12, "r_leg2": -24, "l_leg1":  28, "l_leg2": -48, "r_arm1":  10, "r_arm2":  76, "l_arm1": -12, "l_arm2":  52, "tail": 14},
    {"bob": -22, "lean": 0.36, "r_leg1": -44, "r_leg2": -62, "l_leg1":  64, "l_leg2":  -8, "r_arm1":  44, "r_arm2": 102, "l_arm1": -44, "l_arm2":  22, "tail": 28},
    # Half 2: Exact mirror swap (left leg lead)
    {"bob": -14, "lean": 0.34, "r_leg1": -54, "r_leg2": -82, "l_leg1":  58, "l_leg2":  18, "r_arm1":  48, "r_arm2": 105, "l_arm1": -52, "l_arm2":  15, "tail": 22},
    {"bob": 14,  "lean": 0.32, "r_leg1": -26, "r_leg2": -95, "l_leg1":  26, "l_leg2":  -6, "r_arm1":  24, "r_arm2":  88, "l_arm1": -24, "l_arm2":  42, "tail": 8},
    {"bob": 4,   "lean": 0.30, "r_leg1":  28, "r_leg2": -48, "l_leg1": -12, "l_leg2": -24, "r_arm1": -12, "r_arm2":  52, "l_arm1":  10, "l_arm2":  76, "tail": 14},
    {"bob": -22, "lean": 0.36, "r_leg1":  64, "r_leg2":  -8, "l_leg1": -44, "l_leg2": -62, "r_arm1": -44, "l_arm2":  22, "l_arm1":  44, "r_arm2": 102, "tail": 28},
]


def build_pose_strips():
    for name, poses in [("walk", WALK_8), ("run", RUN_8)]:
        for half in (0, 1):
            canvas = Image.new("RGB", (1280, 640), (0, 255, 0))
            dr = ImageDraw.Draw(canvas)
            for i in range(4):
                draw_chibi_pose_figure(dr, 160 + i * 320, 565, poses[half * 4 + i])
            canvas.save(WORK_DIR / f"pose_{name}_part{half + 1}.png")
    print("Saved 4 color-coded 2.7-head chibi pose strips (8 frames each for walk & run)!")


def generate_chibi_master():
    for s in bm.STUDIOS:
        bm.free_engine_vram(s)
    ref_id = bm.upload_ref(MOSS_STUDIO, CLEAN_SINGLE)
    pos = (
        "单个独立游戏角色像素立绘，严格纯侧面朝向右方（side profile facing right），站立待机姿态，居中构图。"
        "严格2.5头身可爱Q版二次元比例（头部圆润较大占总身高约38%，身体小巧紧凑，腿短可爱，类似《明日方舟》Q版基建小人与《蔚蓝/东来》精致低分辨率原生像素画）。"
        "严格还原图1《明日方舟》霜叶外观：银白中短发、黑色带KEE白字毛线帽配黑狐耳（耳内暗红）、红色头戴耳机、红色大眼睛、完整露出脸颊下巴与小嘴（绝对不戴口罩、绝对不戴黑色面罩）、红黑拼色宽松冬装连帽外套、灰色内搭、深灰黑色裤袜（整条裤袜颜色统一深炭黑）配红色小X护膝、黑色短靴、蓬松银灰黑尖大狐尾，双手空手无武器。"
        "风格要求：干净纯正的16-bit/32-bit原生像素画，大块平整色块（2档赛璐璐明暗），干净统一的1px深色像素外轮廓，零杂点、零碎裂噪点、零抗锯齿模糊。"
        "背景100%纯平亮荧光绿（#00FF00），无阴影、无文字、无边框。"
    )
    payload = {
        "positive": pos,
        "width": 768,
        "height": 768,
        "steps": 10,
        "cfg": 1,
        "turbo": 1,
        "seed": 7701,
        "references": [
            {"file": ref_id, "label": "主角霜叶的配色与服饰元素参考（不要复制高瘦身材，必须改画成2.5头身可爱Q版；不要戴口罩，完整露脸）"},
        ],
    }
    raw_bytes, elapsed = v5.submit_and_wait_exact(MOSS_STUDIO, payload, timeout_sec=120)
    out = WORK_DIR / "chibi_master_raw.png"
    out.write_bytes(raw_bytes)
    print(f"Generated 2.5-head chibi master in {elapsed}s -> {out}")


if __name__ == "__main__":
    build_pose_strips()
    generate_chibi_master()
