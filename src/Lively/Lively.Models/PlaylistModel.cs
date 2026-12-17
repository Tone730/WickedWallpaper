using CommunityToolkit.Mvvm.ComponentModel;
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.IO;
using System.Linq;

namespace Lively.Models
{
    public partial class PlaylistModel : ObservableObject
    {
        public string Id { get; set; } = Guid.NewGuid().ToString();
        
        [ObservableProperty]
        private string name = "New Playlist";
        
        [ObservableProperty]
        private string description = "";
        
        [ObservableProperty]
        private ObservableCollection<PlaylistItemModel> items = new();
        
        [ObservableProperty]
        private int currentIndex = -1;
        
        [ObservableProperty]
        private bool isPlaying = false;
        
        [ObservableProperty]
        private TimeSpan interval = TimeSpan.FromMinutes(5);
        
        [ObservableProperty]
        private bool shuffle = false;
        
        [ObservableProperty]
        private bool loop = true;
        
        [ObservableProperty]
        private DateTime createdAt = DateTime.Now;
        
        [ObservableProperty]
        private DateTime updatedAt = DateTime.Now;
        
        public int Count => Items.Count;
        
        public bool HasItems => Items.Count > 0;
        
        public PlaylistItemModel CurrentItem => CurrentIndex >= 0 && CurrentIndex < Items.Count ? Items[CurrentIndex] : null;
        
        public void AddItem(LibraryModel libraryModel)
        {
            if (libraryModel == null) return;
            
            var item = new PlaylistItemModel
            {
                WallpaperId = libraryModel.LivelyInfo?.Id ?? "",
                WallpaperPath = libraryModel.LivelyInfoFolderPath,
                Title = libraryModel.Title,
                ThumbnailPath = libraryModel.ImagePath,
                AddedAt = DateTime.Now
            };
            
            if (!Items.Any(x => x.WallpaperId == item.WallpaperId))
            {
                Items.Add(item);
                UpdatedAt = DateTime.Now;
            }
        }
        
        public void RemoveItem(string wallpaperId)
        {
            var item = Items.FirstOrDefault(x => x.WallpaperId == wallpaperId);
            if (item != null)
            {
                var index = Items.IndexOf(item);
                Items.Remove(item);
                
                if (CurrentIndex >= Items.Count)
                    CurrentIndex = Items.Count - 1;
                else if (CurrentIndex > index)
                    CurrentIndex--;
                    
                UpdatedAt = DateTime.Now;
            }
        }
        
        public void MoveItem(int oldIndex, int newIndex)
        {
            if (oldIndex < 0 || oldIndex >= Items.Count || newIndex < 0 || newIndex >= Items.Count)
                return;
                
            var item = Items[oldIndex];
            Items.RemoveAt(oldIndex);
            Items.Insert(newIndex, item);
            
            if (CurrentIndex == oldIndex)
                CurrentIndex = newIndex;
            else if (CurrentIndex > oldIndex && CurrentIndex <= newIndex)
                CurrentIndex--;
            else if (CurrentIndex < oldIndex && CurrentIndex >= newIndex)
                CurrentIndex++;
                
            UpdatedAt = DateTime.Now;
        }
        
        public void Clear()
        {
            Items.Clear();
            CurrentIndex = -1;
            UpdatedAt = DateTime.Now;
        }
        
        public PlaylistItemModel GetNextItem()
        {
            if (!HasItems) return null;
            
            if (Shuffle)
            {
                var random = new Random();
                return Items[random.Next(Items.Count)];
            }
            
            var nextIndex = CurrentIndex + 1;
            if (nextIndex >= Items.Count)
            {
                if (Loop)
                    nextIndex = 0;
                else
                    return null;
            }
            
            return Items[nextIndex];
        }
        
        public PlaylistItemModel GetPreviousItem()
        {
            if (!HasItems) return null;
            
            var prevIndex = CurrentIndex - 1;
            if (prevIndex < 0)
            {
                if (Loop)
                    prevIndex = Items.Count - 1;
                else
                    return null;
            }
            
            return Items[prevIndex];
        }
        
        partial void OnCurrentIndexChanged(int value)
        {
            OnPropertyChanged(nameof(CurrentItem));
        }
        
        partial void OnItemsChanged(ObservableCollection<PlaylistItemModel> value)
        {
            OnPropertyChanged(nameof(Count));
            OnPropertyChanged(nameof(HasItems));
        }
    }
    
    public partial class PlaylistItemModel : ObservableObject
    {
        public string WallpaperId { get; set; }
        public string WallpaperPath { get; set; }
        public string Title { get; set; }
        public string ThumbnailPath { get; set; }
        public DateTime AddedAt { get; set; }
        
        [ObservableProperty]
        private bool isEnabled = true;
        
        [ObservableProperty]
        private int order = 0;
    }
    
    public class PlaylistCollection : ObservableCollection<PlaylistModel>
    {
        public PlaylistModel GetById(string id) => this.FirstOrDefault(x => x.Id == id);
        public PlaylistModel GetByName(string name) => this.FirstOrDefault(x => x.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
    }
}