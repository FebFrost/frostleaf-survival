import json
import sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm
import run_moss_v5_exact as v5
import run_moss_perframe_8f as pf_desc
import quantize_chibi_8f as q

PROJ = bm.PROJ
WORK = PROJ / "assets_raw" / "moss_chibi_8f"
PF = WORK / "perframe"
MOSS = next(s for s in bm.STUDIOS if s["id"] == "moss")


def run_1ref_16frames():
    for s in bm.STUDIOS:
        bm.free_engine_vram(s)

    timings = {"walk": 0.0, "run": 0.0}
    for act, descs, seed in [
        ("walk", pf_desc.WALK_DESCS, 9801),
        ("run", pf_desc.RUN_DESCS, 9801),
    ]:
        sheet_2x4 = Image.new("RGB", (1280, 896), (0, 255, 0))
        for i, desc in enumerate(descs):
            draft_path = PF / f"draft_{act}_{i}.png"
            ref_id = bm.upload_ref(MOSS, draft_path)
            pos = (
                f"画面正中央单个独立的2D像素游戏角色全身立绘（严格只有1个角色居中，纯侧面朝向右方，{desc}）。"
                "100%严格保持图1这一单个角色的位置、大小、2.5头身Q版比例、露脸白皙小脸、红瞳、KEE白字黑毛线帽配黑狐耳（耳内红白）、红耳机、红袖黑身外套、深色小背包、双腿统一深暗褐黑连裤袜配红X护膝（两条腿袜色全程统一深褐黑绝不变红或露肤）、黑红短靴与银黑大狐尾配色。"
                "将图1角色自然顺滑地呈现为无缝手绘原生32-bit像素画：膝盖弯曲、脚踝与短靴着地角度、袖口和衣摆衔接流畅自然，大颗粒干净平涂像素块与1px深色描边，零杂点。"
                "背景100%纯平亮荧光绿（#00FF00），无阴影、无文字、无边框。"
            )
            payload = {
                "positive": pos,
                "width": 512,
                "height": 512,
                "steps": 10,
                "cfg": 1,
                "turbo": 1,
                "seed": seed,
                "references": [
                    {"file": ref_id, "label": "居中单人Q版像素角色（严格保持单个居中角色、深褐黑连裤袜与当前腿部前后跨度动作，仅让关节和动作自然流畅）"},
                ],
            }
            raw_bytes, el = v5.submit_and_wait_exact(MOSS, payload, timeout_sec=120)
            out_path = PF / f"moss1ref_{act}_{i}.png"
            out_path.write_bytes(raw_bytes)
            timings[act] = round(timings[act] + el, 1)
            print(f"  [1ref {act} F{i+1}/8] {el}s -> {out_path.name}")

            # Assemble cleanly into 1280x896 (each 512x512 -> 320x320 centered in 320x448 cell)
            im = Image.open(out_path).convert("RGB").resize((320, 320), Image.NEAREST)
            r, c = divmod(i, 4)
            sheet_2x4.paste(im, (c * 320, r * 448 + 64))

        out_sheet = WORK / f"moss1ref_{act}_2x4.png"
        sheet_2x4.save(out_sheet)
        print(f"Assembled {out_sheet.name} (total {timings[act]}s)")

    bm.free_engine_vram(MOSS)
    (WORK / "timings_1ref.json").write_text(json.dumps(timings, indent=2), encoding="utf-8")

    # Immediately quantize onto 80x80 native grid + locked 21-color Frostleaf palette & register in manifest!
    q.process_all(
        WORK / "moss1ref_walk_2x4.png",
        WORK / "moss1ref_run_2x4.png",
        source_tag="moss_1ref_perframe_80px",
        entry_id="moss_chibi_8f_ai",
        entry_name="MOSS Chibi 8F AI精修 · 2.5头身无口罩 + 骨骼逐帧重绘 + 80×80原生锁色（主推）",
        entry_params="8帧 · 2D骨骼草稿逐帧引导 MOSS 512×512 单图重绘 + 80×80对比度池化 + 21色调色板锁定",
        insert_pos=1,
        time_walk=timings["walk"],
        time_run=timings["run"],
    )
    print("ALL DONE! Both 8-frame chibi entries are live!")


if __name__ == "__main__":
    run_1ref_16frames()
