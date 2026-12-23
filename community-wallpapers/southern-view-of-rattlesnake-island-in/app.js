(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MEDIA = document.body.getAttribute('data-media') || '';
  const IS_VIDEO = /\.(mp4|webm)$/i.test(MEDIA);
  const settings = { fit: 0, zoom: 100, panX: 0, panY: 0, rotate: 0, sound: false, volume: 60 };
  let W = 0, H = 0, dpr = 1, media = null, ready = false, paused = false;
  let needsDraw = true, last = performance.now();
  let drag = null;
  let soundBlocked = false;

  function resize() {
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    needsDraw = true;
  }

  function clampVolume(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : settings.volume;
  }

  function playVideo() {
    if (!IS_VIDEO || !media || paused) return;
    const wantsSound = settings.sound && !soundBlocked;
    media.volume = clampVolume(settings.volume) / 100;
    media.muted = !wantsSound;
    const attempt = media.play();
    if (!attempt || typeof attempt.catch !== 'function') return;
    attempt.catch(() => {
      if (!wantsSound) return;
      // Browser blocked audible autoplay: keep moving silently and let the
      // first click/tap unlock the sound again.
      soundBlocked = true;
      media.muted = true;
      const silent = media.play();
      if (silent && typeof silent.catch === 'function') silent.catch(() => {});
    });
  }

  function applyAudio() {
    if (!IS_VIDEO || !media) return;
    media.volume = clampVolume(settings.volume) / 100;
    if (!settings.sound) {
      soundBlocked = false;
      media.muted = true;
      return;
    }
    if (soundBlocked) return;
    media.muted = false;
    if (media.paused && !paused) playVideo();
  }

  function unlockSound() {
    if (!IS_VIDEO || !media || !settings.sound || !soundBlocked) return;
    media.volume = clampVolume(settings.volume) / 100;
    media.muted = false;
    const attempt = media.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => { soundBlocked = false; }).catch(() => { media.muted = true; });
    } else {
      soundBlocked = false;
    }
  }

  function loadMedia() {
    if (!MEDIA) return;
    if (IS_VIDEO) {
      const video = document.createElement('video');
      video.src = MEDIA;
      video.loop = true;
      video.muted = !settings.sound;
      video.volume = clampVolume(settings.volume) / 100;
      video.playsInline = true;
      video.autoplay = true;
      video.preload = 'auto';
      video.addEventListener('loadeddata', () => {
        media = video;
        ready = true;
        needsDraw = true;
        if (!paused) playVideo();
      });
      video.addEventListener('error', () => { ready = false; needsDraw = true; });
      video.load();
    } else {
      const image = new Image();
      image.decoding = 'async';
      image.addEventListener('load', () => {
        media = image;
        ready = true;
        needsDraw = true;
      });
      image.addEventListener('error', () => { ready = false; needsDraw = true; });
      image.src = MEDIA;
    }
  }

  function mediaSize() {
    if (!media) return [1, 1];
    if (IS_VIDEO) return [media.videoWidth || 1, media.videoHeight || 1];
    return [media.naturalWidth || 1, media.naturalHeight || 1];
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#05060c');
    bg.addColorStop(0.55, '#0b1020');
    bg.addColorStop(1, '#05060c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    if (!ready || !media) {
      ctx.fillStyle = 'rgba(220, 232, 255, .55)';
      ctx.font = '600 14px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Loading wallpaper...', W / 2, H / 2);
      return;
    }

    const [nw, nh] = mediaSize();
    const rad = (settings.rotate * 90) * Math.PI / 180;
    const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
    const rw = cos * nw + sin * nh;
    const rh = sin * nw + cos * nh;
    const zoom = Math.max(0.25, settings.zoom / 100);
    let sx, sy;
    if (settings.fit === 1) {          // Fit whole picture
      sx = sy = Math.min(W / rw, H / rh) * zoom;
    } else if (settings.fit === 2) {   // Stretch
      sx = (W / rw) * zoom;
      sy = (H / rh) * zoom;
    } else if (settings.fit === 3) {   // Original size
      sx = sy = zoom;
    } else {                           // Auto / fill screen
      sx = sy = Math.max(W / rw, H / rh) * zoom;
    }

    // Bounds after rotation + scale, used to clamp panning so the picture
    // can never be lost completely off-screen.
    const corners = [
      [-nw / 2, -nh / 2], [nw / 2, -nh / 2], [nw / 2, nh / 2], [-nw / 2, nh / 2]
    ].map(([x, y]) => [
      (x * Math.cos(rad) - y * Math.sin(rad)) * sx,
      (x * Math.sin(rad) + y * Math.cos(rad)) * sy
    ]);
    const minX = Math.min(...corners.map(c => c[0]));
    const maxX = Math.max(...corners.map(c => c[0]));
    const minY = Math.min(...corners.map(c => c[1]));
    const maxY = Math.max(...corners.map(c => c[1]));
    const contentW = maxX - minX, contentH = maxY - minY;
    const limitX = Math.abs(W - contentW) / 2;
    const limitY = Math.abs(H - contentH) / 2;
    const offX = Math.max(-limitX, Math.min(limitX, settings.panX / 100 * W));
    const offY = Math.max(-limitY, Math.min(limitY, settings.panY / 100 * H));

    ctx.save();
    ctx.translate(W / 2 + offX, H / 2 + offY);
    ctx.rotate(rad);
    ctx.scale(sx, sy);
    ctx.drawImage(media, -nw / 2, -nh / 2, nw, nh);
    ctx.restore();

    // A gentle vignette keeps the scene feeling like a wallpaper.
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35,
                                       W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) {
      if (IS_VIDEO && media && media.paused && ready) playVideo();
      if (IS_VIDEO || needsDraw) {
        draw();
        needsDraw = false;
      }
    }
    requestAnimationFrame(frame);
  }

  function apply(name, value) {
    if (name === 'fit') settings.fit = Math.max(0, Math.min(3, Number(value) || 0));
    else if (name === 'zoom') settings.zoom = Math.max(25, Math.min(400, Number(value) || 100));
    else if (name === 'panX') settings.panX = Math.max(-50, Math.min(50, Number(value) || 0));
    else if (name === 'panY') settings.panY = Math.max(-50, Math.min(50, Number(value) || 0));
    else if (name === 'rotate') settings.rotate = Math.max(0, Math.min(3, Number(value) || 0));
    else if (name === 'sound') {
      settings.sound = value === true || value === 'true' || value === 1 || value === '1';
      applyAudio();
    } else if (name === 'volume') {
      settings.volume = clampVolume(value);
      applyAudio();
    } else return;
    needsDraw = true;
  }

  window.livelyPropertyListener = (name, value) => apply(name, value);

  window.livelyWallpaperPlaybackChanged = data => {
    try {
      paused = !!(typeof data === 'string' ? JSON.parse(data) : data).IsPaused;
    } catch (e) { /* ignore */ }
    if (media && IS_VIDEO) {
      if (paused) media.pause();
      else playVideo();
    }
    last = performance.now();
    needsDraw = true;
  };

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (media && IS_VIDEO) {
      if (paused) media.pause();
      else playVideo();
    }
    last = performance.now();
  });

  canvas.addEventListener('pointerdown', event => {
    unlockSound();
    drag = { x: event.clientX, y: event.clientY, panX: settings.panX, panY: settings.panY };
    document.body.classList.add('dragging');
    canvas.setPointerCapture(event.pointerId);
  });
  window.addEventListener('keydown', unlockSound);
  canvas.addEventListener('pointermove', event => {
    if (!drag) return;
    settings.panX = Math.max(-50, Math.min(50, drag.panX + (event.clientX - drag.x) / W * 100));
    settings.panY = Math.max(-50, Math.min(50, drag.panY + (event.clientY - drag.y) / H * 100));
    needsDraw = true;
  });
  const endDrag = () => { drag = null; document.body.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    settings.zoom = Math.max(100, Math.min(400, settings.zoom + (event.deltaY < 0 ? 10 : -10)));
    needsDraw = true;
  }, { passive: false });

  window.addEventListener('resize', resize);
  resize();
  loadMedia();
  requestAnimationFrame(frame);
})();
