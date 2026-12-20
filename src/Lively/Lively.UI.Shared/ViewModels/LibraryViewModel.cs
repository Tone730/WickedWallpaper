using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using CommunityToolkit.WinUI.Collections;
using Lively.Common;
using Lively.Common.Extensions;
using Lively.Common.Factories;
using Lively.Common.Helpers;
using Lively.Common.Helpers.Archive;
using Lively.Common.Helpers.Files;
using Lively.Common.Helpers.Storage;
using Lively.Common.Services;
using Lively.Gallery.Client;
using Lively.Grpc.Client;
using Lively.Models;
using Lively.Models.Enums;
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Timers;

namespace Lively.UI.Shared.ViewModels
{
    public partial class LibraryViewModel : ObservableObject
    {
        public bool IsWorking => downloading.Count != 0;
        public EventHandler<string> WallpaperDeleted;
        public event EventHandler<string> WallpaperDownloadFailed;
        public event EventHandler<string> WallpaperDownloadCompleted;
        public event EventHandler<(string, float, float, float)> WallpaperDownloadProgress;

        private static readonly NLog.Logger Logger = NLog.LogManager.GetCurrentClassLogger();
        private readonly List<(string, CancellationTokenSource)> downloading = new();
        private readonly SemaphoreSlim semaphoreSlimInstallLock = new SemaphoreSlim(1, 1);
        private readonly List<string> wallpaperScanFolders;

        private readonly IDispatcherService dispatcher;
        private readonly IDesktopCoreClient desktopCore;
        private readonly IUserSettingsClient userSettings;
        private readonly IWallpaperLibraryFactory wallpaperLibraryFactory;
        private readonly IDisplayManagerClient displayManager;
        private readonly IMediaFormatConverter mediaFormatConverter;
        private readonly IDialogService dialogService;
        private readonly IFileService fileService;
        private readonly GalleryClient galleryClient;

        private readonly IResourceService i18n;
        private TaskCompletionSource<LibraryModel> selectionTaskCompletionSource;

        public LibraryViewModel(IWallpaperLibraryFactory wallpaperLibraryFactory, 
            IDesktopCoreClient desktopCore,
            IDisplayManagerClient displayManager,
            IUserSettingsClient userSettings,
            IDialogService dialogService,
            IDispatcherService dispatcher,
            IResourceService i18n,
            IFileService fileService,
            IMediaFormatConverter mediaFormatConverter,
            GalleryClient galleryClient)
        {
            this.wallpaperLibraryFactory = wallpaperLibraryFactory;
            this.mediaFormatConverter = mediaFormatConverter;
            this.desktopCore = desktopCore;
            this.displayManager = displayManager;
            this.userSettings = userSettings;
            this.dialogService = dialogService;
            this.dispatcher = dispatcher;
            this.fileService = fileService;
            this.galleryClient = galleryClient;

            this.i18n = i18n;

            wallpaperScanFolders = new List<string>
            {
                Path.Combine(userSettings.Settings.WallpaperDir, Constants.CommonPartialPaths.WallpaperInstallDir),
                Path.Combine(userSettings.Settings.WallpaperDir, Constants.CommonPartialPaths.WallpaperInstallTempDir)
            };

            LibraryItemsFiltered = new AdvancedCollectionView(LibraryItems, false);
            LibraryItemsFiltered.SortDescriptions.Add(new SortDescription("Title", SortDirection.Ascending));
            using (LibraryItemsFiltered.DeferRefresh())
            {
                foreach (var item in ScanWallpaperFolders(wallpaperScanFolders))
                {
                    LibraryItems.Add(item);
                }
            }

            LibrarySelectionMode = userSettings.Settings.RememberSelectedScreen ? "Single" : "None";
            //Select already running item when UI program is started again..
            UpdateSelectedWallpaper();

            desktopCore.WallpaperChanged += DesktopCore_WallpaperChanged;
            i18n.CultureChanged += I18n_CultureChanged;
        }

        [ObservableProperty]
        private AdvancedCollectionView libraryItemsFiltered;

        [ObservableProperty]
        private ObservableCollection<LibraryModel> libraryItems = new();

        private LibraryModel _selectedItem;
        public LibraryModel SelectedItem
        {
            get => _selectedItem;
            set
            {
                if (!userSettings.Settings.RememberSelectedScreen)
                    return;

                if (value != null && value.IsReadyToSet)
                {
                    var wallpapers = desktopCore.Wallpapers.Where(x => x.LivelyInfoFolderPath.Equals(value.LivelyInfoFolderPath, StringComparison.OrdinalIgnoreCase));
                    if (wallpapers.Any())
                    {
                        switch (userSettings.Settings.WallpaperArrangement)
                        {
                            case WallpaperArrangement.per:
                                if (!wallpapers.Any(x => userSettings.Settings.SelectedDisplay.Equals(x.Display)))
                                {
                                    desktopCore.SetWallpaper(value, userSettings.Settings.SelectedDisplay);
                                }
                                break;
                            case WallpaperArrangement.span:
                                //Wallpaper already set!
                                break;
                            case WallpaperArrangement.duplicate:
                                //Wallpaper already set!
                                break;
                        }
                    }
                    else
                    {
                        desktopCore.SetWallpaper(value, userSettings.Settings.SelectedDisplay);
                    }
                }
                SetProperty(ref _selectedItem, value);
            }
        }

