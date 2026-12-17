using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using System;
using System.Collections.ObjectModel;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Media;
using System.Windows.Media.Media3D;

namespace Lively.UI.Shared.ViewModels
{
    public partial class FileSystem3DViewModel : ObservableObject
    {
        private readonly IResourceService i18n;
        private readonly LibraryViewModel libraryVm;
        private readonly IFileService fileService;

        public FileSystem3DViewModel(IResourceService i18n, LibraryViewModel libraryVm, IFileService fileService)
        {
            this.i18n = i18n;
            this.libraryVm = libraryVm;
            this.fileService = fileService;

            CurrentPath = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            CameraPosition = new Point3D(0, 50, 100);
            CameraLookDirection = new Vector3D(0, -0.5, -1);
            CameraUpDirection = new Vector3D(0, 1, 0);
            FieldOfView = 60;

            LoadDrives();
            BuildFileSystemTree();
        }

        [ObservableProperty]
        private string currentPath;

        [ObservableProperty]
        private ObservableCollection<DriveInfo3D> drives = new();

        [ObservableProperty]
        private ObservableCollection<FileSystemNode3D> fileSystemTree = new();

        [ObservableProperty]
        private FileSystemNode3D selectedNode;

        [ObservableProperty]
        private FileSystemNode3D hoveredNode;

        [ObservableProperty]
        private Point3D cameraPosition = new Point3D(0, 50, 100);

        [ObservableProperty]
        private Vector3D cameraLookDirection = new Vector3D(0, -0.5, -1);

        [ObservableProperty]
        private Vector3D cameraUpDirection = new Vector3D(0, 1, 0);

        [ObservableProperty]
        private double fieldOfView = 60;

        [ObservableProperty]
        private double zoomLevel = 1.0;

        [ObservableProperty]
        private double rotationX = 0;

        [ObservableProperty]
        private double rotationY = 0;

        [ObservableProperty]
        private double rotationZ = 0;

        [ObservableProperty]
        private bool isAnimating = false;

        [ObservableProperty]
        private bool showFileInfo = true;

        [ObservableProperty]
        private FileSystemNode3D selectedFileInfo;

        [ObservableProperty]
        private VisualizationMode visualizationMode = VisualizationMode.Tree;

        [ObservableProperty]
        private double nodeSize = 1.0;

        [ObservableProperty]
        private double spacing = 2.0;

        [ObservableProperty]
        private bool showHiddenFiles = false;

        [ObservableProperty]
        private string searchFilter = "";

        [ObservableProperty]
        private bool isLoading = false;

        [ObservableProperty]
        private string statusMessage = "Ready";

        public ObservableCollection<VisualizationMode> VisualizationModes { get; } = new()
        {
            VisualizationMode.Tree,
            VisualizationMode.Radial,
            VisualizationMode.Force,
            VisualizationMode.Icicle,
            VisualizationMode.Sunburst,
            VisualizationMode.Force3D
        };

        [RelayCommand]
        private void NavigateTo(string path)
        {
            if (string.IsNullOrEmpty(path) || !Directory.Exists(path))
                return;

            CurrentPath = path;
            BuildFileSystemTree(path);
            StatusMessage = $"Navigated to {path}";
        }

        [RelayCommand]
        private void NavigateUp()
        {
            var parent = Directory.GetParent(CurrentPath);
            if (parent != null)
            {
                NavigateTo(parent.FullName);
            }
        }

        [RelayCommand]
        private void NavigateHome()
        {
            NavigateTo(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile));
        }

        [RelayCommand]
        private void Refresh()
        {
            LoadDrives();
            BuildFileSystemTree(CurrentPath);
            StatusMessage = "Refreshed";
        }

        [RelayCommand]
        private async Task AnimateToNodeAsync(FileSystemNode3D node)
        {
            if (node == null || IsAnimating) return;

            IsAnimating = true;
            SelectedNode = node;

            try
            {
                // Animate camera to node position
                var targetPos = CalculateNodeWorldPosition(node);
                await AnimateCameraAsync(targetPos, node.BoundingBox);
                SelectedFileInfo = node;
            }
            finally
            {
                IsAnimating = false;
            }
        }

        [RelayCommand]
        private async Task FlyThroughAsync()
        {
            if (IsAnimating) return;

            IsAnimating = true;
            StatusMessage = "Starting fly-through...";

            try
            {
                var nodes = GetAllNodes(FileSystemTree);
                foreach (var node in nodes)
                {
                    if (!IsAnimating) break;
                    
                    await AnimateCameraAsync(CalculateNodeWorldPosition(node), node.BoundingBox);
                    await Task.Delay(500);
                }
            }
            finally
            {
                IsAnimating = false;
                StatusMessage = "Fly-through complete";
            }
        }

