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
    { sky: ['#050818', '#0c1434', '#182454', '#2c3a72'], milk: '186,180,255', haze: '120,140,220', star: '236,242,255', far: '#1c2556', mid: '#111a3e', shore: '#080e24', water: ['#0a1636', '#122858', '#1e4480', '#2e5f9c'], grass: '#0a1c22', firefly: [210, 255, 130], boat: '#080b16', lantern: [255, 180, 96], moon: '#eef2ff', lotus: '246,168,200' },
    { sky: ['#100818', '#24123a', '#3a2060', '#55347e'], milk: '220,190,255', haze: '170,130,230', star: '246,236,255', far: '#35245e', mid: '#20143f', shore: '#100a22', water: ['#1a143e', '#2e225e', '#483684', '#66489e'], grass: '#1a1228', firefly: [255, 220, 150], boat: '#0c0818', lantern: [255, 150, 170], moon: '#fff0fa', lotus: '255,180,214' },
    { sky: ['#0a0c1c', '#1a1430', '#302048', '#4c2e5c'], milk: '255,196,214', haze: '240,150,180', star: 'fff0f4', far: '#40264e', mid: '#281838', shore: '#140b1c', water: ['#201436', '#3a2256', '#583478', '#7a4892'], grass: '#221226', firefly: [255, 210, 180], boat: '#100814', lantern: [255, 140, 150], moon: '#fff2f4', lotus: '255,192,216' }
  ];
  const s = { fireflies: 70, boats: 4, mist: 55, palette: 0, ambientSound: false, soundVolume: 38 };
  let stars = [], fireflies = [], boats = [], ripples = [], willows = [], mistPuffs = [];

  function onResize() {
    stars = Array.from({ length: 240 }, (_, i) => ({ x: Math.random(), y: Math.random() * 0.6, r: 0.3 + Math.random() * 1.5, ph: Math.random() * 6.28, big: i % 19 === 0 }));
    fireflies = Array.from({ length: 90 }, () => ({ x: Math.random(), y: 0.4 + Math.random() * 0.58, ph: Math.random() * 6.28, sp: 0.25 + Math.random() * 0.65, r: 1 + Math.random() * 1.8, drift: 0.01 + Math.random() * 0.025 }));
    boats = Array.from({ length: 7 }, (_, i) => ({ x: 0.08 + i * 0.145 + Math.random() * 0.04, y: 0.72 + (i % 3) * 0.07 + Math.random() * 0.02, s: 0.6 + (i % 3) * 0.22, sp: 0.004 + Math.random() * 0.004, ph: Math.random() * 6.28, col: i % 2 ? [255, 150, 110] : [255, 200, 120] }));
    ripples = [];
    mistPuffs = Array.from({ length: 16 }, (_, i) => ({ x: i / 16 + Math.random() * 0.06, y: 0.6 + Math.random() * 0.1, w: 0.16 + Math.random() * 0.18, h: 0.02 + Math.random() * 0.03, sp: 0.003 + Math.random() * 0.004, a: 0.045 + Math.random() * 0.05 }));
    willows = Array.from({ length: 6 }, (_, i) => ({ x: i < 3 ? 0.01 + i * 0.055 : 0.99 - (i - 3) * 0.055, len: 0.3 + (i % 3) * 0.1, ph: Math.random() * 6.28 }));
  }

  function ridge(baseY, amp, seed, color, offY) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8)
      ctx.lineTo(x, baseY - Math.sin(x * 0.0035 + seed) * amp - Math.sin(x * 0.011 + seed * 2.3) * amp * 0.32 + offY);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }

  function drawBoat(b, p, par, parY, idx) {
    const bob = Math.sin(t * 1.3 + b.ph) * 2.2;
    const x = ((b.x + t * b.sp) % 1.16 - 0.08) * W + par * (22 + b.s * 10);
    const y = b.y * H + bob + parY * (10 + b.s * 6);
    const sc = b.s * (Math.min(W, H) / 720 + 0.35);
    // water reflection / ripple
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) {
      const ww = (26 + k * 7) * sc * (0.65 + 0.35 * Math.sin(t * 1.8 + k + idx));
      ctx.fillStyle = 'rgba(' + b.col.join(',') + ',' + (0.14 - k * 0.028).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(x, y + (12 + k * 8) * sc, ww, 3 * sc, 0, 0, 6.283); ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.1 + b.ph) * 0.025);
    // hull
    ctx.fillStyle = p.boat;
    ctx.beginPath();
    ctx.moveTo(-34 * sc, -4 * sc); ctx.quadraticCurveTo(-26 * sc, 14 * sc, 0, 14 * sc);
    ctx.quadraticCurveTo(26 * sc, 14 * sc, 38 * sc, -7 * sc);
    ctx.quadraticCurveTo(4 * sc, 0, -34 * sc, -4 * sc); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    ctx.beginPath(); ctx.moveTo(-30 * sc, -2 * sc); ctx.lineTo(34 * sc, -5 * sc); ctx.lineTo(30 * sc, -1 * sc); ctx.lineTo(-28 * sc, 1 * sc); ctx.fill();
    // little passenger silhouette / lantern post
    ctx.strokeStyle = p.boat; ctx.lineWidth = 3 * sc; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(14 * sc, -2 * sc); ctx.lineTo(14 * sc, -36 * sc); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14 * sc, -34 * sc); ctx.lineTo(28 * sc, -28 * sc); ctx.stroke();
    // glow
    const lx = 27 * sc, ly = -20 * sc, flick = 0.82 + 0.18 * Math.sin(t * 5 + b.ph);
    const grd = ctx.createRadialGradient(lx, ly, 1, lx, ly, 52 * sc);
    grd.addColorStop(0, 'rgba(' + b.col.join(',') + ',' + (0.42 * flick).toFixed(3) + ')');
    grd.addColorStop(0.45, 'rgba(' + b.col.join(',') + ',' + (0.14 * flick).toFixed(3) + ')');
    grd.addColorStop(1, 'rgba(' + b.col.join(',') + ',0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(lx, ly, 52 * sc, 0, 6.283); ctx.fill();
    // lantern
    ctx.save(); ctx.shadowColor = 'rgb(' + b.col.join(',') + ')'; ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(' + b.col.map(c => Math.min(255, c + 30)).join(',') + ',1)';
    ctx.beginPath(); ctx.ellipse(lx, ly, 6 * sc, 8 * sc, 0, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#2a1712';
    ctx.fillRect(lx - 3.5 * sc, ly - 9 * sc, 7 * sc, 2 * sc);
    ctx.fillRect(lx - 3.5 * sc, ly + 7 * sc, 7 * sc, 2 * sc);
    // lantern reflection column
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = 'rgba(' + b.col.join(',') + ',' + (0.16 * (1 - k / 7) * flick).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(lx + Math.sin(t * 1.6 + k) * 3, (14 + k * 8) * sc, (9 - k) * sc, 2.2 * sc, 0, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }

  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = (px - 0.5), parY = (py - 0.5);
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.64);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.42, p.sky[1]); g.addColorStop(0.78, p.sky[2]); g.addColorStop(1, p.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.64);

    // milky way band
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(W * 0.52, H * 0.28); ctx.rotate(-0.42 + par * 0.02);
    for (let k = 0; k < 6; k++) {
      const grd = ctx.createLinearGradient(0, -H * 0.09, 0, H * 0.09);
      grd.addColorStop(0, 'rgba(' + p.milk + ',0)');
      grd.addColorStop(0.5, 'rgba(' + p.milk + ',' + (0.045 - k * 0.004).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(' + p.milk + ',0)');
      ctx.fillStyle = grd;
      ctx.fillRect(-W * 0.7, -H * (0.085 - k * 0.012), W * 1.4, H * (0.17 - k * 0.024));
    }
    ctx.restore();

    // stars
    for (const st of stars) {
      const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.5 + st.ph));
      const x = st.x * W + par * 10, y = st.y * H * 1.05 + parY * 6;
      if (st.big) {
        const grd = ctx.createRadialGradient(x, y, 0, x, y, 8);
        grd.addColorStop(0, 'rgba(' + p.star + ',' + (tw * 0.7).toFixed(3) + ')'); grd.addColorStop(1, 'rgba(' + p.star + ',0)');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, 8, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(' + p.star + ',' + (tw * 0.5).toFixed(3) + ')'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y); ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(' + p.star + ',' + (tw * 0.9).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, st.r, 0, 6.283); ctx.fill();
    }

    // crescent moon
    const moonX = W * 0.83 + par * 12, moonY = H * 0.15 + parY * 8, moonR = Math.min(W, H) * 0.05;
    const mg = ctx.createRadialGradient(moonX, moonY, 2, moonX, moonY, moonR * 5);
    mg.addColorStop(0, 'rgba(' + p.moon + ',.24)'); mg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mg; ctx.fillRect(0, 0, W * 0.98, H * 0.4);
    ctx.save(); ctx.shadowColor = p.moon; ctx.shadowBlur = 26;
    ctx.fillStyle = p.moon; ctx.beginPath(); ctx.arc(moonX, moonY, moonR, 0, 6.283); ctx.fill(); ctx.restore();
    ctx.fillStyle = p.sky[1]; ctx.beginPath(); ctx.arc(moonX + moonR * 0.38, moonY - moonR * 0.12, moonR * 0.9, 0, 6.283); ctx.fill();

    // mountains
    ridge(H * 0.59, H * 0.075, 1.8, p.far, parY * 5);
    ridge(H * 0.64, H * 0.045, 4.6, p.mid, parY * 9);

    // river
    const riverY = H * 0.61;
    const wg = ctx.createLinearGradient(0, riverY, 0, H);
    wg.addColorStop(0, p.water[0]); wg.addColorStop(0.4, p.water[1]); wg.addColorStop(0.8, p.water[2]); wg.addColorStop(1, p.water[3]);
    ctx.fillStyle = wg; ctx.fillRect(0, riverY, W, H - riverY);

    // shimmering horizontal water bands
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 28; i++) {
      const yy = riverY + 12 + i * (H - riverY) / 28;
      const ww = W * (0.12 + 0.28 * Math.abs(Math.sin(i * 1.7 + t * 0.5))) * (0.2 + i / 34);
      const xx = ((Math.sin(i * 2.3 + t * 0.22) * 0.5 + 0.5) * W * 0.8 + par * (16 + i * 0.6));
      ctx.fillStyle = 'rgba(' + p.milk + ',' + (0.045 * (1 - i / 42)).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(xx, yy, ww, 2.2 + i * 0.05, 0, 0, 6.283); ctx.fill();
    }
    // star reflections in water
    for (let i = 0; i < 110; i++) {
      const sx = ((i * 73.13) % 100) / 100 * W + par * 16;
      const sy = riverY + 10 + ((i * 37.7) % 100) / 100 * (H - riverY - 20);
      const a = (0.08 + 0.28 * (0.5 + 0.5 * Math.sin(t * 2.2 + i))) * (1 - (sy - riverY) / (H - riverY) * 0.6);
      ctx.fillStyle = 'rgba(' + p.star + ',' + a.toFixed(3) + ')';
      ctx.fillRect(sx, sy, 1.5 + (i % 3), 1.2);
    }
    ctx.restore();

    // faint moon reflection
    for (let k = 0; k < 12; k++) {
      const yy = riverY + 16 + k * ((H - riverY) / 13);
      const ww = moonR * (1.5 - k * 0.07) * (0.65 + 0.35 * Math.sin(t * 1.4 + k * 0.8));
      if (ww <= 0) continue;
      ctx.fillStyle = 'rgba(' + p.moon + ',' + (0.1 * (1 - k / 14)).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(moonX + Math.sin(t * 0.9 + k) * 9, yy, ww, 2, 0, 0, 6.283); ctx.fill();
    }

    // banks/shore foreground
    ctx.fillStyle = p.shore;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.68); ctx.quadraticCurveTo(W * 0.14, H * 0.7, W * 0.22, H * 0.86);
    ctx.lineTo(W * 0.25, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, H * 0.66); ctx.quadraticCurveTo(W * 0.86, H * 0.7, W * 0.79, H * 0.86);
    ctx.lineTo(W * 0.76, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    // reeds and lily pads on banks
    ctx.strokeStyle = p.grass; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const side = i % 2;
      const bx = side === 0 ? (0.005 + (i * 0.007)) * W : (0.995 - (i * 0.007)) * W;
      const by = H * (0.8 + ((i * 13) % 9) * 0.02);
      ctx.beginPath(); ctx.moveTo(bx, by + 10); ctx.quadraticCurveTo(bx + (side ? -8 : 8), by - 12, bx + (side ? -14 : 14) + Math.sin(t * 1.2 + i) * 3, by - 28 - (i % 4) * 5); ctx.stroke();
    }
    // lotus flowers near banks
    [[0.19, 0.88, 1], [0.81, 0.87, 0.9], [0.25, 0.94, 0.8], [0.74, 0.95, 0.85]].forEach(([fx, fy, fs], i) => {
      const x = fx * W + par * 16, y = fy * H + parY * 8, r = 7 * fs;
      ctx.fillStyle = 'rgba(24,52,56,.85)';
      ctx.beginPath(); ctx.ellipse(x + 12, y + 5, r * 2.2, r * 0.7, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(' + p.lotus + ',.85)';
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI * 0.9 + k * Math.PI * 0.2;
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.45, r * 0.5, r * 0.24, a, 0, 6.283); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,236,170,.9)'; ctx.beginPath(); ctx.arc(x, y - 1, r * 0.24, 0, 6.283); ctx.fill();
    });

    // lantern boats
    const boatCount = Math.max(1, Math.min(boats.length, Math.round(s.boats)));
    for (let i = 0; i < boatCount; i++) drawBoat(boats[i], p, par, parY, i);

    // water ripples expansion
    if (Math.random() < 0.22) ripples.push({ x: Math.random() * W, y: riverY + 20 + Math.random() * (H - riverY - 30), r: 2, life: 1, max: 26 + Math.random() * 30 });
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]; r.life -= dt * 0.35; r.r += dt * r.max;
      if (r.life <= 0) { ripples.splice(i, 1); continue; }
      ctx.strokeStyle = 'rgba(' + p.star + ',' + (r.life * 0.22).toFixed(3) + ')'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(r.x + par * 14, r.y, r.r, r.r * 0.3, 0, 0, 6.283); ctx.stroke();
    }

    // mist over water
    for (const m of mistPuffs) {
      m.x += m.sp * dt; if (m.x > 1.25) m.x = -0.25;
      const x = m.x * W + par * 18, y = m.y * H + parY * 8;
      const grd = ctx.createRadialGradient(x, y, 0, x, y, m.w * W);
      grd.addColorStop(0, 'rgba(' + p.haze + ',' + (m.a * s.mist / 100).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(' + p.haze + ',0)');
      ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.3); ctx.translate(-x, -y);
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, m.w * W, 0, 6.283); ctx.fill(); ctx.restore();
    }

    // fireflies over both banks and water
    const fc = Math.round(fireflies.length * s.fireflies / 100);
    for (let i = 0; i < fc; i++) {
      const f = fireflies[i];
      const x = (f.x + Math.sin(t * f.sp + f.ph) * f.drift + t * 0.0015) % 1 * W + par * 32;
      const y = (f.y + Math.cos(t * f.sp * 0.8 + f.ph) * 0.022) * H + parY * 16;
      const a = 0.18 + 0.78 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.8 + f.sp) + f.ph), 3);
      const grd = ctx.createRadialGradient(x, y, 0, x, y, f.r * 7);
      grd.addColorStop(0, 'rgba(' + p.firefly.join(',') + ',' + (a * 0.55).toFixed(3) + ')');
      grd.addColorStop(0.4, 'rgba(' + p.firefly.join(',') + ',' + (a * 0.16).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(' + p.firefly.join(',') + ',0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, f.r * 7, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(244,255,214,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, f.r, 0, 6.283); ctx.fill();
    }

    // hanging willow branches at top corners
    for (const wl of willows) {
      const bx = wl.x * W + par * 30, top = -10;
      ctx.strokeStyle = 'rgba(10,26,24,.9)'; ctx.lineWidth = 2;
      const n = 12;
      for (let k = 0; k < n; k++) {
        const f = k / (n - 1);
        const len = wl.len * H * (0.7 + f * 0.45);
        const sway = Math.sin(t * 0.9 + wl.ph + k * 0.4) * (10 + f * 12);
        const ex = bx + (wl.x < 0.5 ? 1 : -1) * f * W * 0.14 + sway;
        const ey = len;
        ctx.strokeStyle = 'rgba(14,40,32,.85)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(bx, top); ctx.quadraticCurveTo(bx + (wl.x < 0.5 ? 1 : -1) * f * 30, len * 0.65, ex, ey); ctx.stroke();
        ctx.fillStyle = 'rgba(34,86,62,.78)';
        for (let m = 1; m <= 5; m++) {
          const u = m / 5;
          const lx = (1 - u) * (1 - u) * bx + 2 * (1 - u) * u * (bx + (wl.x < 0.5 ? 1 : -1) * f * 30) + u * u * ex;
          const ly = u * ey;
          ctx.beginPath(); ctx.ellipse(lx + 3, ly, 2.6, 6, 0.3, 0, 6.283); ctx.fill();
        }
      }
    }
  }

  window.livelyPropertyListener = (name, value) => {
    if (name === 'fireflies') s.fireflies = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'boats') s.boats = Math.max(1, Math.min(7, Number(value) || 1));
    else if (name === 'mist') s.mist = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized starry-river sound (no audio files, CC0) ----
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.38, bar = 0;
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
      g.gain.linearRampToValueAtTime(gainVal, t0 + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.06);
    }
    function glassChime() {
      const notes = [783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
      const f = notes[(Math.random() * notes.length) | 0];
      tone(f, 3.2, 0.03, 'sine');
      tone(f * 2.01, 1.6, 0.008, 'sine', 0.01);
      if (Math.random() < 0.4) tone(f * 1.5, 2.2, 0.014, 'sine', 0.16);
    }
    function droplet() {
      const f = 620 + Math.random() * 420;
      tone(f, 0.22, 0.018, 'sine', 0, f * 1.8);
    }
    function schedule() {
      if (!on) return;
      const chords = [[146.83, 220.0, 293.66, 369.99], [123.47, 185.0, 246.94, 311.13], [164.81, 246.94, 329.63, 415.3], [110.0, 164.81, 220.0, 277.18]];
      const c = chords[bar % 4];
      c.forEach(f => tone(f, 6.8, 0.026, 'sine'));
      tone(c[0] / 2, 6.8, 0.03, 'sine');
      if (bar % 2 === 0) { glassChime(); if (Math.random() < 0.6) glassChime(); }
      if (bar % 3 === 1) droplet();
      bar++;
      timer = setTimeout(schedule, 2600 + Math.random() * 1600);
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
        noiseLoop('lowpass', 620, 0.08, 0.16, 0.04);
        noiseLoop('bandpass', 1600, 0.018, 0.21, 0.01);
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

