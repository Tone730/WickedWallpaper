using Lively.Common;
using Lively.Common.Factories;
using Lively.Common.Helpers.Hardware;
using Lively.Common.Services;
using Lively.Core;
using Lively.Core.Display;
using Lively.Models;
using System;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Timer = System.Timers.Timer;

namespace Lively.Services
{
    /// <summary>
    /// Applies Wicked profiles on a schedule. Evaluation logic lives in
    /// <see cref="WickedScheduleEngine"/> (pure, testable); this service
    /// owns the timer, battery reading and wallpaper switching.
    ///
    /// Safety: disabled by default, checks every 30 seconds, only switches
    /// when the winning profile actually changes, and a missing wallpaper
    /// title simply leaves the current wallpaper alone (settings still
    /// apply). It never touches Explorer or the Windows taskbar.
    /// </summary>
    public class WickedSchedulerService : IWickedSchedulerService
    {
        private static readonly NLog.Logger Logger = NLog.LogManager.GetCurrentClassLogger();

        private readonly IUserSettingsService userSettings;
        private readonly IDesktopCore desktopCore;
        private readonly IDisplayManager displayManager;
        private readonly IWallpaperLibraryFactory wallpaperLibraryFactory;
        private readonly Timer timer;
        private readonly SemaphoreSlim gate = new SemaphoreSlim(1, 1);

        public bool IsRunning { get; private set; }
        public string LastAppliedProfileId { get; private set; }
        public string LastReason { get; private set; }

        public WickedSchedulerService(IUserSettingsService userSettings,
            IDesktopCore desktopCore,
            IDisplayManager displayManager,
            IWallpaperLibraryFactory wallpaperLibraryFactory)
        {
            this.userSettings = userSettings;
            this.desktopCore = desktopCore;
            this.displayManager = displayManager;
            this.wallpaperLibraryFactory = wallpaperLibraryFactory;

            timer = new Timer(30 * 1000) { AutoReset = true };
            timer.Elapsed += async (s, e) => await EvaluateNowAsync();
        }

        public void Start()
        {
            if (IsRunning)
                return;
            IsRunning = true;
            timer.Start();
            _ = EvaluateNowAsync();
            Logger.Info("Wicked scheduler started (enabled: {0}).",
                userSettings.Settings.Scheduler?.Enabled == true);
        }

        public void Stop()
        {
            IsRunning = false;
            timer.Stop();
        }

        public async Task EvaluateNowAsync()
        {
            var scheduler = userSettings.Settings.Scheduler;
            if (scheduler == null || !scheduler.Enabled)
                return;

            var decision = WickedScheduleEngine.Evaluate(
                scheduler, DateTime.Now,
                PowerUtil.GetBatteryLifePercent(), PowerUtil.IsCharging);
            if (decision == null)
                return;
            if (string.Equals(decision.ProfileId, LastAppliedProfileId, StringComparison.OrdinalIgnoreCase))
                return;

            await ApplyProfileInternalAsync(decision.ProfileId, decision.Reason);
        }

        public async Task<bool> ApplyProfileAsync(string profileId)
        {
            var scheduler = userSettings.Settings.Scheduler;
            if (scheduler?.GetProfile(profileId) == null)
                return false;
            scheduler.ActiveProfileId = profileId;
            userSettings.Save<SettingsModel>();
            return await ApplyProfileInternalAsync(profileId, "Manually applied");
        }

        private async Task<bool> ApplyProfileInternalAsync(string profileId, string reason)
        {
            if (!await gate.WaitAsync(0))
                return false;
            try
            {
                var profile = userSettings.Settings.Scheduler?.GetProfile(profileId);
                if (profile == null)
                    return false;

                ApplySettings(profile);
                var wallpaperApplied = await ApplyWallpaperAsync(profile);

                LastAppliedProfileId = profile.Id;
                LastReason = reason;
                Logger.Info("Wicked profile '{0}' applied ({1}); wallpaper {2}.",
                    profile.Name, reason, wallpaperApplied ? "switched" : "left as-is");
                return true;
            }
            catch (Exception ex)
            {
                Logger.Error(ex, "Wicked scheduler failed to apply profile '{0}'.", profileId);
                return false;
            }
            finally
            {
                gate.Release();
            }
        }

        private void ApplySettings(WickedProfileModel profile)
        {
            var settings = userSettings.Settings;
            if (profile.AudioVolumeGlobal.HasValue)
                settings.AudioVolumeGlobal = Math.Max(0, Math.Min(100, profile.AudioVolumeGlobal.Value));
            if (profile.WallpaperScaling.HasValue)
                settings.WallpaperScaling = profile.WallpaperScaling.Value;
            if (profile.AppFullscreenPause.HasValue)
                settings.AppFullscreenPause = profile.AppFullscreenPause.Value;
            if (profile.BatteryPause.HasValue)
                settings.BatteryPause = profile.BatteryPause.Value;
            if (profile.PowerSaveModePause.HasValue)
                settings.PowerSaveModePause = profile.PowerSaveModePause.Value;
            userSettings.Save<SettingsModel>();
        }

        private async Task<bool> ApplyWallpaperAsync(WickedProfileModel profile)
        {
            var model = FindWallpaper(profile);
            if (model == null)
            {
                Logger.Warn("Wicked profile '{0}': wallpaper '{1}' not found in library; keeping current.",
                    profile.Name, profile.WallpaperTitle);
                return false;
            }
            var display = displayManager.PrimaryDisplayMonitor;
            if (display == null)
                return false;
            await desktopCore.SetWallpaperAsync(model, display);
            return true;
        }

        private LibraryModel FindWallpaper(WickedProfileModel profile)
        {
            try
            {
                if (!string.IsNullOrWhiteSpace(profile.WallpaperFolderPath)
                    && Directory.Exists(profile.WallpaperFolderPath))
                {
                    return wallpaperLibraryFactory.CreateFromDirectory(profile.WallpaperFolderPath);
                }
                if (string.IsNullOrWhiteSpace(profile.WallpaperTitle))
                    return null;

                var installDir = Path.Combine(userSettings.Settings.WallpaperDir,
                    Constants.CommonPartialPaths.WallpaperInstallDir);
                if (!Directory.Exists(installDir))
                    return null;

                foreach (var folder in Directory.GetDirectories(installDir, "*", SearchOption.TopDirectoryOnly))
                {
                    try
                    {
                        var metadata = wallpaperLibraryFactory.GetMetadata(folder);
                        if (metadata != null && string.Equals(metadata.Title, profile.WallpaperTitle,
                                StringComparison.OrdinalIgnoreCase))
                        {
                            return wallpaperLibraryFactory.CreateFromDirectory(folder);
                        }
                    }
                    catch { /* skip unreadable library entries */ }
                }
            }
            catch (Exception ex)
            {
                Logger.Error(ex, "Wicked scheduler library scan failed.");
            }
            return null;
        }

        public void Dispose()
        {
            Stop();
            timer.Dispose();
            gate.Dispose();
        }
    }
}
