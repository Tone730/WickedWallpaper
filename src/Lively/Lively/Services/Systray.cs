using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using Lively.Models.Enums;
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Input;
using Windows.UI.Notifications;

namespace Lively.Services
{
    public partial class Systray : ObservableObject
    {
        private readonly IUserSettingsService userSettings;
        private readonly IDispatcherService dispatcher;
        private readonly IDialogService dialogService;
        private readonly IFileService fileService;
        private readonly IDesktopCoreClient desktopCore;
        private readonly IDisplayManagerClient displayManager;
        private readonly IResourceService i18n;
        private readonly LibraryViewModel libraryVm;
        private readonly IHardwareUsageService hardwareUsage;

        private readonly System.Windows.Forms.NotifyIcon notifyIcon;
        private readonly System.Windows.Forms.ContextMenuStrip contextMenu;

        [ObservableProperty]
        private bool isVisible = true;

        [ObservableProperty]
        private string tooltipText = "Wicked Wallpaper";

        public Systray(
            IUserSettingsService userSettings,
            IDispatcherService dispatcher,
            IDialogService dialogService,
            IFileService fileService,
            IDesktopCoreClient desktopCore,
            IDisplayManagerClient displayManager,
            IResourceService i18n,
            LibraryViewModel libraryVm,
            IHardwareUsageService hardwareUsage)
        {
            this.userSettings = userSettings;
            this.dispatcher = dispatcher;
            this.dialogService = dialogService;
            this.fileService = fileService;
            this.desktopCore = desktopCore;
            this.displayManager = displayManager;
            this.i18n = i18n;
            this.libraryVm = libraryVm;

            InitializeTray();
            BuildContextMenu();
        }

        private void InitializeTray()
        {
            notifyIcon = new System.Windows.Forms.NotifyIcon
            {
                Icon = new System.Drawing.Icon("appicon.ico"),
                Text = "Wicked Wallpaper",
                Visible = true
            };

            notifyIcon.DoubleClick += (s, e) => ShowMainWindow();
            notifyIcon.ContextMenuStrip = contextMenu;
        }

        private void BuildContextMenu()
        {
            contextMenu = new System.Windows.Forms.ContextMenuStrip();

            // Open main window
            var openItem = new System.Windows.Forms.ToolStripMenuItem(i18n.GetString("Open/Content"), null, (s, e) => ShowMainWindow());
            openItem.Font = new System.Drawing.Font("Segoe UI", 9F, System.Drawing.FontStyle.Bold);
            contextMenu.Items.Add(openItem);

            contextMenu.Items.Add(new System.Windows.Forms.ToolStripSeparator());

            // Quick wallpaper actions
            var setWallpaperItem = new System.Windows.Forms.ToolStripMenuItem(i18n.GetString("SetWallpaper/Content"), null, async (s, e) => await SetRandomWallpaperAsync());
            contextMenu.Items.Add(setWallpaperItem);

            var nextWallpaperItem = new System.Windows.Forms.ToolStripMenuItem(i18n.GetString("NextWallpaper/Content"), null, async (s, e) => await NextWallpaperAsync());
            contextMenu.Items.Add(nextWallpaperItem);

            var prevWallpaperItem = new System.Windows.Forms.ToolStripMenuItem(i18n.GetString("PreviousWallpaper/Content"), null, async (s, e) => await PreviousWallpaperAsync());
            contextMenu.Items.Add(prevWallpaperItem);

            contextMenu.Items.Add(new System.Windows.Forms.ToolStripSeparator());

            // Performance monitoring
            var performanceItem = new System.Windows.Forms.ToolStripMenuItem(i18n.GetString("PerformanceMonitor/Content"), null, (s, e) => ShowPerformanceMonitor());
            contextMenu.Items.Add(performanceItem);

            contextMenu.Items.Add(new System.Windows.Forms.ToolStripSeparator());

            // Quick settings
            var settingsItem = new System.Windows.Forms.ToolStripMenuItem(i18n.GetString("Settings/Content"), null, (s, e) => ShowSettings());
            contextMenu.Items.Add(settingsItem);

            // Taskbar customization
            var taskbarItem = new System.Windows.Forms.ToolStripMenuItem(i18n.GetString("TitleTaskbarCustomization/Content"), null, async (s, e) => await ShowTaskbarCustomization());
            contextMenu.Items.Add(taskbarItem);

            // 3D File System Explorer
            var fileSystemItem = new System.Windows.Forms.ToolStripMenuItem(i18n.GetString("TitleFileSystem3D/Content"), null, async (s, e) => await ShowFileSystem3D());
            contextMenu.Items.Add(fileSystemItem);

            contextMenu.Items.Add(new System.Windows.Forms.ToolStripSeparator());

            // Exit
            var exitItem = new System.Windows.Forms.ToolStripMenuItem(i18n.GetString("Exit/Content"), null, (s, e) => ExitApplication());
            exitItem.Font = new System.Drawing.Font("Segoe UI", 9F);
            contextMenu.Items.Add(exitItem);
        }

