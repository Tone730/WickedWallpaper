using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using Lively.Common.Services;

namespace Lively.Services
{
    [SupportedOSPlatform("windows")]
    public class DesktopShortcutService : IDesktopShortcutService
    {
        private readonly IUserSettingsService userSettings;
        private readonly IFileService fileService;
        private readonly IResourceService i18n;

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        private static extern int SHGetKnownFolderPath(ref Guid rfid, uint dwFlags, IntPtr hToken, out IntPtr ppszPath);

        private static readonly Guid DesktopFolderGuid = new Guid("B4BFCC3A-DB2C-424C-B029-7FE99A87C641");

        public DesktopShortcutService(IUserSettingsService userSettings, IFileService fileService, IResourceService i18n)
        {
            this.userSettings = userSettings;
            this.fileService = fileService;
            this.i18n = i18n;
        }

        public bool CreateDesktopShortcut(string targetPath, string shortcutName, string arguments = "", string description = "", string iconPath = "", int iconIndex = 0)
        {
            try
            {
                var desktopPath = GetDesktopPath();
                if (string.IsNullOrEmpty(desktopPath))
                    return false;

                var shortcutPath = Path.Combine(desktopPath, $"{shortcutName}.lnk");

                // Use COM to create shortcut
                var shellType = Type.GetTypeFromProgID("WScript.Shell");
                if (shellType == null)
                    return false;

                var shell = Activator.CreateInstance(shellType);
                var shortcut = shell.GetType().InvokeMember("CreateShortcut",
                    System.Reflection.BindingFlags.InvokeMethod, null, shell, new object[] { Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Desktop), $"{shortcutName}.lnk") });

                if (shortcut == null)
                    return false;

                shortcut.GetType().InvokeMember("TargetPath", System.Reflection.BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
                if (!string.IsNullOrEmpty(arguments))
                    shortcut.GetType().InvokeMember("Arguments", System.Reflection.BindingFlags.SetProperty, null, shortcut, new object[] { arguments });
                if (!string.IsNullOrEmpty(description))
                    shortcut.GetType().InvokeMember("Description", System.Reflection.BindingFlags.SetProperty, null, shortcut, new object[] { description });
                if (!string.IsNullOrEmpty(iconPath))
                {
                    shortcut.GetType().InvokeMember("IconLocation", System.Reflection.BindingFlags.SetProperty, null, shortcut, new object[] { $"{iconPath}, 0" });
                }
                shortcut.GetType().InvokeMember("Save", System.Reflection.BindingFlags.InvokeMethod, null, shortcut, null);

                return true;
            }
            catch (Exception)
            {
                return false;
            }
        }

        public bool RemoveDesktopShortcut(string shortcutName)
        {
            try
            {
                var desktopPath = GetDesktopPath();
                if (string.IsNullOrEmpty(desktopPath))
                    return false;

                var shortcutPath = Path.Combine(desktopPath, $"{shortcutName}.lnk");
                if (File.Exists(shortcutPath))
                {
                    File.Delete(shortcutPath);
                    return true;
                }
                return false;
            }
            catch (Exception)
            {
                return false;
            }
        }

        public bool ShortcutExists(string shortcutName)
        {
            try
            {
                var desktopPath = GetDesktopPath();
                if (string.IsNullOrEmpty(desktopPath))
                    return false;

                var shortcutPath = Path.Combine(desktopPath, $"{shortcutName}.lnk");
                return File.Exists(shortcutPath);
            }
            catch
            {
                return false;
            }
        }

        public string GetDesktopPath()
        {
            try
            {
                // Use SHGetKnownFolderPath for modern Windows
                var folderGuid = DesktopFolderGuid;
                var result = SHGetKnownFolderPath(ref folderGuid, 0, IntPtr.Zero, out IntPtr ppszPath);
                if (result == 0 && ppszPath != IntPtr.Zero)
                {
                    var path = Marshal.PtrToStringUni(ppszPath);
                    Marshal.FreeCoTaskMem(ppszPath);
                    return path;
                }
            }
            catch
            {
                // Fallback to Environment.SpecialFolder.Desktop
            }

            return Environment.GetFolderPath(Environment.SpecialFolder.Desktop);
        }

        public bool CreateWickedWallpaperShortcut()
        {
            var exePath = System.Diagnostics.Process.GetCurrentProcess().MainModule?.FileName;
            if (string.IsNullOrEmpty(exePath))
                return false;

            var iconPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "appicon.ico");
            if (!File.Exists(iconPath))
                iconPath = exePath;

            return CreateDesktopShortcut(
                exePath,
                "Wicked Wallpaper",
                "",
                "Live wallpapers for Windows - video, GIF, WebGL, and interactive wallpapers",
                iconPath,
                0
            );
        }

        public bool RemoveWickedWallpaperShortcut()
        {
            return RemoveDesktopShortcut("Wicked Wallpaper");
        }

        public void CreateStartupShortcut(bool enable)
        {
            try
            {
                var startupPath = Environment.GetFolderPath(Environment.SpecialFolder.Startup);
                var shortcutPath = Path.Combine(startupPath, "Wicked Wallpaper.lnk");
                var exePath = System.Diagnostics.Process.GetCurrentProcess().MainModule?.FileName;

                if (enable)
                {
                    if (!File.Exists(shortcutPath))
                    {
                        CreateDesktopShortcut(
                            exePath,
                            "Wicked Wallpaper",
                            "--minimized",
                            "Start Wicked Wallpaper minimized",
                            exePath,
                            0);
                    }
                }
                else
                {
                    if (File.Exists(shortcutPath))
                    {
                        File.Delete(shortcutPath);
                    }
                }
            }
            catch (Exception)
            {
                // Ignore errors
            }
        }

        public bool IsStartupEnabled()
        {
            var startupPath = Environment.GetFolderPath(Environment.SpecialFolder.Startup);
            var shortcutPath = Path.Combine(startupPath, "Wicked Wallpaper.lnk");
            return File.Exists(shortcutPath);
        }
    }

    public interface IDesktopShortcutService
    {
        bool CreateDesktopShortcut(string targetPath, string shortcutName, string arguments = "", string description = "", string iconPath = "", int iconIndex = 0);
        bool RemoveDesktopShortcut(string shortcutName);
        bool ShortcutExists(string shortcutName);
        string GetDesktopPath();
        bool CreateWickedWallpaperShortcut();
        bool RemoveWickedWallpaperShortcut();
        void CreateStartupShortcut(bool enable);
        bool IsStartupEnabled();
    }
}