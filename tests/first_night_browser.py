"""Headless browser route. Only reads __FIRST_NIGHT_STATE__ and uses browser controls."""
import os
from pathlib import Path
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright

def play(page):
    errors=[]
    page.on("pageerror",lambda exc: errors.append(str(exc)))
    page.on("response",lambda res: errors.append(res.url) if res.status>=400 else None)
    url=os.environ.get("FN_URL","http://127.0.0.1:5173/first-night.html?seed=1217")
    def shot(name):
        if folder:=os.environ.get("FN_SHOTS"):
            page.screenshot(path=Path(folder)/(name+".png"))
    page.goto(url)
    def state(): return page.evaluate("window.__FIRST_NIGHT_STATE__()")
    def wait(condition, timeout=20000):
        try:
            page.wait_for_function("() => { const w=window.__FIRST_NIGHT_STATE__(); return "+condition+" }",timeout=timeout)
        except Exception:
            w=state()
            print("failed",condition,w["zoneId"],w["player"],w["night"],errors[:4],flush=True)
            raise
    def key(k): page.keyboard.press(k)
    def move(x,axis="x"):
        low, high=("a","d") if axis=="x" else ("w","s")
        diff=x-state()["player"][axis]
        if abs(diff)<14: return
        k=high if diff>0 else low
        page.keyboard.down("Shift")
        page.keyboard.down(k)
        wait(f"w.player.{axis}"+(">=" if diff>0 else "<=")+str(x-(14 if diff>0 else -14)),40000)
        page.keyboard.up(k)
        page.keyboard.up("Shift")
        wait("Math.abs(w.player.vx)+Math.abs(w.player.vz)<1")
    def interact(x,flag,z=None):
        move(x)
        if z: move(z,"z")
        wait("w.interaction !== null")
        key("e")
        wait("!!w.night.flags."+flag)
    def leave(target=None):
        w=state()
        ex=next(e for e in w["exits"] if target is None or e["targetZone"]==target)
        move(ex["x"])
        if ex["kind"]!="edge": move(ex["z"],"z")
        wait("w.interaction?.id === '"+ex['id']+"'")
        key("e")
        wait("w.zoneId === '"+ex["targetZone"]+"' && w.transitionState==='none'")
        print(state()["zoneId"],flush=True)
    page.locator("#btn-start-new").wait_for()
    assert page.locator(".title-screen .title-h1").count()==1
    assert not page.locator("#title-root input").count()
    shot("01-title")
    page.locator("#btn-start-new").click()
    wait("!w.titleOpen && w.time>0")
    w=state()
    assert not any(w["inventory"]["slots"]) and w["equipped"] is None
    shot("02-start")
    assert page.evaluate("""() => document.querySelector('.journey-cue').getBoundingClientRect().bottom
        < document.querySelector('.hud-bottom-compact').getBoundingClientRect().top""")
    key("Tab")
    wait("w.activeModal==='inventory'")
    shot("03-bag")
    page.locator('[data-tab="quests"]').click()
    shot("03-quests")
    key("Escape")
    key("m")
    wait("w.activeModal==='map'")
    shot("04-map")
    key("Escape")
    key("2")
    wait("w.time>0.25")
    assert state()["equipped"] is None
    interact(370,"fn_food")
    page.keyboard.down("d")
    wait("w.player.x>=573")
    page.keyboard.up("d")
    for _ in range(2):
        page.mouse.click(890,500)
        wait("w.player.attackCooldown>0")
        wait("w.player.attackCooldown<=0")
    wait("w.night.flags.fn_boards")
    page.keyboard.down("d")
    wait("w.player.dead")
    page.keyboard.up("d")
    wait("!w.player.dead && w.night.deaths===1")
    assert state()["player"]["x"]==850
    page.keyboard.down("Shift")
    page.keyboard.down("d")
    wait("w.player.x>952")
    key("Space")
    wait("w.player.x>1180")
    page.keyboard.up("d")
    page.keyboard.up("Shift")
    interact(1270,"fn_meds")
    leave()
    interact(295,"fn_pistol")
    rect=page.locator("#canvas-mount canvas").first.bounding_box()
    def aim(x):
        c=state()["camera"]
        page.mouse.move(rect["x"]+(x-c["x"])*c["zoom"]*rect["width"]/1280,
                        rect["y"]+(506-c["y"])*c["zoom"]*rect["height"]/720)
    for x,tx,flag in [(535,660,"fn_near"),(950,1310,"fn_far")]:
        move(x)
        page.wait_for_timeout(500)
        aim(tx)
        if flag=="fn_far":
            assert not state()["player"]["aiming"]
            initial=state()["player"]["crosshairSpread"]
            page.mouse.down(button="right")
            page.mouse.up(button="right")
            wait("w.player.aiming && w.player.crosshairSpread < .02")
            assert state()["player"]["crosshairSpread"] < initial
            aim(tx)
            shot("05-aim")
        for _ in range(4):
            aim(tx)
            page.mouse.down()
            page.mouse.up()
            wait("w.player.attackCooldown>0")
            wait("w.player.attackCooldown<=0")
            if state()["night"]["flags"].get(flag): break
        wait("!!w.night.flags."+flag)
        if flag=="fn_far":
            assert state()["player"]["aiming"]
            page.mouse.down(button="right")
            page.mouse.up(button="right")
            wait("!w.player.aiming")
            print("right-click aim, release, focus, hit and exit PASS",flush=True)
    leave()
    interact(430,"fn_ordnance")
    move(1240)
    key("e")
    page.wait_for_timeout(350)
    assert state()["zoneId"]=="fn_control" and state()["transitionState"]=="none"
    interact(905,"fn_power",510)
    leave()
    move(1650)
    shot("06-cold")
    interact(1700,"fn_coat")
    key("v")
    wait("!w.night.coat && w.night.hasCoat")
    key("v")
    wait("w.night.coat")
    leave()
    move(450)
    wait("w.nearFire && w.night.flags.fn_warmed")
    interact(900,"fn_save")
    saved=state()
    key("Escape")
    wait("w.activeModal==='pause'")
    shot("07-pause")
    page.locator("#btn-pause-manual").click()
    wait("!w.activeModal && w.zoneId==='fn_watch'")
    key("Tab")
    page.locator('[data-tab="saves"]').click()
    shot("07-saves")
    page.locator('[data-load-night="manual"]').click()
    wait("!w.activeModal && w.zoneId==='fn_watch'")
    page.reload()
    page.locator("#btn-continue-save").click()
    wait("w.zoneId==='fn_watch' && !w.titleOpen")
    w=state()
    assert w["night"]["seed"]==saved["night"]["seed"] and w["night"]["flags"]["fn_save"]
    assert w["player"].get("hands")==saved["player"].get("hands")
    leave()
    assert state()["remaining"]==180
    key("m")
    wait("w.activeModal==='map'")
    shot("08-snow")
    key("Escape")
    leave("fn_snow_start_room")
    move(355)
    key("e")
    wait("w.night.home && w.remaining<180")
    key("e")
    wait("w.resting")
    wait("w.night.completed",95000)
    shot("09-dawn")
    assert state()["day"]==2 and state()["interaction"] is None
    print("dawn",state()["clock"],flush=True)
    leave("fn_snow_start")
    for dest in ["fn_road","fn_village","fn_road","fn_snow_start"]:
        move(577 if state()["zoneId"]=="fn_road" else 627,"z")
        leave(dest)
        if dest=="fn_village": shot("10-village")
    wait("w.time>0")
    page.goto(urljoin(url,"./"))
    page.locator("#btn-continue-night").wait_for()
    shot("11-root-continue")
    page.locator("#btn-continue-night").click()
    page.wait_for_function("window.__FIRST_NIGHT_STATE__?.()?.night.completed")
    assert "#" not in page.url
    assert state()["night"]["seed"]==saved["night"]["seed"]
    assert not errors, errors[:5]
    print("PASS",flush=True)

if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio","--enable-unsafe-swiftshader"])
        play(browser.new_page(viewport={"width":1280,"height":720}))
        browser.close()
