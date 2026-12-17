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
    public partial class TimeTagViewModel : ObservableObject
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

        public TimeTagViewModel(IResourceService i18n, LibraryViewModel libraryVm)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;

            RunCommand = new RelayCommand(SaveTagsToVideo, () => CanRunCommand);
            CancelCommand = new RelayCommand(() => OnRequestClose?.Invoke(this, EventArgs.Empty));

            IsModelExists = true;
            CanRunCommand = true;
        }

        [ObservableProperty]
        private string sourceVideoPath;

        [ObservableProperty]
        private TimeSpan videoDuration;

        [ObservableProperty]
        private ObservableCollection<TimeTag> tags = new();

        [ObservableProperty]
        private TimeTag selectedTag;

        [ObservableProperty]
        private TimeSpan newTagTime = TimeSpan.Zero;

        [ObservableProperty]
        private string newTagLabel = "";

        [ObservableProperty]
        private TimeTagType newTagType = TimeTagType.Marker;

        [ObservableProperty]
        private string newTagAction = "";

        [ObservableProperty]
        private bool isProcessing = false;

        [ObservableProperty]
        private string statusMessage = "Ready";

        public ObservableCollection<TimeTagType> TagTypes { get; } = new()
        {
            TimeTagType.Marker,
            TimeTagType.LoopStart,
            TimeTagType.LoopEnd,
            TimeTagType.Chapter,
            TimeTagType.Transition,
            TimeTagType.Effect,
            TimeTagType.AudioCue,
        };

        [RelayCommand]
        private void LoadVideo(string path)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
                return;

            SourceVideoPath = path;
            // TODO: Load video metadata to get duration
            StatusMessage = "Video loaded. Add time tags.";
        }

        [RelayCommand]
        private void AddTag()
        {
            if (SelectedTag != null)
            {
                // Edit existing tag
                SelectedTag.Time = NewTagTime;
                SelectedTag.Label = NewTagLabel;
                SelectedTag.Type = NewTagType;
                SelectedTag.Action = NewTagAction;
                SelectedTag = null;
                NewTagTime = TimeSpan.Zero;
                NewTagLabel = "";
                NewTagType = TimeTagType.Marker;
                NewTagAction = "";
            }
            else
            {
                // Add new tag
                var tag = new TimeTag
                {
                    Time = NewTagTime,
                    Label = NewTagLabel,
                    Type = NewTagType,
                    Action = NewTagAction,
                };
                Tags.Add(tag);
                Tags = new ObservableCollection<TimeTag>(Tags.OrderBy(t => t.Time));
                NewTagTime = TimeSpan.Zero;
                NewTagLabel = "";
                NewTagType = TimeTagType.Marker;
                NewTagAction = "";
            }
            StatusMessage = "Tag added/updated";
        }

        [RelayCommand]
        private void EditTag(TimeTag tag)
        {
            SelectedTag = tag;
            NewTagTime = tag.Time;
            NewTagLabel = tag.Label;
            NewTagType = tag.Type;
            NewTagAction = tag.Action;
        }

        [RelayCommand]
        private void RemoveTag(TimeTag tag)
        {
            Tags.Remove(tag);
            StatusMessage = "Tag removed";
        }

        [RelayCommand]
        private void ClearAllTags()
        {
            Tags.Clear();
            StatusMessage = "All tags cleared";
        }

        [RelayCommand]
        private void LoadVideoTags(string path)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
                return;

            SourceVideoPath = path;
            // TODO: Load existing tags from video metadata
            StatusMessage = "Loaded existing tags from video";
        }

        [RelayCommand]
        private void SaveTagsToVideo()
        {
            if (string.IsNullOrEmpty(SourceVideoPath) || !File.Exists(SourceVideoPath))
                return;

            // TODO: Write tags to video metadata (using FFmpeg or similar)
            StatusMessage = "Tags saved to video";
        }

        [RelayCommand]
        private void ExportTags()
        {
            // Export tags to JSON/CSV
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lively", "TimeTags");
            Directory.CreateDirectory(dir);
            var fileName = $"timetags_{DateTime.Now:yyyyMMdd_HHmmss}.json";
            var path = Path.Combine(dir, fileName);
            System.Text.Json.JsonSerializer.Serialize(path, Tags);
            StatusMessage = $"Tags exported to {path}";
        }

        [RelayCommand]
        private void ImportTags()
        {
            // Import tags from JSON
            // TODO: Implement file picker
            StatusMessage = "Tags imported";
        }
    }

    public partial class TimeTag : ObservableObject
    {
        [ObservableProperty]
        private TimeSpan time;

        [ObservableProperty]
        private string label;

        [ObservableProperty]
        private TimeTagType type;

        [ObservableProperty]
        private string action;

        [ObservableProperty]
        private string color = "#FF6B6B";

        public string FormattedTime => Time.ToString(@"hh\:mm\:ss\.ff");
    }

    public enum TimeTagType
    {
        Marker,
        LoopStart,
        LoopEnd,
        Chapter,
        Transition,
        Effect,
        AudioCue,
    }
}