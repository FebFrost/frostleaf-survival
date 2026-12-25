import json
import sys
import time
from pathlib import Path
from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm

PROJ = bm.PROJ
DOCX_REFS = PROJ / "assets_raw" / "docx_refs"
WORK_DIR = PROJ / "assets_raw" / "moss_v2_work"
WORK_DIR.mkdir(parents=True, exist_ok=True)
OUT_ROOT = bm.OUT_ROOT
MANIFEST_PATH = OUT_ROOT / "manifest.json"
MOSS_STUDIO = next(s for s in bm.STUDIOS if s["id"] == "moss")


def prepare_reference_inputs():
    """Prepare clean crops of official turnaround sheets + crisp 1x4 pose silhouette guide strips."""
    # 1. Official turnaround sheet (image5.png)
    ref_turnaround = WORK_DIR / "ref_turnaround.png"
    Image.open(DOCX_REFS / "image5.png").convert("RGB").save(ref_turnaround)

    # 2. Official anime side-view sheet (left half of image6.png)
    im6 = Image.open(DOCX_REFS / "image6.png").convert("RGB")
    ref_anime_side = WORK_DIR / "ref_anime_side.png"
    im6.crop((0, 0, im6.width // 2, im6.height)).save(ref_anime_side)

    # 3. Clean 1x4 neutral silhouette pose guides (from verified game baseline walk/run cycles)
    # Render on bright neon green (#00FF00) as clean high-contrast grey/charcoal pose mannequins
    # so MOSS borrows ONLY pose/gait/spacing/baseline without copying old pixel artifacts!
    pose_paths = {}
    for act in ("walk", "run"):
        strip = Image.new("RGB", (1280, 640), (0, 255, 0))
        cell_w = 320
        for i in range(4):
            src = PROJ / "public" / "assets" / "characters" / f"frostleaf_{act}_{i}.png"
            im = Image.open(src).convert("RGBA")
            # Convert to clean neutral dark-slate mannequin preserving exact limb separation & silhouette
            gray = ImageOps.grayscale(im)
            mannequin = Image.new("RGBA", im.size, (0, 0, 0, 0))
            gpx = gray.load()
            ipx = im.load()
            mpx = mannequin.load()
            for y in range(im.height):
                for x in range(im.width):
                    a = ipx[x, y][3]
                    if a > 25:
                        v = int(68 + (gpx[x, y] / 255.0) * 115)
                        mpx[x, y] = (v, v, v + 8, 255)
            # Scale 3.6x cleanly with foot baseline fixed at y=560
            nw, nh = int(im.width * 3.8), int(im.height * 3.8)
            rs = mannequin.resize((nw, nh), Image.Resampling.NEAREST)
            ox = i * cell_w + (cell_w - nw) // 2
            oy = 560 - int(112 * 3.8)
            strip.paste(rs, (ox, oy), rs)
        p = WORK_DIR / f"pose_{act}.png"
        strip.save(p)
        pose_paths[act] = p
    return ref_turnaround, ref_anime_side, pose_paths


def run_moss_variant(variant_id: str, variant_name: str, use_pose_guide: bool, ref1_id: str, ref2_id: str, pose_ref_ids: dict):
    out_dir = OUT_ROOT / variant_id
    out_dir.mkdir(exist_ok=True)
    entry = {
        "id": variant_id,
        "name": variant_name,
        "type": "local",
        "supportsRef": True,
        "params": "1280×640 · 10 steps · CFG 1 · 多图参考编辑",
        "walk": {},
        "run": {},
    }

    for act in ("walk", "run"):
        is_walk = act == "walk"
        refs = [
            {"file": ref1_id, "label": "主角霜叶官方完整服饰配色与元素：银白中短发、黑色带KEE字样毛线帽与黑狐耳（耳内暗红）、红色头戴耳机、红黑拼色宽松冬装连帽外套、黑偏红裤袜、黑色系带短靴、蓬松银灰黑尖大狐尾、红色菱形眼"},
            {"file": ref2_id, "label": "主角霜叶的侧面轮廓剪裁、头发层次、红黑袖子与外套下摆比例"},
        ]
        if use_pose_guide:
            refs.append({
                "file": pose_ref_ids[act],
                "label": "严格遵循此图的1行4列横向排列、每帧站位间距、角色大小比例、脚底水平基线以及4帧精确的交替迈腿与摆臂姿势（不要保留灰色人偶颜色，替换为图1图2的霜叶彩色像素画）",
            })

        if is_walk:
            act_desc = (
                "4帧连贯循环侧视行走动作（从左到右严格对应交替步态：第1帧右脚在前左脚在后、左臂前摆；第2帧双腿交错重心略沉；第3帧左脚在前右脚在后、右臂前摆；第4帧抬脚过渡回到第1帧）"
            )
        else:
            act_desc = (
                "4帧连贯循环侧视高速奔跑动作（身体明显前倾冲刺，从左到右严格对应交替步态：第1帧右腿大步前跨腾空冲刺；第2帧前脚着地缓冲；第3帧左腿大步前跨腾空冲刺；第4帧后蹬过渡，红黑外套下摆与毛绒银尾向后飘扬）"
            )

        pose_clause = "严格对齐图3的4帧人物位置、大小与每一帧的四肢迈步姿势，仅将人偶重绘为彩色高清像素霜叶。" if use_pose_guide else "4个角色水平等距排列、互不重叠，严格统一身高与脚底水平基线。"

        pos = (
            f"2D横版动作游戏高品质二次元像素精灵表（Sprite Sheet），单行1×4共4个独立角色帧，严格纯侧视全部朝向右方。"
            f"角色严格忠实还原图1和图2的《明日方舟》霜叶造型：银白短发、黑色KEE毛线帽配黑狐耳、红色耳机、红黑拼色宽松冬装外套、黑色偏红连裤袜、黑色作战短靴、蓬松银灰黑尖狐尾、红色眼睛，空手不携带任何武器或斧头，无多余背包。"
            f"画风：3.5头身精致高密HD-2D像素画（类似Eastward与合金弹头），清晰深色1px像素外轮廓，干净2-3档赛璐璐明暗色块，无模糊抗锯齿。"
            f"动作：{act_desc}。{pose_clause}"
            f"背景必须是100%纯平亮荧光绿（#00FF00），无渐变、无网格线、无地面阴影、无文字编号。"
        )

        payload = {
            "positive": pos,
            "width": 1280,
            "height": 640,
            "steps": 10,
            "cfg": 1,
            "turbo": 1,
            "seed": (9101 if is_walk else 9102) if not use_pose_guide else (9201 if is_walk else 9202),
            "references": refs,
        }

        try:
            raw_bytes, elapsed = bm.submit_and_wait(MOSS_STUDIO, payload, timeout_sec=180)
            raw_path = out_dir / f"{act}_raw.png"
            raw_path.write_bytes(raw_bytes)
            im = Image.open(raw_path).convert("RGB")
            frames = bm.slice_4_frames(im, out_dir, act)
            entry[act] = {
                "status": "ok",
                "timeSec": elapsed,
                "frames": [f"{variant_id}/{f}" for f in frames],
                "raw": f"{variant_id}/{act}_raw.png",
                "prompt": pos,
            }
        except Exception as ex:
            print(f"  [ERR] {variant_id}/{act}: {ex}")
            entry[act] = {"status": "error", "error": str(ex), "timeSec": None, "frames": [], "raw": None, "prompt": pos}

    return entry


def main():
    for s in bm.STUDIOS:
        bm.free_engine_vram(s)

    ref1_path, ref2_path, pose_paths = prepare_reference_inputs()
    ref1_id = bm.upload_ref(MOSS_STUDIO, ref1_path)
    ref2_id = bm.upload_ref(MOSS_STUDIO, ref2_path)
    pose_ref_ids = {act: bm.upload_ref(MOSS_STUDIO, p) for act, p in pose_paths.items()}
    print("Uploaded all multi-ref inputs to MOSS Image!")

    e_v2 = run_moss_variant("moss_v2_official", "MOSS v2 · 官方三视图多参考（无武器纯净）", False, ref1_id, ref2_id, pose_ref_ids)
    e_v3 = run_moss_variant("moss_v3_pose", "MOSS v3 · 官方三视图 + 步态姿势锁定", True, ref1_id, ref2_id, pose_ref_ids)

    bm.free_engine_vram(MOSS_STUDIO)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    # Insert MOSS v3 and MOSS v2 right at the top after baseline so comparison is instant!
    existing = [m for m in manifest["models"] if m["id"] not in ("moss_v2_official", "moss_v3_pose")]
    baseline = [m for m in existing if m["id"] == "baseline"]
    others = [m for m in existing if m["id"] != "baseline"]
    manifest["models"] = baseline + [e_v3, e_v2] + others
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("MOSS v2 & v3 COMPLETE and added to compare/manifest.json!")


if __name__ == "__main__":
    main()
