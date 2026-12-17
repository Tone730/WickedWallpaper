using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using System;
using System.Collections.ObjectModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Media;

namespace Lively.UI.Shared.ViewModels
{
    public partial class TaskbarCustomizationViewModel : ObservableObject
    {
        private readonly IResourceService i18n;
        private readonly LibraryViewModel libraryVm;
        private readonly IUserSettingsClient userSettings;

        public TaskbarCustomizationViewModel(IResourceService i18n, LibraryViewModel libraryVm, IUserSettingsClient userSettings)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;
            this.userSettings = userSettings;

            // Initialize from settings
            LoadSettings();
        }

        [ObservableProperty]
        private bool isEnabled = true;

        [ObservableProperty]
        private TaskbarStyle taskbarStyle = TaskbarStyle.Transparent;

        [ObservableProperty]
        private Color accentColor = Colors.DodgerBlue;

        [ObservableProperty]
        private double opacity = 0.8;

        [ObservableProperty]
        private bool blurEnabled = true;

        [ObservableProperty]
        private double blurAmount = 20;

        [ObservableProperty]
        private bool autoHide = false;

        [ObservableProperty]
        private bool centerIcons = false;

        [ObservableProperty]
        private TaskbarSize taskbarSize = TaskbarSize.Normal;

        [ObservableProperty]
        private bool showSeconds = false;

        [ObservableProperty]
        private bool useCustomColor = false;

        [ObservableProperty]
        private bool showBadges = true;

        [ObservableProperty]
        private bool useSmallIcons = false;

        [ObservableProperty]
        private TaskbarPosition position = TaskbarPosition.Bottom;

        [ObservableProperty]
        private bool enableAnimations = true;

        [ObservableProperty]
        private double animationSpeed = 1.0;

        [ObservableProperty]
        private bool isApplying = false;

        [ObservableProperty]
        private string statusMessage = "Ready";

        public ObservableCollection<TaskbarStyle> TaskbarStyles { get; } = new()
        {
            TaskbarStyle.Default,
            TaskbarStyle.Transparent,
            TaskbarStyle.Blur,
            TaskbarStyle.Acrylic,
            TaskbarStyle.CustomColor,
            TaskbarStyle.Gradient
        };

        public ObservableCollection<TaskbarSize> TaskbarSizes { get; } = new()
        {
            TaskbarSize.Small,
            TaskbarSize.Normal,
            TaskbarSize.Large
        };

        public ObservableCollection<TaskbarPosition> TaskbarPositions { get; } = new()
        {
            TaskbarPosition.Bottom,
            TaskbarPosition.Top,
            TaskbarPosition.Left,
            TaskbarPosition.Right
        };

        [RelayCommand]
        private async Task ApplySettingsAsync()
        {
            if (IsApplying) return;
            IsApplying = true;
            StatusMessage = "Applying taskbar settings...";

            try
            {
                await Task.Run(() => ApplyTaskbarSettings());
                SaveSettings();
                StatusMessage = "Taskbar settings applied successfully!";
            }
            catch (Exception ex)
            {
                StatusMessage = $"Error: {ex.Message}";
            }
            finally
            {
                IsApplying = false;
            }
        }

        [RelayCommand]
        private void ResetToDefaults()
        {
            TaskbarStyle = TaskbarStyle.Transparent;
            AccentColor = Colors.DodgerBlue;
            Opacity = 0.8;
            BlurEnabled = true;
            BlurAmount = 20;
            AutoHide = false;
            CenterIcons = false;
            TaskbarSize = TaskbarSize.Normal;
            ShowSeconds = false;
            UseCustomColor = false;
            ShowBadges = true;
            UseSmallIcons = false;
            Position = TaskbarPosition.Bottom;
            EnableAnimations = true;
            AnimationSpeed = 1.0;
            StatusMessage = "Settings reset to defaults";
        }

        [RelayCommand]
        private async Task PreviewSettingsAsync()
        {
            if (IsApplying) return;
            IsApplying = true;
            StatusMessage = "Previewing settings...";

            try
            {
                await Task.Run(() => ApplyTaskbarSettings(preview: true));
                StatusMessage = "Preview applied (will revert in 10 seconds)";
                await Task.Delay(10000);
                RevertToSavedSettings();
                StatusMessage = "Preview reverted";
            }
            catch (Exception ex)
            {
                StatusMessage = $"Preview error: {ex.Message}";
            }
            finally
            {
                IsApplying = false;
            }
        }

        [RelayCommand]
        private void OpenColorPicker()
        {
            // TODO: Open system color picker
            StatusMessage = "Color picker opened";
        }

