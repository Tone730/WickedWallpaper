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
    public partial class ColorMapViewModel : ObservableObject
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

        public ColorMapViewModel(IResourceService i18n, LibraryViewModel libraryVm)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;

            RunCommand = new RelayCommand(ApplyColorMapAsync, () => CanRunCommand);
            CancelCommand = new RelayCommand(() => OnRequestClose?.Invoke(this, EventArgs.Empty));

            SelectedMapType = ColorMapType.Turbo;
            Intensity = 1.0;
            Reverse = false;

            IsModelExists = true;
            CanRunCommand = true;
        }

        [ObservableProperty]
        private string sourceImagePath;

        [ObservableProperty]
        private string outputImagePath;

        [ObservableProperty]
        private ColorMapType selectedMapType = ColorMapType.Turbo;

        [ObservableProperty]
        private double intensity = 1.0;

        [ObservableProperty]
        private bool reverse = false;

        [ObservableProperty]
        private double minValue = 0;

        [ObservableProperty]
        private double maxValue = 1;

        [ObservableProperty]
        private bool autoRange = true;

        [ObservableProperty]
        private bool isProcessing = false;

        [ObservableProperty]
        private string statusMessage = "Ready";

        [ObservableProperty]
        private string outputImagePathResult;

        public ObservableCollection<ColorMapType> ColorMapTypes { get; } = new()
        {
            // Perceptually uniform sequential
            ColorMapType.Viridis,
            ColorMapType.Plasma,
            ColorMapType.Inferno,
            ColorMapType.Magma,
            ColorMapType.Cividis,
            ColorMapType.Turbo,
            
            // Sequential
            ColorMapType.GrayScale,
            ColorMapType.Hot,
            ColorMapType.Cool,
            ColorMapType.Spring,
            ColorMapType.Summer,
            ColorMapType.Autumn,
            ColorMapType.Winter,
            ColorMapType.Bone,
            ColorMapType.Copper,
            ColorMapType.Pink,
            ColorMapType.Jet,
            ColorMapType.Hsv,
            ColorMapType.Parula,
            
            // Diverging
            ColorMapType.RdBu,
            ColorMapType.RdYlBu,
            ColorMapType.RdYlGn,
            ColorMapType.BrBG,
            ColorMapType.PiYG,
            ColorMapType.PRGn,
            ColorMapType.RdGy,
            ColorMapType.RdBu_R,
            
            // Qualitative
            ColorMapType.Pastel1,
            ColorMapType.Pastel2,
            ColorMapType.Paired,
            ColorMapType.Accent,
            ColorMapType.Dark2,
            ColorMapType.Set1,
            ColorMapType.Set2,
            ColorMapType.Set3,
            ColorMapType.Tab10,
            ColorMapType.Tab20,
            
            // Specialized
            ColorMapType.Thermal,
            ColorMapType.Rainbow,
            ColorMapType.Ocean,
            ColorMapType.Fire,
            ColorMapType.Ice,
            ColorMapType.Sunset,
        );

        [RelayCommand]
        private void LoadImage(string path)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
                return;

            SourceImagePath = path;
            StatusMessage = "Image loaded. Select a color map.";
        }

        [RelayCommand]
        private async Task ApplyColorMapAsync()
        {
            if (IsProcessing || string.IsNullOrEmpty(SourceImagePath))
                return;

            IsProcessing = true;
            IsRunning = true;
            CanRunCommand = false;
            RunCommand.NotifyCanExecuteChanged();
            StatusMessage = "Applying color map...";

            try
            {
                await Task.Run(() =>
                {
                    var path = ApplyColorMap();
                    OutputImagePathResult = path;
                });

                StatusMessage = "Color map applied!";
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
        private void SaveResult()
        {
            if (string.IsNullOrEmpty(OutputImagePathResult) || !File.Exists(OutputImagePathResult))
                return;

            // Save to library
            var wallpaper = libraryVm.CreateWallpaperFromImage(OutputImagePathResult, $"Colormap_{DateTime.Now:yyyyMMdd_HHmmss}");
            if (wallpaper != null)
            {
                NewWallpaper = wallpaper;
                OnRequestClose?.Invoke(this, EventArgs.Empty);
                StatusMessage = "Saved to library!";
            }
        }

        [RelayCommand]
        private void ReverseColors()
        {
            Reverse = !Reverse;
        }

        private string ApplyColorMap()
        {
            if (string.IsNullOrEmpty(SourceImagePath) || !File.Exists(SourceImagePath))
                throw new InvalidOperationException("No source image loaded");

            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "ColorMapped");
            Directory.CreateDirectory(dir);
            var fileName = $"colormap_{DateTime.Now:yyyyMMdd_HHmmss}.png";
            var path = Path.Combine(dir, fileName);

            // TODO: Implement actual color mapping using SkiaSharp or ImageSharp
            // This would convert grayscale values to colors using the selected color map
            
            return path;
        }
    }

    public enum ColorMapType
    {
        // Perceptually uniform sequential
        Viridis,
        Plasma,
        Inferno,
        Magma,
        Cividis,
        Turbo,
        
        // Sequential
        GrayScale,
        Hot,
        Cool,
        Spring,
        Summer,
        Autumn,
        Winter,
        Bone,
        Copper,
        Pink,
        Jet,
        Hsv,
        Parula,
        
        // Diverging
        RdBu,
        RdYlBu,
        RdYlGn,
        BrBG,
        PiYG,
        PRGn,
        RdGy,
        RdBu_R,
        
        // Qualitative
        Pastel1,
        Pastel2,
        Paired,
        Accent,
        Dark2,
        Set1,
        Set2,
        Set3,
        Tab10,
        Tab20,
        
        // Specialized
        Thermal,
        Rainbow,
        Ocean,
        Fire,
        Ice,
        Sunset,
    }
}