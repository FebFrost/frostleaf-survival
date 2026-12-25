import json
import sys
import time
import urllib.request
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm
import run_moss_multiref as mv

PROJ = bm.PROJ
DOCX_REFS = PROJ / "assets_raw" / "docx_refs"
WORK_DIR = PROJ / "assets_raw" / "moss_v4_work"
OUT_ROOT = bm.OUT_ROOT
MANIFEST_PATH = OUT_ROOT / "manifest.json"
MOSS_STUDIO = next(s for s in bm.STUDIOS if s["id"] == "moss")


def submit_and_wait_exact(studio: dict, payload: dict, timeout_sec: int = 180) -> tuple[bytes, float]:
    """Submit to studio /render and poll ComfyUI /history/<prompt_id> so we NEVER grab another job's file!"""
    sp = studio["studio_port"]
    ep = studio["engine_port"]
    prefix = studio["engine_prefix"]
    base = f"http://127.0.0.1:{sp}"
    t0 = time.time()
    resp = bm.http_json(f"{base}/render", f"127.0.0.1:{sp}", origin=base, payload=payload, timeout=30)
    if "error" in resp:
        raise RuntimeError(f"Render error: {resp['error']}")
    pid = resp["prompt_id"]
    print(f"  Submitted exact prompt_id={pid}...")

    deadline = t0 + timeout_sec
    while time.time() < deadline:
        time.sleep(1.5)
        try:
            with bm.OPENER.open(f"http://127.0.0.1:{ep}{prefix}history/{pid}", timeout=10) as r:
                hist = json.load(r)
        except Exception:
            continue
        if pid not in hist:
            continue
        job = hist[pid]
        if job.get("status", {}).get("status_str") == "error":
            raise RuntimeError(f"Job {pid} errored")
        outputs = job.get("outputs", {})
        for node_out in outputs.values():
            imgs = node_out.get("images", [])
            if imgs:
                fname = imgs[0]["filename"]
                elapsed = round(time.time() - t0, 1)
                req = urllib.request.Request(f"{base}/image?name={fname}", headers={"Host": f"127.0.0.1:{sp}"})
                with bm.OPENER.open(req, timeout=30) as ir:
                    data = ir.read()
                print(f"  Exact match {pid} -> {fname} in {elapsed}s")
                return data, elapsed
    raise TimeoutError(f"Timeout waiting for exact prompt_id={pid}")


def main():
    # Use clean single character image1.png (official E1 art, clean silhouette, no white borders)
    # + clean_frostleaf_single.png for exact KEE hat & knee guards!
    ref1 = bm.upload_ref(MOSS_STUDIO, DOCX_REFS / "image1.png")
    ref2 = bm.upload_ref(MOSS_STUDIO, WORK_DIR / "clean_frostleaf_single.png")

    out_dir = OUT_ROOT / "moss_v4_clean"
    out_dir.mkdir(exist_ok=True)

    entry = {
        "id": "moss_v4_clean",
        "name": "MOSS v5 · 霜叶精一+三视图纯净版（无武器 · 严格朝右）",
        "type": "local",
        "supportsRef": True,
        "params": "1280×640 · 10 steps · CFG 1 · 精确 prompt_id 多图参考",
        "walk": {},
        "run": {},
    }

    for act in ("walk", "run"):
        is_walk = act == "walk"
        act_desc = (
            "4帧循环行走动画（全部严格纯右侧面朝右行走，不要画正面！从左到右：第1帧右脚向前迈步左臂前摆；第2帧重心下沉双腿交错；第3帧左脚向前迈步右臂前摆；第4帧抬脚过渡回到第1帧）"
            if is_walk
            else "4帧循环高速冲刺奔跑动画（全部严格纯右侧面朝右疾跑，身体明显前倾，不要画正面！从左到右：第1帧右腿大步前跨腾空冲刺；第2帧前脚着地缓冲；第3帧左腿大步前跨腾空冲刺；第4帧后蹬腾空过渡，红黑外套下摆与蓬松银尾向后飘扬）"
        )
        pos = (
            f"2D横版动作游戏高清二次元像素精灵表（Sprite Sheet），单行1×4水平等距排列4个角色帧。"
            f"重要构图约束：4个角色全部必须严格纯侧视、100%朝向右方（right-facing profile），绝对不能出现正面站立帧，绝对不能朝左，4帧的红黑外套颜色、发型、身高与脚底基线完全一致不发生变色。"
            f"角色严格还原图1和图2的《明日方舟》霜叶：银白短发、黑色带KEE字样毛线帽与黑狐耳（耳内暗红）、红色头戴耳机、红色袖子配黑色衣身的红黑宽松冬装帽衫、黑偏红裤袜带红色小X护膝、黑色系带作战短靴、蓬松银灰黑尖大狐尾、红瞳，双手空手绝对不携带任何武器或斧头，无背包。"
            f"画风：3.5头身精致高密HD-2D像素画（类似Eastward与合金弹头），清晰深色1px像素描边，干净赛璐璐色块。"
            f"动作：{act_desc}。4帧之间留出充足间距绝不重叠。"
            f"背景必须是100%纯平亮荧光绿（#00FF00），无渐变、无网格线、无地面阴影、无文字、无任何设定集边框。"
        )
        payload = {
            "positive": pos,
            "width": 1280,
            "height": 640,
            "steps": 10,
            "cfg": 1,
            "turbo": 1,
            "seed": 9501 if is_walk else 9502,
            "references": [
                {"file": ref1, "label": "主角霜叶整体人设、红黑外套配色、银发黑狐耳、红耳机与毛绒银黑大狐尾（忽略其手中的长柄武器，生成时必须空手）"},
                {"file": ref2, "label": "主角霜叶的黑色KEE毛线帽、黑偏红裤袜、膝盖红X护膝与黑色短靴细节（忽略其正面站姿，生成时4帧全部必须严格侧面朝右）"},
            ],
        }
        raw_bytes, elapsed = submit_and_wait_exact(MOSS_STUDIO, payload, timeout_sec=180)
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

    bm.free_engine_vram(MOSS_STUDIO)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    filtered = [m for m in manifest["models"] if m["id"] != "moss_v4_clean"]
    baseline = [m for m in filtered if m["id"] == "baseline"]
    others = [m for m in filtered if m["id"] != "baseline"]
    manifest["models"] = baseline + [entry] + others
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("MOSS v5 EXACT COMPLETE!")


if __name__ == "__main__":
    main()
