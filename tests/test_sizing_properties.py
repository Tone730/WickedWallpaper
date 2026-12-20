"""Sizing/zoom controls in the mpv customize panel must stay consistent
with the WallpaperScaler enum and sane slider ranges."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROPS = ROOT / "src/Lively/Lively/Assets/Plugins/Mpv/LivelyProperties.json"
ENUM = ROOT / "src/Lively/Lively.Models/Enums/WallpaperScaler.cs"


class SizingPropertiesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.props = json.loads(PROPS.read_text(encoding="utf-8-sig"))

    def test_scaler_items_match_enum(self):
        enum_text = ENUM.read_text(encoding="utf-8-sig")
        for name in ("none", "fill", "uniform", "uniformFill", "auto"):
            self.assertIn(name, enum_text)
        items = self.props["scaler"]["items"]
        self.assertEqual(items, ["None", "Fill", "Uniform", "Uniform Fill", "Auto"])
        self.assertTrue(0 <= self.props["scaler"]["value"] < len(items))

    def test_zoom_pan_align_crop_rotate_sliders(self):
        expected = {
            "video-zoom": (-2, 2, 0),
            "video-pan-x": (-1, 1, 0),
            "video-pan-y": (-1, 1, 0),
            "video-align-x": (-1, 1, 0),
            "video-align-y": (-1, 1, 0),
            "panscan": (0, 1, 1),
            "video-rotate": (0, 270, 0),
        }
        for name, (lo, hi, default) in expected.items():
            with self.subTest(name=name):
                slider = self.props[name]
                self.assertEqual(slider["type"], "slider")
                self.assertEqual((slider["min"], slider["max"]), (lo, hi))
                self.assertEqual(slider["value"], default)
                self.assertGreater(slider["step"], 0)

    def test_panscan_loads_before_scaler(self):
        # The scaler preset must win at load time; the crop slider then
        # fine-tunes until the preset is changed again.
        keys = list(self.props.keys())
        self.assertLess(keys.index("panscan"), keys.index("scaler"))


if __name__ == "__main__":
    unittest.main()
