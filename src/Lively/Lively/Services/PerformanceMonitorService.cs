using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Diagnostics;
using System.Linq;
using System.Management;
using System.Threading;
using System.Threading.Tasks;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Common.Services;
using Lively.Models;
using System.Windows.Media;

namespace Lively.Services
{
    [System.Runtime.Versioning.SupportedOSPlatform("windows")]
    public partial class PerformanceMonitorService : ObservableObject
    {
        private readonly IHardwareUsageService hardwareUsage;
        private readonly IUserSettingsService userSettings;
        private readonly IDispatcherService dispatcher;
        private readonly IResourceService i18n;

        private Timer monitoringTimer;
        private readonly PerformanceCounter cpuCounter;
        private readonly PerformanceCounter ramCounter;
        private ManagementObjectSearcher gpuSearcher;
        private ManagementObjectSearcher diskSearcher;
        private ManagementObjectSearcher networkSearcher;

        [ObservableProperty]
        private double cpuUsage;

        [ObservableProperty]
        private double memoryUsage;

        [ObservableProperty]
        private double gpuUsage;

        [ObservableProperty]
        private double diskUsage;

        [ObservableProperty]
        private double networkUploadSpeed;

        [ObservableProperty]
        private double networkDownloadSpeed;

        [ObservableProperty]
        private double cpuTemperature;

        [ObservableProperty]
        private double gpuTemperature;

        [ObservableProperty]
        private long totalMemory;

        [ObservableProperty]
        private long availableMemory;

        [ObservableProperty]
        private long usedMemory;

        [ObservableProperty]
        private ObservableCollection<ProcessInfo> topProcesses = new();

        [ObservableProperty]
        private bool isMonitoring = false;

        [ObservableProperty]
        private int updateInterval = 1000; // ms

        [ObservableProperty]
        private bool showInSystray = true;

        [ObservableProperty]
        private bool alertOnHighUsage = true;

        [ObservableProperty]
        private double alertThreshold = 90.0;

        public ObservableCollection<HardwareUsageHistory> History { get; } = new();
        private const int MaxHistoryPoints = 60; // 60 seconds at 1s interval

        public PerformanceMonitorService(IHardwareUsageService hardwareUsage, IUserSettingsService userSettings, IDispatcherService dispatcher, IResourceService i18n)
        {
            this.hardwareUsage = hardwareUsage;
            this.userSettings = userSettings;
            this.dispatcher = dispatcher;
            this.i18n = i18n;

            InitializeCounters();
        }

        private void InitializeCounters()
        {
            try
            {
                cpuCounter = new PerformanceCounter("Processor", "% Processor Time", "_Total", true);
                ramCounter = new PerformanceCounter("Memory", "Available MBytes", true);

                // Initialize WMI queries for GPU, Disk, Network
                InitializeWmiQueries();
            }
            catch (Exception)
            {
                // Performance counters may not be available
            }
        }

        private void InitializeWmiQueries()
        {
            try
            {
                // GPU usage query
                gpuSearcher = new ManagementObjectSearcher("SELECT * FROM Win32_PerfFormattedData_GPUPerformance_GPUEngine WHERE Name LIKE '%engtype_3D%'");

                // Disk usage query
                diskSearcher = new ManagementObjectSearcher("SELECT * FROM Win32_PerfFormattedData_PerfDisk_PhysicalDisk WHERE Name <> '_Total'");

                // Network query
                networkSearcher = new ManagementObjectSearcher("SELECT * FROM Win32_PerfFormattedData_Tcpip_NetworkInterface WHERE Name <> 'Loopback Pseudo-Interface 1'");
            }
            catch
            {
                // WMI may not be available
            }
        }

        public void StartMonitoring()
        {
            if (IsMonitoring) return;

            IsMonitoring = true;
            LoadSettings();

            monitoringTimer = new Timer(async _ => await UpdateMetricsAsync(), null, 0, UpdateInterval);
        }

        public void StopMonitoring()
        {
            IsMonitoring = false;
            monitoringTimer?.Dispose();
            monitoringTimer = null;
        }

        private async Task UpdateMetricsAsync()
        {
            try
            {
                var usage = await hardwareUsage.GetCurrentUsageAsync();

                await dispatcher.TryEnqueue(() =>
                {
                    CpuUsage = usage.CpuUsage;
                    MemoryUsage = usage.MemoryUsage;
                    GpuUsage = usage.GpuUsage;
                    DiskUsage = usage.DiskUsage;
                    NetworkUploadSpeed = usage.NetworkUploadSpeed;
                    NetworkDownloadSpeed = usage.NetworkDownloadSpeed;

                    // Update memory info
                    var memInfo = GetMemoryInfo();
                    TotalMemory = memInfo.Total;
                    AvailableMemory = memInfo.Available;
                    UsedMemory = memInfo.Used;

                    // Update temperatures
                    UpdateTemperatures();

                    // Update top processes
                    UpdateTopProcesses();

                    // Add to history
                    AddToHistory();

                    // Check alerts
                    CheckAlerts();
                });
            }
            catch (Exception)
            {
                // Ignore monitoring errors
            }
        }

        private void InitializeWmiQueries()
        {
            // Already initialized in constructor
        }

