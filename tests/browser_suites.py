"""Fixed remote suite registry. No browser driver or connection here."""


import os
from tempfile import mkdtemp
from unittest.mock import patch


def run_suite(browser, kind):
    """Remote worker only. Browser and Vite DEV share remote loopback, never a tunnel."""
    import first_night_browser
    import first_night_stairs_browser
    import first_night_works_browser
    import title_layout_browser
    from browser_batch import run_isolated

    suites = {
        "first-night": first_night_browser.run,
        "stairs": first_night_stairs_browser.run,
        "works": first_night_works_browser.run,
        "title": title_layout_browser.run,
    }
    suite = suites[kind]
    root = os.getenv("FN_SHOTS")
    if not root:
        return run_isolated(browser, suite)
    with patch.dict(os.environ, FN_SHOTS=mkdtemp(prefix=kind + "-", dir=root)):
        return run_isolated(browser, suite)
