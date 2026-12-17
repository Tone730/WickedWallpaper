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
    public partial class ColorCorrectionViewModel : ObservableObject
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

        public ColorCorrectionViewModel(IResourceService i18n, LibraryViewModel libraryVm)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;

            RunCommand = new RelayCommand(ApplyCorrectionAsync, () => CanRunCommand);
            CancelCommand = new RelayCommand(() => OnRequestClose?.Invoke(this, EventArgs.Empty));

            // Initialize default values
            Brightness = 0;
            Contrast = 1.0;
            Saturation = 1.0;
            Hue = 0;
            Gamma = 1.0;
            Temperature = 6500;
            Tint = 0;
            Exposure = 0;
            Highlights = 0;
            Shadows = 0;
            Whites = 0;
            Blacks = 0;
            Clarity = 0;
            Vibrance = 0;
            Sharpness = 0;
            Vignette = 0;
            Grain = 0;

            IsModelExists = true;
            CanRunCommand = true;
        }

        [ObservableProperty]
        private string sourceImagePath;

        [ObservableProperty]
        private string outputImagePath;

        // Basic adjustments
        [ObservableProperty]
        private double brightness = 0;      // -1 to 1

        [ObservableProperty]
        private double contrast = 1.0;      // 0 to 3

        [ObservableProperty]
        private double saturation = 1.0;    // 0 to 3

        [ObservableProperty]
        private double hue = 0;             // -180 to 180

        [ObservableProperty]
        private double gamma = 1.0;         // 0.1 to 3

        [ObservableProperty]
        private double temperature = 6500;  // 2000 to 12000

        [ObservableProperty]
        private double tint = 0;            // -150 to 150

        [ObservableProperty]
        private double exposure = 0;        // -5 to 5

        [ObservableProperty]
        private double highlights = 0;      // -100 to 100

        [ObservableProperty]
        private double shadows = 0;         // -100 to 100

        [ObservableProperty]
        private double whites = 0;          // -100 to 100

        [ObservableProperty]
        private double blacks = 0;          // -100 to 100

        [ObservableProperty]
        private double clarity = 0;         // -100 to 100

        [ObservableProperty]
        private double vibrance = 0;        // -100 to 100

        [ObservableProperty]
        private double sharpness = 0;       // 0 to 100

        [ObservableProperty]
        private double vignette = 0;        // 0 to 100

        [ObservableProperty]
        private double grain = 0;           // 0 to 100

        // Tone curve
        [ObservableProperty]
        private ObservableCollection<TonePoint> toneCurve = new()
        {
            new TonePoint { Input = 0, Output = 0 },
            new TonePoint { Input = 0.25, Output = 0.25 },
            new TonePoint { Input = 0.5, Output = 0.5 },
            new TonePoint { Input = 0.75, Output = 0.75 },
            new TonePoint { Input = 1, Output = 1 },
        };

        [ObservableProperty]
        private bool isProcessing = false;

        [ObservableProperty]
        private string statusMessage = "Ready";

        [ObservableProperty]
        private string outputImagePath;

        [RelayCommand]
        private void LoadImage(string path)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
                return;

            SourceImagePath = path;
            StatusMessage = "Image loaded. Ready for color correction.";
        }

        [RelayCommand]
        private async Task ApplyCorrectionAsync()
        {
            if (IsProcessing || string.IsNullOrEmpty(SourceImagePath))
                return;

            IsProcessing = true;
            IsRunning = true;
            CanRunCommand = false;
            RunCommand.NotifyCanExecuteChanged();
            StatusMessage = "Applying color correction...";

            try
            {
                await Task.Run(() =>
                {
                    var path = ApplyColorCorrection();
                    OutputImagePath = path;
                });

                StatusMessage = "Color correction applied successfully!";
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
        private void ResetAll()
        {
            Brightness = 0;
            Contrast = 1.0;
            Saturation = 1.0;
            Hue = 0;
            Gamma = 1.0;
            Temperature = 6500;
            Tint = 0;
            Exposure = 0;
            Highlights = 0;
            Shadows = 0;
            Whites = 0;
            Blacks = 0;
            Clarity = 0;
            Vibrance = 0;
            Sharpness = 0;
            Vignette = 0;
            Grain = 0;

            ToneCurve.Clear();
            ToneCurve.Add(new TonePoint { Input = 0, Output = 0 });
            ToneCurve.Add(new TonePoint { Input = 0.25, Output = 0.25 });
            ToneCurve.Add(new TonePoint { Input = 0.5, Output = 0.5 });
            ToneCurve.Add(new TonePoint { Input = 0.75, Output = 0.75 });
            ToneCurve.Add(new TonePoint { Input = 1, Output = 1 });

            StatusMessage = "All adjustments reset.";
        }

        [RelayCommand]
        private void LoadPreset(ColorPreset preset)
        {
            Brightness = preset.Brightness;
            Contrast = preset.Contrast;
            Saturation = preset.Saturation;
            Hue = preset.Hue;
            Gamma = preset.Gamma;
            Temperature = preset.Temperature;
            Tint = preset.Tint;
            Exposure = preset.Exposure;
            Highlights = preset.Highlights;
            Shadows = preset.Shadows;
            Whites = preset.Whites;
            Blacks = preset.Blacks;
            Clarity = preset.Clarity;
            Vibrance = preset.Vibrance;
            Sharpness = preset.Sharpness;
            Vignette = preset.Vignette;
            Grain = preset.Grain;

            ToneCurve.Clear();
            foreach (var point in preset.ToneCurve)
            {
                ToneCurve.Add(new TonePoint { Input = point.Input, Output = point.Output });
            }
        }

        [RelayCommand]
        private void SavePreset()
        {
            // Save current settings as a preset
            var preset = new ColorPreset
            {
                Name = $"Custom_{DateTime.Now:yyyyMMdd_HHmmss}",
                Brightness = Brightness,
                Contrast = Contrast,
                Saturation = Saturation,
                Hue = Hue,
                Gamma = Gamma,
                Temperature = Temperature,
                Tint = Tint,
                Exposure = Exposure,
                Highlights = Highlights,
                Shadows = Shadows,
                Whites = Whites,
                Blacks = Blacks,
                Clarity = Clarity,
                Vibrance = Vibrance,
                Sharpness = Sharpness,
                Vignette = Vignette,
                Grain = Grain,
                ToneCurve = ToneCurve.Select(p => new TonePointData { Input = p.Input, Output = p.Output }).ToList(),
            };

            // Save to user presets folder
            var presetDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "ColorPresets");
            Directory.CreateDirectory(presetDir);
            var presetPath = Path.Combine(presetDir, $"{preset.Name}.json");
            System.Text.Json.JsonSerializer.Serialize(presetPath, preset);

            StatusMessage = $"Preset '{preset.Name}' saved!";
        }

        private string ApplyColorCorrection()
        {
            if (string.IsNullOrEmpty(SourceImagePath) || !File.Exists(SourceImagePath))
                throw new InvalidOperationException("No source image loaded");

            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "ColorCorrected");
            Directory.CreateDirectory(dir);
            var fileName = $"corrected_{DateTime.Now:yyyyMMdd_HHmmss}.png";
            var path = Path.Combine(dir, fileName);

            // TODO: Implement actual color correction using SkiaSharp or ImageSharp
            // This would apply all the adjustments to the source image
            
            return path;
        }

        [RelayCommand]
        private void SaveToLibrary()
        {
            if (string.IsNullOrEmpty(OutputImagePath) || !File.Exists(OutputImagePath))
                return;

            var wallpaper = libraryVm.CreateWallpaperFromImage(OutputImagePath, $"Corrected_{DateTime.Now:yyyyMMdd_HHmmss}");
            if (wallpaper != null)
            {
                NewWallpaper = wallpaper;
                OnRequestClose?.Invoke(this, EventArgs.Empty);
                StatusMessage = "Saved to library!";
            }
        }
    }

    public partial class TonePoint : ObservableObject
    {
        [ObservableProperty]
        private double input;

        [ObservableProperty]
        private double output;
    }

    public class TonePointData
    {
        public double Input { get; set; }
        public double Output { get; set; }
    }

    public class ColorPreset
    {
        public string Name { get; set; }
        public double Brightness { get; set; }
        public double Contrast { get; set; }
        public double Saturation { get; set; }
        public double Hue { get; set; }
        public double Gamma { get; set; }
        public double Temperature { get; set; }
        public double Tint { get; set; }
        public double Exposure { get; set; }
        public double Highlights { get; set; }
        public double Shadows { get; set; }
        public double Whites { get; set; }
        public double Blacks { get; set; }
        public double Clarity { get; set; }
        public double Vibrance { get; set; }
        public double Sharpness { get; set; }
        public double Vignette { get; set; }
        public double Grain { get; set; }
        public List<TonePointData> ToneCurve { get; set; } = new();
    }

    public class TonePointData
    {
        public double Input { get; set; }
        public double Output { get; set; }
    }
}