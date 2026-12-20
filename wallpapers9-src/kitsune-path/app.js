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
    { sky: ['#03101c', '#082238', '#114058', '#1f6a78'], mist: '150,220,235', far: '#0d2b40', mid: '#081c2e', near: '#04111e', torii: '#b3243c', toriiDark: '#70122a', fox: '#ecfbff', fire: [96, 220, 255], moon: '#e6f8ff', moss: '#0b2a24' },
    { sky: ['#031718', '#0a3634', '#125652', '#2a8a7c'], mist: '160,240,225', far: '#0c3a38', mid: '#072826', near: '#041614', torii: '#c23a4a', toriiDark: '#7a1a30', fox: '#f0fff8', fire: [130, 255, 220], moon: '#f0fff6', moss: '#0c3326' },
    { sky: ['#160818', '#321024', '#52182e', '#7a2a3a'], mist: '240,190,200', far: '#3a1428', mid: '#260c1e', near: '#150714', torii: '#d43a4e', toriiDark: '#85122c', fox: '#fff2f4', fire: [255, 150, 170], moon: '#ffe8ec', moss: '#2a1220' }
  ];
  const s = { foxfire: 75, mist: 60, gateGlow: 65, palette: 0, ambientSound: false, soundVolume: 38 };
  let stars = [], fireflies = [], wisps = [], motes = [], mistPuffs = [];

  function onResize() {
    stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * 0.45, r: 0.4 + Math.random() * 1.3, ph: Math.random() * 6.28 }));
    fireflies = Array.from({ length: 40 }, () => ({ x: Math.random(), y: 0.3 + Math.random() * 0.62, ph: Math.random() * 6.28, sp: 0.3 + Math.random() * 0.6, r: 1 + Math.random() * 1.8 }));
    motes = Array.from({ length: 55 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.5, v: 0.01 + Math.random() * 0.025, ph: Math.random() * 6.28 }));
    mistPuffs = Array.from({ length: 18 }, (_, i) => ({ x: (i * 0.19 + Math.random() * 0.08) % 1.1 - 0.05, y: 0.56 + Math.random() * 0.22, w: 0.2 + Math.random() * 0.22, h: 0.03 + Math.random() * 0.035, sp: 0.004 + Math.random() * 0.006, a: 0.05 + Math.random() * 0.06 }));
  }

  function drawTorii(cx, baseY, scale, p, glow, alpha) {
    const w = 250 * scale, h = 160 * scale, post = 14 * scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    // posts
    ctx.fillStyle = p.toriiDark;
    ctx.fillRect(cx - w / 2 - post / 2, baseY - h, post, h);
    ctx.fillRect(cx + w / 2 - post / 2, baseY - h, post, h);
    ctx.fillStyle = p.torii;
    ctx.fillRect(cx - w / 2 - post * 0.3, baseY - h, post * 0.55, h);
    ctx.fillRect(cx + w / 2 - post * 0.75, baseY - h, post * 0.55, h);
    // top curved lintel
    ctx.fillStyle = p.torii;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 - 28 * scale, baseY - h + 4 * scale);
    ctx.quadraticCurveTo(cx, baseY - h - 20 * scale, cx + w / 2 + 28 * scale, baseY - h + 4 * scale);
    ctx.lineTo(cx + w / 2 + 22 * scale, baseY - h + 17 * scale);
    ctx.quadraticCurveTo(cx, baseY - h - 4 * scale, cx - w / 2 - 22 * scale, baseY - h + 17 * scale);
    ctx.closePath(); ctx.fill();
    // second beam
    ctx.fillStyle = p.toriiDark;
    ctx.fillRect(cx - w / 2 + 6 * scale, baseY - h + 18 * scale, w - 12 * scale, 11 * scale);
    ctx.fillStyle = p.torii;
    ctx.fillRect(cx - w / 2 + 10 * scale, baseY - h + 19 * scale, w - 20 * scale, 5 * scale);
    // tie beam
    ctx.fillStyle = p.toriiDark;
    ctx.fillRect(cx - w / 2 + 2 * scale, baseY - h + 48 * scale, w - 4 * scale, 9 * scale);
    // hanging lanterns
    const lg = glow / 100;
    [-0.3, 0.3].forEach(f => {
      const lx = cx + w * f, ly = baseY - h + 62 * scale;
      ctx.strokeStyle = 'rgba(18,10,22,.9)'; ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.beginPath(); ctx.moveTo(lx, baseY - h + 48 * scale); ctx.lineTo(lx, ly); ctx.stroke();
      const grd = ctx.createRadialGradient(lx, ly + 7 * scale, 1, lx, ly + 7 * scale, 36 * scale);
      grd.addColorStop(0, 'rgba(255,190,110,' + (0.35 * lg).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(lx, ly + 7 * scale, 36 * scale, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255,196,112,' + (0.5 + 0.5 * lg).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(lx, ly + 7 * scale, 5.5 * scale, 8 * scale, 0, 0, 6.283); ctx.fill();
    });
    ctx.restore();
  }

  function drawFox(cx, baseY, scale, p, par) {
    const breathe = Math.sin(t * 1.4) * 2;
    const tailSway = Math.sin(t * 0.9) * 0.12;
    ctx.save();
    ctx.translate(cx + par * 16, baseY + par * 10); ctx.scale(scale, scale);
    // glow aura
    const aura = ctx.createRadialGradient(0, -70, 10, 0, -70, 150);
    aura.addColorStop(0, 'rgba(' + p.fire.join(',') + ',.18)'); aura.addColorStop(1, 'rgba(' + p.fire.join(',') + ',0)');
    ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, -70, 150, 0, 6.283); ctx.fill();
    // tails
    ctx.fillStyle = p.fox;
    for (let k = 0; k < 5; k++) {
      const a = -0.95 + k * 0.34 + tailSway * (0.6 + k * 0.2);
      const len = 92 + (k === 2 ? 16 : 0);
      const tipX = -30 + Math.cos(a - 1.05) * len, tipY = -70 + Math.sin(a - 1.05) * len;
      ctx.beginPath();
      ctx.moveTo(-20, -56);
      ctx.quadraticCurveTo(-64 - k * 9, -104 - k * 4, tipX - (k - 2) * 12, tipY);
      ctx.quadraticCurveTo(-34, -84, -8, -48);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.ellipse(tipX - (k - 2) * 6, tipY - 4, 7, 4, a, 0, 6.283); ctx.fill();
      ctx.fillStyle = p.fox;
    }
    // body
    ctx.fillStyle = p.fox;
    ctx.beginPath(); ctx.ellipse(0, -38 + breathe * 0.25, 34, 42 + breathe * 0.2, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16, -66, 22, 30, -0.25, 0, 6.283); ctx.fill();
    // head
    ctx.beginPath(); ctx.ellipse(30, -102 + breathe * 0.2, 26, 23, 0.08, 0, 6.283); ctx.fill();
    // ears
    ctx.beginPath(); ctx.moveTo(12, -118); ctx.lineTo(8, -150 + Math.sin(t * 2.1) * 2); ctx.lineTo(30, -124); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(36, -124); ctx.lineTo(52, -150); ctx.lineTo(54, -114); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(' + p.fire.join(',') + ',.55)';
    ctx.beginPath(); ctx.moveTo(15, -122); ctx.lineTo(12, -141); ctx.lineTo(25, -125); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(40, -124); ctx.lineTo(50, -141); ctx.lineTo(51, -118); ctx.closePath(); ctx.fill();
    // face markings
    ctx.fillStyle = p.torii;
    ctx.beginPath(); ctx.ellipse(36, -110, 4.5, 2.2, -0.3, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(50, -105, 4.5, 2.2, 0.3, 0, 6.283); ctx.fill();
    // eyes
    const blink = (Math.sin(t * 0.55) > 0.985) ? 0.2 : 1;
    ctx.fillStyle = 'rgba(' + p.fire.join(',') + ',.95)';
    [30, 48].forEach((ex, i) => {
      ctx.beginPath(); ctx.ellipse(ex + 2, -104 + i * 2, 3.6, 2.6 * blink, 0, 0, 6.283); ctx.fill();
    });
    // nose
    ctx.fillStyle = '#16202c'; ctx.beginPath(); ctx.arc(58, -96, 2.8, 0, 6.283); ctx.fill();
    // chest flame marking
    ctx.fillStyle = 'rgba(' + p.fire.join(',') + ',.45)';
    ctx.beginPath(); ctx.moveTo(14, -64); ctx.quadraticCurveTo(26, -48, 14, -30); ctx.quadraticCurveTo(4, -48, 14, -64); ctx.fill();
    ctx.restore();
  }

  function drawFoxfire(p, par, parY) {
    const count = Math.round(wisps.length * s.foxfire / 100);
    for (let i = 0; i < count; i++) {
      const w = wisps[i];
      const bob = Math.sin(t * 0.8 + w.ph) * 16;
      const x = (w.x + Math.sin(t * 0.25 + w.ph) * 0.04) * W + par * (24 + w.z * 22);
      const y = (w.y + Math.sin(t * 0.4 + w.ph * 2) * 0.015) * H + bob * 0.3 + parY * (12 + w.z * 10);
      const size = (5 + w.z * 10) * (0.8 + 0.25 * Math.sin(t * 5 + w.ph));
      const grd = ctx.createRadialGradient(x, y, 0, x, y, size * 4.2);
      grd.addColorStop(0, 'rgba(' + p.fire.join(',') + ',.34)');
      grd.addColorStop(0.4, 'rgba(' + p.fire.join(',') + ',.12)');
      grd.addColorStop(1, 'rgba(' + p.fire.join(',') + ',0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, size * 4.2, 0, 6.283); ctx.fill();
      // flame teardrop
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 1.2 + w.ph) * 0.2 + w.rot);
      const fg = ctx.createLinearGradient(0, -size * 1.6, 0, size);
      fg.addColorStop(0, 'rgba(240,255,255,.95)'); fg.addColorStop(0.45, 'rgba(' + p.fire.join(',') + ',.9)'); fg.addColorStop(1, 'rgba(' + p.fire.join(',') + ',.15)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.moveTo(0, -size * 1.6); ctx.quadraticCurveTo(size * 0.9, -size * 0.2, 0, size); ctx.quadraticCurveTo(-size * 0.9, -size * 0.2, 0, -size * 1.6); ctx.fill();
      ctx.restore();
    }
  }

  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = (px - 0.5), parY = (py - 0.5);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.42, p.sky[1]); g.addColorStop(0.75, p.sky[2]); g.addColorStop(1, p.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    for (const st of stars) {
      const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.5 + st.ph));
      ctx.fillStyle = 'rgba(230,248,255,' + (tw * 0.8).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(st.x * W + par * 8, st.y * H, st.r, 0, 6.283); ctx.fill();
    }

    // moon
    const mx0 = W * 0.76 + par * 14, my0 = H * 0.17 + parY * 8, mr = Math.min(W, H) * 0.075;
    const mg = ctx.createRadialGradient(mx0, my0, mr * 0.4, mx0, my0, mr * 4.4);
    mg.addColorStop(0, 'rgba(' + p.fire.join(',') + ',.22)'); mg.addColorStop(1, 'rgba(' + p.fire.join(',') + ',0)');
    ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H * 0.5);
    ctx.save(); ctx.shadowColor = p.moon; ctx.shadowBlur = 34;
    ctx.fillStyle = p.moon; ctx.beginPath(); ctx.arc(mx0, my0, mr, 0, 6.283); ctx.fill(); ctx.restore();
    ctx.fillStyle = 'rgba(120,160,170,.18)';
    [[-0.3, -0.2, 0.22, 16], [0.25, 0.15, 0.18, 12], [-0.1, 0.35, 0.14, 9]].forEach(c => {
      ctx.beginPath(); ctx.ellipse(mx0 + c[0] * mr, my0 + c[1] * mr, c[2] * mr, c[3] / 100 * mr, 0.3, 0, 6.283); ctx.fill();
    });

    // distant forest silhouette
    ctx.fillStyle = p.far;
    for (let i = 0; i < 26; i++) {
      const tx = i * (W / 25) + ((i * 37) % 9);
      const th = H * (0.24 + ((i * 13) % 10) * 0.02);
      ctx.beginPath();
      ctx.moveTo(tx - W * 0.035, H * 0.7);
      ctx.lineTo(tx, H * 0.7 - th);
      ctx.lineTo(tx + W * 0.035, H * 0.7);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = p.mid;
    ctx.beginPath(); ctx.moveTo(0, H * 0.72);
    for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, H * 0.68 - Math.sin(x * 0.005 + 1.4) * H * 0.035 - Math.sin(x * 0.013 + 2.1) * H * 0.012);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    // side tree trunks framing view
    ctx.fillStyle = 'rgba(4,14,20,.9)';
    [[0.02, 0.085, 0], [0.9, 0.96, 1]].forEach(([x0, x1, side]) => {
      const tx0 = x0 * W + par * (side ? 34 : -34), tx1 = x1 * W + par * (side ? 34 : -34);
      ctx.beginPath();
      ctx.moveTo(tx0, 0); ctx.lineTo(tx1, 0);
      ctx.quadraticCurveTo(tx1 + (side ? 12 : -12), H * 0.4, tx1 + (side ? -8 : 8), H);
      ctx.lineTo(tx0 + (side ? 28 : -28), H);
      ctx.quadraticCurveTo(tx0 + (side ? 16 : -16), H * 0.4, tx0, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(70,150,150,.1)'; ctx.lineWidth = 2;
      for (let k = 1; k < 5; k++) {
        const lx = tx0 + (tx1 - tx0) * (k / 5);
        ctx.beginPath(); ctx.moveTo(lx, H * 0.08); ctx.quadraticCurveTo(lx + (side ? 4 : -4), H * 0.5, lx + (side ? -6 : 6), H * 0.9); ctx.stroke();
      }
    });

    // path
    ctx.fillStyle = p.near;
    ctx.beginPath(); ctx.moveTo(W * 0.36, H); ctx.lineTo(W * 0.64, H); ctx.lineTo(W * 0.512, H * 0.63); ctx.lineTo(W * 0.488, H * 0.63); ctx.closePath(); ctx.fill();
    // path edge glow strips
    ctx.strokeStyle = 'rgba(' + p.fire.join(',') + ',.15)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W * 0.36, H); ctx.lineTo(W * 0.488, H * 0.63); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W * 0.64, H); ctx.lineTo(W * 0.512, H * 0.63); ctx.stroke();

    // receding torii gates
    const gateCount = 7;
    for (let i = gateCount - 1; i >= 0; i--) {
      const f = i / (gateCount - 1);
      const scale = 1.15 - f * 0.88;
      const cx = W * 0.5 + par * (8 + f * 20) + Math.sin(i * 1.9) * W * 0.012;
      const baseY = H * 0.9 - f * H * 0.28 + parY * (8 + f * 14);
      drawTorii(cx, baseY, scale, p, s.gateGlow, 1 - f * 0.4);
    }

    // fox spirit on path
    drawFox(W * 0.5 + par * 8, H * 0.72 + parY * 12, Math.min(W, H) / 620 + 0.22, p, par);

    // mist puffs
    for (const m of mistPuffs) {
      m.x += m.sp * dt; if (m.x > 1.25) m.x = -0.25;
      const x = m.x * W + par * 22, y = m.y * H + parY * 10;
      const grd = ctx.createRadialGradient(x, y, 0, x, y, m.w * W);
      grd.addColorStop(0, 'rgba(' + p.mist + ',' + (m.a * s.mist / 100).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(' + p.mist + ',0)');
      ctx.save(); ctx.translate(x, y); ctx.scale(1, m.h / m.w * 4.5); ctx.translate(-x, -y);
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, m.w * W, 0, 6.283); ctx.fill(); ctx.restore();
    }

    // foxfire
    drawFoxfire(p, par, parY);

    // fireflies
    for (const f of fireflies) {
      const x = (f.x + Math.sin(t * f.sp + f.ph) * 0.02) * W + par * 28;
      const y = (f.y + Math.cos(t * f.sp * 0.8 + f.ph) * 0.022) * H + parY * 14;
      const a = 0.2 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + f.ph), 3);
      const grd = ctx.createRadialGradient(x, y, 0, x, y, f.r * 6);
      grd.addColorStop(0, 'rgba(' + p.fire.join(',') + ',' + (a * 0.5).toFixed(3) + ')'); grd.addColorStop(1, 'rgba(' + p.fire.join(',') + ',0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, f.r * 6, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(235,255,255,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, f.r, 0, 6.283); ctx.fill();
    }

    // floating spirit motes
    for (const m of motes) {
      m.y -= m.v * dt; m.x += Math.sin(t * 0.6 + m.ph) * 0.0004;
      if (m.y < -0.03) { m.y = 1.03; m.x = Math.random(); }
      const x = m.x * W + par * 18, y = m.y * H + parY * 8;
      ctx.fillStyle = 'rgba(' + p.fire.join(',') + ',' + (0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 + m.ph))).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, m.r, 0, 6.283); ctx.fill();
    }

    // foreground grass tufts
    for (let i = 0; i < 46; i++) {
      const gx = (i / 46) * W + Math.sin(t * 1.1 + i) * 2;
      const gy = H * (0.92 + ((i * 17) % 8) * 0.011);
      ctx.strokeStyle = p.moss; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(gx, gy + 8); ctx.lineTo(gx + Math.sin(t * 1.4 + i * 0.8) * 5, gy - 12 - (i % 4) * 4); ctx.stroke();
    }
  }

  window.livelyPropertyListener = (name, value) => {
    if (name === 'foxfire') s.foxfire = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'mist') s.mist = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'gateGlow') s.gateGlow = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized spirit-forest sound (no audio files, CC0) ----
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
      g.gain.linearRampToValueAtTime(gainVal, t0 + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.06);
    }
    function flute(notes) {
      const t0 = ac.currentTime;
      notes.forEach(([freq, when, dur], idx) => {
        // breathy fundamental + soft harmonic
        tone(freq, dur, 0.055, 'sine', when, freq * 0.985);
        tone(freq * 2, dur * 0.8, 0.012, 'triangle', when);
        const noise = ac.createBufferSource(); noise.buffer = noiseBuffer();
        const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = freq * 2.2; nf.Q.value = 2.5;
        const ng = ac.createGain(); ng.gain.setValueAtTime(0, t0 + when);
        ng.gain.linearRampToValueAtTime(0.017, t0 + when + 0.09);
        ng.gain.exponentialRampToValueAtTime(0.0001, t0 + when + dur * 0.85);
        noise.connect(nf); nf.connect(ng); ng.connect(master);
        noise.start(t0 + when); noise.stop(t0 + when + dur);
      });
    }
    function chime() {
      const notes = [1046.5, 1174.66, 1318.51, 1567.98, 1760];
      tone(notes[(Math.random() * notes.length) | 0], 2.4, 0.022, 'sine');
      if (Math.random() < 0.4) tone(notes[(Math.random() * notes.length) | 0] * 1.5, 1.4, 0.01, 'sine', 0.18);
    }
    function schedule() {
      if (!on) return;
      const phrases = [
        [[293.66, 0, 1.3], [349.23, 0.45, 1.1], [440, 0.95, 1.6], [392, 1.7, 1.8], [293.66, 2.4, 2.4]],
        [[329.63, 0, 1.4], [392, 0.5, 1.2], [493.88, 1.05, 1.5], [440, 1.8, 1.7], [329.63, 2.5, 2.2]],
        [[261.63, 0, 1.6], [329.63, 0.55, 1.3], [392, 1.15, 1.8], [349.23, 2.1, 1.6], [293.66, 2.8, 2.6]]
      ];
      if (step % 2 === 0) flute(phrases[(step / 2 | 0) % phrases.length]);
      if (step % 5 === 2) chime();
      if (step % 7 === 4) tone(73.42, 5.5, 0.034, 'sine');
      step++;
      timer = setTimeout(schedule, 4300);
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
        noiseLoop('lowpass', 520, 0.025, 0.07, 0.014);
        noiseLoop('bandpass', 1900, 0.008, 0.1, 0.004);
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

