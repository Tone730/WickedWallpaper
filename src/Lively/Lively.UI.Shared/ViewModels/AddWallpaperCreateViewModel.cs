using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.WinUI.Collections;
using Lively.Common.Services;
using Lively.Models;
using Lively.Models.Enums;
using System.Collections.ObjectModel;

namespace Lively.UI.Shared.ViewModels
{
    public partial class AddWallpaperCreateViewModel : ObservableObject
    {
        private readonly IResourceService i18n;

        [ObservableProperty]
        private ObservableCollection<AddWallpaperCreateModel> wallpaperCategories = new();
        [ObservableProperty]
        private AdvancedCollectionView wallpaperCategoriesFiltered;
        [ObservableProperty]
        private AddWallpaperCreateModel selectedItem;

        public AddWallpaperCreateViewModel(IResourceService i18n)
        {
            this.i18n = i18n;

            WallpaperCategoriesFiltered = new AdvancedCollectionView(WallpaperCategories, true);

            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TextOpen/Content"),
                Description = i18n.GetString("TitleCreateWallpaperOpenItem/Description"),
                TypeSupported = WallpaperType.picture,
                CreateType = WallpaperCreateType.none,
                Icon = "ms-appx:///Assets/icons8-wallpaper-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleDepthWallpaperItem/Content"),
                Description =  i18n.GetString("DescriptionDepthWallpaperItem/Content"),
                CreateType = WallpaperCreateType.depthmap,
                TypeSupported = WallpaperType.picture,
                Icon = "ms-appx:///Assets/icons8-landscape-64.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleVideoTranscodeItem/Content"),
                Description = i18n.GetString("DescriptionVideoTranscodeItem/Content"),
                CreateType = WallpaperCreateType.videotranscode,
                TypeSupported = WallpaperType.video,
                Icon = "ms-appx:///Assets/icons8-video-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleColorCorrectionItem/Content"),
                Description = i18n.GetString("DescriptionColorCorrectionItem/Content"),
                CreateType = WallpaperCreateType.colorcorrection,
                TypeSupported = WallpaperType.picture | WallpaperType.video | WallpaperType.gif,
                Icon = "ms-appx:///Assets/icons8-color-palette-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleGradientGeneratorItem/Content"),
                Description = i18n.GetString("DescriptionGradientGeneratorItem/Content"),
                CreateType = WallpaperCreateType.gradientgen,
                TypeSupported = WallpaperType.picture,
                Icon = "ms-appx:///Assets/icons8-gradient-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitlePatternGeneratorItem/Content"),
                Description = i18n.GetString("DescriptionPatternGeneratorItem/Content"),
                CreateType = WallpaperCreateType.patterngen,
                TypeSupported = WallpaperType.picture,
                Icon = "ms-appx:///Assets/icons8-pattern-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleBatchImportItem/Content"),
                Description = i18n.GetString("DescriptionBatchImportItem/Content"),
                CreateType = WallpaperCreateType.batchimport,
                TypeSupported = WallpaperType.picture | WallpaperType.video | WallpaperType.gif,
                Icon = "ms-appx:///Assets/icons8-batch-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleBatchExportItem/Content"),
                Description = i18n.GetString("DescriptionBatchExportItem/Content"),
                CreateType = WallpaperCreateType.batchexport,
                TypeSupported = WallpaperType.picture | WallpaperType.video | WallpaperType.gif,
                Icon = "ms-appx:///Assets/icons8-export-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleAIUpscaleItem/Content"),
                Description = i18n.GetString("DescriptionAIUpscaleItem/Content"),
                CreateType = WallpaperCreateType.ai_upscale,
                TypeSupported = WallpaperType.picture,
                Icon = "ms-appx:///Assets/icons8-ai-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleAIDepthMapItem/Content"),
                Description = i18n.GetString("DescriptionAIDepthMapItem/Content"),
                CreateType = WallpaperCreateType.ai_depthmap,
                TypeSupported = WallpaperType.picture,
                Icon = "ms-appx:///Assets/icons8-depth-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleColorMapItem/Content"),
                Description = i18n.GetString("DescriptionColorMapItem/Content"),
                CreateType = WallpaperCreateType.colormap,
                TypeSupported = WallpaperType.picture | WallpaperType.video,
                Icon = "ms-appx:///Assets/icons8-colormap-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleVideoTrimItem/Content"),
                Description = i18n.GetString("DescriptionVideoTrimItem/Content"),
                CreateType = WallpaperCreateType.videotrim,
                TypeSupported = WallpaperType.video,
                Icon = "ms-appx:///Assets/icons8-trim-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleVideoLoopItem/Content"),
                Description = i18n.GetString("DescriptionVideoLoopItem/Content"),
                CreateType = WallpaperCreateType.videoloop,
                TypeSupported = WallpaperType.video,
                Icon = "ms-appx:///Assets/icons8-loop-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleTimeTagItem/Content"),
                Description = i18n.GetString("DescriptionTimeTagItem/Content"),
                CreateType = WallpaperCreateType.timetag,
                TypeSupported = WallpaperType.video,
                Icon = "ms-appx:///Assets/icons8-timetag-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleTaskbarCustomizationItem/Content"),
                Description = i18n.GetString("DescriptionTaskbarCustomizationItem/Content"),
                CreateType = WallpaperCreateType.taskbarcustom,
                TypeSupported = WallpaperType.picture | WallpaperType.video | WallpaperType.gif | WallpaperType.web,
                Icon = "ms-appx:///Assets/icons8-taskbar-96.png"
            });
            WallpaperCategories.Add(new AddWallpaperCreateModel()
            {
                Title = i18n.GetString("TitleFileSystem3DItem/Content"),
                Description = i18n.GetString("DescriptionFileSystem3DItem/Content"),
                CreateType = WallpaperCreateType.filesystem3d,
                TypeSupported = WallpaperType.picture | WallpaperType.video | WallpaperType.gif | WallpaperType.web,
                Icon = "ms-appx:///Assets/icons8-filesystem-96.png"
            });

            SelectedItem = WallpaperCategories.FirstOrDefault();
        }
    }
}
