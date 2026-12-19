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
    { bg: '#010208', colors: ['#e0f2fe', '#7dd3fc', '#38bdf8', '#ffffff'] },
    { bg: '#0a0302', colors: ['#ffedd5', '#fdba74', '#f97316', '#ffffff'] },
    { bg: '#070213', colors: ['#f5d0fe', '#d8b4fe', '#a855f7', '#ffffff'] }
  ];
  const s = { speed: 50, density: 260, palette: 0, steer: true };
  let stars = [];
  function spawn(st) {
    st.a = Math.random() * Math.PI * 2;
    st.d = Math.random() * 0.25 + 0.02;
    st.c = (Math.random() * 4) | 0;
    return st;
  }
  function seed() { stars = Array.from({ length: s.density }, () => { const st = spawn({}); st.d = Math.random(); return st; }); }
  function onResize() { seed(); }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    ctx.fillStyle = p.bg; ctx.globalAlpha = 0.55; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    const cx = W * (s.steer ? 0.5 + (px - 0.5) * 0.35 : 0.5);
    const cy = H * (s.steer ? 0.5 + (py - 0.5) * 0.35 : 0.5);
    const maxR = Math.hypot(W, H) * 0.62, vel = 0.06 + (s.speed / 100) * 0.85;
    ctx.lineCap = 'round';
    for (const st of stars) {
      const prev = st.d;
      st.d += dt * vel * (0.25 + st.d);
      if (st.d > 1) spawn(st);
      const r1 = Math.pow(prev, 2.2) * maxR, r2 = Math.pow(st.d, 2.2) * maxR;
      ctx.strokeStyle = p.colors[st.c];
      ctx.globalAlpha = Math.min(1, st.d * 2.2);
      ctx.lineWidth = 0.6 + st.d * 2.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(st.a) * r1, cy + Math.sin(st.a) * r1);
      ctx.lineTo(cx + Math.cos(st.a) * r2, cy + Math.sin(st.a) * r2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'speed') s.speed = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'density') { s.density = Math.max(30, Number(value) || 260); seed(); }
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'steer') s.steer = !!value;
  };

  resize();
  requestAnimationFrame(frame);
})();
