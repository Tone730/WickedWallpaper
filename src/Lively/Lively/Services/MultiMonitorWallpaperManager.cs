using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;
using System.Threading.Tasks;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using Lively.Models.Enums;
using System.Windows.Media;

namespace Lively.Services
{
    public partial class MultiMonitorWallpaperManager : ObservableObject
    {
        private readonly IDisplayManagerClient displayManager;
        private readonly IDesktopCoreClient desktopCore;
        private readonly LibraryViewModel libraryVm;
        private readonly IUserSettingsService userSettings;
        private readonly IDispatcherService dispatcher;
        private readonly IResourceService i18n;

        [ObservableProperty]
        private ObservableCollection<MonitorProfile> monitors = new();

        [ObservableProperty]
        private MonitorProfile selectedMonitor;

        [ObservableProperty]
        private WallpaperLayout layout = WallpaperLayout.Span;

        [ObservableProperty]
        private bool syncWallpapers = false;

        [ObservableProperty]
        private bool showMonitorIds = true;

        [ObservableProperty]
        private bool enableBezelCompensation = false;

        [ObservableProperty]
        private double bezelCompensationX = 0;

        [ObservableProperty]
        private double bezelCompensationY = 0;

        [ObservableProperty]
        private bool enablePerspectiveCorrection = false;

        [ObservableProperty]
        private double perspectiveDistance = 500; // mm

        [ObservableProperty]
        private ObservableCollection<MonitorWallpaperConfig> monitorConfigs = new();

        public ObservableCollection<WallpaperLayout> AvailableLayouts { get; } = new()
        {
            WallpaperLayout.Span,
            WallpaperLayout.Duplicate,
            WallpaperLayout.Individual,
            WallpaperLayout.Panorama,
            WallpaperLayout.Mosaic
        };

        public MultiMonitorWallpaperManager(
            IDisplayManagerClient displayManager,
            IDesktopCoreClient desktopCore,
            LibraryViewModel libraryVm,
            IUserSettingsService userSettings,
            IDispatcherService dispatcher,
            IResourceService i18n)
        {
            this.displayManager = displayManager;
            this.desktopCore = desktopCore;
            this.libraryVm = libraryVm;
            this.userSettings = userSettings;
            this.dispatcher = dispatcher;

            InitializeMonitors();
            LoadSettings();
        }

        private void InitializeMonitors()
        {
            Monitors.Clear();
            MonitorConfigs.Clear();

            foreach (var monitor in displayManager.DisplayMonitors)
            {
                var profile = new MonitorProfile
                {
                    DeviceName = monitor.DeviceName,
                    FriendlyName = monitor.FriendlyName,
                    IsPrimary = monitor.IsPrimary,
                    Bounds = monitor.Bounds,
                    WorkingArea = monitor.WorkingArea,
                    DpiX = monitor.DpiX,
                    DpiY = monitor.DpiY,
                    ScaleFactor = monitor.ScaleFactor,
                    RefreshRate = monitor.RefreshRate,
                    Orientation = monitor.Orientation,
                    IsEnabled = true
                };

                Monitors.Add(profile);

                MonitorConfigs.Add(new MonitorWallpaperConfig
                {
                    MonitorId = monitor.DeviceName,
                    WallpaperId = null,
                    WallpaperPath = null,
                    FitMode = WallpaperFitMode.Fill,
                    OffsetX = 0,
                    OffsetY = 0,
                    Scale = 1.0,
                    Rotation = 0
                });
            }

            if (Monitors.Any())
                SelectedMonitor = Monitors.First();
        }

        public void RefreshMonitors()
        {
            var currentNames = Monitors.Select(m => m.DeviceName).ToHashSet();
            var currentDisplayNames = displayManager.DisplayMonitors.Select(m => m.DeviceName).ToHashSet();

            // Add new monitors
            foreach (var monitor in displayManager.DisplayMonitors)
            {
                if (!currentNames.Contains(monitor.DeviceName))
                {
                    var profile = new MonitorProfile
                    {
                        DeviceName = monitor.DeviceName,
                        FriendlyName = monitor.FriendlyName,
                        IsPrimary = monitor.IsPrimary,
                        Bounds = monitor.Bounds,
                        WorkingArea = monitor.WorkingArea,
                        DpiX = monitor.DpiX,
                        DpiY = monitor.DpiY,
                        ScaleFactor = monitor.ScaleFactor,
                        RefreshRate = monitor.RefreshRate,
                        Orientation = monitor.Orientation,
                        IsEnabled = true
                    };

                    Monitors.Add(profile);

                    MonitorConfigs.Add(new MonitorWallpaperConfig
                    {
                        MonitorId = monitor.DeviceName,
                        WallpaperId = null,
                        WallpaperPath = null,
                        FitMode = WallpaperFitMode.Fill,
                        OffsetX = 0,
                        OffsetY = 0,
                        Scale = 1.0,
                        Rotation = 0
                    });
                }
            }

            // Remove disconnected monitors
            var toRemove = Monitors.Where(m => !currentDisplayNames.Contains(m.DeviceName)).ToList();
            foreach (var monitor in toRemove)
            {
                Monitors.Remove(monitor);
                var config = MonitorConfigs.FirstOrDefault(c => c.MonitorId == monitor.DeviceName);
                if (config != null)
                    MonitorConfigs.Remove(config);
            }

            if (Monitors.Any() && SelectedMonitor == null)
                SelectedMonitor = Monitors.First();
        }

