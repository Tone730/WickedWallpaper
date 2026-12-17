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
    public partial class VideoTranscodeViewModel : ObservableObject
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

        public VideoTranscodeViewModel(IResourceService i18n, LibraryViewModel libraryVm)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;

            RunCommand = new RelayCommand(TranscodeAsync, () => CanRunCommand);
            CancelCommand = new RelayCommand(() => OnRequestClose?.Invoke(this, EventArgs.Empty));

            // Initialize defaults
            SelectedCodec = VideoCodec.H264;
            SelectedQuality = VideoQuality.High;
            SelectedResolution = VideoResolution.Original;
            TargetFps = 30;
            Bitrate = 8000;
            AudioCodec = AudioCodec.AAC;
            AudioBitrate = 128;
            PreserveAudio = true;
            LoopVideo = false;
            CrossfadeDuration = 0.5;

            IsModelExists = true;
            CanRunCommand = true;
        }

        [ObservableProperty]
        private string sourceVideoPath;

        [ObservableProperty]
        private string outputVideoPath;

        [ObservableProperty]
        private VideoCodec selectedCodec = VideoCodec.H264;

        [ObservableProperty]
        private VideoQuality selectedQuality = VideoQuality.High;

        [ObservableProperty]
        private VideoResolution selectedResolution = VideoResolution.Original;

        [ObservableProperty]
        private int targetFps = 30;

        [ObservableProperty]
        private int bitrate = 8000; // kbps

        [ObservableProperty]
        private AudioCodec audioCodec = AudioCodec.AAC;

        [ObservableProperty]
        private int audioBitrate = 128; // kbps

        [ObservableProperty]
        private bool preserveAudio = true;

        [ObservableProperty]
        private bool loopVideo = false;

        [ObservableProperty]
        private double crossfadeDuration = 0.5;

        [ObservableProperty]
        private bool trimVideo = false;

        [ObservableProperty]
        private TimeSpan trimStart = TimeSpan.Zero;

        [ObservableProperty]
        private TimeSpan trimEnd = TimeSpan.FromMinutes(1);

        [ObservableProperty]
        private bool cropVideo = false;

        [ObservableProperty]
        private double cropX = 0;

        [ObservableProperty]
        private double cropY = 0;

        [ObservableProperty]
        private double cropWidth = 1.0;

        [ObservableProperty]
        private double cropHeight = 1.0;

        [ObservableProperty]
        private bool twoPassEncoding = false;

        [ObservableProperty]
        private string ffmpegPreset = "medium";

        [ObservableProperty]
        private bool hardwareAcceleration = true;

        [ObservableProperty]
        private bool isProcessing = false;

        [ObservableProperty]
        private double progress = 0;

        [ObservableProperty]
        private string statusMessage = "Ready";

        [ObservableProperty]
        private string outputVideoPathResult;

        [ObservableProperty]
        private TimeSpan estimatedTimeRemaining;

        public ObservableCollection<VideoCodec> VideoCodecs { get; } = new()
        {
            VideoCodec.H264,
            VideoCodec.H265,
            VideoCodec.VP9,
            VideoCodec.AV1,
        };

        public ObservableCollection<VideoQuality> VideoQualities { get; } = new()
        {
            VideoQuality.Low,
            VideoQuality.Medium,
            VideoQuality.High,
            VideoQuality.VeryHigh,
            VideoQuality.Lossless,
        };

        public ObservableCollection<VideoResolution> VideoResolutions { get; } = new()
        {
            VideoResolution.Original,
            VideoResolution.R3840x2160,
            VideoResolution.R2560x1440,
            VideoResolution.R1920x1080,
            VideoResolution.R1280x720,
            VideoResolution.R854x480,
        };

        public ObservableCollection<AudioCodec> AudioCodecs { get; } = new()
        {
            AudioCodec.Copy,
            AudioCodec.AAC,
            AudioCodec.MP3,
            AudioCodec.Opus,
            AudioCodec.FLAC,
        };

        public ObservableCollection<string> FfmpegPresets { get; } = new()
        {
            "ultrafast",
            "superfast",
            "veryfast",
            "faster",
            "fast",
            "medium",
            "slow",
            "slower",
            "veryslow",
        };

        [RelayCommand]
        private void LoadVideo(string path)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
                return;

            SourceVideoPath = path;
            StatusMessage = "Video loaded. Ready for transcoding.";
        }

        [RelayCommand]
        private async Task TranscodeAsync()
        {
            if (IsProcessing || string.IsNullOrEmpty(SourceVideoPath))
                return;

            IsProcessing = true;
            IsRunning = true;
            CanRunCommand = false;
            RunCommand.NotifyCanExecuteChanged();
            Progress = 0;
            StatusMessage = "Starting transcode...";

            try
            {
                await Task.Run(() =>
                {
                    var path = TranscodeVideo();
                    OutputVideoPathResult = path;
                });

                StatusMessage = "Transcoding complete!";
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
        private void CancelTranscode()
        {
            // TODO: Implement cancellation
            IsProcessing = false;
            StatusMessage = "Transcoding cancelled.";
        }

        [RelayCommand]
        private void LoadPreset(VideoTranscodePreset preset)
        {
            SelectedCodec = preset.Codec;
            SelectedQuality = preset.Quality;
            SelectedResolution = preset.Resolution;
            TargetFps = preset.TargetFps;
            Bitrate = preset.Bitrate;
            AudioCodec = preset.AudioCodec;
            AudioBitrate = preset.AudioBitrate;
            PreserveAudio = preset.PreserveAudio;
            FfmpegPreset = preset.FfmpegPreset;
            HardwareAcceleration = preset.HardwareAcceleration;
            TwoPassEncoding = preset.TwoPassEncoding;
        }

        [RelayCommand]
        private void SavePreset()
        {
            var preset = new VideoTranscodePreset
            {
                Name = $"Custom_{DateTime.Now:yyyyMMdd_HHmmss}",
                Codec = SelectedCodec,
                Quality = SelectedQuality,
                Resolution = SelectedResolution,
                TargetFps = TargetFps,
                Bitrate = Bitrate,
                AudioCodec = AudioCodec,
                AudioBitrate = AudioBitrate,
                PreserveAudio = PreserveAudio,
                FfmpegPreset = FfmpegPreset,
                HardwareAcceleration = HardwareAcceleration,
                TwoPassEncoding = TwoPassEncoding,
            };

            var presetDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "VideoPresets");
            Directory.CreateDirectory(presetDir);
            var presetPath = Path.Combine(presetDir, $"{preset.Name}.json");
            System.Text.Json.JsonSerializer.Serialize(presetPath, preset);

            StatusMessage = $"Preset '{preset.Name}' saved!";
        }

        private string TranscodeVideo()
        {
            if (string.IsNullOrEmpty(SourceVideoPath) || !File.Exists(SourceVideoPath))
                throw new InvalidOperationException("No source video loaded");

            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "Transcoded");
            Directory.CreateDirectory(dir);
            var fileName = $"transcoded_{DateTime.Now:yyyyMMdd_HHmmss}.mp4";
            var path = Path.Combine(dir, fileName);

            // TODO: Implement actual video transcoding using FFmpeg
            // This would use FFmpeg with the selected settings
            
            return path;
        }

        [RelayCommand]
        private void SaveToLibrary()
        {
            if (string.IsNullOrEmpty(OutputVideoPathResult) || !File.Exists(OutputVideoPathResult))
                return;

            var wallpaper = libraryVm.CreateWallpaperFromImage(OutputVideoPathResult, $"Transcoded_{DateTime.Now:yyyyMMdd_HHmmss}");
            if (wallpaper != null)
            {
                NewWallpaper = wallpaper;
                OnRequestClose?.Invoke(this, EventArgs.Empty);
                StatusMessage = "Saved to library!";
            }
        }
    }

    public enum VideoCodec
    {
        H264,
        H265,
        VP9,
        AV1,
    }

    public enum VideoQuality
    {
        Low,
        Medium,
        High,
        VeryHigh,
        Lossless,
    }

    public enum VideoResolution
    {
        Original,
        R3840x2160,
        R2560x1440,
        R1920x1080,
        R1280x720,
        R854x480,
    }

    public enum AudioCodec
    {
        Copy,
        AAC,
        MP3,
        Opus,
        FLAC,
    }

    public class VideoTranscodePreset
    {
        public string Name { get; set; }
        public VideoCodec Codec { get; set; }
        public VideoQuality Quality { get; set; }
        public VideoResolution Resolution { get; set; }
        public int TargetFps { get; set; }
        public int Bitrate { get; set; }
        public AudioCodec AudioCodec { get; set; }
        public int AudioBitrate { get; set; }
        public bool PreserveAudio { get; set; }
        public string FfmpegPreset { get; set; }
        public bool HardwareAcceleration { get; set; }
        public bool TwoPassEncoding { get; set; }
    }
}