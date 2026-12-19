using Lively.Common.Helpers.Shell;
using Lively.Common.Helpers.Storage;
using Lively.Models;
using Lively.Models.Enums;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Net;

namespace Lively.Common.Helpers.Files
{
    /// <summary>
    /// Turns a picture file the desktop wallpaper API cannot render into a small
    /// self-contained web wallpaper that the WebView2 player displays.
    /// </summary>
    public static class WrappedImageWallpaper
    {
        public const string ThumbnailFileName = "thumbnail.jpg";

        public static LivelyInfoModel Create(string imagePath, string destinationDirectory)
        {
            if (!File.Exists(imagePath))
                throw new FileNotFoundException("Picture not found", imagePath);

            Directory.CreateDirectory(destinationDirectory);

            var fileName = Path.GetFileName(imagePath);
            if (fileName.Equals(ThumbnailFileName, StringComparison.OrdinalIgnoreCase))
                fileName = "source-thumbnail" + Path.GetExtension(imagePath);
            var localImagePath = Path.Combine(destinationDirectory, fileName);
            if (!Path.GetFullPath(localImagePath).Equals(Path.GetFullPath(imagePath), StringComparison.OrdinalIgnoreCase))
                File.Copy(imagePath, localImagePath, true);

            WriteViewerFiles(fileName, destinationDirectory, preserveProperties: false);

            var thumbnail = TryCreateThumbnail(localImagePath, Path.Combine(destinationDirectory, ThumbnailFileName));

            var metadata = new LivelyInfoModel
            {
                Title = Path.GetFileNameWithoutExtension(imagePath),
                Desc = $"Picture wallpaper ({Path.GetExtension(imagePath).TrimStart('.').ToUpperInvariant()}). " +
                       "Use the on-wallpaper fit/zoom controls; optional ambient sound is off until you turn it on.",
                Author = Environment.UserName,
                Type = WallpaperType.web,
                FileName = "index.html",
                Thumbnail = thumbnail ? ThumbnailFileName : fileName,
                Preview = thumbnail ? ThumbnailFileName : fileName,
                IsAbsolutePath = false,
                Arguments = string.Empty,
                Contact = string.Empty,
                License = string.Empty,
                Tags = ["imported", "image-wrapper", Path.GetExtension(imagePath).TrimStart('.').ToLowerInvariant()],
                Version = 1,
                IsImported = true
            };

            JsonStorage<LivelyInfoModel>.StoreData(Path.Combine(destinationDirectory, "LivelyInfo.json"), metadata);
            return metadata;
        }

        public static bool UpgradeImportedImagePackage(LivelyInfoModel metadata, string folderPath)
        {
            try
            {
                if (metadata is null || !metadata.IsImported)
                    return false;

                var isNativePicture = metadata.Type == WallpaperType.picture;
                var isOldWrapper = metadata.Type == WallpaperType.web
                    && metadata.Tags != null
                    && metadata.Tags.Contains("imported")
                    && metadata.Tags.Exists(tag => tag == "image-wrapper" || FileTypes.IsWrappedImageFormat("." + tag));
                if (!isNativePicture && !isOldWrapper)
                    return false;

                string imagePath = null;
                if (isNativePicture)
                {
                    imagePath = metadata.IsAbsolutePath
                        ? metadata.FileName
                        : Path.Combine(folderPath, metadata.FileName ?? string.Empty);
                }
                else
                {
                    foreach (var candidate in Directory.GetFiles(folderPath, "*", SearchOption.TopDirectoryOnly))
                    {
                        if (Path.GetFileName(candidate).Equals(ThumbnailFileName, StringComparison.OrdinalIgnoreCase))
                            continue;
                        if (FileTypes.IsWrappedImageFormat(Path.GetExtension(candidate)))
                        {
                            imagePath = candidate;
                            break;
                        }
                    }
                }

                if (string.IsNullOrWhiteSpace(imagePath) || !File.Exists(imagePath))
                    return false;

                var scriptPath = Path.Combine(folderPath, "app.js");
                if (isOldWrapper && File.Exists(scriptPath)
                    && File.ReadAllText(scriptPath).IndexOf("Wicked imported-image-wrapper v8", StringComparison.Ordinal) >= 0)
                    return false;

                var imageFile = Path.GetFileName(imagePath);
                if (imageFile.Equals(ThumbnailFileName, StringComparison.OrdinalIgnoreCase))
                    imageFile = "source-thumbnail" + Path.GetExtension(imagePath);
                var localImagePath = Path.Combine(folderPath, imageFile);
                if (!Path.GetFullPath(localImagePath).Equals(Path.GetFullPath(imagePath), StringComparison.OrdinalIgnoreCase))
                    File.Copy(imagePath, localImagePath, true);

                WriteViewerFiles(imageFile, folderPath, preserveProperties: isOldWrapper);
                var thumbnailPath = Path.Combine(folderPath, ThumbnailFileName);
                var thumbnail = TryCreateThumbnail(localImagePath, thumbnailPath);

                metadata.Type = WallpaperType.web;
                metadata.FileName = "index.html";
                metadata.IsAbsolutePath = false;
                metadata.Thumbnail = thumbnail ? ThumbnailFileName : imageFile;
                metadata.Preview = thumbnail ? ThumbnailFileName : imageFile;
                if (string.IsNullOrWhiteSpace(metadata.Desc))
                    metadata.Desc = "Imported picture wallpaper with fit, zoom, and optional ambient-sound controls.";
                metadata.Tags ??= new List<string>();
                if (!metadata.Tags.Contains("imported")) metadata.Tags.Add("imported");
                if (!metadata.Tags.Contains("image-wrapper")) metadata.Tags.Add("image-wrapper");
                var extension = Path.GetExtension(imageFile).TrimStart('.').ToLowerInvariant();
                if (!metadata.Tags.Contains(extension)) metadata.Tags.Add(extension);

                JsonStorage<LivelyInfoModel>.StoreData(Path.Combine(folderPath, "LivelyInfo.json"), metadata);
                return true;
            }
            catch
            {
                return false;
            }
        }

        private static void WriteViewerFiles(string imageFile, string destinationDirectory, bool preserveProperties)
        {
            File.WriteAllText(Path.Combine(destinationDirectory, "index.html"), BuildHtml(imageFile));
            File.WriteAllText(Path.Combine(destinationDirectory, "app.js"), ViewerScript);

            var propertiesPath = Path.Combine(destinationDirectory, "LivelyProperties.json");
            JObject properties = JObject.Parse(ViewerProperties);
            if (preserveProperties && File.Exists(propertiesPath))
            {
                try
                {
                    var existing = JObject.Parse(File.ReadAllText(propertiesPath));
                    foreach (var property in properties.Properties())
                    {
                        if (property.Value is JObject defaults)
                        {
                            if (existing[property.Name] is JObject current)
                            {
                                var value = current["value"]?.DeepClone();
                                current.Merge(defaults, new JsonMergeSettings { MergeArrayHandling = MergeArrayHandling.Replace });
                                if (value != null) current["value"] = value;
                            }
                            else
                            {
                                existing[property.Name] = defaults.DeepClone();
                            }
                        }
                    }
                    properties = existing;
                }
                catch
                {
                }
            }
            File.WriteAllText(propertiesPath, properties.ToString(Formatting.Indented));
        }

        private static bool TryCreateThumbnail(string imagePath, string thumbnailPath)
        {
            try
            {
                using var source = ThumbnailUtil.GetThumbnail(imagePath, 640, 360, ThumbnailUtil.ThumbnailOptions.BiggerSizeOk);
                if (source is null)
                    return false;

                using var canvas = new Bitmap(640, 360);
                using (var g = Graphics.FromImage(canvas))
                {
                    g.Clear(Color.Black);
                    var scale = Math.Max(640d / source.Width, 360d / source.Height);
                    var w = (int)Math.Ceiling(source.Width * scale);
                    var h = (int)Math.Ceiling(source.Height * scale);
                    g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    g.DrawImage(source, (640 - w) / 2, (360 - h) / 2, w, h);
                }
                canvas.Save(thumbnailPath, ImageFormat.Jpeg);
                return true;
            }
            catch
            {
                return false;
            }
        }

