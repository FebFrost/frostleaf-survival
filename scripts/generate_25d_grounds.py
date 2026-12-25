import json
import time
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
OUT_DIR = PROJ / "public" / "assets" / "grounds"
RAW_DIR = PROJ / "assets_raw" / "grounds_25d_krea"

KREA_PORT = 8210
KREA_ENGINE_PORT = 8209
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))

GROUND_SPECS = [
    {
        "id": "ground_outpost",
        "seed": 5201,
        "prompt": (
            "Full-frame top-down 45-degree angled 2.5D video game walkable floor surface texture ONLY, filling 100% of the canvas edge to edge, "
            "cold post-apocalyptic winter military outpost courtyard ground: packed dark slate-grey gravel and weathered concrete flagstones dusted with windblown snow patches, "
            "subtle horizontal tire ruts and boot tracks running left to right, thin weathered concrete curb line near the very top edge, slightly larger gravel pebbles toward the bottom edge for 2.5D beat-em-up depth. "
            "Crisp HD-2D anime pixel art style like Eastward and Streets of Rage 4, muted cold blue-slate and frost white palette. "
            "NO sky, NO horizon, NO buildings, NO walls, NO fences, NO characters, NO UI, NO text."
        ),
    },
    {
        "id": "ground_forest",
        "seed": 5202,
        "prompt": (
            "Full-frame top-down 45-degree angled 2.5D video game walkable floor surface texture ONLY, filling 100% of the canvas edge to edge, "
            "frozen northern pine forest trail ground: dark frozen moss and fallen pine needles along the upper edge, a trodden muddy snowy dirt footpath running strictly horizontally left to right through the middle, "
            "scattered frosted twigs, small stones, and patchy white snowdrifts with slightly larger texture scale toward the bottom foreground for 2.5D depth. "
            "Crisp HD-2D anime pixel art style like Eastward and Metal Slug, muted pine-moss green, cold earth brown, and pale winter snow palette. "
            "NO sky, NO standing trees, NO tree trunks, NO horizon, NO mountains, NO characters, NO text."
        ),
    },
    {
        "id": "ground_highway",
        "seed": 5203,
        "prompt": (
            "Full-frame top-down 45-degree angled 2.5D video game walkable road surface texture ONLY, filling 100% of the canvas edge to edge, "
            "desolate snow-dusted ruined asphalt highway running strictly horizontally left to right: weathered cracked concrete sidewalk curb along the very top edge, "
            "wide dark charcoal cracked asphalt lanes across the middle with faded broken amber-yellow horizontal dashed center lane markings, windblown snow pockets settled in cracks and road edges, "
            "slightly coarser asphalt grain toward the bottom edge for 2.5D beat-em-up road depth. Crisp HD-2D pixel art like Streets of Rage 4 and Eastward. "
            "NO sky, NO cars, NO guardrails, NO buildings, NO overpass pillars, NO characters, NO text."
        ),
    },
    {
        "id": "ground_village",
        "seed": 5204,
        "prompt": (
            "Full-frame top-down 45-degree angled 2.5D video game walkable ground surface texture ONLY, filling 100% of the canvas edge to edge, "
            "abandoned snowy winter village dirt road running strictly horizontally left to right: frozen cobblestone edge near top, packed brown-grey muddy gravel road with faint wagon/boot ruts, "
            "patches of frost, white snow, dead winter grass tufts, and scattered weathered wood splinters, slightly larger ground texture toward the bottom for 2.5D perspective depth. "
            "Crisp HD-2D anime pixel art style like Eastward, cohesive cold muted winter palette. "
            "NO sky, NO houses, NO fences, NO standing trees, NO horizon, NO characters, NO text."
        ),
    },
    {
        "id": "ground_base_indoor",
        "seed": 5205,
        "prompt": (
            "Full-frame top-down 45-degree angled 2.5D video game indoor floor surface texture ONLY, filling 100% of the canvas edge to edge, "
            "tactical post-apocalyptic safehouse industrial concrete tile floor: large weathered dark slate-grey poured concrete floor slabs with clean geometric grid seams running horizontally, "
            "faint warm amber overhead light sheen across the center slabs, a worn thin yellow-and-black industrial safety stripe running horizontally near the upper edge, subtle scuffs and dust, "
            "slightly larger tile scale toward the bottom foreground for 2.5D indoor room depth. Crisp HD-2D anime pixel art like Eastward and Signalis. "
            "NO walls, NO windows, NO furniture, NO crates, NO ceiling, NO characters, NO text."
        ),
    },
    {
        "id": "ground_roof",
        "seed": 5206,
        "prompt": (
            "Full-frame top-down 45-degree angled 2.5D video game rooftop floor surface texture ONLY, filling 100% of the canvas edge to edge, "
            "snowy reinforced concrete lookout rooftop deck: heavy weathered cold grey concrete roof slabs with expansion joints, an embedded rusted steel drainage grate strip running horizontally, "
            "drifting frost and crisp white snow patches along the seams, slightly larger concrete grain toward the bottom foreground for 2.5D depth. "
            "Crisp HD-2D pixel art style like Eastward, cold slate-blue and snow-white palette. "
            "NO sky, NO railings, NO parapet walls, NO antennas, NO characters, NO text."
        ),
    },
    {
        "id": "ground_house",
        "seed": 5207,
        "prompt": (
            "Full-frame top-down 45-degree angled 2.5D video game indoor wooden floor surface texture ONLY, filling 100% of the canvas edge to edge, "
            "abandoned rustic winter cabin interior hardwood plank floor: weathered dark brown-grey aged wooden floorboards running strictly horizontally left to right, "
            "visible wood grain, dark nail heads, slight cracks, settled pale dust and faint muddy footprints, planks subtly wider toward the bottom foreground for 2.5D room depth. "
            "Crisp HD-2D anime pixel art style like Eastward, warm muted dark timber palette. "
            "NO walls, NO furniture, NO rugs, NO doors, NO windows, NO characters, NO text."
        ),
    },
    {
        "id": "ground_hospital",
        "seed": 5208,
        "prompt": (
            "Full-frame top-down 45-degree angled 2.5D video game indoor corridor floor surface texture ONLY, filling 100% of the canvas edge to edge, "
            "eerie abandoned post-apocalyptic hospital hallway linoleum tile floor: worn pale cold-teal and slate-grey square checkered medical floor tiles running horizontally, "
            "cracked and chipped tiles, scattered tiny frost snow patches and pale dust, faint faded teal corridor stripe running left to right, tiles subtly larger toward the bottom foreground for 2.5D depth. "
            "Crisp HD-2D pixel art like Signalis and Eastward, cold teal-slate shadows, no gore. "
            "NO walls, NO doors, NO beds, NO windows, NO characters, NO text."
        ),
    },
    {
        "id": "ground_bunker",
        "seed": 5209,
        "prompt": (
            "Full-frame top-down 45-degree angled 2.5D video game underground bunker floor surface texture ONLY, filling 100% of the canvas edge to edge, "
            "dark industrial fallout shelter deck floor: heavy dark charcoal riveted steel floor plates alternating with rusted diamond-plate iron walkway grates running strictly horizontally left to right, "
            "damp concrete drainage channels, faint oil sheen and subtle dim crimson ambient reflection on metal edges, grates slightly larger toward the bottom foreground for 2.5D depth. "
            "Crisp HD-2D pixel art like Signalis and Metal Slug, deep charcoal navy and rust steel palette. "
            "NO walls, NO doors, NO pipes, NO ceiling, NO characters, NO text."
        ),
    },
]


