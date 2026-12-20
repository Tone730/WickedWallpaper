(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const palettes = [
    { bg0: '#02070c', bg1: '#06131e', a: '#4fd8ff', b: '#3a6dff', c: '#9a6bff', glass: '#dff4ff' },
    { bg0: '#0a0603', bg1: '#1a0f08', a: '#ffc35c', b: '#ff6a4d', c: '#ff4f9a', glass: '#fff0d6' },
    { bg0: '#060309', bg1: '#120a1c', a: '#c68bff', b: '#6f5bff', c: '#ff6fd0', glass: '#f4e6ff' }
  ];

  const settings = { drizzle: 130, drift: 46, bokeh: 68, glow: 58, palette: 0 };

  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastFrame = performance.now();
  let hidden = false;
  let bokehLayer = null;
  let streaks = [];
  let droplets = [];
  let slides = [];

  const rand = (min, max) => min + Math.random() * (max - min);

  function hexToRgb(hex) {
    const v = hex.replace('#', '');
    return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) };
  }

  function rgba(hex, a) {
    const c = hexToRgb(hex);
    return `rgba(${c.r},${c.g},${c.b},${a})`;
  }

  function mix(h1, h2, t) {
    const a = hexToRgb(h1);
    const b = hexToRgb(h2);
    return {
      r: Math.round(a.r + (b.r - a.r) * t),
      g: Math.round(a.g + (b.g - a.g) * t),
      b: Math.round(a.b + (b.b - a.b) * t)
    };
  }

  function rgbaMix(c, a) {
    return `rgba(${c.r},${c.g},${c.b},${a})`;
  }

  // Soft out-of-focus city lights. Rendered once per resize/palette change and
  // then panned, so the per-frame cost stays low on large displays.
  function buildBokeh(palette) {
    const scale = 0.55;
    const w = Math.max(2, Math.round(width * scale));
    const h = Math.max(2, Math.round(height * scale));
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const bctx = off.getContext('2d');
    bctx.fillStyle = 'rgba(0,0,0,0)';
    bctx.clearRect(0, 0, w, h);
    bctx.globalCompositeOperation = 'lighter';

    const count = 34;
    for (let i = 0; i < count; i++) {
      const x = rand(-40, w + 40);
      const y = rand(h * 0.18, h * 0.95);
      const r = rand(14, 62);
      const tone = [palette.a, palette.b, palette.c][i % 3];
      const strength = (0.1 + Math.random() * 0.2) * (settings.bokeh / 68);
      const g = bctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(tone, Math.min(0.6, strength * 1.5)));
      g.addColorStop(0.45, rgba(tone, strength * 0.55));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      bctx.fillStyle = g;
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();
    }

    // A few brighter highlights so the glass reads as lit from beyond.
    for (let i = 0; i < 10; i++) {
      const x = rand(0, w);
      const y = rand(h * 0.3, h * 0.92);
      const r = rand(4, 12);
      const g = bctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
      g.addColorStop(0, rgba(palette.glass, 0.34));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      bctx.fillStyle = g;
      bctx.beginPath();
      bctx.arc(x, y, r * 2.6, 0, Math.PI * 2);
      bctx.fill();
    }

    bokehLayer = off;
  }

  function buildRain() {
    const count = Math.max(30, Math.min(320, Math.round(settings.drizzle)));
    streaks = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      len: rand(14, 52),
      speed: rand(420, 980),
      alpha: rand(0.09, 0.3),
      slant: rand(0.1, 0.22)
    }));

    const staticCount = Math.round((width * height) / 22000);
    droplets = Array.from({ length: staticCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: rand(1.1, 4.2),
      a: rand(0.16, 0.46)
    }));

    slides = Array.from({ length: 9 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: rand(2.6, 6.4),
      v: rand(14, 42),
      wobble: rand(0.5, 1.6),
      phase: Math.random() * Math.PI * 2,
      trail: rand(3, 9)
    }));
  }

  function resize() {
    width = Math.max(320, window.innerWidth);
    height = Math.max(240, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildBokeh(palettes[settings.palette % palettes.length]);
    buildRain();
  }

  function backdrop(palette, now) {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, palette.bg0);
    bg.addColorStop(0.62, palette.bg1);
    bg.addColorStop(1, palette.bg0);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    if (bokehLayer) {
      const sway = Math.sin(now * 0.00008) * width * 0.012;
      const rise = Math.cos(now * 0.00006) * height * 0.008;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.drawImage(bokehLayer, sway - 20, rise - 12, width + 40, height + 24);
      ctx.restore();
    }

    const haze = ctx.createLinearGradient(0, height * 0.2, 0, height);
    haze.addColorStop(0, 'rgba(255,255,255,0)');
    haze.addColorStop(1, rgba(palette.b, 0.06));
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, width, height);
  }

  function drawStreaks(palette, delta) {
    const glow = settings.glow / 100;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of streaks) {
      s.y += (reduceMotion ? 0 : s.speed) * delta * 0.001;
      s.x += (reduceMotion ? 0 : s.speed) * s.slant * delta * 0.001;
      if (s.y > height + s.len) {
        s.y = -s.len;
        s.x = Math.random() * width;
      }
      if (s.x > width + 20) s.x = -20;

      const g = ctx.createLinearGradient(s.x, s.y, s.x - s.len * s.slant, s.y - s.len);
      g.addColorStop(0, rgba(palette.glass, s.alpha * (0.4 + glow * 0.5)));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.len * s.slant, s.y - s.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDroplets(palette) {
    for (const d of droplets) {
      const g = ctx.createRadialGradient(
        d.x - d.r * 0.35,
        d.y - d.r * 0.4,
        d.r * 0.1,
        d.x,
        d.y,
        d.r * 1.4
      );
      g.addColorStop(0, rgba(palette.glass, d.a * 1.6));
      g.addColorStop(0.55, rgba(palette.a, d.a * 0.7));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSlides(palette, now, delta) {
    const speed = (settings.drift / 46) * 0.001;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of slides) {
      if (!reduceMotion) {
        s.y += s.v * speed * delta * 0.42;
        s.phase += 0.004;
      }
      s.x += Math.sin(s.phase) * s.wobble * (reduceMotion ? 0 : 0.35);
      if (s.y - s.trail * s.r > height + 40) {
        s.y = -30;
        s.x = Math.random() * width;
        s.r = rand(2.4, 6.6);
      }

      for (let i = s.trail; i >= 1; i--) {
        const ty = s.y - i * s.r * 1.9;
        const tr = s.r * (0.18 + i * 0.06);
        ctx.fillStyle = rgba(palette.glass, 0.05 + (s.trail - i) * 0.012);
        ctx.beginPath();
        ctx.arc(s.x + Math.sin(s.phase - i * 0.4) * 1.2, ty, tr, 0, Math.PI * 2);
        ctx.fill();
      }

      const g = ctx.createRadialGradient(
        s.x - s.r * 0.4,
        s.y - s.r * 0.45,
        s.r * 0.12,
        s.x,
        s.y,
        s.r
      );
      g.addColorStop(0, rgba(palette.glass, 0.62));
      g.addColorStop(0.4, rgba(palette.a, 0.24));
      g.addColorStop(1, rgba(palette.b, 0.02));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function frame(now) {
    if (hidden) return;
    const delta = Math.min(48, now - lastFrame);
    lastFrame = now;

    const palette = palettes[settings.palette % palettes.length];
    const motionNow = reduceMotion ? 0 : now;

    backdrop(palette, motionNow);
    drawStreaks(palette, delta);
    drawDroplets(palette);
    drawSlides(palette, motionNow, delta);

    const vignette = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      Math.min(width, height) * 0.28,
      width * 0.5,
      height * 0.52,
      Math.max(width, height) * 0.78
    );
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,.62)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    requestAnimationFrame(frame);
  }

  window.livelyPropertyListener = (name, value) => {
    const num = Number(value);
    switch (name) {
      case 'drizzle':
        settings.drizzle = Math.max(30, Math.min(320, isNaN(num) ? 130 : num));
        buildRain();
        break;
      case 'drift':
        settings.drift = Math.max(0, Math.min(100, isNaN(num) ? 46 : num));
        break;
      case 'bokeh':
        settings.bokeh = Math.max(0, Math.min(100, isNaN(num) ? 68 : num));
        buildBokeh(palettes[settings.palette % palettes.length]);
        break;
      case 'glow':
        settings.glow = Math.max(0, Math.min(100, isNaN(num) ? 58 : num));
        break;
      case 'palette':
        settings.palette = Math.max(0, isNaN(num) ? 0 : num);
        buildBokeh(palettes[settings.palette % palettes.length]);
        break;
    }
  };

  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    if (!hidden) {
      lastFrame = performance.now();
      requestAnimationFrame(frame);
    }
  });

  resize();
  // Paint the first frame synchronously so the scene is never empty.
  frame(performance.now());
})();