        private static string BuildHtml(string imageFile)
        {
            var src = WebUtility.HtmlEncode(imageFile);
            var title = WebUtility.HtmlEncode(Path.GetFileNameWithoutExtension(imageFile));
            var html = """
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="dark">
  <title>{TITLE}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: #000; }
    body { user-select: none; -webkit-tap-highlight-color: transparent; }
    #backdrop {
      position: fixed; inset: -12%;
      background-position: center;
      background-size: cover;
      background-repeat: no-repeat;
      filter: blur(28px) brightness(.4);
      transform: scale(1.1);
      will-change: filter;
    }
    #stage { position: fixed; inset: 0; overflow: hidden; touch-action: none; }
    #photo {
      position: absolute;
      left: 0; top: 0;
      width: auto; height: auto;
      object-fit: none;
      transform-origin: 0 0;
      will-change: transform;
      display: block;
      touch-action: none;
    }
    #cropOverlay {
      position: absolute; pointer-events: none; display: none;
      border: 2px dashed #3b82f6; background: rgba(59,130,246,.1);
      box-shadow: 0 0 0 9999px rgba(0,0,0,.5);
    }
    #selectionBox {
      position: absolute; display: none; pointer-events: none; z-index: 20;
      border: 2px solid #3b82f6; background: rgba(59,130,246,.15);
    }
    #gridOverlay {
      position: absolute; inset: 0; pointer-events: none; display: none; z-index: 5;
      background-image: 
        linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px);
      background-size: 33.33% 33.33%;
    }
    #gridOverlay.thirds { background-size: 33.33% 33.33%; }
    #gridOverlay.quads { background-size: 25% 25%; }
    #gridOverlay.center { 
      background-image: 
        linear-gradient(rgba(255,255,255,.15) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,.15) 1px, transparent 1px);
      background-position: center center;
      background-size: 100% 1px, 1px 100%;
      background-repeat: no-repeat;
    }
    #focusMarker {
      position: absolute; display: none; pointer-events: none; z-index: 15;
      width: 24px; height: 24px; transform: translate(-50%, -50%);
      border: 2px solid #3b82f6; border-radius: 50%;
      box-shadow: 0 0 0 2px rgba(0,0,0,.5), 0 0 8px #3b82f6;
      animation: pulse 1s ease-in-out infinite;
    }
    @keyframes pulse { 0%,100% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 50% { opacity: .6; transform: translate(-50%, -50%) scale(1.2); } }
    .vignette {
      position: fixed; inset: 0; pointer-events: none;
      background: radial-gradient(120% 85% at 50% 50%, transparent 55%, rgba(0,0,0,.35) 100%);
    }
    #marquee {
      position: absolute; display: none; pointer-events: none; z-index: 10;
      border: 2px dashed #c8d7ff; background: rgba(200,215,255,.12);
      border-radius: 2px;
    }
    #controls {
      position: fixed; z-index: 100; top: calc(env(safe-area-inset-top, 0px) + 14px); right: 14px;
      width: 360px; max-height: calc(100vh - 28px);
      display: flex; flex-direction: column; gap: 8px; padding: 10px;
      border: 1px solid rgba(255,255,255,.16); border-radius: 14px;
      color: #f3f5fa; background: rgba(8,10,15,.92);
      box-shadow: 0 12px 40px rgba(0,0,0,.45); backdrop-filter: blur(20px);
      font: 13px/1.4 "Segoe UI", system-ui, sans-serif;
      opacity: 1; transform: translateY(0); pointer-events: auto;
      transition: opacity .2s ease, transform .2s ease, width .2s ease;
      overflow-y: auto;
    }
    body.controls-minimized #controls { width: 48px; overflow: hidden; }
    body.controls-collapsed #controls .panel-body { display: none; }
    body.controls-collapsed #controls .panel-header::after { transform: rotate(-90deg); }
    #controls *, #controls *::before, #controls *::after { box-sizing: border-box; }
    .panel { border: 1px solid rgba(255,255,255,.1); border-radius: 10px; background: rgba(255,255,255,.03); overflow: hidden; }
    .panel-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 10px 12px; cursor: pointer; user-select: none;
      background: rgba(255,255,255,.05); border-bottom: 1px solid rgba(255,255,255,.06);
    }
    .panel-header:hover { background: rgba(255,255,255,.08); }
    .panel-title { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 13px; }
    .panel-icon { font-size: 14px; opacity: .8; }
    .panel-toggle { width: 18px; height: 18px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: transform .2s ease; color: #c8d7ff; }
    .panel-body { padding: 8px; display: flex; flex-direction: column; gap: 8px; }
    .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .row.label-first > label { min-width: 95px; flex-shrink: 0; opacity: .8; font-size: 12px; }
    .row.grow > *:not(label) { flex: 1; min-width: 0; }
    label { white-space: nowrap; }
    input[type="range"] {
      flex: 1; height: 6px; border-radius: 3px; border: none; outline: none;
      background: rgba(255,255,255,.12); cursor: pointer; -webkit-appearance: none;
    }
    input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #c8d7ff; cursor: pointer; box-shadow: 0 2px 6px rgba(0,0,0,.3); transition: transform .1s, background .1s; }
    input[type="range"]::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: #c8d7ff; cursor: pointer; border: none; }
    input[type="number"] {
      width: 70px; height: 32px; padding: 0 8px; border: 1px solid rgba(255,255,255,.16); border-radius: 8px;
      background: rgba(255,255,255,.1); color: inherit; font: inherit; text-align: right;
    }
    input[type="number"]:focus { outline: 2px solid #c8d7ff; outline-offset: 2px; }
    .num-stepper { display: inline-flex; flex-direction: column; gap: 0; width: 24px; }
    .num-stepper button { height: 16px; width: 24px; border: none; background: rgba(255,255,255,.1); color: inherit; font-size: 10px; line-height: 1; cursor: pointer; border-radius: 0; }
    .num-stepper button:first-child { border-radius: 0 4px 0 0; }
    .num-stepper button:last-child { border-radius: 0 0 4px 0; }
    .num-stepper button:hover { background: rgba(255,255,255,.2); }
    select {
      flex: 1; min-width: 0; height: 32px; padding: 0 10px; border: 1px solid rgba(255,255,255,.16); border-radius: 8px;
      background: rgba(255,255,255,.1); color: inherit; font: inherit; cursor: pointer; -webkit-appearance: none;
    }
    select:focus { outline: 2px solid #c8d7ff; outline-offset: 2px; }
    button {
      min-height: 32px; border: 1px solid rgba(255,255,255,.16); border-radius: 8px;
      padding: 0 12px; color: inherit; background: rgba(255,255,255,.1);
      font: inherit; cursor: pointer; white-space: nowrap;
    }
    button:hover { background: rgba(255,255,255,.2); }
    button:focus-visible { outline: 2px solid #c8d7ff; outline-offset: 2px; }
    button.primary { background: linear-gradient(135deg, #3b82f6, #2563eb); border-color: #3b82f6; color: #fff; }
    button.primary:hover { background: linear-gradient(135deg, #2563eb, #1d4ed8); }
    button.danger { background: linear-gradient(135deg, #ef4444, #dc2626); border-color: #ef4444; color: #fff; }
    button.danger:hover { background: linear-gradient(135deg, #dc2626, #b91c1c); }
    button.icon-only { padding: 0; width: 32px; display: flex; align-items: center; justify-content: center; }
    .btn-group { display: inline-flex; gap: 4px; }
    .btn-group button { border-radius: 6px; }
    .btn-group button:first-child { border-radius: 6px 0 0 6px; }
    .btn-group button:last-child { border-radius: 0 6px 6px 0; }
    .btn-group button:only-child { border-radius: 6px; }
    .toggle { position: relative; width: 44px; height: 24px; flex-shrink: 0; }
    .toggle input { display: none; }
    .toggle .slider { position: absolute; inset: 0; background: rgba(255,255,255,.15); border-radius: 12px; transition: .2s; border: 1px solid rgba(255,255,255,.12); }
    .toggle .slider::before { content: ''; position: absolute; left: 2px; top: 50%; transform: translateY(-50%); width: 18px; height: 18px; background: #fff; border-radius: 50%; box-shadow: 0 2px 4px rgba(0,0,0,.2); transition: .2s; }
    .toggle input:checked + .slider { background: #3b82f6; border-color: #3b82f6; }
    .toggle input:checked + .slider::before { transform: translate(20px, -50%); }
    .value-display { min-width: 52px; text-align: right; font-variant-numeric: tabular-nums; opacity: .9; font-size: 12px; }
    .section-divider { height: 1px; background: rgba(255,255,255,.08); margin: 4px 0; }
    .preset-bar { display: flex; gap: 4px; flex-wrap: wrap; }
    .preset-btn { flex: 1; min-width: 0; padding: 6px 8px; font-size: 11px; background: rgba(255,255,255,.08); }
    .preset-btn:hover { background: rgba(255,255,255,.15); }
    .preset-btn.active { background: #3b82f6; color: #fff; }
    .anchor-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
    .anchor-btn { aspect-ratio: 1; border: 1px solid rgba(255,255,255,.16); border-radius: 6px; background: rgba(255,255,255,.08); display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: 14px; }
    .anchor-btn:hover { background: rgba(255,255,255,.15); }
    .anchor-btn.active { background: #3b82f6; border-color: #3b82f6; color: #fff; }
    .ratio-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; }
    .ratio-btn { padding: 6px 4px; font-size: 10px; border: 1px solid rgba(255,255,255,.16); border-radius: 6px; background: rgba(255,255,255,.08); cursor: pointer; }
    .ratio-btn:hover { background: rgba(255,255,255,.15); }
    .ratio-btn.active { background: #3b82f6; border-color: #3b82f6; color: #fff; }
    #dragHandle { cursor: move !important; touch-action: none; letter-spacing: -2px; padding: 0 10px !important; opacity: .7; }
    #minimizeBtn { width: 32px; font-size: 16px; }
    #collapseBtn { width: 32px; font-size: 14px; }
    #restoreControls {
      position: fixed; z-index: 101; display: none; align-items: center; justify-content: center;
      top: calc(env(safe-area-inset-top, 0px) + 14px); right: 14px;
      width: 44px; height: 44px; padding: 0; border-radius: 50%;
      color: #f3f5fa; background: rgba(8,10,15,.92); box-shadow: 0 8px 28px rgba(0,0,0,.35);
      border: 1px solid rgba(255,255,255,.16); cursor: pointer;
    }
    body.controls-minimized #restoreControls { display: flex; }
    #imageError {
      position: fixed; z-index: 50; top: calc(env(safe-area-inset-top, 0px) + 70px); left: 16px; right: 16px; display: none;
      margin: auto; width: max-content; max-width: calc(100vw - 32px); padding: 12px 16px;
      border-radius: 12px; color: #fff; background: rgba(180,0,0,.9);
      font: 14px/1.4 "Segoe UI", sans-serif;
    }
    body.image-load-error #imageError { display: block; }
    .info-badge {
      position: fixed; z-index: 50; bottom: 14px; left: 14px; display: none; pointer-events: none;
      padding: 6px 10px; border-radius: 6px; font-size: 11px; font-family: ui-monospace, monospace;
      color: #c8d7ff; background: rgba(8,10,15,.85); border: 1px solid rgba(255,255,255,.1);
      backdrop-filter: blur(10px);
    }
    body.show-info #infoBadge { display: block; }
    @media (max-width: 560px) {
      #controls { left: 10px; right: 10px; width: auto; top: calc(env(safe-area-inset-top, 0px) + 10px); max-width: none; }
      #restoreControls { top: calc(env(safe-area-inset-top, 0px) + 10px); right: 10px; }
      .row.label-first > label { min-width: 75px; }
      .anchor-grid { gap: 3px; }
      .ratio-grid { grid-template-columns: repeat(2, 1fr); }
    }
    @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
    @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: .5; } }
    .highlight { animation: pulse 1s ease-in-out 2; }
  </style>
</head>
<body>
  <div id="backdrop" aria-hidden="true"></div>
  <div id="stage">
    <img id="photo" src="{SRC}" alt="" decoding="async">
    <div id="cropOverlay" aria-hidden="true"></div>
    <div id="gridOverlay" aria-hidden="true"></div>
    <div id="focusMarker" aria-hidden="true"></div>
    <div id="selectionBox" aria-hidden="true"></div>
  </div>
  <div id="marquee" aria-hidden="true"></div>
  <div class="vignette" aria-hidden="true"></div>
  <div id="imageError" role="alert">This picture could not be decoded. Try re-importing the original file.</div>
  <div id="infoBadge" class="info-badge" aria-live="polite"></div>
  <div id="controls" role="toolbar" aria-label="Wallpaper controls">
    <button id="dragHandle" type="button" aria-label="Move controls" title="Drag to move">⋮⋮</button>
    <button id="collapseBtn" type="button" class="icon-only" aria-label="Collapse panels" title="Collapse/Expand">▼</button>
    <button id="minimizeBtn" type="button" class="icon-only" aria-label="Minimize controls" title="Minimize">—</button>

    <div class="panel">
      <div class="panel-header" data-panel="transform">
        <span class="panel-title"><span class="panel-icon">⤢</span>Transform</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="row label-first grow">
          <label>Zoom</label>
          <input type="range" id="scale" min="1" max="5000" step="1" value="100" aria-label="Zoom">
          <div class="row" style="gap:4px;">
            <input type="number" id="scaleNum" min="1" max="5000" step="1" value="100" aria-label="Zoom value">
            <div class="num-stepper"><button type="button" data-step="1" data-target="scaleNum">▲</button><button type="button" data-step="-1" data-target="scaleNum">▼</button></div>
          </div>
        </div>
        <div class="row">
          <label class="toggle" title="Lock aspect ratio"><input type="checkbox" id="lockAspect" checked><span class="slider"></span></label>
          <span style="flex:1;"></span>
          <button type="button" id="resetScale" class="icon-only" title="Reset scale" aria-label="Reset scale">⟲</button>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>Pan X</label>
          <input type="range" id="posX" min="-10000" max="10000" step="1" value="0" aria-label="Pan X">
          <div class="row" style="gap:4px;">
            <input type="number" id="posXNum" min="-10000" max="10000" step="1" value="0" aria-label="Pan X value">
            <div class="num-stepper"><button type="button" data-step="10" data-target="posXNum">▲</button><button type="button" data-step="-10" data-target="posXNum">▼</button></div>
          </div>
        </div>
        <div class="row label-first grow">
          <label>Pan Y</label>
          <input type="range" id="posY" min="-10000" max="10000" step="1" value="0" aria-label="Pan Y">
          <div class="row" style="gap:4px;">
            <input type="number" id="posYNum" min="-10000" max="10000" step="1" value="0" aria-label="Pan Y value">
            <div class="num-stepper"><button type="button" data-step="10" data-target="posYNum">▲</button><button type="button" data-step="-10" data-target="posYNum">▼</button></div>
          </div>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="resetPan" class="icon-only" title="Reset position" aria-label="Reset position">⌖</button>
          <span style="flex:1;"></span>
          <button type="button" id="resetAll" class="primary" title="Reset all transforms" aria-label="Reset all">⟲ Reset All</button>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>Rotation</label>
          <input type="range" id="rotation" min="0" max="360" step="1" value="0" aria-label="Rotation">
          <input type="number" id="rotationNum" min="0" max="360" step="1" value="0" style="width:60px;" aria-label="Rotation value">
        </div>
        <div class="row">
          <label></label>
          <div class="btn-group" style="flex:1; justify-content:center;">
            <button type="button" data-rotate="-90" title="Rotate -90°" aria-label="Rotate -90°">↶ −90°</button>
            <button type="button" id="resetRotation" title="Reset rotation" aria-label="Reset rotation">⟲</button>
            <button type="button" data-rotate="90" title="Rotate +90°" aria-label="Rotate +90°">+90° ↷</button>
          </div>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>Perspective X</label>
          <input type="range" id="perspX" min="-45" max="45" step="1" value="0" aria-label="Perspective X tilt">
          <span class="value-display" id="perspXVal">0°</span>
        </div>
        <div class="row label-first grow">
          <label>Perspective Y</label>
          <input type="range" id="perspY" min="-45" max="45" step="1" value="0" aria-label="Perspective Y tilt">
          <span class="value-display" id="perspYVal">0°</span>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="resetPerspective" class="icon-only" title="Reset perspective" aria-label="Reset perspective">⟲</button>
        </div>
        <div class="section-divider"></div>
        <div class="row">
          <label>Flip H</label>
          <label class="toggle" title="Flip horizontally"><input type="checkbox" id="flipH"><span class="slider"></span></label>
          <label style="margin-left:auto;">Flip V</label>
          <label class="toggle" title="Flip vertically"><input type="checkbox" id="flipV"><span class="slider"></span></label>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="fit">
        <span class="panel-title"><span class="panel-icon">□</span>Fit &amp; Sizing</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="row label-first grow">
          <label>Fit Mode</label>
          <select id="fitMode" aria-label="Fit mode">
            <option value="0">Cover (Crop to Fill)</option>
            <option value="1">Contain (Fit Entire Image)</option>
            <option value="2">Fill (Stretch)</option>
            <option value="3">Center (No Scale)</option>
            <option value="4">Tile (Repeat)</option>
            <option value="5">Fit Width</option>
            <option value="6">Fit Height</option>
            <option value="7">Smart Fit (Auto)</option>
            <option value="8">Crop to Aspect</option>
            <option value="9">Panoramic</option>
          </select>
        </div>
        <div class="row label-first grow">
          <label>Anchor</label>
          <div class="anchor-grid" id="anchorGrid" role="radiogroup" aria-label="Anchor point">
            <button type="button" class="anchor-btn" data-anchor="tl" title="Top-Left">↖</button>
            <button type="button" class="anchor-btn" data-anchor="tc" title="Top-Center">↑</button>
            <button type="button" class="anchor-btn" data-anchor="tr" title="Top-Right">↗</button>
            <button type="button" class="anchor-btn" data-anchor="ml" title="Middle-Left">←</button>
            <button type="button" class="anchor-btn active" data-anchor="cc" title="Center">●</button>
            <button type="button" class="anchor-btn" data-anchor="mr" title="Middle-Right">→</button>
            <button type="button" class="anchor-btn" data-anchor="bl" title="Bottom-Left">↙</button>
            <button type="button" class="anchor-btn" data-anchor="bc" title="Bottom-Center">↓</button>
            <button type="button" class="anchor-btn" data-anchor="br" title="Bottom-Right">↘</button>
          </div>
        </div>
        <div class="row">
          <label></label>
          <span style="flex:1;"></span>
          <button type="button" id="fitScreen" class="primary" title="Fit entire image to screen (Contain)" aria-label="Fit to Screen">⛶ Fit to Screen</button>
          <button type="button" id="fillScreen" title="Fill screen (Cover)" aria-label="Fill Screen">⛶ Fill Screen</button>
          <button type="button" id="actualSize" title="Actual size (1:1)" aria-label="Actual Size">1:1</button>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>Aspect Ratio</label>
          <div class="ratio-grid" id="ratioGrid" role="radiogroup" aria-label="Aspect ratio">
            <button type="button" class="ratio-btn" data-ratio="auto" title="Auto (image native)">Auto</button>
            <button type="button" class="ratio-btn" data-ratio="1.7777777777777777" title="16:9">16:9</button>
            <button type="button" class="ratio-btn" data-ratio="1.3333333333333333" title="4:3">4:3</button>
            <button type="button" class="ratio-btn" data-ratio="2.3333333333333335" title="21:9">21:9</button>
            <button type="button" class="ratio-btn" data-ratio="1" title="1:1 Square">1:1</button>
            <button type="button" class="ratio-btn" data-ratio="1.6" title="16:10">16:10</button>
            <button type="button" class="ratio-btn" data-ratio="1.25" title="5:4">5:4</button>
            <button type="button" class="ratio-btn" data-ratio="2.0" title="2:1">2:1</button>
            <button type="button" class="ratio-btn" data-ratio="0.75" title="3:4">3:4</button>
            <button type="button" class="ratio-btn" data-ratio="0.5625" title="9:16">9:16</button>
            <button type="button" class="ratio-btn" data-ratio="custom" title="Custom ratio">Custom</button>
          </div>
        </div>
        <div class="row label-first grow" id="customRatioRow" style="display:none;">
          <label>Custom W:H</label>
          <div class="row" style="gap:4px;">
            <input type="number" id="customRatioW" min="1" max="100" step="1" value="16" style="width:50px;" aria-label="Ratio width">
            <span>:</span>
            <input type="number" id="customRatioH" min="1" max="100" step="1" value="9" style="width:50px;" aria-label="Ratio height">
          </div>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>Min Zoom</label>
          <input type="range" id="minZoom" min="1" max="100" step="1" value="1" aria-label="Minimum zoom %">
          <span class="value-display" id="minZoomVal">1%</span>
        </div>
        <div class="row label-first grow">
          <label>Max Zoom</label>
          <input type="range" id="maxZoom" min="100" max="5000" step="1" value="5000" aria-label="Maximum zoom %">
          <span class="value-display" id="maxZoomVal">5000%</span>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="resetZoomLimits" title="Reset zoom limits" aria-label="Reset zoom limits">⟲ Reset Limits</button>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>Transition</label>
          <input type="range" id="transitionDur" min="0" max="1000" step="25" value="150" aria-label="Transition duration ms">
          <span class="value-display" id="transitionDurVal">150ms</span>
        </div>
        <div class="row label-first grow">
          <label>Easing</label>
          <select id="transitionEase" aria-label="Transition easing">
            <option value="ease-out">Ease Out</option>
            <option value="ease">Ease</option>
            <option value="ease-in-out">Ease In-Out</option>
            <option value="linear">Linear</option>
            <option value="cubic-bezier(0.34,1.56,0.64,1)">Spring</option>
          </select>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="crop">
        <span class="panel-title"><span class="panel-icon">✂</span>Crop &amp; ROI</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="row">
          <label></label>
          <button type="button" id="enableCrop" class="primary" title="Enable crop mode - drag on image to select area" aria-label="Enable crop mode">✂ Enable Crop Mode</button>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="applyCrop" title="Apply crop - zoom to selected area" aria-label="Apply crop" style="display:none;">✓ Apply Crop</button>
          <button type="button" id="cancelCrop" class="danger" title="Cancel crop mode" aria-label="Cancel crop" style="display:none;">✕ Cancel</button>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>Crop X</label>
          <input type="range" id="cropX" min="0" max="100" step="1" value="0" aria-label="Crop X %">
          <span class="value-display" id="cropXVal">0%</span>
        </div>
        <div class="row label-first grow">
          <label>Crop Y</label>
          <input type="range" id="cropY" min="0" max="100" step="1" value="0" aria-label="Crop Y %">
          <span class="value-display" id="cropYVal">0%</span>
        </div>
        <div class="row label-first grow">
          <label>Crop W</label>
          <input type="range" id="cropW" min="1" max="100" step="1" value="100" aria-label="Crop width %">
          <span class="value-display" id="cropWVal">100%</span>
        </div>
        <div class="row label-first grow">
          <label>Crop H</label>
          <input type="range" id="cropH" min="1" max="100" step="1" value="100" aria-label="Crop height %">
          <span class="value-display" id="cropHVal">100%</span>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="resetCrop" title="Reset crop to full image" aria-label="Reset crop">⟲ Reset Crop</button>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>Crop Anchor</label>
          <div class="anchor-grid" id="cropAnchorGrid" role="radiogroup" aria-label="Crop anchor">
            <button type="button" class="anchor-btn" data-anchor="tl" title="Top-Left">↖</button>
            <button type="button" class="anchor-btn" data-anchor="tc" title="Top-Center">↑</button>
            <button type="button" class="anchor-btn" data-anchor="tr" title="Top-Right">↗</button>
            <button type="button" class="anchor-btn" data-anchor="ml" title="Middle-Left">←</button>
            <button type="button" class="anchor-btn active" data-anchor="cc" title="Center">●</button>
            <button type="button" class="anchor-btn" data-anchor="mr" title="Middle-Right">→</button>
            <button type="button" class="anchor-btn" data-anchor="bl" title="Bottom-Left">↙</button>
            <button type="button" class="anchor-btn" data-anchor="bc" title="Bottom-Center">↓</button>
            <button type="button" class="anchor-btn" data-anchor="br" title="Bottom-Right">↘</button>
          </div>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="effects">
        <span class="panel-title"><span class="panel-icon">✨</span>Effects</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="row label-first grow">
          <label>Brightness</label>
          <input type="range" id="brightness" min="10" max="200" step="1" value="100" aria-label="Brightness">
          <span class="value-display" id="brightnessVal">100%</span>
        </div>
        <div class="row label-first grow">
          <label>Contrast</label>
          <input type="range" id="contrast" min="0" max="200" step="1" value="100" aria-label="Contrast">
          <span class="value-display" id="contrastVal">100%</span>
        </div>
        <div class="row label-first grow">
          <label>Saturation</label>
          <input type="range" id="saturation" min="0" max="200" step="1" value="100" aria-label="Saturation">
          <span class="value-display" id="saturationVal">100%</span>
        </div>
        <div class="row label-first grow">
          <label>Hue Rotate</label>
          <input type="range" id="hueRotate" min="0" max="360" step="1" value="0" aria-label="Hue rotation">
          <span class="value-display" id="hueRotateVal">0°</span>
        </div>
        <div class="row label-first grow">
          <label>Blur</label>
          <input type="range" id="blur" min="0" max="100" step="1" value="28" aria-label="Backdrop blur">
          <span class="value-display" id="blurVal">28px</span>
        </div>
        <div class="row label-first grow">
          <label>Opacity</label>
          <input type="range" id="opacity" min="0" max="100" step="1" value="100" aria-label="Image opacity">
          <span class="value-display" id="opacityVal">100%</span>
        </div>
        <div class="row label-first grow">
          <label>Sepia</label>
          <input type="range" id="sepia" min="0" max="100" step="1" value="0" aria-label="Sepia">
          <span class="value-display" id="sepiaVal">0%</span>
        </div>
        <div class="row label-first grow">
          <label>Grayscale</label>
          <input type="range" id="grayscale" min="0" max="100" step="1" value="0" aria-label="Grayscale">
          <span class="value-display" id="grayscaleVal">0%</span>
        </div>
        <div class="row label-first grow">
          <label>Invert</label>
          <input type="range" id="invert" min="0" max="100" step="1" value="0" aria-label="Invert">
          <span class="value-display" id="invertVal">0%</span>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="resetEffects" title="Reset effects" aria-label="Reset effects">⟲ Reset Effects</button>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="motion">
        <span class="panel-title"><span class="panel-icon">⟳</span>Motion &amp; Parallax</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="row label-first grow">
          <label>Ken Burns</label>
          <input type="range" id="motion" min="0" max="100" step="1" value="0" aria-label="Ken Burns intensity">
          <span class="value-display" id="motionVal">0%</span>
        </div>
        <div class="row label-first grow">
          <label>Speed</label>
          <input type="range" id="motionSpeed" min="10" max="300" step="1" value="100" aria-label="Motion speed">
          <span class="value-display" id="motionSpeedVal">100%</span>
        </div>
        <div class="row label-first grow">
          <label>Zoom Range</label>
          <input type="range" id="motionZoom" min="100" max="200" step="1" value="110" aria-label="Motion zoom range">
          <span class="value-display" id="motionZoomVal">110%</span>
        </div>
        <div class="row label-first grow">
          <label>Parallax Depth</label>
          <input type="range" id="parallaxDepth" min="0" max="100" step="1" value="0" aria-label="Parallax depth">
          <span class="value-display" id="parallaxDepthVal">0%</span>
        </div>
        <div class="row label-first grow">
          <label>Parallax Smooth</label>
          <input type="range" id="parallaxSmooth" min="0" max="100" step="1" value="50" aria-label="Parallax smoothing">
          <span class="value-display" id="parallaxSmoothVal">50%</span>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="resetMotion" title="Reset motion" aria-label="Reset motion">⟲ Reset Motion</button>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="sound">
        <span class="panel-title"><span class="panel-icon">♪</span>Sound</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="row label-first grow">
          <label>Soundscape</label>
          <select id="soundMode" aria-label="Ambient soundscape">
            <option value="0">Off</option>
            <option value="1">Rain</option>
            <option value="2">Wind</option>
            <option value="3">Thunder</option>
            <option value="4">Fire</option>
            <option value="5">Ocean</option>
            <option value="6">Forest</option>
            <option value="7">Cafe</option>
            <option value="8">White Noise</option>
            <option value="9">Pink Noise</option>
            <option value="10">Brown Noise</option>
          </select>
        </div>
        <div class="row label-first grow">
          <label>Volume</label>
          <input type="range" id="volume" min="0" max="100" step="1" value="30" aria-label="Volume">
          <span class="value-display" id="volumeVal">30%</span>
        </div>
        <div class="row">
          <button type="button" id="soundToggle" class="primary" aria-pressed="false">Play Sound</button>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="overlays">
        <span class="panel-title"><span class="panel-icon">⊞</span>Overlays &amp; Guides</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="row label-first grow">
          <label>Grid Overlay</label>
          <select id="gridOverlay" aria-label="Grid overlay type">
            <option value="0">Off</option>
            <option value="1">Rule of Thirds</option>
            <option value="2">Quadrants</option>
            <option value="3">Center Cross</option>
            <option value="4">Golden Ratio</option>
          </select>
        </div>
        <div class="row">
          <label>Show Info</label>
          <label class="toggle" title="Show zoom/position info badge"><input type="checkbox" id="showInfo"><span class="slider"></span></label>
        </div>
        <div class="row">
          <label>Focus Marker</label>
          <label class="toggle" title="Show zoom focus point marker"><input type="checkbox" id="showFocusMarker"><span class="slider"></span></label>
        </div>
        <div class="row label-first grow">
          <label>Grid Opacity</label>
          <input type="range" id="gridOpacity" min="0" max="100" step="1" value="30" aria-label="Grid opacity">
          <span class="value-display" id="gridOpacityVal">30%</span>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="advanced">
        <span class="panel-title"><span class="panel-icon">⚙</span>Advanced</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="row">
          <label>Pixel Perfect</label>
          <label class="toggle" title="Snap to pixel boundaries (1:1 mapping at 100%)"><input type="checkbox" id="pixelPerfect"><span class="slider"></span></label>
        </div>
        <div class="row">
          <label>Snap to Edges</label>
          <label class="toggle" title="Magnetic snap to screen edges when dragging"><input type="checkbox" id="snapEdges" checked><span class="slider"></span></label>
        </div>
        <div class="row">
          <label>Snap to Center</label>
          <label class="toggle" title="Magnetic snap to screen center when dragging"><input type="checkbox" id="snapCenter" checked><span class="slider"></span></label>
        </div>
        <div class="row">
          <label>Auto-Fit on Resize</label>
          <label class="toggle" title="Automatically refit when screen size changes"><input type="checkbox" id="autoFitResize" checked><span class="slider"></span></label>
        </div>
        <div class="row">
          <label>Invert Wheel</label>
          <label class="toggle" title="Invert scroll wheel zoom direction"><input type="checkbox" id="invertWheel"><span class="slider"></span></label>
        </div>
        <div class="row label-first grow">
          <label>Wheel Step</label>
          <input type="range" id="wheelStep" min="1" max="20" step="1" value="10" aria-label="Wheel zoom step %">
          <span class="value-display" id="wheelStepVal">10%</span>
        </div>
        <div class="row label-first grow">
          <label>Fine Step (Shift)</label>
          <input type="range" id="fineStep" min="1" max="10" step="1" value="2" aria-label="Fine zoom step %">
          <span class="value-display" id="fineStepVal">2%</span>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>Touch Sensitivity</label>
          <input type="range" id="touchSensitivity" min="10" max="200" step="5" value="100" aria-label="Touch pinch sensitivity">
          <span class="value-display" id="touchSensitivityVal">100%</span>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="exportView" title="Export current view as image" aria-label="Export view">📥 Export View</button>
          <button type="button" id="copySettings" title="Copy settings to clipboard" aria-label="Copy settings">📋 Copy Settings</button>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="presets">
        <span class="panel-title"><span class="panel-icon">★</span>Presets</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="preset-bar" id="presetBar" role="group" aria-label="Zoom presets">
          <button type="button" class="preset-btn" data-preset="fit">Fit</button>
          <button type="button" class="preset-btn" data-preset="fill">Fill</button>
          <button type="button" class="preset-btn" data-preset="100">100%</button>
          <button type="button" class="preset-btn" data-preset="200">200%</button>
          <button type="button" class="preset-btn" data-preset="custom">Save</button>
        </div>
        <div class="row" style="margin-top:4px;">
          <label></label>
          <button type="button" id="savePreset" title="Save current as custom preset" aria-label="Save preset">★ Save Current</button>
          <button type="button" id="deletePreset" class="danger" title="Delete custom preset" aria-label="Delete preset">🗑 Delete</button>
        </div>
        <div class="section-divider"></div>
        <div class="row label-first grow">
          <label>History</label>
          <div class="row" style="gap:4px; flex:1;">
            <button type="button" id="undoBtn" class="icon-only" title="Undo (Ctrl+Z)" aria-label="Undo" disabled>↶</button>
            <button type="button" id="redoBtn" class="icon-only" title="Redo (Ctrl+Y)" aria-label="Redo" disabled>↷</button>
            <span class="value-display" id="historyInfo">0 / 0</span>
          </div>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="shortcuts">
        <span class="panel-title"><span class="panel-icon">⌨</span>Shortcuts</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body" style="font-size:11px; opacity:.7; line-height:1.8;">
        <div>Double-click: Reset view</div>
        <div>Drag image: Pan</div>
        <div>Wheel: Zoom at cursor</div>
        <div>Shift+Wheel: Fine zoom (2%)</div>
        <div>Ctrl+Wheel: Pan horizontal</div>
        <div>Alt+Wheel: Pan vertical</div>
        <div>R: Reset all</div>
        <div>F: Cycle fit modes</div>
        <div>Space: Play/Pause sound</div>
        <div>M: Minimize/Expand</div>
        <div>C: Collapse/Expand panels</div>
        <div>G: Toggle grid overlay</div>
        <div>I: Toggle info badge</div>
        <div>0: Actual size (1:1)</div>
        <div>+/-: Zoom in/out</div>
        <div>Shift+Plus/Minus: Fine zoom</div>
        <div>Arrows: Pan (10px)</div>
        <div>Shift+Arrows: Pan (1px)</div>
        <div>Z: Toggle crop mode</div>
        <div>X: Apply crop</div>
        <div>Ctrl+Z: Undo</div>
        <div>Ctrl+Y: Redo</div>
        <div>E: Export view</div>
      </div>
    </div>
  </div>
  <button id="restoreControls" type="button" aria-label="Show wallpaper controls" title="Show controls">☰</button>
  <script src="app.js"></script>
</body>
</html>
""";

            return html.Replace("{TITLE}", title).Replace("{SRC}", src);
        }

