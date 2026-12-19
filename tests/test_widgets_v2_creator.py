"""Widgets v2 (pack 7), Creator Studio, gallery index."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8-sig")


class WidgetsV2Tests(unittest.TestCase):
    def test_new_widgets_present_and_toggleable(self):
        html = read("desktop-suite-src/wicked-widgets/index.html")
        for wid in ("w-pomodoro", "w-countdown", "w-habits", "w-world"):
            self.assertIn(f'id="{wid}"', html)
        props = json.loads(read("desktop-suite-src/wicked-widgets/LivelyProperties.json"))
        for key in ("showPomodoro", "showCountdown", "showHabits", "showWorld"):
            self.assertIn(key, props)
        js = read("desktop-suite-src/wicked-widgets/app.js")
        for token in ("pomoRender", "countRender", "habitRender", "worldRender",
                      "America/New_York", "Asia/Tokyo"):
            self.assertIn(token, js)

    def test_pack7_target(self):
        csproj = read("src/Lively/Lively/Lively.csproj")
        self.assertIn("BuildDesktopSuitePack7", csproj)
        self.assertIn("-Number 7 -SrcDir desktop-suite-src", csproj)


class CreatorStudioTests(unittest.TestCase):
    def run_tool(self, *args):
        return subprocess.run([sys.executable, str(ROOT / "tools" / "creator_studio.py"), *args],
                              capture_output=True, text=True)

    def test_list(self):
        out = self.run_tool("--list")
        self.assertEqual(out.returncode, 0)
        for name in ("particles", "waves", "starfield", "grid", "rain"):
            self.assertIn(name, out.stdout)

    def test_create_all_templates(self):
        with tempfile.TemporaryDirectory() as tmp:
            for template in ("particles", "waves", "starfield", "grid", "rain"):
                out = self.run_tool("--title", f"Test {template}", "--template", template,
                                    "--palette", "rose", "--out", tmp)
                self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
                folder = Path(tmp) / f"test-{template}"
                for name in ("index.html", "app.js", "LivelyInfo.json",
                             "LivelyProperties.json", "preview.png"):
                    self.assertTrue((folder / name).is_file(), f"{template}/{name}")
                js = (folder / "app.js").read_text()
                self.assertIn("fpsCap", js)       # governor included
                self.assertIn("batteryHalve", js)
                info = json.loads((folder / "LivelyInfo.json").read_text())
                self.assertEqual(info["Title"], f"Test {template}")

    def test_generated_wallpaper_scans_clean(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.run_tool("--title", "Clean One", "--template", "particles", "--out", tmp)
            out = subprocess.run(
                [sys.executable, str(ROOT / "tools" / "wallpaper_safety.py"),
                 str(Path(tmp) / "clean-one")], capture_output=True, text=True)
            self.assertEqual(out.returncode, 0, out.stdout)
            self.assertIn("CLEAN", out.stdout)


class GalleryTests(unittest.TestCase):
    def test_gallery_covers_all_packs(self):
        gallery = read("docs/GALLERY.md")
        for title in ("Sakura Shrine", "Wicked Widgets", "Wicked 3D Files",
                      "Weather Live", "Now Playing", "Hacker War Room"):
            self.assertIn(title, gallery)
        self.assertIn("41 total", gallery)


if __name__ == "__main__":
    unittest.main()
