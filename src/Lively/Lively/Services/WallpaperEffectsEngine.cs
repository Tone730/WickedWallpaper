using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Numerics;
using System.Runtime.Versioning;
using System.Threading.Tasks;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Lively.Models;
using Lively.Models.Enums;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows;

namespace Lively.Services
{
    [SupportedOSPlatform("windows")]
    public partial class WallpaperEffectsEngine : ObservableObject
    {
        private readonly IUserSettingsService userSettings;
        private readonly IDispatcherService dispatcher;
        private readonly IResourceService i18n;

        [ObservableProperty]
        private bool enableEffects = true;

        [ObservableProperty]
        private ObservableCollection<EffectLayer> effectLayers = new();

        [ObservableProperty]
        private bool autoApplyOnWallpaperChange = true;

        [ObservableProperty]
        private EffectQuality quality = EffectQuality.High;

        public ObservableCollection<EffectPreset> Presets { get; } = new()
        {
            new EffectPreset { Name = "Default", Description = "No effects", Effects = new List<EffectLayer>() },
            new EffectPreset { Name = "Cinematic", Description = "Cinematic color grading", Effects = new List<EffectLayer>
            {
                new EffectLayer { Type = EffectType.ColorGrading, Enabled = true, Intensity = 0.3, Parameters = new Dictionary<string, object> { { "LUT", "Cinematic.cube" }, { "Exposure", 0.1 }, { "Contrast", 1.1 } } },
                new EffectLayer { Type = EffectType.Vignette, Enabled = true, Intensity = 0.2, Parameters = new Dictionary<string, object> { { "Size", 0.5 }, { "Roundness", 0.8 } } },
                new EffectLayer { Type = EffectType.FilmGrain, Enabled = true, Intensity = 0.15, Parameters = new Dictionary<string, object> { { "Size", 1.0 }, { "Opacity", 0.3 } } }
            }},
            new EffectPreset { Name = "Vibrant", Description = "Saturated colors", Effects = new List<EffectLayer>
            {
                new EffectLayer { Type = EffectType.ColorGrading, Enabled = true, Intensity = 0.5, Parameters = new Dictionary<string, object> { { "Saturation", 1.5 }, { "Vibrance", 0.3 }, { "Temperature", 100 } } }
            }},
            new EffectPreset { Name = "Retro", Description = "Vintage film look", Effects = new List<EffectLayer>
            {
                new EffectLayer { Type = EffectType.ColorGrading, Enabled = true, Intensity = 0.6, Parameters = new Dictionary<string, object> { { "LUT", "Retro.cube" }, { "Contrast", 0.9 }, { "Saturation", 0.7 } } },
                new EffectLayer { Type = EffectType.FilmGrain, Enabled = true, Intensity = 0.25, Parameters = new Dictionary<string, object> { { "Size", 1.5 }, { "Opacity", 0.4 } } },
                new EffectLayer { Type = EffectType.Vignette, Enabled = true, Intensity = 0.3, Parameters = new Dictionary<string, object> { { "Size", 0.6 }, { "Roundness", 0.7 } } }
            }},
            new EffectPreset { Name = "Cyberpunk", Description = "Neon glow aesthetic", Effects = new List<EffectLayer>
            {
                new EffectLayer { Type = EffectType.ColorGrading, Enabled = true, Intensity = 0.7, Parameters = new Dictionary<string, object> { { "LUT", "Cyberpunk.cube" }, { "Contrast", 1.3 }, { "Saturation", 1.4 } } },
                new EffectLayer { Type = EffectType.Bloom, Enabled = true, Intensity = 0.4, Parameters = new Dictionary<string, object> { { "Threshold", 0.8 }, { "Intensity", 0.6 }, { "Radius", 10 } } },
                new EffectLayer { Type = EffectType.ChromaticAberration, Enabled = true, Intensity = 0.1, Parameters = new Dictionary<string, object> { { "Offset", 2 } } }
            }},
            new EffectPreset { Name = "Minimal", Description = "Clean and subtle", Effects = new List<EffectLayer>
            {
                new EffectLayer { Type = EffectType.ColorGrading, Enabled = true, Intensity = 0.1, Parameters = new Dictionary<string, object> { { "Exposure", 0.05 }, { "Contrast", 1.05 } } },
                new EffectLayer { Type = EffectType.Sharpness, Enabled = true, Intensity = 0.1, Parameters = new Dictionary<string, object> { { "Radius", 1 } } }
            }},
            new EffectPreset { Name = "Dreamy", Description = "Soft and ethereal", Effects = new List<EffectLayer>
            {
                new EffectLayer { Type = EffectType.Bloom, Enabled = true, Intensity = 0.3, Parameters = new Dictionary<string, object> { { "Threshold", 0.7 }, { "Intensity", 0.4 }, { "Radius", 15 } } },
                new EffectLayer { Type = EffectType.ColorGrading, Enabled = true, Intensity = 0.3, Parameters = new Dictionary<string, object> { { "Temperature", -200 }, { "Tint", 50 }, { "Exposure", 0.1 } } }
            }},
            new EffectPreset { Name = "Noir", Description = "High contrast black & white", Effects = new List<EffectLayer>
            {
                new EffectLayer { Type = EffectType.ColorGrading, Enabled = true, Intensity = 1.0, Parameters = new Dictionary<string, object> { { "Saturation", 0 }, { "Contrast", 1.5 }, { "Highlights", -30 }, { "Shadows", 30 } } },
                new EffectLayer { Type = EffectType.Vignette, Enabled = true, Intensity = 0.4, Parameters = new Dictionary<string, object> { { "Size", 0.7 }, { "Roundness", 0.9 } } }
            }}
        };

