(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const palettes = [
    { bg: '#04050c', stars: '#d8f7ff', colors: ['#2ee6c5', '#5c7cff', '#a75cff', '#ff6ea9'], haze: '#17306b' },
    { bg: '#070510', stars: '#ffe8d5', colors: ['#ffb35c', '#ff6d8f', '#b45cff', '#5c9dff'], haze: '#4a1d56' },
    { bg: '#02080b', stars: '#d9fff2', colors: ['#54ffb1', '#2ed7ff', '#3d76ff', '#8b5cff'], haze: '#0b4c56' }
  ];

  const settings = {
    speed: 1,
    intensity: 68,
    glow: 62,
    showStars: true,
    palette: 0
  };

  let width = 0;
  let height = 0;
  let dpr = 1;
  let time = 0;
  let lastFrame = performance.now();
  let stars = [];
  let targetX = 0.5;
  let targetY = 0.42;
  let pointerX = 0.5;
  let pointerY = 0.42;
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
    buildStars();
  }

  function buildStars() {
    const count = Math.round((width * height) / 6200);
    stars = Array.from({ length: count }, (_, index) => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.72,
      radius: Math.random() * 1.25 + 0.18,
      alpha: Math.random() * 0.62 + 0.12,
      phase: Math.random() * Math.PI * 2,
      depth: Math.random() * 0.8 + 0.2,
      warm: index % 11 === 0
    }));
  }

  function hexToRgb(hex) {
    const value = hex.replace('#', '');
    return {
      r: parseInt(value.slice(0, 2), 16),
      g: parseInt(value.slice(2, 4), 16),
      b: parseInt(value.slice(4, 6), 16)
    };
  }

  function rgba(hex, alpha) {
    const c = hexToRgb(hex);
    return `rgba(${c.r},${c.g},${c.b},${alpha})`;
  }

  function paintBackdrop(palette) {
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);

    const horizon = ctx.createRadialGradient(
      width * (0.46 + (pointerX - 0.5) * 0.06),
      height * 0.42,
      0,
      width * 0.5,
      height * 0.54,
      Math.max(width, height) * 0.78
    );
    horizon.addColorStop(0, rgba(palette.haze, 0.24));
    horizon.addColorStop(0.48, rgba(palette.haze, 0.07));
    horizon.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = horizon;
    ctx.fillRect(0, 0, width, height);

    const floor = ctx.createLinearGradient(0, height * 0.62, 0, height);
    floor.addColorStop(0, 'rgba(0,0,0,0)');
    floor.addColorStop(1, 'rgba(1,2,6,0.92)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, height * 0.58, width, height * 0.42);
  }

  function paintStars(palette, now) {
    if (!settings.showStars) return;

    for (const star of stars) {
      const twinkle = 0.58 + 0.42 * Math.sin(now * 0.00065 + star.phase);
      const x = star.x + (pointerX - 0.5) * 22 * star.depth;
      const y = star.y + (pointerY - 0.5) * 10 * star.depth;
      ctx.beginPath();
      ctx.fillStyle = star.warm ? rgba('#ffd6b0', star.alpha * twinkle) : rgba(palette.stars, star.alpha * twinkle);
      ctx.arc(x, y, star.radius, 0, Math.PI * 2);
      ctx.fill();

      if (star.radius > 1.08) {
        ctx.fillStyle = rgba(palette.stars, star.alpha * twinkle * 0.12);
        ctx.fillRect(x - star.radius * 5, y - 0.35, star.radius * 10, 0.7);
      }
    }
  }

  function paintAurora(palette, now) {
    const colors = palette.colors;
    const intensity = settings.intensity / 100;
    const glow = settings.glow / 100;
    const curtainCount = 3;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let layer = 0; layer < curtainCount; layer++) {
      const color = colors[layer % colors.length];
      const secondary = colors[(layer + 1) % colors.length];
      const baseline = height * (0.19 + layer * 0.075);
      const amplitude = height * (0.055 + layer * 0.017);
      const step = Math.max(7, width / 150);
      const columns = Math.ceil(width / step) + 2;
      const drift = now * 0.000035 * settings.speed * (1 + layer * 0.16);

      ctx.beginPath();
      ctx.moveTo(-step, height);
      const ridge = [];

      for (let i = 0; i < columns; i++) {
        const x = i * step - step;
        const nx = x / Math.max(1, width);
        const wave =
          Math.sin(nx * 6.8 + drift + layer * 1.8) * amplitude +
          Math.sin(nx * 14.5 - drift * 1.6 + layer) * amplitude * 0.38 +
          Math.sin(nx * 3.1 + drift * 0.58) * amplitude * 0.72;
        const y = baseline + wave + (pointerY - 0.5) * 16 * (layer + 1);
        ridge.push([x, y]);
        ctx.lineTo(x, y);
      }

      ctx.lineTo(width + step, height);
      ctx.closePath();

      const fill = ctx.createLinearGradient(0, baseline - amplitude * 1.8, 0, height * 0.78);
      fill.addColorStop(0, rgba(color, 0.01));
      fill.addColorStop(0.3, rgba(color, 0.17 * intensity + 0.03));
      fill.addColorStop(0.56, rgba(secondary, 0.12 * intensity + 0.02));
      fill.addColorStop(0.82, rgba(secondary, 0.025));
      fill.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < ridge.length; i++) {
        const [x, y] = ridge[i];
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rgba(color, 0.2 + glow * 0.3);
      ctx.lineWidth = 1.1 + glow * 2.4;
      ctx.shadowBlur = 10 + glow * 28;
      ctx.shadowColor = rgba(color, 0.7);
      ctx.stroke();
      ctx.shadowBlur = 0;

      for (let ribbon = 0; ribbon < 3; ribbon++) {
        const offset = 26 + ribbon * 30 + layer * 14;
        ctx.beginPath();
        for (let i = 0; i < ridge.length; i++) {
          const [x, y] = ridge[i];
          const shimmer = Math.sin(i * 0.26 + now * 0.0012 + ribbon) * 8;
          if (i === 0) ctx.moveTo(x, y + offset + shimmer);
          else ctx.lineTo(x, y + offset + shimmer);
        }
        ctx.strokeStyle = rgba(ribbon % 2 ? secondary : color, (0.06 + glow * 0.07) * intensity);
        ctx.lineWidth = 0.7 + ribbon * 0.55;
        ctx.stroke();
      }
    }

    const core = ctx.createRadialGradient(
      width * (0.5 + (pointerX - 0.5) * 0.06),
      height * 0.26,
      0,
      width * 0.5,
      height * 0.3,
      width * 0.5
    );
    core.addColorStop(0, rgba(colors[0], 0.12 * intensity));
    core.addColorStop(0.42, rgba(colors[2], 0.05 * intensity));
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, width, height);

    ctx.restore();
  }

  function paintHorizon(palette) {
    const baseline = height * 0.805;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 20; x += 20) {
      const nx = x / Math.max(1, width);
      const y = baseline +
        Math.sin(nx * 8.3 + 1.8) * height * 0.022 +
        Math.sin(nx * 19.1 - 0.4) * height * 0.009;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    const ridge = ctx.createLinearGradient(0, baseline - 20, 0, height);
    ridge.addColorStop(0, rgba(palette.haze, 0.1));
    ridge.addColorStop(1, 'rgba(2,3,8,0.98)');
    ctx.fillStyle = ridge;
    ctx.fill();

    const reflection = ctx.createLinearGradient(0, baseline, 0, height);
    reflection.addColorStop(0, rgba(palette.colors[0], 0.05));
    reflection.addColorStop(0.4, 'rgba(0,0,0,0)');
    ctx.fillStyle = reflection;
    ctx.fillRect(0, baseline, width, height - baseline);
  }

  function frame(now) {
    if (hidden) return;

    const delta = Math.min(48, now - lastFrame);
    lastFrame = now;
    time += delta * 0.001 * settings.speed;

    pointerX += (targetX - pointerX) * 0.025;
    pointerY += (targetY - pointerY) * 0.025;

    const palette = palettes[settings.palette % palettes.length];
    paintBackdrop(palette);
    paintStars(palette, reduceMotion ? 0 : now);
    paintAurora(palette, reduceMotion ? 0 : now * (0.25 + settings.speed * 0.75));
    paintHorizon(palette);

    requestAnimationFrame(frame);
  }

  window.livelyPropertyListener = (name, value) => {
    switch (name) {
      case 'speed': settings.speed = Math.max(0, Number(value) || 0); break;
      case 'intensity': settings.intensity = Math.max(0, Math.min(100, Number(value) || 0)); break;
      case 'glow': settings.glow = Math.max(0, Math.min(100, Number(value) || 0)); break;
      case 'showStars': settings.showStars = Boolean(value); break;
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
