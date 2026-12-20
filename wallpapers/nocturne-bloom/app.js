(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const palettes = [
    { bg: '#06050b', core: '#fff0c8', inner: '#ff9fbe', outer: '#b46cff', dust: '#ffe6f4', halo: '#4a1245' },
    { bg: '#040a0a', core: '#eafff8', inner: '#6affd9', outer: '#4f8cff', dust: '#d6fff6', halo: '#0a3b40' },
    { bg: '#0a0705', core: '#fff4d0', inner: '#ffbe67', outer: '#ff5f6f', dust: '#ffe8c8', halo: '#4d2410' }
  ];

  const settings = { bloom: 1, glow: 64, petals: 13, palette: 0, drift: 1 };
  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastFrame = performance.now();
  let pointerX = 0.5;
  let pointerY = 0.48;
  let targetX = 0.5;
  let targetY = 0.48;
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
    const count = Math.round((width * height) / 12000);
    dust = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.7 + 0.35,
      a: Math.random() * 0.42 + 0.08,
      vx: (Math.random() - 0.5) * 0.06,
      vy: -(Math.random() * 0.08 + 0.015),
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
      width * (0.52 + (pointerX - 0.5) * 0.05),
      height * (0.46 + (pointerY - 0.5) * 0.04),
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.62
    );
    halo.addColorStop(0, rgba(palette.halo, 0.42));
    halo.addColorStop(0.36, rgba(palette.halo, 0.15));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
  }

  function drawDust(palette, now) {
    for (const p of dust) {
      p.x += p.vx + Math.sin(now * 0.00028 + p.phase) * 0.035;
      p.y += p.vy;
      if (p.y < -8) { p.y = height + 8; p.x = Math.random() * width; }
      if (p.x < -8) p.x = width + 8;
      if (p.x > width + 8) p.x = -8;

      const pulse = 0.7 + 0.3 * Math.sin(now * 0.0009 + p.phase);
      ctx.beginPath();
      ctx.fillStyle = rgba(palette.dust, p.a * pulse);
      ctx.arc(p.x + (pointerX - 0.5) * 12, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function petalPath(length, spread, bend) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(
      -spread * 0.35, -length * 0.25,
      -spread * 0.62, -length * 0.72,
      0, -length
    );
    ctx.bezierCurveTo(
      spread * 0.62, -length * 0.72,
      spread * 0.35, -length * 0.25,
      0, 0
    );
    ctx.closePath();
  }

  function drawFlower(palette, now) {
    const cx = width * (0.52 + (pointerX - 0.5) * 0.045);
    const cy = height * (0.48 + (pointerY - 0.5) * 0.035);
    const radius = Math.min(width, height) * 0.34;
    const petalCount = Math.max(7, Math.min(24, Math.round(settings.petals)));
    const bloom = settings.bloom;
    const glow = settings.glow / 100;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';

    const coreGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.4);
    coreGlow.addColorStop(0, rgba(palette.core, 0.28 + glow * 0.26));
    coreGlow.addColorStop(0.24, rgba(palette.inner, 0.12 + glow * 0.1));
    coreGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Petals use normal blending so their colour stays saturated where they overlap.
    ctx.globalCompositeOperation = 'source-over';

    for (let ring = 0; ring < 3; ring++) {
      const ringScale = 1 - ring * 0.23;
      const offset = ring * Math.PI / petalCount + now * 0.000018 * (ring % 2 ? -1 : 1) * settings.drift;
      for (let i = 0; i < petalCount; i++) {
        const angle = (i / petalCount) * Math.PI * 2 + offset;
        const breathe = 1 + Math.sin(now * 0.00032 * bloom + i * 0.85 + ring) * 0.055;
        const length = radius * ringScale * breathe * (0.72 + 0.28 * bloom);
        const spread = radius * (0.19 + ring * 0.025) * (0.85 + 0.2 * Math.sin(now * 0.00022 + i));

        ctx.save();
        ctx.rotate(angle);
        petalPath(length, spread, ring);

        const fill = ctx.createLinearGradient(0, 0, 0, -length);
        fill.addColorStop(0, rgba(palette.inner, 0.16 + ring * 0.04));
        fill.addColorStop(0.28, rgba(palette.outer, 0.3 + ring * 0.05));
        fill.addColorStop(0.68, rgba(palette.inner, 0.42 + glow * 0.16));
        fill.addColorStop(0.92, rgba(palette.core, 0.62 + glow * 0.2));
        fill.addColorStop(1, rgba(palette.core, 0.06));
        ctx.fillStyle = fill;
        ctx.fill();

        ctx.strokeStyle = rgba(ring === 0 ? palette.core : palette.inner, 0.3 + glow * 0.24);
        ctx.lineWidth = 0.65 + ring * 0.15;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, -length * 0.12);
        ctx.quadraticCurveTo(spread * 0.05, -length * 0.55, 0, -length * 0.94);
        ctx.strokeStyle = rgba(palette.core, 0.07 + glow * 0.06);
        ctx.lineWidth = 0.55;
        ctx.stroke();
        ctx.restore();
      }
    }

    const heart = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.32);
    heart.addColorStop(0, rgba(palette.core, 0.85));
    heart.addColorStop(0.18, rgba(palette.inner, 0.45));
    heart.addColorStop(0.52, rgba(palette.outer, 0.14));
    heart.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = heart;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.32, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, 2.2 + glow * 2, 0, Math.PI * 2);
    ctx.fillStyle = rgba(palette.core, 0.85);
    ctx.shadowBlur = 26 + glow * 34;
    ctx.shadowColor = palette.core;
    ctx.fill();
    ctx.restore();
  }

  function frame(now) {
    if (hidden) return;
    const delta = Math.min(48, now - lastFrame);
    lastFrame = now;
    pointerX += (targetX - pointerX) * 0.03;
    pointerY += (targetY - pointerY) * 0.03;

    const palette = palettes[settings.palette % palettes.length];
    const motionNow = reduceMotion ? 0 : now;

    backdrop(palette);
    drawDust(palette, motionNow);
    drawFlower(palette, motionNow);
    requestAnimationFrame(frame);
  }

  window.livelyPropertyListener = (name, value) => {
    switch (name) {
      case 'bloom': settings.bloom = Math.max(0.1, Number(value) || 0.1); break;
      case 'glow': settings.glow = Math.max(0, Math.min(100, Number(value) || 0)); break;
      case 'petals': settings.petals = Math.max(7, Math.min(24, Number(value) || 13)); break;
      case 'palette': settings.palette = Math.max(0, Number(value) || 0); break;
      case 'drift': settings.drift = Math.max(0, Number(value) || 0); break;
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