        [ObservableProperty]
        private string librarySelectionMode = "Single";

        [RelayCommand]
        private async Task LibraryClick(LibraryModel model)
        {
            if (IsSelectionOnlyMode)
            {
                selectionTaskCompletionSource?.TrySetResult(model);
                return;
            }

            if (model is null || userSettings.Settings.RememberSelectedScreen || !model.IsReadyToSet)
                return;

            var monitor = displayManager.DisplayMonitors.Count == 1 || userSettings.Settings.WallpaperArrangement != WallpaperArrangement.per ?
                displayManager.DisplayMonitors.FirstOrDefault(x => x.IsPrimary) : await dialogService.ShowDisplayChooseDialogAsync();
            if (monitor is not null)
                await desktopCore.SetWallpaper(model, monitor);
        }

        private bool _isSelectionOnlyMode;
        public bool IsSelectionOnlyMode
        {
            get => _isSelectionOnlyMode;
            set
            {
                if (!value && userSettings.Settings.RememberSelectedScreen)
                {
                    LibrarySelectionMode = "Single";
                    //Updating library selected item.
                    UpdateSelectedWallpaper();
                }
                else
                {
                    LibrarySelectionMode = "None";
                }
                SetProperty(ref _isSelectionOnlyMode, value);
            }
        }

        // ===== Playlist/Slideshow Properties =====
        private System.Timers.Timer slideshowTimer;
        private PlaylistModel currentPlaylist;
        
        [ObservableProperty]
        private ObservableCollection<PlaylistModel> playlists = new();
        
        [ObservableProperty]
        private PlaylistModel selectedPlaylist;
        
        [ObservableProperty]
        private bool isSlideshowRunning;
        
        [ObservableProperty]
        private TimeSpan slideshowInterval = TimeSpan.FromMinutes(5);
        
        [ObservableProperty]
        private bool slideshowShuffle;
        
        [ObservableProperty]
        private bool slideshowLoop = true;
        
        [ObservableProperty]
        private bool isPlaylistEditorOpen;

        public async Task<LibraryModel> SelectItem()
        {
            if (LibraryItems.Count == 0)
                return null;

            selectionTaskCompletionSource = new TaskCompletionSource<LibraryModel>();

            try
            {
                IsSelectionOnlyMode = true;
                return await selectionTaskCompletionSource.Task;
            }
            finally
            {
                IsSelectionOnlyMode = false;
                selectionTaskCompletionSource = null;
            }
        }

        [RelayCommand]
        private void SelectItemCancel()
        {
            selectionTaskCompletionSource?.TrySetResult(null);
        }

        [RelayCommand]
        private void CancelDownload(LibraryModel model)
        {
            CancelDownload(model.LivelyInfo.Id);
        }

        [ObservableProperty]
        private bool isBusy;

        private void DesktopCore_WallpaperChanged(object sender, EventArgs e)
        {
            dispatcher.TryEnqueue(UpdateSelectedWallpaper);
        }

        /// <summary>
        /// Update library selected item based on selected display.
        /// </summary>
        public void UpdateSelectedWallpaper()
        {
            if (userSettings.Settings.WallpaperArrangement == WallpaperArrangement.span && desktopCore.Wallpapers.Count > 0)
            {
                SelectedItem = LibraryItems.FirstOrDefault(x => x.IsReadyToSet && desktopCore.Wallpapers[0].LivelyInfoFolderPath.Equals(x.LivelyInfoFolderPath, StringComparison.OrdinalIgnoreCase));
            }
            else
            {
                var wallpaper = desktopCore.Wallpapers.FirstOrDefault(x => userSettings.Settings.SelectedDisplay.Equals(x.Display));
                SelectedItem = LibraryItems.FirstOrDefault(x => x.IsReadyToSet && x.LivelyInfoFolderPath.Equals(wallpaper?.LivelyInfoFolderPath, StringComparison.OrdinalIgnoreCase));
            }
        }

        #region public methods

