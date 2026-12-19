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
    { water: ['#075985', '#03263b', '#021826'], ray: '186,230,253', plant: '#15803d', rock: '#134e4a', fish: ['#fb923c', '#f472b6', '#facc15', '#38bdf8', '#a78bfa'] },
    { water: ['#0f766e', '#064e4a', '#032e2b'], ray: '153,246,228', plant: '#16a34a', rock: '#115e59', fish: ['#fde68a', '#fb7185', '#67e8f9', '#fda4af', '#bef264'] },
    { water: ['#1e1b4b', '#131038', '#07051f'], ray: '196,181,253', plant: '#0f766e', rock: '#1e1b4b', fish: ['#c084fc', '#67e8f9', '#f9a8d4', '#93c5fd', '#fde68a'] }
  ];
  const s = { fish: 60, bubbles: 60, palette: 0 };
  let fishes = [], bubbles = [], plants = [];
  function onResize() {
    fishes = Array.from({ length: 26 }, (_, i) => ({
      y: 0.12 + Math.random() * 0.62, x: Math.random(), dir: Math.random() < 0.5 ? 1 : -1,
      v: 0.014 + Math.random() * 0.03, size: 0.6 + Math.random() * 1.15, c: i % 5, ph: Math.random() * 6.28 }));
    bubbles = Array.from({ length: 120 }, () => ({
      x: Math.random(), y: Math.random(), r: 1.4 + Math.random() * 4.4, v: 0.03 + Math.random() * 0.08, ph: Math.random() * 6.28 }));
    plants = Array.from({ length: 22 }, (_, i) => ({
      x: (i + Math.random() * 0.7) / 22, h: 0.16 + Math.random() * 0.34, ph: Math.random() * 6.28, w: 5 + Math.random() * 8 }));
  }
  function drawFish(x, y, size, dir, color, ph) {
    const u = Math.min(W, H) * 0.028 * size;
    const wag = Math.sin(t * 6 + ph) * 0.32;
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 1.6 + ph) * 6);
    ctx.scale(dir, 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(u * 1.5, 0);
    ctx.quadraticCurveTo(u * 0.5, -u * 0.85, -u * 0.9, -u * 0.3);
    ctx.quadraticCurveTo(-u * 1.15, 0, -u * 0.9, u * 0.3);
    ctx.quadraticCurveTo(u * 0.5, u * 0.85, u * 1.5, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-u * 0.85, 0);
    ctx.lineTo(-u * 1.75, -u * (0.72 + wag * 0.3));
    ctx.lineTo(-u * 1.55, 0);
    ctx.lineTo(-u * 1.75, u * (0.72 - wag * 0.3));
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(u * 0.1, -u * 0.55);
    ctx.quadraticCurveTo(-u * 0.25, -u * 1.15, -u * 0.7, -u * 0.5);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.arc(u * 0.95, -u * 0.16, u * 0.17, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(u * 1.0, -u * 0.16, u * 0.09, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.water[0]); g.addColorStop(0.55, p.water[1]); g.addColorStop(1, p.water[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) {
      const rx = W * (0.12 + i * 0.19) + Math.sin(t * 0.4 + i * 2) * 26;
      const grad = ctx.createLinearGradient(rx, 0, rx + W * 0.08, H);
      grad.addColorStop(0, 'rgba(' + p.ray + ',.17)');
      grad.addColorStop(1, 'rgba(' + p.ray + ',0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(rx, 0); ctx.lineTo(rx + W * 0.05, 0);
      ctx.lineTo(rx + W * 0.16, H); ctx.lineTo(rx + W * 0.04, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = p.rock;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 10)
      ctx.lineTo(x, H * 0.94 - Math.sin(x * 0.008 + 2) * H * 0.02 - Math.sin(x * 0.03) * H * 0.008);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    for (const pl of plants) {
      const bx = pl.x * W, bh = pl.h * H;
      ctx.strokeStyle = p.plant; ctx.lineWidth = pl.w; ctx.lineCap = 'round';
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(bx, H * 0.97);
      for (let k = 1; k <= 8; k++) {
        const yy = H * 0.97 - bh * k / 8;
        const xx = bx + Math.sin(t * 1.15 + pl.ph + k * 0.62) * 13 * k / 8;
        ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const fishCount = Math.round(fishes.length * s.fish / 100);
    for (let i = 0; i < fishCount; i++) {
      const f = fishes[i];
      f.x += f.dir * f.v * dt;
      if (f.x > 1.18) { f.x = -0.18; f.y = 0.12 + Math.random() * 0.62; }
      if (f.x < -0.18) { f.x = 1.18; f.y = 0.12 + Math.random() * 0.62; }
      drawFish(f.x * W, f.y * H, f.size, f.dir, p.fish[f.c], f.ph);
    }
    const bubbleCount = Math.round(bubbles.length * s.bubbles / 100);
    for (let i = 0; i < bubbleCount; i++) {
      const b = bubbles[i];
      b.y -= dt * b.v;
      if (b.y < -0.03) { b.y = 1.03; b.x = Math.random(); }
      const x = b.x * W + Math.sin(t * 2.4 + b.ph) * 7;
      const y = b.y * H;
      ctx.strokeStyle = 'rgba(224,242,254,.75)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(x, y, b.r, 0, 6.283); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.beginPath(); ctx.arc(x - b.r * 0.35, y - b.r * 0.35, b.r * 0.24, 0, 6.283); ctx.fill();
    }
    ctx.fillStyle = 'rgba(186,230,253,.16)';
    ctx.fillRect(0, 0, W, 5);
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'fish') s.fish = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'bubbles') s.bubbles = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'bubbles';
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
