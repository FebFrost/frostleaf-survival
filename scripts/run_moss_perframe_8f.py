import json
import sys
import time
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm
import run_moss_v5_exact as v5
import build_puppet_drafts as puppet

PROJ = bm.PROJ
WORK = PROJ / "assets_raw" / "moss_chibi_8f"
PERFRAME_DIR = WORK / "perframe"
PERFRAME_DIR.mkdir(parents=True, exist_ok=True)
MOSS = next(s for s in bm.STUDIOS if s["id"] == "moss")
MASTER_PATH = WORK / "chibi_master_final.png"

WALK_DESCS = [
    "行走第1帧（右腿在前着地）：右腿大幅向前迈出着地，左腿向后伸直蹬离地面，双腿呈清晰剪刀状前后分开；右臂向后摆、左臂向前摆。",
    "行走第2帧（右腿支撑缓冲）：右腿垂直踩稳地面微微屈膝承重，左腿在后方明显屈膝向后勾起小腿离地；右臂在身侧微后、左臂在前。",
    "行走第3帧（双腿交错经过）：右腿垂直支撑站稳，左腿屈膝收拢从右腿内侧向前摆过，双腿在身体正下方交错重叠；双臂靠近身体交错。",
    "行走第4帧（右腿后蹬抬步）：右腿向后蹬地推进，左腿明显向前抬膝伸出准备落地，身体略微上提；右臂前摆、左臂后摆。",
    "行走第5帧（左腿在前着地）：左腿（偏暗远侧腿）大幅向前迈出着地，右腿（较亮近侧腿）向后伸直蹬离地面，双腿呈清晰剪刀状前后分开；右臂向前摆、左臂向后摆。",
    "行走第6帧（左腿支撑缓冲）：左腿垂直踩稳地面微微屈膝承重，右腿在后方明显屈膝向后勾起小腿离地；右臂在前、左臂在后。",
    "行走第7帧（双腿交错经过）：左腿垂直支撑站稳，右腿屈膝收拢从左腿外侧向前摆过，双腿在身体正下方交错重叠；双臂靠近身体交错。",
    "行走第8帧（左腿后蹬抬步）：左腿向后蹬地推进，右腿明显向前抬膝伸出准备落地，身体略微上提；右臂后摆、左臂前摆。",
]

RUN_DESCS = [
    "高速冲刺奔跑第1帧（右腿前跨腾空）：身体明显前倾，右腿大幅向前跨出，左腿向后大幅甩起屈膝腾空，双腿跨度极大；右臂后摆、左臂前摆，大狐尾向后飘扬。",
    "高速冲刺奔跑第2帧（右脚着地压缩）：身体前倾，右脚着地屈膝缓冲承重，左小腿向后高高勾起，重心下沉蓄力；大狐尾水平后摆。",
    "高速冲刺奔跑第3帧（蹬地过渡前摆）：身体前倾，右腿向后蹬地发力，左腿屈膝向前快速提膝穿过身体下方；双臂交错摆动。",
    "高速冲刺奔跑第4帧（右腿后蹬腾空换步）：身体明显前倾腾空，右腿向后充分蹬直，左腿大幅向前高抬伸出准备跨步；右臂前摆、左臂后摆，大狐尾高高后扬。",
    "高速冲刺奔跑第5帧（左腿前跨腾空）：身体明显前倾，左腿（偏暗远侧腿）大幅向前跨出，右腿（较亮近侧腿）向后大幅甩起屈膝腾空，双腿跨度极大；右臂前摆、左臂后摆，大狐尾向后飘扬。",
    "高速冲刺奔跑第6帧（左脚着地压缩）：身体前倾，左脚着地屈膝缓冲承重，右小腿向后高高勾起，重心下沉蓄力；大狐尾水平后摆。",
    "高速冲刺奔跑第7帧（蹬地过渡前摆）：身体前倾，左腿向后蹬地发力，右腿屈膝向前快速提膝穿过身体下方；双臂交错摆动。",
    "高速冲刺奔跑第8帧（左腿后蹬腾空换步）：身体明显前倾腾空，左腿向后充分蹬直，右腿大幅向前高抬伸出准备跨步；右臂后摆、左臂前摆，大狐尾高高后扬。",
]


