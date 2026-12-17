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
      width: 340px; max-height: calc(100vh - 28px);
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
    .row.label-first > label { min-width: 90px; flex-shrink: 0; opacity: .8; font-size: 12px; }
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
    .value-display { min-width: 48px; text-align: right; font-variant-numeric: tabular-nums; opacity: .9; font-size: 12px; }
    .section-divider { height: 1px; background: rgba(255,255,255,.08); margin: 4px 0; }
    .preset-bar { display: flex; gap: 4px; flex-wrap: wrap; }
    .preset-btn { flex: 1; min-width: 0; padding: 6px 8px; font-size: 11px; background: rgba(255,255,255,.08); }
    .preset-btn:hover { background: rgba(255,255,255,.15); }
    .preset-btn.active { background: #3b82f6; color: #fff; }
    .anchor-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
    .anchor-btn { aspect-ratio: 1; border: 1px solid rgba(255,255,255,.16); border-radius: 6px; background: rgba(255,255,255,.08); display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: 14px; }
    .anchor-btn:hover { background: rgba(255,255,255,.15); }
    .anchor-btn.active { background: #3b82f6; border-color: #3b82f6; color: #fff; }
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
    @media (max-width: 560px) {
      #controls { left: 10px; right: 10px; width: auto; top: calc(env(safe-area-inset-top, 0px) + 10px); max-width: none; }
      #restoreControls { top: calc(env(safe-area-inset-top, 0px) + 10px); right: 10px; }
      .row.label-first > label { min-width: 70px; }
      .anchor-grid { gap: 3px; }
    }
    @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
    @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: .5; } }
    .highlight { animation: pulse 1s ease-in-out 2; }
  </style>
