(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const palettes = [
    { bg: '#03060c', a: '#38e8ff', b: '#5468ff', c: '#b35cff', dust: '#d8fbff' },
    { bg: '#050508', a: '#ffb25c', b: '#ff5c88', c: '#8b5cff', dust: '#fff0d8' },
    { bg: '#020807', a: '#5cffc8', b: '#33b7ff', c: '#6f6cff', dust: '#dcfff4' }
  ];

  const settings = { speed: 1, amplitude: 58, glow: 62, lines: 46, palette: 0 };
  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastFrame = performance.now();
  let targetX = 0.5;
  let targetY = 0.5;
  let pointerX = 0.5;
  let pointerY = 0.5;
  let dust = [];
  let hidden = false;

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
    const count = Math.round((width * height) / 16000);
    dust = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.25 + 0.25,
      a: Math.random() * 0.34 + 0.06,
      phase: Math.random() * Math.PI * 2
    }));
  }

  function hexToRgb(hex) {
    const v = hex.replace('#', '');
    return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) };
  }

  function rgba(hex, a) {
    const c = hexToRgb(hex);
    return `rgba(${c.r},${c.g},${c.b},${a})`;
  }

  function backdrop(palette) {
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);
    const halo = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.64
    );
    halo.addColorStop(0, rgba(palette.b, 0.12));
    halo.addColorStop(0.44, rgba(palette.c, 0.045));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
  }

  function waveLine(palette, now, layer, total) {
    const progress = layer / Math.max(1, total - 1);
    const yBase = height * (0.16 + progress * 0.68);
    const amplitude = height * (0.025 + settings.amplitude / 100 * 0.065);
    const phase = now * (0.00016 + settings.speed * 0.00012) + layer * 0.42;
    const color = layer % 3 === 0 ? palette.a : layer % 3 === 1 ? palette.b : palette.c;

    ctx.beginPath();
    const step = Math.max(8, width / 150);
    for (let x = -step; x <= width + step; x += step) {
      const nx = x / Math.max(1, width);
      const envelope = Math.sin(nx * Math.PI);
      const y =
        yBase +
        Math.sin(nx * 6.2 + phase) * amplitude * (0.4 + envelope * 0.6) +
        Math.sin(nx * 13.7 - phase * 1.7) * amplitude * 0.24 +
        Math.cos(nx * 3.1 + phase * 0.55) * amplitude * 0.45 +
        (pointerY - 0.5) * 16 * (0.4 + progress);
      if (x <= -step) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, rgba(color, 0.01));
    gradient.addColorStop(0.2, rgba(color, 0.1 + settings.glow / 100 * 0.1));
    gradient.addColorStop(0.5, rgba(palette.a, 0.32 + settings.glow / 100 * 0.28));
    gradient.addColorStop(0.78, rgba(color, 0.13 + settings.glow / 100 * 0.1));
    gradient.addColorStop(1, rgba(color, 0.01));
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 0.8 + progress * 1.1;
    ctx.stroke();

    if (layer % 5 === 0) {
      ctx.strokeStyle = rgba(palette.dust, 0.08 + settings.glow / 100 * 0.08);
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }
  }

  function drawDust(palette, now) {
    for (const p of dust) {
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0008 + p.phase);
      ctx.beginPath();
      ctx.fillStyle = rgba(palette.dust, p.a * pulse);
      ctx.arc(p.x + (pointerX - 0.5) * 18, p.y + (pointerY - 0.5) * 8, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function frame(now) {
    if (hidden) return;
    const delta = Math.min(48, now - lastFrame);
    lastFrame = now;
    pointerX += (targetX - pointerX) * 0.025;
    pointerY += (targetY - pointerY) * 0.025;

    const palette = palettes[settings.palette % palettes.length];
    const motionNow = reduceMotion ? 0 : now;

    backdrop(palette);
    drawDust(palette, motionNow);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const count = Math.max(12, Math.min(80, Math.round(settings.lines)));
    for (let i = 0; i < count; i++) waveLine(palette, motionNow, i, count);
    ctx.restore();

    const horizon = ctx.createLinearGradient(0, height * 0.82, 0, height);
    horizon.addColorStop(0, 'rgba(2,4,9,0)');
    horizon.addColorStop(1, 'rgba(2,4,9,.7)');
    ctx.fillStyle = horizon;
    ctx.fillRect(0, height * 0.82, width, height * 0.18);
    requestAnimationFrame(frame);
  }

  window.livelyPropertyListener = (name, value) => {
    switch (name) {
      case 'speed': settings.speed = Math.max(0, Number(value) || 0); break;
      case 'amplitude': settings.amplitude = Math.max(0, Math.min(100, Number(value) || 0)); break;
      case 'glow': settings.glow = Math.max(0, Math.min(100, Number(value) || 0)); break;
      case 'lines': settings.lines = Math.max(12, Math.min(80, Number(value) || 46)); break;
      case 'palette': settings.palette = Math.max(0, Number(value) || 0); break;
    }
  };

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', (event) => {
    targetX = event.clientX / Math.max(1, width);
    targetY = event.clientY / Math.max(1, height);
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