        public WallpaperEffectsEngine(
            IUserSettingsService userSettings,
            IDispatcherService dispatcher,
            IResourceService i18n)
        {
            this.userSettings = userSettings;
            this.dispatcher = dispatcher;
            this.i18n = i18n;

            LoadSettings();
        }

        private void LoadSettings()
        {
            // Load from settings
        }

        public void SaveSettings()
        {
            // Save to settings
        }

        [RelayCommand]
        private void AddEffect(EffectType type)
        {
            var layer = new EffectLayer
            {
                Type = type,
                Enabled = true,
                Intensity = GetDefaultIntensity(type),
                Parameters = GetDefaultParameters(type)
            };

            EffectLayers.Add(layer);
        }

        [RelayCommand]
        private void RemoveEffect(EffectLayer layer)
        {
            if (layer != null)
            {
                EffectLayers.Remove(layer);
            }
        }

        [RelayCommand]
        private void MoveEffectUp(EffectLayer layer)
        {
            var index = EffectLayers.IndexOf(layer);
            if (index > 0)
            {
                EffectLayers.Move(index, index - 1);
            }
        }

        [RelayCommand]
        private void MoveEffectDown(EffectLayer layer)
        {
            var index = EffectLayers.IndexOf(layer);
            if (index >= 0 && index < EffectLayers.Count - 1)
            {
                EffectLayers.Move(index, index + 1);
            }
        }

        [RelayCommand]
        private void ToggleEffect(EffectLayer layer)
        {
            if (layer != null)
            {
                layer.Enabled = !layer.Enabled;
            }
        }

        [RelayCommand]
        private void ApplyPreset(EffectPreset preset)
        {
            if (preset == null) return;

            EffectLayers.Clear();
            foreach (var effect in preset.Effects)
            {
                EffectLayers.Add(effect.Clone());
            }
        }

        [RelayCommand]
        private void SaveAsPreset(string name)
        {
            var preset = new EffectPreset
            {
                Name = name,
                Description = $"Custom preset created {DateTime.Now:yyyy-MM-dd}",
                Effects = EffectLayers.Select(e => e.Clone()).ToList()
            };

            Presets.Add(preset);
        }

        [RelayCommand]
        private void ClearAllEffects()
        {
            EffectLayers.Clear();
        }

        [RelayCommand]
        private void ResetToDefault()
        {
            EffectLayers.Clear();
            // Add default subtle effect
            EffectLayers.Add(new EffectLayer
            {
                Type = EffectType.ColorGrading,
                Enabled = true,
                Intensity = 0.1,
                Parameters = new Dictionary<string, object> { { "Exposure", 0.02 } }
            });
        }

        [RelayCommand]
        private async Task ApplyEffectsToWallpaperAsync(LibraryModel wallpaper)
        {
            if (!EnableEffects || EffectLayers.Count == 0)
                return;

            // Apply effects to wallpaper through the wallpaper player
            // This would integrate with the wallpaper player to apply shader effects
            await Task.CompletedTask;
        }

        [RelayCommand]
        private void ExportEffects(string path)
        {
            var data = new
            {
                Name = "Exported Effects",
                Version = "1.0",
                ExportDate = DateTime.Now,
                Quality = Quality.ToString(),
                Effects = EffectLayers.Select(e => new
                {
                    e.Type,
                    e.Enabled,
                    e.Intensity,
                    e.Parameters,
                    e.BlendMode
                }).ToList()
            };

            var json = System.Text.Json.JsonSerializer.Serialize(data, new System.Text.Json.JsonSerializerOptions { WriteIndented = true });
            System.IO.File.WriteAllText(path, json);
        }

