"""Headless browser route. Only reads __FIRST_NIGHT_STATE__ and uses browser controls."""
import os
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin
from PIL import Image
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
    def move(x,axis="x",sprint=True):
        low, high=("a","d") if axis=="x" else ("w","s")
        diff=x-state()["player"][axis]
        if abs(diff)<14: return
        k=high if diff>0 else low
        if sprint: page.keyboard.down("Shift")
        page.keyboard.down(k)
        wait(f"w.player.{axis}"+(">=" if diff>0 else "<=")+str(x-(14 if diff>0 else -14)),40000)
        page.keyboard.up(k)
        if sprint: page.keyboard.up("Shift")
        wait("Math.abs(w.player.vx)+Math.abs(w.player.vz)<1")
    def obj(id):
        return next(o for o in state()["objects"] if o["id"]==id)
    def interact(flag):
        o=obj(flag)
        move(o["x"])
        move(o["z"],"z")
        wait("w.interaction?.id === '"+flag+"'")
        if flag in ("fn_meds","fn_food","fn_power"):
            shot("04-"+flag)
        key("e")
        wait("!!w.night.flags."+flag)
    def leave(target=None):
        w=state()
        ex=next(e for e in w["exits"] if target is None or e["targetZone"]==target)
        move(ex["x"])
        if ex["kind"]!="edge": move(ex["z"],"z")
        wait("w.interaction?.id === '"+ex['id']+"'")
        if ex["targetZone"]=="fn_range":
            assert abs(state()["player"]["z"]-ex["z"])<=30
            shot("04-wall")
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
    assert "移动" in state()["hint"] and "口粮" not in state()["hint"]
    board=obj("fn_boards")
    pit=state()["pits"][0]
    page.keyboard.down("d")
    wait(f"w.player.x>={board['x']-board['width']/2-22}")
    page.keyboard.up("d")
    for _ in range(2):
        page.mouse.click(890,500)
        wait("w.player.attackCooldown>0")
        wait("w.player.attackCooldown<=0")
    wait("w.night.flags.fn_boards")
    page.keyboard.down("d")
    wait("w.falling && w.fallDepth>0 && !w.player.dead && !w.hint")
    page.keyboard.up("d")
    falling=state()
    assert falling["player"]["alt"]==-falling["fallDepth"]
    shot("04-fall")
    wait("w.player.dead && !!w.deathReason && !w.hint")
    dead=state()
    assert dead["fallDepth"]>falling["fallDepth"]
    shot("04-death")
    wait("!w.player.dead && !w.fallPit && w.night.deaths===1")
    assert (state()["player"]["x"],state()["player"]["z"])==(850,560)
    print("fall",falling["fallDepth"],"death",dead["fallDepth"],dead["deathReason"],"retry PASS",flush=True)
    page.keyboard.down("Shift")
    page.keyboard.down("d")
    wait(f"w.player.x>={pit['x']-60}")
    key("Space")
    wait(f"w.player.x>{pit['x']+pit['width']} && w.player.onGround")
    page.keyboard.up("d")
    page.keyboard.up("Shift")
    assert "急救包" in state()["hint"] and not state()["night"]["food"]
    interact("fn_meds")
    assert "值班口粮" in state()["hint"]
    move(pit["zMin"],"z")
    move(obj("fn_food")["x"])
    for edge,arrow in [("zMin","↓"),("zMax","↑")]:
        move(pit[edge],"z")
        assert state()["hint"]==arrow+" 靠近值班口粮" and state()["interaction"] is None
        print(edge,state()["player"]["z"],state()["hint"],flush=True)
        shot("04-food-"+edge)
    interact("fn_food")
    assert state()["night"]["food"]==2
    ex=state()["exits"][0]
    move(ex["x"])
    assert state()["interaction"] is None and "↑ 靠近上方墙门" in state()["hint"]
    print("meds, food, door",obj("fn_meds")["x"],obj("fn_food")["x"],ex["x"],ex["z"],flush=True)
    leave()
    interact("fn_pistol")
    rect=page.locator("#canvas-mount canvas").first.bounding_box()
    def screen(w,x,y):
        c=w["camera"]
        return (rect["x"]+(x-c["x"])*c["zoom"]*rect["width"]/w["viewport"]["WIDTH"],
                rect["y"]+(y-c["y"])*c["zoom"]*rect["height"]/w["viewport"]["HEIGHT"])
    def center(target):
        return target["x"],target["z"]-target.get("alt",0)-52
    def aim(target):
        page.mouse.move(*screen(state(),*center(target)))
    def settle():
        wait(f"w.time>{state()['time']+.55}")
    def check_lamps(door,opened,target=None):
        # Inspect the rendered lenses, independently of the quest flags.
        w=state()
        image=Image.open(BytesIO(page.screenshot(scale="css"))).convert("RGB")
        # Door lamp is 177 units above the sill at back-wall depth scale 0.88.
        lights=[("gate",door["x"],door["z"]-177*.88)]
        if target:
            tx,ty=center(target)
            lights.append(("target",tx+target["radius"]+20,ty))
        for label,wx,wy in lights:
            x,y=map(round,screen(w,wx,wy))
            pixels=[image.getpixel((u,v)) for u in range(x-12,x+12) for v in range(y-6,y+6)]
            red=sum(r>150 and r>g+55 for r,g,b in pixels)
            green=sum(g>150 and g>r+45 for r,g,b in pixels)
            print(w["zoneId"],label,"lamp red/green",red,green,flush=True)
            assert (green if opened else red)>30
    near,far,line=obj("fn_near"),obj("fn_far"),obj("fn_refill")
    gate=state()["exits"][0]
    assert center(far)==(1310,304) and far["radius"]==21
    assert (gate["x"],gate["z"])==(1440,490)
    for target in (near,far):
        flag=target["id"]
        if flag=="fn_far":
            move(line["x"],sprint=False)
            settle()
            held=state()
            assert held["player"]["aiming"] and "对准靶心点左键" in held["hint"]
            assert abs(held["player"]["x"]-line["x"])<25
            assert held["night"]["flags"]["fn_near"] and not held["night"]["flags"].get(flag)
            for x,y in [(far["x"]-far["radius"],center(far)[1]-far["radius"]),
                        (far["x"]+far["radius"],center(far)[1]+far["radius"]),
                        (gate["x"]-gate["width"]/2,gate["z"]-180),
                        (gate["x"]+gate["width"]/2,gate["z"])]:
                sx,sy=screen(held,x,y)
                assert rect["x"]<sx<rect["x"]+rect["width"] and rect["y"]<sy<rect["y"]+rect["height"]
            shot("05-walk")
            check_lamps(gate,False,far)
            print("walk to yellow line still aiming PASS",flush=True)
            move(line["x"]+24)
        else:
            move(near["x"]-125)
        wait("w.player.attackCooldown<=0 && !w.player.reloading")
        aim(target)
        assert not state()["player"]["aiming"]
        if flag=="fn_far":
            assert "点一次右键瞄准" in state()["hint"]
            shot("05-sprint")
            initial=state()["player"]["crosshairSpread"]
            page.mouse.down(button="right")
            page.mouse.up(button="right")
            wait("w.player.aiming && w.player.crosshairSpread < .02")
            assert state()["player"]["crosshairSpread"] < initial
            aim(target)
            shot("05-aim")
        else:
            assert state()["equipped"]=="pistol"
            shot("05-ready")
        for attempt in range(4):
            aim(target)
            rounds=state()["player"]["mags"]["pistol"]
            page.mouse.down()
            page.mouse.up()
            wait(f"w.player.mags.pistol==={rounds-1} && w.player.aiming")
            wait("w.player.attackCooldown<=0")
            assert state()["player"]["aiming"]
            if flag=="fn_near" and attempt==0:
                print("first left click",rounds,"->",rounds-1,"aim retained PASS",flush=True)
                shot("05-first-hit")
            if state()["night"]["flags"].get(flag): break
        wait("!!w.night.flags."+flag)
        if flag=="fn_far":
            assert state()["player"]["aiming"]
            page.mouse.down(button="right")
            page.mouse.up(button="right")
            wait("!w.player.aiming")
            settle()
            shot("05-gate-open")
            check_lamps(gate,True,far)
            print("right-click aim, release, focus, hit and exit PASS",flush=True)
    leave("fn_control")
    power=obj("fn_power")
    assert power["z"]==state()["exits"][0]["z"]==525
    interact("fn_ordnance")
    assert all(any(s and s["id"]==i["id"] and s["count"]>=i["count"]
                   for s in state()["inventory"]["slots"]) for i in obj("fn_ordnance")["items"])
    ex=state()["exits"][0]
    move(ex["x"])
    move(ex["z"],"z")
    wait("w.interaction?.id === '"+ex["id"]+"'")
    before=state()["time"]
    key("e")
    wait(f"w.time>{before}+0.1")
    assert state()["zoneId"]=="fn_control" and state()["transitionState"]=="none"
    settle()
    shot("06-locked")
    check_lamps(ex,False)
    interact("fn_power")
    settle()
    shot("06-powered")
    check_lamps(ex,True)
    leave("fn_crossing")
    move(obj("fn_coat")["x"])
    shot("06-cold")
    interact("fn_coat")
    key("v")
    wait("!w.night.coat && w.night.hasCoat")
    key("v")
    wait("w.night.coat")
    leave()
    watch=state()
    assert watch["zoneId"]=="fn_watch" and not any(o["kind"]=="save" for o in watch["objects"])
    door,=watch["exits"]
    assert (door["x"],door["z"],door["width"])==(440,500,90)
    assert (watch["player"]["x"],watch["player"]["z"])==(440,560)
    assert watch["interaction"] is None and not watch["night"]["flags"].get("fn_warmed")
    assert "← 靠近炉火" in watch["hint"]
    shot("07-watch")
    key("Tab")
    page.locator('[data-tab="saves"]').click()
    saved=state()
    page.locator('[data-save-night="manual2"]').click()
    page.locator('[data-load-night="manual2"]').wait_for()
    assert page.locator('[data-save-night]').count()==3
    assert not page.locator('[data-save-night="auto"]').count()
    shot("07-saves")
    key("Escape")
    wait("!w.activeModal")
    move(obj("fn_warmed")["x"])
    wait("w.nearFire && w.night.flags.fn_warmed")
    key("Escape")
    wait("w.activeModal==='pause'")
    shot("07-pause")
    page.locator("#btn-pause-save").click()
    wait("w.activeModal==='inventory'")
    page.locator('[data-save-night="manual2"]').click()
    page.locator('[data-confirm-night="manual2"]').wait_for()
    shot("07-confirm")
    page.locator('[data-cancel-night="manual2"]').click()
    page.locator('[data-load-night="manual2"]').click()
    wait("!w.activeModal && w.zoneId==='fn_watch'")
    def check_watch_save():
        w=state()
        assert w["night"]["seed"]==saved["night"]["seed"]
        assert w["player"].get("hands")==saved["player"].get("hands")
        assert not w["night"]["flags"].get("fn_warmed")
        for axis in ("x","z"):
            assert abs(w["player"][axis]-saved["player"][axis])<1
    check_watch_save()
    page.reload()
    page.locator("#btn-continue-save").click()
    wait("w.zoneId==='fn_watch' && !w.titleOpen")
    check_watch_save()
    print("Tab save 02, Esc cancel overwrite, load and continue at saved position PASS",flush=True)
    move(door["z"],"z")
    wait("w.interaction?.id==='"+door["id"]+"'")
    before=state()["time"]
    key("e")
    wait(f"w.time>{before}+0.1")
    assert state()["zoneId"]=="fn_watch" and state()["transitionState"]=="none"
    move(watch["player"]["z"],"z")
    move(obj("fn_warmed")["x"])
    wait("w.nearFire && w.night.flags.fn_warmed")
    assert "→ 回到中央木门" in state()["hint"] and state()["camera"]==watch["camera"]
    shot("07-warmed")
    leave()
    snow=state()
    assert snow["zoneId"]=="fn_snow_start" and snow["day"]==1 and snow["night"]["coat"]
    assert 0<snow["remaining"]<1440 and abs(snow["remaining"]+snow["night"]["clockMinutes"]-1440)<.01
    key("m")
    wait("w.activeModal==='map'")
    shot("08-snow")
    key("Escape")
    wait("!w.activeModal")
    bundle=next(o for o in snow["objects"] if any(i["id"]=="wood" for i in o.get("items",[])))
    assert not snow["night"].get("wood") and not snow["night"]["flags"].get(bundle["id"])
    interact(bundle["id"])
    wood=state()["night"]["wood"]
    assert wood==sum(i["count"] for i in bundle["items"] if i["id"]=="wood")
    shot("08-wood")
    leave("fn_snow_start_room")
    hearth=next(o for o in state()["objects"] if o["kind"]=="hearth")
    assert not state()["night"]["flags"].get(hearth["id"])
    interact(hearth["id"])
    assert state()["nearFire"] and state()["night"]["wood"]==wood-1
    shot("08-lit")
    key("e")
    wait("!w.night.flags['"+hearth["id"]+"'] && !w.nearFire")
    assert state()["night"]["wood"]==wood-1
    shot("08-off")
    print("picked up wood, lit and extinguished hearth PASS",flush=True)
    home=next(o for o in state()["objects"] if o["kind"]=="home")
    move(home["x"])
    move(home["z"],"z")
    wait("w.interaction?.id === '"+home["id"]+"'")
    key("e")
    wait("w.night.home?.zoneId===w.zoneId")
    bedtime=state()
    assert not bedtime["night"]["completed"] and not bedtime["sleeping"]
    assert snow["night"]["clockMinutes"]<bedtime["night"]["clockMinutes"]<1440
    key("e")
    # Observe the committed frame in the same browser tick as the black overlay.
    wait("""w.sleeping && w.sleepAlpha===1 && w.night.completed && w.day===2 &&
        w.night.clockMinutes===1440 && w.clock==='06:00' &&
        !document.querySelector('.journey-sleep').hidden &&
        getComputedStyle(document.querySelector('.journey-sleep')).opacity==='1'""",8000)
    shot("09-blackout")
    wait("!w.sleeping && w.night.completed && document.querySelector('.journey-sleep').hidden",8000)
    shot("09-dawn")
    def check_progress(expected):
        w=state()
        assert w["zoneId"]==expected["zoneId"] and w["day"]==2
        assert w["night"]["completed"] and w["night"]["home"]==bedtime["night"]["home"]
        assert w["night"]["flags"][bundle["id"]] and not w["night"]["flags"].get(hearth["id"])
        assert w["night"]["wood"]==wood-1 and w["night"]["seed"]==saved["night"]["seed"]
        assert abs(w["night"]["clockMinutes"]-expected["night"]["clockMinutes"])<.1
    # No manual saves since the watch house. Reload before moving to prove the
    # dawn checkpoint itself is durable, independently of a later exit save.
    dawn=state()
    assert dawn["clock"]=="06:00" and dawn["zoneId"]==bedtime["zoneId"]
    page.reload()
    page.locator("#btn-continue-save").click()
    wait("!w.titleOpen && w.night.completed")
    check_progress(dawn)
    print("blackout and dawn autosave",state()["clock"],flush=True)
    leave("fn_snow_start")
    for dest in ["fn_road","fn_village","fn_road","fn_snow_start"]:
        move(577 if state()["zoneId"]=="fn_road" else 627,"z")
        leave(dest)
        if dest=="fn_village":
            assert state()["day"]==2 and state()["night"]["completed"]
            shot("10-village")
    returned=state()
    page.goto(urljoin(url,"./"))
    page.locator("#btn-continue-night").wait_for()
    shot("11-root-continue")
    page.locator("#btn-continue-night").click()
    page.wait_for_function("window.__FIRST_NIGHT_STATE__?.()?.night.completed")
    assert "#" not in page.url
    check_progress(returned)
    assert not errors, errors[:5]
    print("PASS",flush=True)

if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio","--enable-unsafe-swiftshader"])
        page=browser.new_page(viewport={"width":1280,"height":720})
        page.route_web_socket("**/*",lambda socket: socket.close())
        play(page)
        browser.close()