        private const string ViewerProperties = """
{
  "transform": {
    "text": "Transform",
    "type": "group",
    "children": {
      "scale": { "text": "Zoom", "type": "slider", "value": 100, "min": 1, "max": 5000, "step": 1 },
      "lockAspect": { "text": "Lock aspect", "type": "checkbox", "value": true },
      "posX": { "text": "Pan X", "type": "slider", "value": 0, "min": -10000, "max": 10000, "step": 1 },
      "posY": { "text": "Pan Y", "type": "slider", "value": 0, "min": -10000, "max": 10000, "step": 1 },
      "rotation": { "text": "Rotation", "type": "slider", "value": 0, "min": 0, "max": 360, "step": 1 },
      "perspX": { "text": "Perspective X", "type": "slider", "value": 0, "min": -45, "max": 45, "step": 1 },
      "perspY": { "text": "Perspective Y", "type": "slider", "value": 0, "min": -45, "max": 45, "step": 1 },
      "flipH": { "text": "Flip H", "type": "checkbox", "value": false },
      "flipV": { "text": "Flip V", "type": "checkbox", "value": false }
    }
  },
  "fit": {
    "text": "Fit & Sizing",
    "type": "group",
    "children": {
      "fitMode": {
        "text": "Fit mode",
        "type": "dropdown",
        "value": 0,
        "items": ["Cover", "Contain", "Fill", "Center", "Tile", "Fit Width", "Fit Height", "Smart Fit", "Crop to Aspect", "Panoramic"]
      },
      "anchor": {
        "text": "Anchor",
        "type": "dropdown",
        "value": 4,
        "items": ["Top-Left", "Top-Center", "Top-Right", "Middle-Left", "Center", "Middle-Right", "Bottom-Left", "Bottom-Center", "Bottom-Right"]
      },
      "aspectRatio": { "text": "Aspect Ratio", "type": "dropdown", "value": "auto", "items": ["auto","1.7777777777777777","1.3333333333333333","2.3333333333333335","1","1.6","1.25","2.0","0.75","0.5625","custom"] },
      "customRatioW": { "text": "Custom W", "type": "slider", "value": 16, "min": 1, "max": 100, "step": 1 },
      "customRatioH": { "text": "Custom H", "type": "slider", "value": 9, "min": 1, "max": 100, "step": 1 },
      "minZoom": { "text": "Min Zoom", "type": "slider", "value": 1, "min": 1, "max": 100, "step": 1 },
      "maxZoom": { "text": "Max Zoom", "type": "slider", "value": 5000, "min": 100, "max": 5000, "step": 1 },
      "transitionDur": { "text": "Transition", "type": "slider", "value": 150, "min": 0, "max": 1000, "step": 25 },
      "transitionEase": { "text": "Easing", "type": "dropdown", "value": "ease-out", "items": ["ease-out","ease","ease-in-out","linear","cubic-bezier(0.34,1.56,0.64,1)"] }
    }
  },
  "crop": {
    "text": "Crop & ROI",
    "type": "group",
    "children": {
      "enabled": { "text": "Enabled", "type": "checkbox", "value": false },
      "cropX": { "text": "Crop X", "type": "slider", "value": 0, "min": 0, "max": 100, "step": 1 },
      "cropY": { "text": "Crop Y", "type": "slider", "value": 0, "min": 0, "max": 100, "step": 1 },
      "cropW": { "text": "Crop W", "type": "slider", "value": 100, "min": 1, "max": 100, "step": 1 },
      "cropH": { "text": "Crop H", "type": "slider", "value": 100, "min": 1, "max": 100, "step": 1 },
      "anchor": {
        "text": "Anchor",
        "type": "dropdown",
        "value": 4,
        "items": ["Top-Left", "Top-Center", "Top-Right", "Middle-Left", "Center", "Middle-Right", "Bottom-Left", "Bottom-Center", "Bottom-Right"]
      }
    }
  },
  "effects": {
    "text": "Effects",
    "type": "group",
    "children": {
      "brightness": { "text": "Brightness", "type": "slider", "value": 100, "min": 10, "max": 200, "step": 1 },
      "contrast": { "text": "Contrast", "type": "slider", "value": 100, "min": 0, "max": 200, "step": 1 },
      "saturation": { "text": "Saturation", "type": "slider", "value": 100, "min": 0, "max": 200, "step": 1 },
      "hueRotate": { "text": "Hue Rotate", "type": "slider", "value": 0, "min": 0, "max": 360, "step": 1 },
      "blur": { "text": "Backdrop blur", "type": "slider", "value": 28, "min": 0, "max": 100, "step": 1 },
      "opacity": { "text": "Opacity", "type": "slider", "value": 100, "min": 0, "max": 100, "step": 1 },
      "sepia": { "text": "Sepia", "type": "slider", "value": 0, "min": 0, "max": 100, "step": 1 },
      "grayscale": { "text": "Grayscale", "type": "slider", "value": 0, "min": 0, "max": 100, "step": 1 },
      "invert": { "text": "Invert", "type": "slider", "value": 0, "min": 0, "max": 100, "step": 1 }
    }
  },
  "motion": {
    "text": "Motion & Parallax",
    "type": "group",
    "children": {
      "motion": { "text": "Ken Burns", "type": "slider", "value": 0, "min": 0, "max": 100, "step": 1 },
      "motionSpeed": { "text": "Speed", "type": "slider", "value": 100, "min": 10, "max": 300, "step": 1 },
      "motionZoom": { "text": "Zoom Range", "type": "slider", "value": 110, "min": 100, "max": 200, "step": 1 },
      "parallaxDepth": { "text": "Parallax Depth", "type": "slider", "value": 0, "min": 0, "max": 100, "step": 1 },
      "parallaxSmooth": { "text": "Parallax Smooth", "type": "slider", "value": 50, "min": 0, "max": 100, "step": 1 }
    }
  },
  "sound": {
    "text": "Sound",
    "type": "group",
    "children": {
      "soundscape": {
        "text": "Soundscape",
        "type": "dropdown",
        "value": 0,
        "items": ["Off", "Rain", "Wind", "Thunder", "Fire", "Ocean", "Forest", "Cafe", "White Noise", "Pink Noise", "Brown Noise"]
      },
      "volume": { "text": "Volume", "type": "slider", "value": 30, "min": 0, "max": 100, "step": 1 }
    }
  },
  "overlays": {
    "text": "Overlays & Guides",
    "type": "group",
    "children": {
      "gridOverlay": {
        "text": "Grid Overlay",
        "type": "dropdown",
        "value": 0,
        "items": ["Off", "Rule of Thirds", "Quadrants", "Center Cross", "Golden Ratio"]
      },
      "showInfo": { "text": "Show Info", "type": "checkbox", "value": false },
      "showFocusMarker": { "text": "Focus Marker", "type": "checkbox", "value": false },
      "gridOpacity": { "text": "Grid Opacity", "type": "slider", "value": 30, "min": 0, "max": 100, "step": 1 }
    }
  },
  "advanced": {
    "text": "Advanced",
    "type": "group",
    "children": {
      "pixelPerfect": { "text": "Pixel Perfect", "type": "checkbox", "value": false },
      "snapEdges": { "text": "Snap to Edges", "type": "checkbox", "value": true },
      "snapCenter": { "text": "Snap to Center", "type": "checkbox", "value": true },
      "autoFitResize": { "text": "Auto-Fit on Resize", "type": "checkbox", "value": true },
      "invertWheel": { "text": "Invert Wheel", "type": "checkbox", "value": false },
      "wheelStep": { "text": "Wheel Step", "type": "slider", "value": 10, "min": 1, "max": 20, "step": 1 },
      "fineStep": { "text": "Fine Step", "type": "slider", "value": 2, "min": 1, "max": 10, "step": 1 },
      "touchSensitivity": { "text": "Touch Sensitivity", "type": "slider", "value": 100, "min": 10, "max": 200, "step": 5 }
    }
  },
  "presets": {
    "text": "Presets",
    "type": "group",
    "children": {
      "customPreset": { "text": "Custom", "type": "json", "value": "{}" }
    }
  }
}
""";

