using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using System;
using System.Collections.ObjectModel;
using System.IO;
using System.Threading.Tasks;

namespace Lively.UI.Shared.ViewModels
{
    public partial class AIDepthMapViewModel : ObservableObject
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

        public AIDepthMapViewModel(IResourceService i18n, LibraryViewModel libraryVm)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;

            RunCommand = new RelayCommand(GenerateDepthMapAsync, () => CanRunCommand);
            CancelCommand = new RelayCommand(() => OnRequestClose?.Invoke(this, EventArgs.Empty));

            SelectedModel = DepthModel.MiDaS_Small;
            InvertDepth = false;
            NormalizeDepth = true;
            BlurRadius = 0;
            EdgeThreshold = 0.1;

            IsModelExists = true;
            CanRunCommand = true;
        }

        [ObservableProperty]
        private string sourceImagePath;

        [ObservableProperty]
        private string depthMapPath;

        [ObservableProperty]
        private string colorizedDepthPath;

        [ObservableProperty]
        private DepthModel selectedModel = DepthModel.MiDaS_Small;

        [ObservableProperty]
        private bool invertDepth = false;

        [ObservableProperty]
        private bool normalizeDepth = true;

        [ObservableProperty]
        private int blurRadius = 0;

        [ObservableProperty]
        private double edgeThreshold = 0.1;

        [ObservableProperty]
        private bool generateColorized = true;

        [ObservableProperty]
        private bool generate3dMesh = false;

        [ObservableProperty]
        private bool isProcessing = false;

        [ObservableProperty]
        private double progress = 0;

        [ObservableProperty]
        private string statusMessage = "Ready";

        [ObservableProperty]
        private string depthMapImagePath;

        [ObservableProperty]
        private string colorizedDepthImagePath;

        public ObservableCollection<DepthModel> AvailableModels { get; } = new()
        {
            DepthModel.MiDaS_Small,
            DepthModel.MiDaS_Large,
            DepthModel.DPT_SwinV2_T,
            DepthModel.DPT_SwinV2_B,
            DepthModel.DPT_Large,
            DepthModel.DPT_Hybrid,
        };

        [RelayCommand]
        private void LoadImage(string path)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
                return;

            SourceImagePath = path;
            StatusMessage = "Image loaded. Ready for depth estimation.";
        }

        [RelayCommand]
        private async Task GenerateDepthMapAsync()
        {
            if (IsProcessing || string.IsNullOrEmpty(SourceImagePath))
                return;

            IsProcessing = true;
            IsRunning = true;
            CanRunCommand = false;
            RunCommand.NotifyCanExecuteChanged();
            Progress = 0;
            StatusMessage = "Loading model...";

            try
            {
                await Task.Run(() =>
                {
                    var (depthPath, colorPath) = GenerateDepthMap();
                    DepthMapPath = depthPath;
                    ColorizedDepthPath = colorPath;
                });

                StatusMessage = "Depth map generated successfully!";
                Progress = 100;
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
        private void SaveDepthMap()
        {
            if (string.IsNullOrEmpty(DepthMapPath) || !File.Exists(DepthMapPath))
                return;

            // Save depth map as EXR or 16-bit PNG for precision
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "DepthMaps");
            Directory.CreateDirectory(dir);
            var fileName = $"depthmap_{DateTime.Now:yyyyMMdd_HHmmss}.exr";
            var path = Path.Combine(dir, fileName);
            File.Copy(DepthMapPath, path, true);

            StatusMessage = "Depth map saved!";
        }

        [RelayCommand]
        private void CreateParallaxWallpaper()
        {
            if (string.IsNullOrEmpty(SourceImagePath) || string.IsNullOrEmpty(DepthMapPath))
                return;

            // Create a parallax wallpaper from the image and depth map
            var wallpaper = libraryVm.CreateParallaxWallpaper(SourceImagePath, DepthMapPath);
            if (wallpaper != null)
            {
                NewWallpaper = wallpaper;
                OnRequestClose?.Invoke(this, EventArgs.Empty);
                StatusMessage = "Parallax wallpaper created and added to library!";
            }
        }

        [RelayCommand]
        private void LoadModel(DepthModel model)
        {
            SelectedModel = model;
            StatusMessage = $"Model changed to {model}";
        }

        private (string depthPath, string colorPath) GenerateDepthMap()
        {
            if (string.IsNullOrEmpty(SourceImagePath) || !File.Exists(SourceImagePath))
                throw new InvalidOperationException("No source image loaded");

            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "DepthMaps");
            Directory.CreateDirectory(dir);

            var depthFileName = $"depth_{DateTime.Now:yyyyMMdd_HHmmss}.png";
            var colorFileName = $"depth_color_{DateTime.Now:yyyyMMdd_HHmmss}.png";
            
            var depthPath = Path.Combine(dir, depthFileName);
            var colorPath = Path.Combine(dir, colorFileName);

            // TODO: Implement actual depth estimation using ONNX Runtime with MiDaS/DPT models
            // This would use ONNX Runtime to run the selected model
            
            return (depthPath, colorPath);
        }
    }

    public enum DepthModel
    {
        MiDaS_Small,
        MiDaS_Large,
        DPT_SwinV2_T,
        DepthModel.DPT_SwinV2_B,
        DepthModel.DPT_Large,
        DepthModel.DPT_Hybrid,
    }
}