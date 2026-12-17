using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using Lively.Models.Enums;
using System;
using System.Collections.ObjectModel;
using System.IO;
using System.Threading.Tasks;

namespace Lively.UI.Shared.ViewModels
{
    public partial class PatternGeneratorViewModel : ObservableObject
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

        public PatternGeneratorViewModel(IResourceService i18n, LibraryViewModel libraryVm)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;

            RunCommand = new RelayCommand(GeneratePatternAsync, () => CanRunCommand);
            CancelCommand = new RelayCommand(() => OnRequestClose?.Invoke(this, EventArgs.Empty));

            SelectedPatternType = PatternType.Geometric;
            Width = 1920;
            Height = 1080;
            Seed = 42;
            Scale = 1.0;
            Complexity = 5;
            ForegroundColor = "#FFFFFF";
            BackgroundColor = "#000000";

            IsModelExists = true;
            CanRunCommand = true;
        }

        [ObservableProperty]
        private PatternType selectedPatternType = PatternType.Geometric;

        [ObservableProperty]
        private int width = 1920;

        [ObservableProperty]
        private int height = 1080;

        [ObservableProperty]
        private int seed = 42;

        [ObservableProperty]
        private double scale = 1.0;

        [ObservableProperty]
        private int complexity = 5;

        [ObservableProperty]
        private string foregroundColor = "#FFFFFF";

        [ObservableProperty]
        private string backgroundColor = "#000000";

        [ObservableProperty]
        private bool isGenerating = false;

        [ObservableProperty]
        private string statusMessage = "Ready";

        [ObservableProperty]
        private string generatedImagePath;

        public ObservableCollection<PatternType> PatternTypes { get; } = new()
        {
            PatternType.Geometric,
            PatternType.Noise,
            PatternType.Organic,
            PatternType.Fractal,
            PatternType.Wave,
            PatternType.Cellular,
            PatternType.Maze,
            PatternType.Crystal,
        };

        [RelayCommand]
        private async Task GeneratePatternAsync()
        {
            if (IsGenerating) return;
            IsGenerating = true;
            IsRunning = true;
            CanRunCommand = false;
            RunCommand.NotifyCanExecuteChanged();
            StatusMessage = "Generating pattern...";

            try
            {
                await Task.Run(() =>
                {
                    var path = GeneratePatternImage();
                    GeneratedImagePath = path;
                });

                StatusMessage = "Pattern generated successfully!";
            }
            catch (Exception ex)
            {
                StatusMessage = $"Error: {ex.Message}";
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

            var wallpaper = libraryVm.CreateWallpaperFromImage(GeneratedImagePath, $"Pattern_{DateTime.Now:yyyyMMdd_HHmmss}");
            if (wallpaper != null)
            {
                NewWallpaper = wallpaper;
                OnRequestClose?.Invoke(this, EventArgs.Empty);
                StatusMessage = "Added to library!";
            }
        }

        [RelayCommand]
        private void RandomizeSeed()
        {
            Seed = new Random().Next(int.MaxValue);
        }

        [RelayCommand]
        private void LoadPreset(PatternPreset preset)
        {
            SelectedPatternType = preset.Type;
            Seed = preset.Seed;
            Scale = preset.Scale;
            Complexity = preset.Complexity;
            ForegroundColor = preset.ForegroundColor;
            BackgroundColor = preset.BackgroundColor;
        }

        private string GeneratePatternImage()
        {
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "Generated");
            Directory.CreateDirectory(dir);
            var fileName = $"pattern_{DateTime.Now:yyyyMMdd_HHmmss}.png";
            var path = Path.Combine(dir, fileName);

            // TODO: Implement actual pattern generation using SkiaSharp or similar
            // This is a placeholder implementation
            
            return path;
        }
    }

    public enum PatternType
    {
        Geometric,
        Noise,
        Organic,
        Fractal,
        Wave,
        Cellular,
        Maze,
        Crystal,
    }

    public class PatternPreset
    {
        public string Name { get; set; }
        public PatternType Type { get; set; }
        public int Seed { get; set; }
        public double Scale { get; set; }
        public int Complexity { get; set; }
        public string ForegroundColor { get; set; }
        public string BackgroundColor { get; set; }
    }
}