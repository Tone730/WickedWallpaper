"""Playlist rotation (toggle, off by default) + flash guard."""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8-sig")


class PlaylistTests(unittest.TestCase):
    def test_model_off_by_default(self):
        model = read("src/Lively/Lively.Models/WickedPlaylistModel.cs")
        self.assertIn("public bool Enabled { get; set; }", model)
        self.assertNotIn("Enabled { get; set; } = true", model)
        self.assertIn("IntervalMinutes { get; set; } = 30", model)

    def test_service_gates_on_toggle(self):
        svc = read("src/Lively/Lively/Services/WickedPlaylistService.cs")
        self.assertIn("if (playlist == null || !playlist.Enabled)", svc)
        self.assertIn("NextAsync", svc)
        self.assertIn("Shuffle", svc)

    def test_wired_everywhere(self):
        self.assertIn("IWickedPlaylistService, WickedPlaylistService",
                      read("src/Lively/Lively/App.xaml.cs"))
        self.assertIn("Playlist Rotation", read("src/Lively/Lively/Services/Systray.cs"))
        self.assertIn("Rotate wallpapers", read("src/Lively/Lively/Services/Systray.cs"))
        self.assertIn("Next wallpaper now", read("src/Lively/Lively/Services/Systray.cs"))
        cli = read("src/Lively/Lively.Common/CommandlineArgs.cs")
        for opt in ('"playlist"', '"playlist-next"', '"playlist-interval"'):
            self.assertIn(opt, cli)
        settings = read("src/Lively/Lively.Models/SettingsModel.cs")
        self.assertIn("WickedPlaylistSettingsModel Playlist", settings)
        self.assertIn("Settings.Playlist == null",
                      read("src/Lively/Lively/Services/UserSettingsService.cs"))


class FlashGuardTests(unittest.TestCase):
    def test_creator_output_has_guard(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = subprocess.run(
                [sys.executable, str(ROOT / "tools" / "creator_studio.py"),
                 "--title", "Guard Test", "--template", "waves", "--out", tmp],
                capture_output=True, text=True)
            self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
            js = (Path(tmp) / "guard-test" / "app.js").read_text()
            self.assertIn("flashGuard", js)
            self.assertIn("prefers-reduced-motion", js)
            props = (Path(tmp) / "guard-test" / "LivelyProperties.json").read_text()
            self.assertIn("flashGuard", props)


if __name__ == "__main__":
    unittest.main()
