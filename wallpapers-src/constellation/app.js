(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, t = 0, last = performance.now(), paused = false;
  let mx = 0.5, my = 0.5, px = 0.5, py = 0.5;
  function resize() {
    W = Math.max(320, window.innerWidth); H = Math.max(240, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (typeof onResize === 'function') onResize();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', e => { mx = e.clientX / W; my = e.clientY / H; });
  document.addEventListener('visibilitychange', () => { paused = document.hidden; last = performance.now(); });
  window.livelyWallpaperPlaybackChanged = data => {
    try { paused = !!(typeof data === 'string' ? JSON.parse(data) : data).IsPaused; } catch (e) { /* ignore */ }
    last = performance.now();
  };
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused) {
      t += dt * (reduceMotion ? 0.15 : 1);
      px += (mx - px) * 0.04; py += (my - py) * 0.04;
      draw(dt);
    }
    requestAnimationFrame(frame);
  }

  const palettes = [
    { bg: '#030712', dot: '#dbeafe', link: '96,165,250' },
    { bg: '#02120c', dot: '#d1fae5', link: '52,211,153' },
    { bg: '#140a02', dot: '#fef3c7', link: '245,158,11' }
  ];
  const s = { density: 90, linkDistance: 130, speed: 1, palette: 0, mouseLinks: true };
  let pts = [];
  function seed() {
    pts = Array.from({ length: s.density }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 14,
      r: Math.random() * 1.6 + 0.6 }));
  }
  function onResize() { seed(); }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
    const cxp = px * W, cyp = py * H, maxD = s.linkDistance;
    for (const a of pts) {
      a.x += a.vx * dt * s.speed; a.y += a.vy * dt * s.speed;
      if (a.x < -20) a.x = W + 20; if (a.x > W + 20) a.x = -20;
      if (a.y < -20) a.y = H + 20; if (a.y > H + 20) a.y = -20;
    }
    ctx.lineWidth = 1;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
      if (d2 < maxD * maxD) {
        ctx.strokeStyle = 'rgba(' + p.link + ',' + (0.32 * (1 - Math.sqrt(d2) / maxD)).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    if (s.mouseLinks) for (const a of pts) {
      const dx = a.x - cxp, dy = a.y - cyp, d = Math.hypot(dx, dy);
      if (d < maxD * 1.5) {
        ctx.strokeStyle = 'rgba(' + p.link + ',' + (0.55 * (1 - d / (maxD * 1.5))).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(cxp, cyp); ctx.stroke();
      }
    }
    ctx.fillStyle = p.dot;
    for (const a of pts) { ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 6.283); ctx.fill(); }
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'density') { s.density = Math.max(10, Number(value) || 90); seed(); }
    else if (name === 'linkDistance') s.linkDistance = Math.max(30, Number(value) || 130);
    else if (name === 'speed') s.speed = Math.max(0, Number(value) || 0);
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'mouseLinks') s.mouseLinks = !!value;
  };

  resize();
  requestAnimationFrame(frame);
})();