        /// <summary>
        /// Stop if running and delete wallpaper from library and disk.<br>
        /// (To be called from UI thread.)</br>
        /// </summary>
        /// <param name="obj"></param>
        /// <returns></returns>
        public async Task WallpaperDelete(LibraryModel obj, bool unsubscribe = true)
        {
            try
            {
                if (obj.IsDownloading && unsubscribe)
                {
                    CancelDownload(obj.LivelyInfo.Id);
                    return;
                }

                //close if running.
                await desktopCore.CloseWallpaper(obj);
                //delete wp folder.      
                var success = await FileUtil.TryDeleteDirectoryAsync(obj.LivelyInfoFolderPath, 1000, 4000);

                if (success)
                {
                    if (SelectedItem == obj)
                    {
                        SelectedItem = null;
                    }
                    //remove from library.
                    LibraryItems.Remove(obj);
                    WallpaperDeleted?.Invoke(this, obj.LivelyInfo.Id);
                    try
                    {
                        if (!string.IsNullOrEmpty(obj.LivelyPropertyPath))
                        {
                            //Delete LivelyProperties.json backup folder.
                            string[] wpdataDir = Directory.GetDirectories(Path.Combine(userSettings.Settings.WallpaperDir, Constants.CommonPartialPaths.WallpaperSettingsDir));
                            var wpFolderName = new DirectoryInfo(obj.LivelyInfoFolderPath).Name;
                            for (int i = 0; i < wpdataDir.Length; i++)
                            {
                                var item = new DirectoryInfo(wpdataDir[i]).Name;
                                if (wpFolderName.Equals(item, StringComparison.Ordinal))
                                {
                                    _ = FileUtil.TryDeleteDirectoryAsync(wpdataDir[i], 100, 1000);
                                    break;
                                }
                            }
                        }
                    }
                    catch (Exception e)
                    {
                        Logger.Error(e.ToString());
                    }
                }
            }
            finally
            {
                if (unsubscribe && !string.IsNullOrEmpty(obj.LivelyInfo.Id) && galleryClient.IsLoggedIn)
                {
                    try
                    {
                        await galleryClient.UnsubscribeFromWallpaperAsync(obj.LivelyInfo.Id);
                    }
                    catch (Exception e)
                    {
                        Logger.Error($"Failed to unsubscribe wallpaper: {e}");
                    }
                }
            }
        }

        public async Task WallpaperExport(LibraryModel libraryItem, string saveFile)
        {
            await Task.Run(() =>
            {
                //title ending with '.' can have diff extension (example: parallax.js) or
                //user made a custom filename with diff extension.
                if (Path.GetExtension(saveFile) != ".zip")
                {
                    saveFile += ".zip";
                }

                if (libraryItem.LivelyInfo.Type == WallpaperType.videostream
                    || libraryItem.LivelyInfo.Type == WallpaperType.url)
                {
                    //no wallpaper file on disk, only wallpaper metadata.
                    var tmpDir = Path.Combine(Constants.CommonPaths.TempDir, Path.GetRandomFileName());
                    try
                    {
                        Directory.CreateDirectory(tmpDir);
                        LivelyInfoModel info = new LivelyInfoModel(libraryItem.LivelyInfo)
                        {
                            IsAbsolutePath = false
                        };

                        //..changing absolute filepaths to relative, FileName is not modified since its url.
                        if (libraryItem.ThumbnailPath != null)
                        {
                            File.Copy(libraryItem.ThumbnailPath, Path.Combine(tmpDir, Path.GetFileName(libraryItem.ThumbnailPath)));
                            info.Thumbnail = Path.GetFileName(libraryItem.ThumbnailPath);
                        }
                        if (libraryItem.PreviewClipPath != null)
                        {
                            File.Copy(libraryItem.PreviewClipPath, Path.Combine(tmpDir, Path.GetFileName(libraryItem.PreviewClipPath)));
                            info.Preview = Path.GetFileName(libraryItem.PreviewClipPath);
                        }

                        JsonStorage<LivelyInfoModel>.StoreData(Path.Combine(tmpDir, "LivelyInfo.json"), info);
                        ZipCreate.CreateZip(saveFile, new List<string>() { tmpDir });
                    }
                    finally
                    {
                        _ = FileUtil.TryDeleteDirectoryAsync(tmpDir, 1000, 2000);
                    }
                }
                else if (libraryItem.LivelyInfo.IsAbsolutePath)
                {
                    //livelyinfo.json only contains the absolute filepath of the file; file is in different location.
                    var tmpDir = Path.Combine(Constants.CommonPaths.TempDir, Path.GetRandomFileName());
                    try
                    {
                        Directory.CreateDirectory(tmpDir);
                        List<string> files = new List<string>();
                        if (libraryItem.LivelyInfo.Type == WallpaperType.video ||
                        libraryItem.LivelyInfo.Type == WallpaperType.gif ||
                        libraryItem.LivelyInfo.Type == WallpaperType.picture)
                        {
                            files.Add(libraryItem.FilePath);
                        }
                        else
                        {
                            files.AddRange(Directory.GetFiles(Directory.GetParent(libraryItem.FilePath).ToString(), "*.*", SearchOption.AllDirectories));
                        }

                        LivelyInfoModel info = new LivelyInfoModel(libraryItem.LivelyInfo)
                        {
                            IsAbsolutePath = false
                        };
                        info.FileName = Path.GetFileName(info.FileName);

                        //..changing absolute filepaths to relative.
                        if (libraryItem.ThumbnailPath != null)
                        {
                            File.Copy(libraryItem.ThumbnailPath, Path.Combine(tmpDir, Path.GetFileName(libraryItem.ThumbnailPath)));
                            info.Thumbnail = Path.GetFileName(libraryItem.ThumbnailPath);
                        }
                        if (libraryItem.PreviewClipPath != null)
                        {
                            File.Copy(libraryItem.PreviewClipPath, Path.Combine(tmpDir, Path.GetFileName(libraryItem.PreviewClipPath)));
                            info.Preview = Path.GetFileName(libraryItem.PreviewClipPath);
                        }

                        JsonStorage<LivelyInfoModel>.StoreData(Path.Combine(tmpDir, "LivelyInfo.json"), info);
                        List<string> metaData = new List<string>();
                        metaData.AddRange(Directory.GetFiles(tmpDir, "*.*", SearchOption.TopDirectoryOnly));
                        var fileData = new List<ZipCreate.FileData>
                            {
                                new ZipCreate.FileData() { Files = metaData, ParentDirectory = tmpDir },
                                new ZipCreate.FileData() { Files = files, ParentDirectory = Directory.GetParent(libraryItem.FilePath).ToString() }
                            };

                        ZipCreate.CreateZip(saveFile, fileData);
                    }
                    finally
                    {
                        _ = FileUtil.TryDeleteDirectoryAsync(tmpDir, 1000, 2000);
                    }
                }
                else
                {
                    //installed lively wallpaper.
                    ZipCreate.CreateZip(saveFile, new List<string>() { Path.GetDirectoryName(libraryItem.FilePath) });
                }
            });
        }