        [RelayCommand]
        private void ToggleVisualizationMode()
        {
            var modes = Enum.GetValues(typeof(VisualizationMode));
            var currentIndex = Array.IndexOf(modes, VisualizationMode);
            var nextIndex = (currentIndex + 1) % modes.Length;
            VisualizationMode = (VisualizationMode)modes.GetValue(nextIndex);
            RebuildVisualization();
        }

        [RelayCommand]
        private void ZoomIn()
        {
            ZoomLevel = Math.Min(ZoomLevel * 1.2, 10.0);
        }

        [RelayCommand]
        private void ZoomOut()
        {
            ZoomLevel = Math.Max(ZoomLevel / 1.2, 0.1);
        }

        [RelayCommand]
        private void ResetView()
        {
            CameraPosition = new Point3D(0, 50, 100);
            CameraLookDirection = new Vector3D(0, -0.5, -1);
            CameraUpDirection = new Vector3D(0, 1, 0);
            FieldOfView = 60;
            ZoomLevel = 1.0;
            RotationX = 0;
            RotationY = 0;
            RotationZ = 0;
        }

        [RelayCommand]
        private void RotateLeft()
        {
            RotationY -= 15;
        }

        [RelayCommand]
        private void RotateRight()
        {
            RotationY += 15;
        }

        [RelayCommand]
        private void RotateUp()
        {
            RotationX -= 15;
        }

        [RelayCommand]
        private void RotateDown()
        {
            RotationX += 15;
        }

        [RelayCommand]
        private void SetTopView()
        {
            CameraPosition = new Point3D(0, 200, 0);
            CameraLookDirection = new Vector3D(0, -1, 0);
            CameraUpDirection = new Vector3D(0, 0, -1);
        }

        [RelayCommand]
        private void SetSideView()
        {
            CameraPosition = new Point3D(200, 0, 0);
            CameraLookDirection = new Vector3D(-1, 0, 0);
            CameraUpDirection = new Vector3D(0, 1, 0);
        }

        [RelayCommand]
        private void SetFrontView()
        {
            CameraPosition = new Point3D(0, 0, 200);
            CameraLookDirection = new Vector3D(0, 0, -1);
            CameraUpDirection = new Vector3D(0, 1, 0);
        }

        [RelayCommand]
        private void ToggleAnimation()
        {
            // Toggle auto-rotation
        }

