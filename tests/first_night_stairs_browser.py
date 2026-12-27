"""Real keyboard traversal from the isolated cabin and village door trials."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright


def climb(page, trial):
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    url = os.environ.get("FN_URL", "http://127.0.0.1:5173/first-night.html")
    page.goto(url + "?trial=" + trial)
    page.wait_for_function("window.__FIRST_NIGHT_STATE__?.()?.interaction?.kind==='exit'")

    def state():
        return page.evaluate("window.__FIRST_NIGHT_STATE__()")

    def wait(condition):
        page.wait_for_function("() => {const w=window.__FIRST_NIGHT_STATE__();return " + condition + "}", timeout=12000)

    def shot(name):
        w = state()
        print(trial, name, w["zoneId"], *(round(w["player"][key]) for key in ("x","z","alt")),
              w["interaction"] and w["interaction"]["id"], flush=True)
        if folder := os.environ.get("FN_SHOTS"):
            page.screenshot(path=Path(folder)/(trial+"-"+name+".png"))

    def walk(axis, dest):
        diff = dest - state()["player"][axis]
        if abs(diff) < 8:
            return
        key = (("a","d") if axis=="x" else ("w","s"))[diff>0]
        page.keyboard.down(key)
        try:
            wait(f"w.player.{axis}" + (f">={dest-8}" if diff>0 else f"<={dest+8}"))
        finally:
            page.keyboard.up(key)
        wait("Math.abs(w.player.vx)+Math.abs(w.player.vz)<1")

    def use(ex):
        wait(f"w.interaction?.id==='{ex['id']}'")
        page.keyboard.press("e")
        wait(f"w.transitionState==='none' && w.zoneId==='{ex['targetZone']}'")

    def jump(dest, height):
        page.keyboard.down("Shift")
        page.keyboard.down("d")
        try:
            page.keyboard.press("Space")
            wait("!w.player.onGround")
            wait(f"w.player.x>={dest-16}")
        finally:
            page.keyboard.up("d")
            page.keyboard.up("Shift")
        wait("w.player.onGround && Math.abs(w.player.vx)<1")
        assert state()["player"]["alt"] == height

    try:
        w = state()
        use(next(e for e in w["exits"] if e["id"]==w["interaction"]["id"]))
        w = state()
        up = next(e for e in w["exits"] if e["kind"]=="stairs_up")
        assert w["interaction"] is None
        shot("01-ground")
        walk("z",up["z"])
        if trial == "stairs":
            walk("x",475)
            jump(575,up["alt"]/2)
            shot("02-landing")
            assert state()["interaction"] is None
            jump(up["x"],up["alt"])
        else:
            walk("x",up["x"])
        shot("03-up")
        assert w["camera"] == state()["camera"]
        use(up)
        shot("04-loft")
        loft = state()
        down, = loft["exits"]
        assert down["kind"] == "stairs_down"
        loot = next(o for o in loft["objects"] if o["kind"]=="loot")
        walk("x",loot["x"])
        wait(f"w.interaction?.id==='{loot['id']}'")
        page.keyboard.press("e")
        wait(f"w.night.flags['{loot['id']}']")
        walk("x",down["x"])
        walk("z",down["z"])
        shot("05-down")
        use(down)
        shot("06-return")
        assert state()["player"]["alt"] == down.get("targetAlt",0)
        assert not errors, errors
    except Exception:
        shot("failure")
        raise


if __name__=="__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio","--enable-unsafe-swiftshader"])
        for trial in ("cabin","stairs"):
            page = browser.new_page(viewport={"width":1280,"height":720})
            climb(page,trial)
            page.close()
        browser.close()
        print("PASS")
