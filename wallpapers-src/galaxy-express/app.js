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
    { sky: ['#01030f', '#0b1035', '#1e1b4b'], band: '196,181,253', far: '#131a45', near: '#05081f', train: '#0b1026', win: '#fde68a', accent: '#a78bfa' },
    { sky: ['#010d12', '#04303a', '#064e4a'], band: '153,246,228', far: '#07332f', near: '#02181a', train: '#04201d', win: '#fef3c7', accent: '#2dd4bf' },
    { sky: ['#12041c', '#3b0a3d', '#5b1030'], band: '249,168,212', far: '#2e0a33', near: '#12041c', train: '#1c0624', win: '#fde68a', accent: '#f472b6' }
  ];
  const s = { stars: 70, trainSpeed: 50, palette: 0, shootingStars: true };
  let stars = [], meteors = [], trainX = 0.15, nextMeteor = 2;
  function onResize() {
    stars = Array.from({ length: 700 }, () => {
      const along = Math.random(), off = (Math.random() + Math.random() - 1) * 0.16;
      return { x: along, y: 0.08 + along * 0.42 + off, r: Math.random() * 1.5 + 0.3, tw: Math.random() * 6.28, band: Math.abs(off) < 0.09 };
    });
  }
  function ridge(baseY, amp, seed, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8)
      ctx.lineTo(x, baseY - Math.sin(x * 0.003 + seed) * amp - Math.sin(x * 0.013 + seed * 3) * amp * 0.3);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.55, p.sky[1]); g.addColorStop(1, p.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H * 0.3); ctx.rotate(0.42);
    const band = ctx.createLinearGradient(0, -H * 0.16, 0, H * 0.16);
    band.addColorStop(0, 'rgba(' + p.band + ',0)');
    band.addColorStop(0.5, 'rgba(' + p.band + ',.20)');
    band.addColorStop(1, 'rgba(' + p.band + ',0)');
    ctx.fillStyle = band; ctx.fillRect(-W, -H * 0.16, W * 2, H * 0.32);
    ctx.restore();
    const count = Math.round(stars.length * s.stars / 100);
    for (let i = 0; i < count; i++) {
      const st = stars[i];
      ctx.globalAlpha = (st.band ? 0.95 : 0.6) * (0.45 + 0.55 * Math.abs(Math.sin(t * 0.9 + st.tw)));
      ctx.fillStyle = st.band ? '#ffffff' : '#c7d2fe';
      ctx.beginPath(); ctx.arc(st.x * W + (px - 0.5) * 12, st.y * H, st.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (s.shootingStars) {
      nextMeteor -= dt;
      if (nextMeteor <= 0) {
        meteors.push({ x: Math.random() * W * 0.8 + W * 0.1, y: Math.random() * H * 0.3, life: 0 });
        nextMeteor = 2.5 + Math.random() * 5;
      }
      meteors = meteors.filter(m => m.life < 1);
      for (const m of meteors) {
        m.life += dt * 1.1;
        const hx = m.x + m.life * 260, hy = m.y + m.life * 130;
        const grad = ctx.createLinearGradient(hx - 110, hy - 55, hx, hy);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(1, 'rgba(255,255,255,' + (0.9 * (1 - m.life)).toFixed(3) + ')');
        ctx.strokeStyle = grad; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(hx - 110, hy - 55); ctx.lineTo(hx, hy); ctx.stroke();
      }
    }
    ridge(H * 0.74, H * 0.08, 2.2, p.far);
    const deckY = H * 0.8;
    ctx.fillStyle = p.near;
    ctx.fillRect(0, deckY, W, 7);
    for (let x = 20; x < W; x += 92) {
      ctx.fillRect(x, deckY, 10, H - deckY);
      ctx.beginPath();
      ctx.arc(x + 46, deckY + (H - deckY) * 0.55, 40, Math.PI, 0);
      ctx.lineWidth = 7; ctx.strokeStyle = p.near; ctx.stroke();
    }
    trainX += dt * (0.008 + s.trainSpeed * 0.0009);
    if (trainX > 1.45) trainX = -0.75;
    const tw = W * 0.52, th = Math.max(24, H * 0.055), tx = trainX * W, ty = deckY - th - 8;
    ctx.save(); ctx.shadowColor = p.accent; ctx.shadowBlur = 24;
    ctx.fillStyle = p.train;
    ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 10); ctx.fill(); ctx.restore();
    ctx.fillStyle = p.accent; ctx.fillRect(tx, ty + th - 6, tw, 3.5);
    for (let x = tx + 14; x < tx + tw - 24; x += 34) {
      ctx.fillStyle = p.win; ctx.globalAlpha = 0.88;
      ctx.fillRect(x, ty + 7, 22, th - 19);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(2,6,23,.55)';
    for (let x = tx + 20; x < tx + tw - 24; x += 68) {
      ctx.beginPath(); ctx.arc(x + 8, ty + th - 13, 5.5, 0, 6.283); ctx.fill();
      ctx.fillRect(x + 2, ty + th - 12, 12, 6);
    }
    ctx.save(); ctx.shadowColor = '#fef9c3'; ctx.shadowBlur = 42; ctx.fillStyle = '#fef9c3';
    ctx.beginPath(); ctx.arc(tx + tw - 5, ty + th * 0.55, 5.5, 0, 6.283); ctx.fill(); ctx.restore();
    const beam = ctx.createLinearGradient(tx + tw, 0, tx + tw + W * 0.16, 0);
    beam.addColorStop(0, 'rgba(254,249,195,.30)'); beam.addColorStop(1, 'rgba(254,249,195,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(tx + tw, ty + th * 0.4); ctx.lineTo(tx + tw + W * 0.16, ty + th * 0.95);
    ctx.lineTo(tx + tw + W * 0.16, ty + th * 1.35); ctx.lineTo(tx + tw, ty + th * 0.72);
    ctx.closePath(); ctx.fill();
    ridge(H * 0.97, H * 0.035, 6.4, p.near);
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'stars') s.stars = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'trainSpeed') s.trainSpeed = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'shootingStars') s.shootingStars = !!value;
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
