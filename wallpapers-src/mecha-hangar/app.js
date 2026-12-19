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
    { bg: ['#05080f', '#0d1526'], steel: '#1e293b', steelDark: '#0f172a', accent: '#f59e0b', eye: '#fde68a', core: '#38bdf8' },
    { bg: ['#12040a', '#260a14'], steel: '#33141f', steelDark: '#1c0a10', accent: '#ef4444', eye: '#fecaca', core: '#fb7185' },
    { bg: ['#02141a', '#062a33'], steel: '#12333d', steelDark: '#081c22', accent: '#22d3ee', eye: '#cffafe', core: '#2dd4bf' }
  ];
  const s = { palette: 0, steam: 60, lights: true };
  let puffs = [];
  function onResize() {
    puffs = Array.from({ length: 60 }, () => ({
      side: Math.random() < 0.5 ? 0.14 : 0.86, y: Math.random(), r: 12 + Math.random() * 30, ph: Math.random() * 6.28 }));
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.bg[0]); g.addColorStop(1, p.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(148,163,184,.14)'; ctx.lineWidth = 2;
    for (let x = 0; x <= W; x += W / 10) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += H / 6) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    const cx = W / 2 + (px - 0.5) * 14, u = Math.min(W, H) / 100;
    const breathe = Math.sin(t * 0.8) * u * 0.35;
    ctx.fillStyle = 'rgba(2,6,23,.85)';
    ctx.beginPath(); ctx.ellipse(cx, H * 0.94, u * 30, u * 3.2, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = p.steelDark;
    ctx.fillRect(cx - u * 13, H * 0.62, u * 9, H * 0.3);
    ctx.fillRect(cx + u * 4, H * 0.62, u * 9, H * 0.3);
    ctx.fillStyle = p.steel;
    ctx.fillRect(cx - u * 14.5, H * 0.9, u * 12, u * 4);
    ctx.fillRect(cx + u * 2.5, H * 0.9, u * 12, u * 4);
    ctx.fillRect(cx - u * 30, H * 0.3 + breathe, u * 11, H * 0.34);
    ctx.fillRect(cx + u * 19, H * 0.3 + breathe, u * 11, H * 0.34);
    ctx.fillStyle = p.accent;
    ctx.fillRect(cx - u * 30, H * 0.3 + breathe, u * 11, u * 2.4);
    ctx.fillRect(cx + u * 19, H * 0.3 + breathe, u * 11, u * 2.4);
    ctx.fillStyle = p.steel;
    ctx.beginPath();
    ctx.moveTo(cx - u * 17, H * 0.62);
    ctx.lineTo(cx - u * 20, H * 0.3 + breathe);
    ctx.lineTo(cx - u * 8, H * 0.22 + breathe);
    ctx.lineTo(cx + u * 8, H * 0.22 + breathe);
    ctx.lineTo(cx + u * 20, H * 0.3 + breathe);
    ctx.lineTo(cx + u * 17, H * 0.62);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = p.steelDark;
    ctx.beginPath();
    ctx.moveTo(cx - u * 12, H * 0.56);
    ctx.lineTo(cx - u * 14, H * 0.34 + breathe);
    ctx.lineTo(cx + u * 14, H * 0.34 + breathe);
    ctx.lineTo(cx + u * 12, H * 0.56);
    ctx.closePath(); ctx.fill();
    const corePulse = 0.72 + 0.28 * Math.sin(t * 2.1);
    ctx.save(); ctx.shadowColor = p.core; ctx.shadowBlur = 42 * corePulse;
    ctx.fillStyle = p.core;
    ctx.beginPath(); ctx.arc(cx, H * 0.44 + breathe, u * 4.4, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = p.accent; ctx.lineWidth = u * 0.7;
    ctx.beginPath(); ctx.arc(cx, H * 0.44 + breathe, u * 6.4, t * 0.6, t * 0.6 + 4.2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, H * 0.44 + breathe, u * 6.4, t * 0.6 + 3.6, t * 0.6 + 5.6); ctx.stroke();
    const headY = H * 0.13 + breathe;
    ctx.fillStyle = p.steel;
    ctx.beginPath();
    ctx.moveTo(cx - u * 6, headY + u * 8);
    ctx.lineTo(cx - u * 5, headY);
    ctx.lineTo(cx + u * 5, headY);
    ctx.lineTo(cx + u * 6, headY + u * 8);
    ctx.lineTo(cx + u * 3, headY + u * 11);
    ctx.lineTo(cx - u * 3, headY + u * 11);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = p.accent; ctx.lineWidth = u * 0.9; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - u * 4.6, headY + u * 1.6);
    ctx.lineTo(cx - u * 10, headY - u * 4.6);
    ctx.moveTo(cx + u * 4.6, headY + u * 1.6);
    ctx.lineTo(cx + u * 10, headY - u * 4.6);
    ctx.stroke();
    ctx.save(); ctx.shadowColor = p.eye; ctx.shadowBlur = 20;
    ctx.fillStyle = p.eye;
    const blink = (t % 4.7) > 4.55 ? 0.12 : 1;
    ctx.fillRect(cx - u * 3.6, headY + u * 4.6, u * 2.5, u * 0.85 * blink);
    ctx.fillRect(cx + u * 1.1, headY + u * 4.6, u * 2.5, u * 0.85 * blink);
    ctx.restore();
    ctx.fillStyle = p.accent;
    ctx.fillRect(cx - u * 20, H * 0.58, u * 40, u * 1.1);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? '#0f172a' : p.accent;
      ctx.save();
      ctx.translate(cx - u * 20 + i * u * 3.4, H * 0.925);
      ctx.transform(1, 0, -0.6, 1, 0, 0);
      ctx.fillRect(0, 0, u * 1.7, u * 2.2);
      ctx.restore();
    }
    if (s.lights) {
      [0.1, 0.3, 0.7, 0.9].forEach((kx, i) => {
        const lx = W * kx, ly = H * 0.07;
        const on = Math.sin(t * 2.4 + i * 1.9) > -0.2;
        ctx.save();
        ctx.shadowColor = p.accent; ctx.shadowBlur = on ? 34 : 0;
        ctx.fillStyle = on ? p.accent : 'rgba(100,116,139,.5)';
        ctx.beginPath(); ctx.arc(lx, ly, 7, 0, 6.283); ctx.fill();
        ctx.restore();
        if (on) {
          const beam = ctx.createLinearGradient(lx, ly, lx, H * 0.9);
          beam.addColorStop(0, 'rgba(251,191,36,.13)');
          beam.addColorStop(1, 'rgba(251,191,36,0)');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(lx - 6, ly); ctx.lineTo(lx + 6, ly);
          ctx.lineTo(lx + W * 0.07, H * 0.92); ctx.lineTo(lx - W * 0.07, H * 0.92);
          ctx.closePath(); ctx.fill();
        }
      });
    }
    const count = Math.round(puffs.length * s.steam / 100);
    for (let i = 0; i < count; i++) {
      const pf = puffs[i];
      pf.y -= dt * 0.09; if (pf.y < -0.1) pf.y = 1.02;
      const x = pf.side * W + Math.sin(t * 0.9 + pf.ph) * 16;
      const y = pf.y * H;
      ctx.globalAlpha = 0.1 * Math.sin(Math.min(1, Math.max(0, pf.y)) * Math.PI);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(x, y, pf.r * (1.15 - pf.y * 0.5), 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'steam') s.steam = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'lights') s.lights = !!value;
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