        [RelayCommand]
        private async Task ApplyWallpaperToMonitorAsync(MonitorProfile monitor, LibraryModel wallpaper)
        {
            if (monitor == null || wallpaper == null)
                return;

            var config = MonitorConfigs.FirstOrDefault(c => c.MonitorId == monitor.DeviceName);
            if (config == null)
            {
                config = new MonitorWallpaperConfig { MonitorId = monitor.DeviceName };
                MonitorConfigs.Add(config);
            }

            try
            {
                await desktopCore.SetWallpaper(wallpaper, displayManager.DisplayMonitors.First(m => m.DeviceName == monitor.DeviceName));

                config.WallpaperId = wallpaper.LivelyInfo.Id;
                config.WallpaperPath = wallpaper.LivelyInfoFolderPath;
                config.FitMode = WallpaperFitMode.Fill;

                SaveSettings();
            }
            catch (Exception ex)
            {
                // Handle error
            }
        }

        [RelayCommand]
        private async Task ApplyLayoutAsync()
        {
            switch (Layout)
            {
                case WallpaperLayout.Span:
                    await ApplySpanLayoutAsync();
                    break;
                case WallpaperLayout.Duplicate:
                    await ApplyDuplicateLayoutAsync();
                    break;
                case WallpaperLayout.Individual:
                    // Already handled per-monitor
                    break;
                case WallpaperLayout.Panorama:
                    await ApplyPanoramaLayoutAsync();
                    break;
                case WallpaperLayout.Mosaic:
                    await ApplyMosaicLayoutAsync();
                    break;
            }
        }

        private async Task ApplySpanLayoutAsync()
        {
            if (SelectedMonitor == null) return;

            var wallpaper = libraryVm.LibraryItems.FirstOrDefault(x => x.LivelyInfoFolderPath == MonitorConfigs.First(c => c.MonitorId == SelectedMonitor.DeviceName).WallpaperPath);
            if (wallpaper == null) return;

            // Calculate total virtual screen bounds
            var minX = Monitors.Min(m => m.Bounds.X);
            var minY = Monitors.Min(m => m.Bounds.Y);
            var maxX = Monitors.Max(m => m.Bounds.X + m.Bounds.Width);
            var maxY = Monitors.Max(m => m.Bounds.Y + m.Bounds.Height);

            // Set wallpaper on primary monitor with span
            var primaryMonitor = Monitors.FirstOrDefault(m => m.IsPrimary) ?? Monitors.First();
            await desktopCore.SetWallpaper(
                libraryVm.LibraryItems.First(x => x.LivelyInfoFolderPath == MonitorConfigs.First(c => c.MonitorId == primaryMonitor.DeviceName).WallpaperPath),
                displayManager.DisplayMonitors.First(m => m.DeviceName == primaryMonitor.DeviceName)
            );

            // Configure other monitors to show portions
            foreach (var monitor in Monitors.Where(m => m != primaryMonitor))
            {
                // Calculate portion of image for this monitor
                var config = MonitorConfigs.FirstOrDefault(c => c.MonitorId == monitor.DeviceName);
                if (config != null)
                {
                    config.FitMode = WallpaperFitMode.Span;
                    // Calculate offset based on monitor position in virtual screen
                    config.OffsetX = -(monitor.Bounds.X - minX);
                    config.OffsetY = -(monitor.Bounds.Y - minY);
                }
            }

            SaveSettings();
        }

        private async Task ApplyDuplicateLayoutAsync()
        {
            if (MonitorConfigs.Count == 0) return;

            var primaryConfig = MonitorConfigs.FirstOrDefault();
            if (primaryConfig?.WallpaperPath == null) return;

            var wallpaper = libraryVm.LibraryItems.FirstOrDefault(x => x.LivelyInfoFolderPath == primaryConfig.WallpaperPath);
            if (wallpaper == null) return;

            foreach (var monitor in Monitors)
            {
                await desktopCore.SetWallpaper(wallpaper, displayManager.DisplayMonitors.First(m => m.DeviceName == monitor.DeviceName));

                var config = MonitorConfigs.FirstOrDefault(c => c.MonitorId == monitor.DeviceName);
                if (config != null)
                {
                    config.WallpaperId = wallpaper.LivelyInfo.Id;
                    config.WallpaperPath = wallpaper.LivelyInfoFolderPath;
                    config.FitMode = WallpaperFitMode.Fill;
                }
            }

            SaveSettings();
        }