        public async Task WallpaperShowOnDisk(LibraryModel libraryItem)
        {
            string folderPath =
                libraryItem.LivelyInfo.Type == WallpaperType.url || libraryItem.LivelyInfo.Type == WallpaperType.videostream
                ? libraryItem.LivelyInfoFolderPath : libraryItem.FilePath;
            await fileService.OpenFolderAsync(folderPath);
        }

        public void CancelDownload(string id)
        {
            var item = downloading.Find(x => x.Item1 == id);
            if (item.Item1 != default)
            {
                item.Item2?.Cancel();
                downloading.Remove(item);
            }
        }

        ///<see cref="AddWallpaperGallery(ILibraryModel)"/>
        public void CancelAllDownloads()
        {
            foreach (var item in downloading)
            {
                item.Item2?.Cancel();
            }
        }

        public async Task AddWallpaperGallery(GalleryModel obj)
        {
            var libItem = wallpaperLibraryFactory.CreateFromMetadata(obj.LivelyInfo);
            libItem.ImagePath = obj.Image;
            var downloadFile = Path.Combine(Constants.CommonPaths.TempDir, Path.ChangeExtension(libItem.LivelyInfo.Id, ".zip"));
            var cts = new CancellationTokenSource();
            var downloadItem = (libItem.LivelyInfo.Id, cts);
            downloading.Add(downloadItem);

            try
            {
                await galleryClient.SubscribeToWallpaperAsync(libItem.LivelyInfo.Id);
            }
            catch (Exception e)
            {
                Logger.Error($"Failed to subscribe wallpaper: {e}");
            }

            try
            {
                libItem.IsDownloading = true;
                Logger.Info($"Download Wallpaper -> Title: {libItem.Title} Id: {libItem.LivelyInfo.Id}");
                LibraryItems.Insert(0, libItem);
                await galleryClient.DownloadWallpaperAsync(libItem.LivelyInfo.Id, downloadFile, cts.Token, (progress, downloaded, totalSize) =>
                {
                    downloaded /= 1024 * 1024;
                    totalSize /= 1024 * 1024;

                    libItem.DownloadingProgress = progress;
                    libItem.DownloadingProgressText = $"{downloaded:0.##}/{totalSize:0.##} MB";
                    WallpaperDownloadProgress?.Invoke(this, (libItem.LivelyInfo.Id, progress, downloaded, totalSize));
                });
                var isSelected = SelectedItem == libItem;
                LibraryItems.Remove(libItem);
                var installed = await AddWallpaperFileGallery(downloadFile, libItem.LivelyInfo.Id);
                if (isSelected)
                {
                    //Apply wallpaper
                    SelectedItem = (LibraryModel)installed;
                }

                libItem.IsSubscribed = true;
                WallpaperDownloadCompleted?.Invoke(this, libItem.LivelyInfo.Id);
            }
            catch (OperationCanceledException)
            {
                Logger.Info($"User cancelled gallery wallpaper download: {libItem.Title}");
                WallpaperDownloadFailed?.Invoke(this, libItem.LivelyInfo.Id);
            }
            catch (Exception e)
            {
                Logger.Error($"Failed to add gallery wallpaper: {e}");
                WallpaperDownloadFailed?.Invoke(this, libItem.LivelyInfo.Id);
            }
            finally
            {
                libItem.IsDownloading = false;
                libItem.DownloadingProgress = 0;
                libItem.DownloadingProgressText = "-/- MB";
                downloading.Remove(downloadItem);

                //Remove visual only item from user library
                if (LibraryItems.Contains(libItem))
                    LibraryItems.Remove(libItem);

                //Delete temp file(s)
                if (File.Exists(downloadFile))
                {
                    try
                    {
                        File.Delete(downloadFile);
                    }
                    catch { /* Core will empty temp directory next time app is started */ }
                }
            }
        }

