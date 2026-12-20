using CommandLine;
using System;
using System.Collections.Generic;
using System.Text;

namespace Lively.Common
{
    //Note: Nullable bool is used because commandlineparser sets bool to true if argument is present regardless of user input.
    //Issue: https://github.com/commandlineparser/commandline/issues/702
    public static class CommandlineArgs
    {
        [Verb("app", isDefault: true, HelpText = "Application controls.")]
        public class AppOptions
        {
            [Option("showApp",
            Required = false,
            HelpText = "Open app window (true/false).")]
            public bool? ShowApp { get; set; }
            /*
            [Option("showTray",
            Required = false,
            HelpText = "Tray-icon visibility (true/false).")]
            public bool? ShowTray { get; set; }
            */
            [Option("showIcons",
            Required = false,
            HelpText = "Desktop icons visibility (true/false).")]
            public bool? ShowIcons { get; set; }

            [Option("volume",
            Required = false,
            HelpText = "Wallpaper audio level (0-100) or +/- for increment/decrement resp.")]
            public string Volume { get; set; }

            [Option("play",
            Required = false,
            HelpText = "Wallpaper playback state (true/false).")]
            public bool? Play { get; set; }

            [Option("startup",
            Required = false,
            HelpText = "Start with Windows (true/false).")]
            public bool? Startup { get; set; }

            [Option("shutdown",
            Required = false,
            HelpText = "Quit application.")]
            public bool? ShutdownApp { get; set; }

            [Option("restart",
            Required = false,
            HelpText = "Quit and relaunch application.")]
            public bool? RestartApp { get; set; }

            [Option("layout",
            Required = false,
            HelpText = "Set wallpaper placement method (per, span or duplicate).")]
            public string WallpaperArrangement { get; set; }
            [Option("scheduler",
            Required = false,
            HelpText = "Wicked scheduler auto-switch toggle (true/false). Off by default.")]
            public bool? Scheduler { get; set; }
            [Option("profile",
            Required = false,
            HelpText = "Apply a Wicked profile by id (day, work, gaming, chill, night, battery-saver).")]
            public string Profile { get; set; }
            [Option("fps",
            Required = false,
            HelpText = "Performance governor FPS cap (10-120), or 'off' to disable the governor.")]
            public string Fps { get; set; }
            [Option("playlist",
            Required = false,
            HelpText = "Wicked playlist rotation toggle (true/false). Off by default.")]
            public bool? Playlist { get; set; }
            [Option("playlist-next",
            Required = false,
            HelpText = "Advance the Wicked playlist to the next wallpaper now.")]
            public bool PlaylistNext { get; set; }
            [Option("playlist-interval",
            Required = false,
            HelpText = "Wicked playlist rotation interval in minutes (1-1440).")]
            public int? PlaylistInterval { get; set; }
            [Option("playlist-add",
            Required = false,
            HelpText = "Add wallpaper title(s) to the playlist rotation (comma-separated).")]
            public string PlaylistAdd { get; set; }
            [Option("playlist-remove",
            Required = false,
            HelpText = "Remove wallpaper title(s) from the playlist rotation (comma-separated).")]
            public string PlaylistRemove { get; set; }
            [Option("playlist-clear",
            Required = false,
            HelpText = "Clear the picked playlist (rotation falls back to whole library).")]
            public bool PlaylistClear { get; set; }
            [Option("playlist-loop",
            Required = false,
            HelpText = "Playlist loop mode: loop, once or pingpong.")]
            public string PlaylistLoop { get; set; }
        }

        [Verb("setwp", HelpText = "Apply wallpaper.")]
        public class SetWallpaperOptions
        {
            [Option("file",
            Required = true,
            HelpText = "Directory containing LivelyInfo.json project file or path to media file.\nSpecial parameter(s):\nrandom")]
            public string File { get; set; }

            [Option("monitor",
            Required = false,
            HelpText = "Index of the monitor to load the wallpaper on (optional).")]
            public int? Monitor { get; set; }

            public bool IsRandom => string.Equals(File, "random", StringComparison.OrdinalIgnoreCase);
            public bool IsReload => string.Equals(File, "reload", StringComparison.OrdinalIgnoreCase);
        }

        [Verb("closewp", HelpText = "Close wallpaper.")]
        public class CloseWallpaperOptions
        {
            [Option("monitor",
            Required = true,
            HelpText = "Index of the monitor to close wallpaper, if -1 all running wallpapers are closed.")]
            public int? Monitor { get; set; }
        }

        [Verb("seekwp", HelpText = "Set wallpaper playback position.")]
        public class SeekWallpaperOptions
        {
            [Option("value",
            Required = true,
            HelpText = "Seek percentage, optionally add +/- to seek from current position.")]
            public string Param { get; set; }

            [Option("monitor",
            Required = false,
            HelpText = "Index of the monitor to load the wallpaper on (optional).")]
            public int? Monitor { get; set; }
        }

        [Verb("setprop", HelpText = "Customise wallpaper.")]
        public class CustomiseWallpaperOptions
        {
            [Option("property",
            Required = true,
            HelpText = "syntax: keyvalue=value")]
            public string Param { get; set; }

            [Option("monitor",
            Required = false,
            HelpText = "Index of the monitor to apply the wallpaper customisation.")]
            public int? Monitor { get; set; }
        }

        [Verb("screensaver", HelpText = "Screen saver control.")]
        public class ScreenSaverOptions
        {
            [Option("preview",
            Required = false,
            HelpText = "Show the ss in the ss selection dialog box, number represents the handle to the parent's window.")]
            public int? Preview { get; set; }

            [Option("configure",
            Required = false,
            HelpText = "Show the ss configuration dialog box.")]
            public bool? Configure { get; set; }

            [Option("show",
            Required = false,
            HelpText = "Show the ss full-screen, false cancels running ss.")]
            public bool? Show { get; set; }

            [Option("showExclusive",
            Required = false,
            HelpText = "Show the ss full-screen and avoid running wallpaper (if not running already.) To be used on app startup.")]
            public bool? ShowExclusive { get; set; }

            [Option("fadeIn",
            Required = false,
            HelpText = "Show fade-in transition at the start.")]
            public bool? IsFadeIn { get; set; }
        }

        [Verb("screenshot", HelpText = "Take wallpaper screenshot.")]
        public class ScreenshotOptions
        {
            [Option("file",
            Required = true,
            HelpText = "Save filepath (.jpg)")]
            public string File { get; set; }

            [Option("monitor",
            Required = false,
            HelpText = "Index of the monitor to capture screenshot.")]
            public int? Monitor { get; set; }
        }
    }
}
