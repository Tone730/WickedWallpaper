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
    { sky: ['#2b1055', '#7597de', '#f9a8d4', '#fde68a'], sun: '#fff7ed', far: '#4c1d95', mid: '#312e81', near: '#171233', gate: '#7f1d2d', petal: '249,168,212' },
    { sky: ['#451a03', '#9a3412', '#f97316', '#fde68a'], sun: '#fffbeb', far: '#7c2d12', mid: '#431407', near: '#1c0a02', gate: '#450a0a', petal: '254,215,170' },
    { sky: ['#020617', '#1e3a8a', '#6366f1', '#c7d2fe'], sun: '#f8fafc', far: '#1e3a8a', mid: '#172554', near: '#070d24', gate: '#3b0764', petal: '196,181,253' }
  ];
  const s = { petals: 90, wind: 40, palette: 0, parallax: true };
  let petals = [], clouds = [];
  function onResize() {
    petals = Array.from({ length: 220 }, () => ({
      x: Math.random() * W, y: Math.random() * H, r: 3 + Math.random() * 6,
      a: Math.random() * 6.28, va: (Math.random() - 0.5) * 2.4, ph: Math.random() * 6.28 }));
    clouds = Array.from({ length: 9 }, (_, i) => ({
      x: Math.random(), y: 0.06 + Math.random() * 0.3, w: 0.16 + Math.random() * 0.22, v: 0.004 + Math.random() * 0.008, layer: i % 3 }));
  }
  function ridge(baseY, amp, seed, color, par) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8)
      ctx.lineTo(x, baseY - Math.sin(x * 0.0035 + seed) * amp - Math.sin(x * 0.011 + seed * 2) * amp * 0.35 + par);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  function torii(cx, baseY, scale, color) {
    ctx.fillStyle = color;
    const w = 190 * scale, h = 165 * scale, post = 17 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 - 22 * scale, baseY - h);
    ctx.quadraticCurveTo(cx, baseY - h - 26 * scale, cx + w / 2 + 22 * scale, baseY - h);
    ctx.lineTo(cx + w / 2 + 14 * scale, baseY - h + 20 * scale);
    ctx.quadraticCurveTo(cx, baseY - h - 2 * scale, cx - w / 2 - 14 * scale, baseY - h + 20 * scale);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - w / 2 + 8 * scale, baseY - h + 44 * scale, w - 16 * scale, 13 * scale);
    ctx.fillRect(cx - 7 * scale, baseY - h + 18 * scale, 14 * scale, 42 * scale);
    [-1, 1].forEach(side => {
      ctx.save();
      ctx.translate(cx + side * (w / 2 - 26 * scale), baseY);
      ctx.rotate(-side * 0.035);
      ctx.fillRect(-post / 2, -h + 12 * scale, post, h - 12 * scale);
      ctx.restore();
    });
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = s.parallax ? (px - 0.5) : 0, parY = s.parallax ? (py - 0.5) : 0;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.45, p.sky[1]);
    g.addColorStop(0.75, p.sky[2]); g.addColorStop(1, p.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.shadowColor = p.sun; ctx.shadowBlur = 80; ctx.fillStyle = p.sun;
    ctx.beginPath(); ctx.arc(W * 0.68 + par * 18, H * 0.34 + parY * 10, Math.min(W, H) * 0.075, 0, 6.283); ctx.fill();
    ctx.restore();
    for (const c of clouds) {
      c.x += c.v * dt * (0.4 + s.wind / 60); if (c.x > 1.35) c.x = -0.35;
      const cx = c.x * W + par * (10 + c.layer * 14), cy = c.y * H, cw = c.w * W;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.1 + c.layer * 0.07) + ')';
      [[0, 0, 0.5], [-0.32, 0.1, 0.34], [0.34, 0.08, 0.38], [0.05, -0.16, 0.36]].forEach(b => {
        ctx.beginPath();
        ctx.ellipse(cx + b[0] * cw, cy + b[1] * cw * 0.3, cw * b[2] * 0.5, cw * 0.085, 0, 0, 6.283);
        ctx.fill();
      });
    }
    ridge(H * 0.66, H * 0.09, 1.3, p.far, parY * 6);
    ridge(H * 0.78, H * 0.07, 4.1, p.mid, parY * 12);
    ridge(H * 0.92, H * 0.05, 8.7, p.near, parY * 20);
    const gateScale = Math.min(W, H) / 620;
    torii(W * 0.5 + par * 34, H * 0.93 + parY * 20, gateScale, p.gate);
    ctx.strokeStyle = 'rgba(255,214,165,.75)'; ctx.lineWidth = 2;
    [-1, 1].forEach(side => {
      const lx = W * 0.5 + par * 34 + side * 128 * gateScale, ly = H * 0.93 + parY * 20 - 118 * gateScale;
      const sway = Math.sin(t * 1.6 + side) * 4;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + sway, ly + 22 * gateScale); ctx.stroke();
      ctx.save(); ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 22;
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(lx + sway, ly + 30 * gateScale, 6.5 * gateScale + 2, 0, 6.283); ctx.fill();
      ctx.restore();
    });
    const count = Math.min(petals.length, Math.round(s.petals));
    for (let i = 0; i < count; i++) {
      const pt = petals[i];
      pt.y += dt * (26 + pt.r * 5);
      pt.x += dt * (s.wind * 0.55 + Math.sin(t * 1.7 + pt.ph) * 26);
      pt.a += pt.va * dt;
      if (pt.y > H + 16) { pt.y = -16; pt.x = Math.random() * W; }
      if (pt.x > W + 16) pt.x = -16;
      ctx.save();
      ctx.translate(pt.x + par * 26, pt.y);
      ctx.rotate(pt.a);
      ctx.fillStyle = 'rgba(' + p.petal + ',.88)';
      ctx.beginPath();
      ctx.moveTo(0, -pt.r);
      ctx.quadraticCurveTo(pt.r, -pt.r * 0.4, 0, pt.r);
      ctx.quadraticCurveTo(-pt.r, -pt.r * 0.4, 0, -pt.r);
      ctx.fill(); ctx.restore();
    }
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'petals') s.petals = Math.max(0, Number(value) || 0);
    else if (name === 'wind') s.wind = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'parallax') s.parallax = !!value;
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'chime';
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
    function tone(freq, dur, gainVal, type, when) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      const t0 = ac.currentTime + (when || 0);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gainVal, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function schedule() {
      if (!on) return;
      if (MODE === 'chime') {
        const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
        tone(scale[(Math.random() * scale.length) | 0], 2.8, 0.05, 'sine');
        if (Math.random() < 0.4) tone(scale[(Math.random() * scale.length) | 0] * 2, 2.2, 0.018, 'sine', 0.35);
        timer = setTimeout(schedule, 1400 + Math.random() * 2600);
      } else if (MODE === 'synthwave') {
        const bass = [55, 55, 65.41, 49];
        const arp = [220, 261.63, 329.63, 440, 329.63, 261.63];
        const bar = (schedule.bar = ((schedule.bar || 0) + 1) % 4);
        tone(bass[bar], 1.9, 0.11, 'sawtooth');
        arp.forEach((f, i) => tone(f * (bar === 3 ? 0.89 : 1), 0.32, 0.028, 'square', i * 0.31));
        timer = setTimeout(schedule, 1980);
      } else if (MODE === 'fire') {
        // Random crackle pops over the low noise bed.
        const n = 1 + (Math.random() * 4 | 0);
        for (let i = 0; i < n; i++)
          tone(180 + Math.random() * 900, 0.05 + Math.random() * 0.08, 0.02 + Math.random() * 0.05, 'square', Math.random() * 0.7);
        timer = setTimeout(schedule, 120 + Math.random() * 650);
      } else if (MODE === 'storm') {
        // Distant thunder rumble every so often.
        tone(42 + Math.random() * 18, 3.6, 0.16, 'sine');
        tone(63, 2.8, 0.07, 'triangle', 0.25);
        timer = setTimeout(schedule, 6000 + Math.random() * 9000);
      } else if (MODE === 'birds') {
        const base = 2100 + Math.random() * 1400;
        const chirps = 2 + (Math.random() * 3 | 0);
        for (let i = 0; i < chirps; i++) {
          tone(base * (1 + Math.random() * 0.18), 0.16, 0.016, 'sine', i * 0.22);
          tone(base * 1.24, 0.12, 0.012, 'sine', i * 0.22 + 0.1);
        }
        timer = setTimeout(schedule, 1600 + Math.random() * 3800);
      } else if (MODE === 'bubbles') {
        const n = 1 + (Math.random() * 3 | 0);
        for (let i = 0; i < n; i++)
          tone(320 + Math.random() * 620, 0.22, 0.02, 'sine', Math.random() * 0.8);
        timer = setTimeout(schedule, 500 + Math.random() * 1400);
      } else if (MODE === 'keys') {
        const n = 3 + (Math.random() * 9 | 0);
        for (let i = 0; i < n; i++)
          tone(1400 + Math.random() * 1600, 0.03, 0.012 + Math.random() * 0.02, 'square', i * (0.07 + Math.random() * 0.09));
        timer = setTimeout(schedule, 900 + Math.random() * 2400);
      } else if (MODE === 'lofi') {
        const chords = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63],
                        [196, 246.94, 293.66, 349.23], [164.81, 196, 246.94, 293.66]];
        const bar = (schedule.bar = ((schedule.bar || 0) + 1) % 4);
        chords[bar].forEach(f => tone(f, 3.8, 0.032, 'triangle'));
        tone(chords[bar][0] / 2, 3.8, 0.05, 'sine');
        timer = setTimeout(schedule, 3600);
      }
    }
    function start() {
      if (on) return;
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state === 'suspended') ac.resume();
        master = ac.createGain(); master.gain.value = volume * 0.9;
        const comp = ac.createDynamicsCompressor();
        master.connect(comp); comp.connect(ac.destination);
        on = true;
        if (MODE === 'rain') { noiseLoop('lowpass', 1400, 0.16); noiseLoop('bandpass', 3200, 0.05, 0.13, 0.02); }
        else if (MODE === 'ocean') { noiseLoop('lowpass', 520, 0.22, 0.09, 0.13); noiseLoop('bandpass', 900, 0.05, 0.07, 0.03); }
        else if (MODE === 'chime') { noiseLoop('lowpass', 700, 0.035, 0.05, 0.02); schedule(); }
        else if (MODE === 'lofi') { noiseLoop('lowpass', 2400, 0.012); schedule(); }
        else if (MODE === 'fire') { noiseLoop('lowpass', 420, 0.14, 0.11, 0.05); schedule(); }
        else if (MODE === 'storm') { noiseLoop('lowpass', 1100, 0.17); noiseLoop('bandpass', 2600, 0.05, 0.09, 0.025); schedule(); }
        else if (MODE === 'birds') { noiseLoop('lowpass', 800, 0.03, 0.06, 0.015); schedule(); }
        else if (MODE === 'bubbles') { noiseLoop('lowpass', 480, 0.09, 0.08, 0.04); schedule(); }
        else if (MODE === 'keys') { noiseLoop('lowpass', 900, 0.018); schedule(); }
        else schedule();
      } catch (e) { on = false; }
    }
    function stop() {
      on = false;
      if (timer) clearTimeout(timer);
      nodes.forEach(n => { try { n.stop(); } catch (e) { /* already stopped */ } });
      nodes = [];
      if (master) { try { master.disconnect(); } catch (e) { /* ignore */ } master = null; }
    }
    return {
      setEnabled(v) { if (v) start(); else stop(); },
      setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master) master.gain.value = volume * 0.9; }
    };
  })();
  const basePropertyListener = window.livelyPropertyListener;
  window.livelyPropertyListener = (name, value) => {
    if (name === 'ambientSound') SoundEngine.setEnabled(!!value);
    else if (name === 'soundVolume') SoundEngine.setVolume((Number(value) || 0) / 100);
    else if (basePropertyListener) basePropertyListener(name, value);
  };

  resize();
  requestAnimationFrame(frame);
})();
