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
    { sky: ['#03040f', '#0b1030', '#1b1050'], far: '#0d1330', mid: '#090d24', near: '#04061a', signs: ['#22d3ee', '#f472b6', '#a78bfa', '#facc15'], win: '253,224,171' },
    { sky: ['#0d0318', '#2a0a4a', '#4a1042'], far: '#220a3d', mid: '#17072e', near: '#0b0318', signs: ['#c084fc', '#fb923c', '#f472b6', '#fde68a'], win: '254,215,170' },
    { sky: ['#02120d', '#06302a', '#0b2a3d'], far: '#07271f', mid: '#051c17', near: '#02100c', signs: ['#34d399', '#fb7185', '#22d3ee', '#a3e635'], win: '209,250,229' }
  ];
  const s = { rain: 60, neon: 70, palette: 0, train: true };
  let layers = [], drops = [], trainX = -0.4;
  function buildLayer(seed, minH, maxH) {
    let x = -40; const buildings = []; let rnd = seed;
    const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
    while (x < W + 80) {
      const bw = 46 + rand() * 90, bh = H * (minH + rand() * (maxH - minH));
      const wins = [];
      for (let wy = 14; wy < bh - 12; wy += 17)
        for (let wx = 8; wx < bw - 8; wx += 14)
          if (rand() < 0.42) wins.push([wx, wy, rand()]);
      buildings.push({ x, bw, bh, wins, sign: rand() < 0.4 ? (rand() * 4) | 0 : -1, signY: 0.15 + rand() * 0.4 });
      x += bw + 4 + rand() * 18;
    }
    return buildings;
  }
  function onResize() {
    layers = [buildLayer(12345, 0.34, 0.62), buildLayer(67890, 0.26, 0.52), buildLayer(24680, 0.16, 0.4)];
    drops = Array.from({ length: 420 }, () => ({
      x: Math.random() * W, y: Math.random() * H, v: 620 + Math.random() * 520, l: 10 + Math.random() * 16 }));
  }
  function drawLayer(buildings, baseY, color, par, p, lit) {
    for (const b of buildings) {
      const x = b.x + par, y = baseY - b.bh;
      ctx.fillStyle = color; ctx.fillRect(x, y, b.bw, b.bh);
      if (lit) for (const wn of b.wins) {
        const flicker = 0.55 + 0.45 * Math.sin(t * 0.7 + wn[2] * 40);
        ctx.fillStyle = 'rgba(' + p.win + ',' + (0.28 + 0.5 * flicker * wn[2]).toFixed(3) + ')';
        ctx.fillRect(x + wn[0], y + wn[1], 6, 8);
      }
      if (b.sign >= 0 && lit) {
        const signColor = p.signs[b.sign];
        const sx = x + b.bw - 15, sy = y + b.bh * b.signY;
        ctx.save(); ctx.shadowColor = signColor; ctx.shadowBlur = s.neon * 0.45;
        ctx.fillStyle = signColor; ctx.globalAlpha = 0.82 + 0.18 * Math.sin(t * 3 + b.x);
        ctx.fillRect(sx, sy, 9, 52);
        ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(2,6,23,.85)';
        for (let i = 0; i < 4; i++) ctx.fillRect(sx + 2, sy + 6 + i * 12, 5, 3);
        ctx.restore();
      }
    }
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.6, p.sky[1]); g.addColorStop(1, p.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.shadowColor = '#e0e7ff'; ctx.shadowBlur = 50; ctx.fillStyle = '#eef2ff';
    ctx.beginPath(); ctx.arc(W * 0.82 + (px - 0.5) * 16, H * 0.15, Math.min(W, H) * 0.04, 0, 6.283); ctx.fill();
    ctx.restore();
    drawLayer(layers[0], H * 0.86, p.far, (px - 0.5) * 10, p, false);
    drawLayer(layers[1], H * 0.9, p.mid, (px - 0.5) * 22, p, true);
    if (s.train) {
      trainX += dt * 0.055; if (trainX > 1.5) trainX = -0.55;
      const ty = H * 0.6, tx = trainX * W, tw = W * 0.42, th = Math.max(20, H * 0.045);
      ctx.fillStyle = 'rgba(2,6,23,.9)'; ctx.fillRect(0, ty + th + 6, W, 5);
      for (let x = 30; x < W; x += 130) ctx.fillRect(x, ty + th + 10, 7, H * 0.3);
      ctx.save(); ctx.shadowColor = p.signs[0]; ctx.shadowBlur = s.neon * 0.3;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 8); ctx.fill(); ctx.restore();
      ctx.fillStyle = p.signs[0]; ctx.fillRect(tx, ty + th - 5, tw, 3);
      for (let x = tx + 12; x < tx + tw - 18; x += 30) {
        ctx.fillStyle = 'rgba(' + p.win + ',.92)';
        ctx.fillRect(x, ty + 6, 19, th - 16);
      }
      ctx.save(); ctx.shadowColor = '#fef9c3'; ctx.shadowBlur = 34; ctx.fillStyle = '#fef9c3';
      ctx.beginPath(); ctx.arc(tx + tw - 4, ty + th * 0.55, 5, 0, 6.283); ctx.fill(); ctx.restore();
    }
    drawLayer(layers[2], H * 0.94, p.near, (px - 0.5) * 40, p, true);
    ctx.fillStyle = '#02040f'; ctx.fillRect(0, H * 0.94, W, H * 0.06);
    p.signs.forEach((c, i) => {
      ctx.globalAlpha = 0.16 + 0.1 * Math.sin(t * 2.2 + i * 1.8);
      ctx.fillStyle = c;
      const rx = W * (0.14 + i * 0.23) + Math.sin(t * 3 + i) * 5;
      ctx.fillRect(rx, H * 0.945, 26, H * 0.05);
    });
    ctx.globalAlpha = 1;
    const count = Math.round(drops.length * s.rain / 100);
    ctx.strokeStyle = 'rgba(186,230,253,.42)'; ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d.y += d.v * dt; d.x += d.v * dt * 0.12;
      if (d.y > H) { d.y = -20; d.x = Math.random() * W; }
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.12, d.y + d.l);
    }
    ctx.stroke();
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'rain') s.rain = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'neon') s.neon = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'train') s.train = !!value;
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'rain';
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
