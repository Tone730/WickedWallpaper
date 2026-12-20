"""Wicked Desktop Suite sources: structure, safety rules, search operators."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "desktop-suite-src"
LAYERS = ["wicked-widgets", "wicked-desktop", "wicked-3d-files"]


class DesktopSuiteTests(unittest.TestCase):
    def test_layers_complete(self):
        for layer in LAYERS:
            folder = SRC / layer
            for name in ("index.html", "app.js", "LivelyInfo.json",
                         "LivelyProperties.json", "preview.png.b64"):
                self.assertTrue((folder / name).is_file(), f"{layer}/{name}")
            info = json.loads((folder / "LivelyInfo.json").read_text())
            self.assertIn("desktop-suite", info["Tags"])
            props = json.loads((folder / "LivelyProperties.json").read_text())
            self.assertIn("palette", props)

    def test_no_external_scripts_or_brand_assets(self):
        for layer in LAYERS:
            html = (SRC / layer / "index.html").read_text()
            self.assertNotRegex(html, r'src="https?://')
            self.assertNotRegex(html, r'href="https?://')

    def test_weather_is_opt_in(self):
        props = json.loads((SRC / "wicked-widgets" / "LivelyProperties.json").read_text())
        self.assertFalse(props["weather"]["value"])
        js = (SRC / "wicked-widgets" / "app.js").read_text()
        self.assertIn("if (!s.weather) return;", js)

    def test_3d_files_search_operators_and_readonly(self):
        js = (SRC / "wicked-3d-files" / "app.js").read_text()
        for token in ("type:", "is:folder", "size:", "showDirectoryPicker",
                      "webkitRelativePath"):
            self.assertIn(token, js)
        # Read-only: no file writing APIs.
        for banned in ("createWritable", "removeEntry", "showSaveFilePicker"):
            self.assertNotIn(banned, js)

    def test_round2_research_features(self):
        widgets = (SRC / "wicked-widgets" / "app.js").read_text()
        self.assertIn("Snap to screen edges", widgets)
        self.assertIn("PRESETS", widgets)
        desktop = (SRC / "wicked-desktop" / "app.js").read_text()
        self.assertIn("workspaces", desktop)
        files = (SRC / "wicked-3d-files" / "app.js").read_text()
        self.assertIn("smaller items", files)
        self.assertIn("colorMode", files)

    def test_desktop_never_touches_real_taskbar(self):
        js = (SRC / "wicked-desktop" / "app.js").read_text()
        self.assertIn("never hides or replaces your Windows taskbar", js)


if __name__ == "__main__":
    unittest.main()
