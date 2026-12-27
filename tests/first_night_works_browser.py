"""Normal First Night branch, headless only. Run against Vite with FN_URL pointing
at first-night.html, or set FN_WORKS_SAVE to an isolated seed-4 Playwright
storage_state created by first_night_browser.play for a production build.
No trial mode, state setters, time manipulation or cuts across the level.
"""
import json
import math
import os
from pathlib import Path
from urllib.parse import urlsplit
from unittest.mock import patch

from playwright.sync_api import sync_playwright


def play(page, url):
    errors, toasts = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda res: errors.append(res.url) if res.status >= 400 else None)
    page.expose_function("recordWorksToast", toasts.append)
    page.add_init_script("""addEventListener('DOMContentLoaded', () => {
        const root = document.querySelector('#toast-root');
        new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(
            el => window.recordWorksToast(el.textContent)
        ))).observe(root, {childList:true});
    })""")

    def state():
        return page.evaluate("window.__FIRST_NIGHT_STATE__()")

    def wait(condition, timeout=20000):
        try:
            page.wait_for_function("() => {const w=window.__FIRST_NIGHT_STATE__(); return " + condition + "}", timeout=timeout)
        except Exception:
            w = state()
            print("failed", condition, w["zoneId"], w["player"]["x"], w["player"]["z"],
                  w["interaction"], w["night"].get("worksSeconds"), errors, flush=True)
            shot("failure")
            raise

    def shot(name):
        if folder := os.environ.get("FN_SHOTS"):
            page.screenshot(path=Path(folder)/(name+".png"))
        w = state()
        print(name, w["zoneId"], round(w["player"]["x"]), round(w["player"]["z"]),
              w["night"].get("worksSeconds"), flush=True)

    def resume(zone):
        page.locator("#btn-continue-save").click()
        wait(f"!w.titleOpen && w.zoneId==='{zone}' && w.transitionState==='none'")
        assert not state()["player"]["dead"]

    def move(target, axis="x"):
        pos = state()["player"][axis]
        if abs(pos-target) < 12:
            return
        forward = target > pos
        key = ("d" if forward else "a") if axis == "x" else ("s" if forward else "w")
        page.keyboard.down("Shift")
        page.keyboard.down(key)
        try:
            wait(f"w.player.{axis}" + (f">={target-12}" if forward else f"<={target+12}"))
        finally:
            page.keyboard.up(key)
            page.keyboard.up("Shift")
        wait("Math.abs(w.player.vx)+Math.abs(w.player.vz)<1")

    def point(id):
        w = state()
        return next(o for o in w["exits"] + w["objects"] if o["id"] == id)

    def approach(id):
        o = point(id)
        move(o["x"])
        if o["kind"] != "edge":
            move(o["z"], "z")
        wait(f"w.interaction?.id==='{id}'")
        return o

    key = page.keyboard.press

    def leave(id):
        ex = approach(id)
        key("e")
        wait(f"w.zoneId==='{ex['targetZone']}' && w.transitionState==='none'")

    def atlas(name, ids, status):
        key("m")
        wait("w.activeModal==='map'")
        page.locator('.map-node-card.current[data-zone="fn_siding"]').wait_for()
        page.locator(f'.works-badge[data-gate="{status}"]').first.wait_for()
        points = [page.locator(f'.works-route [data-point="{id}"]') for id in ids]
        for marker in points:
            marker.wait_for()
        xs = [marker.bounding_box()["x"] for marker in points]
        assert xs == sorted(xs) and len(xs) == len(set(xs))
        assert not page.locator(".works-cue:visible").count()
        shot(name)

    def close_map():
        key("Escape")
        wait("!w.activeModal")

    def cue(left):
        arrow = page.locator(".works-cue:visible")
        arrow.wait_for(timeout=2000)
        rect = arrow.bounding_box()
        assert (rect["x"] < page.viewport_size["width"]/2) == left
        assert float(arrow.evaluate("el=>getComputedStyle(el).opacity")) > 0

    def supplies():
        w = state()
        counts = {"food": w["night"]["food"]}
        for slot in w["inventory"]["slots"]:
            if slot:
                counts[slot["id"]] = counts.get(slot["id"], 0) + slot["count"]
        return counts

    page.goto(url)
    resume("fn_snow_start")
    n = state()["night"]
    assert n["seed"] == 4 and not any(k.startswith("fn_works") for k in n["flags"])
    shot("01-snow")
    leave(next(e["id"] for e in state()["exits"] if e["targetZone"] == "fn_siding"))
    east = point("fn_siding_works_east")
    west = point("fn_siding_works_west")
    move(east["x"])
    move(east["z"], "z")
    assert state()["interaction"] is None
    start = state()["time"]
    key("e")
    wait(f"w.time>{start}+0.1")
    assert state()["zoneId"] == "fn_siding" and state()["transitionState"] == "none"
    shot("02-east-locked")
    atlas("03-yard-map", [west["id"], east["id"]], "locked")
    close_map()
    leave(west["id"])

    gate = point("fn_works_gate")
    front = gate["x"] - gate["width"]/2
    move(gate["z"], "z")
    page.keyboard.down("Shift")
    page.keyboard.down("d")
    try:
        wait(f"w.player.x>{front-38} && Math.abs(w.player.vx)<1")
        key("Space")
        wait("w.player.alt>0")
        shot("04-jump-blocked")
        wait("w.player.onGround")
        assert state()["player"]["x"] < front
    finally:
        page.keyboard.up("d")
        page.keyboard.up("Shift")
    assert not state()["night"]["flags"].get("fn_works_passed")
    atlas("05-works-map", ["fn_works_west", "fn_works_to_control", gate["id"],
                           "fn_works_supply", "fn_works_east"], "locked")
    close_map()
    leave("fn_works_to_control")
    power = approach("fn_works_power")
    shot("06-power")
    key("e")
    wait("w.night.flags.fn_works_power && w.night.worksSeconds>0")
    assert 5 < state()["night"]["worksSeconds"] <= 6
    cue(True)
    shot("07-return-cue")
    atlas("08-map-paused", ["fn_works_control_return", power["id"]], "moving")
    stopped = state()["night"]["worksSeconds"]
    assert 0 < stopped <= 6
    label = page.locator(".fn-atlas .works-badge[data-gate=moving]").first
    assert str(math.ceil(stopped)) in label.locator("svg text").text_content()
    page.wait_for_timeout(1200)
    assert state()["night"]["worksSeconds"] == stopped
    close_map()
    wait(f"w.night.worksSeconds<{stopped}")
    # Both the breaker and the return door are along the rear wall.
    leave("fn_works_control_return")
    left = state()["night"]["worksSeconds"]
    assert 0 < left < stopped
    # Continue the ordinary automatic room save while the motor is still running.
    page.reload()
    resume("fn_works")
    remaining = state()["night"]["worksSeconds"]
    assert 0 < remaining < stopped and abs(remaining-left) < 1
    cue(False)
    shot("09-gate-cue")
    wait("w.night.flags.fn_works_gate && w.night.worksSeconds===0")
    shot("10-open")
    assert not state()["night"]["flags"].get("fn_works_passed")
    assert all(t.startswith(("已读取", "进入区域")) for t in toasts), toasts
    print("map paused", stopped, "return", left, "reloaded", remaining, "toasts", toasts, flush=True)
    move(gate["z"], "z")
    supply = approach("fn_works_supply")
    assert state()["night"]["flags"]["fn_works_passed"]
    assert not page.locator(".works-cue:visible").count()
    before = supplies()
    key("e")
    wait("w.night.flags.fn_works_supply")
    after = supplies()
    for item in supply["items"]:
        assert after[item["id"]] == before.get(item["id"], 0) + item["count"]
    shot("11-supply")
    atlas("12-shortcut-map", [gate["id"], "fn_works_east"], "open")
    assert not page.locator('.works-route [data-point="fn_works_supply"]').count()
    assert not page.locator('.works-route [data-point="fn_works_east"].locked').count()
    close_map()
    leave("fn_works_east")
    shot("13-east-out")
    page.reload()
    resume("fn_siding")
    assert state()["night"]["flags"]["fn_works_passed"]
    leave(east["id"])
    move(supply["x"])
    move(supply["z"], "z")
    assert state()["interaction"] is None
    key("e")
    assert supplies() == after
    move(gate["x"]-150)
    assert state()["night"]["flags"]["fn_works_gate"] and not state()["night"]["worksSeconds"]
    assert not page.locator(".works-cue:visible").count()
    shot("14-return")
    leave("fn_works_west")
    assert not errors, errors
    print("PASS", flush=True)


def run(browser, url):
    target = urlsplit(url)
    assert not target.query and not target.fragment and target.path.endswith("/first-night.html")
    if fixture := os.environ.get("FN_WORKS_SAVE"):
        storage = json.loads(Path(fixture).read_text(encoding="utf-8"))
        origin, = storage["origins"]
        origin["origin"] = f"{target.scheme}://{target.netloc}"
        page = browser.new_page(storage_state=storage, viewport={"width":1280,"height":720})
    else:
        from first_night_browser import play as prepare
        page = browser.new_page(viewport={"width":1280,"height":720})
        with patch.dict(os.environ, FN_URL=url+"?seed=4"):
            prepare(page)
    play(page, url)


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True,
                                     args=["--mute-audio", "--enable-unsafe-swiftshader"])
        try:
            run(browser, os.environ.get("FN_URL", "http://127.0.0.1:5173/first-night.html"))
        finally:
            browser.close()
