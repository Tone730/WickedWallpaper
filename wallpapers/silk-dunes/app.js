(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const palettes = [
    { bg0: '#0a0704', bg1: '#241206', sun: '#ffd9a0', a: '#ffcf8a', b: '#ff7a45', c: '#6d2b12', dust: '#fff2d8' },
    { bg0: '#0a0508', bg1: '#210c18', sun: '#ffd6ec', a: '#ffb1cd', b: '#b46cff', c: '#43164a', dust: '#ffe8f6' },
    { bg0: '#03080c', bg1: '#061a25', sun: '#d6f6ff', a: '#a8ecff', b: '#4f8cff', c: '#0d2c48', dust: '#e8fbff' }
  ];

  const settings = { layers: 26, speed: 1, amplitude: 58, glow: 54, palette: 0 };

  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastFrame = performance.now();
  let hidden = false;
  let targetX = 0.5;
  let pointerX = 0.5;
  let dust = [];

  function hexToRgb(hex) {
    const v = hex.replace('#', '');
    return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) };
  }

  function rgba(hex, a) {
    const c = hexToRgb(hex);
    return `rgba(${c.r},${c.g},${c.b},${a})`;
  }

  function toRgb(c) {
    return typeof c === 'string' ? hexToRgb(c) : c;
  }

  function mix(c1, c2, t) {
    const a = toRgb(c1);
    const b = toRgb(c2);
    const k = Math.max(0, Math.min(1, t));
    return {
      r: Math.round(a.r + (b.r - a.r) * k),
      g: Math.round(a.g + (b.g - a.g) * k),
      b: Math.round(a.b + (b.b - a.b) * k)
    };
  }

  function rgbaMix(c, a) {
    return `rgba(${c.r},${c.g},${c.b},${a})`;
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
    buildDust();
  }

  function buildDust() {
    const count = Math.round((width * height) / 34000);
    dust = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.62,
      r: Math.random() * 1.1 + 0.3,
      a: Math.random() * 0.26 + 0.05,
      phase: Math.random() * Math.PI * 2
    }));
  }

  function sky(palette) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, palette.bg0);
    sky.addColorStop(0.48, palette.bg1);
    sky.addColorStop(0.72, palette.bg0);
    sky.addColorStop(1, '#050302');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const sunX = width * (0.5 + (pointerX - 0.5) * 0.05);
    const sunY = height * 0.44;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, Math.max(width, height) * 0.62);
    glow.addColorStop(0, rgba(palette.sun, 0.22 + settings.glow / 100 * 0.22));
    glow.addColorStop(0.16, rgba(palette.a, 0.1));
    glow.addColorStop(0.42, rgba(palette.b, 0.04));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const core = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, Math.min(width, height) * 0.14);
    core.addColorStop(0, rgba(palette.sun, 0.5));
    core.addColorStop(0.4, rgba(palette.sun, 0.14));
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(sunX, sunY, Math.min(width, height) * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawDust(palette, now) {
    for (const p of dust) {
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0009 + p.phase);
      ctx.fillStyle = rgba(palette.dust, p.a * pulse);
      ctx.beginPath();
      ctx.arc(p.x + (pointerX - 0.5) * 12, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function duneLayer(palette, now, layer, total) {
    const depth = layer / Math.max(1, total - 1); // 0 = far, 1 = near
    const baseY = height * (0.52 + depth * 0.46);
    const amp = height * (settings.amplitude / 100) * (0.01 + depth * 0.045);
    const speed = (reduceMotion ? 0 : now * 0.00006) * settings.speed * (0.5 + depth * 1.4);
    const color = mix(palette.a, palette.c, 0.18 + depth * 0.82);
    const phase = layer * 0.55 + speed;

    ctx.beginPath();
    const step = Math.max(8, width / 190);
    let firstY = baseY;
    for (let x = -step; x <= width + step; x += step) {
      const nx = x / Math.max(1, width);
      const y =
        baseY +
        Math.sin(nx * 3.4 + phase) * amp * 1.15 +
        Math.sin(nx * 7.9 - phase * 0.7 + layer * 0.3) * amp * 0.42 +
        Math.cos(nx * 1.9 + phase * 1.3) * amp * 0.6 +
        (pointerX - 0.5) * (6 + depth * 22);
      if (x <= -step) {
        ctx.moveTo(x, y);
        firstY = y;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.lineTo(width + step, height + 40);
    ctx.lineTo(-step, height + 40);
    ctx.closePath();

    const fill = ctx.createLinearGradient(0, Math.min(firstY, baseY) - amp, 0, height);
    fill.addColorStop(0, rgbaMix(mix(color, palette.sun, 0.26 - depth * 0.2), 0.95));
    fill.addColorStop(0.2, rgbaMix(color, 0.97));
    fill.addColorStop(0.6, rgbaMix(mix(color, palette.c, 0.35 + depth * 0.25), 0.98));
    fill.addColorStop(1, rgbaMix(mix(color, palette.bg0, 0.82), 1));
    ctx.fillStyle = fill;
    ctx.fill();

    // Shadowed trough under each crest, then the lit rim, keeps the folds readable.
    ctx.save();
    ctx.strokeStyle = rgba(palette.bg0, 0.34);
    ctx.lineWidth = 2 + depth * 2.4;
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgbaMix(mix(palette.sun, color, 0.4), 0.08 + settings.glow / 100 * 0.16 * (1 - depth * 0.45));
    ctx.lineWidth = 0.7 + depth * 1.2;
    ctx.stroke();
    ctx.restore();
  }

  function frame(now) {
    if (hidden) return;
    lastFrame = now;
    pointerX += (targetX - pointerX) * 0.02;

    const palette = palettes[settings.palette % palettes.length];
    const motionNow = reduceMotion ? 0 : now;

    sky(palette);
    drawDust(palette, motionNow);

    const total = Math.max(8, Math.min(48, Math.round(settings.layers)));
    for (let i = 0; i < total; i++) duneLayer(palette, motionNow, i, total);

    const haze = ctx.createLinearGradient(0, 0, 0, height * 0.5);
    haze.addColorStop(0, 'rgba(4,2,1,.36)');
    haze.addColorStop(1, 'rgba(4,2,1,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, width, height * 0.5);

    requestAnimationFrame(frame);
  }

  window.livelyPropertyListener = (name, value) => {
    const num = Number(value);
    switch (name) {
      case 'layers': settings.layers = Math.max(8, Math.min(48, isNaN(num) ? 26 : num)); break;
      case 'speed': settings.speed = Math.max(0, Math.min(3, isNaN(num) ? 1 : num)); break;
      case 'amplitude': settings.amplitude = Math.max(0, Math.min(100, isNaN(num) ? 58 : num)); break;
      case 'glow': settings.glow = Math.max(0, Math.min(100, isNaN(num) ? 54 : num)); break;
      case 'palette': settings.palette = Math.max(0, isNaN(num) ? 0 : num); break;
    }
  };

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', (event) => {
    targetX = event.clientX / Math.max(1, window.innerWidth);
  }, { passive: true });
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