        private void ShowMainWindow()
        {
            dispatcher.TryEnqueue(() =>
            {
                // Show main window logic
                App.Current.MainWindow?.Show();
                App.Current.MainWindow?.Activate();
            });
        }

        private async Task SetRandomWallpaperAsync()
        {
            try
            {
                await libraryVm.SetRandomWallpaperAsync();
            }
            catch (Exception ex)
            {
                await dialogService.ShowDialogAsync(ex.Message, i18n.GetString("TextError"), i18n.GetString("TextOk"));
            }
        }

        private async Task NextWallpaperAsync()
        {
            try
            {
                await libraryVm.NextWallpaperAsync();
            }
            catch (Exception ex)
            {
                await dialogService.ShowDialogAsync(ex.Message, i18n.GetString("TextError"), i18n.GetString("TextOk"));
            }
        }

        private async Task PreviousWallpaperAsync()
        {
            try
            {
                await libraryVm.PreviousWallpaperAsync();
            }
            catch (Exception ex)
            {
                await dialogService.ShowDialogAsync(ex.Message, i18n.GetString("TextError"), i18n.GetString("TextOk"));
            }
        }

        private void ShowPerformanceMonitor()
        {
            // Show performance monitor dialog
            var hwUsage = hardwareUsage.GetCurrentUsage();
            var message = $"CPU: {hwUsage.CpuUsage:F1}%\n" +
                          $"RAM: {hwUsage.MemoryUsage:F1}%\n" +
                          $"GPU: {hwUsage.GpuUsage:F1}%\n" +
                          $"Disk: {hwUsage.DiskUsage:F1}%\n" +
                          $"Network: {hwUsage.NetworkUsage:F1} KB/s";

            dialogService.ShowDialogAsync(message, "Performance Monitor", i18n.GetString("TextOk"));
        }

        private void ShowSettings()
        {
            dispatcher.TryEnqueue(() =>
            {
                // Navigate to settings page
                var mainVm = App.Services.GetRequiredService<MainViewModel>();
                mainVm.NavigateToSettings();
            });
        }

        private async Task ShowTaskbarCustomization()
        {
            await dialogService.ShowTaskbarCustomizationDialogAsync();
        }

        private async Task ShowFileSystem3D()
        {
            await dialogService.ShowFileSystem3DDialogAsync();
        }

        private void ExitApplication()
        {
            var result = await dialogService.ShowConfirmationDialogAsync(
                i18n.GetString("ConfirmExit/Message"),
                i18n.GetString("ConfirmExit/Title"));

            if (result)
            {
                App.Current.Shutdown();
            }
        }

        public void ShowNotification(string title, string message, NotificationType type = NotificationType.Info)
        {
            var toast = new ToastNotification(new ToastContent
            {
                Visual = new ToastVisual
                {
                    BindingGeneric = new ToastBindingGeneric
                    {
                        Children =
                        {
                            new AdaptiveText { Text = title },
                            new AdaptiveText { Text = message }
                        }
                    }
                }
            });

            ToastNotificationManager.CreateToastNotifier().Show(toast);
        }

        public void UpdateTooltip(string text)
        {
            TooltipText = text;
            notifyIcon.Text = text;
        }

        public void Dispose()
        {
            notifyIcon?.Dispose();
            contextMenu?.Dispose();
        }
    }

    public enum NotificationType
    {
        Info,
        Warning,
        Error,
        Success
    }
}