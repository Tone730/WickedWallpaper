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
    { bg: '#04070d', accent: '#34d399', accent2: '#38bdf8', track: 'rgba(148,163,184,.18)' },
    { bg: '#020a12', accent: '#22d3ee', accent2: '#818cf8', track: 'rgba(148,163,184,.18)' },
    { bg: '#0a0414', accent: '#a78bfa', accent2: '#f472b6', track: 'rgba(148,163,184,.18)' }
  ];
  const s = { palette: 0, showNetwork: true, showNames: true };
  let info = null, history = { cpu: [], gpu: [] };
  // Wicked/Lively pushes a JSON string: CurrentCpu, CurrentGpu3D, CurrentRamAvail,
  // TotalRam, CurrentNetDown, CurrentNetUp, NameCpu, NameGpu, NameNetCard.
  window.livelySystemInformation = data => {
    try { info = typeof data === 'string' ? JSON.parse(data) : data; } catch (e) { info = null; }
    if (info) {
      history.cpu.push(Number(info.CurrentCpu) || 0);
      history.gpu.push(Number(info.CurrentGpu3D) || 0);
      if (history.cpu.length > 90) history.cpu.shift();
      if (history.gpu.length > 90) history.gpu.shift();
    }
  };
  function fmtBytes(v) {
    v = Number(v) || 0;
    if (v > 1048576) return (v / 1048576).toFixed(1) + ' MB/s';
    if (v > 1024) return (v / 1024).toFixed(0) + ' KB/s';
    return v.toFixed(0) + ' B/s';
  }
  function gauge(x, y, r, pct, label, sub, p, color) {
    pct = Math.max(0, Math.min(100, pct));
    ctx.lineWidth = Math.max(6, r * 0.11); ctx.lineCap = 'round';
    ctx.strokeStyle = p.track;
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 16;
    ctx.strokeStyle = color;
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * pct / 100)); ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '300 ' + Math.round(r * 0.52) + 'px "Segoe UI Variable", "Segoe UI", sans-serif';
    ctx.fillText(Math.round(pct) + '%', x, y + r * 0.14);
    ctx.fillStyle = 'rgba(226,232,240,.85)';
    ctx.font = '600 ' + Math.round(r * 0.19) + 'px "Segoe UI", sans-serif';
    ctx.fillText(label, x, y + r * 0.48);
    if (sub) {
      ctx.fillStyle = 'rgba(148,163,184,.9)';
      ctx.font = '400 ' + Math.round(r * 0.15) + 'px "Segoe UI", sans-serif';
      ctx.fillText(sub, x, y + r * 0.72);
    }
    ctx.textAlign = 'left';
  }
  function spark(x, y, w, h, data, color) {
    if (data.length < 2) return;
    ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.8;
    ctx.beginPath();
    data.forEach((v, i) => {
      const px2 = x + (i / 89) * w, py2 = y + h - (Math.min(100, v) / 100) * h;
      if (i === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
    });
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  function draw() {
    const p = palettes[s.palette] || palettes[0];
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      const x = (i * 197.3 + Math.sin(t * 0.2 + i) * 8) % W, y = (i * 113.9) % H;
      ctx.globalAlpha = 0.12 + 0.25 * Math.abs(Math.sin(t * 0.6 + i));
      ctx.fillStyle = p.accent; ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
    const cpu = info ? Number(info.CurrentCpu) || 0 : 0;
    const gpu = info ? Number(info.CurrentGpu3D) || 0 : 0;
    const totalRam = info ? Number(info.TotalRam) || 0 : 0;
    const ramPct = totalRam > 0 ? (1 - (Number(info.CurrentRamAvail) || 0) / totalRam) * 100 : 0;
    const r = Math.min(W, H) * 0.13, cy = H * 0.44;
    const xs = [W * 0.24, W * 0.5, W * 0.76];
    gauge(xs[0], cy, r, cpu, 'CPU', s.showNames && info ? String(info.NameCpu || '').slice(0, 34) : '', p, p.accent);
    gauge(xs[1], cy, r, gpu, 'GPU', s.showNames && info ? String(info.NameGpu || '').slice(0, 34) : '', p, p.accent2);
    gauge(xs[2], cy, r, ramPct, 'RAM',
      totalRam > 0 ? ((totalRam - (Number(info.CurrentRamAvail) || 0)) / 1024).toFixed(1) + ' / ' + (totalRam / 1024).toFixed(0) + ' GB' : '', p, p.accent);
    spark(xs[0] - r, cy + r * 1.25, r * 2, r * 0.4, history.cpu, p.accent);
    spark(xs[1] - r, cy + r * 1.25, r * 2, r * 0.4, history.gpu, p.accent2);
    ctx.textAlign = 'center';
    if (s.showNetwork && info) {
      ctx.fillStyle = 'rgba(226,232,240,.85)';
      ctx.font = '400 ' + Math.round(Math.min(W, H) * 0.024) + 'px "Segoe UI", sans-serif';
      ctx.fillText('↓ ' + fmtBytes(info.CurrentNetDown) + '    ↑ ' + fmtBytes(info.CurrentNetUp), W / 2, H * 0.82);
    }
    if (!info) {
      ctx.fillStyle = 'rgba(226,232,240,.5)';
      ctx.font = '13px "Segoe UI", sans-serif';
      ctx.fillText('Waiting for system data from Wicked Wallpaper…', W / 2, H * 0.82);
    }
    ctx.textAlign = 'left';
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'showNetwork') s.showNetwork = !!value;
    else if (name === 'showNames') s.showNames = !!value;
  };

  resize();
  requestAnimationFrame(frame);
})();
