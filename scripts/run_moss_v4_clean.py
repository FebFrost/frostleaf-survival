import json
import sys
import time
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm
import run_moss_multiref as mv

PROJ = bm.PROJ
DOCX_REFS = PROJ / "assets_raw" / "docx_refs"
WORK_DIR = PROJ / "assets_raw" / "moss_v4_work"
WORK_DIR.mkdir(parents=True, exist_ok=True)
OUT_ROOT = bm.OUT_ROOT
MANIFEST_PATH = OUT_ROOT / "manifest.json"
MOSS_STUDIO = next(s for s in bm.STUDIOS if s["id"] == "moss")


def prepare_clean_single_char_ref() -> Path:
    """Crop ONLY the clean single front-facing jacketed Frostleaf figure from image5.png (zero text/borders/icons)."""
    im5 = Image.open(DOCX_REFS / "image5.png").convert("RGB")
    w, h = im5.size
    # In image5.png, the 3rd standing figure (wearing the full red-black jacket + KEE beanie + reddish-black tights)
    # sits neatly around x: 42%..58%, y: 12%..48%
    crop = im5.crop((int(w * 0.42), int(h * 0.12), int(w * 0.585), int(h * 0.47)))
    out = WORK_DIR / "clean_frostleaf_single.png"
    crop.save(out)
    return out


def main():
    for s in bm.STUDIOS:
        bm.free_engine_vram(s)

    clean_char = prepare_clean_single_char_ref()
    # Also prepare pose guides from mv
    _, _, pose_paths = mv.prepare_reference_inputs()

    ref_char_id = bm.upload_ref(MOSS_STUDIO, clean_char)
    pose_ids = {act: bm.upload_ref(MOSS_STUDIO, p) for act, p in pose_paths.items()}

    out_dir = OUT_ROOT / "moss_v4_clean"
    out_dir.mkdir(exist_ok=True)

    entry = {
        "id": "moss_v4_clean",
        "name": "MOSS v4 · 纯净单人裁切 + 步态锁定（推荐）",
        "type": "local",
        "supportsRef": True,
        "params": "1280×640 · 10 steps · CFG 1 · 单人参考+步态锁定",
        "walk": {},
        "run": {},
    }

    for act in ("walk", "run"):
        is_walk = act == "walk"
        act_desc = (
            "4帧循环侧视行走动画（严格按图2四帧的左右腿交替迈步与摆臂姿势）"
            if is_walk
            else "4帧循环侧视高速奔跑动画（严格按图2四帧的前倾冲刺与左右腿交替大跨步姿势，红黑外套下摆与毛绒银尾向后飘动）"
        )
        pos = (
            f"将图2的4个灰色人偶完整重绘为图1主角《明日方舟》霜叶的2D横版高清像素精灵表，严格保持图2的纯绿背景（#00FF00）与1行4列构图。"
            f"角色严格还原图1外观：银白短发、黑色KEE毛线帽配黑狐耳（耳内暗红）、红色耳机、红黑拼色宽松冬装外套、黑色偏红连裤袜、黑色系带作战短靴、蓬松银灰黑尖大狐尾、红瞳，双手空手不拿任何武器与斧头。"
            f"画风：3.5头身精致高密HD-2D像素画（类似Eastward与合金弹头），锐利1px深色像素描边，干净赛璐璐色块。"
            f"动作：{act_desc}。只保留纯绿背景上的这4个独立侧视角色，绝不画任何设定集边框、绝不画头像框、绝不画武器图标、绝不画文字与阴影。"
        )
        payload = {
            "positive": pos,
            "width": 1280,
            "height": 640,
            "steps": 10,
            "cfg": 1,
            "turbo": 1,
            "seed": 9401 if is_walk else 9402,
            "references": [
                {"file": ref_char_id, "label": "仅参考这位角色的完整服装配色、发型、黑狐耳KEE帽、红耳机、红黑外套、黑偏红裤袜与靴子外观"},
                {"file": pose_ids[act], "label": "严格遵循此图的纯绿底色与1行4列角色位置、大小、脚底基线和每一帧的四肢动作姿势，将灰色人偶重绘为彩色高清像素霜叶"},
            ],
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
                "frames": [f"moss_v4_clean/{f}" for f in frames],
                "raw": f"moss_v4_clean/{act}_raw.png",
                "prompt": pos,
            }
        except Exception as ex:
            print(f"  [ERR] moss_v4/{act}: {ex}")
            entry[act] = {"status": "error", "error": str(ex), "timeSec": None, "frames": [], "raw": None, "prompt": pos}

    bm.free_engine_vram(MOSS_STUDIO)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    # Replace noisy moss_v2/v3 artbook experiments or put moss_v4_clean right after baseline!
    filtered = [m for m in manifest["models"] if m["id"] not in ("moss_v4_clean", "moss_v2_official", "moss_v3_pose")]
    baseline = [m for m in filtered if m["id"] == "baseline"]
    others = [m for m in filtered if m["id"] != "baseline"]
    manifest["models"] = baseline + [entry] + others
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("MOSS v4 CLEAN DONE!")


if __name__ == "__main__":
    main()
