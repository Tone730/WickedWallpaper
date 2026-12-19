using System;
using System.Threading.Tasks;

namespace Lively.Common.Services
{
    /// <summary>
    /// Rotates wallpapers on an interval when enabled (off by default).
    /// </summary>
    public interface IWickedPlaylistService : IDisposable
    {
        bool IsRunning { get; }
        string LastWallpaperTitle { get; }
        void Start();
        void Stop();
        /// <summary>Advance to the next wallpaper immediately (also used by tray/CLI).</summary>
        Task<bool> NextAsync();
    }
}
