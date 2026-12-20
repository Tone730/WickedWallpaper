using Lively.Common;
using Lively.Common.Factories;
using Lively.Common.Services;
using Lively.Core;
using Lively.Core.Display;
using Lively.Models;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Timer = System.Timers.Timer;

namespace Lively.Services
{
    /// <summary>
    /// Playlist rotation: cycles wallpapers every IntervalMinutes when the
    /// user has enabled it (off by default, tray toggle / --playlist).
    /// Empty title list = whole library. Shuffle avoids immediate repeats.
    /// The scheduler wins conflicts: if a schedule profile applied a
    /// wallpaper recently, rotation still only fires on its own interval,
    /// and turning the playlist off stops it instantly.
    /// </summary>
    public class WickedPlaylistService : IWickedPlaylistService
    {
        private static readonly NLog.Logger Logger = NLog.LogManager.GetCurrentClassLogger();

        private readonly IUserSettingsService userSettings;
        private readonly IDesktopCore desktopCore;
        private readonly IDisplayManager displayManager;
        private readonly IWallpaperLibraryFactory wallpaperLibraryFactory;
        private readonly Timer timer;
        private readonly SemaphoreSlim gate = new SemaphoreSlim(1, 1);
        private readonly Random rng = new Random();
        private DateTime lastAdvance = DateTime.MinValue;

        public bool IsRunning { get; private set; }
        public string LastWallpaperTitle { get; private set; }

        public WickedPlaylistService(IUserSettingsService userSettings,
            IDesktopCore desktopCore,
            IDisplayManager displayManager,
            IWallpaperLibraryFactory wallpaperLibraryFactory)
        {
            this.userSettings = userSettings;
            this.desktopCore = desktopCore;
            this.displayManager = displayManager;
            this.wallpaperLibraryFactory = wallpaperLibraryFactory;
            LastWallpaperTitle = userSettings.Settings.Playlist?.LastWallpaperTitle;

            // Check once a minute; advance only when the interval elapsed.
            timer = new Timer(60 * 1000) { AutoReset = true };
            timer.Elapsed += async (s, e) => await TickAsync();
        }

        public void Start()
        {
            if (IsRunning)
                return;
            IsRunning = true;
            lastAdvance = DateTime.Now;
            timer.Start();
        }

        public void Stop()
        {
            IsRunning = false;
            timer.Stop();
        }

        private async Task TickAsync()
        {
            var playlist = userSettings.Settings.Playlist;
            if (playlist == null || !playlist.Enabled)
                return;
            var interval = Math.Max(1, Math.Min(24 * 60, playlist.IntervalMinutes));
            if (DateTime.Now - lastAdvance < TimeSpan.FromMinutes(interval))
                return;
            await NextAsync();
        }

        public async Task<bool> NextAsync()
        {
            if (!await gate.WaitAsync(0))
                return false;
            try
            {
                var playlist = userSettings.Settings.Playlist;
                var candidates = FindCandidates(playlist);
                if (candidates.Count == 0)
                {
                    Logger.Warn("Wicked playlist: no wallpapers found to rotate.");
                    return false;
                }
                var pick = PickNext(candidates, playlist);
                var display = displayManager.PrimaryDisplayMonitor;
                if (display == null)
                    return false;
                await desktopCore.SetWallpaperAsync(pick.Model, display);
                LastWallpaperTitle = pick.Title;
                lastAdvance = DateTime.Now;
                if (playlist != null)
                {
                    playlist.LastWallpaperTitle = pick.Title;
                    userSettings.Save<SettingsModel>();
                }
                Logger.Info("Wicked playlist: rotated to '{0}'.", pick.Title);
                return true;
            }
            catch (Exception ex)
            {
                Logger.Error(ex, "Wicked playlist rotation failed.");
                return false;
            }
            finally
            {
                gate.Release();
            }
        }

        private (LibraryModel Model, string Title) PickNext(
            List<(LibraryModel Model, string Title)> candidates,
            WickedPlaylistSettingsModel playlist)
        {
            var pool = candidates
                .Where(c => !string.Equals(c.Title, LastWallpaperTitle,
                    StringComparison.OrdinalIgnoreCase))
                .ToList();
            if (pool.Count == 0)
                pool = candidates;
            if (playlist != null && playlist.Shuffle)
                return pool[rng.Next(pool.Count)];
            var index = candidates.FindIndex(c => string.Equals(c.Title,
                LastWallpaperTitle, StringComparison.OrdinalIgnoreCase));
            var mode = (playlist?.LoopMode ?? "loop").Trim().ToLowerInvariant();
            if (mode == "once")
            {
                // Play through the picked list once, then stop rotating.
                if (index >= candidates.Count - 1)
                {
                    if (playlist != null)
                    {
                        playlist.Enabled = false;
                        userSettings.Save<SettingsModel>();
                    }
                    Logger.Info("Wicked playlist: finished (loop mode once), rotation off.");
                    return candidates[candidates.Count - 1];
                }
                return candidates[index + 1];
            }
            if (mode == "pingpong" && candidates.Count > 1)
            {
                var direction = playlist.Direction < 0 ? -1 : 1;
                var next = index + direction;
                if (next >= candidates.Count || next < 0)
                {
                    direction = -direction;
                    playlist.Direction = direction;
                    next = index + direction;
                }
                return candidates[Math.Max(0, Math.Min(candidates.Count - 1, next))];
            }
            return candidates[(index + 1) % candidates.Count];
        }

        private List<(LibraryModel Model, string Title)> FindCandidates(
            WickedPlaylistSettingsModel playlist)
        {
            var result = new List<(LibraryModel Model, string Title)>();
            try
            {
                var installDir = Path.Combine(userSettings.Settings.WallpaperDir,
                    Constants.CommonPartialPaths.WallpaperInstallDir);
                if (!Directory.Exists(installDir))
                    return result;
                var wanted = playlist?.WallpaperTitles?
                    .Where(t => !string.IsNullOrWhiteSpace(t))
                    .Select(t => t.Trim())
                    .ToList();
                foreach (var folder in Directory.GetDirectories(installDir, "*",
                    SearchOption.TopDirectoryOnly))
                {
                    try
                    {
                        var metadata = wallpaperLibraryFactory.GetMetadata(folder);
                        if (metadata == null || string.IsNullOrWhiteSpace(metadata.Title))
                            continue;
                        if (wanted != null && wanted.Count > 0 && !wanted.Any(t =>
                            string.Equals(t, metadata.Title, StringComparison.OrdinalIgnoreCase)))
                            continue;
                        result.Add((wallpaperLibraryFactory.CreateFromDirectory(folder),
                            metadata.Title));
                    }
                    catch { /* skip unreadable library entries */ }
                }
            }
            catch (Exception ex)
            {
                Logger.Error(ex, "Wicked playlist library scan failed.");
            }
            return result.OrderBy(c => c.Title, StringComparer.OrdinalIgnoreCase).ToList();
        }

        public void Dispose()
        {
            Stop();
            timer.Dispose();
            gate.Dispose();
        }
    }
}
