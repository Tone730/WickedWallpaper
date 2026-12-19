using System.Collections.Generic;

namespace Lively.Models
{
    /// <summary>
    /// Playlist rotation preferences. Toggleable, off by default: nothing
    /// rotates until the user flips Enabled (tray menu or --playlist true).
    /// An empty WallpaperTitles list rotates through the whole library.
    /// </summary>
    public class WickedPlaylistSettingsModel
    {
        public bool Enabled { get; set; }
        public int IntervalMinutes { get; set; } = 30;
        public bool Shuffle { get; set; } = true;
        public List<string> WallpaperTitles { get; set; } = new List<string>();
        public string LastWallpaperTitle { get; set; }
        /// <summary>loop (default), once (stop at end), pingpong (forward/back).</summary>
        public string LoopMode { get; set; } = "loop";
        /// <summary>Pingpong direction: 1 forward, -1 backward.</summary>
        public int Direction { get; set; } = 1;
    }
}
