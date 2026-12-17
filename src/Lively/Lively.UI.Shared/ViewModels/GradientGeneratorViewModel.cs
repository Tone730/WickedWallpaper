using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using Lively.Models.Enums;
using System;
using System.Collections.ObjectModel;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Media;

namespace Lively.UI.Shared.ViewModels
{
    public partial class GradientGeneratorViewModel : ObservableObject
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

        public GradientGeneratorViewModel(IResourceService i18n, LibraryViewModel libraryVm)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;

            RunCommand = new RelayCommand(GenerateGradientAsync, () => CanRunCommand);
            CancelCommand = new RelayCommand(() => OnRequestClose?.Invoke(this, EventArgs.Empty));

            // Initialize default gradient stops
            GradientStops.Add(new GradientStopModel { Color = "#FF6B6B", Position = 0.0 });
            GradientStops.Add(new GradientStopModel { Color = "#4ECDC4", Position = 0.5 });
            GradientStops.Add(new GradientStopModel { Color = "#45B7D1", Position = 1.0 });

            SelectedGradientType = GradientType.Linear;
            Angle = 45;
            Width = 1920;
            Height = 1080;

            IsModelExists = true;
            CanRunCommand = true;
        }

        [ObservableProperty]
        private ObservableCollection<GradientStopModel> gradientStops = new();

        [ObservableProperty]
        private GradientType selectedGradientType = GradientType.Linear;

        [ObservableProperty]
        private double angle = 45;

        [ObservableProperty]
        private int width = 1920;

        [ObservableProperty]
        private int height = 1080;

        [ObservableProperty]
        private bool isGenerating = false;

        [ObservableProperty]
        private string statusMessage = "Ready";

        [ObservableProperty]
        private string generatedImagePath;

        public ObservableCollection<GradientType> GradientTypes { get; } = new()
        {
            GradientType.Linear,
            GradientType.Radial,
            GradientType.Conic,
            GradientType.Diamond,
            GradientType.Spiral,
        };

        partial void OnSelectedGradientTypeChanged(GradientType value)
        {
            OnPropertyChanged(nameof(CanEditAngle));
        }

        public bool CanEditAngle => SelectedGradientType == GradientType.Linear || SelectedGradientType == GradientType.Conic;

        [RelayCommand]
        private void AddGradientStop()
        {
            if (GradientStops.Count >= 10) return;

            var newStop = new GradientStopModel
            {
                Color = "#FFFFFF",
                Position = (double)GradientStops.Count / (GradientStops.Count + 1)
            };
            GradientStops.Add(newStop);
            NormalizePositions();
        }

        [RelayCommand]
        private void RemoveGradientStop(GradientStopModel stop)
        {
            if (GradientStops.Count <= 2) return;
            GradientStops.Remove(stop);
            NormalizePositions();
        }

        [RelayCommand]
        private async Task GenerateGradientAsync()
        {
            if (IsGenerating) return;
            IsGenerating = true;
            IsRunning = true;
            CanRunCommand = false;
            RunCommand.NotifyCanExecuteChanged();
            StatusMessage = i18n.GetString("TextGenerating");

            try
            {
                await Task.Run(() =>
                {
                    var path = GenerateGradientImage();
                    GeneratedImagePath = path;
                });

                StatusMessage = i18n.GetString("TextGenerated");
            }
            catch (Exception ex)
            {
                StatusMessage = $"{i18n.GetString("TextError")}: {ex.Message}";
            }
            finally
            {
                IsGenerating = false;
                IsRunning = false;
                CanRunCommand = true;
                RunCommand.NotifyCanExecuteChanged();
            }
        }

        [RelayCommand]
        private void AddToLibrary()
        {
            if (string.IsNullOrEmpty(GeneratedImagePath) || !File.Exists(GeneratedImagePath))
                return;

            // Import the generated gradient as a new wallpaper
            var wallpaper = libraryVm.CreateWallpaperFromImage(GeneratedImagePath, $"Gradient_{DateTime.Now:yyyyMMdd_HHmmss}");
            if (wallpaper != null)
            {
                NewWallpaper = wallpaper;
                OnRequestClose?.Invoke(this, EventArgs.Empty);
                StatusMessage = i18n.GetString("TextAddedToLibrary");
            }
        }

        [RelayCommand]
        private void LoadPreset(GradientPreset preset)
        {
            GradientStops.Clear();
            foreach (var stop in preset.Stops)
            {
                GradientStops.Add(new GradientStopModel { Color = stop.Color, Position = stop.Position });
            }
            SelectedGradientType = preset.Type;
            Angle = preset.Angle;
        }

        private void NormalizePositions()
        {
            for (int i = 0; i < GradientStops.Count; i++)
            {
                GradientStops[i].Position = (double)i / (GradientStops.Count - 1);
            }
        }

        private string GenerateGradientImage()
        {
            // This would use a library like SkiaSharp or System.Drawing to generate the gradient
            // For now, return a placeholder path
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "Generated");
            Directory.CreateDirectory(dir);
            var fileName = $"gradient_{DateTime.Now:yyyyMMdd_HHmmss}.png";
            var path = Path.Combine(dir, fileName);

            // TODO: Implement actual gradient generation using SkiaSharp or similar
            // This is a placeholder implementation
            
            return path;
        }
    }

    public partial class GradientStopModel : ObservableObject
    {
        [ObservableProperty]
        private string color = "#FFFFFF";

        [ObservableProperty]
        private double position = 0.0;

        public SolidColorBrush Brush => new SolidColorBrush((Color)ColorConverter.ConvertFromString(Color));
    }

    public enum GradientType
    {
        Linear,
        Radial,
        Conic,
        Diamond,
        Spiral,
    }

    public class GradientPreset
    {
        public string Name { get; set; }
        public GradientType Type { get; set; }
        public double Angle { get; set; }
        public List<GradientStopData> Stops { get; set; } = new();
    }

    public class GradientStopData
    {
        public string Color { get; set; }
        public double Position { get; set; }
    }
}