        private async Task<LibraryModel> AddWallpaperFileGallery(string filePath, string id)
        {
            if (FileTypes.IsWallpaperPackage(filePath))
            {
                await semaphoreSlimInstallLock.WaitAsync();
                string installDir = null;
                try
                {
                    installDir = Path.Combine(userSettings.Settings.WallpaperDir, Constants.CommonPartialPaths.WallpaperInstallDir, Path.GetRandomFileName());
                    await Task.Run(() => ZipExtract.ZipExtractFile(filePath, installDir, false));
                    var info = JsonStorage<LivelyInfoModel>.LoadData(Path.Combine(installDir, "LivelyInfo.json"));
                    info.Id = id;
                    JsonStorage<LivelyInfoModel>.StoreData(Path.Combine(installDir, "LivelyInfo.json"), info);
                    return AddWallpaper(installDir);
                }
                catch (Exception)
                {
                    try
                    {
                        Directory.Delete(installDir, true);
                    }
                    catch { }
                    throw;
                }
                finally
                {
                    semaphoreSlimInstallLock.Release();
                }
            }
            else
            {
                throw new InvalidOperationException("Not Lively .zip");
            }
        }

        public async Task<LibraryModel> AddWallpaperFile(string filePath, bool autoSetWallpaper)
        {
            if (FileTypes.IsWallpaperPackageExtension(filePath))
            {
                if (FileTypes.IsWallpaperPackage(filePath))
                {
                    await semaphoreSlimInstallLock.WaitAsync();
                    string installDir = null;
                    try
                    {
                        installDir = Path.Combine(userSettings.Settings.WallpaperDir, Constants.CommonPartialPaths.WallpaperInstallDir, Path.GetRandomFileName());
                        await Task.Run(() => ZipExtract.ZipExtractFile(filePath, installDir, false));
                        // We do not autoSetWallpaper for .zip
                        return AddWallpaper(installDir);
                    }
                    catch (Exception)
                    {
                        try
                        {
                            Directory.Delete(installDir, true);
                        }
                        catch { /* Nothing to do */ }
                    }
                    finally
                    {
                        semaphoreSlimInstallLock.Release();
                    }
                }
                else
                {
                    throw new InvalidOperationException(i18n.GetString("LivelyExceptionNotLivelyZip"));
                }
            }
            else if (FileTypes.GetFileType(filePath) is not (WallpaperType)(-1) and var fileType)
            {
                if (mediaFormatConverter.RequiresConversion(filePath, out var newExt))
                {
                    if (!await dialogService.ShowConfirmationDialogAsync($"{i18n.GetString("DescriptionConfirmFileConvertion/Text")}"))
                        return null;

                    var fileName = Path.GetFileNameWithoutExtension(filePath) + newExt;
                    var outPath = Path.Combine(Constants.CommonPaths.TempDir, fileName);

                    if (!await mediaFormatConverter.TryConvertAsync(filePath, outPath))
                        return null;

                    filePath = outPath;
                    fileType = FileTypes.GetFileType(filePath);
                }

                var arguments = fileType.IsApplicationWallpaper() ? 
                    await dialogService.ShowTextInputDialogAsync(i18n.GetString("TextWallpaperCommandlineArgs"), "Examples: --myarguments1 -myargument2") : 
                    string.Empty;

                // Show and confirm project files.
                if (fileType.IsDirectoryProject() && !await dialogService.ShowWallpaperProjectDirectoryDialogAsync(Path.GetDirectoryName(filePath)))
                    return null;

                var result = await desktopCore.CreateWallpaper(filePath, fileType, arguments);
                var model = result != null ? AddWallpaper(result) : null;

                if (autoSetWallpaper && model != null)
                    await desktopCore.SetWallpaper(model, userSettings.Settings.SelectedDisplay);

                return model;
            }
            throw new InvalidOperationException($"{i18n.GetString("TextUnsupportedFile")} ({Path.GetExtension(filePath)})");
        }

        /// <summary>
        /// Bulk import wallpapers; Only supports local media files and wallpaper package format.
        /// </summary>
        public async Task AddWallpapers(List<string> files, CancellationToken cancellationToken, IProgress<int> progress)
        {
            // Bulk import only supports wallpaper package and media files.
            files.RemoveAll(x => !FileTypes.IsWallpaperPackageExtension(x) && !FileTypes.GetFileType(x).IsMediaWallpaper());
            for (int i = 0; i < files.Count; i++)
            {
                try
                {
                    if (cancellationToken.IsCancellationRequested)
                        break;

                    var file = files[i];
                    if (FileTypes.IsWallpaperPackageExtension(file))
                    {
                        await AddWallpaperFile(file, false);
                    }
                    else
                    {
                        if (mediaFormatConverter.RequiresConversion(file, out var newExt))
                        {
                            var fileName = Path.GetFileNameWithoutExtension(file) + newExt;
                            var outPath = Path.Combine(Constants.CommonPaths.TempDir, fileName);
                            if (!await mediaFormatConverter.TryConvertAsync(file, outPath))
                                continue;

                            file = outPath;
                        }

                        var wallpaperDirectory = Path.Combine(userSettings.Settings.WallpaperDir,
                            Constants.CommonPartialPaths.WallpaperInstallTempDir,
                            Path.GetRandomFileName());


                        var metadata = await wallpaperLibraryFactory.CreateMediaWallpaperPackageAsync(file, wallpaperDirectory, true);
                        if (metadata != null)
                            AddWallpaperFolder(wallpaperDirectory);
                    }
                }
                catch (Exception e)
                {
                    Logger.Error(e);
                }
                progress.Report(100 * (i + 1) / files.Count);
            }
        }

