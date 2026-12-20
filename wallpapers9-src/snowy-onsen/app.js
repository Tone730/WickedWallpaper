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
    { sky: ['#050b1c', '#0d1a3a', '#1b2f5c', '#33467c'], snowSky: '#dbe8ff', far: '#2a3c6a', mid: '#1a2a52', near: '#0d1632', snowCap: '235,242,255', pine: '#0c2230', pineSnow: '220,236,252', ryokan: '#1e1828', roof: '#2c2438', roofSnow: '214,230,248', window: [255, 200, 112], pool: ['#14404c', '#1e6470', '#2e8c8c'], poolLight: '142,230,212', steam: '232,248,255', bridge: '#a8283a', bridgeDark: '#70182a', lantern: [255, 186, 96], snow: '245,250,255', ice: '176,224,240' },
    { sky: ['#160a1a', '#34122a', '#5a1f3a', '#8a3a50'], snowSky: '#ffe4e8', far: '#5a2a44', mid: '#3a1a32', near: '#1c0c1c', snowCap: '255,238,242', pine: '#2a1626', pineSnow: '255,228,232', ryokan: '#2a1620', roof: '#40202c', roofSnow: '255,224,228', window: [255, 184, 104], pool: ['#3a2a48', '#5a3a62', '#8a5a82'], poolLight: '255,192,200', steam: '255,238,240', bridge: '#c83848', bridgeDark: '#801e2e', lantern: [255, 166, 92], snow: '255,244,246', ice: '255,204,216' },
    { sky: ['#031416', '#082a32', '#10464e', '#226a6a'], snowSky: '#d8fff4', far: '#145058', mid: '#0c3840', near: '#062024', snowCap: '226,255,248', pine: '#082a2c', pineSnow: '210,252,240', ryokan: '#122222', roof: '#1a3232', roofSnow: '206,248,240', window: [255, 204, 110], pool: ['#0e3a3e', '#165e5e', '#2a9090'], poolLight: '180,255,232', steam: '226,255,248', bridge: '#c03a42', bridgeDark: '#781e28', lantern: [255, 190, 100], snow: '236,255,250', ice: '160,240,228' }
  ];
  const s = { snow: 70, steam: 65, lanternGlow: 75, palette: 0, ambientSound: false, soundVolume: 38 };
  let snow = [], steam = [], stars = [], ripples = [], embers = [];

  function onResize() {
    snow = Array.from({ length: 230 }, () => ({ x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 2.4, sp: 0.025 + Math.random() * 0.055, drift: 0.006 + Math.random() * 0.016, ph: Math.random() * 6.28, a: 0.35 + Math.random() * 0.6 }));
    steam = Array.from({ length: 80 }, () => ({ x: Math.random(), y: Math.random(), r: 8 + Math.random() * 22, ph: Math.random() * 6.28, v: 0.025 + Math.random() * 0.045, a: 0.05 + Math.random() * 0.08 }));
    stars = Array.from({ length: 100 }, () => ({ x: Math.random(), y: Math.random() * 0.36, r: 0.4 + Math.random() * 1.3, ph: Math.random() * 6.28 }));
    ripples = [];
    embers = [];
  }

  function ridge(baseY, amp, seed, color, offY) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8)
      ctx.lineTo(x, baseY - Math.sin(x * 0.0038 + seed) * amp - Math.sin(x * 0.012 + seed * 2.1) * amp * 0.34 + offY);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }

  function snowCap(x, y, w, p) {
    ctx.fillStyle = 'rgba(' + p.snowCap + ',.82)';
    ctx.beginPath();
    ctx.moveTo(x, y - 3);
    ctx.quadraticCurveTo(x + w * 0.25, y - 16, x + w * 0.5, y - 24);
    ctx.quadraticCurveTo(x + w * 0.76, y - 15, x + w, y - 3);
    ctx.quadraticCurveTo(x + w * 0.8, y + 4, x + w * 0.6, y - 1);
    ctx.quadraticCurveTo(x + w * 0.4, y + 5, x + w * 0.2, y - 1);
    ctx.quadraticCurveTo(x + w * 0.08, y + 4, x, y - 3);
    ctx.fill();
  }

  function drawPine(x, baseY, height, p, par) {
    const sway = Math.sin(t * 0.8 + x) * 2;
    ctx.save(); ctx.translate(x + par * 14, baseY);
    ctx.fillStyle = '#0c141c';
    ctx.fillRect(-height * 0.035, -height * 0.22, height * 0.07, height * 0.22);
    for (let k = 0; k < 4; k++) {
      const f = k / 4;
      const yy = -height * 0.18 - k * height * 0.2;
      const half = height * (0.3 - k * 0.052);
      ctx.fillStyle = p.pine;
      ctx.beginPath();
      ctx.moveTo(-half, yy); ctx.lineTo(sway * f, yy - height * 0.32); ctx.lineTo(half, yy); ctx.closePath(); ctx.fill();
      // snow on top edges
      ctx.fillStyle = 'rgba(' + p.pineSnow + ',.8)';
      ctx.beginPath();
      ctx.moveTo(-half, yy); ctx.quadraticCurveTo(-half * 0.5, yy - height * 0.07, sway * f, yy - height * 0.32);
      ctx.quadraticCurveTo(half * 0.55, yy - height * 0.08, half, yy);
      ctx.quadraticCurveTo(half * 0.4, yy - height * 0.05, 0, yy - height * 0.2);
      ctx.quadraticCurveTo(-half * 0.4, yy - height * 0.05, -half, yy);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawRyokan(p, par, parY) {
    const rx = W * 0.69 + par * 16, ry = H * 0.47 + parY * 8, rw = W * 0.27, rh = H * 0.25;
    // main body
    ctx.fillStyle = p.ryokan;
    ctx.fillRect(rx, ry, rw, rh);
    // upper floor
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(rx, ry + rh * 0.44, rw, H * 0.01);
    // roof
    ctx.fillStyle = p.roof;
    ctx.beginPath();
    ctx.moveTo(rx - rw * 0.08, ry + 4);
    ctx.quadraticCurveTo(rx + rw * 0.12, ry - H * 0.02, rx + rw * 0.18, ry - rh * 0.4);
    ctx.lineTo(rx + rw * 0.82, ry - rh * 0.4);
    ctx.quadraticCurveTo(rx + rw * 0.88, ry - H * 0.02, rx + rw * 1.08, ry + 4);
    ctx.quadraticCurveTo(rx + rw * 0.5, ry - rh * 0.04, rx - rw * 0.08, ry + 4);
    ctx.closePath(); ctx.fill();
    // snow on roof
    ctx.fillStyle = 'rgba(' + p.roofSnow + ',.88)';
    ctx.beginPath();
    ctx.moveTo(rx - rw * 0.05, ry + 1);
    ctx.quadraticCurveTo(rx + rw * 0.12, ry - H * 0.024, rx + rw * 0.2, ry - rh * 0.39);
    ctx.quadraticCurveTo(rx + rw * 0.5, ry - rh * 0.45, rx + rw * 0.8, ry - rh * 0.39);
    ctx.quadraticCurveTo(rx + rw * 0.88, ry - H * 0.024, rx + rw * 1.05, ry + 1);
    ctx.quadraticCurveTo(rx + rw * 0.5, ry - rh * 0.06, rx - rw * 0.05, ry + 1);
    ctx.closePath(); ctx.fill();
    // icicles
    ctx.fillStyle = 'rgba(' + p.ice + ',.7)';
    for (let i = 0; i < 9; i++) {
      const ix = rx + rw * (0.02 + i * 0.12);
      const il = H * (0.015 + (i % 3) * 0.007);
      ctx.beginPath(); ctx.moveTo(ix - 2.5, ry + 2); ctx.lineTo(ix, ry + 2 + il); ctx.lineTo(ix + 2.5, ry + 2); ctx.closePath(); ctx.fill();
    }
    // windows
    const glow = s.lanternGlow / 100;
    for (let floor = 0; floor < 2; floor++) {
      const wy = ry + rh * (0.12 + floor * 0.5);
      const wh = rh * 0.28;
      for (let i = 0; i < 4; i++) {
        const wx = rx + rw * (0.09 + i * 0.22), ww = rw * 0.15;
        const flick = 0.86 + 0.14 * Math.sin(t * 2.3 + floor * 2 + i);
        ctx.fillStyle = 'rgba(' + p.window.join(',') + ',' + (0.78 * flick * glow).toFixed(3) + ')';
        ctx.fillRect(wx, wy, ww, wh);
        ctx.strokeStyle = 'rgba(40,22,18,.8)'; ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ctx.stroke();
        // warm spill
        const grd = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 2, wx + ww / 2, wy + wh / 2, ww * 2.2);
        grd.addColorStop(0, 'rgba(' + p.window.join(',') + ',' + (0.14 * glow * flick).toFixed(3) + ')');
        grd.addColorStop(1, 'rgba(' + p.window.join(',') + ',0)');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(wx + ww / 2, wy + wh / 2, ww * 2.2, 0, 6.283); ctx.fill();
      }
    }
    // small eave lanterns
    [[rx - rw * 0.02, ry + rh * 0.06], [rx + rw * 0.98, ry + rh * 0.06]].forEach(([lx, ly]) => {
      const grd = ctx.createRadialGradient(lx, ly, 1, lx, ly, 34);
      grd.addColorStop(0, 'rgba(' + p.lantern.join(',') + ',' + (0.34 * glow).toFixed(3) + ')'); grd.addColorStop(1, 'rgba(' + p.lantern.join(',') + ',0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(lx, ly, 34, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(' + p.lantern.join(',') + ',' + (0.6 + 0.4 * glow).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(lx, ly, 6, 9, 0, 0, 6.283); ctx.fill();
    });
  }

  function drawBridge(p, par, parY) {
    const bx = W * 0.27 + par * 20, by = H * 0.66 + parY * 10, bw = W * 0.3;
    // arch
    ctx.save();
    ctx.strokeStyle = p.bridgeDark; ctx.lineWidth = Math.max(9, H * 0.02); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + bw * 0.5, by - H * 0.2, bx + bw, by); ctx.stroke();
    ctx.strokeStyle = p.bridge; ctx.lineWidth = Math.max(8, H * 0.018);
    ctx.beginPath(); ctx.moveTo(bx, by - 2);
    ctx.quadraticCurveTo(bx + bw * 0.5, by - H * 0.2 - 2, bx + bw, by - 2); ctx.stroke();
    // snow on bridge rail
    ctx.strokeStyle = 'rgba(' + p.snowCap + ',.85)'; ctx.lineWidth = Math.max(3, H * 0.007);
    ctx.beginPath(); ctx.moveTo(bx + bw * 0.04, by - 5);
    ctx.quadraticCurveTo(bx + bw * 0.5, by - H * 0.2 - 6, bx + bw * 0.96, by - 5); ctx.stroke();
    // posts with snow caps
    [0.06, 0.3, 0.5, 0.7, 0.94].forEach(f => {
      const u = f;
      const px0 = bx + bw * u;
      const py0 = by - (1 - Math.pow(2 * u - 1, 2)) * H * 0.1;
      ctx.fillStyle = p.bridgeDark; ctx.fillRect(px0 - 4, py0 - 12, 8, 14);
      ctx.fillStyle = 'rgba(' + p.snowCap + ',.9)';
      ctx.beginPath(); ctx.ellipse(px0, py0 - 13, 8, 4, 0, 0, 6.283); ctx.fill();
    });
    ctx.restore();
  }

  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = (px - 0.5), parY = (py - 0.5);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.38, p.sky[1]); g.addColorStop(0.68, p.sky[2]); g.addColorStop(1, p.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    for (const st of stars) {
      const tw = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.4 + st.ph));
      ctx.fillStyle = 'rgba(240,248,255,' + (tw * (1 - st.y * 1.4)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(st.x * W + par * 8, st.y * H, st.r, 0, 6.283); ctx.fill();
    }
    // soft moon behind clouds
    const mx0 = W * 0.24 + par * 10, my0 = H * 0.16 + parY * 6, mr = Math.min(W, H) * 0.068;
    const mg = ctx.createRadialGradient(mx0, my0, mr * 0.4, mx0, my0, mr * 4.5);
    mg.addColorStop(0, 'rgba(' + p.snowCap + ',.24)'); mg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx0, my0, mr * 4.5, 0, 6.283); ctx.fill();
    ctx.save(); ctx.shadowColor = 'rgba(' + p.snowCap + ',.9)'; ctx.shadowBlur = 24;
    ctx.fillStyle = 'rgba(' + p.snowCap + ',.95)'; ctx.beginPath(); ctx.arc(mx0, my0, mr, 0, 6.283); ctx.fill(); ctx.restore();

    // mountains
    ridge(H * 0.46, H * 0.1, 1.5, p.far, parY * 5);
    // snow caps for far ridge
    for (let i = 0; i < 4; i++) {
      const sx = W * (0.11 + i * 0.27) + par * 12;
      const sy = H * 0.43 + Math.sin(i * 2.3) * H * 0.02 + parY * 5;
      snowCap(sx - W * 0.11, sy, W * 0.22, p);
    }
    ridge(H * 0.56, H * 0.07, 4.4, p.mid, parY * 9);
    snowCap(W * 0.52 + par * 14, H * 0.5 + parY * 9, W * 0.16, p);
    snowCap(W * 0.02 + par * 8, H * 0.53 + parY * 8, W * 0.14, p);

    // distant pines and ryokan
    drawPine(W * 0.08 + par * 16, H * 0.65 + parY * 8, H * 0.28, p, par);
    drawPine(W * 0.17 + par * 18, H * 0.66 + parY * 9, H * 0.22, p, par);
    drawPine(W * 0.63 + par * 14, H * 0.63 + parY * 7, H * 0.24, p, par);
    drawRyokan(p, par, parY);

    // hot spring pool
    const poolY = H * 0.7;
    const pg = ctx.createLinearGradient(0, poolY - H * 0.06, 0, H);
    pg.addColorStop(0, p.pool[0]); pg.addColorStop(0.45, p.pool[1]); pg.addColorStop(1, p.pool[2]);
    ctx.save();
    ctx.beginPath(); ctx.ellipse(W * 0.5 + par * 18, poolY + H * 0.08, W * 0.52, H * 0.23, 0, 0, 6.283);
    ctx.fillStyle = pg; ctx.fill();
    ctx.clip();
    // glowing water center
    const cg = ctx.createRadialGradient(W * 0.5 + par * 18, poolY + H * 0.06, 4, W * 0.5 + par * 18, poolY + H * 0.06, W * 0.24);
    cg.addColorStop(0, 'rgba(' + p.poolLight + ',.28)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(W * 0.5 + par * 18, poolY + H * 0.06, W * 0.24, H * 0.095, 0, 0, 6.283); ctx.fill();
    // gentle water bands
    for (let k = 0; k < 8; k++) {
      const yy = poolY - H * 0.02 + k * H * 0.032;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.055 + k * 0.005).toFixed(3) + ')'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 14) {
        const y = yy + Math.sin(x * 0.018 + t * 0.9 + k * 1.4) * 3;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // ripples
    if (Math.random() < 0.35) ripples.push({ x: W * (0.22 + Math.random() * 0.56), y: poolY + H * (0.0 + Math.random() * 0.14), r: 3, life: 1, max: 26 + Math.random() * 30 });
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]; r.life -= dt * 0.32; r.r += dt * r.max;
      if (r.life <= 0) { ripples.splice(i, 1); continue; }
      ctx.strokeStyle = 'rgba(224,255,250,' + (r.life * 0.25).toFixed(3) + ')'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(r.x + par * 18, r.y, r.r, r.r * 0.3, 0, 0, 6.283); ctx.stroke();
    }
    ctx.restore();

    // snowy rocks around pool
    const rocks = [[0.06, 0.82, 0.09, 0.06], [0.14, 0.88, 0.07, 0.05], [0.86, 0.81, 0.1, 0.065], [0.95, 0.87, 0.07, 0.05], [0.36, 0.92, 0.06, 0.045], [0.66, 0.93, 0.07, 0.05]];
    rocks.forEach(([rx0, ry0, rw, rh], i) => {
      const rx = rx0 * W + par * 24 * (rx0 < 0.5 ? 0.5 : 1.2), ry = ry0 * H + parY * 10;
      ctx.fillStyle = p.near;
      ctx.beginPath(); ctx.ellipse(rx, ry, rw * W, rh * H, 0.1, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(' + p.snowCap + ',.85)';
      ctx.beginPath(); ctx.ellipse(rx - rw * W * 0.08, ry - rh * H * 0.48, rw * W * 0.82, rh * H * 0.34, 0.1, 0, 6.283); ctx.fill();
    });

    // stone lanterns with warm glow
    const glow = s.lanternGlow / 100;
    [[0.2, 0.78, 1.0], [0.8, 0.76, 1.1], [0.5, 0.74, 0.8]].forEach(([lx0, ly0, ls], i) => {
      const lx = lx0 * W + par * 22, ly = ly0 * H + parY * 10, sc = ls * (Math.min(W, H) / 720 + 0.35);
      const flick = 0.86 + 0.14 * Math.sin(t * 4.2 + i * 2.1);
      // glow halo
      const grd = ctx.createRadialGradient(lx, ly - 26 * sc, 2, lx, ly - 26 * sc, 72 * sc);
      grd.addColorStop(0, 'rgba(' + p.lantern.join(',') + ',' + (0.38 * glow * flick).toFixed(3) + ')');
      grd.addColorStop(0.45, 'rgba(' + p.lantern.join(',') + ',' + (0.13 * glow * flick).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(' + p.lantern.join(',') + ',0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(lx, ly - 26 * sc, 72 * sc, 0, 6.283); ctx.fill();
      // post
      ctx.fillStyle = '#2a2c32'; ctx.fillRect(lx - 5 * sc, ly - 18 * sc, 10 * sc, 22 * sc);
      ctx.fillStyle = '#3a3c44'; ctx.fillRect(lx - 11 * sc, ly - 2 * sc, 22 * sc, 5 * sc);
      // light box
      ctx.save(); ctx.shadowColor = 'rgb(' + p.lantern.join(',') + ')'; ctx.shadowBlur = 16 * glow;
      ctx.fillStyle = 'rgba(' + p.lantern.map(c => Math.min(255, c + 30)).join(',') + ',' + (0.55 + 0.45 * glow * flick).toFixed(3) + ')';
      ctx.fillRect(lx - 9 * sc, ly - 36 * sc, 18 * sc, 18 * sc);
      ctx.restore();
      // frame and roof
      ctx.strokeStyle = '#26262e'; ctx.lineWidth = 2.5 * sc;
      ctx.strokeRect(lx - 9 * sc, ly - 36 * sc, 18 * sc, 18 * sc);
      ctx.fillStyle = '#34343c';
      ctx.beginPath(); ctx.moveTo(lx - 17 * sc, ly - 36 * sc); ctx.lineTo(lx, ly - 48 * sc); ctx.lineTo(lx + 17 * sc, ly - 36 * sc); ctx.closePath(); ctx.fill();
      // snow on roof
      ctx.fillStyle = 'rgba(' + p.snowCap + ',.9)';
      ctx.beginPath(); ctx.moveTo(lx - 15 * sc, ly - 38 * sc); ctx.quadraticCurveTo(lx, ly - 50 * sc, lx + 15 * sc, ly - 38 * sc); ctx.quadraticCurveTo(lx, ly - 43 * sc, lx - 15 * sc, ly - 38 * sc); ctx.fill();
      // embers/sparks
      if (Math.random() < 0.02 * glow) embers.push({ x: lx + (Math.random() - 0.5) * 10, y: ly - 30 * sc, vx: (Math.random() - 0.5) * 8, vy: -12 - Math.random() * 16, life: 1, r: 0.8 + Math.random() });
    });
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]; e.life -= dt * 0.45; e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.life <= 0) { embers.splice(i, 1); continue; }
      ctx.fillStyle = 'rgba(255,220,170,' + (e.life * 0.7).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.283); ctx.fill();
    }

    drawBridge(p, par, parY);

    // rising steam
    const scount = Math.round(steam.length * s.steam / 100);
    for (let i = 0; i < scount; i++) {
      const sp = steam[i];
      sp.y -= sp.v * dt; sp.x += Math.sin(t * 0.7 + sp.ph) * 0.0007;
      if (sp.y < -0.12) { sp.y = 1.15; sp.x = 0.18 + Math.random() * 0.64; }
      const sx = (0.16 + sp.x * 0.68) * W + par * 24, sy = (poolY - 0.02 + (sp.y - 0.3) * 0.34) * H + parY * 10;
      const fade = Math.sin(Math.min(1, Math.max(0, 1.15 - sp.y)) * Math.PI);
      const a = sp.a * (s.steam / 100) * fade;
      const grd = ctx.createRadialGradient(sx, sy, 0, sx, sy, sp.r * 2.6);
      grd.addColorStop(0, 'rgba(' + p.steam + ',' + a.toFixed(3) + ')'); grd.addColorStop(1, 'rgba(' + p.steam + ',0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(sx, sy, sp.r * 2.6, 0, 6.283); ctx.fill();
    }

    // snowfall
    const snowCount = Math.round(snow.length * s.snow / 100);
    for (let i = 0; i < snowCount; i++) {
      const f = snow[i];
      f.y += f.sp * dt * (0.8 + s.snow / 120); f.x += (Math.sin(t * 0.8 + f.ph) * 0.012 + f.drift) * dt;
      if (f.y > 1.04) { f.y = -0.04; f.x = Math.random(); }
      if (f.x > 1.04) f.x = -0.04;
      const x = f.x * W + par * (14 + f.r * 8), y = f.y * H;
      const grd = ctx.createRadialGradient(x, y, 0, x, y, f.r * 2);
      grd.addColorStop(0, 'rgba(' + p.snow + ',' + f.a.toFixed(3) + ')'); grd.addColorStop(1, 'rgba(' + p.snow + ',0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, f.r * 2, 0, 6.283); ctx.fill();
    }
    // foreground snow bank
    ctx.fillStyle = 'rgba(' + p.snowCap + ',.9)';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.91);
    ctx.quadraticCurveTo(W * 0.2, H * 0.88, W * 0.4, H * 0.93);
    ctx.quadraticCurveTo(W * 0.7, H * 0.98, W, H * 0.9);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(120,150,190,.18)';
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H * 0.95); ctx.quadraticCurveTo(W * 0.35, H * 0.92, W * 0.66, H); ctx.closePath(); ctx.fill();
  }

  window.livelyPropertyListener = (name, value) => {
    if (name === 'snow') s.snow = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'steam') s.steam = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'lanternGlow') s.lanternGlow = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized winter-onsen sound (no audio files, CC0) ----
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.38, step = 0;
    function noiseBuffer() {
      const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }
    function noiseLoop(filterType, freq, gainVal, lfoRate, lfoDepth) {
      const src = ac.createBufferSource(); src.buffer = noiseBuffer(); src.loop = true;
      const f = ac.createBiquadFilter(); f.type = filterType; f.frequency.value = freq;
      const g = ac.createGain(); g.gain.value = gainVal;
      src.connect(f); f.connect(g); g.connect(master); src.start(); nodes.push(src);
      if (lfoRate) {
        const lfo = ac.createOscillator(), lg = ac.createGain();
        lfo.frequency.value = lfoRate; lg.gain.value = lfoDepth;
        lfo.connect(lg); lg.connect(g.gain); lfo.start(); nodes.push(lfo);
      }
    }
    function tone(freq, dur, gainVal, type, when, slideTo) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      const t0 = ac.currentTime + (when || 0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur * 0.85);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gainVal, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.06);
    }
    function bubble() {
      const f = 420 + Math.random() * 300;
      tone(f, 0.18, 0.028, 'sine', 0, f * 1.9);
      if (Math.random() < 0.35) tone(f * 1.4, 0.12, 0.012, 'sine', 0.09, f * 2.2);
    }
    function bell() {
      const f = [523.25, 587.33, 659.25, 783.99][(Math.random() * 4) | 0];
      tone(f, 3.2, 0.035, 'sine');
      tone(f * 2, 1.8, 0.008, 'triangle', 0.005);
    }
    function windGust() {
      const src = ac.createBufferSource(); src.buffer = noiseBuffer();
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 1.1;
      const g = ac.createGain(); const t0 = ac.currentTime;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.045, t0 + 0.8);
      g.gain.linearRampToValueAtTime(0.012, t0 + 2.2); g.gain.linearRampToValueAtTime(0, t0 + 3.1);
      src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + 3.2);
    }
    function schedule() {
      if (!on) return;
      if (Math.random() < 0.8) bubble();
      if (step % 2 === 1) bubble();
      if (step % 9 === 3) bell();
      if (step % 12 === 7) windGust();
      if (step % 8 === 0) tone(65.41, 6.5, 0.036, 'sine');
      step++;
      timer = setTimeout(schedule, 650 + Math.random() * 500);
    }
    function start() {
      if (on) return;
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state === 'suspended') ac.resume();
        master = ac.createGain(); master.gain.value = volume * 0.9;
        const comp = ac.createDynamicsCompressor();
        master.connect(comp); comp.connect(ac.destination);
        nodes = []; on = true;
        noiseLoop('lowpass', 420, 0.07, 0.13, 0.038);
        noiseLoop('bandpass', 2400, 0.018, 0.09, 0.009);
        schedule();
      } catch (e) { on = false; }
    }
    function stop() {
      on = false;
      if (timer) clearTimeout(timer);
      nodes.forEach(n => { try { n.stop(); } catch (e) { /* ignore */ } });
      nodes = [];
      if (master) { try { master.disconnect(); } catch (e) { /* ignore */ } master = null; }
    }
    return {
      setEnabled(v) { if (v) start(); else stop(); },
      setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master) master.gain.value = volume * 0.9; },
      unlock() { if (ac && ac.state === 'suspended') ac.resume(); }
    };
  })();
  const basePropertyListener = window.livelyPropertyListener;
  window.livelyPropertyListener = (name, value) => {
    if (name === 'ambientSound') { s.ambientSound = !!value; SoundEngine.setEnabled(s.ambientSound); }
    else if (name === 'soundVolume') { s.soundVolume = Number(value) || 0; SoundEngine.setVolume(s.soundVolume / 100); }
    else if (basePropertyListener) basePropertyListener(name, value);
  };
  window.addEventListener('pointerdown', () => SoundEngine.unlock());
  window.addEventListener('keydown', () => SoundEngine.unlock());

  onResize();
  resize();
  requestAnimationFrame(frame);
})();

