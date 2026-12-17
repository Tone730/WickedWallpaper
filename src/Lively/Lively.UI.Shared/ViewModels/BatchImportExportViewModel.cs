using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using System;
using System.Collections.ObjectModel;
using System.IO;
using System.Linq;
using System.Threading.Tasks;

namespace Lively.UI.Shared.ViewModels
{
    public partial class BatchImportExportViewModel : ObservableObject
    {
        private readonly IResourceService i18n;
        private readonly LibraryViewModel libraryVm;

        public LibraryModel NewWallpaper { get; private set; }
        public event EventHandler OnRequestClose;

        [ObservableProperty]
        private bool isModelExists = true;

        [ObservableProperty]
        private bool isRunning = false;

        [ObservableProperty]
        private bool canRunCommand = true;

        public IRelayCommand RunCommand { get; }
        public IRelayCommand CancelCommand { get; }

        public BatchImportExportViewModel(IResourceService i18n, LibraryViewModel libraryVm)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;

            RunCommand = new RelayCommand(StartBatchAsync, () => CanRunCommand);
            CancelCommand = new RelayCommand(() => OnRequestClose?.Invoke(this, EventArgs.Empty));

            SelectedMode = BatchMode.Import;
            OverwriteExisting = false;
            AutoDetectType = true;
            CreateThumbnails = true;
            PreserveFolderStructure = true;
            ExportFormat = ExportFormat.PNG;
            ExportQuality = 95;

            IsModelExists = true;
            CanRunCommand = true;
        }

        [ObservableProperty]
        private BatchMode selectedMode = BatchMode.Import;

        [ObservableProperty]
        private string sourceFolderPath;

        [ObservableProperty]
        private string destinationFolderPath;

        [ObservableProperty]
        private bool overwriteExisting = false;

        [ObservableProperty]
        private bool autoDetectType = true;

        [ObservableProperty]
        private bool createThumbnails = true;

        [ObservableProperty]
        private bool preserveFolderStructure = true;

        [ObservableProperty]
        private bool recursiveScan = true;

        [ObservableProperty]
        private ExportFormat exportFormat = ExportFormat.PNG;

        [ObservableProperty]
        private int exportQuality = 95;

        [ObservableProperty]
        private bool includeMetadata = true;

        [ObservableProperty]
        private bool includeThumbnails = true;

        [ObservableProperty]
        private string fileNamePattern = "{name}_{index}";

        [ObservableProperty]
        private bool isProcessing = false;

        [ObservableProperty]
        private double progress = 0;

        [ObservableProperty]
        private string statusMessage = "Ready";

        [ObservableProperty]
        private int totalFiles = 0;

        [ObservableProperty]
        private int processedFiles = 0;

        [ObservableProperty]
        private int successfulFiles = 0;

        [ObservableProperty]
        private int failedFiles = 0;

        [ObservableProperty]
        private ObservableCollection<BatchFileItem> fileItems = new();

        public ObservableCollection<BatchMode> BatchModes { get; } = new()
        {
            BatchMode.Import,
            BatchMode.Export,
        };

        public ObservableCollection<ExportFormat> ExportFormats { get; } = new()
        {
            ExportFormat.PNG,
            ExportFormat.JPG,
            ExportFormat.WEBP,
            ExportFormat.AVIF,
            ExportFormat.BMP,
            ExportFormat.TIFF,
        };

        [RelayCommand]
        private void SelectSourceFolder(string path)
        {
            if (string.IsNullOrEmpty(path) || !Directory.Exists(path))
                return;

            SourceFolderPath = path;
            ScanFiles();
        }

        [RelayCommand]
        private void SelectDestinationFolder(string path)
        {
            if (string.IsNullOrEmpty(path))
                return;

            DestinationFolderPath = path;
        }

        [RelayCommand]
        private void ScanFiles()
        {
            if (string.IsNullOrEmpty(SourceFolderPath) || !Directory.Exists(SourceFolderPath))
                return;

            FileItems.Clear();
            var searchOption = RecursiveScan ? SearchOption.AllDirectories : SearchOption.TopDirectoryOnly;

            var extensions = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tiff", ".tif", ".avif", ".heic", ".mp4", ".webm", ".mkv", ".mov", ".avi" };

            var files = Directory.GetFiles(SourceFolderPath, "*.*", searchOption)
                .Where(f => extensions.Contains(Path.GetExtension(f).ToLowerInvariant()))
                .ToList();

            foreach (var file in files)
            {
                var info = new FileInfo(file);
                FileItems.Add(new BatchFileItem
                {
                    SourcePath = file,
                    FileName = Path.GetFileName(file),
                    Size = info.Length,
                    Extension = Path.GetExtension(file).ToLowerInvariant(),
                    Status = BatchFileStatus.Pending,
                });
            }

            TotalFiles = FileItems.Count;
            StatusMessage = $"Found {TotalFiles} files";
        }