        [RelayCommand]
        private void ImportEffects(string path)
        {
            if (!System.IO.File.Exists(path))
                return;

            var json = System.IO.File.ReadAllText(path);
            var data = System.Text.Json.JsonSerializer.Deserialize<dynamic>(path);

            EffectLayers.Clear();
            // Parse and add effects
        }

        private double GetDefaultIntensity(EffectType type)
        {
            return type switch
            {
                EffectType.ColorGrading => 0.5,
                EffectType.Bloom => 0.3,
                EffectType.Vignette => 0.2,
                EffectType.FilmGrain => 0.15,
                EffectType.ChromaticAberration => 0.1,
                EffectType.Bloom => 0.3,
                EffectType.Sharpen => 0.2,
                EffectType.Blur => 0.2,
                EffectType.NoiseReduction => 0.1,
                EffectType.ChromaticAberration => 0.1,
                EffectType.DepthOfField => 0.2,
                EffectType.MotionBlur => 0.15,
                EffectType.LensFlare => 0.1,
                EffectType.ColorCorrection => 0.4,
                EffectType.ToneMapping => 0.3,
                EffectType.HDR => 0.2,
                _ => 0.5
            };
        }

        private Dictionary<string, object> GetDefaultParameters(EffectType type)
        {
            return type switch
            {
                EffectType.ColorGrading => new Dictionary<string, object>
                {
                    { "Exposure", 0.0 },
                    { "Contrast", 1.0 },
                    { "Saturation", 1.0 },
                    { "Temperature", 6500 },
                    { "Tint", 0 },
                    { "Highlights", 0 },
                    { "Shadows", 0 },
                    { "Whites", 0 },
                    { "Blacks", 0 },
                    { "Clarity", 0 },
                    { "Vibrance", 0 }
                },
                EffectType.Bloom => new Dictionary<string, object>
                {
                    { "Threshold", 0.9 },
                    { "Intensity", 0.5 },
                    { "Radius", 10 },
                    { "Quality", 1 }
                },
                EffectType.Vignette => new Dictionary<string, object>
                {
                    { "Size", 0.5 },
                    { "Roundness", 0.5 },
                    { "Feather", 0.3 },
                    { "Color", Colors.Black }
                },
                EffectType.FilmGrain => new Dictionary<string, object>
                {
                    { "Size", 1.0 },
                    { "Opacity", 0.2 },
                    { "Color", true }
                },
                EffectType.Bloom => new Dictionary<string, object>
                {
                    { "Threshold", 0.9 },
                    { "Intensity", 0.5 },
                    { "Radius", 10 }
                },
                EffectType.ChromaticAberration => new Dictionary<string, object>
                {
                    { "Offset", 2 },
                    { "Quality", 1 }
                },
                EffectType.Sharpen => new Dictionary<string, object>
                {
                    { "Radius", 1 },
                    { "Amount", 1.0 }
                },
                EffectType.Blur => new Dictionary<string, object>
                {
                    { "Radius", 5 },
                    { "Quality", 1 }
                },
                _ => new Dictionary<string, object>()
            };
        }
    }

    public enum EffectType
    {
        ColorGrading,
        Bloom,
        Vignette,
        FilmGrain,
        ChromaticAberration,
        Sharpen,
        Blur,
        NoiseReduction,
        DepthOfField,
        MotionBlur,
        LensFlare,
        ColorCorrection,
        ToneMapping,
        HDR
    }

    public enum BlendMode
    {
        Normal,
        Multiply,
        Screen,
        Overlay,
        SoftLight,
        HardLight,
        ColorDodge,
        ColorBurn,
        Difference,
        Exclusion
    }

    public enum EffectQuality
    {
        Low,
        Medium,
        High,
        Ultra
    }

    public partial class EffectLayer : ObservableObject
    {
        [ObservableProperty]
        private EffectType type;

        [ObservableProperty]
        private bool enabled = true;

        [ObservableProperty]
        private double intensity = 0.5;

        [ObservableProperty]
        private Dictionary<string, object> parameters = new();

        [ObservableProperty]
        private BlendMode blendMode = BlendMode.Normal;

        [ObservableProperty]
        private int order = 0;

        public EffectLayer Clone()
        {
            return new EffectLayer
            {
                Type = Type,
                Enabled = Enabled,
                Intensity = Intensity,
                Parameters = new Dictionary<string, object>(Parameters),
                BlendMode = BlendMode,
                Order = Order
            };
        }
    }

    public class EffectPreset
    {
        public string Name { get; set; }
        public string Description { get; set; }
        public List<EffectLayer> Effects { get; set; } = new();
    }
}