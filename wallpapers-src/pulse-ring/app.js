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
    { bg: '#05030d', stops: ['#7c3aed', '#db2777', '#38bdf8'] },
    { bg: '#0d0402', stops: ['#dc2626', '#f97316', '#facc15'] },
    { bg: '#02120d', stops: ['#059669', '#2dd4bf', '#a78bfa'] }
  ];
  const s = { sensitivity: 100, style: 0, palette: 0, mirror: true };
  let audio = new Array(128).fill(0), level = 0, lastAudio = 0;
  // Wicked/Lively sends 128 FFT magnitudes (doubles) via livelyAudioListener.
  window.livelyAudioListener = data => {
    if (Array.isArray(data) && data.length) { audio = data; lastAudio = performance.now(); }
  };
  function spectrum(i, n) {
    let idx = Math.floor(Math.pow(i / n, 1.6) * 96);
    if (s.mirror && i > n / 2) idx = Math.floor(Math.pow((n - i) / n, 1.6) * 96);
    const raw = Number(audio[Math.min(127, idx)]) || 0;
    return Math.min(1, Math.pow(raw, 0.6) * 2.4 * (s.sensitivity / 100));
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
    const idle = performance.now() - lastAudio > 1200;
    const n = 96, cx = W / 2, cy = H / 2;
    const vals = [];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let v = idle ? 0.08 + 0.06 * Math.sin(t * 1.4 + i * 0.35) : spectrum(i, n);
      vals.push(Math.max(0.02, v)); sum += v;
    }
    level += ((sum / n) - level) * 0.12;
    const grad = ctx.createLinearGradient(0, cy - H * 0.35, 0, cy + H * 0.35);
    grad.addColorStop(0, p.stops[2]); grad.addColorStop(0.5, p.stops[1]); grad.addColorStop(1, p.stops[0]);
    ctx.save();
    ctx.shadowColor = p.stops[1]; ctx.shadowBlur = 18 + level * 46;
    if (s.style === 0) {
      const baseR = Math.min(W, H) * (0.2 + level * 0.05);
      ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.006);
      ctx.strokeStyle = grad;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2 + t * 0.05;
        const len = vals[i] * Math.min(W, H) * 0.26;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * baseR, cy + Math.sin(a) * baseR);
        ctx.lineTo(cx + Math.cos(a) * (baseR + len), cy + Math.sin(a) * (baseR + len));
        ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(cx, cy, baseR * 0.92, 0, 6.283);
      ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
    } else if (s.style === 1) {
      const bw = W / n;
      ctx.fillStyle = grad;
      vals.forEach((v, i) => {
        const h = v * H * 0.72;
        ctx.fillRect(i * bw + 1, H - h, bw - 2, h);
      });
    } else {
      ctx.lineWidth = 3; ctx.strokeStyle = grad;
      ctx.beginPath();
      vals.forEach((v, i) => {
        const x = (i / (n - 1)) * W, y = cy - v * H * 0.34;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      vals.forEach((v, i) => {
        const x = (i / (n - 1)) * W, y = cy + v * H * 0.34;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (idle) {
      ctx.fillStyle = 'rgba(226,232,240,.45)';
      ctx.font = '12px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Play some audio — enable the audio visualizer for this wallpaper if it stays idle', cx, H - 34);
      ctx.textAlign = 'left';
    }
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'sensitivity') s.sensitivity = Math.max(10, Number(value) || 100);
    else if (name === 'style') s.style = Number(value) || 0;
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'mirror') s.mirror = !!value;
  };

  resize();
  requestAnimationFrame(frame);
})();
