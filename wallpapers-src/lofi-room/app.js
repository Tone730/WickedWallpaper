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
    { wall: ['#241a33', '#171126'], sky: ['#0b1030', '#1e2a5a'], lamp: '#fbbf24', desk: '#2a1a12', accent: '#f472b6', cat: '#0f0a1a' },
    { wall: ['#331a2b', '#20101d'], sky: ['#2a1030', '#5b2144'], lamp: '#fb923c', desk: '#2a1410', accent: '#fb7185', cat: '#170a12' },
    { wall: ['#12302b', '#0b201d'], sky: ['#0a2e3a', '#14532d'], lamp: '#fde68a', desk: '#1c2416', accent: '#34d399', cat: '#071613' }
  ];
  const s = { rain: 60, warmth: 70, palette: 0, cat: true };
  let drops = [];
  function onResize() {
    drops = Array.from({ length: 130 }, () => ({
      x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.1, r: 1 + Math.random() * 2.2 }));
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.wall[0]); g.addColorStop(1, p.wall[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const wx = W * 0.09, wy = H * 0.1, ww = W * 0.46, wh = H * 0.62;
    const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
    sky.addColorStop(0, p.sky[0]); sky.addColorStop(1, p.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(wx, wy, ww, wh);
    for (let i = 0; i < 46; i++) {
      const bx = wx + ((i * 67.3) % ww), bh = wh * (0.18 + ((i * 37) % 40) / 100);
      ctx.fillStyle = 'rgba(2,6,23,.75)';
      ctx.fillRect(bx, wy + wh - bh, 22, bh);
      if (i % 3 === 0) { ctx.fillStyle = 'rgba(253,224,171,.85)'; ctx.fillRect(bx + 6, wy + wh - bh + 12, 5, 6); }
    }
    ctx.save(); ctx.shadowColor = '#e0e7ff'; ctx.shadowBlur = 36; ctx.fillStyle = '#eef2ff';
    ctx.beginPath(); ctx.arc(wx + ww * 0.8, wy + wh * 0.18, Math.min(W, H) * 0.032, 0, 6.283); ctx.fill();
    ctx.restore();
    const count = Math.round(drops.length * s.rain / 100);
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d.y += d.v * dt; if (d.y > 1) { d.y = 0; d.x = Math.random(); }
      const dx = wx + d.x * ww, dy = wy + d.y * wh;
      ctx.strokeStyle = 'rgba(186,230,253,.55)'; ctx.lineWidth = d.r * 0.7;
      ctx.beginPath(); ctx.moveTo(dx, dy - 12); ctx.lineTo(dx, dy); ctx.stroke();
      ctx.fillStyle = 'rgba(224,242,254,.8)';
      ctx.beginPath(); ctx.arc(dx, dy, d.r, 0, 6.283); ctx.fill();
    }
    ctx.strokeStyle = '#0a0614'; ctx.lineWidth = Math.max(8, W * 0.008);
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
    ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2);
    ctx.stroke();
    ctx.fillStyle = p.desk; ctx.fillRect(0, H * 0.8, W, H * 0.2);
    ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(0, H * 0.8, W, 3);
    const lampX = W * 0.78, lampBase = H * 0.8, lampTop = H * 0.42;
    const flicker = 0.94 + 0.06 * Math.sin(t * 7.3) * Math.sin(t * 3.1);
    const glow = ctx.createRadialGradient(lampX, lampTop + H * 0.05, 8, lampX, lampTop + H * 0.05, Math.min(W, H) * 0.52);
    glow.addColorStop(0, 'rgba(251,191,36,' + (0.34 * s.warmth / 100 * flicker).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#0a0614'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lampX, lampBase); ctx.lineTo(lampX, lampTop + H * 0.09); ctx.stroke();
    ctx.fillStyle = '#0a0614';
    ctx.beginPath(); ctx.ellipse(lampX, lampBase, 42, 8, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = p.lamp;
    ctx.beginPath();
    ctx.moveTo(lampX - 52, lampTop + H * 0.09);
    ctx.lineTo(lampX - 30, lampTop);
    ctx.lineTo(lampX + 30, lampTop);
    ctx.lineTo(lampX + 52, lampTop + H * 0.09);
    ctx.closePath(); ctx.fill();
    ctx.save(); ctx.shadowColor = p.lamp; ctx.shadowBlur = 44 * flicker;
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath(); ctx.arc(lampX, lampTop + H * 0.085, 13, 0, 6.283); ctx.fill(); ctx.restore();
    const mugX = W * 0.63, mugY = H * 0.8;
    ctx.fillStyle = p.accent;
    ctx.beginPath(); ctx.roundRect(mugX - 24, mugY - 38, 48, 38, 7); ctx.fill();
    ctx.strokeStyle = p.accent; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(mugX + 31, mugY - 19, 13, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      for (let k = 0; k <= 20; k++) {
        const yy = mugY - 46 - k * 3.4;
        const xx = mugX + i * 12 + Math.sin(t * 2.2 + k * 0.55 + i * 2) * 5;
        if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    if (s.cat) {
      const cx = W * 0.4, cy = H * 0.8, breathe = Math.sin(t * 1.5) * 2.2;
      ctx.fillStyle = p.cat;
      ctx.beginPath(); ctx.ellipse(cx, cy - 20 + breathe * 0.3, 74, 30 + breathe, 0, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 62, cy - 34 + breathe * 0.3, 27, 0, 6.283); ctx.fill();
      [[-1, 0], [1, 0]].forEach(e => {
        ctx.beginPath();
        ctx.moveTo(cx + 62 + e[0] * 20, cy - 52 + breathe * 0.3);
        ctx.lineTo(cx + 62 + e[0] * 10, cy - 76 + breathe * 0.3);
        ctx.lineTo(cx + 62 + e[0] * 2, cy - 54 + breathe * 0.3);
        ctx.closePath(); ctx.fill();
      });
      ctx.strokeStyle = p.cat; ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(cx - 70, cy - 12);
      ctx.quadraticCurveTo(cx - 112, cy - 8 + Math.sin(t * 1.1) * 7, cx - 104, cy - 38 + Math.sin(t * 1.1 + 1) * 9);
      ctx.stroke();
      ctx.fillStyle = 'rgba(226,232,240,.75)';
      ctx.font = '600 15px "Segoe UI", sans-serif';
      const zz = (t * 0.35) % 1;
      ctx.globalAlpha = 1 - zz;
      ctx.fillText('z', cx + 92 + zz * 16, cy - 66 - zz * 34);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = 'rgba(10,6,20,.9)';
    ctx.fillRect(W * 0.6, H * 0.14, W * 0.3, H * 0.2);
    ctx.strokeStyle = p.accent; ctx.lineWidth = 3;
    ctx.strokeRect(W * 0.6, H * 0.14, W * 0.3, H * 0.2);
    const px0 = W * 0.6, py0 = H * 0.14, pw = W * 0.3, ph = H * 0.2;
    const pg = ctx.createLinearGradient(0, py0, 0, py0 + ph);
    pg.addColorStop(0, p.sky[1]); pg.addColorStop(1, p.accent);
    ctx.fillStyle = pg; ctx.fillRect(px0 + 6, py0 + 6, pw - 12, ph - 12);
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath(); ctx.arc(px0 + pw * 0.68, py0 + ph * 0.42, ph * 0.17, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(2,6,23,.8)';
    ctx.beginPath(); ctx.moveTo(px0 + 6, py0 + ph - 6);
    for (let x = 0; x <= pw - 12; x += 8)
      ctx.lineTo(px0 + 6 + x, py0 + ph * 0.78 - Math.sin(x * 0.05) * ph * 0.09);
    ctx.lineTo(px0 + pw - 6, py0 + ph - 6); ctx.closePath(); ctx.fill();
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'rain') s.rain = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'warmth') s.warmth = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'cat') s.cat = !!value;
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
