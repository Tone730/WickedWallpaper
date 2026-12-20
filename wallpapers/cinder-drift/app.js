(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const palettes = [
    { bg: '#080403', ember: '#ff8a3d', hot: '#ffd9a0', smoke: '#4d2118', ridge: '#0c0706' },
    { bg: '#05060a', ember: '#65c7ff', hot: '#d7f5ff', smoke: '#17334d', ridge: '#060a0f' },
    { bg: '#070607', ember: '#d48cff', hot: '#ffe0ff', smoke: '#3b1e4d', ridge: '#0b080d' }
  ];

  const settings = { embers: 72, wind: 28, heat: 58, palette: 0, smoke: true };
  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastFrame = performance.now();
  let targetX = 0.5;
  let pointerX = 0.5;
  let particles = [];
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
    seedParticles();
  }

  function seedParticles() {
    const count = Math.round((width * height) / 6200);
    particles = Array.from({ length: count }, () => spawn(true));
  }

  function spawn(anywhere) {
    const depth = Math.random() * 0.9 + 0.1;
    return {
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : height + Math.random() * 30,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(Math.random() * 0.55 + 0.18) * (0.55 + depth),
      radius: (Math.random() * 1.8 + 0.55) * (0.55 + depth),
      life: Math.random() * 0.7 + 0.3,
      phase: Math.random() * Math.PI * 2,
      depth,
      flare: Math.random() > 0.9
    };
  }

  function hexToRgb(hex) {
    const v = hex.replace('#', '');
    return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) };
  }

  function rgba(hex, a) {
    const c = hexToRgb(hex);
    return `rgba(${c.r},${c.g},${c.b},${a})`;
  }

  function paintBackdrop(palette) {
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);

    const heat = settings.heat / 100;
    const glow = ctx.createRadialGradient(
      width * (0.5 + (pointerX - 0.5) * 0.08),
      height * 0.82,
      0,
      width * 0.5,
      height * 0.74,
      Math.max(width, height) * 0.62
    );
    glow.addColorStop(0, rgba(palette.smoke, 0.28 + heat * 0.22));
    glow.addColorStop(0.4, rgba(palette.smoke, 0.11 + heat * 0.06));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  function paintSmoke(palette, now) {
    if (!settings.smoke) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 7; i++) {
      const x = width * (0.1 + i * 0.135) + Math.sin(now * 0.00008 + i * 1.7) * width * 0.05;
      const y = height * (0.42 + (i % 3) * 0.09) + Math.cos(now * 0.00006 + i) * height * 0.03;
      const r = Math.max(width, height) * (0.16 + (i % 3) * 0.035);
      const plume = ctx.createRadialGradient(x, y, 0, x, y, r);
      plume.addColorStop(0, rgba(palette.smoke, 0.022));
      plume.addColorStop(0.6, rgba(palette.smoke, 0.009));
      plume.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = plume;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function paintRidge(palette) {
    const baseline = height * 0.82;
    const crest = [];
    for (let x = 0; x <= width + 24; x += 24) {
      const nx = x / Math.max(1, width);
      crest.push([
        x,
        baseline +
          Math.sin(nx * 5.6 + 0.4) * height * 0.028 +
          Math.sin(nx * 13.4 - 1.2) * height * 0.012
      ]);
    }

    ctx.beginPath();
    ctx.moveTo(0, height);
    for (const [x, y] of crest) ctx.lineTo(x, y);
    ctx.lineTo(width, height);
    ctx.closePath();
    const ridge = ctx.createLinearGradient(0, baseline - 40, 0, height);
    ridge.addColorStop(0, rgba(palette.smoke, 0.34));
    ridge.addColorStop(0.5, rgba(palette.ridge, 0.96));
    ridge.addColorStop(1, '#040302');
    ctx.fillStyle = ridge;
    ctx.fill();

    // Warm rim light along the crest so the silhouette reads at any screen size.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    crest.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.strokeStyle = rgba(palette.ember, 0.34);
    ctx.lineWidth = 1.4;
    ctx.shadowBlur = 26;
    ctx.shadowColor = rgba(palette.ember, 0.8);
    ctx.stroke();
    ctx.restore();
  }

  function paintParticles(palette, now) {
    const wind = (settings.wind / 100 - 0.5) * 0.42;
    const heat = settings.heat / 100;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      const sway = Math.sin(now * 0.0011 + p.phase) * 0.14;
      p.x += p.vx + wind * p.depth + sway;
      p.y += p.vy * (0.7 + heat * 0.65);
      p.life -= 0.0009;
      p.phase += 0.005;

      if (p.y < -12 || p.life <= 0) {
        Object.assign(p, spawn(false));
        p.x = Math.random() * width;
      }
      if (p.x < -12) p.x = width + 12;
      if (p.x > width + 12) p.x = -12;

      const flicker = 0.62 + 0.38 * Math.sin(now * 0.003 + p.phase * 4);
      const alpha = Math.min(1, p.life * 1.15) * flicker;
      const color = p.flare ? palette.hot : palette.ember;
      const r = p.radius * (0.95 + heat * 0.4);

      const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 8);
      halo.addColorStop(0, rgba(color, alpha * 0.55));
      halo.addColorStop(0.25, rgba(color, alpha * 0.18));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = rgba(color, alpha);
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      if (p.flare) {
        ctx.fillStyle = rgba(palette.hot, alpha * 0.34);
        ctx.fillRect(p.x - r * 7, p.y - 0.35, r * 14, 0.7);
        ctx.fillRect(p.x - 0.35, p.y - r * 5, 0.7, r * 10);
      }
    }
    ctx.restore();
  }

  function frame(now) {
    if (hidden) return;
    const delta = Math.min(48, now - lastFrame);
    lastFrame = now;
    pointerX += (targetX - pointerX) * 0.02;
    const palette = palettes[settings.palette % palettes.length];
    const motionNow = reduceMotion ? 0 : now;

    paintBackdrop(palette);
    paintSmoke(palette, motionNow);
    paintRidge(palette);
    paintParticles(palette, motionNow);
    requestAnimationFrame(frame);
  }

  window.livelyPropertyListener = (name, value) => {
    switch (name) {
      case 'embers': settings.embers = Math.max(20, Math.min(100, Number(value) || 20)); break;
      case 'wind': settings.wind = Math.max(0, Math.min(100, Number(value) || 0)); break;
      case 'heat': settings.heat = Math.max(0, Math.min(100, Number(value) || 0)); break;
      case 'palette': settings.palette = Math.max(0, Number(value) || 0); break;
      case 'smoke': settings.smoke = Boolean(value); break;
    }
  };

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', (event) => {
    targetX = event.clientX / Math.max(1, width);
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
