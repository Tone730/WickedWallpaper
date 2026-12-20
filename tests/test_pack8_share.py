"""Pack 8 wallpapers + setup share tool."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACK8 = ROOT / "wallpapers8-src"
EXPECTED = {"winter-village", "neon-rain-city", "sakura-river",
            "space-station", "desert-dunes", "code-waterfall"}


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8-sig")


class Pack8Tests(unittest.TestCase):
    def test_six_complete_with_governor_and_sound_off(self):
        self.assertEqual({p.name for p in PACK8.iterdir() if p.is_dir()}, EXPECTED)
        for folder in PACK8.iterdir():
            for name in ("index.html", "app.js", "LivelyInfo.json",
                         "LivelyProperties.json", "preview.png.b64"):
                self.assertTrue((folder / name).is_file(), f"{folder.name}/{name}")
            props = json.loads((folder / "LivelyProperties.json").read_text())
            self.assertIn("fpsCap", props)
            self.assertFalse(props["ambientSound"]["value"], folder.name)

    def test_pack8_target_and_gallery(self):
        self.assertIn("BuildWallpaperPack8", read("src/Lively/Lively/Lively.csproj"))
        gallery = read("docs/GALLERY.md")
        for title in ("Winter Village", "Code Waterfall", "55 total"):
            self.assertIn(title, gallery)


class ShareSetupTests(unittest.TestCase):
    def run_tool(self, *args):
        return subprocess.run([sys.executable, str(ROOT / "tools" / "share_setup.py"), *args],
                              capture_output=True, text=True)

    def test_export_import_roundtrip_strips_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "src"; src.mkdir()
            (src / "Settings.json").write_text(json.dumps({
                "Scheduler": {"Enabled": True, "Profiles": [
                    {"Id": "gaming", "WallpaperFolderPath": "C:/secret/path"}]},
                "Playlist": {"Enabled": False, "LoopMode": "pingpong",
                             "WallpaperTitles": ["Sakura Shrine"]},
                "WallpaperDir": "C:/private"}))
            share = Path(tmp) / "setup.json"
            out = self.run_tool("--settings-dir", str(src), "export", str(share))
            self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
            payload = json.loads(share.read_text())
            self.assertNotIn("WallpaperDir", payload["setup"])
            self.assertNotIn("WallpaperFolderPath",
                             payload["setup"]["Scheduler"]["Profiles"][0])
            dst = Path(tmp) / "dst"; dst.mkdir()
            (dst / "Settings.json").write_text('{"Theme": "dark"}')
            out = self.run_tool("--settings-dir", str(dst), "import", str(share))
            self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
            settings = json.loads((dst / "Settings.json").read_text())
            self.assertEqual(settings["Playlist"]["LoopMode"], "pingpong")
            self.assertEqual(settings["Theme"], "dark")  # untouched
            self.assertTrue((dst / "Settings.json.pre-import").exists())

    def test_import_refuses_foreign(self):
        with tempfile.TemporaryDirectory() as tmp:
            foreign = Path(tmp) / "x.json"
            foreign.write_text('{"kind": "other"}')
            out = self.run_tool("--settings-dir", tmp, "import", str(foreign))
            self.assertEqual(out.returncode, 2)


if __name__ == "__main__":
    unittest.main()
