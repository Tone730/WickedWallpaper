using Lively.Common;
using Lively.Common.Services;
using Lively.Models;
using Lively.Models.Enums;
using Newtonsoft.Json.Linq;
using System;
using System.IO;

namespace Lively.Factories
{
    public class LivelyPropertyFactory : ILivelyPropertyFactory
    {
        public string CreateLivelyPropertyFolder(LibraryModel model, DisplayMonitor display, WallpaperArrangement arrangement, IUserSettingsService userSettings)
        {
            // Customisation not supported.
            if (model.LivelyPropertyPath is null)
                return null;

            string propertyCopyPath = null;
            var dataFolder = Path.Combine(userSettings.Settings.WallpaperDir, Constants.CommonPartialPaths.WallpaperSettingsDir);
            try
            {
                // Create a directory with the wallpaper foldername in SaveData/wpdata/, copy livelyproperties.json into this.
                // Further modifications are done to the copy file.
                string wallpaperDataDirectoryPath = null;
                switch (arrangement)
                {
                    case WallpaperArrangement.per:
                        wallpaperDataDirectoryPath = Path.Combine(dataFolder, new DirectoryInfo(model.LivelyInfoFolderPath).Name, display.Index.ToString());
                        break;
                    case WallpaperArrangement.span:
                        wallpaperDataDirectoryPath = Path.Combine(dataFolder, new DirectoryInfo(model.LivelyInfoFolderPath).Name, "span");
                        break;
                    case WallpaperArrangement.duplicate:
                        wallpaperDataDirectoryPath = Path.Combine(dataFolder, new DirectoryInfo(model.LivelyInfoFolderPath).Name, "duplicate");
                        break;
                }
                Directory.CreateDirectory(wallpaperDataDirectoryPath);
                // Copy the original file if not found..
                propertyCopyPath = Path.Combine(wallpaperDataDirectoryPath, "LivelyProperties.json");
                if (!File.Exists(propertyCopyPath))
                    File.Copy(model.LivelyPropertyPath, propertyCopyPath);
                else
                    MergeMissingControls(model.LivelyPropertyPath, propertyCopyPath);
            }
            catch { /* Ignore, file related issue so consider wallpaper uncustomisable. */ }

            return propertyCopyPath;
        }

        /// <summary>
        /// Adds controls that exist in the shipped LivelyProperties.json but are
        /// missing from the user's saved copy (e.g. new sizing sliders added in
        /// an update), preserving every value the user already chose. Without
        /// this, new controls would never appear for existing wallpapers.
        /// </summary>
        private static void MergeMissingControls(string sourcePath, string copyPath)
        {
            try
            {
                var source = JObject.Parse(File.ReadAllText(sourcePath));
                var copy = JObject.Parse(File.ReadAllText(copyPath));
                var changed = false;
                foreach (var property in source.Properties())
                {
                    if (copy[property.Name] is null)
                    {
                        copy[property.Name] = property.Value.DeepClone();
                        changed = true;
                    }
                }
                if (changed)
                    File.WriteAllText(copyPath, copy.ToString());
            }
            catch { /* Keep the user's copy as-is if either file is unreadable. */ }
        }
    }
}
