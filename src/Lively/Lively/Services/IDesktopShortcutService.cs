using System;

namespace Lively.Common.Services
{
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