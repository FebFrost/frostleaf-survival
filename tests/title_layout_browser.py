"""Run python tests/title_layout_browser.py against a running Vite server (TITLE_BASE_URL)."""
import os
from playwright.sync_api import sync_playwright


def check_title(page, width, height):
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

    kicker, logo, sub, menu, guide, footer, profile, prompts = map(box, [
        ".title-kicker", ".title-h1", ".title-sub-cn", ".title-menu-list",
        ".title-controls-drawer", ".title-footer-bar", ".title-profile-left", ".title-prompts-right",
    ])
    assert page.locator(".title-h1").inner_text().splitlines() == ["FROSTLEAF", "SURVIVAL"]
    assert page.locator(".title-sub-cn").inner_text().strip()
    assert page.locator(".title-sub-cn").evaluate("""sub => {
        const logo = sub.previousElementSibling;
        return sub.offsetTop >= logo.offsetTop + logo.offsetHeight - 1;
    }""")
    assert kicker[3] <= logo[1] and logo[3] < sub[3] < menu[1]
    assert menu[2] < guide[0] and max(menu[3], guide[3]) < footer[1]
    assert profile[2] < prompts[0] and footer[1] <= min(profile[1], prompts[1])
    assert page.locator(".title-menu-list").evaluate("e => !e.getAnimations({subtree:true}).length")
    buttons = page.locator(".title-nav-item")
    assert buttons.count() >= 5 and page.locator("#btn-start-new").is_enabled()
    assert buttons.evaluate_all("""items => items.every(el => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button') === el;
    })""")
    # Perspective tilts the text boxes. Compare their left edges and baselines,
    # and the centres of the menu and guide, allowing larger narrow-screen legends.
    return [kicker[0], kicker[1], logo[0], logo[1], sub[0], sub[3], menu[0],
            (menu[1]+menu[3])/2, guide[0], (guide[1]+guide[3])/2, footer[1], profile[0], prompts[2]]


if __name__ == "__main__":
    base = os.getenv("TITLE_BASE_URL", "http://127.0.0.1:5173").rstrip("/")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True,
                                     args=["--mute-audio", "--enable-unsafe-swiftshader"])
        for path in ["/", "/first-night.html"]:
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.goto(base + path)
            page.locator("#btn-start-new").wait_for()
            reference = check_title(page, 1280, 720)
            for width, height in [(645, 789), (640, 360), (960, 540), (1200, 675), (1920, 1080)]:
                layout = check_title(page, width, height)
                delta = max(abs(a-b) for a, b in zip(reference, layout))
                assert delta < 4, (path, width, layout, reference)
            page.context.close()
            print("PASS", path, "6 sizes")
        browser.close()