</head>
<body>
  <div id="backdrop" aria-hidden="true"></div>
  <div id="stage"><img id="photo" src="{SRC}" alt="" decoding="async"></div>
  <div id="marquee" aria-hidden="true"></div>
  <div class="vignette" aria-hidden="true"></div>
  <div id="imageError" role="alert">This picture could not be decoded. Try re-importing the original file.</div>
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
          <label>Scale X</label>
          <input type="range" id="scaleX" min="1" max="2000" step="1" value="100" aria-label="Scale X">
          <div class="row" style="gap:4px;">
            <input type="number" id="scaleXNum" min="1" max="2000" step="1" value="100" aria-label="Scale X value">
            <div class="num-stepper"><button type="button" data-step="1" data-target="scaleXNum">▲</button><button type="button" data-step="-1" data-target="scaleXNum">▼</button></div>
          </div>
        </div>
        <div class="row label-first grow">
          <label>Scale Y</label>
          <input type="range" id="scaleY" min="1" max="2000" step="1" value="100" aria-label="Scale Y">
          <div class="row" style="gap:4px;">
            <input type="number" id="scaleYNum" min="1" max="2000" step="1" value="100" aria-label="Scale Y value">
            <div class="num-stepper"><button type="button" data-step="1" data-target="scaleYNum">▲</button><button type="button" data-step="-1" data-target="scaleYNum">▼</button></div>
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
          <input type="range" id="panX" min="-5000" max="5000" step="1" value="0" aria-label="Pan X">
          <div class="row" style="gap:4px;">
            <input type="number" id="panXNum" min="-5000" max="5000" step="1" value="0" aria-label="Pan X value">
            <div class="num-stepper"><button type="button" data-step="10" data-target="panXNum">▲</button><button type="button" data-step="-10" data-target="panXNum">▼</button></div>
          </div>
        </div>
        <div class="row label-first grow">
          <label>Pan Y</label>
          <input type="range" id="panY" min="-5000" max="5000" step="1" value="0" aria-label="Pan Y">
          <div class="row" style="gap:4px;">
            <input type="number" id="panYNum" min="-5000" max="5000" step="1" value="0" aria-label="Pan Y value">
            <div class="num-stepper"><button type="button" data-step="10" data-target="panYNum">▲</button><button type="button" data-step="-10" data-target="panYNum">▼</button></div>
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
          <label>Min Zoom</label>
          <input type="range" id="minZoom" min="1" max="100" step="1" value="5" aria-label="Minimum zoom %">
          <span class="value-display" id="minZoomVal">5%</span>
        </div>
        <div class="row label-first grow">
          <label>Max Zoom</label>
          <input type="range" id="maxZoom" min="100" max="2000" step="1" value="2000" aria-label="Maximum zoom %">
          <span class="value-display" id="maxZoomVal">2000%</span>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="resetZoomLimits" title="Reset zoom limits" aria-label="Reset zoom limits">⟲ Reset Limits</button>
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
          <label>Blur</label>
          <input type="range" id="blur" min="0" max="100" step="1" value="28" aria-label="Backdrop blur">
          <span class="value-display" id="blurVal">28px</span>
        </div>
        <div class="row label-first grow">
          <label>Opacity</label>
          <input type="range" id="opacity" min="0" max="100" step="1" value="100" aria-label="Image opacity">
          <span class="value-display" id="opacityVal">100%</span>
        </div>
        <div class="row">
          <label></label>
          <button type="button" id="resetEffects" title="Reset effects" aria-label="Reset effects">⟲ Reset Effects</button>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" data-panel="motion">
        <span class="panel-title"><span class="panel-icon">⟳</span>Motion</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-body">
        <div class="row label-first grow">
          <label>Ken Burns</label>
          <input type="range" id="motion" min="0" max="100" step="1" value="35" aria-label="Motion intensity">
          <span class="value-display" id="motionVal">35%</span>
        </div>
        <div class="row label-first grow">
          <label>Speed</label>
          <input type="range" id="motionSpeed" min="10" max="300" step="1" value="100" aria-label="Motion speed">
          <span class="value-display" id="motionSpeedVal">100%</span>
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
        <div>Shift+Wheel: Pan horizontal</div>
        <div>Ctrl+Wheel: Pan vertical</div>
        <div>R: Reset all</div>
        <div>F: Cycle fit modes</div>
        <div>Space: Play/Pause sound</div>
        <div>M: Minimize/Expand</div>
        <div>C: Collapse/Expand panels</div>
        <div>0: Actual size (1:1)</div>
        <div>+/-: Zoom in/out</div>
        <div>Arrows: Pan</div>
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
      "scaleX": { "text": "Scale X", "type": "slider", "value": 100, "min": 1, "max": 2000, "step": 1 },
      "scaleY": { "text": "Scale Y", "type": "slider", "value": 100, "min": 1, "max": 2000, "step": 1 },
      "lockAspect": { "text": "Lock aspect", "type": "checkbox", "value": true },
      "panX": { "text": "Pan X", "type": "slider", "value": 0, "min": -5000, "max": 5000, "step": 1 },
      "panY": { "text": "Pan Y", "type": "slider", "value": 0, "min": -5000, "max": 5000, "step": 1 },
      "rotation": { "text": "Rotation", "type": "slider", "value": 0, "min": 0, "max": 360, "step": 1 },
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
        "items": ["Cover", "Contain", "Fill", "Center", "Tile", "Fit Width", "Fit Height", "Smart Fit"]
      },
      "anchor": {
        "text": "Anchor",
        "type": "dropdown",
        "value": 4,
        "items": ["Top-Left", "Top-Center", "Top-Right", "Middle-Left", "Center", "Middle-Right", "Bottom-Left", "Bottom-Center", "Bottom-Right"]
      },
      "minZoom": { "text": "Min Zoom", "type": "slider", "value": 5, "min": 1, "max": 100, "step": 1 },
      "maxZoom": { "text": "Max Zoom", "type": "slider", "value": 2000, "min": 100, "max": 2000, "step": 1 }
    }
  },
  "effects": {
    "text": "Effects",
    "type": "group",
    "children": {
      "brightness": { "text": "Brightness", "type": "slider", "value": 100, "min": 10, "max": 200, "step": 1 },
      "contrast": { "text": "Contrast", "type": "slider", "value": 100, "min": 0, "max": 200, "step": 1 },
      "saturation": { "text": "Saturation", "type": "slider", "value": 100, "min": 0, "max": 200, "step": 1 },
      "blur": { "text": "Backdrop blur", "type": "slider", "value": 28, "min": 0, "max": 100, "step": 1 },
      "opacity": { "text": "Opacity", "type": "slider", "value": 100, "min": 0, "max": 100, "step": 1 }
    }
  },
  "motion": {
    "text": "Motion",
    "type": "group",
    "children": {
      "motion": { "text": "Ken Burns", "type": "slider", "value": 35, "min": 0, "max": 100, "step": 1 },
      "motionSpeed": { "text": "Speed", "type": "slider", "value": 100, "min": 10, "max": 300, "step": 1 }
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
/* Wicked imported-image-wrapper v8 - Fixed sizing & zoom */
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
  var fits = ['cover', 'contain', 'fill', 'center', 'tile', 'fit-width', 'fit-height', 'smart'];
  var anchors = ['tl','tc','tr','ml','cc','mr','bl','bc','br'];
  var soundNames = ['Off', 'Rain', 'Wind', 'Thunder', 'Fire', 'Ocean', 'Forest', 'Cafe', 'White Noise', 'Pink Noise', 'Brown Noise'];
  
  // Settings with all new controls
  var settings = {
    fitMode: 0, anchor: 4,
    scaleX: 100, scaleY: 100, lockAspect: true,
    panX: 0, panY: 0,
    rotation: 0, flipH: false, flipV: false,
    brightness: 100, contrast: 100, saturation: 100, blur: 28, opacity: 100,
    motion: 35, motionSpeed: 100,
    soundscape: 0, volume: 30,
    minZoom: 5, maxZoom: 2000,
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
  
  // Image transform state
  var viewKey = 'wicked.image.view.' + (window.location ? window.location.pathname : 'default');
  var naturalW = 0, naturalH = 0;
  var dispW = 0, dispH = 0;
  var userLeft = 0, userTop = 0;
  var saveViewTimer = 0;
  var imgDragging = false, imgDragPointerId = null, imgDragStart = null;
  var panStartX = 0, panStartY = 0;
  var marquee = document.getElementById('marquee');
  var marqueeStart = null;
  
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function round1(v) { return Math.round(v * 10) / 10; }
  
  // DOM elements cache
  var els = {};
  function cacheEls() {
    var ids = [
      'fitMode','anchorGrid','anchor','autoFit',
      'scaleX','scaleXNum','scaleY','scaleYNum','lockAspect','resetScale',
      'panX','panXNum','panY','panYNum','resetPan','resetAll',
      'rotation','rotationNum','resetRotation',
      'flipH','flipV','brightness','brightnessVal','contrast','contrastVal',
      'saturation','saturationVal','blur','blurVal','opacity','opacityVal','resetEffects',
      'motion','motionVal','motionSpeed','motionSpeedVal','resetMotion',
      'soundMode','volume','volumeVal','soundToggle',
      'presetBar','savePreset','deletePreset','customPreset',
      'minZoom','minZoomVal','maxZoom','maxZoomVal','resetZoomLimits',
      'fitScreen','fillScreen','actualSize'
    ];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) els[ids[i]] = el;
    }
    // Anchor buttons
    els.anchorBtns = document.querySelectorAll('.anchor-btn');
    // Preset buttons
    els.presetBtns = document.querySelectorAll('.preset-btn');
    // Panel headers
    els.panelHeaders = document.querySelectorAll('.panel-header');
  }
  cacheEls();
  
  function updateDisplay() {
    // Scale
    if (els.scaleX) { els.scaleX.value = settings.scaleX; if (els.scaleXNum) els.scaleXNum.value = settings.scaleX; }
    if (els.scaleY) { els.scaleY.value = settings.scaleY; if (els.scaleYNum) els.scaleYNum.value = settings.scaleY; }
    if (els.lockAspect) els.lockAspect.checked = settings.lockAspect;
    // Pan
    if (els.panX) { els.panX.value = settings.panX; if (els.panXNum) els.panXNum.value = settings.panX; }
    if (els.panY) { els.panY.value = settings.panY; if (els.panYNum) els.panYNum.value = settings.panY; }
    // Rotation
    if (els.rotation) { els.rotation.value = settings.rotation; if (els.rotationNum) els.rotationNum.value = settings.rotation; }
    // Flip
    if (els.flipH) els.flipH.checked = settings.flipH;
    if (els.flipV) els.flipV.checked = settings.flipV;
    // Fit mode
    if (els.fitMode) els.fitMode.value = settings.fitMode;
    // Zoom limits
    if (els.minZoom) { els.minZoom.value = settings.minZoom; if (els.minZoomVal) els.minZoomVal.textContent = settings.minZoom + '%'; }
    if (els.maxZoom) { els.maxZoom.value = settings.maxZoom; if (els.maxZoomVal) els.maxZoomVal.textContent = settings.maxZoom + '%'; }
    // Effects
    if (els.brightness) { els.brightness.value = settings.brightness; if (els.brightnessVal) els.brightnessVal.textContent = settings.brightness + '%'; }
    if (els.contrast) { els.contrast.value = settings.contrast; if (els.contrastVal) els.contrastVal.textContent = settings.contrast + '%'; }
    if (els.saturation) { els.saturation.value = settings.saturation; if (els.saturationVal) els.saturationVal.textContent = settings.saturation + '%'; }
    if (els.blur) { els.blur.value = settings.blur; if (els.blurVal) els.blurVal.textContent = settings.blur + 'px'; }
    if (els.opacity) { els.opacity.value = settings.opacity; if (els.opacityVal) els.opacityVal.textContent = settings.opacity + '%'; }
    // Motion
    if (els.motion) { els.motion.value = settings.motion; if (els.motionVal) els.motionVal.textContent = settings.motion + '%'; }
    if (els.motionSpeed) { els.motionSpeed.value = settings.motionSpeed; if (els.motionSpeedVal) els.motionSpeedVal.textContent = settings.motionSpeed + '%'; }
    // Sound
    if (els.soundMode) els.soundMode.value = String(settings.soundscape);
    if (els.volume) { els.volume.value = settings.volume; if (els.volumeVal) els.volumeVal.textContent = settings.volume + '%'; }
    if (els.soundToggle) {
      els.soundToggle.textContent = audioOn ? 'Mute Sound' : 'Play Sound';
      els.soundToggle.setAttribute('aria-pressed', audioOn ? 'true' : 'false');
    }
    // Anchor grid
    if (els.anchorBtns) {
      els.anchorBtns.forEach(function(btn) {
        btn.classList.toggle('active', btn.dataset.anchor === anchors[settings.anchor]);
      });
    }
    // Preset buttons
    if (els.presetBtns) {
      els.presetBtns.forEach(function(btn) { btn.classList.remove('active'); });
    }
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
    syncBackdrop();
    loadViewState();
    computeLayout();
    render(0, 0, 1);
    updateDisplay();
    document.body.classList.remove('image-load-error');
  }
  
  function imageFailed() { document.body.classList.add('image-load-error'); }
  
  function clampView() {
    var W = window.innerWidth, H = window.innerHeight;
    var maxPanX = Math.max(0, dispW - W) / 2;
    var maxPanY = Math.max(0, dispH - H) / 2;
    settings.panX = clamp(settings.panX, -maxPanX, maxPanX);
    settings.panY = clamp(settings.panY, -maxPanY, maxPanY);
  }
  
  function computeMinMaxScale() {
    if (naturalW <= 0 || naturalH <= 0) return { min: 1, max: 2000 };
    var W = window.innerWidth, H = window.innerHeight;
    var fit = fits[settings.fitMode] || 'cover';
    
    // Calculate the scale needed to fit the image entirely (contain)
    var containScale = Math.min(W / naturalW, H / naturalH) * 100;
    // Calculate the scale needed to fill the screen (cover)
    var coverScale = Math.max(W / naturalW, H / naturalH) * 100;
    
    // Min zoom: at least 1%, but not less than what makes the image smaller than 50px
    var minScale = Math.max(1, Math.min(settings.minZoom, containScale * 0.5));
    // Max zoom: at most 2000%, but not more than what makes 1 pixel = 10px on screen
    var maxScale = Math.min(2000, Math.max(settings.maxZoom, Math.max(coverScale * 2, 100)));
    
    return { min: minScale, max: maxScale };
  }
  
  function computeLayout() {
    var W = window.innerWidth, H = window.innerHeight;
    if (naturalW <= 0 || naturalH <= 0) return;
    var fit = fits[settings.fitMode] || 'cover';
    var scaleX = settings.scaleX / 100;
    var scaleY = settings.scaleY / 100;
    
    var limits = computeMinMaxScale();
    var base = 1;
    switch (fit) {
      case 'fill':
        base = 1;
        break;
      case 'cover':
        base = Math.max(W / naturalW, H / naturalH);
        break;
      case 'contain':
        base = Math.min(W / naturalW, H / naturalH);
        break;
      case 'center':
        base = 1;
        break;
      case 'tile':
        base = 1;
        break;
      case 'fit-width':
        base = W / naturalW;
        break;
      case 'fit-height':
        base = H / naturalH;
        break;
      case 'smart':
        // Smart fit: use contain if image is larger than screen, cover if smaller
        var imgAR = naturalW / naturalH;
        var scrAR = W / H;
        base = imgAR > scrAR ? Math.min(W / naturalW, H / naturalH) : Math.max(W / naturalW, H / naturalH);
        break;
      default:
        base = 1;
    }
    var sX = base * scaleX;
    var sY = base * scaleY;
    dispW = fit === 'fill' ? W : naturalW * sX;
    dispH = fit === 'fill' ? H : naturalH * sY;
    
    // Apply zoom limits
    var limits = computeMinMaxScale();
    var effectiveScaleX = settings.scaleX / 100;
    var effectiveScaleY = settings.scaleY / 100;
    var minScale = limits.min / 100;
    var maxScale = limits.max / 100;
    
    if (effectiveScaleX < minScale) { settings.scaleX = limits.min; settings.scaleY = settings.lockAspect ? limits.min : settings.scaleY; }
    if (effectiveScaleX > maxScale) { settings.scaleX = limits.max; settings.scaleY = settings.lockAspect ? limits.max : settings.scaleY; }
    if (!settings.lockAspect) {
      if (effectiveScaleY < minScale) settings.scaleY = limits.min;
      if (effectiveScaleY > maxScale) settings.scaleY = limits.max;
    }
    
    // Recalculate with clamped values
    scaleX = settings.scaleX / 100;
    scaleY = settings.scaleY / 100;
    sX = base * scaleX;
    sY = base * scaleY;
    dispW = fit === 'fill' ? W : naturalW * sX;
    dispH = fit === 'fill' ? H : naturalH * sY;
    
    clampView();
    var anchor = anchors[settings.anchor] || 'cc';
    var ax = anchor[1] === 'l' ? 0 : anchor[1] === 'c' ? 0.5 : 1;
    var ay = anchor[0] === 't' ? 0 : anchor[0] === 'c' ? 0.5 : 1;
    userLeft = (W - dispW) * ax + settings.panX;
    userTop = (H - dispH) * ay + settings.panY;
  }
  
  function render(motionX, motionY, motionScale) {
    if (naturalW <= 0 || naturalH <= 0) return;
    img.style.width = dispW + 'px';
    img.style.height = dispH + 'px';
    img.style.objectFit = 'none';
    
    var transform = 'translate(' + userLeft + 'px,' + userTop + 'px)';
    if (settings.rotation !== 0) transform += ' rotate(' + settings.rotation + 'deg)';
    var scaleX = settings.flipH ? -1 : 1;
    var scaleY = settings.flipV ? -1 : 1;
    transform += ' scale(' + (scaleX * motionScale) + ',' + (scaleY * motionScale) + ')';
    img.style.transform = transform;
    
    // Effects
    img.style.filter = 'brightness(' + (settings.brightness / 100) + ') contrast(' + (settings.contrast / 100) + ') saturate(' + (settings.saturation / 100) + ') opacity(' + (settings.opacity / 100) + ')';
    backdrop.style.filter = 'blur(' + settings.blur + 'px) brightness(' + (0.38 * settings.brightness / 100) + ')';
    img.style.opacity = settings.opacity / 100;
  }
  
  function zoomTo(value, centerX, centerY) {
    var oldDispW = dispW, oldDispH = dispH;
    var oldLeft = userLeft, oldTop = userTop;
    var scaleType = settings.lockAspect ? 'scaleX' : 'scaleY';
    var oldScale = settings[scaleType];
    settings[scaleType] = clamp(value, 1, 2000);
    if (settings.lockAspect) { settings.scaleX = settings[scaleType]; settings.scaleY = settings[scaleType]; }
    if (settings[scaleType] === oldScale) return;
    computeLayout();
    var W = window.innerWidth, H = window.innerHeight;
    var fx = oldDispW > 0 ? (centerX - oldLeft) / oldDispW : 0.5;
    var fy = oldDispH > 0 ? (centerY - oldTop) / oldDispH : 0.5;
    var newLeft = centerX - fx * dispW;
    var newTop = centerY - fy * dispH;
    var maxPanX = Math.max(0, dispW - W) / 2;
    var maxPanY = Math.max(0, dispH - H) / 2;
    var anchor = anchors[settings.anchor] || 'cc';
    var ax = anchor[1] === 'l' ? 0 : anchor[1] === 'c' ? 0.5 : 1;
    var ay = anchor[0] === 't' ? 0 : anchor[0] === 'c' ? 0.5 : 1;
    settings.panX = clamp(newLeft - (W - dispW) * ax, -maxPanX, maxPanX);
    settings.panY = clamp(newTop - (H - dispH) * ay, -maxPanY, maxPanY);
    clampView();
    computeLayout();
    render(0, 0, 1);
    updateDisplay();
    saveViewStateDebounced();
  }
  
  function resetView() {
    settings.scaleX = 100; settings.scaleY = 100; settings.lockAspect = true;
    settings.panX = 0; settings.panY = 0;
    settings.rotation = 0; settings.flipH = false; settings.flipV = false;
    settings.fitMode = 0; settings.anchor = 4;
    computeLayout(); render(0, 0, 1); updateDisplay(); saveViewState();
  }
  
  function resetTransform() {
    settings.scaleX = 100; settings.scaleY = 100; settings.lockAspect = true;
    settings.panX = 0; settings.panY = 0;
    settings.rotation = 0; settings.flipH = false; settings.flipV = false;
    computeLayout(); render(0, 0, 1); updateDisplay(); saveViewState();
  }
  
  function resetPanOnly() {
    settings.panX = 0; settings.panY = 0;
    computeLayout(); render(0, 0, 1); updateDisplay(); saveViewState();
  }
  
  function resetEffectsOnly() {
    settings.brightness = 100; settings.contrast = 100; settings.saturation = 100; settings.blur = 28; settings.opacity = 100;
    render(0, 0, 1); updateDisplay(); saveViewState();
  }
  
  function resetMotionOnly() {
    settings.motion = 35; settings.motionSpeed = 100;
    updateDisplay(); saveViewState();
  }
  
  function resetAll() {
    settings.fitMode = 0; settings.anchor = 4;
    settings.scaleX = 100; settings.scaleY = 100; settings.lockAspect = true;
    settings.panX = 0; settings.panY = 0;
    settings.rotation = 0; settings.flipH = false; settings.flipV = false;
    settings.brightness = 100; settings.contrast = 100; settings.saturation = 100; settings.blur = 28; settings.opacity = 100;
    settings.motion = 35; settings.motionSpeed = 100;
    settings.minZoom = 5; settings.maxZoom = 2000;
    computeLayout(); render(0, 0, 1); updateDisplay(); saveViewState();
  }
  
  function applyFitMode() {
    computeLayout(); render(0, 0, 1); updateDisplay(); saveViewStateDebounced();
  }
  
  function fitToScreen() {
    var W = window.innerWidth, H = window.innerHeight;
    if (naturalW <= 0 || naturalH <= 0) return;
    settings.fitMode = 1; // Contain
    settings.anchor = 4; // Center
    settings.scaleX = 100; settings.scaleY = 100; settings.lockAspect = true;
    settings.panX = 0; settings.panY = 0;
    computeLayout(); render(0, 0, 1); updateDisplay(); saveViewState();
  }
  
  function fillScreen() {
    var W = window.innerWidth, H = window.innerHeight;
    if (naturalW <= 0 || naturalH <= 0) return;
    settings.fitMode = 0; // Cover
    settings.anchor = 4; // Center
    settings.scaleX = 100; settings.scaleY = 100; settings.lockAspect = true;
    settings.panX = 0; settings.panY = 0;
    computeLayout(); render(0, 0, 1); updateDisplay(); saveViewState();
  }
  
  function actualSize() {
    settings.fitMode = 3; // Center
    settings.anchor = 4; // Center
    settings.scaleX = 100; settings.scaleY = 100; settings.lockAspect = true;
    settings.panX = 0; settings.panY = 0;
    computeLayout(); render(0, 0, 1); updateDisplay(); saveViewState();
  }
  
  function resetZoomLimits() {
    settings.minZoom = 5; settings.maxZoom = 2000;
    updateDisplay(); saveViewState();
  }
  
  function autoFit() {
    var W = window.innerWidth, H = window.innerHeight;
    if (naturalW <= 0 || naturalH <= 0) return;
    var scaleX = W / naturalW;
    var scaleY = H / naturalH;
    settings.fitMode = 0; settings.anchor = 4;
    settings.scaleX = Math.round(Math.max(scaleX, scaleY) * 100);
    settings.scaleY = settings.scaleX;
    computeLayout(); render(0, 0, 1); updateDisplay(); saveViewState();
  }
  
  function loadViewState() {
    try {
      var saved = JSON.parse(window.localStorage.getItem(viewKey) || 'null');
      if (saved) {
        settings.panX = isFinite(saved.panX) ? saved.panX : 0;
        settings.panY = isFinite(saved.panY) ? saved.panY : 0;
        settings.scaleX = clamp(isFinite(saved.scaleX) ? saved.scaleX : 100, 1, 2000);
        settings.scaleY = clamp(isFinite(saved.scaleY) ? saved.scaleY : 100, 1, 2000);
        settings.lockAspect = saved.lockAspect !== undefined ? saved.lockAspect : true;
        settings.rotation = isFinite(saved.rotation) ? saved.rotation : 0;
        settings.flipH = saved.flipH === true;
        settings.flipV = saved.flipV === true;
        settings.fitMode = isFinite(saved.fitMode) ? saved.fitMode : 0;
        settings.anchor = isFinite(saved.anchor) ? saved.anchor : 4;
        settings.brightness = clamp(isFinite(saved.brightness) ? saved.brightness : 100, 10, 200);
        settings.contrast = clamp(isFinite(saved.contrast) ? saved.contrast : 100, 0, 200);
        settings.saturation = clamp(isFinite(saved.saturation) ? saved.saturation : 100, 0, 200);
        settings.blur = clamp(isFinite(saved.blur) ? saved.blur : 28, 0, 100);
        settings.opacity = clamp(isFinite(saved.opacity) ? saved.opacity : 100, 0, 100);
        settings.motion = clamp(isFinite(saved.motion) ? saved.motion : 35, 0, 100);
        settings.motionSpeed = clamp(isFinite(saved.motionSpeed) ? saved.motionSpeed : 100, 10, 300);
        settings.soundscape = isFinite(saved.soundscape) ? saved.soundscape : 0;
        settings.volume = clamp(isFinite(saved.volume) ? saved.volume : 30, 0, 100);
        settings.minZoom = isFinite(saved.minZoom) ? clamp(saved.minZoom, 1, 100) : 5;
        settings.maxZoom = isFinite(saved.maxZoom) ? clamp(saved.maxZoom, 100, 2000) : 2000;
        settings.customPreset = saved.customPreset || '{}';
      }
    } catch (_) { }
  }
  
  function saveViewState() {
    try {
      window.localStorage.setItem(viewKey, JSON.stringify({
        panX: settings.panX, panY: settings.panY,
        scaleX: settings.scaleX, scaleY: settings.scaleY, lockAspect: settings.lockAspect,
        rotation: settings.rotation, flipH: settings.flipH, flipV: settings.flipV,
        fitMode: settings.fitMode, anchor: settings.anchor,
        brightness: settings.brightness, contrast: settings.contrast, saturation: settings.saturation,
        blur: settings.blur, opacity: settings.opacity,
        motion: settings.motion, motionSpeed: settings.motionSpeed,
        soundscape: settings.soundscape, volume: settings.volume,
        minZoom: settings.minZoom, maxZoom: settings.maxZoom,
        customPreset: settings.customPreset
      }));
    } catch (_) { }
  }
  function saveViewStateDebounced() {
    if (saveViewTimer) window.clearTimeout(saveViewTimer);
    saveViewTimer = window.setTimeout(saveViewState, 400);
  }
  
  function apply() {
    computeLayout();
    render(0, 0, 1);
    updateDisplay();
  }
  
  // Audio (unchanged from v6)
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
      try { node.disconnect(); } catch (_) { }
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
      rumble.onended = function () { try { rumble.disconnect(); } catch (_) { } };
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
      source.onended = function () { try { filter.disconnect(); envelope.disconnect(); } catch (_) { } };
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
  
  // Lively property listener - FIXED for v8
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
  };
  
  // Event handlers
  // Scale X
  var scaleX = document.getElementById('scaleX');
  var scaleXNum = document.getElementById('scaleXNum');
  if (scaleX) scaleX.addEventListener('input', function() { settings.scaleX = +this.value; if (scaleXNum) scaleXNum.value = this.value; if (settings.lockAspect) { settings.scaleY = settings.scaleX; var sy = document.getElementById('scaleY'); var syn = document.getElementById('scaleYNum'); if (sy) sy.value = settings.scaleX; if (syn) syn.value = settings.scaleX; } apply(); });
  if (scaleXNum) scaleXNum.addEventListener('change', function() { settings.scaleX = clamp(+this.value, 1, 2000); if (scaleX) scaleX.value = settings.scaleX; if (settings.lockAspect) { settings.scaleY = settings.scaleX; var sy = document.getElementById('scaleY'); var syn = document.getElementById('scaleYNum'); if (sy) sy.value = settings.scaleX; if (syn) syn.value = settings.scaleX; } apply(); });
  
  // Scale Y
  var scaleY = document.getElementById('scaleY');
  var scaleYNum = document.getElementById('scaleYNum');
  if (scaleY) scaleY.addEventListener('input', function() { settings.scaleY = +this.value; if (scaleYNum) scaleYNum.value = this.value; apply(); });
  if (scaleYNum) scaleYNum.addEventListener('change', function() { settings.scaleY = clamp(+this.value, 1, 2000); var sy = document.getElementById('scaleY'); if (sy) sy.value = settings.scaleY; apply(); });
  
  // Lock aspect
  var lockAspect = document.getElementById('lockAspect');
  if (lockAspect) lockAspect.addEventListener('change', function() { settings.lockAspect = this.checked; if (this.checked) { settings.scaleY = settings.scaleX; var sy = document.getElementById('scaleY'); var syn = document.getElementById('scaleYNum'); if (sy) sy.value = settings.scaleX; if (syn) syn.value = settings.scaleX; } apply(); });
  
  // Pan X
  var panX = document.getElementById('panX');
  var panXNum = document.getElementById('panXNum');
  if (panX) panX.addEventListener('input', function() { settings.panX = +this.value; if (panXNum) panXNum.value = this.value; apply(); });
  if (panXNum) panXNum.addEventListener('change', function() { settings.panX = clamp(+this.value, -5000, 5000); var px = document.getElementById('panX'); if (px) px.value = settings.panX; apply(); });
  
  // Pan Y
  var panY = document.getElementById('panY');
  var panYNum = document.getElementById('panYNum');
  if (panY) panY.addEventListener('input', function() { settings.panY = +this.value; if (panYNum) panYNum.value = this.value; apply(); });
  if (panYNum) panYNum.addEventListener('change', function() { settings.panY = clamp(+this.value, -5000, 5000); var py = document.getElementById('panY'); if (py) py.value = settings.panY; apply(); });
  
  // Rotation
  var rotation = document.getElementById('rotation');
  var rotationNum = document.getElementById('rotationNum');
  if (rotation) rotation.addEventListener('input', function() { settings.rotation = +this.value; if (rotationNum) rotationNum.value = this.value; apply(); });
  if (rotationNum) rotationNum.addEventListener('change', function() { settings.rotation = clamp(+this.value, 0, 360); var r = document.getElementById('rotation'); if (r) r.value = settings.rotation; apply(); });
  document.querySelectorAll('[data-rotate]').forEach(function(btn) {
    btn.addEventListener('click', function() { settings.rotation = (settings.rotation + +this.dataset.rotate + 360) % 360; var r = document.getElementById('rotation'); var rn = document.getElementById('rotationNum'); if (r) r.value = settings.rotation; if (rn) rn.value = settings.rotation; apply(); });
  });
  
  // Flip
  var flipH = document.getElementById('flipH');
  if (flipH) flipH.addEventListener('change', function() { settings.flipH = this.checked; apply(); });
  var flipV = document.getElementById('flipV');
  if (flipV) flipV.addEventListener('change', function() { settings.flipV = this.checked; apply(); });
  
  // Fit mode
  var fitMode = document.getElementById('fitMode');
  if (fitMode) fitMode.addEventListener('change', function() { settings.fitMode = +this.value; applyFitMode(); });
  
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
  
  // Zoom limits
  var minZoom = document.getElementById('minZoom');
  if (minZoom) minZoom.addEventListener('input', function() { settings.minZoom = +this.value; if (els.minZoomVal) els.minZoomVal.textContent = this.value + '%'; apply(); });
  var maxZoom = document.getElementById('maxZoom');
  if (maxZoom) maxZoom.addEventListener('input', function() { settings.maxZoom = +this.value; if (els.maxZoomVal) els.maxZoomVal.textContent = this.value + '%'; apply(); });
  var resetZoomLimits = document.getElementById('resetZoomLimits');
  if (resetZoomLimits) resetZoomLimits.addEventListener('click', resetZoomLimits);
  
  // Effects
  ['brightness','contrast','saturation','blur','opacity'].forEach(function(key) {
    var el = document.getElementById(key); var valEl = document.getElementById(key + 'Val');
    if (el) el.addEventListener('input', function() { settings[key] = +this.value; if (valEl) valEl.textContent = this.value + (key === 'blur' ? 'px' : '%'); apply(); });
  });
  var resetEffects = document.getElementById('resetEffects');
  if (resetEffects) resetEffects.addEventListener('click', resetEffectsOnly);
  
  // Motion
  var motion = document.getElementById('motion');
  if (motion) motion.addEventListener('input', function() { settings.motion = +this.value; if (els.motionVal) els.motionVal.textContent = this.value + '%'; });
  var motionSpeed = document.getElementById('motionSpeed');
  if (motionSpeed) motionSpeed.addEventListener('input', function() { settings.motionSpeed = +this.value; if (els.motionSpeedVal) els.motionSpeedVal.textContent = this.value + '%'; });
  var resetMotion = document.getElementById('resetMotion');
  if (resetMotion) resetMotion.addEventListener('click', resetMotionOnly);
  
  // Sound
  var soundMode = document.getElementById('soundMode');
  if (soundMode) soundMode.addEventListener('change', function() { settings.soundscape = +this.value; if (settings.soundscape === 0) stopSound(); else if (audioOn) ensureAudioContext().then(buildSoundscape).catch(stopSound); updateDisplay(); });
  var volume = document.getElementById('volume');
  if (volume) volume.addEventListener('input', function() { settings.volume = +this.value; var vv = document.getElementById('volumeVal'); if (vv) vv.textContent = this.value + '%'; if (masterGain && audioContext && audioOn) masterGain.gain.setTargetAtTime((settings.volume / 100) * 0.7, audioContext.currentTime, 0.12); });
  var soundToggle = document.getElementById('soundToggle');
  if (soundToggle) soundToggle.addEventListener('click', function() { if (audioOn) stopSound(); else turnSoundOn(); });
  
  // Presets
  document.querySelectorAll('.preset-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var p = this.dataset.preset;
      if (p === 'fit') { settings.fitMode = 0; settings.scaleX = 100; settings.scaleY = 100; settings.panX = 0; settings.panY = 0; }
      else if (p === 'fill') { settings.fitMode = 2; settings.scaleX = 100; settings.scaleY = 100; }
      else if (p === '100') { settings.scaleX = 100; settings.scaleY = 100; settings.panX = 0; settings.panY = 0; }
      else if (p === '200') { settings.scaleX = 200; settings.scaleY = 200; }
      else if (p === 'custom') { try { var cp = JSON.parse(settings.customPreset); Object.assign(settings, cp); } catch(_) {} }
      document.querySelectorAll('.preset-btn').forEach(function(b) { b.classList.toggle('active', b.dataset.preset === this.dataset.preset); });
      apply();
    });
  });
  var savePreset = document.getElementById('savePreset');
  if (savePreset) savePreset.addEventListener('click', function() {
    var preset = { scaleX: settings.scaleX, scaleY: settings.scaleY, panX: settings.panX, panY: settings.panY, fitMode: settings.fitMode, anchor: settings.anchor, rotation: settings.rotation, flipH: settings.flipH, flipV: settings.flipV };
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
  if (resetScale) resetScale.addEventListener('click', function() { settings.scaleX = 100; settings.scaleY = 100; var sx = document.getElementById('scaleX'); var sy = document.getElementById('scaleY'); var sxn = document.getElementById('scaleXNum'); var syn = document.getElementById('scaleYNum'); if (sx) sx.value = 100; if (sy) sy.value = 100; if (sxn) sxn.value = 100; if (syn) syn.value = 100; apply(); });
  var resetPan = document.getElementById('resetPan');
  if (resetPan) resetPan.addEventListener('click', resetPanOnly);
  var resetAll = document.getElementById('resetAll');
  if (resetAll) resetAll.addEventListener('click', resetAll);
  var resetRotation = document.getElementById('resetRotation');
  if (resetRotation) resetRotation.addEventListener('click', function() { settings.rotation = 0; var r = document.getElementById('rotation'); var rn = document.getElementById('rotationNum'); if (r) r.value = 0; if (rn) rn.value = 0; apply(); });
  var resetZoomLimitsBtn = document.getElementById('resetZoomLimits');
  if (resetZoomLimitsBtn) resetZoomLimitsBtn.addEventListener('click', resetZoomLimits);
  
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
    e.preventDefault();
    imgDragging = true;
    imgDragPointerId = e.pointerId;
    imgDragStart = { x: e.clientX, y: e.clientY };
    panStartX = settings.panX;
    panStartY = settings.panY;
    document.body.classList.add('controls-visible');
    if (img.setPointerCapture) img.setPointerCapture(e.pointerId);
  });
  
  img.addEventListener('wheel', function(e) {
    e.preventDefault();
    var factor = e.deltaY > 0 ? 0.9 : 1.1;
    var scaleType = settings.lockAspect ? 'scaleX' : 'scaleY';
    var newVal = clamp(settings[scaleType] * factor, 1, 2000);
    if (settings.lockAspect) { settings.scaleX = newVal; settings.scaleY = newVal; }
    else { settings[scaleType] = newVal; }
    // Zoom at cursor
    var oldDispW = dispW, oldDispH = dispH;
    var oldLeft = userLeft, oldTop = userTop;
    computeLayout();
    var W = window.innerWidth, H = window.innerHeight;
    var fx = oldDispW > 0 ? (e.clientX - userLeft) / oldDispW : 0.5;
    var fy = oldDispH > 0 ? (e.clientY - userTop) / oldDispH : 0.5;
    var newLeft = e.clientX - fx * dispW;
    var newTop = e.clientY - fy * dispH;
    var maxPanX = Math.max(0, dispW - W) / 2;
    var maxPanY = Math.max(0, dispH - H) / 2;
    settings.panX = clamp(newLeft - (W - dispW) / 2, -maxPanX, maxPanX);
    settings.panY = clamp(newTop - (H - dispH) / 2, -maxPanY, maxPanY);
    clampView();
    userLeft = (W - dispW) / 2 + settings.panX;
    userTop = (H - dispH) / 2 + settings.panY;
    render(0, 0, 1);
    updateDisplay();
    saveViewStateDebounced();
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
      var maxPanX = Math.max(0, dispW - window.innerWidth) / 2;
      var maxPanY = Math.max(0, dispH - window.innerHeight) / 2;
      settings.panX = clamp(panStartX + dx, -maxPanX, maxPanX);
      settings.panY = clamp(panStartY + dy, -maxPanY, maxPanY);
      clampView();
      computeLayout();
      render(0, 0, 1);
      updateDisplay();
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
      return;
    }
    if (imgDragging && e.pointerId === imgDragPointerId) {
      imgDragging = false; imgDragPointerId = null; imgDragStart = null;
      saveViewState();
      revealControls();
      return;
    }
  });
  
  // Keyboard shortcuts
  window.addEventListener('keydown', function(e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); resetAll(); }
    else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); settings.fitMode = (settings.fitMode + 1) % fits.length; applyFitMode(); }
    else if (e.key === ' ') { e.preventDefault(); if (audioOn) stopSound(); else turnSoundOn(); }
    else if (e.key === 'm' || e.key === 'M') { document.body.classList.toggle('controls-minimized'); saveControlLayout(); }
    else if (e.key === 'c' || e.key === 'C') { collapsed = !collapsed; document.body.classList.toggle('controls-collapsed', collapsed); var cb = document.getElementById('collapseBtn'); if (cb) cb.textContent = collapsed ? '▲' : '▼'; saveControlLayout(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); settings.panX = clamp(settings.panX - 10, -5000, 5000); apply(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); settings.panX = clamp(settings.panX + 10, -5000, 5000); apply(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); settings.panY = clamp(settings.panY - 10, -5000, 5000); apply(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); settings.panY = clamp(settings.panY + 10, -5000, 5000); apply(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); var scaleType = settings.lockAspect ? 'scaleX' : 'scaleY'; settings[scaleType] = clamp(settings[scaleType] * 1.1, 1, 2000); if (settings.lockAspect) { settings.scaleX = settings.scaleY = settings.scaleX; } apply(); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); var scaleType = settings.lockAspect ? 'scaleX' : 'scaleY'; settings[scaleType] = clamp(settings[scaleType] * 0.9, 1, 2000); if (settings.lockAspect) { settings.scaleX = settings.scaleY = settings.scaleX; } apply(); }
    else if (e.key === '0') { e.preventDefault(); actualSize(); }
  });
  
  function revealControls() {
    if (document.body.classList.contains('controls-minimized')) return;
    document.body.classList.add('controls-visible');
    if (hideTimer) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(function() {
      if (!dragging && !imgDragging) document.body.classList.remove('controls-visible');
    }, 3000);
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
  
  // Lively property listener - FIXED for v8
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
  };
  
  // Initialize
  loadControlLayout();
  img.addEventListener('load', imageLoaded);
  img.addEventListener('error', imageFailed);
  if (img.complete) imageLoaded();
})();
""";

    }
}