        public async Task<LibraryModel> AddWallpaperLink(Uri uri, bool autoSetWallpaper) => await AddWallpaperLink(uri.OriginalString, autoSetWallpaper);

        public async Task<LibraryModel> AddWallpaperLink(string url, bool autoSetWallpaper)
        {
            var type = (userSettings.Settings.AutoDetectOnlineStreams && WebContentUtil.IsSupportedVideoStream(url)) ? WallpaperType.videostream : WallpaperType.url;
            var result = await desktopCore.CreateWallpaper(url, type);
            var model = result != null ? AddWallpaper(result) : null;

            if (autoSetWallpaper && model != null)
                await desktopCore.SetWallpaper(model, userSettings.Settings.SelectedDisplay);

            return model;
        }

        public LibraryModel AddWallpaperFolder(string folder)
        {
            return AddWallpaper(folder);
        }

        /// <summary>
        /// Rescans wallpaper directory and update library.
        /// </summary>
        public void UpdateWallpaperDirectory(string newDir)
        {
            LibraryItems.Clear();
            wallpaperScanFolders.Clear();
            wallpaperScanFolders.Add(Path.Combine(newDir, Constants.CommonPartialPaths.WallpaperInstallDir));
            wallpaperScanFolders.Add(Path.Combine(newDir, Constants.CommonPartialPaths.WallpaperInstallTempDir));
            using (LibraryItemsFiltered.DeferRefresh())
            {
                foreach (var item in ScanWallpaperFolders(wallpaperScanFolders))
                {
                    LibraryItems.Add(item);
                }
            }
        }

        public void UpdateAnimationSettings(LivelyGUIState state)
        {
            foreach (var item in LibraryItems)
                item.ImagePath = state == LivelyGUIState.lite ? item.ThumbnailPath : item.PreviewClipPath ?? item.ThumbnailPath;
        }

        #endregion //public methods

        #region helpers

        private LibraryModel AddWallpaper(string folderPath)
        {
            try
            {
                var item = wallpaperLibraryFactory.CreateFromDirectory(folderPath);
                LocalizeModel(item, userSettings.Settings.Language);
                item.ImagePath = userSettings.Settings.UIMode != LivelyGUIState.lite ? item.ImagePath : item.ThumbnailPath;
                LibraryItems.Add(item);
                return item;
            }
            catch (Exception e)
            {
                Logger.Error(e);
            }
            return null;
        }

        public void RemoveWallpaper(LibraryModel model)
        {
            LibraryItems.Remove(model);
        }

        /// <summary>
        /// Load wallpapers from the given parent folder(), only top directory is scanned.
        /// </summary>
        /// <param name="folderPaths">Parent folders to search for subdirectories.</param>
        /// <returns>Sorted(based on Title) wallpaper data.</returns>
        private IEnumerable<LibraryModel> ScanWallpaperFolders(List<string> folderPaths)
        {
            var dir = new List<string[]>();
            for (int i = 0; i < folderPaths.Count; i++)
            {
                try
                {
                    dir.Add(Directory.GetDirectories(folderPaths[i], "*", SearchOption.TopDirectoryOnly));
                }
                catch (Exception e)
                {
                    Logger.Error(e);
                }
            }

            for (int i = 0; i < dir.Count; i++)
            {
                for (int j = 0; j < dir[i].Length; j++)
                {
                    var currDir = dir[i][j];
                    LibraryModel item = null;
                    try
                    {
                        item = wallpaperLibraryFactory.CreateFromDirectory(currDir);
                        LocalizeModel(item, userSettings.Settings.Language);
                        item.ImagePath = userSettings.Settings.UIMode != LivelyGUIState.lite ? item.ImagePath : item.ThumbnailPath;
                        Logger.Info($"Loaded wallpaper: {item.FilePath}");
                    }
                    catch (Exception e)
                    {
                        Logger.Error(e);
                    }

                    if (item != null)
                    {
                        yield return item;
                    }
                }
            }
        }

        private void I18n_CultureChanged(object sender, string e)
        {
            using (LibraryItemsFiltered.DeferRefresh())
            {
                foreach (var item in LibraryItems)
                    LocalizeModel(item, userSettings.Settings.Language);
            }
        }

        private static void LocalizeModel(LibraryModel model, string langCode)
        {
            var localized = LivelyInfoUtil.GetLocalized(model.LivelyInfoLocalizationPath, langCode);
            // We are only changing the display data, keep the original LivelyInfo for restore.
            model.Title = localized?.Title ?? model.LivelyInfo.Title;
            model.Desc = localized?.Desc ?? model.LivelyInfo.Desc;
            model.Author = localized?.Author ?? model.LivelyInfo.Author;
        }