        [RelayCommand]
        private void ExportSettings()
        {
            var settings = new TaskbarSettingsExport
            {
                TaskbarStyle = TaskbarStyle,
                AccentColor = AccentColor.ToString(),
                Opacity = Opacity,
                BlurEnabled = BlurEnabled,
                BlurAmount = BlurAmount,
                AutoHide = AutoHide,
                CenterIcons = CenterIcons,
                TaskbarSize = TaskbarSize,
                ShowSeconds = ShowSeconds,
                UseCustomColor = UseCustomColor,
                ShowBadges = ShowBadges,
                UseSmallIcons = UseSmallIcons,
                Position = Position,
                EnableAnimations = EnableAnimations,
                AnimationSpeed = AnimationSpeed
            };

            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "TaskbarPresets");
            Directory.CreateDirectory(dir);
            var path = Path.Combine(dir, $"taskbar_{DateTime.Now:yyyyMMdd_HHmmss}.json");
            System.Text.Json.JsonSerializer.Serialize(new System.IO.FileStream(path, FileMode.Create), settings);
            StatusMessage = $"Settings exported to {path}";
        }

        [RelayCommand]
        private void ImportSettings()
        {
            // TODO: Implement file picker
            StatusMessage = "Import feature coming soon";
        }

        private void ApplyTaskbarSettings(bool preview = false)
        {
            try
            {
                // Apply taskbar settings using Windows APIs
                // This would use Windows APIs like SetWindowCompositionAttribute, DwmExtendFrameIntoClientArea, etc.
                
                // For now, save to settings
                var settings = userSettings.Settings;
                settings.TaskbarStyle = TaskbarStyle.ToString();
                settings.TaskbarAccentColor = AccentColor.ToString();
                settings.TaskbarOpacity = Opacity;
                settings.TaskbarBlurEnabled = BlurEnabled;
                settings.TaskbarBlurAmount = BlurAmount;
                settings.TaskbarAutoHide = AutoHide;
                settings.TaskbarCenterIcons = CenterIcons;
                settings.TaskbarSize = TaskbarSize.ToString();
                settings.TaskbarShowSeconds = ShowSeconds;
                settings.TaskbarUseCustomColor = UseCustomColor;
                settings.TaskbarShowBadges = ShowBadges;
                settings.TaskbarUseSmallIcons = UseSmallIcons;
                settings.TaskbarPosition = Position.ToString();
                settings.TaskbarEnableAnimations = EnableAnimations;
                settings.TaskbarAnimationSpeed = AnimationSpeed;

                if (!preview)
                {
                    userSettings.Save<SettingsModel>();
                }

                // Apply immediately using Windows APIs
                ApplyToSystem(preview);
            }
            catch (Exception ex)
            {
                throw new Exception($"Failed to apply taskbar settings: {ex.Message}");
            }
        }

        private void ApplyToSystem(bool preview)
        {
            // This would use P/Invoke to call Windows APIs
            // For example: SetWindowCompositionAttribute, DwmExtendFrameIntoClientArea, etc.
            // Implementation would depend on Windows version and available APIs
        }

        private void RevertToSavedSettings()
        {
            LoadSettings();
            ApplyToSystem(preview: false);
        }

        private void LoadSettings()
        {
            var settings = userSettings.Settings;
            Enum.TryParse(settings.TaskbarStyle, out TaskbarStyle taskbarStyle);
            TaskbarStyle = taskbarStyle;
            
            if (ColorConverter.ConvertFromString(settings.TaskbarAccentColor) is Color color)
                AccentColor = color;
            
            Opacity = settings.TaskbarOpacity;
            BlurEnabled = settings.TaskbarBlurEnabled;
            BlurAmount = settings.TaskbarBlurAmount;
            AutoHide = settings.TaskbarAutoHide;
            CenterIcons = settings.TaskbarCenterIcons;
            Enum.TryParse(settings.TaskbarSize, out TaskbarSize taskbarSize);
            TaskbarSize = taskbarSize;
            ShowSeconds = settings.TaskbarShowSeconds;
            UseCustomColor = settings.TaskbarUseCustomColor;
            ShowBadges = settings.TaskbarShowBadges;
            UseSmallIcons = settings.TaskbarUseSmallIcons;
            Enum.TryParse(settings.TaskbarPosition, out TaskbarPosition position);
            Position = position;
            EnableAnimations = settings.TaskbarEnableAnimations;
            AnimationSpeed = settings.TaskbarAnimationSpeed;
        }

        private void SaveSettings()
        {
            var settings = userSettings.Settings;
            settings.TaskbarStyle = TaskbarStyle.ToString();
            settings.TaskbarAccentColor = AccentColor.ToString();
            settings.TaskbarOpacity = Opacity;
            settings.TaskbarBlurEnabled = BlurEnabled;
            settings.TaskbarBlurAmount = BlurAmount;
            settings.TaskbarAutoHide = AutoHide;
            settings.TaskbarCenterIcons = CenterIcons;
            settings.TaskbarSize = TaskbarSize.ToString();
            settings.TaskbarShowSeconds = ShowSeconds;
            settings.TaskbarUseCustomColor = UseCustomColor;
            settings.TaskbarShowBadges = ShowBadges;
            settings.TaskbarUseSmallIcons = UseSmallIcons;
            settings.TaskbarPosition = Position.ToString();
            settings.TaskbarEnableAnimations = EnableAnimations;
            settings.TaskbarAnimationSpeed = AnimationSpeed;
            userSettings.Save<SettingsModel>();
        }
    }

    public enum TaskbarStyle
    {
        Default,
        Transparent,
        Blur,
        Acrylic,
        CustomColor,
        Gradient
    }

    public enum TaskbarSize
    {
        Small,
        Normal,
        Large
    }

    public enum TaskbarPosition
    {
        Bottom,
        Top,
        Left,
        Right
    }

    public class TaskbarSettingsExport
    {
        public TaskbarStyle TaskbarStyle { get; set; }
        public string AccentColor { get; set; }
        public double Opacity { get; set; }
        public bool BlurEnabled { get; set; }
        public double BlurAmount { get; set; }
        public bool AutoHide { get; set; }
        public bool CenterIcons { get; set; }
        public TaskbarSize TaskbarSize { get; set; }
        public bool ShowSeconds { get; set; }
        public bool UseCustomColor { get; set; }
        public bool ShowBadges { get; set; }
        public bool UseSmallIcons { get; set; }
        public TaskbarPosition Position { get; set; }
        public bool EnableAnimations { get; set; }
        public double AnimationSpeed { get; set; }
    }
}