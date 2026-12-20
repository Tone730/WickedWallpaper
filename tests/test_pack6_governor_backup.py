"""Pack 6 wallpapers, performance governor, settings backup."""
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACK6 = ROOT / "wallpapers6-src"
EXPECTED = {"weather-live", "now-playing", "train-window", "cyberpunk-alley",
            "dragon-sky", "hacker-war-room", "aurora-lake", "neon-arcade"}


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8-sig")


class Pack6Tests(unittest.TestCase):
    def test_eight_wallpapers_complete(self):
        self.assertEqual({p.name for p in PACK6.iterdir() if p.is_dir()}, EXPECTED)
        for folder in PACK6.iterdir():
            for name in ("index.html", "app.js", "LivelyInfo.json",
                         "LivelyProperties.json", "preview.png.b64"):
                self.assertTrue((folder / name).is_file(), f"{folder.name}/{name}")

    def test_governor_in_every_wallpaper(self):
        for folder in PACK6.iterdir():
            js = (folder / "app.js").read_text()
            self.assertIn("fpsCap", js, folder.name)
            self.assertIn("batteryHalve", js, folder.name)
            props = json.loads((folder / "LivelyProperties.json").read_text())
            self.assertIn("fpsCap", props, folder.name)
            self.assertTrue(props["batteryHalve"]["value"], folder.name)

    def test_weather_opt_in_off_by_default(self):
        props = json.loads((PACK6 / "weather-live" / "LivelyProperties.json").read_text())
        self.assertFalse(props["weather"]["value"])
        js = (PACK6 / "weather-live" / "app.js").read_text()
        self.assertIn("if(!s.weather) return;", js)
        self.assertIn("api.open-meteo.com", js)

    def test_now_playing_visualizer(self):
        js = (PACK6 / "now-playing" / "app.js").read_text()
        self.assertIn("livelyAudioListener", js)

    def test_sound_wallpapers_default_off(self):
        for folder in PACK6.iterdir():
            props = json.loads((folder / "LivelyProperties.json").read_text())
            if "ambientSound" in props:
                self.assertFalse(props["ambientSound"]["value"], folder.name)

    def test_pack6_build_target(self):
        csproj = read("src/Lively/Lively/Lively.csproj")
        self.assertIn("BuildWallpaperPack6", csproj)
        self.assertIn("-Number 6 -SrcDir wallpapers6-src", csproj)


class GovernorNativeTests(unittest.TestCase):
    def test_governor_toggle_off_by_default(self):
        model = read("src/Lively/Lively.Models/WickedSchedulerModel.cs")
        self.assertIn("WickedPerformanceSettingsModel", model)
        governor = model.split("WickedPerformanceSettingsModel")[1]
        self.assertIn("public bool Enabled { get; set; }", governor)
        self.assertNotIn("Enabled { get; set; } = true", governor)
        cli = read("src/Lively/Lively.Common/CommandlineArgs.cs")
        self.assertIn('"fps"', cli)


class BackupTests(unittest.TestCase):
    def run_tool(self, *args):
        return subprocess.run([sys.executable, str(ROOT / "tools" / "settings_backup.py"), *args],
                              capture_output=True, text=True)

    def test_export_import_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            settings = Path(tmp) / "settings"
            settings.mkdir()
            (settings / "Settings.json").write_text('{"Scheduler": {"Enabled": true}}')
            (settings / "AppRules.json").write_text("[]")
            (settings / "Tokens.dat").write_text("secret")
            backup = Path(tmp) / "backup.zip"
            out = self.run_tool("--settings-dir", str(settings), "export", str(backup))
            self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
            with zipfile.ZipFile(backup) as zf:
                self.assertNotIn("Tokens.dat", zf.namelist())  # never back up tokens
            (settings / "Settings.json").write_text('{"Scheduler": {"Enabled": false}}')
            out = self.run_tool("--settings-dir", str(settings), "import", str(backup))
            self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
            restored = json.loads((settings / "Settings.json").read_text())
            self.assertTrue(restored["Scheduler"]["Enabled"])
            self.assertTrue((settings / "Settings.json.pre-import").exists())

    def test_import_refuses_foreign_zip(self):
        with tempfile.TemporaryDirectory() as tmp:
            foreign = Path(tmp) / "foreign.zip"
            with zipfile.ZipFile(foreign, "w") as zf:
                zf.writestr("Settings.json", "{}")
            out = self.run_tool("--settings-dir", tmp, "import", str(foreign))
            self.assertEqual(out.returncode, 2)


if __name__ == "__main__":
    unittest.main()