        private async Task ApplyPanoramaLayoutAsync()
        {
            // Panorama: single wide image spread across all monitors
            if (SelectedMonitor == null) return;

            var config = MonitorConfigs.FirstOrDefault(c => c.MonitorId == SelectedMonitor.DeviceName);
            if (config?.WallpaperPath == null) return;

            var wallpaper = libraryVm.LibraryItems.FirstOrDefault(x => x.LivelyInfoFolderPath == config.WallpaperPath);
            if (wallpaper == null) return;

            // Calculate total width
            var totalWidth = Monitors.Sum(m => m.Bounds.Width);
            var totalHeight = Monitors.Max(m => m.Bounds.Height);

            // Set on primary with custom fit
            var primaryMonitor = Monitors.FirstOrDefault(m => m.IsPrimary) ?? Monitors.First();
            await desktopCore.SetWallpaper(wallpaper, displayManager.DisplayMonitors.First(m => m.DeviceName == primaryMonitor.DeviceName));

            // Configure each monitor to show its portion
            var currentX = 0;
            foreach (var monitor in Monitors.OrderBy(m => m.Bounds.X))
            {
                var config = MonitorConfigs.FirstOrDefault(c => c.MonitorId == monitor.DeviceName);
                if (config != null)
                {
                    config.FitMode = WallpaperFitMode.Custom;
                    config.OffsetX = -currentX;
                    config.OffsetY = 0;
                    config.Scale = (double)totalWidth / monitor.Bounds.Width;
                    currentX += monitor.Bounds.Width;
                }
            }

            SaveSettings();
        }

        private async Task ApplyMosaicLayoutAsync()
        {
            // Mosaic: different wallpaper on each monitor, arranged in grid
            var wallpapers = libraryVm.LibraryItems.Where(x => x.IsReadyToSet).ToList();
            if (wallpapers.Count == 0) return;

            var random = new Random();
            var shuffled = wallpapers.OrderBy(x => random.Next()).ToList();

            for (int i = 0; i < Monitors.Count && i < shuffled.Count; i++)
            {
                var monitor = Monitors[i];
                var wallpaper = shuffled[i];

                await desktopCore.SetWallpaper(wallpaper, displayManager.DisplayMonitors.First(m => m.DeviceName == monitor.DeviceName));

                var config = MonitorConfigs.FirstOrDefault(c => c.MonitorId == monitor.DeviceName);
                if (config != null)
                {
                    config.WallpaperId = wallpaper.LivelyInfo.Id;
                    config.WallpaperPath = wallpaper.LivelyInfoFolderPath;
                    config.FitMode = WallpaperFitMode.Fill;
                }
            }

            SaveSettings();
        }

        [RelayCommand]
        private void SetWallpaperForAll(LibraryModel wallpaper)
        {
            if (wallpaper == null) return;

            foreach (var monitor in Monitors)
            {
                var config = MonitorConfigs.FirstOrDefault(c => c.MonitorId == monitor.DeviceName);
                if (config != null)
                {
                    config.WallpaperId = wallpaper.LivelyInfo.Id;
                    config.WallpaperPath = wallpaper.LivelyInfoFolderPath;
                    config.FitMode = WallpaperFitMode.Fill;
                }
            }

            SaveSettings();
        }

        [RelayCommand]
        private void ClearAllWallpapers()
        {
            foreach (var config in MonitorConfigs)
            {
                config.WallpaperId = null;
                config.WallpaperPath = null;
            }
            SaveSettings();
        }

        [RelayCommand]
        private void ShuffleWallpapers()
        {
            var wallpapers = libraryVm.LibraryItems.Where(x => x.IsReadyToSet).ToList();
            if (wallpapers.Count == 0) return;

            var random = new Random();
            var shuffled = wallpapers.OrderBy(x => random.Next()).ToList();

            for (int i = 0; i < Monitors.Count && i < wallpapers.Count; i++)
            {
                var monitor = Monitors[i];
                var wallpaper = shuffled[i];

                var config = MonitorConfigs.FirstOrDefault(c => c.MonitorId == monitor.DeviceName);
                if (config != null)
                {
                    config.WallpaperId = wallpaper.LivelyInfo.Id;
                    config.WallpaperPath = wallpaper.LivelyInfoFolderPath;
                    config.FitMode = WallpaperFitMode.Fill;
                }
            }

            SaveSettings();
        }

