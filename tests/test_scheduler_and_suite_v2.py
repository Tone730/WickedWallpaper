"""Scheduler/profiles, Desktop Suite v2 (pack 5) and safety scanner checks."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8-sig")


class SchedulerTests(unittest.TestCase):
    def test_scheduler_off_by_default_and_toggleable(self):
        model = read("src/Lively/Lively.Models/WickedSchedulerModel.cs")
        # master switch has no = true default (rules may default enabled)
        self.assertIn("Master switch. Off by default", model)
        master = model.split("WickedSchedulerSettingsModel")[1]
        self.assertIn("public bool Enabled { get; set; }", master)
        self.assertNotIn("public bool Enabled { get; set; } = true", master)
        systray = read("src/Lively/Lively/Services/Systray.cs")
        self.assertIn("Auto-switch by schedule", systray)
        self.assertIn("CheckOnClick = true", systray)
        cli = read("src/Lively/Lively.Common/CommandlineArgs.cs")
        self.assertIn('"scheduler"', cli)
        self.assertIn('"profile"', cli)

    def test_default_profiles_and_rules(self):
        model = read("src/Lively/Lively.Models/WickedSchedulerModel.cs")
        for profile in ("day", "work", "gaming", "chill", "night", "battery-saver"):
            self.assertIn(f'Id = "{profile}"', model)
        self.assertIn('"23:00"', model)  # overnight rule
        self.assertIn('"06:00"', model)
        self.assertIn("BatteryThresholdPercent { get; set; } = 25", model)

    def test_engine_order_battery_then_rules_then_manual(self):
        model = read("src/Lively/Lively.Models/WickedSchedulerModel.cs")
        battery = model.index("BatterySaverProfileId")
        rules = model.index("WickedScheduleRuleModel best")
        manual = model.index("Manually selected profile")
        self.assertLess(battery, rules)
        self.assertLess(rules, manual)

    def test_service_registered_and_started(self):
        app = read("src/Lively/Lively/App.xaml.cs")
        self.assertIn("AddSingleton<IWickedSchedulerService, WickedSchedulerService>", app)
        self.assertIn("GetRequiredService<IWickedSchedulerService>().Start()", app)
        service = read("src/Lively/Lively/Services/WickedSchedulerService.cs")
        self.assertIn("LastAppliedProfileId", service)  # only switch on change
        self.assertIn("SetWallpaperAsync", service)

    def test_existing_settings_backfilled(self):
        svc = read("src/Lively/Lively/Services/UserSettingsService.cs")
        self.assertIn("Settings.Scheduler == null", svc)


class SuiteV2Tests(unittest.TestCase):
    def test_taskbar_enhancements(self):
        js = read("desktop-suite-src/wicked-desktop/app.js")
        for token in ("magnify", "autohide", "dockSize", "quick-btn", "bell-btn",
                      "togglePin", "contextmenu", "renderCalendar", "getBattery",
                      "recent-chip", "wicked-desktop:pinned"):
            self.assertIn(token, js)

    def test_3d_files_enhancements(self):
        js = read("desktop-suite-src/wicked-3d-files/app.js")
        for token in ("minimap", "Largest files", "Duplicates", "Bookmarks",
                      "Export report", "Screenshot", "ext:", "(newer|older):",
                      "colorMode === 'age'", "flyTo", "chips"):
            self.assertIn(token, js)
        # still read-only
        for banned in ("createWritable", "removeEntry", "showSaveFilePicker"):
            self.assertNotIn(banned, js)

    def test_pack5_target(self):
        csproj = read("src/Lively/Lively/Lively.csproj")
        self.assertIn("BuildDesktopSuitePack5", csproj)
        self.assertIn("-Number 5", csproj)

    def test_new_properties(self):
        desktop = json.loads(read("desktop-suite-src/wicked-desktop/LivelyProperties.json"))
        for key in ("dockSize", "autohide", "magnify"):
            self.assertIn(key, desktop)
        self.assertFalse(desktop["autohide"]["value"])  # toggle, not forced
        files = json.loads(read("desktop-suite-src/wicked-3d-files/LivelyProperties.json"))
        self.assertEqual(len(files["colorMode"]["items"]), 3)


class SafetyScannerTests(unittest.TestCase):
    def run_scanner(self, folder):
        return subprocess.run(
            [sys.executable, str(ROOT / "tools" / "wallpaper_safety.py"), "--json", str(folder)],
            capture_output=True, text=True)

    def test_clean_wallpaper(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "app.js").write_text("const x = 1; draw(x);")
            out = self.run_scanner(tmp)
            self.assertEqual(out.returncode, 0)
            result = json.loads(out.stdout)[0]
            self.assertEqual(result["verdict"], "CLEAN")

    def test_miner_flagged_high(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "app.js").write_text("eval(atob('x')); var m = new CoinHive.Anonymous('k');")
            out = self.run_scanner(tmp)
            self.assertEqual(out.returncode, 2)
            result = json.loads(out.stdout)[0]
            self.assertEqual(result["verdict"], "HIGH RISK")
            self.assertIn("MINER", result["badges"])
            self.assertIn("EVAL", result["badges"])

    def test_bundled_wallpapers_no_high_risk(self):
        out = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "wallpaper_safety.py"),
             "--library", str(ROOT / "wallpapers-src")],
            capture_output=True, text=True)
        self.assertEqual(out.returncode, 0, out.stdout)


if __name__ == "__main__":
    unittest.main()