        [RelayCommand]
        private void OpenSelectedFile()
        {
            if (SelectedNode != null && SelectedNode.IsFile)
            {
                try
                {
                    System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo
                    {
                        FileName = SelectedNode.FullPath,
                        UseShellExecute = true
                    });
                }
                catch (Exception ex)
                {
                    StatusMessage = $"Error opening file: {ex.Message}";
                }
            }
        }

        [RelayCommand]
        private void OpenContainingFolder()
        {
            if (SelectedNode != null)
            {
                var folder = SelectedNode.IsFile ? Directory.GetParent(SelectedNode.FullPath) : new DirectoryInfo(SelectedNode.FullPath);
                if (folder != null)
                {
                    NavigateTo(folder.FullName);
                }
            }
        }

        [RelayCommand]
        private void CopyPath()
        {
            if (SelectedNode != null)
            {
                System.Windows.Clipboard.SetText(SelectedNode.FullPath);
                StatusMessage = "Path copied to clipboard";
            }
        }

        [RelayCommand]
        private void SetAsWallpaper()
        {
            if (SelectedNode != null && SelectedNode.IsFile)
            {
                libraryVm.CreateWallpaperFromImage(SelectedNode.FullPath, SelectedNode.Name);
                StatusMessage = "Set as wallpaper!";
            }
        }

        private void LoadDrives()
        {
            Drives.Clear();
            foreach (var drive in DriveInfo.GetDrives())
            {
                if (drive.IsReady)
                {
                    Drives.Add(new DriveInfo3D
                    {
                        Name = drive.Name,
                        Label = drive.VolumeLabel,
                        TotalSize = drive.TotalSize,
                        FreeSpace = drive.AvailableFreeSpace,
                        DriveType = drive.DriveType,
                        RootPath = drive.RootDirectory.FullName
                    });
                }
            }
        }

        private void BuildFileSystemTree(string rootPath = null)
        {
            FileSystemTree.Clear();
            
            if (string.IsNullOrEmpty(rootPath))
            {
                // Show drives as root level
                foreach (var drive in Drives)
                {
                    FileSystemTree.Add(new FileSystemNode3D
                    {
                        Name = string.IsNullOrEmpty(drive.Label) ? drive.Name : $"{drive.Label} ({drive.Name})",
                        FullPath = drive.RootPath,
                        IsDrive = true,
                        IsDirectory = true,
                        Icon = GetDriveIcon(drive.DriveType),
                        Size = drive.TotalSize,
                        FreeSpace = drive.FreeSpace
                    });
                }
            }
            else
            {
                var root = new FileSystemNode3D
                {
                    Name = new DirectoryInfo(rootPath).Name,
                    FullPath = rootPath,
                    IsDirectory = true,
                    Icon = "📁"
                };
                
                try
                {
                    var dirs = Directory.GetDirectories(rootPath);
                    foreach (var dir in dirs)
                    {
                        try
                        {
                            var info = new DirectoryInfo(dir);
                            if (!ShowHiddenFiles && (info.Attributes & FileAttributes.Hidden) == FileAttributes.Hidden)
                                continue;

                            root.Children.Add(new FileSystemNode3D
                            {
                                Name = info.Name,
                                FullPath = dir,
                                IsDirectory = true,
                                Icon = "📁",
                                LastModified = info.LastWriteTime
                            });
                        }
                        catch { }
                    }

                    var files = Directory.GetFiles(rootPath);
                    foreach (var file in files)
                    {
                        try
                        {
                            var info = new FileInfo(file);
                            if (!ShowHiddenFiles && (info.Attributes & FileAttributes.Hidden) == FileAttributes.Hidden)
                                continue;

                            if (!string.IsNullOrEmpty(SearchFilter) && !info.Name.Contains(SearchFilter, StringComparison.OrdinalIgnoreCase))
                                continue;

                            root.Children.Add(new FileSystemNode3D
                            {
                                Name = info.Name,
                                FullPath = file,
                                IsFile = true,
                                IsDirectory = false,
                                Icon = GetFileIcon(info.Extension),
                                Size = info.Length,
                                LastModified = info.LastWriteTime
                            });
                        }
                        catch { }
                    }
                }
                catch (Exception ex)
                {
                    StatusMessage = $"Error reading directory: {ex.Message}";
                }

                FileSystemTree.Add(root);
            }
        }

        private string GetDriveIcon(DriveType type)
        {
            return type switch
            {
                DriveType.Fixed => "💾",
                DriveType.Removable => "💿",
                DriveType.Network => "🌐",
                DriveType.CDRom => "📀",
                _ => "💾"
            };
        }

        private string GetFileIcon(string extension)
        {
            return extension.ToLowerInvariant() switch
            {
                ".jpg" or ".jpeg" or ".png" or ".gif" or ".bmp" or ".webp" => "🖼️",
                ".mp4" or ".mkv" or ".avi" or ".mov" or ".webm" => "🎬",
                ".mp3" or ".wav" or ".flac" or ".ogg" => "🎵",
                ".pdf" => "📄",
                ".zip" or ".rar" or ".7z" => "📦",
                ".exe" or ".msi" => "⚙️",
                ".txt" or ".md" or ".log" => "📝",
                ".cs" or ".js" or ".ts" or ".py" or ".cpp" or ".h" => "💻",
                _ => "📄"
            };
        }

        private Point3D CalculateNodeWorldPosition(FileSystemNode3D node)
        {
            // Calculate 3D world position based on tree hierarchy
            var depth = node.GetDepth();
            var index = node.GetSiblingIndex();
            var siblingsCount = node.Parent?.Children.Count ?? 1;

            var angle = (index / (double)Math.Max(1, siblingsCount)) * 2 * Math.PI;
            var radius = depth * Spacing * 5;
            var height = depth * Spacing * 2;

            var x = radius * Math.Cos(angle);
            var z = radius * Math.Sin(angle);
            var y = height;

            return new Point3D(x, y, z);
        }

        private Rect3D CalculateNodeBounds(FileSystemNode3D node)
        {
            var pos = CalculateNodeWorldPosition(node);
            var size = NodeSize * (1.0 / (node.GetDepth() + 1));
            return new Rect3D(
                pos.X - size / 2, pos.Y - size / 2, pos.Z - size / 2,
                size, size, size
            );
        }

        private async Task AnimateCameraAsync(Point3D targetPos, Rect3D bounds)
        {
            var startPos = CameraPosition;
            var startLook = CameraLookDirection;
            var startUp = CameraUpDirection;
            var startFov = FieldOfView;

            var targetLook = new Vector3D(-targetPos.X, -targetPos.Y, -targetPos.Z);
            var distance = Math.Sqrt(targetPos.X * targetPos.X + targetPos.Y * targetPos.Y + targetPos.Z * targetPos.Z);
            var targetFov = Math.Max(30, Math.Min(90, 60 * (bounds.SizeX + bounds.SizeY + bounds.SizeZ) / 10));

            var steps = 60;
            for (int i = 0; i <= steps; i++)
            {
                if (!IsAnimating) break;

                var t = (double)i / steps;
                var eased = EaseInOutCubic(t);

                CameraPosition = Lerp(startPos, targetPos, eased);
                CameraLookDirection = Lerp(startLook, targetLook, eased);
                CameraUpDirection = Lerp(startUp, new Vector3D(0, 1, 0), eased);
                FieldOfView = Lerp(startFov, 60, eased);

                await Task.Delay(16); // ~60 FPS
            }
        }

        private double EaseInOutCubic(double t)
        {
            return t < 0.5 ? 4 * t * t * t : 1 - Math.Pow(-2 * t + 2, 3) / 2;
        }

        private Point3D Lerp(Point3D a, Point3D b, double t)
        {
            return new Point3D(
                a.X + (b.X - a.X) * t,
                a.Y + (b.Y - a.Y) * t,
                a.Z + (b.Z - a.Z) * t
            );
        }

        private Vector3D Lerp(Vector3D a, Vector3D b, double t)
        {
            return new Vector3D(
                a.X + (b.X - a.X) * t,
                a.Y + (b.Y - a.Y) * t,
                a.Z + (b.Z - a.Z) * t
            );
        }

        private double Lerp(double a, double b, double t)
        {
            return a + (b - a) * t;
        }

        private void RebuildVisualization()
        {
            // Rebuild 3D visualization based on current mode
            BuildFileSystemTree(CurrentPath);
        }

        private List<FileSystemNode3D> GetAllNodes(ObservableCollection<FileSystemNode3D> nodes)
        {
            var result = new List<FileSystemNode3D>();
            foreach (var node in nodes)
            {
                result.Add(node);
                result.AddRange(GetAllNodes(node.Children));
            }
            return result;
        }
    }

    public partial class FileSystemNode3D : ObservableObject
    {
        [ObservableProperty]
        private string name;

        [ObservableProperty]
        private string fullPath;

        [ObservableProperty]
        private bool isDirectory;

        [ObservableProperty]
        private bool isFile;

        [ObservableProperty]
        private bool isDrive;

        [ObservableProperty]
        private string icon;

        [ObservableProperty]
        private long size;

        [ObservableProperty]
        private long freeSpace;

        [ObservableProperty]
        private DateTime lastModified;

        [ObservableProperty]
        private ObservableCollection<FileSystemNode3D> children = new();

        [ObservableProperty]
        private FileSystemNode3D parent;

        [ObservableProperty]
        private bool isExpanded;

        [ObservableProperty]
        private bool isSelected;

        [ObservableProperty]
        private bool isHovered;

        [ObservableProperty]
        private Point3D worldPosition;

        [ObservableProperty]
        private Rect3D boundingBox;

        [ObservableProperty]
        private Color nodeColor = Colors.White;

        [ObservableProperty]
        private double scale = 1.0;

        public int GetDepth()
        {
            int depth = 0;
            var current = Parent;
            while (current != null)
            {
                depth++;
                current = current.Parent;
            }
            return depth;
        }

        public int GetSiblingIndex()
        {
            if (Parent == null) return 0;
            return Parent.Children.IndexOf(this);
        }
    }

    public class DriveInfo3D
    {
        public string Name { get; set; }
        public string Label { get; set; }
        public long TotalSize { get; set; }
        public long FreeSpace { get; set; }
        public DriveType DriveType { get; set; }
        public string RootPath { get; set; }
        public double UsedPercent => TotalSize > 0 ? (double)(TotalSize - FreeSpace) / TotalSize * 100 : 0;
    }

    public enum VisualizationMode
    {
        Tree,
        Radial,
        Force,
        Icicle,
        Sunburst,
        Force3D
    }
}