using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using Lively.Models.Enums;
using System.Windows.Media;

namespace Lively.Services
{
    public partial class SlideshowService : ObservableObject
    {
        private readonly LibraryViewModel libraryVm;
        private readonly IDesktopCoreClient desktopCore;
        private readonly IDisplayManagerClient displayManager;
        private readonly IUserSettingsService userSettings;
        private readonly IDispatcherService dispatcher;
        private readonly IResourceService i18n;
        private readonly IFileService fileService;

        private Timer slideshowTimer;
        private CancellationTokenSource slideshowCts;
        private int currentIndex = -1;
        private bool isShuffled = false;

        [ObservableProperty]
        private bool isRunning = false;

        [ObservableProperty]
        private bool isPaused = false;

        [ObservableProperty]
        private TimeSpan interval = TimeSpan.FromMinutes(5);

        [ObservableProperty]
        private bool shuffle = false;

        [ObservableProperty]
        private bool loop = true;

        [ObservableProperty]
        private bool playAcrossMonitors = true;

        [ObservableProperty]
        private int currentSlideIndex = -1;

        [ObservableProperty]
        private int totalSlides = 0;

        [ObservableProperty]
        private TimeSpan timeRemaining;

        [ObservableProperty]
        private SlideshowMode mode = SlideshowMode.Sequential;

        [ObservableProperty]
        private ObservableCollection<SlideshowItem> playlist = new();

        [ObservableProperty]
        private SlideshowItem currentItem;

        [ObservableProperty]
        private bool isTransitioning = false;

        [ObservableProperty]
        private double transitionDuration = 1.0; // seconds

        [ObservableProperty]
        private TransitionEffect transitionEffect = TransitionEffect.Fade;

        private Timer countdownTimer;

        public enum SlideshowMode
        {
            Sequential,
            Shuffle,
            SingleLoop,
            PingPong
        }

        public enum TransitionEffect
        {
            None,
            Fade,
            SlideLeft,
            SlideRight,
            SlideUp,
            SlideDown,
            Zoom,
            Flip
        }

        public SlideshowService(
            LibraryViewModel libraryVm,
            IDesktopCoreClient desktopCore,
            IDisplayManagerClient displayManager,
            IUserSettingsService userSettings,
            IDispatcherService dispatcher,
            IResourceService i18n,
            IFileService fileService)
        {
            this.libraryVm = libraryVm;
            this.desktopCore = desktopCore;
            this.displayManager = displayManager;
            this.userSettings = userSettings;
            this.dispatcher = dispatcher;
            this.i18n = i18n;
            this.fileService = fileService;

            LoadSettings();
            BuildPlaylistFromLibrary();
        }

        public void LoadSettings()
        {
            Interval = TimeSpan.FromMinutes(userSettings.Settings.SlideshowInterval ?? 5);
            Shuffle = userSettings.Settings.SlideshowShuffle ?? false;
            Loop = userSettings.Settings.SlideshowLoop ?? true;
            PlayAcrossMonitors = userSettings.Settings.SlideshowPlayAcrossMonitors ?? true;
            TransitionDuration = userSettings.Settings.SlideshowTransitionDuration ?? 1.0;
            TransitionEffect = (TransitionEffect)(userSettings.Settings.SlideshowTransitionEffect ?? 1);
            Mode = (SlideshowMode)(userSettings.Settings.SlideshowMode ?? 0);
        }

        public void SaveSettings()
        {
            userSettings.Settings.SlideshowInterval = (int)Interval.TotalMinutes;
            userSettings.Settings.SlideshowShuffle = Shuffle;
            userSettings.Settings.SlideshowLoop = Loop;
            userSettings.Settings.SlideshowPlayAcrossMonitors = PlayAcrossMonitors;
            userSettings.Settings.SlideshowTransitionDuration = TransitionDuration;
            userSettings.Settings.SlideshowTransitionEffect = (int)TransitionEffect;
            userSettings.Settings.SlideshowMode = (int)Mode;
            userSettings.Save<SettingsModel>();
        }

        public void BuildPlaylistFromLibrary(WallpaperType? filter = null)
        {
            Playlist.Clear();

            var items = libraryVm.LibraryItems
                .Where(x => x.IsReadyToSet && (filter == null || x.LivelyInfo.Type == filter))
                .OrderBy(x => x.Title)
                .Select(x => new SlideshowItem
                {
                    WallpaperId = x.LivelyInfo.Id,
                    Path = x.LivelyInfoFolderPath,
                    Title = x.Title,
                    ThumbnailPath = x.ImagePath,
                    Type = x.LivelyInfo.Type,
                    Duration = Interval
                })
                .ToList();

            if (Shuffle)
            {
                var random = new Random();
                items = items.OrderBy(x => random.Next()).ToList();
            }

            Playlist.Clear();
            foreach (var item in items)
            {
                Playlist.Add(item);
            }

            TotalSlides = Playlist.Count;
        }

