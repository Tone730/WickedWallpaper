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
    { sky: ['#050914', '#101a33', '#1e2a4a'], cloud: '30,41,70', far: '#0d1526', near: '#05080f', bolt: '#dbeafe' },
    { sky: ['#0d0518', '#241040', '#3b1470'], cloud: '46,22,84', far: '#170a30', near: '#0a0418', bolt: '#e9d5ff' },
    { sky: ['#0b0f14', '#1c242e', '#334155'], cloud: '51,65,85', far: '#141c26', near: '#080c12', bolt: '#f1f5f9' }
  ];
  const s = { rain: 70, lightning: 50, palette: 0 };
  let drops = [], clouds = [], flash = 0, nextBolt = 2.4, bolt = null;
  function onResize() {
    drops = Array.from({ length: 520 }, () => ({
      x: Math.random() * W, y: Math.random() * H, v: 780 + Math.random() * 620, l: 13 + Math.random() * 20 }));
    clouds = Array.from({ length: 16 }, () => ({
      x: Math.random(), y: Math.random() * 0.3, w: 0.24 + Math.random() * 0.4, v: 0.008 + Math.random() * 0.016 }));
  }
  function makeBolt() {
    let x = W * (0.15 + Math.random() * 0.7), y = H * 0.16;
    const pts = [[x, y]];
    while (y < H * 0.78) {
      y += H * (0.05 + Math.random() * 0.07);
      x += (Math.random() - 0.5) * W * 0.07;
      pts.push([x, y]);
    }
    return pts;
  }
  function ridge(baseY, amp, seed, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8)
      ctx.lineTo(x, baseY - Math.sin(x * 0.0035 + seed) * amp - Math.sin(x * 0.012 + seed * 2) * amp * 0.35);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    nextBolt -= dt * (0.25 + s.lightning / 45);
    if (nextBolt <= 0) {
      flash = 1;
      bolt = makeBolt();
      nextBolt = 1.6 + Math.random() * 4.5;
    }
    flash = Math.max(0, flash - dt * 3.4);
    const flicker = flash > 0 ? flash * (0.55 + 0.45 * Math.sin(t * 61)) : 0;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.55, p.sky[1]); g.addColorStop(1, p.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (flicker > 0.02) {
      ctx.fillStyle = 'rgba(219,234,254,' + (flicker * 0.34).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    for (const c of clouds) {
      c.x += c.v * dt; if (c.x > 1.45) c.x = -0.45;
      const cx = c.x * W, cy = c.y * H, cw = c.w * W;
      ctx.fillStyle = 'rgba(' + p.cloud + ',.88)';
      [[0, 0, 0.5], [-0.34, 0.14, 0.36], [0.36, 0.12, 0.4], [0.02, -0.2, 0.38]].forEach(b => {
        ctx.beginPath();
        ctx.ellipse(cx + b[0] * cw, cy + b[1] * cw * 0.3, cw * b[2] * 0.5, cw * 0.1, 0, 0, 6.283);
        ctx.fill();
      });
    }
    if (bolt && flash > 0.12) {
      ctx.save();
      ctx.shadowColor = p.bolt; ctx.shadowBlur = 26;
      ctx.strokeStyle = p.bolt; ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
      ctx.globalAlpha = Math.min(1, flash * 1.6);
      ctx.beginPath();
      bolt.forEach((pt, i) => i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1]));
      ctx.stroke();
      ctx.lineWidth = 1.4;
      const mid = bolt[Math.floor(bolt.length / 2)];
      ctx.beginPath();
      ctx.moveTo(mid[0], mid[1]);
      ctx.lineTo(mid[0] + W * 0.06, mid[1] + H * 0.12);
      ctx.lineTo(mid[0] + W * 0.035, mid[1] + H * 0.2);
      ctx.stroke();
      ctx.restore(); ctx.globalAlpha = 1;
    }
    ridge(H * 0.8, H * 0.07, 3.1, p.far);
    ridge(H * 0.92, H * 0.05, 7.7, p.near);
    ctx.fillStyle = p.near;
    for (let i = 0; i < 9; i++) {
      const tx = W * (0.05 + i * 0.115), ty = H * 0.9 - Math.sin(tx * 0.0035 + 7.7) * H * 0.05;
      const th = H * (0.1 + (i % 3) * 0.025);
      ctx.beginPath();
      ctx.moveTo(tx - th * 0.24, ty);
      ctx.lineTo(tx, ty - th);
      ctx.lineTo(tx + th * 0.24, ty);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(tx - 3, ty - th * 0.24, 6, th * 0.3);
    }
    const count = Math.round(drops.length * s.rain / 100);
    ctx.strokeStyle = 'rgba(191,219,254,.45)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d.y += d.v * dt; d.x += d.v * dt * 0.16;
      if (d.y > H) { d.y = -24; d.x = Math.random() * W - W * 0.1; }
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.16, d.y + d.l);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(191,219,254,.35)';
    for (let i = 0; i < 26; i++) {
      const sx = (i * 149.7 + ((t * 3 + i) | 0) * 37) % W;
      const sy = H * 0.93 + (i % 5) * H * 0.013;
      const r = 3 + ((t * 2.2 + i * 0.37) % 1) * 9;
      ctx.globalAlpha = 0.5 * (1 - ((t * 2.2 + i * 0.37) % 1));
      ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.32, 0, 0, 6.283); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'rain') s.rain = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'lightning') s.lightning = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'storm';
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