        #endregion //helpers

        #region Playlist/Slideshow Commands
        
        [RelayCommand]
        private void CreatePlaylist()
        {
            var playlist = new PlaylistModel
            {
                Name = $"Playlist {Playlists.Count + 1}",
                Description = ""
            };
            Playlists.Add(playlist);
            SelectedPlaylist = playlist;
            IsPlaylistEditorOpen = true;
        }
        
        [RelayCommand]
        private void DeletePlaylist(PlaylistModel playlist)
        {
            if (playlist == null) return;
            
            if (CurrentPlaylist == playlist)
                StopSlideshow();
                
            Playlists.Remove(playlist);
            if (SelectedPlaylist == playlist)
                SelectedPlaylist = Playlists.FirstOrDefault();
        }
        
        [RelayCommand]
        private void AddToPlaylist(LibraryModel model)
        {
            if (model == null || SelectedPlaylist == null) return;
            SelectedPlaylist.AddItem(model);
        }
        
        [RelayCommand]
        private void RemoveFromPlaylist(PlaylistItemModel item)
        {
            if (item == null || SelectedPlaylist == null) return;
            SelectedPlaylist.RemoveItem(item.WallpaperId);
        }
        
        // Not a RelayCommand: source generator only supports 0/1 parameters.
        private void MovePlaylistItem(PlaylistItemModel item, int newIndex)
        {
            if (item == null || SelectedPlaylist == null) return;
            var oldIndex = SelectedPlaylist.Items.IndexOf(item);
            if (oldIndex >= 0)
                SelectedPlaylist.MoveItem(oldIndex, newIndex);
        }
        
        [RelayCommand]
        private void StartSlideshow(PlaylistModel playlist = null)
        {
            var targetPlaylist = playlist ?? SelectedPlaylist;
            if (targetPlaylist == null || !targetPlaylist.HasItems) return;
            
            CurrentPlaylist = targetPlaylist;
            CurrentPlaylist.Interval = SlideshowInterval;
            CurrentPlaylist.Shuffle = SlideshowShuffle;
            CurrentPlaylist.Loop = SlideshowLoop;
            
            StartSlideshowTimer();
            IsSlideshowRunning = true;
        }
        
        [RelayCommand]
        private void StopSlideshow()
        {
            StopSlideshowTimer();
            IsSlideshowRunning = false;
            CurrentPlaylist = null;
        }
        
        [RelayCommand]
        private void NextSlideshowItem()
        {
            if (CurrentPlaylist == null) return;
            var nextItem = CurrentPlaylist.GetNextItem();
            if (nextItem != null)
            {
                CurrentPlaylist.CurrentIndex = CurrentPlaylist.Items.IndexOf(nextItem);
                SetWallpaperFromPlaylistItem(nextItem);
            }
        }
        
        [RelayCommand]
        private void PreviousSlideshowItem()
        {
            if (CurrentPlaylist == null) return;
            var prevItem = CurrentPlaylist.GetPreviousItem();
            if (prevItem != null)
            {
                CurrentPlaylist.CurrentIndex = CurrentPlaylist.Items.IndexOf(prevItem);
                SetWallpaperFromPlaylistItem(prevItem);
            }
        }
        
        [RelayCommand]
        private void TogglePlaylistEditor()
        {
            IsPlaylistEditorOpen = !IsPlaylistEditorOpen;
        }
        
        [RelayCommand]
        private void AddSelectedToPlaylist()
        {
            if (SelectedPlaylist == null) return;
            
            var selectedItems = LibraryItemsFiltered.Cast<LibraryModel>().Where(x => x.IsFavorite).ToList();
            foreach (var item in selectedItems)
            {
                SelectedPlaylist.AddItem(item);
            }
        }
        
        private void StartSlideshowTimer()
        {
            StopSlideshowTimer();
            
            if (CurrentPlaylist == null) return;
            
            slideshowTimer = new System.Timers.Timer(CurrentPlaylist.Interval.TotalMilliseconds);
            slideshowTimer.Elapsed += async (s, e) =>
            {
                await dispatcher.TryEnqueueAsync(async () =>
                {
                    await NextSlideshowItemAsync();
                });
            };
            slideshowTimer.AutoReset = true;
            slideshowTimer.Start();
        }
        
        private void StopSlideshowTimer()
        {
            if (slideshowTimer != null)
            {
                slideshowTimer.Stop();
                slideshowTimer.Dispose();
                slideshowTimer = null;
            }
        }
        
        private async Task NextSlideshowItemAsync()
        {
            if (CurrentPlaylist == null) return;
            
            var nextItem = CurrentPlaylist.GetNextItem();
            if (nextItem != null)
            {
                CurrentPlaylist.CurrentIndex = CurrentPlaylist.Items.IndexOf(nextItem);
                await SetWallpaperFromPlaylistItemAsync(nextItem);
            }
            else if (CurrentPlaylist.Loop)
            {
                // Loop back to first item
                CurrentPlaylist.CurrentIndex = 0;
                var firstItem = CurrentPlaylist.Items.FirstOrDefault();
                if (firstItem != null)
                    await SetWallpaperFromPlaylistItemAsync(firstItem);
            }
            else
            {
                StopSlideshow();
            }
        }
        
