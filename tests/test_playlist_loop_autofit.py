"""Playlist multi-pick/loop modes + sizing presets/auto-fit."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8-sig")


class PlaylistLoopTests(unittest.TestCase):
    def test_loop_modes_model(self):
        model = read("src/Lively/Lively.Models/WickedPlaylistModel.cs")
        self.assertIn('LoopMode { get; set; } = "loop"', model)
        self.assertIn("Direction", model)

    def test_service_loop_modes(self):
        svc = read("src/Lively/Lively/Services/WickedPlaylistService.cs")
        for token in ('"once"', '"pingpong"', "playlist.Enabled = false"):
            self.assertIn(token, svc)

    def test_multi_pick_cli(self):
        cli = read("src/Lively/Lively.Common/CommandlineArgs.cs")
        for opt in ('"playlist-add"', '"playlist-remove"', '"playlist-clear"',
                    '"playlist-loop"'):
            self.assertIn(opt, cli)
        handler = read("src/Lively/Lively/Commandline/CommandHandler.cs")
        self.assertIn("PlaylistAdd", handler)
        self.assertIn("picked.Add", handler)
        self.assertIn("picked.Clear()", handler)

    def test_tray_loop_menu(self):
        tray = read("src/Lively/Lively/Services/Systray.cs")
        for label in ("Loop forever", "Play once, then stop", "Ping-pong"):
            self.assertIn(label, tray)


class SizingTests(unittest.TestCase):
    def test_new_controls(self):
        props = json.loads(read("src/Lively/Lively/Assets/Plugins/Mpv/LivelyProperties.json"))
        for key in ("fit-preset", "auto-fit", "overscan", "sharpen", "scale-quality",
                    "scaler", "video-zoom", "panscan"):
            self.assertIn(key, props)
        self.assertTrue(props["auto-fit"]["value"])  # correction on by default
        self.assertEqual(len(props["fit-preset"]["items"]), 7)
        self.assertEqual(props["overscan"]["max"], 30)

    def test_player_autofit_and_presets(self):
        player = read("src/Lively/Lively/Core/Wallpapers/VideoMpvPlayer.cs")
        for token in ("autoFitCorrection", "ApplyFitPreset", "Cinematic",
                      "ewa_lanczossharp", '"overscan"'):
            self.assertIn(token, player)
        # Auto guarantees full screen: panscan 1 + cleared zoom/pan/align
        auto_block = player.split("case WallpaperScaler.auto:")[1]
        self.assertIn('"panscan", "1.0"', auto_block)
        self.assertIn('"video-zoom", "0.0"', auto_block)

    def test_vlc_accepts_new_keys(self):
        vlc = read("src/Lively/Lively.Player.Vlc/Form1.cs")
        for key in ('"overscan"', '"auto-fit"', '"fit-preset"', '"scale-quality"'):
            self.assertIn(key, vlc)


if __name__ == "__main__":
    unittest.main()
