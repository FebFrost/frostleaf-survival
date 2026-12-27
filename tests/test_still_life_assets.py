"""Run with python tests/test_still_life_assets.py (requires Pillow)."""

import unittest
from pathlib import Path

from PIL import Image


PROPS = Path(__file__).resolve().parents[1] / "public" / "assets" / "props"


class StillLifeAssets(unittest.TestCase):
    def test_padded_sprites(self):
        for name, size in {
            "bed": (256, 79),
            "table": (236, 96),
            "doorway_door": (269, 292),
            "scavenge_crate": (136, 76),
            "safe_open": (95, 126),
            "floorboard_pried": (186, 56),
        }.items():
            with self.subTest(name=name), Image.open(PROPS / f"{name}.png") as sprite:
                self.assertEqual(sprite.size, size)
                self.assertEqual(sprite.getchannel("A").getbbox(), (2, 2, size[0] - 2, size[1] - 2))

    def test_switch_preserves_silhouette_and_changes_interior(self):
        for closed, opened in [("safe_locked", "safe_open"), ("floorboard_loose", "floorboard_pried")]:
            with self.subTest(name=closed), Image.open(PROPS / f"{closed}.png") as a, Image.open(PROPS / f"{opened}.png") as b:
                self.assertEqual(a.size, b.size)
                self.assertTrue(a.getchannel("A").tobytes() == b.getchannel("A").tobytes())
                self.assertFalse(a.convert("RGB").tobytes() == b.convert("RGB").tobytes())


if __name__ == "__main__":
    unittest.main()
