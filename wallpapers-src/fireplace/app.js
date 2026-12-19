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
    { wall: ['#1c0f08', '#120806'], stone: '#3f2d20', stoneDark: '#2a1d13', flames: ['#fff7ed', '#fde68a', '#fb923c', '#ea580c'], glow: '251,146,60' },
    { wall: ['#050b16', '#030712'], stone: '#1e293b', stoneDark: '#111827', flames: ['#f0f9ff', '#bae6fd', '#38bdf8', '#2563eb'], glow: '56,189,248' },
    { wall: ['#14061f', '#0a0312'], stone: '#2e1065', stoneDark: '#1c0a3d', flames: ['#fdf4ff', '#f0abfc', '#c084fc', '#7c3aed'], glow: '192,132,252' }
  ];
  const s = { flame: 60, embers: 60, palette: 0 };
  let embers = [];
  function onResize() {
    embers = Array.from({ length: 110 }, () => ({
      x: (Math.random() - 0.5), y: Math.random(), v: 0.1 + Math.random() * 0.24, ph: Math.random() * 6.28 }));
  }
  function flame(cx, baseY, w, h, color, phase, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, baseY);
    for (let i = 0; i <= 12; i++) {
      const k = i / 12;
      const sway = Math.sin(t * 6.2 + phase + k * 4.4) * w * 0.16 * k;
      const width = w / 2 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * (1 - k * 0.55);
      ctx.lineTo(cx - width + sway, baseY - h * k);
    }
    for (let i = 12; i >= 0; i--) {
      const k = i / 12;
      const sway = Math.sin(t * 6.2 + phase + k * 4.4) * w * 0.16 * k;
      const width = w / 2 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * (1 - k * 0.55);
      ctx.lineTo(cx + width + sway, baseY - h * k);
    }
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.wall[0]); g.addColorStop(1, p.wall[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const cx = W / 2, floorY = H * 0.94;
    const fw = Math.min(W * 0.52, H * 0.95), fh = H * 0.68;
    const flicker = 0.9 + 0.1 * Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1.7);
    const glow = ctx.createRadialGradient(cx, floorY - fh * 0.34, 30, cx, floorY - fh * 0.34, Math.max(W, H) * 0.72);
    glow.addColorStop(0, 'rgba(' + p.glow + ',' + (0.34 * flicker).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(' + p.glow + ',0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = p.stone;
    ctx.fillRect(cx - fw / 2, floorY - fh, fw, fh);
    ctx.fillStyle = p.stoneDark;
    const rows = 7, cols = 5;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const bw = fw / cols, bh = fh / rows;
      const off = r % 2 ? bw / 2 : 0;
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = p.stoneDark; ctx.lineWidth = 3;
      ctx.strokeRect(cx - fw / 2 + c * bw + off - bw / 2, floorY - fh + r * bh, bw, bh);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#1c0f08';
    ctx.fillRect(cx - fw / 2 - 26, floorY - fh - 20, fw + 52, 24);
    const ow = fw * 0.56, oh = fh * 0.62, oy = floorY - oh;
    ctx.fillStyle = '#0a0402';
    ctx.beginPath();
    ctx.moveTo(cx - ow / 2, floorY);
    ctx.lineTo(cx - ow / 2, oy + oh * 0.24);
    ctx.quadraticCurveTo(cx, oy - oh * 0.16, cx + ow / 2, oy + oh * 0.24);
    ctx.lineTo(cx + ow / 2, floorY);
    ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - ow / 2, floorY);
    ctx.lineTo(cx - ow / 2, oy + oh * 0.24);
    ctx.quadraticCurveTo(cx, oy - oh * 0.16, cx + ow / 2, oy + oh * 0.24);
    ctx.lineTo(cx + ow / 2, floorY);
    ctx.closePath(); ctx.clip();
    const innerGlow = ctx.createRadialGradient(cx, floorY - oh * 0.2, 10, cx, floorY - oh * 0.2, ow * 0.75);
    innerGlow.addColorStop(0, 'rgba(' + p.glow + ',.55)');
    innerGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = innerGlow; ctx.fillRect(cx - ow / 2, oy - oh * 0.2, ow, oh * 1.2);
    const flameH = oh * (0.42 + s.flame / 100 * 0.5) * flicker;
    flame(cx, floorY - oh * 0.06, ow * 0.62, flameH, p.flames[3], 0, 0.95);
    flame(cx - ow * 0.13, floorY - oh * 0.06, ow * 0.42, flameH * 0.82, p.flames[2], 2.1, 0.95);
    flame(cx + ow * 0.14, floorY - oh * 0.06, ow * 0.4, flameH * 0.76, p.flames[2], 4.2, 0.95);
    flame(cx, floorY - oh * 0.06, ow * 0.34, flameH * 0.62, p.flames[1], 1.2, 0.97);
    flame(cx, floorY - oh * 0.06, ow * 0.17, flameH * 0.4, p.flames[0], 3.4, 0.98);
    ctx.fillStyle = '#2a1608';
    [[-0.2, -0.1, 0.16], [0.02, -0.16, -0.13], [-0.08, -0.2, 0.05]].forEach(log => {
      ctx.save();
      ctx.translate(cx + ow * log[0], floorY + oh * log[1] * 0.4);
      ctx.rotate(log[2]);
      ctx.beginPath(); ctx.roundRect(-ow * 0.24, -oh * 0.035, ow * 0.48, oh * 0.07, oh * 0.035); ctx.fill();
      ctx.restore();
    });
    ctx.fillStyle = p.flames[2];
    for (let i = 0; i < 16; i++) {
      const ex = cx + Math.sin(i * 47.3) * ow * 0.3;
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.6 + i * 1.8));
      ctx.beginPath(); ctx.arc(ex, floorY - 6 - (i % 4) * 5, 3.4, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const count = Math.round(embers.length * s.embers / 100);
    for (let i = 0; i < count; i++) {
      const e = embers[i];
      e.y -= dt * e.v;
      if (e.y < 0) { e.y = 1; e.x = (Math.random() - 0.5); }
      const ex = cx + e.x * ow * 0.7 + Math.sin(t * 2.2 + e.ph) * 13;
      const ey = floorY - oh * 0.1 - e.y * oh * 0.95;
      ctx.globalAlpha = (1 - e.y) * 0.95;
      ctx.fillStyle = p.flames[1];
      ctx.beginPath(); ctx.arc(ex, ey, 2.1, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(0, floorY, W, H - floorY);
    const floorGlow = ctx.createRadialGradient(cx, floorY, 10, cx, floorY, fw * 0.95);
    floorGlow.addColorStop(0, 'rgba(' + p.glow + ',' + (0.3 * flicker).toFixed(3) + ')');
    floorGlow.addColorStop(1, 'rgba(' + p.glow + ',0)');
    ctx.fillStyle = floorGlow;
    ctx.beginPath(); ctx.ellipse(cx, floorY + (H - floorY) * 0.4, fw * 0.95, (H - floorY) * 1.1, 0, 0, 6.283); ctx.fill();
    [-1, 1].forEach(side => {
      const lx = cx + side * (fw / 2 + W * 0.09);
      ctx.fillStyle = p.stoneDark;
      ctx.fillRect(lx - 4, floorY - H * 0.3, 8, H * 0.3);
      ctx.save(); ctx.shadowColor = p.flames[1]; ctx.shadowBlur = 26 * flicker;
      ctx.fillStyle = p.flames[1];
      ctx.beginPath(); ctx.arc(lx, floorY - H * 0.32, 9, 0, 6.283); ctx.fill();
      ctx.restore();
    });
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'flame') s.flame = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'embers') s.embers = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'fire';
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