def run_all_perframe():
    parts = puppet.build_parts()
    for s in bm.STUDIOS:
        bm.free_engine_vram(s)

    master_ref = bm.upload_ref(MOSS, MASTER_PATH)
    common = (
        "单个居中2D横版像素游戏角色动画帧精修（画面中只能有1个完整角色，严格纯侧面朝向右方）。"
        "严格保持图1的精确动作姿势、身体前倾角、头部位置、双腿前后跨度与前后遮挡关系（绝不改变双腿角度和位置！），"
        "同时100%还原图2的2.5头身Q版霜叶外观：清爽露脸白皙小脸、红瞳、小嘴、银白齐肩短发、黑色KEE白字毛线帽配黑狐耳（耳内红白）、红耳机、红袖黑身宽松冬装外套、小型战术背包、深暗褐黑连裤袜配红X护膝（绝不变红）、黑红短靴、蓬松银黑大狐尾。"
        "精修重点：把图1的2D拼接关节草稿平滑重绘成自然连贯的原生32-bit大颗粒像素画——消除膝盖、脚踝、手臂和短裤处的旋转接缝，让弯曲的膝盖、脚掌着地/蹬地姿态和衣摆自然流畅，严格保持干净锐利的块状像素网格与1px深色描边，零模糊、零杂点。"
        "背景100%纯平亮荧光绿（#00FF00），无地面阴影、无文字、无边框。"
    )

    timings = {"walk": 0.0, "run": 0.0}
    for act, poses, descs, base_seed in [
        ("walk", puppet.WALK_8, WALK_DESCS, 9601),
        ("run", puppet.RUN_8, RUN_DESCS, 9701),
    ]:
        sheet_2x4 = Image.new("RGB", (1280, 896), (0, 255, 0))
        for i, (pose, desc) in enumerate(zip(poses, descs)):
            # Render crisp 512x512 single-character puppet draft
            draft_rgba = puppet.render_puppet_frame(parts, 512, 512, ground_y=468, scale=0.60, pose=pose)
            draft_rgb = Image.new("RGB", (512, 512), (0, 255, 0))
            draft_rgb.paste(draft_rgba, (0, 0), draft_rgba)
            draft_path = PERFRAME_DIR / f"draft_{act}_{i}.png"
            draft_rgb.save(draft_path)

            draft_ref = bm.upload_ref(MOSS, draft_path)
            payload = {
                "positive": f"{desc} {common}",
                "width": 512,
                "height": 512,
                "steps": 10,
                "cfg": 1,
                "turbo": 1,
                "seed": base_seed,  # Fixed seed across all 8 frames locks face/outfit/pixel texture!
                "references": [
                    {"file": draft_ref, "label": "图1：本帧的精确姿势草稿（严格锁定双腿前后角度、弯曲度、手臂位置和身体前倾角，仅平滑修复接缝）"},
                    {"file": master_ref, "label": "图2：唯一角色外观、2.5头身比例、露脸五官、红黑外套与深暗褐黑裤袜以及硬朗大像素块质感标准"},
                ],
            }
            raw_bytes, elapsed = v5.submit_and_wait_exact(MOSS, payload, timeout_sec=120)
            out_path = PERFRAME_DIR / f"moss_{act}_{i}.png"
            out_path.write_bytes(raw_bytes)
            timings[act] = round(timings[act] + elapsed, 1)
            print(f"  [{act} F{i+1}/8] {elapsed}s -> {out_path.name}")

            # Assemble into clean 2x4 (1280x896) contact/master sheet for quantizer
            frame_img = Image.open(out_path).convert("RGB").resize((320, 320), Image.NEAREST)
            r, c = divmod(i, 4)
            # Center inside 320x448 cell
            sheet_2x4.paste(frame_img, (c * 320, r * 448 + 64))

        sheet_2x4.save(WORK / f"moss_perframe_{act}_2x4.png")
        print(f"Assembled {act} 2x4 sheet -> moss_perframe_{act}_2x4.png (total {timings[act]}s)")

    bm.free_engine_vram(MOSS)
    (WORK / "refined_timings.json").write_text(json.dumps(timings, indent=2), encoding="utf-8")
    print("All 16 per-frame MOSS chibi frames finished!", timings)


if __name__ == "__main__":
    run_all_perframe()
