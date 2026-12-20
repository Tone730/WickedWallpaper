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

  const s = { format24: false, showSeconds: true, showDate: true, skyMode: 0 };
  const SKY = [
    { h: 0, top: '#020617', mid: '#0b1026', bot: '#1e1b4b', glow: '#312e81' },
    { h: 5, top: '#0b1026', mid: '#312e81', bot: '#7c2d12', glow: '#f59e0b' },
    { h: 7, top: '#1d4ed8', mid: '#f59e0b', bot: '#fda4af', glow: '#fde68a' },
    { h: 10, top: '#0369a1', mid: '#38bdf8', bot: '#bae6fd', glow: '#fef9c3' },
    { h: 16, top: '#075985', mid: '#0ea5e9', bot: '#fde68a', glow: '#fbbf24' },
    { h: 19, top: '#1e1b4b', mid: '#9d174d', bot: '#f97316', glow: '#fdba74' },
    { h: 21, top: '#020617', mid: '#111827', bot: '#312e81', glow: '#6366f1' },
    { h: 24, top: '#020617', mid: '#0b1026', bot: '#1e1b4b', glow: '#312e81' }
  ];
  function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function mix(a, b, k) {
    const A = hexRgb(a), B = hexRgb(b);
    return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',') + ')';
  }
  function skyAt(hour) {
    for (let i = 0; i < SKY.length - 1; i++) {
      if (hour >= SKY[i].h && hour <= SKY[i + 1].h) {
        const k = (hour - SKY[i].h) / Math.max(0.001, SKY[i + 1].h - SKY[i].h);
        return { top: mix(SKY[i].top, SKY[i + 1].top, k), mid: mix(SKY[i].mid, SKY[i + 1].mid, k),
                 bot: mix(SKY[i].bot, SKY[i + 1].bot, k), glow: mix(SKY[i].glow, SKY[i + 1].glow, k) };
      }
    }
    return SKY[0];
  }
  function draw() {
    const now = new Date();
    const hour = s.skyMode === 1 ? 6.8 : s.skyMode === 2 ? 0.5
      : now.getHours() + now.getMinutes() / 60;
    const sky = skyAt(hour);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky.top); g.addColorStop(0.55, sky.mid); g.addColorStop(1, sky.bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const sunK = Math.max(0, Math.min(1, (hour - 5.5) / 14));
    const sunX = W * (0.12 + sunK * 0.76) + (px - 0.5) * 24;
    const sunY = H * 0.82 - Math.sin(sunK * Math.PI) * H * 0.58;
    const night = hour < 5.5 || hour > 20;
    ctx.save();
    ctx.shadowColor = night ? '#e2e8f0' : sky.glow; ctx.shadowBlur = 90;
    ctx.fillStyle = night ? '#f1f5f9' : '#fff7ed';
    ctx.beginPath();
    ctx.arc(night ? W * 0.8 : sunX, night ? H * 0.2 : sunY, Math.min(W, H) * 0.045, 0, 6.283);
    ctx.fill(); ctx.restore();
    if (night) for (let i = 0; i < 110; i++) {
      const x = (i * 211.7) % W, y = (i * 131.3) % (H * 0.7);
      ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t * 0.9 + i * 1.7));
      ctx.fillStyle = '#e0e7ff'; ctx.fillRect(x, y, 1.8, 1.8);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(2,6,23,.55)';
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8)
      ctx.lineTo(x, H * 0.88 - Math.sin(x * 0.004 + 2) * H * 0.035 - Math.sin(x * 0.011) * H * 0.012);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    let hh = now.getHours();
    const suffix = s.format24 ? '' : (hh >= 12 ? ' PM' : ' AM');
    if (!s.format24) hh = hh % 12 || 12;
    const pad = n => String(n).padStart(2, '0');
    let timeText = (s.format24 ? pad(hh) : hh) + ':' + pad(now.getMinutes());
    if (s.showSeconds) timeText += ':' + pad(now.getSeconds());
    timeText += suffix;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,.94)';
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 26;
    ctx.font = '200 ' + Math.round(Math.min(W, H) * 0.17) + 'px "Segoe UI Variable", "Segoe UI", sans-serif';
    ctx.fillText(timeText, W / 2, H * 0.46);
    if (s.showDate) {
      ctx.font = '400 ' + Math.round(Math.min(W, H) * 0.032) + 'px "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,.78)';
      ctx.fillText(now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }), W / 2, H * 0.46 + Math.min(W, H) * 0.075);
    }
    ctx.shadowBlur = 0; ctx.textAlign = 'left';
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'format24') s.format24 = !!value;
    else if (name === 'showSeconds') s.showSeconds = !!value;
    else if (name === 'showDate') s.showDate = !!value;
    else if (name === 'skyMode') s.skyMode = Number(value) || 0;
  };

  resize();
  requestAnimationFrame(frame);
})();