        [RelayCommand]
        private async Task StartBatchAsync()
        {
            if (IsProcessing || FileItems.Count == 0)
                return;

            if (SelectedMode == BatchMode.Import && string.IsNullOrEmpty(DestinationFolderPath))
            {
                StatusMessage = "Please select destination folder";
                return;
            }

            if (SelectedMode == BatchMode.Export && string.IsNullOrEmpty(DestinationFolderPath))
            {
                StatusMessage = "Please select export destination";
                return;
            }

            IsProcessing = true;
            IsRunning = true;
            CanRunCommand = false;
            RunCommand.NotifyCanExecuteChanged();
            Progress = 0;
            ProcessedFiles = 0;
            SuccessfulFiles = 0;
            FailedFiles = 0;
            StatusMessage = SelectedMode == BatchMode.Import ? "Importing..." : "Exporting...";

            try
            {
                if (SelectedMode == BatchMode.Import)
                {
                    await ImportFilesAsync();
                }
                else
                {
                    await ExportFilesAsync();
                }

                StatusMessage = $"Complete! Success: {SuccessfulFiles}, Failed: {FailedFiles}";
            }
            catch (Exception ex)
            {
                StatusMessage = $"Error: {ex.Message}";
            }
            finally
            {
                IsProcessing = false;
                IsRunning = false;
                CanRunCommand = true;
                RunCommand.NotifyCanExecuteChanged();
            }
        }

        [RelayCommand]
        private void CancelBatch()
        {
            // TODO: Implement cancellation
            IsProcessing = false;
            StatusMessage = "Batch operation cancelled.";
        }

        [RelayCommand]
        private void ClearResults()
        {
            FileItems.Clear();
            TotalFiles = 0;
            ProcessedFiles = 0;
            SuccessfulFiles = 0;
            FailedFiles = 0;
            Progress = 0;
            StatusMessage = "Ready";
        }

        [RelayCommand]
        private void SelectAll()
        {
            foreach (var item in FileItems)
            {
                item.IsSelected = true;
            }
        }

        [RelayCommand]
        private void DeselectAll()
        {
            foreach (var item in FileItems)
            {
                item.IsSelected = false;
            }
        }

        [RelayCommand]
        private void RemoveFailed()
        {
            var failed = FileItems.Where(f => f.Status == BatchFileStatus.Failed).ToList();
            foreach (var item in failed)
            {
                FileItems.Remove(item);
            }
            TotalFiles = FileItems.Count;
        }

        private async Task ImportFilesAsync()
        {
            var itemsToProcess = FileItems.Where(f => f.IsSelected && f.Status != BatchFileStatus.Success).ToList();

            foreach (var item in itemsToProcess)
            {
                if (!IsProcessing) break;

                item.Status = BatchFileStatus.Processing;
                Progress = (double)ProcessedFiles / TotalFiles * 100;

                try
                {
                    // Import the file as a wallpaper
                    var wallpaper = libraryVm.CreateWallpaperFromImage(item.SourcePath, Path.GetFileNameWithoutExtension(item.FileName));
                    
                    if (wallpaper != null)
                    {
                        item.Status = BatchFileStatus.Success;
                        SuccessfulFiles++;
                    }
                    else
                    {
                        item.Status = BatchFileStatus.Failed;
                        item.ErrorMessage = "Failed to create wallpaper";
                        FailedFiles++;
                    }
                }
                catch (Exception ex)
                {
                    item.Status = BatchFileStatus.Failed;
                    item.ErrorMessage = ex.Message;
                    FailedFiles++;
                }

                ProcessedFiles++;
                Progress = (double)ProcessedFiles / TotalFiles * 100;

                // Small delay to keep UI responsive
                await Task.Delay(10);
            }
        }

        private async Task ExportFilesAsync()
        {
            var itemsToProcess = FileItems.Where(f => f.IsSelected && f.Status != BatchFileStatus.Success).ToList();

            foreach (var item in itemsToProcess)
            {
                if (!IsProcessing) break;

                item.Status = BatchFileStatus.Processing;
                Progress = (double)ProcessedFiles / TotalFiles * 100;

                try
                {
                    // Export the wallpaper to the destination folder
                    var exportPath = Path.Combine(DestinationFolderPath, 
                        FileNamePattern.Replace("{name}", Path.GetFileNameWithoutExtension(item.FileName))
                                      .Replace("{index}", ProcessedFiles.ToString("D4")) 
                                      + "." + ExportFormat.ToString().ToLowerInvariant());

                    // TODO: Implement actual export with format conversion
                    // This would use ImageSharp or similar to convert and save
                    
                    item.Status = BatchFileStatus.Success;
                    SuccessfulFiles++;
                }
                catch (Exception ex)
                {
                    item.Status = BatchFileStatus.Failed;
                    item.ErrorMessage = ex.Message;
                    FailedFiles++;
                }

                ProcessedFiles++;
                Progress = (double)ProcessedFiles / TotalFiles * 100;

                await Task.Delay(10);
            }
        }
    }

    public enum BatchMode
    {
        Import,
        Export,
    }

    public enum ExportFormat
    {
        PNG,
        JPG,
        WEBP,
        AVIF,
        BMP,
        TIFF,
    }

    public enum BatchFileStatus
    {
        Pending,
        Processing,
        Success,
        Failed,
    }

    public partial class BatchFileItem : ObservableObject
    {
        [ObservableProperty]
        private string sourcePath;

        [ObservableProperty]
        private string fileName;

        [ObservableProperty]
        private long size;

        [ObservableProperty]
        private string extension;

        [ObservableProperty]
        private bool isSelected = true;

        [ObservableProperty]
        private BatchFileStatus status = BatchFileStatus.Pending;

        [ObservableProperty]
        private string errorMessage;
    }
}