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
    { sky: ['#312e81', '#9d174d', '#f97316', '#fde68a'], sun: '#fff7ed', far: '#4a1942', near: '#160a24', cloud: '254,215,170' },
    { sky: ['#1e1b4b', '#831843', '#fb7185', '#fecdd3'], sun: '#fff1f2', far: '#3b0a2e', near: '#14061a', cloud: '254,205,211' },
    { sky: ['#020617', '#1e3a8a', '#6366f1', '#c7d2fe'], sun: '#f8fafc', far: '#172554', near: '#05081a', cloud: '199,210,254' }
  ];
  const s = { palette: 0, birds: 50, clouds: 60 };
  let clouds = [];
  function onResize() {
    clouds = Array.from({ length: 12 }, () => ({
      x: Math.random(), y: 0.05 + Math.random() * 0.42, w: 0.18 + Math.random() * 0.3, v: 0.003 + Math.random() * 0.007 }));
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.42, p.sky[1]);
    g.addColorStop(0.72, p.sky[2]); g.addColorStop(1, p.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const sunX = W * 0.34 + (px - 0.5) * 18, sunY = H * 0.66;
    ctx.save(); ctx.shadowColor = p.sun; ctx.shadowBlur = 110; ctx.fillStyle = p.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, Math.min(W, H) * 0.085, 0, 6.283); ctx.fill();
    ctx.restore();
    const cloudCount = Math.round(clouds.length * s.clouds / 100);
    clouds.forEach((c, i) => {
      c.x += c.v * dt; if (c.x > 1.4) c.x = -0.4;
      if (i >= cloudCount) return;
      const cx = c.x * W, cy = c.y * H, cw = c.w * W;
      ctx.fillStyle = 'rgba(' + p.cloud + ',.34)';
      [[0, 0, 0.5], [-0.34, 0.14, 0.34], [0.36, 0.12, 0.38]].forEach(b => {
        ctx.beginPath();
        ctx.ellipse(cx + b[0] * cw, cy + b[1] * cw * 0.28, cw * b[2] * 0.5, cw * 0.07, 0, 0, 6.283);
        ctx.fill();
      });
    });
    ctx.fillStyle = p.far;
    let x = -30, seed = 7;
    while (x < W + 60) {
      seed = (seed * 16807) % 2147483647;
      const bw = 50 + (seed % 90), bh = H * (0.1 + (seed % 40) / 220);
      ctx.fillRect(x, H * 0.8 - bh, bw, bh + H * 0.2);
      x += bw + 10;
    }
    ctx.strokeStyle = p.near; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-20, H * (0.3 + i * 0.055));
      ctx.quadraticCurveTo(W * 0.5, H * (0.42 + i * 0.055), W + 20, H * (0.26 + i * 0.055));
      ctx.stroke();
    }
    [0.16, 0.84].forEach(kx => {
      const pxp = W * kx;
      ctx.fillStyle = p.near;
      ctx.fillRect(pxp - 4, H * 0.24, 8, H * 0.58);
      ctx.fillRect(pxp - 52, H * 0.27, 104, 6);
      ctx.fillRect(pxp - 42, H * 0.335, 84, 6);
    });
    const birdCount = Math.round(14 * s.birds / 100);
    ctx.strokeStyle = 'rgba(10,6,20,.85)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let i = 0; i < birdCount; i++) {
      const bx = ((t * 30 + i * 150) % (W + 200)) - 100;
      const by = H * (0.16 + (i % 5) * 0.05) + Math.sin(t * 1.8 + i * 2.1) * 7;
      const flap = Math.sin(t * 8 + i * 1.9) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 12, by + flap); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 4, bx + 12, by + flap);
      ctx.stroke();
    }
    const roofY = H * 0.82;
    ctx.fillStyle = p.near; ctx.fillRect(0, roofY, W, H - roofY);
    const twX = W * 0.74, twY = roofY;
    ctx.fillRect(twX - 54, twY - H * 0.24, 108, H * 0.15);
    ctx.beginPath();
    ctx.moveTo(twX - 62, twY - H * 0.24); ctx.lineTo(twX, twY - H * 0.32); ctx.lineTo(twX + 62, twY - H * 0.24);
    ctx.closePath(); ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = p.near;
    [[-46, -30], [46, 30], [-46, 30], [46, -30]].forEach(l => {
      ctx.beginPath(); ctx.moveTo(twX + l[0], twY); ctx.lineTo(twX + l[1], twY - H * 0.1); ctx.stroke();
    });
    ctx.fillRect(W * 0.08, roofY - H * 0.07, W * 0.16, H * 0.07);
    ctx.fillRect(W * 0.44, roofY - H * 0.045, W * 0.1, H * 0.045);
    const fenceTop = roofY - H * 0.16;
    ctx.strokeStyle = 'rgba(226,232,240,.4)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let fx = -H; fx < W + H; fx += 22) {
      ctx.moveTo(fx, roofY); ctx.lineTo(fx + H * 0.16, fenceTop);
      ctx.moveTo(fx, fenceTop); ctx.lineTo(fx + H * 0.16, roofY);
    }
    ctx.stroke();
    ctx.strokeStyle = p.near; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, fenceTop); ctx.lineTo(W, fenceTop); ctx.stroke();
    for (let fx = 0; fx <= W; fx += W / 8) ctx.fillRect(fx - 3, fenceTop, 6, roofY - fenceTop);
    const flagX = W * 0.58;
    ctx.fillRect(flagX, roofY - H * 0.3, 5, H * 0.3);
    ctx.fillStyle = p.sky[2];
    ctx.beginPath();
    ctx.moveTo(flagX + 5, roofY - H * 0.3);
    for (let k = 0; k <= 10; k++)
      ctx.lineTo(flagX + 5 + k * 6, roofY - H * 0.3 + Math.sin(t * 5 + k * 0.8) * 4 + k * 0.7);
    ctx.lineTo(flagX + 5, roofY - H * 0.255);
    ctx.closePath(); ctx.fill();
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'birds') s.birds = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'clouds') s.clouds = Math.max(0, Math.min(100, Number(value) || 0));
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'lofi';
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