        private const string ViewerScript = """
/* Wicked imported-image-wrapper v10 - Professional sizing suite */
(function () {
  'use strict';
  var img = document.getElementById('photo');
  var backdrop = document.getElementById('backdrop');
  var controls = document.getElementById('controls');
  var dragHandle = document.getElementById('dragHandle');
  var minimizeBtn = document.getElementById('minimizeBtn');
  var collapseBtn = document.getElementById('collapseBtn');
  var restoreControls = document.getElementById('restoreControls');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fits = ['cover', 'contain', 'fill', 'center', 'tile', 'fit-width', 'fit-height', 'smart', 'crop', 'panoramic'];
  var anchors = ['tl','tc','tr','ml','cc','mr','bl','bc','br'];
  var soundNames = ['Off', 'Rain', 'Wind', 'Thunder', 'Fire', 'Ocean', 'Forest', 'Cafe', 'White Noise', 'Pink Noise', 'Brown Noise'];
  
  // Settings
  var settings = {
    fitMode: 0, anchor: 4,
    scale: 100, lockAspect: true,
    posX: 0, posY: 0,
    rotation: 0, perspX: 0, perspY: 0, flipH: false, flipV: false,
    aspectRatio: 'auto', customRatioW: 16, customRatioH: 9,
    cropEnabled: false, cropX: 0, cropY: 0, cropW: 100, cropH: 100, cropAnchor: 4,
    brightness: 100, contrast: 100, saturation: 100, hueRotate: 0, blur: 28, opacity: 100, sepia: 0, grayscale: 0, invert: 0,
    motion: 0, motionSpeed: 100, motionZoom: 110, parallaxDepth: 0, parallaxSmooth: 50,
    soundscape: 0, volume: 30,
    gridOverlay: 0, showInfo: false, showFocusMarker: false, gridOpacity: 30,
    pixelPerfect: false, snapEdges: true, snapCenter: true, autoFitResize: true, invertWheel: false,
    wheelStep: 10, fineStep: 2, touchSensitivity: 100,
    transitionDur: 150, transitionEase: 'ease-out',
    minZoom: 1, maxZoom: 5000,
    customPreset: '{}'
  };
  
  // Internal state
  var start = performance.now();
  var hideTimer = 0;
  var audioContext = null, masterGain = null, whiteNoise = null, brownNoise = null, audioNodes = [];
  var thunderTimer = 0, crackleTimer = 0, audioOn = false;
  var dragging = false, dragPointerId = null, dragStart = null;
  var collapsed = false;
  var layoutKey = 'wicked.image.controls.' + (window.location ? window.location.pathname : 'default');
  
  // Image state
  var viewKey = 'wicked.image.view.' + (window.location ? window.location.pathname : 'default');
  var naturalW = 0, naturalH = 0;
  var dispW = 0, dispH = 0;
  var cropW = 0, cropH = 0;
  var saveViewTimer = 0;
  var imgDragging = false, imgDragPointerId = null, imgDragStart = null;
  var panStartX = 0, panStartY = 0;
  var cropMode = false, cropStart = null, cropSelecting = false;
  var touchPoints = {};
  var lastTouchDist = 0, lastTouchCenter = null;
  var parallaxTargetX = 0, parallaxTargetY = 0, parallaxCurrentX = 0, parallaxCurrentY = 0;
  var motionPhase = 0, motionAnimId = 0;
  var transitionTimer = 0, transitioning = false;
  var transitionStart = {}, transitionEnd = {}, transitionStartTime = 0;
  
  // History
  var history = [], historyIndex = -1, maxHistory = 50;
  var historyTimer = 0;
  
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function spring(t) { return 1 - Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * 2 * Math.PI / 0.75); }
  
  // DOM elements cache
  var els = {};
  function cacheEls() {
    var ids = [
      'fitMode','anchorGrid','anchor',
      'scale','scaleNum','lockAspect','resetScale',
      'posX','posXNum','posY','posYNum','resetPan','resetAll',
      'rotation','rotationNum','resetRotation',
      'perspX','perspXVal','perspY','perspYVal','resetPerspective',
      'flipH','flipV',
      'aspectRatio','customRatioW','customRatioH','customRatioRow','ratioGrid',
      'minZoom','minZoomVal','maxZoom','maxZoomVal','resetZoomLimits',
      'transitionDur','transitionDurVal','transitionEase',
      'cropEnabled','cropX','cropXVal','cropY','cropYVal','cropW','cropWVal','cropH','cropHVal','cropAnchorGrid',
      'enableCrop','applyCrop','cancelCrop','resetCrop',
      'brightness','brightnessVal','contrast','contrastVal','saturation','saturationVal',
      'hueRotate','hueRotateVal','blur','blurVal','opacity','opacityVal','sepia','sepiaVal',
      'grayscale','grayscaleVal','invert','invertVal','resetEffects',
      'motion','motionVal','motionSpeed','motionSpeedVal','motionZoom','motionZoomVal',
      'parallaxDepth','parallaxDepthVal','parallaxSmooth','parallaxSmoothVal','resetMotion',
      'soundMode','volume','volumeVal','soundToggle',
      'gridOverlay','showInfo','showFocusMarker','gridOpacity','gridOpacityVal',
      'pixelPerfect','snapEdges','snapCenter','autoFitResize','invertWheel',
      'wheelStep','wheelStepVal','fineStep','fineStepVal','touchSensitivity','touchSensitivityVal',
      'exportView','copySettings',
      'presetBar','savePreset','deletePreset','customPreset',
      'undoBtn','redoBtn','historyInfo',
      'fitScreen','fillScreen','actualSize'
    ];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) els[ids[i]] = el;
    }
    els.anchorBtns = document.querySelectorAll('.anchor-btn');
    els.presetBtns = document.querySelectorAll('.preset-btn');
    els.ratioBtns = document.querySelectorAll('.ratio-btn');
    els.cropAnchorBtns = document.querySelectorAll('#cropAnchorGrid .anchor-btn');
    els.panelHeaders = document.querySelectorAll('.panel-header');
  }
  cacheEls();
  
  function updateDisplay() {
    if (els.scale) { els.scale.value = settings.scale; if (els.scaleNum) els.scaleNum.value = settings.scale; }
    if (els.lockAspect) els.lockAspect.checked = settings.lockAspect;
    if (els.posX) { els.posX.value = settings.posX; if (els.posXNum) els.posXNum.value = settings.posX; }
    if (els.posY) { els.posY.value = settings.posY; if (els.posYNum) els.posYNum.value = settings.posY; }
    if (els.rotation) { els.rotation.value = settings.rotation; if (els.rotationNum) els.rotationNum.value = settings.rotation; }
    if (els.perspX) { els.perspX.value = settings.perspX; if (els.perspXVal) els.perspXVal.textContent = settings.perspX + '°'; }
    if (els.perspY) { els.perspY.value = settings.perspY; if (els.perspYVal) els.perspYVal.textContent = settings.perspY + '°'; }
    if (els.flipH) els.flipH.checked = settings.flipH;
    if (els.flipV) els.flipV.checked = settings.flipV;
    if (els.fitMode) els.fitMode.value = settings.fitMode;
    if (els.aspectRatio) els.aspectRatio.value = settings.aspectRatio;
    if (els.customRatioW) { els.customRatioW.value = settings.customRatioW; if (els.customRatioRow) els.customRatioRow.style.display = settings.aspectRatio === 'custom' ? 'flex' : 'none'; }
    if (els.customRatioH) els.customRatioH.value = settings.customRatioH;
    if (els.minZoom) { els.minZoom.value = settings.minZoom; if (els.minZoomVal) els.minZoomVal.textContent = settings.minZoom + '%'; }
    if (els.maxZoom) { els.maxZoom.value = settings.maxZoom; if (els.maxZoomVal) els.maxZoomVal.textContent = settings.maxZoom + '%'; }
    if (els.transitionDur) { els.transitionDur.value = settings.transitionDur; if (els.transitionDurVal) els.transitionDurVal.textContent = settings.transitionDur + 'ms'; }
    if (els.transitionEase) els.transitionEase.value = settings.transitionEase;
    if (els.cropX) { els.cropX.value = settings.cropX; if (els.cropXVal) els.cropXVal.textContent = settings.cropX + '%'; }
    if (els.cropY) { els.cropY.value = settings.cropY; if (els.cropYVal) els.cropYVal.textContent = settings.cropY + '%'; }
    if (els.cropW) { els.cropW.value = settings.cropW; if (els.cropWVal) els.cropWVal.textContent = settings.cropW + '%'; }
    if (els.cropH) { els.cropH.value = settings.cropH; if (els.cropHVal) els.cropHVal.textContent = settings.cropH + '%'; }
    if (els.enableCrop) { els.enableCrop.textContent = settings.cropEnabled ? '✂ Disable Crop Mode' : '✂ Enable Crop Mode'; }
    if (els.applyCrop) els.applyCrop.style.display = settings.cropEnabled ? 'inline-flex' : 'none';
    if (els.cancelCrop) els.cancelCrop.style.display = settings.cropEnabled ? 'inline-flex' : 'none';
    if (els.brightness) { els.brightness.value = settings.brightness; if (els.brightnessVal) els.brightnessVal.textContent = settings.brightness + '%'; }
    if (els.contrast) { els.contrast.value = settings.contrast; if (els.contrastVal) els.contrastVal.textContent = settings.contrast + '%'; }
    if (els.saturation) { els.saturation.value = settings.saturation; if (els.saturationVal) els.saturationVal.textContent = settings.saturation + '%'; }
    if (els.hueRotate) { els.hueRotate.value = settings.hueRotate; if (els.hueRotateVal) els.hueRotateVal.textContent = settings.hueRotate + '°'; }
    if (els.blur) { els.blur.value = settings.blur; if (els.blurVal) els.blurVal.textContent = settings.blur + 'px'; }
    if (els.opacity) { els.opacity.value = settings.opacity; if (els.opacityVal) els.opacityVal.textContent = settings.opacity + '%'; }
    if (els.sepia) { els.sepia.value = settings.sepia; if (els.sepiaVal) els.sepiaVal.textContent = settings.sepia + '%'; }
    if (els.grayscale) { els.grayscale.value = settings.grayscale; if (els.grayscaleVal) els.grayscaleVal.textContent = settings.grayscale + '%'; }
    if (els.invert) { els.invert.value = settings.invert; if (els.invertVal) els.invertVal.textContent = settings.invert + '%'; }
    if (els.motion) { els.motion.value = settings.motion; if (els.motionVal) els.motionVal.textContent = settings.motion + '%'; }
    if (els.motionSpeed) { els.motionSpeed.value = settings.motionSpeed; if (els.motionSpeedVal) els.motionSpeedVal.textContent = settings.motionSpeed + '%'; }
    if (els.motionZoom) { els.motionZoom.value = settings.motionZoom; if (els.motionZoomVal) els.motionZoomVal.textContent = settings.motionZoom + '%'; }
    if (els.parallaxDepth) { els.parallaxDepth.value = settings.parallaxDepth; if (els.parallaxDepthVal) els.parallaxDepthVal.textContent = settings.parallaxDepth + '%'; }
    if (els.parallaxSmooth) { els.parallaxSmooth.value = settings.parallaxSmooth; if (els.parallaxSmoothVal) els.parallaxSmoothVal.textContent = settings.parallaxSmooth + '%'; }
    if (els.soundMode) els.soundMode.value = String(settings.soundscape);
    if (els.volume) { els.volume.value = settings.volume; if (els.volumeVal) els.volumeVal.textContent = settings.volume + '%'; }
    if (els.soundToggle) {
      els.soundToggle.textContent = audioOn ? 'Mute Sound' : 'Play Sound';
      els.soundToggle.setAttribute('aria-pressed', audioOn ? 'true' : 'false');
    }
    if (els.gridOverlay) els.gridOverlay.value = settings.gridOverlay;
    if (els.showInfo) { els.showInfo.checked = settings.showInfo; document.body.classList.toggle('show-info', settings.showInfo); }
    if (els.showFocusMarker) els.showFocusMarker.checked = settings.showFocusMarker;
    if (els.gridOpacity) { els.gridOpacity.value = settings.gridOpacity; if (els.gridOpacityVal) els.gridOpacityVal.textContent = settings.gridOpacity + '%'; }
    if (els.pixelPerfect) els.pixelPerfect.checked = settings.pixelPerfect;
    if (els.snapEdges) els.snapEdges.checked = settings.snapEdges;
    if (els.snapCenter) els.snapCenter.checked = settings.snapCenter;
    if (els.autoFitResize) els.autoFitResize.checked = settings.autoFitResize;
    if (els.invertWheel) els.invertWheel.checked = settings.invertWheel;
    if (els.wheelStep) { els.wheelStep.value = settings.wheelStep; if (els.wheelStepVal) els.wheelStepVal.textContent = settings.wheelStep + '%'; }
    if (els.fineStep) { els.fineStep.value = settings.fineStep; if (els.fineStepVal) els.fineStepVal.textContent = settings.fineStep + '%'; }
    if (els.touchSensitivity) { els.touchSensitivity.value = settings.touchSensitivity; if (els.touchSensitivityVal) els.touchSensitivityVal.textContent = settings.touchSensitivity + '%'; }
    if (els.anchorBtns) {
      els.anchorBtns.forEach(function(btn) {
        btn.classList.toggle('active', btn.dataset.anchor === anchors[settings.anchor]);
      });
    }
    if (els.cropAnchorBtns) {
      els.cropAnchorBtns.forEach(function(btn) {
        btn.classList.toggle('active', btn.dataset.anchor === anchors[settings.cropAnchor]);
      });
    }
    if (els.ratioBtns) {
      els.ratioBtns.forEach(function(btn) {
        btn.classList.toggle('active', btn.dataset.ratio === settings.aspectRatio);
      });
    }
    if (els.presetBtns) {
      els.presetBtns.forEach(function(btn) { btn.classList.remove('active'); });
    }
    if (els.undoBtn) els.undoBtn.disabled = historyIndex <= 0;
    if (els.redoBtn) els.redoBtn.disabled = historyIndex >= history.length - 1;
    if (els.historyInfo) els.historyInfo.textContent = (historyIndex + 1) + ' / ' + history.length;
    updateGridOverlay();
    updateFocusMarker();
    updateInfoBadge();
  }
  
  function updateGridOverlay() {
    var grid = document.getElementById('gridOverlay');
    if (!grid) return;
    if (settings.gridOverlay === 0) { grid.style.display = 'none'; return; }
    grid.style.display = 'block';
    grid.style.opacity = settings.gridOpacity / 100;
    grid.className = '';
    switch (settings.gridOverlay) {
      case 1: grid.classList.add('thirds'); break;
      case 2: grid.classList.add('quads'); break;
      case 3: grid.classList.add('center'); break;
      case 4: grid.classList.add('thirds'); break; // Golden ratio approx
    }
  }
  
  function updateFocusMarker() {
    var marker = document.getElementById('focusMarker');
    if (!marker) return;
    if (settings.showFocusMarker && settings.lastFocusX !== undefined) {
      marker.style.display = 'block';
      marker.style.left = settings.lastFocusX + 'px';
      marker.style.top = settings.lastFocusY + 'px';
    } else {
      marker.style.display = 'none';
    }
  }
  
  function updateInfoBadge() {
    var badge = document.getElementById('infoBadge');
    if (!badge) return;
    if (!settings.showInfo) { badge.style.display = 'none'; return; }
    var fitName = fits[settings.fitMode] || 'custom';
    var ar = settings.aspectRatio === 'auto' ? 'Auto' : settings.aspectRatio === 'custom' ? (settings.customRatioW + ':' + settings.customRatioH) : parseFloat(settings.aspectRatio).toFixed(2);
    badge.textContent = 'Zoom: ' + settings.scale + '% | Pan: ' + Math.round(settings.posX) + ', ' + Math.round(settings.posY) + ' | Fit: ' + fitName + ' | AR: ' + ar + ' | ' + naturalW + '×' + naturalH;
    badge.style.display = 'block';
  }
  
  var controlLeft = null, controlTop = null;
  function positionControls(left, top) {
    var minimized = document.body.classList.contains('controls-minimized');
    var target = minimized ? restoreControls : controls;
    var rect = target.getBoundingClientRect();
    var maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    var maxTop = Math.max(8, window.innerHeight - rect.height - 76);
    controlLeft = clamp(left, 8, maxLeft);
    controlTop = clamp(top, 8, maxTop);
    controls.style.left = controlLeft + 'px';
    controls.style.top = controlTop + 'px';
    controls.style.right = 'auto';
    controls.style.bottom = 'auto';
    restoreControls.style.left = controlLeft + 'px';
    restoreControls.style.top = controlTop + 'px';
    restoreControls.style.right = 'auto';
    restoreControls.style.bottom = 'auto';
  }
  
  function loadControlLayout() {
    try {
      var saved = JSON.parse(window.localStorage.getItem(layoutKey) || 'null');
      if (saved && isFinite(saved.left) && isFinite(saved.top)) positionControls(saved.left, saved.top);
      else { var rect = controls.getBoundingClientRect(); positionControls(rect.left, rect.top); }
      if (saved && saved.minimized) document.body.classList.add('controls-minimized');
      if (saved && saved.collapsed) { document.body.classList.add('controls-collapsed'); collapsed = true; }
    } catch (_) { var rect = controls.getBoundingClientRect(); positionControls(rect.left, rect.top); }
  }
  
  function saveControlLayout() {
    try {
      window.localStorage.setItem(layoutKey, JSON.stringify({
        left: controlLeft, top: controlTop, minimized: document.body.classList.contains('controls-minimized'), collapsed: collapsed
      }));
    } catch (_) { }
  }
  
  function syncBackdrop() {
    var source = img.currentSrc || img.src;
    if (source) backdrop.style.backgroundImage = 'url("' + source.replace(/"/g, '%22') + '")';
  }
  
  function imageLoaded() {
    naturalW = img.naturalWidth || 0;
    naturalH = img.naturalHeight || 0;
    cropW = naturalW;
    cropH = naturalH;
    syncBackdrop();
    loadViewState();
    computeLayout();
    render();
    updateDisplay();
    document.body.classList.remove('image-load-error');
    if (settings.autoFitResize) setupResizeHandler();
  }
  
  function imageFailed() { document.body.classList.add('image-load-error'); }
  
  function computeMinMaxScale() {
    if (naturalW <= 0 || naturalH <= 0) return { min: 1, max: 5000 };
    var W = window.innerWidth, H = window.innerHeight;
    var fit = fits[settings.fitMode] || 'cover';
    
    var containScale = Math.min(W / naturalW, H / naturalH) * 100;
    var coverScale = Math.max(W / naturalW, H / naturalH) * 100;
    
    var minScale = Math.max(1, Math.min(settings.minZoom, containScale * 0.5));
    var maxScale = Math.min(5000, Math.max(settings.maxZoom, Math.max(coverScale * 2, 100)));
    
    return { min: minScale, max: maxScale };
  }
  
  function computeLayout() {
    var W = window.innerWidth, H = window.innerHeight;
    if (naturalW <= 0 || naturalH <= 0) return;
    var fit = fits[settings.fitMode] || 'cover';
    var s = settings.scale / 100;
    
    var limits = computeMinMaxScale();
    var minScale = limits.min / 100;
    var maxScale = limits.max / 100;
    var base = 1;
    
    // Apply aspect ratio constraint
    var targetAR = 1;
    if (settings.aspectRatio === 'custom') {
      targetAR = settings.customRatioW / settings.customRatioH;
    } else if (settings.aspectRatio !== 'auto') {
      targetAR = parseFloat(settings.aspectRatio);
    } else {
      targetAR = naturalW / naturalH;
    }
    
    // Apply crop
    var cropScaleX = settings.cropW / 100;
    var cropScaleY = settings.cropH / 100;
    var cropOffsetX = settings.cropX / 100;
    var cropOffsetY = settings.cropY / 100;
    
    var effectiveW = naturalW * cropScaleX;
    var effectiveH = naturalH * cropScaleY;
    
    switch (fit) {
      case 'fill':
        dispW = W; dispH = H;
        break;
      case 'cover':
        base = Math.max(W / effectiveW, H / effectiveH);
        break;
      case 'contain':
        base = Math.min(W / effectiveW, H / effectiveH);
        break;
      case 'center':
        base = 1;
        break;
      case 'tile':
        base = 1;
        break;
      case 'fit-width':
        base = W / effectiveW;
        break;
      case 'fit-height':
        base = H / effectiveH;
        break;
      case 'smart':
        var imgAR = effectiveW / effectiveH;
        var scrAR = W / H;
        base = imgAR > scrAR ? Math.min(W / effectiveW, H / effectiveH) : Math.max(W / effectiveW, H / effectiveH);
        break;
      case 'crop':
        // Crop to aspect - fill screen maintaining targetAR
        var screenAR = W / H;
        if (targetAR > screenAR) {
          base = W / effectiveW;
        } else {
          base = H / effectiveH;
        }
        break;
      case 'panoramic':
        // Ultra-wide panoramic
        base = Math.max(W / effectiveW, H / effectiveH) * 1.5;
        break;
      default:
        base = 1;
    }
    
    if (fit !== 'fill' && fit !== 'tile') {
      var effectiveScale = base * s;
      if (effectiveScale < minScale) { settings.scale = Math.round(limits.min / base); s = minScale / base; }
      if (effectiveScale > maxScale) { settings.scale = Math.round(limits.max / base); s = maxScale / base; }
      dispW = effectiveW * base * s;
      dispH = effectiveH * base * s;
    } else if (fit === 'tile') {
      dispW = effectiveW * s;
      dispH = effectiveH * s;
    }
    
    clampPosition();
  }
  
  function clampPosition() {
    var W = window.innerWidth, H = window.innerHeight;
    var maxX = Math.max(0, (dispW - W) / 2);
    var maxY = Math.max(0, (dispH - H) / 2);
    settings.posX = clamp(settings.posX, -maxX, maxX);
    settings.posY = clamp(settings.posY, -maxY, maxY);
  }
  
  function applySnap(x, y) {
    if (!settings.snapEdges && !settings.snapCenter) return { x: x, y: y };
    var W = window.innerWidth, H = window.innerHeight;
    var threshold = 20;
    var snappedX = x, snappedY = y;
    var centerX = (W - dispW) / 2;
    var centerY = (H - dispH) / 2;
    var leftEdge = -(dispW - W) / 2;
    var rightEdge = (dispW - W) / 2;
    var topEdge = -(dispH - H) / 2;
    var bottomEdge = (dispH - H) / 2;
    
    if (settings.snapCenter) {
      if (Math.abs(x - centerX) < threshold) snappedX = centerX;
      if (Math.abs(y - centerY) < threshold) snappedY = centerY;
    }
    if (settings.snapEdges) {
      if (Math.abs(x - leftEdge) < threshold) snappedX = leftEdge;
      if (Math.abs(x - rightEdge) < threshold) snappedX = rightEdge;
      if (Math.abs(y - topEdge) < threshold) snappedY = topEdge;
      if (Math.abs(y - bottomEdge) < threshold) snappedY = bottomEdge;
    }
    return { x: snappedX, snappedY: snappedY };
  }
  
  function render() {
    if (naturalW <= 0 || naturalH <= 0) return;
    
    img.style.width = dispW + 'px';
    img.style.height = dispH + 'px';
    img.style.objectFit = 'none';
    
    var anchor = anchors[settings.anchor] || 'cc';
    var ax = anchor[1] === 'l' ? 0 : anchor[1] === 'c' ? 0.5 : 1;
    var ay = anchor[0] === 't' ? 0 : anchor[0] === 'c' ? 0.5 : 1;
    var W = window.innerWidth, H = window.innerHeight;
    var left = (W - dispW) * ax + settings.posX;
    var top = (H - dispH) * ay + settings.posY;
    
    // Apply parallax offset
    if (settings.parallaxDepth > 0) {
      left += parallaxCurrentX;
      top += parallaxCurrentY;
    }
    
    var transform = 'translate(' + left + 'px,' + top + 'px)';
    if (settings.rotation !== 0) transform += ' rotate(' + settings.rotation + 'deg)';
    if (settings.perspX !== 0 || settings.perspY !== 0) {
      transform = 'perspective(1000px) ' + transform;
      if (settings.perspX !== 0) transform += ' rotateX(' + settings.perspX + 'deg)';
      if (settings.perspY !== 0) transform += ' rotateY(' + settings.perspY + 'deg)';
    }
    var scaleX = settings.flipH ? -1 : 1;
    var scaleY = settings.flipV ? -1 : 1;
    transform += ' scale(' + scaleX + ',' + scaleY + ')';
    
    // Apply transition
    if (transitioning) {
      img.style.transition = 'transform ' + settings.transitionDur + 'ms ' + settings.transitionEase + ', filter ' + settings.transitionDur + 'ms ' + settings.transitionEase + ', opacity ' + settings.transitionDur + 'ms ' + settings.transitionEase;
    } else {
      img.style.transition = '';
    }
    
    img.style.transform = transform;
    
    // Effects
    var filter = 'brightness(' + (settings.brightness / 100) + ') contrast(' + (settings.contrast / 100) + ') saturate(' + (settings.saturation / 100) + ') opacity(' + (settings.opacity / 100) + ')';
    if (settings.hueRotate !== 0) filter += ' hue-rotate(' + settings.hueRotate + 'deg)';
    if (settings.sepia > 0) filter += ' sepia(' + (settings.sepia / 100) + ')';
    if (settings.grayscale > 0) filter += ' grayscale(' + (settings.grayscale / 100) + ')';
    if (settings.invert > 0) filter += ' invert(' + (settings.invert / 100) + ')';
    img.style.filter = filter;
    backdrop.style.filter = 'blur(' + settings.blur + 'px) brightness(' + (0.38 * settings.brightness / 100) + ')';
    img.style.opacity = settings.opacity / 100;
    
    // Update crop overlay
    updateCropOverlay();
  }
  
  function updateCropOverlay() {
    var overlay = document.getElementById('cropOverlay');
    if (!overlay) return;
    if (!settings.cropEnabled || settings.fitMode !== 8) { // 8 = crop mode
      overlay.style.display = 'none';
      return;
    }
    overlay.style.display = 'block';
    var cropLeft = (settings.cropX / 100) * dispW;
    var cropTop = (settings.cropY / 100) * dispH;
    var cropWidth = (settings.cropW / 100) * dispW;
    var cropHeight = (settings.cropH / 100) * dispH;
    var anchor = anchors[settings.cropAnchor] || 'cc';
    var ax = anchor[1] === 'l' ? 0 : anchor[1] === 'c' ? 0.5 : 1;
    var ay = anchor[0] === 't' ? 0 : anchor[0] === 'c' ? 0.5 : 1;
    var W = window.innerWidth, H = window.innerHeight;
    var baseLeft = (W - dispW) * ax + settings.posX;
    var baseTop = (H - dispH) * ay + settings.posY;
    overlay.style.left = (baseLeft + cropLeft) + 'px';
    overlay.style.top = (baseTop + cropTop) + 'px';
    overlay.style.width = cropWidth + 'px';
    overlay.style.height = cropHeight + 'px';
  }
  
  function startTransition(newSettings) {
    if (settings.transitionDur <= 0 || reduce) {
      Object.assign(settings, newSettings);
      computeLayout();
      render();
      return;
    }
    transitioning = true;
    transitionStart = { scale: settings.scale, posX: settings.posX, posY: settings.posY, rotation: settings.rotation, perspX: settings.perspX, perspY: settings.perspY };
    transitionEnd = { scale: newSettings.scale, posX: newSettings.posX, posY: newSettings.posY, rotation: newSettings.rotation, perspX: newSettings.perspX, perspY: newSettings.perspY };
    transitionStartTime = performance.now();
    
    function animate() {
      var elapsed = performance.now() - transitionStartTime;
      var progress = Math.min(1, elapsed / settings.transitionDur);
      var eased = settings.transitionEase === 'ease-out' ? easeOutCubic(progress) :
                  settings.transitionEase === 'ease-in-out' ? easeInOutCubic(progress) :
                  settings.transitionEase === 'linear' ? progress :
                  settings.transitionEase.startsWith('cubic-bezier') ? spring(progress) : easeOutCubic(progress);
      
      settings.scale = lerp(transitionStart.scale, transitionEnd.scale, eased);
      settings.posX = lerp(transitionStart.posX, transitionEnd.posX, eased);
      settings.posY = lerp(transitionStart.posY, transitionEnd.posY, eased);
      settings.rotation = lerp(transitionStart.rotation, transitionEnd.rotation, eased);
      settings.perspX = lerp(transitionStart.perspX, transitionEnd.perspX, eased);
      settings.perspY = lerp(transitionStart.perspY, transitionEnd.perspY, eased);
      
      computeLayout();
      render();
      updateDisplay();
      
      if (progress < 1) {
        transitionTimer = requestAnimationFrame(animate);
      } else {
        transitioning = false;
        Object.assign(settings, newSettings);
        computeLayout();
        render();
        updateDisplay();
      }
    }
    transitionTimer = requestAnimationFrame(animate);
  }
  
  function zoomTo(value, centerX, centerY) {
    var oldDispW = dispW, oldDispH = dispH;
    var oldLeft = (window.innerWidth - dispW) / 2 + settings.posX;
    var oldTop = (window.innerHeight - dispH) / 2 + settings.posY;
    
    var targetScale = clamp(value, 1, 5000);
    if (targetScale === settings.scale) return;
    
    if (settings.transitionDur > 0 && !reduce) {
      var newSettings = Object.assign({}, settings, { scale: targetScale });
      startTransition(newSettings);
      settings.lastFocusX = centerX;
      settings.lastFocusY = centerY;
      return;
    }
    
    settings.scale = targetScale;
    computeLayout();
    
    var W = window.innerWidth, H = window.innerHeight;
    var fx = oldDispW > 0 ? (centerX - oldLeft) / oldDispW : 0.5;
    var fy = oldDispH > 0 ? (centerY - oldTop) / oldDispH : 0.5;
    var newLeft = centerX - fx * dispW;
    var newTop = centerY - fy * dispH;
    
    var anchor = anchors[settings.anchor] || 'cc';
    var ax = anchor[1] === 'l' ? 0 : anchor[1] === 'c' ? 0.5 : 1;
    var ay = anchor[0] === 't' ? 0 : anchor[0] === 'c' ? 0.5 : 1;
    settings.posX = newLeft - (W - dispW) * ax;
    settings.posY = newTop - (H - dispH) * ay;
    
    clampPosition();
    render();
    updateDisplay();
    saveViewStateDebounced();
    pushHistory();
  }
  
  function resetView() {
    settings.scale = 100; settings.lockAspect = true;
    settings.posX = 0; settings.posY = 0;
    settings.rotation = 0; settings.perspX = 0; settings.perspY = 0; settings.flipH = false; settings.flipV = false;
    settings.fitMode = 0; settings.anchor = 4;
    settings.aspectRatio = 'auto'; settings.cropEnabled = false;
    computeLayout(); render(); updateDisplay(); saveViewState(); pushHistory();
  }
  
  function resetTransform() {
    settings.scale = 100; settings.lockAspect = true;
    settings.posX = 0; settings.posY = 0;
    settings.rotation = 0; settings.perspX = 0; settings.perspY = 0; settings.flipH = false; settings.flipV = false;
    computeLayout(); render(); updateDisplay(); saveViewState(); pushHistory();
  }
  
  function resetPanOnly() {
    settings.posX = 0; settings.posY = 0;
    computeLayout(); render(); updateDisplay(); saveViewState(); pushHistory();
  }
  
  function resetEffectsOnly() {
    settings.brightness = 100; settings.contrast = 100; settings.saturation = 100; settings.hueRotate = 0; settings.blur = 28; settings.opacity = 100; settings.sepia = 0; settings.grayscale = 0; settings.invert = 0;
    render(); updateDisplay(); saveViewState(); pushHistory();
  }
  
  function resetMotionOnly() {
    settings.motion = 0; settings.motionSpeed = 100; settings.motionZoom = 110; settings.parallaxDepth = 0; settings.parallaxSmooth = 50;
    updateDisplay(); saveViewState(); pushHistory();
  }
  
  function resetAll() {
    settings.fitMode = 0; settings.anchor = 4;
    settings.scale = 100; settings.lockAspect = true;
    settings.posX = 0; settings.posY = 0;
    settings.rotation = 0; settings.perspX = 0; settings.perspY = 0; settings.flipH = false; settings.flipV = false;
    settings.aspectRatio = 'auto'; settings.customRatioW = 16; settings.customRatioH = 9;
    settings.cropEnabled = false; settings.cropX = 0; settings.cropY = 0; settings.cropW = 100; settings.cropH = 100; settings.cropAnchor = 4;
    settings.brightness = 100; settings.contrast = 100; settings.saturation = 100; settings.hueRotate = 0; settings.blur = 28; settings.opacity = 100; settings.sepia = 0; settings.grayscale = 0; settings.invert = 0;
    settings.motion = 0; settings.motionSpeed = 100; settings.motionZoom = 110; settings.parallaxDepth = 0; settings.parallaxSmooth = 50;
    settings.gridOverlay = 0; settings.showInfo = false; settings.showFocusMarker = false; settings.gridOpacity = 30;
    settings.pixelPerfect = false; settings.snapEdges = true; settings.snapCenter = true; settings.autoFitResize = true; settings.invertWheel = false;
    settings.wheelStep = 10; settings.fineStep = 2; settings.touchSensitivity = 100;
    settings.transitionDur = 150; settings.transitionEase = 'ease-out';
    settings.minZoom = 1; settings.maxZoom = 5000;
    history = []; historyIndex = -1;
    computeLayout(); render(); updateDisplay(); saveViewState();
  }
  
  function applyFitMode() {
    settings.scale = 100; settings.posX = 0; settings.posY = 0;
    computeLayout(); render(); updateDisplay(); saveViewStateDebounced(); pushHistory();
  }
  
  function fitToScreen() {
    settings.fitMode = 1; settings.anchor = 4;
    settings.scale = 100; settings.lockAspect = true;
    settings.posX = 0; settings.posY = 0;
    settings.aspectRatio = 'auto'; settings.cropEnabled = false;
    computeLayout(); render(); updateDisplay(); saveViewState(); pushHistory();
  }
  
  function fillScreen() {
    settings.fitMode = 0; settings.anchor = 4;
    settings.scale = 100; settings.lockAspect = true;
    settings.posX = 0; settings.posY = 0;
    settings.aspectRatio = 'auto'; settings.cropEnabled = false;
    computeLayout(); render(); updateDisplay(); saveViewState(); pushHistory();
  }
  
  function actualSize() {
    settings.fitMode = 3; settings.anchor = 4;
    settings.scale = 100; settings.lockAspect = true;
    settings.posX = 0; settings.posY = 0;
    settings.aspectRatio = 'auto'; settings.cropEnabled = false;
    computeLayout(); render(); updateDisplay(); saveViewState(); pushHistory();
  }
  
  function resetZoomLimits() {
    settings.minZoom = 1; settings.maxZoom = 5000;
    updateDisplay(); saveViewState(); pushHistory();
  }
  
  function loadViewState() {
    try {
      var saved = JSON.parse(window.localStorage.getItem(viewKey) || 'null');
      if (saved) {
        settings.posX = isFinite(saved.posX) ? saved.posX : 0;
        settings.posY = isFinite(saved.posY) ? saved.posY : 0;
        settings.scale = clamp(isFinite(saved.scale) ? saved.scale : 100, 1, 5000);
        settings.lockAspect = saved.lockAspect !== undefined ? saved.lockAspect : true;
        settings.rotation = isFinite(saved.rotation) ? saved.rotation : 0;
        settings.perspX = isFinite(saved.perspX) ? saved.perspX : 0;
        settings.perspY = isFinite(saved.perspY) ? saved.perspY : 0;
        settings.flipH = saved.flipH === true;
        settings.flipV = saved.flipV === true;
        settings.fitMode = isFinite(saved.fitMode) ? saved.fitMode : 0;
        settings.anchor = isFinite(saved.anchor) ? saved.anchor : 4;
        settings.aspectRatio = saved.aspectRatio || 'auto';
        settings.customRatioW = isFinite(saved.customRatioW) ? saved.customRatioW : 16;
        settings.customRatioH = isFinite(saved.customRatioH) ? saved.customRatioH : 9;
        settings.cropEnabled = saved.cropEnabled === true;
        settings.cropX = isFinite(saved.cropX) ? saved.cropX : 0;
        settings.cropY = isFinite(saved.cropY) ? saved.cropY : 0;
        settings.cropW = isFinite(saved.cropW) ? clamp(saved.cropW, 1, 100) : 100;
        settings.cropH = isFinite(saved.cropH) ? clamp(saved.cropH, 1, 100) : 100;
        settings.cropAnchor = isFinite(saved.cropAnchor) ? saved.cropAnchor : 4;
        settings.brightness = clamp(isFinite(saved.brightness) ? saved.brightness : 100, 10, 200);
        settings.contrast = clamp(isFinite(saved.contrast) ? saved.contrast : 100, 0, 200);
        settings.saturation = clamp(isFinite(saved.saturation) ? saved.saturation : 100, 0, 200);
        settings.hueRotate = isFinite(saved.hueRotate) ? saved.hueRotate : 0;
        settings.blur = clamp(isFinite(saved.blur) ? saved.blur : 28, 0, 100);
        settings.opacity = clamp(isFinite(saved.opacity) ? saved.opacity : 100, 0, 100);
        settings.sepia = clamp(isFinite(saved.sepia) ? saved.sepia : 0, 0, 100);
        settings.grayscale = clamp(isFinite(saved.grayscale) ? saved.grayscale : 0, 0, 100);
        settings.invert = clamp(isFinite(saved.invert) ? saved.invert : 0, 0, 100);
        settings.motion = clamp(isFinite(saved.motion) ? saved.motion : 0, 0, 100);
        settings.motionSpeed = clamp(isFinite(saved.motionSpeed) ? saved.motionSpeed : 100, 10, 300);
        settings.motionZoom = clamp(isFinite(saved.motionZoom) ? saved.motionZoom : 110, 100, 200);
        settings.parallaxDepth = clamp(isFinite(saved.parallaxDepth) ? saved.parallaxDepth : 0, 0, 100);
        settings.parallaxSmooth = clamp(isFinite(saved.parallaxSmooth) ? saved.parallaxSmooth : 50, 0, 100);
        settings.soundscape = isFinite(saved.soundscape) ? saved.soundscape : 0;
        settings.volume = clamp(isFinite(saved.volume) ? saved.volume : 30, 0, 100);
        settings.gridOverlay = isFinite(saved.gridOverlay) ? saved.gridOverlay : 0;
        settings.showInfo = saved.showInfo === true;
        settings.showFocusMarker = saved.showFocusMarker === true;
        settings.gridOpacity = clamp(isFinite(saved.gridOpacity) ? saved.gridOpacity : 30, 0, 100);
        settings.pixelPerfect = saved.pixelPerfect === true;
        settings.snapEdges = saved.snapEdges !== false;
        settings.snapCenter = saved.snapCenter !== false;
        settings.autoFitResize = saved.autoFitResize !== false;
        settings.invertWheel = saved.invertWheel === true;
        settings.wheelStep = clamp(isFinite(saved.wheelStep) ? saved.wheelStep : 10, 1, 20);
        settings.fineStep = clamp(isFinite(saved.fineStep) ? saved.fineStep : 2, 1, 10);
        settings.touchSensitivity = clamp(isFinite(saved.touchSensitivity) ? saved.touchSensitivity : 100, 10, 200);
        settings.transitionDur = clamp(isFinite(saved.transitionDur) ? saved.transitionDur : 150, 0, 1000);
        settings.transitionEase = saved.transitionEase || 'ease-out';
        settings.minZoom = isFinite(saved.minZoom) ? clamp(saved.minZoom, 1, 100) : 1;
        settings.maxZoom = isFinite(saved.maxZoom) ? clamp(saved.maxZoom, 100, 5000) : 5000;
        settings.customPreset = saved.customPreset || '{}';
      }
    } catch (_) { }
  }
  
  function saveViewState() {
    try {
      window.localStorage.setItem(viewKey, JSON.stringify({
        posX: settings.posX, posY: settings.posY,
        scale: settings.scale, lockAspect: settings.lockAspect,
        rotation: settings.rotation, perspX: settings.perspX, perspY: settings.perspY,
        flipH: settings.flipH, flipV: settings.flipV,
        fitMode: settings.fitMode, anchor: settings.anchor,
        aspectRatio: settings.aspectRatio, customRatioW: settings.customRatioW, customRatioH: settings.customRatioH,
        cropEnabled: settings.cropEnabled, cropX: settings.cropX, cropY: settings.cropY, cropW: settings.cropW, cropH: settings.cropH, cropAnchor: settings.cropAnchor,
        brightness: settings.brightness, contrast: settings.contrast, saturation: settings.saturation,
        hueRotate: settings.hueRotate, blur: settings.blur, opacity: settings.opacity,
        sepia: settings.sepia, grayscale: settings.grayscale, invert: settings.invert,
        motion: settings.motion, motionSpeed: settings.motionSpeed, motionZoom: settings.motionZoom,
        parallaxDepth: settings.parallaxDepth, parallaxSmooth: settings.parallaxSmooth,
        soundscape: settings.soundscape, volume: settings.volume,
        gridOverlay: settings.gridOverlay, showInfo: settings.showInfo, showFocusMarker: settings.showFocusMarker, gridOpacity: settings.gridOpacity,
        pixelPerfect: settings.pixelPerfect, snapEdges: settings.snapEdges, snapCenter: settings.snapCenter, autoFitResize: settings.autoFitResize, invertWheel: settings.invertWheel,
        wheelStep: settings.wheelStep, fineStep: settings.fineStep, touchSensitivity: settings.touchSensitivity,
        transitionDur: settings.transitionDur, transitionEase: settings.transitionEase,
        minZoom: settings.minZoom, maxZoom: settings.maxZoom,
        customPreset: settings.customPreset
      }));
    } catch (_) { }
  }
  function saveViewStateDebounced() {
    if (saveViewTimer) window.clearTimeout(saveViewTimer);
    saveViewTimer = window.setTimeout(saveViewState, 400);
  }
  
  function pushHistory() {
    var state = {
      scale: settings.scale, posX: settings.posX, posY: settings.posY,
      rotation: settings.rotation, perspX: settings.perspX, perspY: settings.perspY,
      flipH: settings.flipH, flipV: settings.flipV,
      fitMode: settings.fitMode, anchor: settings.anchor,
      aspectRatio: settings.aspectRatio, cropEnabled: settings.cropEnabled,
      cropX: settings.cropX, cropY: settings.cropY, cropW: settings.cropW, cropH: settings.cropH,
      brightness: settings.brightness, contrast: settings.contrast, saturation: settings.saturation,
      hueRotate: settings.hueRotate, blur: settings.blur, opacity: settings.opacity,
      sepia: settings.sepia, grayscale: settings.grayscale, invert: settings.invert,
      motion: settings.motion, parallaxDepth: settings.parallaxDepth
    };
    history = history.slice(0, historyIndex + 1);
    history.push(state);
    if (history.length > maxHistory) history.shift();
    else historyIndex++;
    if (historyIndex >= maxHistory) historyIndex = maxHistory - 1;
    updateDisplay();
  }
  
  function undo() {
    if (historyIndex <= 0) return;
    historyIndex--;
    var state = history[historyIndex];
    Object.assign(settings, state);
    computeLayout(); render(); updateDisplay(); saveViewState();
  }
  
  function redo() {
    if (historyIndex >= history.length - 1) return;
    historyIndex++;
    var state = history[historyIndex];
    Object.assign(settings, state);
    computeLayout(); render(); updateDisplay(); saveViewState();
  }
  
  function apply() {
    computeLayout();
    render();
    updateDisplay();
  }
  
  // Audio
  function createNoiseBuffer(color) {
    var length = audioContext.sampleRate * 2;
    var buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < length; i++) {
      var white = Math.random() * 2 - 1;
      if (color === 'brown') {
        last = (last + 0.025 * white) / 1.025;
        data[i] = clamp(last * 3.5, -1, 1);
      } else {
        data[i] = white * 0.42;
      }
    }
    return buffer;
  }
  
  function ensureAudioContext() {
    if (!audioContext) {
      var AudioContextType = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextType) return Promise.reject(new Error('Web Audio is unavailable'));
      audioContext = new AudioContextType();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(audioContext.destination);
      whiteNoise = createNoiseBuffer('white');
      brownNoise = createNoiseBuffer('brown');
    }
    return audioContext.state === 'suspended' ? audioContext.resume() : Promise.resolve();
  }
  
  function clearAudioNodes() {
    if (thunderTimer) { window.clearTimeout(thunderTimer); thunderTimer = 0; }
    if (crackleTimer) { window.clearTimeout(crackleTimer); crackleTimer = 0; }
    for (var i = 0; i < audioNodes.length; i++) {
      var node = audioNodes[i];
      try { if (typeof node.stop === 'function') node.stop(); } catch (_) { }
      try { node.disconnect(); } catch (_') { }
    }
    audioNodes = [];
  }
  
  function stopSound() {
    audioOn = false;
    clearAudioNodes();
    if (masterGain && audioContext) masterGain.gain.setTargetAtTime(0, audioContext.currentTime, 0.12);
    updateDisplay();
  }
  
  function addLfo(target, rate, depth) {
    var oscillator = audioContext.createOscillator();
    var amount = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = rate;
    amount.gain.value = depth;
    oscillator.connect(amount);
    amount.connect(target.gain);
    oscillator.start();
    audioNodes.push(oscillator, amount);
  }
  
  function scheduleThunder(delay) {
    if (!audioOn || settings.soundscape !== 3 || !audioContext) return;
    var wait = typeof delay === 'number' ? delay : 9000 + Math.random() * 11000;
    thunderTimer = window.setTimeout(function () {
      thunderTimer = 0;
      if (!audioOn || settings.soundscape !== 3 || !audioContext) return;
      var now = audioContext.currentTime;
      var source = audioContext.createBufferSource();
      var rumble = audioContext.createOscillator();
      var filter = audioContext.createBiquadFilter();
      var envelope = audioContext.createGain();
      source.buffer = brownNoise;
      source.loop = true;
      rumble.type = 'triangle';
      rumble.frequency.value = 42 + Math.random() * 26;
      filter.type = 'lowpass';
      filter.frequency.value = 185;
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.linearRampToValueAtTime(0.7, now + 0.32);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 4.6);
      source.connect(filter);
      rumble.connect(filter);
      filter.connect(envelope);
      envelope.connect(masterGain);
      source.onended = function () { try { filter.disconnect(); envelope.disconnect(); } catch (_) { } };
      rumble.onended = function () { try { rumble.disconnect(); } catch (_') { } };
      source.start();
      rumble.start();
      source.stop(now + 4.65);
      rumble.stop(now + 4.65);
      scheduleThunder();
    }, wait);
  }
  
  function scheduleCrackle() {
    if (!audioOn || settings.soundscape !== 4 || !audioContext) return;
    crackleTimer = window.setTimeout(function () {
      crackleTimer = 0;
      if (!audioOn || settings.soundscape !== 4 || !audioContext) return;
      var now = audioContext.currentTime;
      var source = audioContext.createBufferSource();
      var filter = audioContext.createBiquadFilter();
      var envelope = audioContext.createGain();
      source.buffer = whiteNoise;
      filter.type = 'highpass';
      filter.frequency.value = 1300 + Math.random() * 2600;
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.linearRampToValueAtTime(0.18 + Math.random() * 0.2, now + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.13 + Math.random() * 0.18);
      source.connect(filter);
      filter.connect(envelope);
      envelope.connect(masterGain);
      source.onended = function () { try { filter.disconnect(); envelope.disconnect(); } catch (_') { } };
      source.start();
      source.stop(now + 0.38);
      scheduleCrackle();
    }, 180 + Math.random() * 850);
  }
  
  function buildSoundscape() {
    if (!audioOn || !audioContext || !masterGain || settings.soundscape === 0) return;
    clearAudioNodes();
    var source = audioContext.createBufferSource();
    var filter = audioContext.createBiquadFilter();
    var tone = audioContext.createGain();
    var mode = settings.soundscape;
    source.buffer = mode === 1 || mode === 4 ? whiteNoise : brownNoise;
    source.loop = true;
    filter.type = mode === 1 || mode === 4 ? 'bandpass' : 'lowpass';
    filter.frequency.value = mode === 1 ? 2200 : mode === 2 ? 760 : mode === 3 ? 185 : mode === 4 ? 1350 : mode === 5 ? 1350 : mode === 6 ? 560 : mode === 7 ? 1100 : mode === 8 ? 500 : mode === 9 ? 350 : 185;
    filter.Q.value = mode === 1 ? 0.42 : mode === 4 ? 0.8 : mode === 8 ? 0.0001 : mode === 9 ? 0.0001 : mode === 10 ? 0.0001 : 0.0001;
    tone.gain.value = mode === 1 ? 0.55 : mode === 2 ? 0.95 : mode === 3 ? 0.72 : mode === 4 ? 0.62 : mode === 5 ? 0.62 : mode === 6 ? 0.85 : mode === 7 ? 0.45 : mode === 8 ? 0.3 : mode === 9 ? 0.25 : mode === 10 ? 0.2 : 0.95;
    source.connect(filter);
    filter.connect(tone);
    tone.connect(masterGain);
    source.start();
    audioNodes.push(source, filter, tone);
    if (mode === 2) addLfo(tone, 0.14, 0.22);
    if (mode === 3) addLfo(tone, 0.09, 0.18);
    if (mode === 4) addLfo(tone, 0.72, 0.18);
    if (mode === 5) addLfo(tone, 0.07, 0.32);
    if (mode === 6) addLfo(tone, 0.05, 0.4);
    if (mode === 7) addLfo(tone, 0.08, 0.25);
    if (mode === 8) addLfo(tone, 0.02, 0.5);
    if (mode === 9) addLfo(tone, 0.01, 0.8);
    if (mode === 10) addLfo(tone, 0.005, 1.0);
    var now = audioContext.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime((settings.volume / 100) * 0.7, now, 0.16);
    if (mode === 3) scheduleThunder(1400);
    if (mode === 4) scheduleCrackle();
    if (mode === 6) scheduleCrackle();
  }
  
  function turnSoundOn() {
    if (settings.soundscape === 0) settings.soundscape = 1;
    audioOn = true;
    updateDisplay();
    ensureAudioContext().then(function () {
      if (audioOn) buildSoundscape();
    }).catch(function () {
      audioOn = false;
      updateDisplay();
    });
  }
  
  // Lively property listener
  window.livelyPropertyListener = function(name, value) {
    if (name in settings) {
      var num = Number(value);
      if (!isNaN(num)) settings[name] = clamp(num, 0, 10000);
      else settings[name] = value;
      apply(); return;
    }
    if (name === 'lockAspect') { settings.lockAspect = value === true || value === 'true'; apply(); return; }
    if (name === 'flipH') { settings.flipH = value === true || value === 'true'; apply(); return; }
    if (name === 'flipV') { settings.flipV = value === true || value === 'true'; apply(); return; }
    if (name === 'cropEnabled') { settings.cropEnabled = value === true || value === 'true'; apply(); return; }
  };
  
  // Event handlers - Scale
  var scale = document.getElementById('scale');
  var scaleNum = document.getElementById('scaleNum');
  if (scale) scale.addEventListener('input', function() { settings.scale = +this.value; if (scaleNum) scaleNum.value = this.value; apply(); pushHistory(); });
  if (scaleNum) scaleNum.addEventListener('change', function() { settings.scale = clamp(+this.value, 1, 5000); if (scale) scale.value = settings.scale; apply(); pushHistory(); });
  
  // Lock aspect
  var lockAspect = document.getElementById('lockAspect');
  if (lockAspect) lockAspect.addEventListener('change', function() { settings.lockAspect = this.checked; apply(); pushHistory(); });
  
  // Pan X
  var posX = document.getElementById('posX');
  var posXNum = document.getElementById('posXNum');
  if (posX) posX.addEventListener('input', function() { settings.posX = +this.value; if (posXNum) posXNum.value = this.value; apply(); pushHistory(); });
  if (posXNum) posXNum.addEventListener('change', function() { settings.posX = clamp(+this.value, -10000, 10000); var px = document.getElementById('posX'); if (px) px.value = settings.posX; apply(); pushHistory(); });
  
  // Pan Y
  var posY = document.getElementById('posY');
  var posYNum = document.getElementById('posYNum');
  if (posY) posY.addEventListener('input', function() { settings.posY = +this.value; if (posYNum) posYNum.value = this.value; apply(); pushHistory(); });
  if (posYNum) posYNum.addEventListener('change', function() { settings.posY = clamp(+this.value, -10000, 10000); var py = document.getElementById('posY'); if (py) py.value = settings.posY; apply(); pushHistory(); });
  
  // Rotation
  var rotation = document.getElementById('rotation');
  var rotationNum = document.getElementById('rotationNum');
  if (rotation) rotation.addEventListener('input', function() { settings.rotation = +this.value; if (rotationNum) rotationNum.value = this.value; apply(); pushHistory(); });
  if (rotationNum) rotationNum.addEventListener('change', function() { settings.rotation = clamp(+this.value, 0, 360); var r = document.getElementById('rotation'); if (r) r.value = settings.rotation; apply(); pushHistory(); });
  document.querySelectorAll('[data-rotate]').forEach(function(btn) {
    btn.addEventListener('click', function() { settings.rotation = (settings.rotation + +this.dataset.rotate + 360) % 360; var r = document.getElementById('rotation'); var rn = document.getElementById('rotationNum'); if (r) r.value = settings.rotation; if (rn) rn.value = settings.rotation; apply(); pushHistory(); });
  });
  
  // Perspective
  var perspX = document.getElementById('perspX');
  if (perspX) perspX.addEventListener('input', function() { settings.perspX = +this.value; if (els.perspXVal) els.perspXVal.textContent = this.value + '°'; apply(); pushHistory(); });
  var perspY = document.getElementById('perspY');
  if (perspY) perspY.addEventListener('input', function() { settings.perspY = +this.value; if (els.perspYVal) els.perspYVal.textContent = this.value + '°'; apply(); pushHistory(); });
  var resetPerspective = document.getElementById('resetPerspective');
  if (resetPerspective) resetPerspective.addEventListener('click', function() { settings.perspX = 0; settings.perspY = 0; var px = document.getElementById('perspX'); var py = document.getElementById('perspY'); if (px) px.value = 0; if (py) py.value = 0; if (els.perspXVal) els.perspXVal.textContent = '0°'; if (els.perspYVal) els.perspYVal.textContent = '0°'; apply(); pushHistory(); });
  
  // Flip
  var flipH = document.getElementById('flipH');
  if (flipH) flipH.addEventListener('change', function() { settings.flipH = this.checked; apply(); pushHistory(); });
  var flipV = document.getElementById('flipV');
  if (flipV) flipV.addEventListener('change', function() { settings.flipV = this.checked; apply(); pushHistory(); });
  
  // Fit mode
  var fitMode = document.getElementById('fitMode');
  if (fitMode) fitMode.addEventListener('change', function() { settings.fitMode = +this.value; applyFitMode(); });
  
  // Aspect ratio
  var aspectRatio = document.getElementById('aspectRatio');
  if (aspectRatio) aspectRatio.addEventListener('change', function() { settings.aspectRatio = this.value; if (els.customRatioRow) els.customRatioRow.style.display = this.value === 'custom' ? 'flex' : 'none'; applyFitMode(); });
  var customRatioW = document.getElementById('customRatioW');
  if (customRatioW) customRatioW.addEventListener('input', function() { settings.customRatioW = +this.value; applyFitMode(); });
  var customRatioH = document.getElementById('customRatioH');
  if (customRatioH) customRatioH.addEventListener('input', function() { settings.customRatioH = +this.value; applyFitMode(); });
  
  // Ratio buttons
  document.querySelectorAll('.ratio-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      settings.aspectRatio = this.dataset.ratio;
      if (els.aspectRatio) els.aspectRatio.value = settings.aspectRatio;
      if (els.customRatioRow) els.customRatioRow.style.display = settings.aspectRatio === 'custom' ? 'flex' : 'none';
      applyFitMode();
    });
  });
  
  // Smart fit buttons
  var fitScreen = document.getElementById('fitScreen');
  if (fitScreen) fitScreen.addEventListener('click', fitToScreen);
  var fillScreen = document.getElementById('fillScreen');
  if (fillScreen) fillScreen.addEventListener('click', fillScreen);
  var actualSize = document.getElementById('actualSize');
  if (actualSize) actualSize.addEventListener('click', actualSize);
  
  // Anchor buttons
  document.querySelectorAll('.anchor-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      settings.anchor = anchors.indexOf(this.dataset.anchor);
      applyFitMode();
    });
  });
  
  // Crop anchor buttons
  document.querySelectorAll('#cropAnchorGrid .anchor-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      settings.cropAnchor = anchors.indexOf(this.dataset.anchor);
      apply();
    });
  });
  
  // Zoom limits
  var minZoom = document.getElementById('minZoom');
  if (minZoom) minZoom.addEventListener('input', function() { settings.minZoom = +this.value; if (els.minZoomVal) els.minZoomVal.textContent = this.value + '%'; apply(); pushHistory(); });
  var maxZoom = document.getElementById('maxZoom');
  if (maxZoom) maxZoom.addEventListener('input', function() { settings.maxZoom = +this.value; if (els.maxZoomVal) els.maxZoomVal.textContent = this.value + '%'; apply(); pushHistory(); });
  var resetZoomLimits = document.getElementById('resetZoomLimits');
  if (resetZoomLimits) resetZoomLimits.addEventListener('click', resetZoomLimits);
  
  // Transition
  var transitionDur = document.getElementById('transitionDur');
  if (transitionDur) transitionDur.addEventListener('input', function() { settings.transitionDur = +this.value; if (els.transitionDurVal) els.transitionDurVal.textContent = this.value + 'ms'; });
  var transitionEase = document.getElementById('transitionEase');
  if (transitionEase) transitionEase.addEventListener('change', function() { settings.transitionEase = this.value; });
  
  // Crop
  var enableCrop = document.getElementById('enableCrop');
  if (enableCrop) enableCrop.addEventListener('click', function() {
    settings.cropEnabled = !settings.cropEnabled;
    if (settings.cropEnabled) settings.fitMode = 8;
    apply(); updateDisplay(); pushHistory();
  });
  var applyCrop = document.getElementById('applyCrop');
  if (applyCrop) applyCrop.addEventListener('click', function() {
    settings.cropEnabled = false;
    // Apply crop by adjusting zoom/pan
    var W = window.innerWidth, H = window.innerHeight;
    var cropLeft = (settings.cropX / 100) * dispW;
    var cropTop = (settings.cropY / 100) * dispH;
    var cropWidth = (settings.cropW / 100) * dispW;
    var cropHeight = (settings.cropH / 100) * dispH;
    var scaleX = W / cropWidth;
    var scaleY = H / cropHeight;
    var scale = Math.max(scaleX, scaleY) * 100;
    zoomTo(scale, W/2, H/2);
    pushHistory();
  });
  var cancelCrop = document.getElementById('cancelCrop');
  if (cancelCrop) cancelCrop.addEventListener('click', function() {
    settings.cropEnabled = false;
    settings.fitMode = 0;
    apply(); updateDisplay(); pushHistory();
  });
  var resetCrop = document.getElementById('resetCrop');
  if (resetCrop) resetCrop.addEventListener('click', function() {
    settings.cropX = 0; settings.cropY = 0; settings.cropW = 100; settings.cropH = 100;
    var cx = document.getElementById('cropX'); var cy = document.getElementById('cropY');
    var cw = document.getElementById('cropW'); var ch = document.getElementById('cropH');
    if (cx) cx.value = 0; if (cy) cy.value = 0; if (cw) cw.value = 100; if (ch) ch.value = 100;
    if (els.cropXVal) els.cropXVal.textContent = '0%'; if (els.cropYVal) els.cropYVal.textContent = '0%'; if (els.cropWVal) els.cropWVal.textContent = '100%'; if (els.cropHVal) els.cropHVal.textContent = '100%';
    apply(); pushHistory();
  });
  var cropX = document.getElementById('cropX');
  if (cropX) cropX.addEventListener('input', function() { settings.cropX = +this.value; if (els.cropXVal) els.cropXVal.textContent = this.value + '%'; apply(); });
  var cropY = document.getElementById('cropY');
  if (cropY) cropY.addEventListener('input', function() { settings.cropY = +this.value; if (els.cropYVal) els.cropYVal.textContent = this.value + '%'; apply(); });
  var cropW = document.getElementById('cropW');
  if (cropW) cropW.addEventListener('input', function() { settings.cropW = +this.value; if (els.cropWVal) els.cropWVal.textContent = this.value + '%'; apply(); });
  var cropH = document.getElementById('cropH');
  if (cropH) cropH.addEventListener('input', function() { settings.cropH = +this.value; if (els.cropHVal) els.cropHVal.textContent = this.value + '%'; apply(); });
  
  // Effects
  ['brightness','contrast','saturation','hueRotate','blur','opacity','sepia','grayscale','invert'].forEach(function(key) {
    var el = document.getElementById(key); var valEl = document.getElementById(key + 'Val');
    if (el) el.addEventListener('input', function() { settings[key] = +this.value; if (valEl) valEl.textContent = this.value + (key === 'blur' ? 'px' : key === 'hueRotate' ? '°' : '%'); apply(); });
  });
  var resetEffects = document.getElementById('resetEffects');
  if (resetEffects) resetEffects.addEventListener('click', resetEffectsOnly);
  
  // Motion
  var motion = document.getElementById('motion');
  if (motion) motion.addEventListener('input', function() { settings.motion = +this.value; if (els.motionVal) els.motionVal.textContent = this.value + '%'; startMotion(); });
  var motionSpeed = document.getElementById('motionSpeed');
  if (motionSpeed) motionSpeed.addEventListener('input', function() { settings.motionSpeed = +this.value; if (els.motionSpeedVal) els.motionSpeedVal.textContent = this.value + '%'; });
  var motionZoom = document.getElementById('motionZoom');
  if (motionZoom) motionZoom.addEventListener('input', function() { settings.motionZoom = +this.value; if (els.motionZoomVal) els.motionZoomVal.textContent = this.value + '%'; });
  var parallaxDepth = document.getElementById('parallaxDepth');
  if (parallaxDepth) parallaxDepth.addEventListener('input', function() { settings.parallaxDepth = +this.value; if (els.parallaxDepthVal) els.parallaxDepthVal.textContent = this.value + '%'; });
  var parallaxSmooth = document.getElementById('parallaxSmooth');
  if (parallaxSmooth) parallaxSmooth.addEventListener('input', function() { settings.parallaxSmooth = +this.value; if (els.parallaxSmoothVal) els.parallaxSmoothVal.textContent = this.value + '%'; });
  var resetMotion = document.getElementById('resetMotion');
  if (resetMotion) resetMotion.addEventListener('click', resetMotionOnly);
  
  function startMotion() {
    if (motionAnimId) return;
    motionPhase = 0;
    function animate() {
      if (settings.motion === 0) { motionAnimId = 0; return; }
      motionPhase += (settings.motionSpeed / 100) * 0.001;
      var scale = 1 + (settings.motion / 100) * ((settings.motionZoom - 100) / 100) * Math.sin(motionPhase);
      var panX = (settings.motion / 100) * 50 * Math.cos(motionPhase * 0.7);
      var panY = (settings.motion / 100) * 50 * Math.sin(motionPhase * 1.3);
      var oldScale = settings.scale;
      settings.scale = settings.scale * scale;
      settings.posX += panX;
      settings.posY += panY;
      clampPosition();
      render();
      motionAnimId = requestAnimationFrame(animate);
    }
    motionAnimId = requestAnimationFrame(animate);
  }
  
  // Sound
  var soundMode = document.getElementById('soundMode');
  if (soundMode) soundMode.addEventListener('change', function() { settings.soundscape = +this.value; if (settings.soundscape === 0) stopSound(); else if (audioOn) ensureAudioContext().then(buildSoundscape).catch(stopSound); updateDisplay(); });
  var volume = document.getElementById('volume');
  if (volume) volume.addEventListener('input', function() { settings.volume = +this.value; var vv = document.getElementById('volumeVal'); if (vv) vv.textContent = this.value + '%'; if (masterGain && audioContext && audioOn) masterGain.gain.setTargetAtTime((settings.volume / 100) * 0.7, audioContext.currentTime, 0.12); });
  var soundToggle = document.getElementById('soundToggle');
  if (soundToggle) soundToggle.addEventListener('click', function() { if (audioOn) stopSound(); else turnSoundOn(); });
  
  // Overlays
  var gridOverlay = document.getElementById('gridOverlay');
  if (gridOverlay) gridOverlay.addEventListener('change', function() { settings.gridOverlay = +this.value; updateGridOverlay(); });
  var showInfo = document.getElementById('showInfo');
  if (showInfo) showInfo.addEventListener('change', function() { settings.showInfo = this.checked; document.body.classList.toggle('show-info', settings.showInfo); updateInfoBadge(); });
  var showFocusMarker = document.getElementById('showFocusMarker');
  if (showFocusMarker) showFocusMarker.addEventListener('change', function() { settings.showFocusMarker = this.checked; updateFocusMarker(); });
  var gridOpacity = document.getElementById('gridOpacity');
  if (gridOpacity) gridOpacity.addEventListener('input', function() { settings.gridOpacity = +this.value; if (els.gridOpacityVal) els.gridOpacityVal.textContent = this.value + '%'; updateGridOverlay(); });
  
  // Advanced
  var pixelPerfect = document.getElementById('pixelPerfect');
  if (pixelPerfect) pixelPerfect.addEventListener('change', function() { settings.pixelPerfect = this.checked; });
  var snapEdges = document.getElementById('snapEdges');
  if (snapEdges) snapEdges.addEventListener('change', function() { settings.snapEdges = this.checked; });
  var snapCenter = document.getElementById('snapCenter');
  if (snapCenter) snapCenter.addEventListener('change', function() { settings.snapCenter = this.checked; });
  var autoFitResize = document.getElementById('autoFitResize');
  if (autoFitResize) autoFitResize.addEventListener('change', function() { settings.autoFitResize = this.checked; if (settings.autoFitResize) setupResizeHandler(); else window.removeEventListener('resize', onResize); });
  var invertWheel = document.getElementById('invertWheel');
  if (invertWheel) invertWheel.addEventListener('change', function() { settings.invertWheel = this.checked; });
  var wheelStep = document.getElementById('wheelStep');
  if (wheelStep) wheelStep.addEventListener('input', function() { settings.wheelStep = +this.value; if (els.wheelStepVal) els.wheelStepVal.textContent = this.value + '%'; });
  var fineStep = document.getElementById('fineStep');
  if (fineStep) fineStep.addEventListener('input', function() { settings.fineStep = +this.value; if (els.fineStepVal) els.fineStepVal.textContent = this.value + '%'; });
  var touchSensitivity = document.getElementById('touchSensitivity');
  if (touchSensitivity) touchSensitivity.addEventListener('input', function() { settings.touchSensitivity = +this.value; if (els.touchSensitivityVal) els.touchSensitivityVal.textContent = this.value + '%'; });
  
  var exportView = document.getElementById('exportView');
  if (exportView) exportView.addEventListener('click', function() { exportCurrentView(); });
  var copySettings = document.getElementById('copySettings');
  if (copySettings) copySettings.addEventListener('click', function() { copySettingsToClipboard(); });
  
  function exportCurrentView() {
    // Create a canvas with current view
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    var scale = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * scale;
    canvas.height = window.innerHeight * scale;
    ctx.scale(scale, scale);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.drawImage(img, 0, 0, dispW, dispH, 
      (window.innerWidth - dispW) / 2 + settings.posX,
      (window.innerHeight - dispH) / 2 + settings.posY,
      dispW, dispH);
    var link = document.createElement('a');
    link.download = 'wicked-wallpaper-view-' + Date.now() + '.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  }
  
  function copySettingsToClipboard() {
    var exportObj = {
      scale: settings.scale, posX: Math.round(settings.posX), posY: Math.round(settings.posY),
      fitMode: settings.fitMode, anchor: settings.anchor, aspectRatio: settings.aspectRatio,
      rotation: settings.rotation, perspX: settings.perspX, perspY: settings.perspY,
      flipH: settings.flipH, flipV: settings.flipV,
      crop: settings.cropEnabled ? { x: settings.cropX, y: settings.cropY, w: settings.cropW, h: settings.cropH } : null,
      brightness: settings.brightness, contrast: settings.contrast, saturation: settings.saturation,
      hueRotate: settings.hueRotate, blur: settings.blur, opacity: settings.opacity,
      sepia: settings.sepia, grayscale: settings.grayscale, invert: settings.invert,
      motion: settings.motion, parallaxDepth: settings.parallaxDepth,
      minZoom: settings.minZoom, maxZoom: settings.maxZoom,
      transitionDur: settings.transitionDur, transitionEase: settings.transitionEase
    };
    navigator.clipboard.writeText(JSON.stringify(exportObj, null, 2)).then(function() {
      alert('Settings copied to clipboard!');
    });
  }
  
  // Presets
  document.querySelectorAll('.preset-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var p = this.dataset.preset;
      if (p === 'fit') { settings.fitMode = 0; settings.scale = 100; settings.posX = 0; settings.posY = 0; }
      else if (p === 'fill') { settings.fitMode = 2; settings.scale = 100; }
      else if (p === '100') { settings.scale = 100; settings.posX = 0; settings.posY = 0; }
      else if (p === '200') { settings.scale = 200; }
      else if (p === 'custom') { try { var cp = JSON.parse(settings.customPreset); Object.assign(settings, cp); } catch(_) {} }
      document.querySelectorAll('.preset-btn').forEach(function(b) { b.classList.toggle('active', b.dataset.preset === this.dataset.preset); });
      apply(); pushHistory();
    });
  });
  var savePreset = document.getElementById('savePreset');
  if (savePreset) savePreset.addEventListener('click', function() {
    var preset = { scale: settings.scale, posX: settings.posX, posY: settings.posY, fitMode: settings.fitMode, anchor: settings.anchor, aspectRatio: settings.aspectRatio, rotation: settings.rotation, flipH: settings.flipH, flipV: settings.flipV, cropEnabled: settings.cropEnabled, cropX: settings.cropX, cropY: settings.cropY, cropW: settings.cropW, cropH: settings.cropH };
    settings.customPreset = JSON.stringify(preset);
    if (els.customPreset) els.customPreset.value = settings.customPreset;
    saveViewState();
    alert('Custom preset saved!');
  });
  var deletePreset = document.getElementById('deletePreset');
  if (deletePreset) deletePreset.addEventListener('click', function() {
    settings.customPreset = '{}';
    saveViewState();
    alert('Custom preset deleted.');
  });
  
  // Reset buttons
  var resetScale = document.getElementById('resetScale');
  if (resetScale) resetScale.addEventListener('click', function() { settings.scale = 100; var s = document.getElementById('scale'); var sn = document.getElementById('scaleNum'); if (s) s.value = 100; if (sn) sn.value = 100; apply(); pushHistory(); });
  var resetPan = document.getElementById('resetPan');
  if (resetPan) resetPan.addEventListener('click', resetPanOnly);
  var resetAll = document.getElementById('resetAll');
  if (resetAll) resetAll.addEventListener('click', resetAll);
  var resetRotation = document.getElementById('resetRotation');
  if (resetRotation) resetRotation.addEventListener('click', function() { settings.rotation = 0; var r = document.getElementById('rotation'); var rn = document.getElementById('rotationNum'); if (r) r.value = 0; if (rn) rn.value = 0; apply(); pushHistory(); });
  var resetZoomLimitsBtn = document.getElementById('resetZoomLimits');
  if (resetZoomLimitsBtn) resetZoomLimitsBtn.addEventListener('click', resetZoomLimits);
  
  // Undo/Redo
  var undoBtn = document.getElementById('undoBtn');
  if (undoBtn) undoBtn.addEventListener('click', undo);
  var redoBtn = document.getElementById('redoBtn');
  if (redoBtn) redoBtn.addEventListener('click', redo);
  
  // UI control
  var collapseBtn = document.getElementById('collapseBtn');
  if (collapseBtn) collapseBtn.addEventListener('click', function() {
    collapsed = !collapsed;
    document.body.classList.toggle('controls-collapsed', collapsed);
    this.textContent = collapsed ? '▲' : '▼';
    saveControlLayout();
  });
  
  var minimizeBtn = document.getElementById('minimizeBtn');
  if (minimizeBtn) minimizeBtn.addEventListener('click', function() {
    document.body.classList.add('controls-minimized');
    saveControlLayout();
  });
  var restoreControlsBtn = document.getElementById('restoreControls');
  if (restoreControlsBtn) restoreControlsBtn.addEventListener('click', function() {
    document.body.classList.remove('controls-minimized');
    positionControls(controlLeft, controlTop);
    saveControlLayout();
  });
  
  // Panel collapse/expand
  document.querySelectorAll('.panel-header').forEach(function(h) {
    h.addEventListener('click', function() {
      var panel = this.closest('.panel');
      panel.classList.toggle('collapsed');
      var toggle = this.querySelector('.panel-toggle');
      if (toggle) toggle.style.transform = panel.classList.contains('collapsed') ? 'rotate(-90deg)' : 'rotate(0deg)';
    });
  });
  
  // Image drag to pan
  img.addEventListener('pointerdown', function(e) {
    if (e.button !== 0) return;
    if (settings.cropEnabled) {
      startCropSelection(e);
      return;
    }
    e.preventDefault();
    imgDragging = true;
    imgDragPointerId = e.pointerId;
    imgDragStart = { x: e.clientX, y: e.clientY };
    panStartX = settings.posX;
    panStartY = settings.posY;
    document.body.classList.add('controls-visible');
    if (img.setPointerCapture) img.setPointerCapture(e.pointerId);
  });
  
  function startCropSelection(e) {
    cropSelecting = true;
    cropStart = { x: e.clientX, y: e.clientY };
    var sel = document.getElementById('selectionBox');
    if (sel) { sel.style.display = 'block'; sel.style.left = e.clientX + 'px'; sel.style.top = e.clientY + 'px'; sel.style.width = '0px'; sel.style.height = '0px'; }
    document.body.classList.add('controls-visible');
  }
  
  img.addEventListener('wheel', function(e) {
    e.preventDefault();
    var step = e.shiftKey ? settings.fineStep : settings.wheelStep;
    if (settings.invertWheel) step = -step;
    var factor = e.deltaY > 0 ? (100 - step) / 100 : (100 + step) / 100;
    var newScale = clamp(settings.scale * factor, 1, 5000);
    if (newScale === settings.scale) return;
    zoomTo(newScale, e.clientX, e.clientY);
  }, { passive: false });
  
  img.addEventListener('dblclick', resetAll);
  
  window.addEventListener('pointermove', function(e) {
    if (dragging && e.pointerId === dragPointerId && dragStart) {
      positionControls(dragStart.left + e.clientX - dragStart.x, dragStart.top + e.clientY - dragStart.y);
      document.body.classList.add('controls-visible');
      return;
    }
    if (imgDragging && e.pointerId === imgDragPointerId && imgDragStart) {
      var dx = e.clientX - imgDragStart.x;
      var dy = e.clientY - imgDragStart.y;
      settings.posX = panStartX + dx;
      settings.posY = panStartY + dy;
      var snapped = applySnap(settings.posX, settings.posY);
      settings.posX = snapped.x;
      settings.posY = snapped.y;
      clampPosition();
      render();
      updateDisplay();
      document.body.classList.add('controls-visible');
      return;
    }
    if (cropSelecting && cropStart) {
      var sel = document.getElementById('selectionBox');
      var left = Math.min(cropStart.x, e.clientX);
      var top = Math.min(cropStart.y, e.clientY);
      var width = Math.abs(e.clientX - cropStart.x);
      var height = Math.abs(e.clientY - cropStart.y);
      if (sel) { sel.style.left = left + 'px'; sel.style.top = top + 'px'; sel.style.width = width + 'px'; sel.style.height = height + 'px'; }
      return;
    }
    revealControls();
  }, { passive: false });
  
  window.addEventListener('pointerup', function(e) {
    if (dragging && e.pointerId === dragPointerId) {
      dragging = false; dragPointerId = null; dragStart = null;
      document.body.classList.remove('controls-dragging');
      saveControlLayout();
      revealControls();
      return;
    }
    if (imgDragging && e.pointerId === imgDragPointerId) {
      imgDragging = false; imgDragPointerId = null; imgDragStart = null;
      saveViewState();
      pushHistory();
      revealControls();
      return;
    }
    if (cropSelecting) {
      cropSelecting = false;
      var sel = document.getElementById('selectionBox');
      if (sel && sel.offsetWidth > 10 && sel.offsetHeight > 10) {
        var stage = document.getElementById('stage');
        var stageRect = stage.getBoundingClientRect();
        var selRect = sel.getBoundingClientRect();
        var relX = (selRect.left - stageRect.left) / dispW * 100;
        var relY = (selRect.top - stageRect.top) / dispH * 100;
        var relW = selRect.width / dispW * 100;
        var relH = selRect.height / dispH * 100;
        settings.cropX = clamp(relX, 0, 99);
        settings.cropY = clamp(relY, 0, 99);
        settings.cropW = clamp(relW, 1, 100 - settings.cropX);
        settings.cropH = clamp(relH, 1, 100 - settings.cropY);
        var cx = document.getElementById('cropX'); var cy = document.getElementById('cropY');
        var cw = document.getElementById('cropW'); var ch = document.getElementById('cropH');
        if (cx) cx.value = settings.cropX; if (cy) cy.value = settings.cropY; if (cw) cw.value = settings.cropW; if (ch) ch.value = settings.cropH;
        if (els.cropXVal) els.cropXVal.textContent = Math.round(settings.cropX) + '%';
        if (els.cropYVal) els.cropYVal.textContent = Math.round(settings.cropY) + '%';
        if (els.cropWVal) els.cropWVal.textContent = Math.round(settings.cropW) + '%';
        if (els.cropHVal) els.cropHVal.textContent = Math.round(settings.cropH) + '%';
        settings.fitMode = 8;
        apply(); updateDisplay(); pushHistory();
      }
      if (sel) sel.style.display = 'none';
      cropStart = null;
      revealControls();
      return;
    }
  });
  
  // Touch handling for pinch zoom
  img.addEventListener('touchstart', function(e) {
    if (e.touches.length === 2) {
      e.preventDefault();
      var t1 = e.touches[0], t2 = e.touches[1];
      var dx = t1.clientX - t2.clientX;
      var dy = t1.clientY - t2.clientY;
      lastTouchDist = Math.sqrt(dx * dx + dy * dy);
      lastTouchCenter = { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };
    }
  }, { passive: false });
  
  img.addEventListener('touchmove', function(e) {
    if (e.touches.length === 2 && lastTouchDist > 0) {
      e.preventDefault();
      var t1 = e.touches[0], t2 = e.touches[1];
      var dx = t1.clientX - t2.clientX;
      var dy = t1.clientY - t2.clientY;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var factor = dist / lastTouchDist;
      var sensitivity = settings.touchSensitivity / 100;
      var newScale = clamp(settings.scale * (1 + (factor - 1) * sensitivity), 1, 5000);
      if (newScale !== settings.scale) {
        zoomTo(newScale, lastTouchCenter.x, lastTouchCenter.y);
      }
      lastTouchDist = dist;
      lastTouchCenter = { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };
    } else if (e.touches.length === 1 && !cropSelecting) {
      // Single finger pan
      var touch = e.touches[0];
      if (!imgDragStart) {
        imgDragStart = { x: touch.clientX, y: touch.clientY };
        panStartX = settings.posX;
        panStartY = settings.posY;
      }
      var dx = touch.clientX - imgDragStart.x;
      var dy = touch.clientY - imgDragStart.y;
      settings.posX = panStartX + dx;
      settings.posY = panStartY + dy;
      clampPosition();
      render();
      updateDisplay();
    }
  }, { passive: false });
  
  img.addEventListener('touchend', function(e) {
    lastTouchDist = 0;
    lastTouchCenter = null;
    imgDragStart = null;
    saveViewState();
    pushHistory();
  });
  
  // Keyboard shortcuts
  window.addEventListener('keydown', function(e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); if (e.ctrlKey || e.metaKey) redo(); else resetAll(); }
    else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); settings.fitMode = (settings.fitMode + 1) % fits.length; applyFitMode(); }
    else if (e.key === ' ') { e.preventDefault(); if (audioOn) stopSound(); else turnSoundOn(); }
    else if (e.key === 'm' || e.key === 'M') { document.body.classList.toggle('controls-minimized'); saveControlLayout(); }
    else if (e.key === 'c' || e.key === 'C') { collapsed = !collapsed; document.body.classList.toggle('controls-collapsed', collapsed); var cb = document.getElementById('collapseBtn'); if (cb) cb.textContent = collapsed ? '▲' : '▼'; saveControlLayout(); }
    else if (e.key === 'g' || e.key === 'G') { e.preventDefault(); settings.gridOverlay = (settings.gridOverlay + 1) % 5; if (els.gridOverlay) els.gridOverlay.value = settings.gridOverlay; updateGridOverlay(); }
    else if (e.key === 'i' || e.key === 'I') { e.preventDefault(); settings.showInfo = !settings.showInfo; if (els.showInfo) els.showInfo.checked = settings.showInfo; document.body.classList.toggle('show-info', settings.showInfo); updateInfoBadge(); }
    else if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); if (e.ctrlKey || e.metaKey) { if (e.shiftKey) redo(); else undo(); } else { var ec = document.getElementById('enableCrop'); if (ec) ec.click(); } }
    else if (e.key === 'x' || e.key === 'X') { e.preventDefault(); var ac = document.getElementById('applyCrop'); if (ac && ac.style.display !== 'none') ac.click(); }
    else if (e.key === '0') { e.preventDefault(); actualSize(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); var step = e.shiftKey ? settings.fineStep : settings.wheelStep; settings.scale = clamp(settings.scale * (1 + step / 100), 1, 5000); apply(); pushHistory(); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); var step = e.shiftKey ? settings.fineStep : settings.wheelStep; settings.scale = clamp(settings.scale * (1 - step / 100), 1, 5000); apply(); pushHistory(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); var step = e.shiftKey ? 1 : 10; settings.posX = clamp(settings.posX - step, -10000, 10000); apply(); pushHistory(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); var step = e.shiftKey ? 1 : 10; settings.posX = clamp(settings.posX + step, -10000, 10000); apply(); pushHistory(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); var step = e.shiftKey ? 1 : 10; settings.posY = clamp(settings.posY - step, -10000, 10000); apply(); pushHistory(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); var step = e.shiftKey ? 1 : 10; settings.posY = clamp(settings.posY + step, -10000, 10000); apply(); pushHistory(); }
    else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); exportCurrentView(); }
  });
  
  function revealControls() {
    if (document.body.classList.contains('controls-minimized')) return;
    document.body.classList.add('controls-visible');
    if (hideTimer) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(function() {
      if (!dragging && !imgDragging) document.body.classList.remove('controls-visible');
    }, 3000);
  }
  
  function setupResizeHandler() {
    window.removeEventListener('resize', onResize);
    window.addEventListener('resize', onResize);
  }
  
  function onResize() {
    if (settings.autoFitResize) {
      computeLayout();
      render();
      updateDisplay();
    }
    var rect = controls.getBoundingClientRect();
    var maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    var maxTop = Math.max(8, window.innerHeight - rect.height - 76);
    controlLeft = clamp(controlLeft, 8, maxLeft);
    controlTop = clamp(controlTop, 8, maxTop);
    controls.style.left = controlLeft + 'px';
    controls.style.top = controlTop + 'px';
  }
  
  // Controls drag
  var dragHandle = document.getElementById('dragHandle');
  if (dragHandle) dragHandle.addEventListener('pointerdown', function(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    var rect = controls.getBoundingClientRect();
    dragging = true; dragPointerId = e.pointerId;
    dragStart = { x: e.clientX, y: e.clientY, left: rect.left, top: rect.top };
    document.body.classList.add('controls-visible', 'controls-dragging');
    if (hideTimer) window.clearTimeout(hideTimer);
    if (dragHandle.setPointerCapture) dragHandle.setPointerCapture(e.pointerId);
  });
  
  window.addEventListener('pointermove', function(e) {
    if (dragging && e.pointerId === dragPointerId && dragStart) {
      positionControls(dragStart.left + e.clientX - dragStart.x, dragStart.top + e.clientY - dragStart.y);
      document.body.classList.add('controls-visible');
      return;
    }
    revealControls();
  }, { passive: false });
  
  window.addEventListener('pointerup', function(e) {
    if (dragging && e.pointerId === dragPointerId) {
      dragging = false; dragPointerId = null; dragStart = null;
      document.body.classList.remove('controls-dragging');
      saveControlLayout();
      revealControls();
    }
  });
  
  // Parallax mouse tracking
  window.addEventListener('mousemove', function(e) {
    if (settings.parallaxDepth === 0) return;
    var W = window.innerWidth, H = window.innerHeight;
    var maxOffset = (settings.parallaxDepth / 100) * 100;
    parallaxTargetX = ((e.clientX / W) - 0.5) * maxOffset * 2;
    parallaxTargetY = ((e.clientY / H) - 0.5) * maxOffset * 2;
  });
  
  // Parallax smooth interpolation
  function animateParallax() {
    if (settings.parallaxDepth > 0) {
      var smooth = settings.parallaxSmooth / 100;
      parallaxCurrentX = lerp(parallaxCurrentX, parallaxTargetX, 1 - Math.pow(smooth, 0.1));
      parallaxCurrentY = lerp(parallaxCurrentY, parallaxTargetY, 1 - Math.pow(smooth, 0.1));
      render();
    }
    requestAnimationFrame(animateParallax);
  }
  animateParallax();
  
  // Lively property listener
  window.livelyPropertyListener = function(name, value) {
    if (name in settings) {
      var num = Number(value);
      if (!isNaN(num)) settings[name] = clamp(num, 0, 10000);
      else settings[name] = value;
      apply(); return;
    }
    if (name === 'lockAspect') { settings.lockAspect = value === true || value === 'true'; apply(); return; }
    if (name === 'flipH') { settings.flipH = value === true || value === 'true'; apply(); return; }
    if (name === 'flipV') { settings.flipV = value === true || value === 'true'; apply(); return; }
    if (name === 'cropEnabled') { settings.cropEnabled = value === true || value === 'true'; apply(); return; }
  };
  
  // Initialize
  loadControlLayout();
  pushHistory(); // Initial state
  img.addEventListener('load', imageLoaded);
  img.addEventListener('error', imageFailed);
  if (img.complete) imageLoaded();
})();
""";

    }
}