        [RelayCommand]
        private async Task StartAsync()
        {
            if (IsRunning) return;

            if (Playlist.Count == 0)
            {
                BuildPlaylistFromLibrary();
                if (Playlist.Count == 0)
                    return;
            }

            IsRunning = true;
            IsPaused = false;
            slideshowCts = new CancellationTokenSource();

            // Reset index if needed
            if (CurrentSlideIndex < 0 || CurrentSlideIndex >= Playlist.Count)
            {
                CurrentSlideIndex = 0;
            }

            // Start countdown timer
            countdownTimer?.Dispose();
            countdownTimer = new Timer(UpdateCountdown, null, 0, 1000);

            // Start slideshow timer
            slideshowTimer?.Dispose();
            slideshowTimer = new Timer(async _ => await NextSlideAsync(), null, TimeSpan.Zero, Interval);

            await dispatcher.TryEnqueue(() =>
            {
                CurrentSlideIndex = 0;
                CurrentItem = Playlist[0];
                TotalSlides = Playlist.Count;
            });

            await SetCurrentWallpaperAsync(Playlist[0]);
        }

        [RelayCommand]
        private void Pause()
        {
            if (!IsRunning || IsPaused) return;

            IsPaused = true;
            slideshowTimer?.Change(Timeout.Infinite, Timeout.Infinite);
            countdownTimer?.Dispose();
        }

        [RelayCommand]
        private void Resume()
        {
            if (!IsRunning || !IsPaused) return;

            IsPaused = false;
            slideshowTimer?.Change(TimeSpan.Zero, Interval);
            countdownTimer = new Timer(UpdateCountdown, null, 0, 1000);
        }

        [RelayCommand]
        private void Stop()
        {
            IsRunning = false;
            IsPaused = false;
            slideshowTimer?.Dispose();
            slideshowTimer = null;
            slideshowCts?.Cancel();
            slideshowCts?.Dispose();
            countdownTimer?.Dispose();
            countdownTimer = null;
            CurrentSlideIndex = -1;
            CurrentItem = null;
            TimeRemaining = TimeSpan.Zero;
        }

        [RelayCommand]
        private async Task NextSlideAsync()
        {
            if (!IsRunning || IsPaused || Playlist.Count == 0)
                return;

            IsTransitioning = true;

            int nextIndex;
            switch (Mode)
            {
                case SlideshowMode.Sequential:
                    nextIndex = (CurrentSlideIndex + 1) % Playlist.Count;
                    break;
                case SlideshowMode.Shuffle:
                    var random = new Random();
                    nextIndex = new Random().Next(Playlist.Count);
                    break;
                case SlideshowMode.SingleLoop:
                    nextIndex = (CurrentSlideIndex + 1) % Playlist.Count;
                    if (nextIndex == 0 && !Loop)
                    {
                        Stop();
                        return;
                    }
                    break;
                case SlideshowMode.PingPong:
                    // TODO: Implement ping-pong mode
                    nextIndex = (CurrentSlideIndex + 1) % Playlist.Count;
                    break;
                default:
                    nextIndex = (CurrentSlideIndex + 1) % Playlist.Count;
                    break;
            }

            if (nextIndex >= Playlist.Count)
            {
                if (Loop)
                    nextIndex = 0;
                else
                {
                    Stop();
                    return;
                }
            }

            // Apply transition
            await ApplyTransitionAsync(Playlist[nextIndex]);

            CurrentSlideIndex = nextIndex;
            CurrentItem = Playlist[nextIndex];
            TotalSlides = Playlist.Count;
        }

        [RelayCommand]
        private async Task PreviousSlideAsync()
        {
            if (!IsRunning || Playlist.Count == 0)
                return;

            int prevIndex = CurrentSlideIndex - 1;
            if (prevIndex < 0)
            {
                if (Loop)
                    prevIndex = Playlist.Count - 1;
                else
                    prevIndex = 0;
            }

            await ApplyTransitionAsync(Playlist[prevIndex]);
            CurrentSlideIndex = prevIndex;
            CurrentItem = Playlist[prevIndex];
        }

        [RelayCommand]
        private async Task GoToSlideAsync(int index)
        {
            if (index < 0 || index >= Playlist.Count)
                return;

            await ApplyTransitionAsync(Playlist[index]);
            CurrentSlideIndex = index;
            CurrentItem = Playlist[index];
        }

        private async Task SetCurrentWallpaperAsync(SlideshowItem item)
        {
            if (item == null) return;

            try
            {
                var wallpaper = libraryVm.LibraryItems.FirstOrDefault(x => x.LivelyInfoFolderPath == item.Path);
                if (wallpaper != null)
                {
                    if (PlayAcrossMonitors)
                    {
                        foreach (var monitor in displayManager.DisplayMonitors)
                        {
                            await desktopCore.SetWallpaper(wallpaper, monitor);
                        }
                    }
                    else
                    {
                        await desktopCore.SetWallpaper(wallpaper, displayManager.DisplayMonitors.FirstOrDefault(x => x.IsPrimary));
                    }
                }
            }
            catch (Exception ex)
            {
                // Log error
            }
        }