        [RelayCommand]
        private void MirrorPrimary()
        {
            var primaryConfig = MonitorConfigs.FirstOrDefault(c => Monitors.Any(m => m.IsPrimary && m.DeviceName == c.MonitorId));
            if (primaryConfig?.WallpaperPath == null) return;

            foreach (var config in MonitorConfigs.Where(c => c != primaryConfig))
            {
                config.WallpaperId = primaryConfig.WallpaperId;
                config.WallpaperPath = primaryConfig.WallpaperPath;
                config.FitMode = primaryConfig.FitMode;
            }

            SaveSettings();
        }

        [RelayCommand]
        private void RotateWallpapers()
        {
            var configs = MonitorConfigs.Where(c => c.WallpaperPath != null).ToList();
            if (configs.Count < 2) return;

            var first = configs.First();
            for (int i = 0; i < configs.Count - 1; i++)
            {
                configs[i].WallpaperId = configs[i + 1].WallpaperId;
                configs[i].WallpaperPath = configs[i + 1].WallpaperPath;
                configs[i].FitMode = configs[i + 1].FitMode;
            }
            configs.Last().WallpaperId = first.WallpaperId;
            configs.Last().WallpaperPath = first.WallpaperPath;
            configs.Last().FitMode = first.FitMode;

            SaveSettings();
        }

        [RelayCommand]
        private void SaveLayout(string name)
        {
            var layoutData = new
            {
                Name = name,
                Layout = Layout.ToString(),
                SyncWallpapers = SyncWallpapers,
                Monitors = Monitors.Select(m => new
                {
                    m.DeviceName,
                    m.FriendlyName,
                    m.IsPrimary,
                    Bounds = new { m.Bounds.X, m.Bounds.Y, m.Bounds.Width, m.Bounds.Height },
                    m.DpiX,
                    m.DpiY,
                    m.ScaleFactor,
                    m.Orientation
                }).ToList(),
                Configs = MonitorConfigs.Select(c => new
                {
                    c.MonitorId,
                    c.WallpaperId,
                    c.WallpaperPath,
                    c.FitMode,
                    c.OffsetX,
                    c.OffsetY,
                    c.Scale,
                    c.Rotation
                }).ToList(),
                SavedAt = DateTime.Now
            };

            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "Layouts");
            Directory.CreateDirectory(dir);

            var path = Path.Combine(dir, $"{name}.json");
            System.Text.Json.JsonSerializer.Serialize(new FileStream(path, FileMode.Create), layoutData);
        }

        [RelayCommand]
        private void LoadLayout(string path)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
                return;

            var data = System.Text.Json.JsonSerializer.Deserialize<dynamic>(File.ReadAllText(path));
            // Load layout
        }

        private void LoadSettings()
        {
            // Load from settings
        }

        private void SaveSettings()
        {
            // Save to settings
        }
    }

    public partial class MonitorProfile : ObservableObject
    {
        [ObservableProperty]
        private string deviceName;

        [ObservableProperty]
        private string friendlyName;

        [ObservableProperty]
        private bool isPrimary;

        [ObservableProperty]
        private System.Drawing.Rectangle bounds;

        [ObservableProperty]
        private System.Drawing.Rectangle workingArea;

        [ObservableProperty]
        private double dpiX;

        [ObservableProperty]
        private double dpiY;

        [ObservableProperty]
        private double scaleFactor;

        [ObservableProperty]
        private int refreshRate;

        [ObservableProperty]
        private DisplayOrientation orientation;

        [ObservableProperty]
        private bool isEnabled = true;

        public string DisplayName => string.IsNullOrEmpty(FriendlyName) ? DeviceName : FriendlyName;
    }

    public partial class MonitorWallpaperConfig : ObservableObject
    {
        [ObservableProperty]
        private string monitorId;

        [ObservableProperty]
        private string wallpaperId;

        [ObservableProperty]
        private string wallpaperPath;

        [ObservableProperty]
        private WallpaperFitMode fitMode = WallpaperFitMode.Fill;

        [ObservableProperty]
        private double offsetX = 0;

        [ObservableProperty]
        private double offsetY = 0;

        [ObservableProperty]
        private double scale = 1.0;

        [ObservableProperty]
        private double rotation = 0;
    }

    public enum WallpaperLayout
    {
        Span,
        Duplicate,
        Individual,
        Panorama,
        Mosaic
    }

    public enum WallpaperFitMode
    {
        Fill,
        Fit,
        Stretch,
        Center,
        Tile,
        Span,
        Custom
    }
}