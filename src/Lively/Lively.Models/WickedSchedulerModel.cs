using Lively.Models.Enums;
using System;
using System.Collections.Generic;
using System.Linq;

namespace Lively.Models
{
    /// <summary>
    /// A named desktop profile: a wallpaper plus the settings that go with
    /// it. Null setting values mean "leave the current setting alone".
    /// </summary>
    public class WickedProfileModel
    {
        public string Id { get; set; }
        public string Name { get; set; }
        /// <summary>Library wallpaper title to switch to (matched case-insensitively).</summary>
        public string WallpaperTitle { get; set; }
        /// <summary>Optional exact library folder; wins over title matching.</summary>
        public string WallpaperFolderPath { get; set; }
        public int? AudioVolumeGlobal { get; set; }
        public WallpaperScaler? WallpaperScaling { get; set; }
        public AppRules? AppFullscreenPause { get; set; }
        public AppRules? BatteryPause { get; set; }
        public AppRules? PowerSaveModePause { get; set; }
    }

    /// <summary>
    /// One schedule rule: on the given days, between StartTime and EndTime
    /// (local time, "HH:mm"), the named profile wins. Windows may cross
    /// midnight (e.g. 22:00-06:00); the day list refers to the start day.
    /// Higher Priority wins when rules overlap.
    /// </summary>
    public class WickedScheduleRuleModel
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public bool Enabled { get; set; } = true;
        /// <summary>Days the window starts on, e.g. ["Mon","Tue","Wed","Thu","Fri"].</summary>
        public List<string> Days { get; set; } = new List<string>();
        public string StartTime { get; set; } = "09:00";
        public string EndTime { get; set; } = "17:00";
        public string ProfileId { get; set; }
        public int Priority { get; set; }
    }

    public class WickedSchedulerSettingsModel
    {
        /// <summary>Master switch. Off by default: nothing changes until enabled.</summary>
        public bool Enabled { get; set; }
        /// <summary>Manually chosen profile, used when no rule matches.</summary>
        public string ActiveProfileId { get; set; }
        /// <summary>Profile forced when battery is low and not charging (null = off).</summary>
        public string BatterySaverProfileId { get; set; } = "battery-saver";
        public int BatteryThresholdPercent { get; set; } = 25;
        public List<WickedProfileModel> Profiles { get; set; } = CreateDefaultProfiles();
        public List<WickedScheduleRuleModel> Rules { get; set; } = CreateDefaultRules();

        public WickedProfileModel GetProfile(string id) =>
            string.IsNullOrWhiteSpace(id) ? null
            : Profiles?.FirstOrDefault(p => string.Equals(p.Id, id, StringComparison.OrdinalIgnoreCase));

        public static List<WickedProfileModel> CreateDefaultProfiles() => new List<WickedProfileModel>
        {
            new WickedProfileModel
            {
                Id = "day", Name = "Day", WallpaperTitle = "Sakura Shrine",
                AudioVolumeGlobal = 60, WallpaperScaling = WallpaperScaler.auto,
                AppFullscreenPause = AppRules.pause, BatteryPause = AppRules.ignore
            },
            new WickedProfileModel
            {
                Id = "work", Name = "Work", WallpaperTitle = "Wicked Widgets",
                AudioVolumeGlobal = 25, WallpaperScaling = WallpaperScaler.auto,
                AppFullscreenPause = AppRules.pause, BatteryPause = AppRules.pause
            },
            new WickedProfileModel
            {
                Id = "gaming", Name = "Gaming", WallpaperTitle = "Glitch Wave",
                AudioVolumeGlobal = 40, WallpaperScaling = WallpaperScaler.uniformFill,
                AppFullscreenPause = AppRules.pause, BatteryPause = AppRules.pause,
                PowerSaveModePause = AppRules.pause
            },
            new WickedProfileModel
            {
                Id = "chill", Name = "Chill", WallpaperTitle = "Lo-Fi Room",
                AudioVolumeGlobal = 45, WallpaperScaling = WallpaperScaler.auto,
                AppFullscreenPause = AppRules.pause, BatteryPause = AppRules.ignore
            },
            new WickedProfileModel
            {
                Id = "night", Name = "Night Hacker", WallpaperTitle = "Hacker Terminal",
                AudioVolumeGlobal = 30, WallpaperScaling = WallpaperScaler.auto,
                AppFullscreenPause = AppRules.pause, BatteryPause = AppRules.pause
            },
            new WickedProfileModel
            {
                Id = "battery-saver", Name = "Battery Saver", WallpaperTitle = "Moonlit Tide",
                AudioVolumeGlobal = 0, WallpaperScaling = WallpaperScaler.auto,
                AppFullscreenPause = AppRules.pause, BatteryPause = AppRules.pause,
                PowerSaveModePause = AppRules.pause
            }
        };

        public static List<WickedScheduleRuleModel> CreateDefaultRules() => new List<WickedScheduleRuleModel>
        {
            new WickedScheduleRuleModel
            {
                Id = "weekday-work", Name = "Weekday work hours", Enabled = true,
                Days = new List<string> { "Mon", "Tue", "Wed", "Thu", "Fri" },
                StartTime = "09:00", EndTime = "17:00", ProfileId = "work", Priority = 10
            },
            new WickedScheduleRuleModel
            {
                Id = "evening-chill", Name = "Evening chill", Enabled = true,
                Days = new List<string> { "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun" },
                StartTime = "19:00", EndTime = "23:00", ProfileId = "chill", Priority = 5
            },
            new WickedScheduleRuleModel
            {
                Id = "night-hacker", Name = "Night hacker", Enabled = true,
                Days = new List<string> { "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun" },
                StartTime = "23:00", EndTime = "06:00", ProfileId = "night", Priority = 5
            },
            new WickedScheduleRuleModel
            {
                Id = "weekend-day", Name = "Weekend day", Enabled = true,
                Days = new List<string> { "Sat", "Sun" },
                StartTime = "08:00", EndTime = "19:00", ProfileId = "day", Priority = 1
            }
        };
    }

    public class WickedScheduleDecision
    {
        public string ProfileId { get; set; }
        public string Reason { get; set; }
    }

    /// <summary>
    /// Pure schedule evaluation: no I/O, no timers, fully unit-testable.
    /// Order: battery override, then highest-priority matching rule, then
    /// the manually active profile.
    /// </summary>
    public static class WickedScheduleEngine
    {
        public static WickedScheduleDecision Evaluate(
            WickedSchedulerSettingsModel settings, DateTime now,
            int? batteryPercent, bool isCharging)
        {
            if (settings == null || !settings.Enabled)
                return null;

            if (!isCharging && batteryPercent.HasValue
                && batteryPercent.Value <= Math.Max(0, Math.Min(100, settings.BatteryThresholdPercent))
                && settings.GetProfile(settings.BatterySaverProfileId) != null)
            {
                return new WickedScheduleDecision
                {
                    ProfileId = settings.BatterySaverProfileId,
                    Reason = $"Battery at {batteryPercent.Value}% (threshold {settings.BatteryThresholdPercent}%)"
                };
            }

            WickedScheduleRuleModel best = null;
            foreach (var rule in settings.Rules ?? Enumerable.Empty<WickedScheduleRuleModel>())
            {
                if (rule == null || !rule.Enabled)
                    continue;
                if (settings.GetProfile(rule.ProfileId) == null)
                    continue;
                if (!RuleMatches(rule, now))
                    continue;
                if (best == null || rule.Priority > best.Priority)
                    best = rule;
            }
            if (best != null)
            {
                return new WickedScheduleDecision
                {
                    ProfileId = best.ProfileId,
                    Reason = $"Rule '{best.Name}' ({best.StartTime}-{best.EndTime})"
                };
            }

            if (settings.GetProfile(settings.ActiveProfileId) != null)
            {
                return new WickedScheduleDecision
                {
                    ProfileId = settings.ActiveProfileId,
                    Reason = "Manually selected profile"
                };
            }
            return null;
        }

        public static bool RuleMatches(WickedScheduleRuleModel rule, DateTime now)
        {
            if (!TryParseTime(rule.StartTime, out var start) || !TryParseTime(rule.EndTime, out var end))
                return false;
            var time = now.TimeOfDay;
            if (start == end)
                return DayMatches(rule, now.DayOfWeek); // all-day rule
            if (start < end)
                return DayMatches(rule, now.DayOfWeek) && time >= start && time < end;
            // Overnight window: the day list refers to the day it starts.
            if (time >= start)
                return DayMatches(rule, now.DayOfWeek);
            if (time < end)
                return DayMatches(rule, now.AddDays(-1).DayOfWeek);
            return false;
        }

        public static bool DayMatches(WickedScheduleRuleModel rule, DayOfWeek day)
        {
            if (rule.Days == null || rule.Days.Count == 0)
                return true; // empty list = every day
            var code = day.ToString().Substring(0, 3);
            return rule.Days.Any(d => string.Equals(
                (d ?? string.Empty).Trim(), code, StringComparison.OrdinalIgnoreCase)
                || string.Equals((d ?? string.Empty).Trim(), day.ToString(), StringComparison.OrdinalIgnoreCase));
        }

        public static bool TryParseTime(string value, out TimeSpan time)
        {
            time = default;
            if (string.IsNullOrWhiteSpace(value))
                return false;
            var parts = value.Trim().Split(':');
            if (parts.Length != 2)
                return false;
            if (!int.TryParse(parts[0], out var hours) || !int.TryParse(parts[1], out var minutes))
                return false;
            if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59)
                return false;
            time = new TimeSpan(hours, minutes, 0);
            return true;
        }
    }
}


namespace Lively.Models
{
    /// <summary>
    /// Performance governor preferences. Toggleable, off by default.
    /// Wicked pack wallpapers read fpsCap/batteryHalve from their Customize
    /// panel; these settings are the app-level defaults the tray/CLI set.
    /// </summary>
    public class WickedPerformanceSettingsModel
    {
        public bool Enabled { get; set; }
        public int FpsCap { get; set; } = 60;
        public bool HalveFpsOnBattery { get; set; } = true;
        public bool PauseOnBatterySaver { get; set; }
    }
}
