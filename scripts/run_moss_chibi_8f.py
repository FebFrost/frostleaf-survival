import json
import math
import sys
import time
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm
import run_moss_v5_exact as v5

PROJ = bm.PROJ
WORK = PROJ / "assets_raw" / "moss_chibi_8f"
WORK.mkdir(parents=True, exist_ok=True)
MOSS = next(s for s in bm.STUDIOS if s["id"] == "moss")
MASTER_PATH = WORK / "chibi_master_final.png"


def draw_chibi_pose_figure(draw: ImageDraw.ImageDraw, cx: int, ground_y: int, pose: dict):
    """
    2.5-head chibi side-view mannequin strictly matching chibi_master_final.png proportions.
    Color-coded limbs so MOSS clearly separates near (right) vs far (left) limbs:
      - Far leg (Left): deep purple (#6b3fa0)
      - Near leg (Right): bright cyan (#1e90ff)
      - Far arm (Left): dark brown (#7a4b2a)
      - Near arm (Right): bright orange (#ff8c1a)
    """
    lean = pose["lean"]
    thigh_len = 56
    shin_len = 56

    def compute_foot_y(hip_y, a1, a2):
        r1 = math.radians(a1)
        r2 = math.radians(a2)
        return hip_y + math.cos(r1) * thigh_len + math.cos(r2) * shin_len + 14

    # Ground-lock lowest foot to ground_y - lift (prevents accidental foot sink / jitter!)
    lift = pose.get("lift", 0)
    raw_hip_y = ground_y - 118
    lowest_raw = max(
        compute_foot_y(raw_hip_y, pose["r_leg1"], pose["r_leg2"]),
        compute_foot_y(raw_hip_y, pose["l_leg1"], pose["l_leg2"]),
    )
    hip_y = raw_hip_y + (ground_y - lift - lowest_raw)
    hip_x = cx

    sh_x = hip_x + int(lean * 38)
    sh_y = hip_y - 84
    head_cx = sh_x + int(lean * 20)
    head_cy = sh_y - 90
    head_r = 86  # Big 2.5-head chibi head matching chibi_master_final.png

    def limb(x0, y0, ang1, l1, ang2, l2, col, w_px, is_leg=False):
        r1 = math.radians(ang1)
        kx = x0 + math.sin(r1) * l1
        ky = y0 + math.cos(r1) * l1
        r2 = math.radians(ang2)
        fx = kx + math.sin(r2) * l2
        fy = ky + math.cos(r2) * l2
        draw.line([(x0, y0), (kx, ky)], fill=col, width=w_px)
        draw.ellipse([kx - w_px // 2, ky - w_px // 2, kx + w_px // 2, ky + w_px // 2], fill=col)
        draw.line([(kx, ky), (fx, fy)], fill=col, width=w_px)
        if is_leg:
            # Clear forward-pointing boot silhouette
            draw.rounded_rectangle([fx - w_px * 0.5, fy - w_px * 0.35, fx + w_px * 1.05, fy + w_px * 0.55], radius=6, fill=col)
        else:
            draw.ellipse([fx - w_px * 0.55, fy - w_px * 0.55, fx + w_px * 0.55, fy + w_px * 0.55], fill=col)

    # Tail plume behind hip
    tail_lift = pose.get("tail", 0)
    draw.polygon([
        (hip_x - 16, hip_y - 2),
        (hip_x - 102, hip_y - 12 - tail_lift),
        (hip_x - 118, hip_y + 34 - tail_lift),
        (hip_x - 42, hip_y + 42),
    ], fill=(195, 195, 205), outline=(45, 45, 55))

    # 1. Far arm (Left) & Far leg (Left)
    limb(sh_x - 4, sh_y + 14, pose["l_arm1"], 44, pose["l_arm2"], 40, (122, 75, 42), 20)
    limb(hip_x - 6, hip_y, pose["l_leg1"], thigh_len, pose["l_leg2"], shin_len, (107, 63, 160), 26, is_leg=True)

    # 2. Compact chibi torso + small backpack silhouette
    draw.rectangle([sh_x - 52, sh_y - 6, sh_x - 22, hip_y - 8], fill=(95, 98, 108), outline=(40, 42, 50))
    draw.polygon([
        (sh_x - 28, sh_y - 8),
        (sh_x + 30, sh_y - 8),
        (hip_x + 34, hip_y + 12),
        (hip_x - 32, hip_y + 12),
    ], fill=(135, 138, 148), outline=(40, 42, 50))

    # 3. Near leg (Right)
    limb(hip_x + 6, hip_y, pose["r_leg1"], thigh_len, pose["r_leg2"], shin_len, (30, 144, 255), 26, is_leg=True)

    # 4. Big 2.5-head Chibi Head + Fox Ears facing RIGHT
    draw.ellipse(
        [head_cx - head_r, head_cy - head_r, head_cx + head_r, head_cy + head_r],
        fill=(232, 228, 222),
        outline=(40, 42, 50),
        width=4,
    )
    draw.polygon([(head_cx - 32, head_cy - 70), (head_cx - 8, head_cy - 150), (head_cx + 18, head_cy - 72)], fill=(60, 62, 72))
    draw.polygon([(head_cx + 12, head_cy - 68), (head_cx + 42, head_cy - 144), (head_cx + 56, head_cy - 64)], fill=(60, 62, 72))
    # Clear right-facing eye dot
    draw.ellipse([head_cx + 38, head_cy - 10, head_cx + 58, head_cy + 16], fill=(210, 45, 55))

    # 5. Near arm (Right)
    limb(sh_x + 4, sh_y + 14, pose["r_arm1"], 44, pose["r_arm2"], 40, (255, 140, 26), 20)


# Authentic 8-frame Richard Williams Walk Cycle (distinct scissor stride + mirror half 2!)
WALK_8 = [
    # Half 1: Right leg leads forward (Contact -> Down -> Passing -> High Point)
    {"lift": 0,  "lean": 0.08, "r_leg1":  40, "r_leg2":  28, "l_leg1": -34, "l_leg2": -48, "r_arm1": -32, "r_arm2": -16, "l_arm1":  34, "l_arm2":  48, "tail": 0},
    {"lift": 0,  "lean": 0.10, "r_leg1":  18, "r_leg2":   4, "l_leg1": -20, "l_leg2": -64, "r_arm1": -20, "r_arm2":  -4, "l_arm1":  22, "l_arm2":  36, "tail": -6},
    {"lift": 0,  "lean": 0.08, "r_leg1":  -4, "r_leg2":  -6, "l_leg1":  26, "l_leg2": -22, "r_arm1":   4, "r_arm2":  14, "l_arm1":  -4, "l_arm2":  10, "tail": 2},
    {"lift": 4,  "lean": 0.06, "r_leg1": -24, "r_leg2": -34, "l_leg1":  46, "l_leg2":   8, "r_arm1":  24, "r_arm2":  38, "l_arm1": -22, "l_arm2": -10, "tail": 8},
    # Half 2: Exact mirror swap — Left leg leads forward (Contact -> Down -> Passing -> High Point)
    {"lift": 0,  "lean": 0.08, "r_leg1": -34, "r_leg2": -48, "l_leg1":  40, "l_leg2":  28, "r_arm1":  34, "r_arm2":  48, "l_arm1": -32, "l_arm2": -16, "tail": 0},
    {"lift": 0,  "lean": 0.10, "r_leg1": -20, "r_leg2": -64, "l_leg1":  18, "l_leg2":   4, "r_arm1":  22, "r_arm2":  36, "l_arm1": -20, "l_arm2":  -4, "tail": -6},
    {"lift": 0,  "lean": 0.08, "r_leg1":  26, "r_leg2": -22, "l_leg1":  -4, "l_leg2":  -6, "r_arm1":  -4, "r_arm2":  10, "l_arm1":   4, "l_arm2":  14, "tail": 2},
    {"lift": 4,  "lean": 0.06, "r_leg1":  46, "r_leg2":   8, "l_leg1": -24, "l_leg2": -34, "r_arm1": -22, "r_arm2": -10, "l_arm1":  24, "l_arm2":  38, "tail": 8},
]

# Authentic 8-frame Dynamic Sprint Run Cycle (wide stride + airborne phase + mirror half 2!)
RUN_8 = [
    # Half 1: Right leg lead sprint
    {"lift": 18, "lean": 0.34, "r_leg1":  62, "r_leg2":  20, "l_leg1": -54, "l_leg2": -86, "r_arm1": -54, "r_arm2":  16, "l_arm1":  50, "l_arm2": 108, "tail": 24},
    {"lift": 0,  "lean": 0.30, "r_leg1":  26, "r_leg2":  -6, "l_leg1": -24, "l_leg2": -96, "r_arm1": -24, "r_arm2":  44, "l_arm1":  24, "l_arm2":  88, "tail": 8},
    {"lift": 4,  "lean": 0.28, "r_leg1": -14, "r_leg2": -28, "l_leg1":  32, "l_leg2": -48, "r_arm1":  12, "r_arm2":  78, "l_arm1": -12, "l_arm2":  52, "tail": 14},
    {"lift": 24, "lean": 0.36, "r_leg1": -46, "r_leg2": -66, "l_leg1":  66, "l_leg2":  -6, "r_arm1":  46, "r_arm2": 104, "l_arm1": -46, "l_arm2":  22, "tail": 30},
    # Half 2: Exact mirror swap — Left leg lead sprint
    {"lift": 18, "lean": 0.34, "r_leg1": -54, "r_leg2": -86, "l_leg1":  62, "l_leg2":  20, "r_arm1":  50, "r_arm2": 108, "l_arm1": -54, "l_arm2":  16, "tail": 24},
    {"lift": 0,  "lean": 0.30, "r_leg1": -24, "r_leg2": -96, "l_leg1":  26, "l_leg2":  -6, "r_arm1":  24, "r_arm2":  88, "l_arm1": -24, "l_arm2":  44, "tail": 8},
    {"lift": 4,  "lean": 0.28, "r_leg1":  32, "r_leg2": -48, "l_leg1": -14, "l_leg2": -28, "r_arm1": -12, "r_arm2":  52, "l_arm1":  12, "l_arm2":  78, "tail": 14},
    {"lift": 24, "lean": 0.36, "r_leg1":  66, "r_leg2":  -6, "l_leg1": -46, "l_leg2": -66, "r_arm1": -46, "r_arm2":  22, "l_arm1":  46, "l_arm2": 104, "tail": 30},
]


def build_pose_strips():
    for name, poses in [("walk", WALK_8), ("run", RUN_8)]:
        for half in (0, 1):
            canvas = Image.new("RGB", (1280, 640), (0, 255, 0))
            dr = ImageDraw.Draw(canvas)
            for i in range(4):
                draw_chibi_pose_figure(dr, 160 + i * 320, 575, poses[half * 4 + i])
            out = WORK / f"pose_{name}_part{half + 1}.png"
            canvas.save(out)
    print("Built 4 refined 2.5-head chibi pose strips!")


def generate_sheets():
    for s in bm.STUDIOS:
        bm.free_engine_vram(s)

    master_ref = bm.upload_ref(MOSS, MASTER_PATH)
    common_char = (
        "角色外观100%严格复刻图1的2.5头身可爱Q版原生像素霜叶："
        "清爽完整的白皙小脸（清晰露出脸颊、小鼻、平静小嘴和圆下巴）、红瞳、银白齐肩短发、黑色KEE白字毛线帽配一对竖起黑狐耳（耳内红白）、"
        "红色头戴耳机、红袖黑身宽松连帽冬装外套、深暗褐黑色连裤袜（两条腿袜色全程统一深暗黑褐、绝不变成红色）配膝盖小红X、黑红底作战短靴、蓬松银白黑尾大狐尾、小型深色战术背包，双手空手。"
        "像素画风100%保持图1的硬朗大颗粒原生32-bit像素块质感、干净统一的1px深色描边与2档平整色块，零模糊、零杂点。"
    )
    common_pose_rule = (
        "严格遵循图2中从左到右4个位置的角色姿态、双腿前后跨度、抬脚高度与身体前倾角，"
        "把图2的彩色动作人偶完全替换成图1身穿真实红黑冬装外套与深暗褐黑裤袜的Q版像素霜叶（绝不要在成图中出现图2的蓝色、紫色、橙色或棕色人偶色块！）。"
        "全部4帧严格纯侧面朝向右方（right-facing side profile），4帧头部大小、身高比例、像素块颗粒度与配色完全一致，彼此留足间距绝不重叠。"
        "背景100%纯平亮荧光绿（#00FF00），无阴影、无网格线、无文字、无边框。"
    )

    jobs = [
        (
            "walk_part1",
            WORK / "pose_walk_part1.png",
            None,
            "2D横版像素游戏1×4水平序列帧精灵表（8帧循环行走动画的前4帧：F1右腿大步前跨着地、F2右腿支撑缓冲左脚后抬、F3左腿前摆经过、F4右腿后蹬左腿高抬迈出）。"
            + common_char + common_pose_rule,
            9101,
        ),
        (
            "walk_part2",
            WORK / "pose_walk_part2.png",
            "walk_part1",
            "2D横版像素游戏1×4水平序列帧精灵表（8帧循环行走动画的后4帧：与前4帧严格左右腿镜像交替，F5左腿大步前跨着地、F6左腿支撑缓冲右脚后抬、F7右腿前摆经过、F8左腿后蹬右腿高抬迈出）。"
            "严格保持与图3完全一致的人物身高、头部大小、红黑外套与深暗褐黑裤袜配色以及像素块颗粒大小。"
            + common_char + common_pose_rule,
            9102,
        ),
        (
            "run_part1",
            WORK / "pose_run_part1.png",
            None,
            "2D横版像素游戏1×4水平序列帧精灵表（8帧循环高速冲刺奔跑动画的前4帧：身体明显前倾，F1右腿大幅前跨左腿后甩腾空、F2右脚着地压缩缓冲、F3左腿屈膝前摆推进、F4右腿后蹬左腿大幅前跨腾空，大狐尾向后飘起）。"
            + common_char + common_pose_rule,
            9201,
        ),
        (
            "run_part2",
            WORK / "pose_run_part2.png",
            "run_part1",
            "2D横版像素游戏1×4水平序列帧精灵表（8帧循环高速冲刺奔跑动画的后4帧：与前4帧严格左右腿镜像交替，身体明显前倾，F5左腿大幅前跨右腿后甩腾空、F6左脚着地压缩缓冲、F7右腿屈膝前摆推进、F8左腿后蹬右腿大幅前跨腾空，大狐尾向后飘起）。"
            "严格保持与图3完全一致的人物身高、头部大小、红黑外套与深暗褐黑裤袜配色以及像素块颗粒大小。"
            + common_char + common_pose_rule,
            9202,
        ),
    ]

    timings = {}
    for name, pose_path, anchor_name, prompt, seed in jobs:
        pose_ref = bm.upload_ref(MOSS, pose_path)
        refs = [
            {"file": master_ref, "label": "图1：唯一的角色外观、露脸五官、2.5头身Q版比例、红黑冬装与深暗褐黑裤袜、以及原生大像素块风格参考"},
            {"file": pose_ref, "label": "图2：4帧动作骨架姿态参考（蓝=近侧右腿、紫=远侧左腿、橙=右臂、棕=左臂，请完全替换成图1角色真实服装颜色）"},
        ]
        if anchor_name:
            anchor_ref = bm.upload_ref(MOSS, WORK / f"{anchor_name}_raw.png")
            refs.append({
                "file": anchor_ref,
                "label": "图3：前半段4帧成图（仅锁定人物大小、像素颗粒、光影与服装配色100%统一，动作严格按图2左右腿交替绘制）",
            })

        payload = {
            "positive": prompt,
            "width": 1280,
            "height": 640,
            "steps": 10,
            "cfg": 1,
            "turbo": 1,
            "seed": seed,
            "references": refs,
        }
        raw_bytes, elapsed = v5.submit_and_wait_exact(MOSS, payload, timeout_sec=150)
        out = WORK / f"{name}_raw.png"
        out.write_bytes(raw_bytes)
        timings[name] = elapsed
        print(f"  -> Saved {out.name} in {elapsed}s")

    bm.free_engine_vram(MOSS)
    (WORK / "timings.json").write_text(json.dumps(timings, indent=2), encoding="utf-8")
    print("All 4 pose-guided 8-frame chibi raw sheets generated:", timings)


if __name__ == "__main__":
    build_pose_strips()
    generate_sheets()