def http_json(url: str, port: int, payload=None, timeout=30):
    headers = {"Host": f"127.0.0.1:{port}"}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        headers["Origin"] = f"http://127.0.0.1:{port}"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers)
    with OPENER.open(req, timeout=timeout) as r:
        return json.loads(r.read())


def free_vram():
    for port in (8219, KREA_ENGINE_PORT):
        try:
            prefix = "/api/" if port == 8219 else "/"
            req = urllib.request.Request(
                f"http://127.0.0.1:{port}{prefix}free",
                data=json.dumps({"unload_models": True, "free_memory": True}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with OPENER.open(req, timeout=6) as r:
                r.read()
        except Exception:
            pass


def render_krea(prompt: str, seed: int) -> bytes:
    before = set(http_json(f"http://127.0.0.1:{KREA_PORT}/state", KREA_PORT)["files"])
    payload = {
        "positive": prompt,
        "width": 1024,
        "height": 384,
        "steps": 8,
        "cfg": 1,
        "seed": seed,
        "references": [],
    }
    resp = http_json(f"http://127.0.0.1:{KREA_PORT}/render", KREA_PORT, payload=payload, timeout=30)
    if "error" in resp:
        raise RuntimeError(resp["error"])
    pid = resp.get("prompt_id")
    deadline = time.time() + 180
    while time.time() < deadline:
        time.sleep(1.5)
        st = http_json(f"http://127.0.0.1:{KREA_PORT}/state", KREA_PORT)
        if st.get("jobs") is None:
            raise RuntimeError("Krea engine disconnected")
        if pid and pid in (st.get("errors") or []):
            raise RuntimeError(f"Job {pid} errored")
        new_files = [f for f in st["files"] if f not in before]
        if new_files:
            fname = new_files[0]
            # Wait briefly so PNG flush completes cleanly before reading
            time.sleep(0.8)
            req = urllib.request.Request(
                f"http://127.0.0.1:{KREA_PORT}/image?name={fname}",
                headers={"Host": f"127.0.0.1:{KREA_PORT}"},
            )
            with OPENER.open(req, timeout=30) as r:
                data = r.read()
            if len(data) > 4096:
                return data
    raise TimeoutError("Krea render timed out")


def make_horizontally_seamless(img: Image.Image, target_w=1024, target_h=256) -> Image.Image:
    rgb = img.convert("RGB")
    w, h = rgb.size
    rgb = rgb.crop((0, int(h * 0.03), w, int(h * 0.97))).resize((target_w, target_h), Image.Resampling.LANCZOS)

    blend_w = int(target_w * 0.12)
    out = Image.new("RGB", (target_w, target_h))
    src = rgb.load()
    dst = out.load()

    for y in range(target_h):
        for x in range(target_w):
            if x < blend_w:
                t = x / float(blend_w)
                t = t * t * (3.0 - 2.0 * t)
                r1, g1, b1 = src[x, y]
                r2, g2, b2 = src[target_w - blend_w + x, y]
                dst[x, y] = (
                    int(r2 * (1 - t) + r1 * t),
                    int(g2 * (1 - t) + g1 * t),
                    int(b2 * (1 - t) + b1 * t),
                )
            else:
                dst[x, y] = src[x, y]

    return out.crop((0, 0, target_w - blend_w, target_h)).resize((target_w, target_h), Image.Resampling.LANCZOS)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    free_vram()
    time.sleep(1.0)

    results = []
    for idx, spec in enumerate(GROUND_SPECS):
        gid = spec["id"]
        print(f"[{idx+1}/{len(GROUND_SPECS)}] Generating {gid} via Krea 2...", flush=True)
        t0 = time.time()
        try:
            raw_bytes = render_krea(spec["prompt"], spec["seed"])
        except Exception as e:
            print(f"  [RETRY] {e}", flush=True)
            free_vram()
            time.sleep(2.0)
            raw_bytes = render_krea(spec["prompt"], spec["seed"] + 77)
        raw_path = RAW_DIR / f"{gid}_raw.png"
        raw_path.write_bytes(raw_bytes)
        im = Image.open(raw_path)
        im.load()
        seamless = make_horizontally_seamless(im, 1024, 256)
        out_path = OUT_DIR / f"{gid}.png"
        seamless.save(out_path, optimize=True)
        print(f"  -> Saved {out_path.name} in {time.time() - t0:.1f}s", flush=True)
        results.append((gid, seamless))

    # Build 3x3 visual inspection sheet
    cw, ch = 360, 114
    sheet = Image.new("RGB", (cw * 3 + 20, ch * 3 + 20), (12, 16, 22))
    dr = ImageDraw.Draw(sheet)
    for idx, (gid, im) in enumerate(results):
        col = idx % 3
        row = idx // 3
        thumb = im.resize((cw - 8, ch - 24), Image.Resampling.LANCZOS)
        x0 = 10 + col * cw
        y0 = 10 + row * ch
        sheet.paste(thumb, (x0, y0 + 18))
        dr.text((x0 + 4, y0 + 3), gid, fill=(240, 248, 255))
    sheet_path = RAW_DIR / "grounds_inspection_sheet.png"
    sheet.save(sheet_path)
    print(f"ALL 9 2.5D GROUNDS READY -> {sheet_path}", flush=True)
    free_vram()


if __name__ == "__main__":
    main()
