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
    { sky: ['#050b18', '#10203d', '#1d3557'], snowGround: '#dbeafe', pine: '#0b2e25', cabin: '#2a1a10', roof: '#f1f5f9', win: '#fde68a', aurora: null },
    { sky: ['#02120d', '#06302a', '#0b3b4a'], snowGround: '#ccfbf1', pine: '#052e22', cabin: '#241610', roof: '#ecfdf5', win: '#fde68a', aurora: ['#34d399', '#22d3ee', '#a78bfa'] },
    { sky: ['#1e1b4b', '#6d28d9', '#f9a8d4'], snowGround: '#fdf2f8', pine: '#2e1065', cabin: '#2a1410', roof: '#fff1f2', win: '#fef3c7', aurora: null }
  ];
  const s = { snow: 65, palette: 0, smoke: true };
  let flakes = [], puffs = [];
  function onResize() {
    flakes = Array.from({ length: 420 }, () => ({
      x: Math.random() * W, y: Math.random() * H, r: 0.9 + Math.random() * 2.9,
      v: 34 + Math.random() * 74, ph: Math.random() * 6.28 }));
    puffs = Array.from({ length: 26 }, () => ({ k: Math.random(), ph: Math.random() * 6.28 }));
  }
  function pine(x, baseY, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - 4, baseY - h * 0.16, 8, h * 0.16);
    for (let i = 0; i < 3; i++) {
      const w = h * (0.52 - i * 0.13), y = baseY - h * (0.12 + i * 0.26);
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y);
      ctx.lineTo(x, y - h * 0.42);
      ctx.lineTo(x + w / 2, y);
      ctx.closePath(); ctx.fill();
    }
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.55, p.sky[1]); g.addColorStop(1, p.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 110; i++) {
      const x = (i * 191.3) % W, y = (i * 83.7) % (H * 0.55);
      ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t * 0.9 + i * 1.4));
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(x, y, 1.7, 1.7);
    }
    ctx.globalAlpha = 1;
    if (p.aurora) p.aurora.forEach((color, band) => {
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, H * (0.1 + band * 0.07));
      for (let x = 0; x <= W; x += 14)
        ctx.lineTo(x, H * (0.1 + band * 0.07) + Math.sin(x * 0.005 + t * 0.5 + band * 1.8) * H * 0.045);
      for (let x = W; x >= 0; x -= 14)
        ctx.lineTo(x, H * (0.24 + band * 0.07) + Math.sin(x * 0.005 + t * 0.5 + band * 1.8) * H * 0.045);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    });
    ctx.save(); ctx.shadowColor = '#f8fafc'; ctx.shadowBlur = 54; ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(W * 0.84 + (px - 0.5) * 14, H * 0.16, Math.min(W, H) * 0.042, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.fillStyle = p.pine;
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 12; i++) pine(W * (0.02 + i * 0.088), H * 0.78, H * (0.2 + (i % 4) * 0.035), p.pine);
    ctx.globalAlpha = 1;
    ctx.fillStyle = p.snowGround;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 10)
      ctx.lineTo(x, H * 0.84 - Math.sin(x * 0.004 + 1.4) * H * 0.028 - Math.sin(x * 0.013) * H * 0.01);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    const cx = W * 0.42, baseY = H * 0.9, cw = Math.min(W * 0.34, H * 0.62), ch = cw * 0.52;
    const flicker = 0.92 + 0.08 * Math.sin(t * 7.7) * Math.sin(t * 3.9);
    const glow = ctx.createRadialGradient(cx, baseY - ch * 0.45, 16, cx, baseY - ch * 0.45, cw * 1.25);
    glow.addColorStop(0, 'rgba(253,224,171,' + (0.4 * flicker).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(253,224,171,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = p.cabin;
    ctx.fillRect(cx - cw / 2, baseY - ch, cw, ch);
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 3;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(cx - cw / 2, baseY - ch + i * ch / 5);
      ctx.lineTo(cx + cw / 2, baseY - ch + i * ch / 5);
      ctx.stroke();
    }
    ctx.fillStyle = p.cabin;
    ctx.beginPath();
    ctx.moveTo(cx - cw * 0.62, baseY - ch);
    ctx.lineTo(cx, baseY - ch * 1.72);
    ctx.lineTo(cx + cw * 0.62, baseY - ch);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = p.roof;
    ctx.beginPath();
    ctx.moveTo(cx - cw * 0.62, baseY - ch);
    ctx.lineTo(cx, baseY - ch * 1.72);
    ctx.lineTo(cx + cw * 0.62, baseY - ch);
    ctx.lineTo(cx + cw * 0.52, baseY - ch);
    ctx.lineTo(cx, baseY - ch * 1.56);
    ctx.lineTo(cx - cw * 0.52, baseY - ch);
    ctx.closePath(); ctx.fill();
    const chimX = cx + cw * 0.3, chimY = baseY - ch * 1.52;
    ctx.fillStyle = '#3f2d20';
    ctx.fillRect(chimX - cw * 0.045, chimY - ch * 0.34, cw * 0.09, ch * 0.4);
    ctx.fillStyle = p.roof;
    ctx.fillRect(chimX - cw * 0.06, chimY - ch * 0.38, cw * 0.12, ch * 0.07);
    if (s.smoke) for (const pf of puffs) {
      pf.k += dt * 0.09; if (pf.k > 1) pf.k = 0;
      const x = chimX + pf.k * W * 0.07 + Math.sin(t * 0.8 + pf.ph + pf.k * 5) * 12;
      const y = chimY - ch * 0.4 - pf.k * H * 0.3;
      ctx.globalAlpha = 0.3 * Math.sin(pf.k * Math.PI);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(x, y, 9 + pf.k * 30, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save(); ctx.shadowColor = p.win; ctx.shadowBlur = 30 * flicker;
    ctx.fillStyle = p.win;
    ctx.fillRect(cx - cw * 0.36, baseY - ch * 0.74, cw * 0.2, ch * 0.4);
    ctx.fillRect(cx + cw * 0.17, baseY - ch * 0.74, cw * 0.2, ch * 0.4);
    ctx.restore();
    ctx.strokeStyle = p.cabin; ctx.lineWidth = 4;
    [cx - cw * 0.26, cx + cw * 0.27].forEach(wx => {
      ctx.beginPath();
      ctx.moveTo(wx, baseY - ch * 0.74); ctx.lineTo(wx, baseY - ch * 0.34);
      ctx.moveTo(wx - cw * 0.1, baseY - ch * 0.54); ctx.lineTo(wx + cw * 0.1, baseY - ch * 0.54);
      ctx.stroke();
    });
    ctx.fillStyle = '#170d06';
    ctx.fillRect(cx - cw * 0.07, baseY - ch * 0.62, cw * 0.14, ch * 0.62);
    ctx.save(); ctx.shadowColor = p.win; ctx.shadowBlur = 18;
    ctx.fillStyle = p.win;
    ctx.beginPath(); ctx.arc(cx + cw * 0.035, baseY - ch * 0.32, 3.4, 0, 6.283); ctx.fill();
    ctx.restore();
    pine(W * 0.13, H * 0.94, H * 0.42, p.pine);
    pine(W * 0.74, H * 0.95, H * 0.5, p.pine);
    pine(W * 0.9, H * 0.93, H * 0.36, p.pine);
    const count = Math.round(flakes.length * s.snow / 100);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < count; i++) {
      const f = flakes[i];
      f.y += f.v * dt;
      f.x += Math.sin(t * 1.3 + f.ph) * dt * 26 + dt * 12;
      if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
      if (f.x > W + 6) f.x = -6;
      ctx.globalAlpha = 0.45 + f.r * 0.17;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'snow') s.snow = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'smoke') s.smoke = !!value;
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
