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
    { sky: ['#12002e', '#3b0a54', '#8a1c6e'], sun: ['#ffd319', '#ff2975'], grid: '#ff2975', line: '#00e5ff', star: '#ffe6f7' },
    { sky: ['#05001a', '#1b0650', '#3d0a8a'], sun: ['#c86bff', '#5c2bff'], grid: '#7b2bff', line: '#2be4ff', star: '#e2d9ff' },
    { sky: ['#1a0500', '#4d0f02', '#8a2a0a'], sun: ['#fff3b0', '#ff6d00'], grid: '#ff9100', line: '#ffd319', star: '#fff1d6' }
  ];
  const s = { speed: 1, glow: 70, palette: 0, showStars: true };
  let stars = [];
  function onResize() {
    stars = Array.from({ length: Math.round(W * H / 9000) }, () => ({
      x: Math.random(), y: Math.random() * 0.55, r: Math.random() * 1.4 + 0.3, tw: Math.random() * 6.28 }));
  }
  function draw() {
    const p = palettes[s.palette] || palettes[0];
    const horizon = H * 0.62, cx = W / 2 + (px - 0.5) * 30;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, p.sky[0]); sky.addColorStop(0.6, p.sky[1]); sky.addColorStop(1, p.sky[2]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, horizon);
    if (s.showStars) for (const st of stars) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + st.tw));
      ctx.fillStyle = p.star;
      ctx.beginPath(); ctx.arc(st.x * W + (px - 0.5) * 14, st.y * H, st.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const sunR = Math.min(W, H) * 0.21, sunY = horizon - sunR * 0.25;
    const sun = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sun.addColorStop(0, p.sun[0]); sun.addColorStop(1, p.sun[1]);
    ctx.save();
    ctx.shadowColor = p.sun[1]; ctx.shadowBlur = s.glow * 0.9;
    ctx.fillStyle = sun;
    ctx.beginPath(); ctx.arc(cx, sunY, sunR, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.fillStyle = p.sky[2];
    for (let i = 0; i < 5; i++) {
      const y = sunY + sunR * (0.08 + i * 0.17);
      ctx.globalAlpha = 0.85;
      ctx.fillRect(cx - sunR - 4, y, sunR * 2 + 8, 2 + i * 2.2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#05010f'; ctx.fillRect(0, horizon, W, H - horizon);
    ctx.save();
    ctx.shadowColor = p.grid; ctx.shadowBlur = s.glow * 0.35;
    ctx.strokeStyle = p.grid; ctx.lineWidth = 1.4;
    for (let i = -24; i <= 24; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * W * 0.012, horizon);
      ctx.lineTo(cx + i * W * 0.11, H);
      ctx.stroke();
    }
    const rows = 14, phase = (t * 0.55 * s.speed) % 1;
    for (let i = 0; i < rows; i++) {
      const k = (i + phase) / rows, y = horizon + Math.pow(k, 2.4) * (H - horizon);
      ctx.globalAlpha = 0.25 + k * 0.75;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.fillStyle = p.line; ctx.fillRect(0, horizon - 1, W, 2);
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'speed') s.speed = Math.max(0, Number(value) || 0);
    else if (name === 'glow') s.glow = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'showStars') s.showStars = !!value;
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'synthwave';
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