        private async Task SetWallpaperFromPlaylistItemAsync(PlaylistItemModel item)
        {
            if (item == null) return;
            
            var libraryItem = LibraryItems.FirstOrDefault(x => x.LivelyInfoFolderPath == item.WallpaperPath);
            if (libraryItem != null && libraryItem.IsReadyToSet)
            {
                var monitor = displayManager.DisplayMonitors.Count == 1 || userSettings.Settings.WallpaperArrangement != WallpaperArrangement.per ?
                    displayManager.DisplayMonitors.FirstOrDefault(x => x.IsPrimary) : null;
                    
                if (monitor != null)
                    await desktopCore.SetWallpaper(libraryItem, monitor);
            }
        }
        
        private void SetWallpaperFromPlaylistItem(PlaylistItemModel item)
        {
            _ = SetWallpaperFromPlaylistItemAsync(item);
        }
        
        [RelayCommand]
        private void SavePlaylists()
        {
            // Playlists are saved automatically via property changes
            // This method can be extended to save to a file if needed
        }
        
        [RelayCommand]
        private void LoadPlaylists()
        {
            // Load playlists from file if needed
        }
        
        /// <summary>
        /// Create a wallpaper from an image file and add it to the library.
        /// </summary>
        public LibraryModel CreateWallpaperFromImage(string imagePath, string title)
        {
            try
            {
                if (string.IsNullOrEmpty(imagePath) || !File.Exists(imagePath))
                    return null;

                var wallpaperDir = Path.Combine(userSettings.Settings.WallpaperDir, Constants.CommonPartialPaths.WallpaperInstallDir);
                var destDir = Path.Combine(wallpaperDir, Guid.NewGuid().ToString());
                Directory.CreateDirectory(destDir);

                var fileName = Path.GetFileName(imagePath);
                var destPath = Path.Combine(destDir, fileName);
                File.Copy(imagePath, destPath, true);

                // Use WrappedImageWallpaper to create the wallpaper package
                var metadata = WrappedImageWallpaper.Create(destPath, destDir);
                metadata.Title = title;

                var libraryModel = new LibraryModel(metadata, destDir);
                LibraryItems.Add(libraryModel);

                return libraryModel;
            }
            catch (Exception ex)
            {
                Logger.Error(ex, "Failed to create wallpaper from image");
                return null;
            }
        }

        /// <summary>
        /// Create a parallax wallpaper from an image and depth map.
        /// </summary>
        public LibraryModel CreateParallaxWallpaper(string imagePath, string depthMapPath)
        {
            try
            {
                if (string.IsNullOrEmpty(imagePath) || !File.Exists(imagePath))
                    return null;
                if (string.IsNullOrEmpty(depthMapPath) || !File.Exists(depthMapPath))
                    return null;

                var wallpaperDir = Path.Combine(userSettings.Settings.WallpaperDir, Constants.CommonPartialPaths.WallpaperInstallDir);
                var destDir = Path.Combine(wallpaperDir, Guid.NewGuid().ToString());
                Directory.CreateDirectory(destDir);

                var imageName = Path.GetFileName(imagePath);
                var destImagePath = Path.Combine(destDir, imageName);
                File.Copy(imagePath, destImagePath, true);

                var depthName = Path.GetFileName(depthMapPath);
                var destDepthPath = Path.Combine(destDir, "depth.png");
                File.Copy(depthMapPath, destDepthPath, true);

                // Create a web wallpaper with parallax effect
                var metadata = new LivelyInfoModel
                {
                    Title = Path.GetFileNameWithoutExtension(imagePath),
                    Type = WallpaperType.web,
                    FileName = "index.html",
                    Thumbnail = imageName,
                    Preview = imageName,
                    IsAbsolutePath = false,
                    Arguments = string.Empty,
                    Tags = new List<string> { "parallax", "depth", "ai-generated" },
                };

                // Create the web wallpaper package with parallax effect
                var webDir = Path.Combine(destDir, "web");
                Directory.CreateDirectory(webDir);
                
                // Copy the parallax viewer template
                var templateDir = Path.Combine(AppContext.BaseDirectory, "Templates", "ParallaxWallpaper");
                if (Directory.Exists(templateDir))
                {
                    foreach (var file in Directory.GetFiles(templateDir))
                    {
                        File.Copy(file, Path.Combine(webDir, Path.GetFileName(file)), true);
                    }
                }

                JsonStorage<LivelyInfoModel>.StoreData(Path.Combine(destDir, "LivelyInfo.json"), metadata);

                var libraryModel = new LibraryModel(metadata, destDir);
                LibraryItems.Add(libraryModel);

                return libraryModel;
            }
            catch (Exception ex)
            {
                Logger.Error(ex, "Failed to create parallax wallpaper");
                return null;
            }
        }
        
        #endregion
    }
}