        private async Task ApplyTransitionAsync(SlideshowItem nextItem)
        {
            try
            {
                // Apply transition effect
                switch (TransitionEffect)
                {
                    case TransitionEffect.Fade:
                        // Fade transition would be handled by the wallpaper player
                        break;
                    case TransitionEffect.SlideLeft:
                    case TransitionEffect.SlideRight:
                    case TransitionEffect.SlideUp:
                    case TransitionEffect.SlideDown:
                        // Slide transitions
                        break;
                    case TransitionEffect.Zoom:
                        // Zoom transition
                        break;
                    case TransitionEffect.Flip:
                        // Flip transition
                        break;
                }

                await SetCurrentWallpaperAsync(nextItem);

                // Wait for transition duration
                await Task.Delay(TimeSpan.FromSeconds(TransitionDuration));
            }
            catch (Exception)
            {
                // Fallback to direct set
                await SetCurrentWallpaperAsync(nextItem);
            }
            finally
            {
                IsTransitioning = false;
            }
        }

        private void UpdateCountdown(object state)
        {
            if (!IsRunning || IsPaused)
                return;

            var elapsed = DateTime.Now - lastSlideTime;
            var remaining = Interval - elapsed;

            if (remaining < TimeSpan.Zero)
                remaining = TimeSpan.Zero;

            dispatcher.TryEnqueue(() =>
            {
                TimeRemaining = remaining;
            });
        }

        private DateTime lastSlideTime = DateTime.Now;

        private void OnSlideChanged()
        {
            lastSlideTime = DateTime.Now;
        }

        [RelayCommand]
        private void AddToPlaylist(string filePath)
        {
            if (string.IsNullOrEmpty(filePath) || !File.Exists(filePath))
                return;

            var item = new SlideshowItem
            {
                Path = filePath,
                Title = Path.GetFileNameWithoutExtension(filePath),
                ThumbnailPath = filePath,
                Type = FileTypes.GetFileType(filePath),
                Duration = Interval
            };

            Playlist.Add(item);
            TotalSlides = Playlist.Count;
        }

        [RelayCommand]
        private void RemoveFromPlaylist(SlideshowItem item)
        {
            if (item == null) return;

            var index = Playlist.IndexOf(item);
            if (index >= 0)
            {
                Playlist.RemoveAt(index);
                TotalSlides = Playlist.Count;

                if (CurrentSlideIndex >= index && CurrentSlideIndex > 0)
                    CurrentSlideIndex--;
            }
        }

        [RelayCommand]
        private void ClearPlaylist()
        {
            Playlist.Clear();
            TotalSlides = 0;
            CurrentSlideIndex = -1;
            CurrentItem = null;
        }

        [RelayCommand]
        private void ShufflePlaylist()
        {
            var random = new Random();
            var shuffled = Playlist.OrderBy(x => random.Next()).ToList();
            Playlist.Clear();
            foreach (var item in shuffled)
            {
                Playlist.Add(item);
            }
        }

        [RelayCommand]
        private void SavePlaylist(string name)
        {
            // Save playlist to file
            var playlistDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "Playlists");
            Directory.CreateDirectory(playlistDir);

            var playlistData = new
            {
                Name = name,
                Items = Playlist.Select(x => new
                {
                    x.Path,
                    x.Title,
                    x.Type,
                    x.Duration
                }).ToList(),
                Created = DateTime.Now,
                Settings = new
                {
                    Interval = Interval,
                    Shuffle = Shuffle,
                    Loop = Loop,
                    Mode = Mode,
                    TransitionDuration = TransitionDuration,
                    TransitionEffect = TransitionEffect
                }
            };

            var path = Path.Combine(playlistDir, $"{name}.json");
            System.Text.Json.JsonSerializer.Serialize(new FileStream(path, FileMode.Create), playlistData);
        }

        [RelayCommand]
        private void LoadPlaylist(string path)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
                return;

            var data = System.Text.Json.JsonSerializer.Deserialize<dynamic>(File.ReadAllText(path));
            // Load playlist data
        }

        public void Dispose()
        {
            Stop();
        }
    }

    public partial class SlideshowItem : ObservableObject
    {
        [ObservableProperty]
        private string wallpaperId;

        [ObservableProperty]
        private string path;

        [ObservableProperty]
        private string title;

        [ObservableProperty]
        private string thumbnailPath;

        [ObservableProperty]
        private WallpaperType type;

        [ObservableProperty]
        private TimeSpan duration = TimeSpan.FromMinutes(5);

        [ObservableProperty]
        private bool isEnabled = true;

        [ObservableProperty]
        private int order = 0;
    }
}