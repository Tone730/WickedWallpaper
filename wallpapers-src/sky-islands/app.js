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
    { sky: ['#38bdf8', '#7dd3fc', '#e0f2fe'], sun: '#fff7ed', grass: '#22c55e', rock: '#78716c', rockDark: '#57534e', tree: '#15803d', cloud: '255,255,255' },
    { sky: ['#7c2d12', '#f97316', '#fde68a'], sun: '#fffbeb', grass: '#65a30d', rock: '#92400e', rockDark: '#78350f', tree: '#3f6212', cloud: '255,237,213' },
    { sky: ['#1e1b4b', '#6d28d9', '#f9a8d4'], sun: '#fdf4ff', grass: '#16a34a', rock: '#4c1d95', rockDark: '#2e1065', tree: '#14532d', cloud: '237,233,254' }
  ];
  const s = { drift: 50, clouds: 60, palette: 0, parallax: true };
  let islands = [], clouds = [];
  function onResize() {
    islands = [
      { x: 0.24, y: 0.42, w: 0.3, d: 1, ph: 0 }, { x: 0.68, y: 0.3, w: 0.22, d: 0.7, ph: 2 },
      { x: 0.52, y: 0.58, w: 0.36, d: 1.25, ph: 4 }, { x: 0.88, y: 0.55, w: 0.16, d: 0.55, ph: 1 },
      { x: 0.08, y: 0.68, w: 0.18, d: 0.8, ph: 3 }];
    clouds = Array.from({ length: 26 }, () => ({
      x: Math.random(), y: Math.random(), w: 0.12 + Math.random() * 0.3,
      v: 0.004 + Math.random() * 0.012, layer: Math.random() }));
  }
  function island(cx, cy, w, p, seed) {
    const h = w * 0.16;
    ctx.fillStyle = p.rock;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy);
    ctx.lineTo(cx + w / 2, cy);
    ctx.lineTo(cx + w * 0.18, cy + h * 2.6);
    ctx.lineTo(cx - w * 0.05, cy + h * 3.4);
    ctx.lineTo(cx - w * 0.3, cy + h * 1.7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = p.rockDark;
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(cx + w / 2, cy);
    ctx.lineTo(cx + w * 0.18, cy + h * 2.6); ctx.lineTo(cx - w * 0.05, cy + h * 3.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = p.grass;
    ctx.beginPath(); ctx.ellipse(cx, cy, w / 2, h, 0, 0, 6.283); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const tx = cx - w * 0.36 + (i * 0.17 + (seed % 3) * 0.03) * w;
      const th = h * (1.1 + ((i * 37 + seed) % 40) / 40);
      ctx.fillStyle = '#44403c'; ctx.fillRect(tx - 2, cy - th * 0.5, 4, th * 0.5);
      ctx.fillStyle = p.tree;
      ctx.beginPath(); ctx.arc(tx, cy - th * 0.72, th * 0.42, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(tx - th * 0.3, cy - th * 0.5, th * 0.3, 0, 6.283); ctx.fill();
    }
    const fallX = cx + w * 0.3;
    const grad = ctx.createLinearGradient(0, cy, 0, cy + h * 5.2);
    grad.addColorStop(0, 'rgba(186,230,253,.85)');
    grad.addColorStop(1, 'rgba(186,230,253,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(fallX - 3, cy + 2, 6, h * 5.2);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 7; i++) {
      const fy = cy + ((t * 90 + i * 47) % (h * 5));
      ctx.globalAlpha = 0.75 * (1 - (fy - cy) / (h * 5.2));
      ctx.fillRect(fallX - 1.5, fy, 3, 12);
    }
    ctx.globalAlpha = 1;
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = s.parallax ? px - 0.5 : 0;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.55, p.sky[1]); g.addColorStop(1, p.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.shadowColor = p.sun; ctx.shadowBlur = 90; ctx.fillStyle = p.sun;
    ctx.beginPath(); ctx.arc(W * 0.8 + par * 14, H * 0.17, Math.min(W, H) * 0.055, 0, 6.283); ctx.fill();
    ctx.restore();
    const cloudCount = Math.round(clouds.length * s.clouds / 100);
    const drawCloud = c => {
      const cx = c.x * W + par * (8 + c.layer * 30), cy = c.y * H, cw = c.w * W;
      ctx.fillStyle = 'rgba(' + p.cloud + ',' + (0.35 + c.layer * 0.45) + ')';
      [[0, 0, 0.5], [-0.34, 0.12, 0.34], [0.36, 0.1, 0.38], [0.04, -0.18, 0.36]].forEach(b => {
        ctx.beginPath();
        ctx.ellipse(cx + b[0] * cw, cy + b[1] * cw * 0.3, cw * b[2] * 0.5, cw * 0.085, 0, 0, 6.283);
        ctx.fill();
      });
    };
    clouds.forEach((c, i) => {
      c.x += c.v * dt * (0.3 + s.drift / 50);
      if (c.x > 1.4) c.x = -0.4;
      if (i < cloudCount && c.layer < 0.55) drawCloud(c);
    });
    islands.forEach((isl, i) => {
      const bob = Math.sin(t * 0.45 + isl.ph) * 9 * isl.d;
      island(isl.x * W + par * 44 * isl.d, isl.y * H + bob, isl.w * W * isl.d, p, i * 13 + 7);
    });
    clouds.forEach((c, i) => { if (i < cloudCount && c.layer >= 0.55) drawCloud(c); });
    ctx.strokeStyle = 'rgba(15,23,42,.65)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const bx = ((t * 22 + i * 190) % (W + 160)) - 80;
      const by = H * (0.14 + (i % 3) * 0.07) + Math.sin(t * 2 + i) * 5;
      const flap = Math.sin(t * 7 + i * 1.7) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 4, bx + 11, by + flap);
      ctx.stroke();
    }
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'drift') s.drift = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'clouds') s.clouds = Math.max(0, Math.min(100, Number(value) || 0));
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
