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
    { sky: ['#2a1b4a', '#6b2f62', '#c75b6a', '#f6a26b', '#ffd89e'], sun: '#fff0c8', halo: '255,196,140', sea: ['#5b4a86', '#7a5c94', '#c77987'], far: '#4b2f66', mid: '#2c2048', cliff: '#1a1530', grass: '#241b38', window: '#ffd98a', train: '#2e2a4a', stripe: '#e06a6a' },
    { sky: ['#1e163c', '#54245a', '#a83e6a', '#e87a78', '#ffc09a'], sun: '#fff1d6', halo: '255,170,170', sea: ['#4a3c7a', '#7a4c8c', '#d08090'], far: '#48285e', mid: '#2a1c44', cliff: '#17132c', grass: '#221838', window: '#ffe0a0', train: '#32284c', stripe: '#f07a8a' },
    { sky: ['#08142e', '#142a52', '#2e4a7a', '#6a7aa8', '#c0a6be'], sun: '#f2f6ff', halo: '190,214,255', sea: ['#223a66', '#2e4c80', '#5a6e9c'], far: '#22305a', mid: '#162448', cliff: '#0b1226', grass: '#111a30', window: '#ffe2a6', train: '#1c2742', stripe: '#8fa8d8' }
  ];
  const s = { trainSpeed: 45, waves: 65, glow: 80, palette: 0, ambientSound: false, soundVolume: 40 };
  let clouds = [], gulls = [], stars = [], trainX = -0.45, puff = [];

  function onResize() {
    clouds = Array.from({ length: 9 }, (_, i) => ({
      x: Math.random(), y: 0.08 + Math.random() * 0.36, w: 0.15 + Math.random() * 0.22, sp: 0.003 + Math.random() * 0.006, layer: i % 3
    }));
    gulls = Array.from({ length: 6 }, () => ({
      x: Math.random(), y: 0.16 + Math.random() * 0.26, sp: 0.018 + Math.random() * 0.025, ph: Math.random() * 6.28, s: 0.7 + Math.random() * 0.6
    }));
    stars = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random() * 0.35, r: 0.5 + Math.random(), ph: Math.random() * 6.28 }));
    trainX = -0.45;
    puff = [];
  }

  function ridge(baseY, amp, seed, color, offY) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8)
      ctx.lineTo(x, baseY - Math.sin(x * 0.004 + seed) * amp - Math.sin(x * 0.011 + seed * 1.7) * amp * 0.3 + offY);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }

  function drawCar(x, y, w, h, p, withFront) {
    ctx.fillStyle = p.train;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 9); else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.fillStyle = p.stripe;
    ctx.fillRect(x + 4, y + h * 0.58, w - 8, h * 0.14);
    ctx.fillStyle = 'rgba(255,255,255,.1)';
    ctx.fillRect(x + 8, y + 4, w - 16, h * 0.08);
    const n = Math.max(3, Math.round(w / 42));
    for (let i = 0; i < n; i++) {
      const wx = x + 14 + i * ((w - 28) / n), ww = (w - 28) / n - 10;
      ctx.fillStyle = 'rgba(255,222,150,.92)';
      ctx.fillRect(wx, y + h * 0.2, ww, h * 0.28);
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(wx + 2, y + h * 0.22, ww * 0.35, h * 0.07);
    }
    if (withFront) {
      ctx.fillStyle = 'rgba(255,235,180,.95)';
      ctx.beginPath(); ctx.arc(x + w - 10, y + h * 0.35, 5, 0, 6.283); ctx.fill();
    }
    ctx.fillStyle = '#0d0b16';
    [0.22, 0.78].forEach(f => {
      ctx.beginPath(); ctx.arc(x + w * f, y + h + 3, Math.max(5, h * 0.17), 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ctx.beginPath(); ctx.arc(x + w * f, y + h + 3, Math.max(2, h * 0.07), 0, 6.283); ctx.fill();
      ctx.fillStyle = '#0d0b16';
    });
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.fillRect(x, y + h - 4, w, 4);
  }

  function drawTrain(dt, p, par) {
    const scale = Math.min(W, H) / 760 + 0.35;
    const carW = 190 * scale, carH = 76 * scale, gap = 14 * scale;
    const total = carW * 3 + gap * 2;
    const speed = (0.008 + s.trainSpeed / 100 * 0.04);
    trainX += dt * speed;
    if (trainX > 1.25) trainX = -total / W - 0.25;
    const tx = trainX * W + par * 12;
    const baseY = H * 0.833;
    const ty = baseY - carH;
    for (let i = 0; i < 3; i++) {
      drawCar(tx + i * (carW + gap), ty, carW, carH, p, i === 2);
      // gentle steam / dust puffs from roof
      if (Math.random() < dt * 5) puff.push({ x: tx + i * (carW + gap) + carW * 0.3, y: ty, r: 2, life: 1 });
    }
    ctx.strokeStyle = 'rgba(12,10,22,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tx + carW * 0.3, ty - 3); ctx.lineTo(tx + carW * 0.3 + 10, ty - 24 * scale); ctx.lineTo(tx + carW * 0.3 + 24, ty - 24 * scale); ctx.stroke();
    for (let i = puff.length - 1; i >= 0; i--) {
      const q = puff[i]; q.life -= dt * 0.65; q.y -= dt * 16; q.x += dt * 22; q.r += dt * 14;
      if (q.life <= 0) { puff.splice(i, 1); continue; }
      ctx.fillStyle = 'rgba(255,240,230,' + (q.life * 0.14).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.283); ctx.fill();
    }
  }

  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = (px - 0.5), parY = (py - 0.5);
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.66);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.32, p.sky[1]); g.addColorStop(0.58, p.sky[2]);
    g.addColorStop(0.8, p.sky[3]); g.addColorStop(1, p.sky[4]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.66);
    ctx.fillStyle = p.sky[4]; ctx.fillRect(0, H * 0.63, W, H * 0.04);

    for (const st of stars) {
      const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.4 + st.ph));
      ctx.fillStyle = 'rgba(240,244,255,' + (tw * (1 - st.y * 2.2)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(st.x * W + par * 8, st.y * H, st.r, 0, 6.283); ctx.fill();
    }

    // sun and sky glow
    const sunX = W * 0.68 + par * 14, sunY = H * 0.43 + parY * 8, sunR = Math.min(W, H) * (0.075 + s.glow / 1300);
    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.5, sunX, sunY, sunR * (5 + s.glow / 20));
    halo.addColorStop(0, 'rgba(' + p.halo + ',' + (0.42 * s.glow / 100).toFixed(3) + ')');
    halo.addColorStop(1, 'rgba(' + p.halo + ',0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H * 0.7);
    ctx.save(); ctx.shadowColor = p.sun; ctx.shadowBlur = 50;
    ctx.fillStyle = p.sun; ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 6.283); ctx.fill(); ctx.restore();

    // clouds
    for (const c of clouds) {
      c.x += c.sp * dt * (0.5 + s.waves / 160); if (c.x > 1.3) c.x = -0.3;
      const cx = c.x * W + par * (10 + c.layer * 12), cy = c.y * H, cw = c.w * W;
      ctx.fillStyle = 'rgba(255,220,210,' + (0.08 + c.layer * 0.045).toFixed(3) + ')';
      [[0, 0, 0.5], [-0.3, 0.08, 0.36], [0.32, 0.06, 0.4], [0.05, -0.12, 0.34]].forEach(b => {
        ctx.beginPath(); ctx.ellipse(cx + b[0] * cw, cy + b[1] * cw * 0.24, cw * b[2] * 0.5, cw * 0.055, 0, 0, 6.283); ctx.fill();
      });
    }

    // distant islands
    ridge(H * 0.55, H * 0.05, 2.1, p.far, parY * 4);
    // sea
    const seaY = H * 0.58;
    const sg = ctx.createLinearGradient(0, seaY, 0, H);
    sg.addColorStop(0, p.sea[0]); sg.addColorStop(0.55, p.sea[1]); sg.addColorStop(1, p.sea[2]);
    ctx.fillStyle = sg; ctx.fillRect(0, seaY, W, H - seaY);
    // sun reflection
    for (let i = 0; i < 18; i++) {
      const yy = seaY + i * H * 0.017;
      const ww = sunR * (2.4 - i * 0.09) * (0.65 + 0.35 * Math.sin(t * 1.8 + i * 0.73));
      const xx = sunX + Math.sin(t * 1.1 + i * 0.5) * (8 + i * 1.4);
      ctx.fillStyle = 'rgba(' + p.halo + ',' + ((0.3 - i * 0.013) * s.glow / 100).toFixed(3) + ')';
      if (ww > 1) { ctx.beginPath(); ctx.ellipse(xx, yy, ww, 2.2, 0, 0, 6.283); ctx.fill(); }
    }
    // waves
    const waveAmp = (0.3 + s.waves / 100 * 0.9);
    for (let k = 0; k < 6; k++) {
      const yy0 = seaY + 18 + k * (H * 0.04);
      ctx.strokeStyle = 'rgba(255,236,220,' + (0.08 + k * 0.01).toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = 0; x <= W + 10; x += 10) {
        const y = yy0 + Math.sin(x * 0.018 + t * (0.8 + k * 0.15) + k * 1.3) * 3.4 * waveAmp;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // gulls
    for (const gl of gulls) {
      gl.x += gl.sp * dt; if (gl.x > 1.12) gl.x = -0.08;
      const gx = gl.x * W + par * 20, gy = gl.y * H + Math.sin(t * 0.9 + gl.ph) * 9 + parY * 8;
      const flap = Math.sin(t * 4.2 + gl.ph) * 0.4 + 0.2;
      const gs = 9 * gl.s;
      ctx.strokeStyle = 'rgba(26,22,44,.8)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx - gs, gy - gs * flap);
      ctx.quadraticCurveTo(gx - gs * 0.4, gy - gs * 0.25, gx, gy);
      ctx.quadraticCurveTo(gx + gs * 0.4, gy - gs * 0.25, gx + gs, gy - gs * flap);
      ctx.stroke();
    }

    // cliff foreground
    ridge(H * 0.76, H * 0.035, 5.2, p.mid, parY * 10);
    ctx.fillStyle = p.cliff;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.8);
    ctx.lineTo(W * 0.16, H * 0.77);
    ctx.quadraticCurveTo(W * 0.5, H * 0.74, W, H * 0.8);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    // track bed
    const trackY = H * 0.855;
    ctx.strokeStyle = 'rgba(255,230,210,.16)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, trackY + 16); ctx.lineTo(W, trackY + 16); ctx.stroke();
    ctx.strokeStyle = 'rgba(12,10,22,.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, trackY + H * 0.035); ctx.lineTo(W, trackY + H * 0.035); ctx.stroke();
    for (let x = -20; x < W + 30; x += 26) {
      ctx.fillStyle = 'rgba(90,74,88,.55)';
      ctx.fillRect(x, trackY + H * 0.02, 10, H * 0.032);
    }

    // telephone poles sliding past
    for (let i = 0; i < 4; i++) {
      const px0 = ((i * 0.34 - t * (0.006 + s.trainSpeed / 100 * 0.014)) % 1.36 + 1.36) % 1.36;
      const x = px0 * W;
      ctx.strokeStyle = 'rgba(18,14,32,.88)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, H * 0.42); ctx.lineTo(x, H * 0.82); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 20, H * 0.43); ctx.lineTo(x + 20, H * 0.43); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 14, H * 0.46); ctx.lineTo(x + 14, H * 0.46); ctx.stroke();
    }

    drawTrain(dt, p, par);

    // foreground grass
    const count = 70;
    for (let i = 0; i < count; i++) {
      const gx = (i / count) * W + Math.sin(t * 1.1 + i) * 2;
      const gy = H * (0.9 + ((i * 17) % 10) * 0.01);
      ctx.strokeStyle = p.grass;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(gx, gy + 8); ctx.lineTo(gx + Math.sin(t * 1.5 + i * 0.7) * 4, gy - 10 - (i % 4) * 3); ctx.stroke();
    }
  }

  window.livelyPropertyListener = (name, value) => {
    if (name === 'trainSpeed') s.trainSpeed = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'waves') s.waves = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'glow') s.glow = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized coastal-train sound (no audio files, CC0) ----
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.40, tick = 0;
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
      src.connect(f); f.connect(g); g.connect(master); src.start();
      nodes.push(src);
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
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur * 0.8);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gainVal, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function pianoBar() {
      const chords = [[130.81, 196.0, 261.63, 329.63], [110.0, 164.81, 220.0, 261.63], [146.83, 220.0, 293.66, 369.99], [98.0, 146.83, 196.0, 246.94]];
      const c = chords[(tick / 8 | 0) % 4];
      c.forEach((f, i) => tone(f, 3.4, 0.034, i === 0 ? 'sine' : 'triangle', i * 0.045));
    }
    function gull() {
      const base = 1700 + Math.random() * 500;
      tone(base, 0.32, 0.016, 'sine', 0, base * 1.35);
      tone(base * 1.2, 0.4, 0.013, 'sine', 0.34, base * 0.72);
    }
    function schedule() {
      if (!on) return;
      // clickety-clack pair
      tone(tick % 2 ? 130 : 112, 0.055, 0.022, 'square');
      tone(tick % 2 ? 86 : 74, 0.08, 0.03, 'sine');
      if (tick % 8 === 0) pianoBar();
      if (tick % 22 === 11) gull();
      tick++;
      timer = setTimeout(schedule, 370);
    }
    function start() {
      if (on) return;
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state === 'suspended') ac.resume();
        master = ac.createGain(); master.gain.value = volume * 0.9;
        const comp = ac.createDynamicsCompressor();
        master.connect(comp); comp.connect(ac.destination);
        nodes = [];
        on = true;
        noiseLoop('lowpass', 520, 0.17, 0.09, 0.11);
        noiseLoop('bandpass', 950, 0.04, 0.07, 0.022);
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

  resize();
  setTimeout(() => { if (s.ambientSound) SoundEngine.setEnabled(true); }, 450);
  requestAnimationFrame(frame);
})();

