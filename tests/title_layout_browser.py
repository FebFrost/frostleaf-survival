"""Run python tests/title_layout_browser.py against a running Vite server (TITLE_BASE_URL)."""
import os
from playwright.sync_api import sync_playwright


def check_reserved_area(page, preview=False):
    assert not page.locator("#btn-title-controls, .title-feature-list, .drawer-kicker").count()
    assert "操作档案说明" not in page.locator("#title-root").text_content()
    assert page.locator("#title-controls-drawer").evaluate("""slot =>
        slot.hidden && slot.inert && !slot.childNodes.length && !slot.getClientRects().length
    """)
    assert page.locator(".title-pack").count() == int(preview)
    assert page.locator(".title-menu-list button").evaluate_all("""items =>
        items.every(el => el.innerText.trim() && el.getClientRects().length)
        && items.at(-1).id === 'btn-title-settings'
    """)


def check_title(page, width, height, expected_count):
    page.set_viewport_size({"width": width, "height": height})
    page.mouse.move(0, 0)
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(250)  # Let native menu hover transitions settle.
    stage = page.locator("#game-stage").bounding_box()

    def box(selector):
        el = page.locator(selector)
        r = el.bounding_box()
        assert r and el.is_visible(), (width, selector)
        x = (r["x"] - stage["x"]) * 1280 / stage["width"]
        y = (r["y"] - stage["y"]) * 720 / stage["height"]
        right = x + r["width"] * 1280 / stage["width"]
        bottom = y + r["height"] * 720 / stage["height"]
        assert 0 <= x < right <= 1281 and 0 <= y < bottom <= 721, (width, selector, r)
        return x, y, right, bottom

    check_reserved_area(page)
    kicker, logo, sub, menu, start, footer, profile, prompts = map(box, [
        ".title-kicker", ".title-h1", ".title-sub-cn", ".title-menu-list",
        "#btn-start-new", ".title-footer-bar", ".title-profile-left", ".title-prompts-right",
    ])
    assert page.locator(".title-h1").inner_text().splitlines() == ["FROSTLEAF", "SURVIVAL"]
    assert page.locator(".title-sub-cn").inner_text().strip()
    assert page.locator(".title-sub-cn").evaluate("""sub => {
        const logo = sub.previousElementSibling;
        return sub.offsetTop >= logo.offsetTop + logo.offsetHeight - 1;
    }""")
    assert kicker[3] <= logo[1] and logo[3] < sub[3] < menu[1]
    assert menu[3] < footer[1]
    assert page.locator("#btn-start-new .nav-arrow").evaluate("el => getComputedStyle(el).opacity") == "1"
    assert profile[2] < prompts[0] and footer[1] <= min(profile[1], prompts[1])
    assert page.locator(".title-menu-list").evaluate("e => !e.getAnimations({subtree:true}).length")
    buttons = page.locator(".title-nav-item")
    assert buttons.count() == expected_count and page.locator("#btn-start-new").is_enabled()
    assert buttons.evaluate_all("""items => items.every(el => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button') === el;
    })""")
    # Compare the actual first button, not just the perspective container.
    return [kicker[0], kicker[1], logo[0], logo[1], sub[0], sub[3], menu[0],
            start[0], start[1], footer[1], profile[0], prompts[2]]


def check_settings_return(page):
    enabled = page.locator(".title-nav-item:enabled").evaluate_all("items => items.map(el => el.id)")
    for button_id in enabled:
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.id") == button_id
    page.keyboard.press("Enter")
    page.locator("dialog.settings[open]").wait_for()
    page.keyboard.press("Escape")
    page.locator("dialog.settings").wait_for(state="detached")
    assert page.evaluate("document.activeElement.id") == "btn-title-settings"
    check_reserved_area(page)


def check_layouts(page, count):
    page.locator("#btn-start-new").wait_for()
    reference = check_title(page, 1280, 720, count)
    for width, height in [(645, 789), (640, 360), (960, 540), (1200, 675), (1920, 1080)]:
        layout = check_title(page, width, height, count)
        delta = max(abs(a-b) for a, b in zip(reference, layout))
        assert delta < 4, (page.url, width, layout, reference)
    return reference


if __name__ == "__main__":
    base = os.getenv("TITLE_BASE_URL", "http://127.0.0.1:5173").rstrip("/")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True,
                                     args=["--mute-audio", "--enable-unsafe-swiftshader"])
        for path, empty_count, saved_count in [("/", 5, 6), ("/first-night.html", 4, 4)]:
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            url = base + path
            page.goto(url)
            reference = check_layouts(page, empty_count)
            check_settings_return(page)
            page.goto(url + "?titleStudy=base")
            assert check_layouts(page, empty_count) == reference
            for query in ["pack=line", "pack=paint", "titleStudy=ink", "titleStudy=signal"]:
                page.goto(url + "?" + query)
                page.locator(".title-pack").wait_for()
                check_reserved_area(page, preview=True)
            # Create a valid save via the game model in this disposable Vite context.
            assert page.evaluate("""async () => {
                const { FirstNightWorld } = await import('./src/firstNight/world.ts');
                const world = new FirstNightWorld(localStorage);
                world.startNew(1217);
                return world.persist('manual');
            }""")
            page.goto(url)
            check_layouts(page, saved_count)
            check_settings_return(page)
            page.locator("#btn-continue-night" if path == "/" else "#btn-continue-save").click()
            page.wait_for_function("window.__FIRST_NIGHT_STATE__?.()?.time > 0")
            assert page.evaluate("window.__FIRST_NIGHT_STATE__().night.seed") == 1217
            page.context.close()
            print("PASS", path, "6 sizes, empty/base/saved, opt-in previews, settings and continue")
        browser.close()