        private void UpdateTemperatures()
        {
            try
            {
                // CPU Temperature via WMI
                using var searcher = new ManagementObjectSearcher("SELECT * FROM MSAcpi_ThermalZoneTemperature");
                foreach (ManagementObject obj in searcher.Get())
                {
                    var temp = Convert.ToDouble(obj["CurrentTemperature"]);
                    CpuTemperature = (temp / 10.0) - 273.15; // Convert from Kelvin to Celsius
                    break;
                }

                // GPU Temperature via WMI (NVIDIA/AMD)
                try
                {
                    using var gpuSearcher = new ManagementObjectSearcher("SELECT * FROM Win32_VideoController");
                    foreach (ManagementObject obj in gpuSearcher.Get())
                    {
                        if (obj["CurrentTemperature"] != null)
                        {
                            GpuTemperature = Convert.ToDouble(obj["CurrentTemperature"]);
                            break;
                        }
                    }
                }
                catch { }
            }
            catch { }
        }

        private (long Total, long Available, long Used) GetMemoryInfo()
        {
            var total = GC.GetTotalMemory(false);
            var info = new Microsoft.VisualBasic.Devices.ComputerInfo();
            var totalPhysical = info.TotalPhysicalMemory;
            var availablePhysical = info.AvailablePhysicalMemory;

            return (totalPhysical, availablePhysical, totalPhysical - availablePhysical);
        }

        private void UpdateTopProcesses()
        {
            try
            {
                var processes = Process.GetProcesses()
                    .OrderByDescending(p => p.WorkingSet64)
                    .Take(10)
                    .Select(p => new ProcessInfo
                    {
                        Name = p.ProcessName,
                        PId = p.Id,
                        CpuUsage = GetProcessCpuUsage(p),
                        MemoryUsage = p.WorkingSet64,
                        CpuTime = p.TotalProcessorTime
                    })
                    .ToList();

                await dispatcher.TryEnqueue(() =>
                {
                    TopProcesses.Clear();
                    foreach (var proc in processes)
                    {
                        TopProcesses.Add(proc);
                    }
                });
            }
            catch { }
        }

        private double GetProcessCpuUsage(Process process)
        {
            try
            {
                using var counter = new PerformanceCounter("Process", "% Processor Time", process.ProcessName, true);
                return counter.NextValue() / Environment.ProcessorCount;
            }
            catch
            {
                return 0;
            }
        }

        private void AddToHistory()
        {
            var entry = new HardwareUsageHistory
            {
                Timestamp = DateTime.Now,
                CpuUsage = CpuUsage,
                MemoryUsage = MemoryUsage,
                GpuUsage = GpuUsage,
                DiskUsage = DiskUsage,
                NetworkUpload = NetworkUploadSpeed,
                NetworkDownload = NetworkDownloadSpeed
            };

            History.Add(entry);

            // Keep only last MaxHistoryPoints entries
            while (History.Count > MaxHistoryPoints)
            {
                History.RemoveAt(0);
            }
        }

        private void CheckAlerts()
        {
            if (!AlertOnHighUsage) return;

            var alerts = new List<string>();

            if (CpuUsage > AlertThreshold)
                alerts.Add($"High CPU Usage: {CpuUsage:F1}%");

            if (MemoryUsage > AlertThreshold)
                alerts.Add($"High Memory Usage: {MemoryUsage:F1}%");

            if (GpuUsage > AlertThreshold)
                alerts.Add($"High GPU Usage: {GpuUsage:F1}%");

            if (DiskUsage > AlertThreshold)
                alerts.Add($"High Disk Usage: {DiskUsage:F1}%");

            if (CpuTemperature > 85)
                alerts.Add($"High CPU Temperature: {CpuTemperature:F1}°C");

            if (GpuTemperature > 85)
                alerts.Add($"High GPU Temperature: {GpuTemperature:F1}°C");

            if (alerts.Any())
            {
                // Show notification
                var message = string.Join("\n", alerts);
                // Show notification via toast or systray
            }
        }

        private void LoadSettings()
        {
            UpdateInterval = userSettings.Settings.PerformanceUpdateInterval ?? 1000;
            ShowInSystray = userSettings.Settings.ShowPerformanceInSystray ?? true;
            AlertOnHighUsage = userSettings.Settings.AlertOnHighPerformance ?? true;
            AlertThreshold = userSettings.Settings.PerformanceAlertThreshold ?? 90.0;
        }

        public void SaveSettings()
        {
            userSettings.Settings.PerformanceUpdateInterval = UpdateInterval;
            userSettings.Settings.ShowPerformanceInSystray = ShowInSystray;
            userSettings.Settings.AlertOnHighPerformance = AlertOnHighUsage;
            userSettings.Settings.PerformanceAlertThreshold = AlertThreshold;
            userSettings.Save<SettingsModel>();
        }

        public void Dispose()
        {
            StopMonitoring();
            cpuCounter?.Dispose();
            ramCounter?.Dispose();
            gpuSearcher?.Dispose();
            diskSearcher?.Dispose();
            networkSearcher?.Dispose();
        }
    }

    public partial class ProcessInfo : ObservableObject
    {
        [ObservableProperty]
        private string name;

        [ObservableProperty]
        private int pid;

        [ObservableProperty]
        private double cpuUsage;

        [ObservableProperty]
        private long memoryUsage;

        [ObservableProperty]
        private TimeSpan cpuTime;
    }

    public partial class HardwareUsageHistory : ObservableObject
    {
        [ObservableProperty]
        private DateTime timestamp;

        [ObservableProperty]
        private double cpuUsage;

        [ObservableProperty]
        private double memoryUsage;

        [ObservableProperty]
        private double gpuUsage;

        [ObservableProperty]
        private double diskUsage;

        [ObservableProperty]
        private double networkUpload;

        [ObservableProperty]
        private double networkDownload;
    }
}