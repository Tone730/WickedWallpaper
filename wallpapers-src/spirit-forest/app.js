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
    { sky: ['#052e16', '#14532d', '#166534'], ray: '187,247,208', far: '#0a2e1a', mid: '#062315', near: '#03130b', glow: '#a7f3d0', leaf: '#22c55e' },
    { sky: ['#292006', '#713f12', '#a16207'], ray: '254,240,138', far: '#3a2a08', mid: '#241a04', near: '#120d02', glow: '#fde68a', leaf: '#84cc16' },
    { sky: ['#04202b', '#0f3a4a', '#155e63'], ray: '165,243,252', far: '#07303a', mid: '#04222b', near: '#02141a', glow: '#67e8f9', leaf: '#2dd4bf' }
  ];
  const s = { fireflies: 70, rays: 60, palette: 0 };
  let flies = [], spores = [];
  function onResize() {
    flies = Array.from({ length: 130 }, () => ({
      x: Math.random(), y: Math.random(), ph: Math.random() * 6.28, v: 0.2 + Math.random() * 0.7 }));
    spores = Array.from({ length: 90 }, () => ({
      x: Math.random(), y: Math.random(), ph: Math.random() * 6.28 }));
  }
  function treeLayer(baseY, color, seedStart, tall) {
    ctx.fillStyle = color;
    let seed = seedStart;
    for (let x = -40; x < W + 60; x += 54) {
      seed = (seed * 16807) % 2147483647;
      const th = H * tall * (0.75 + (seed % 50) / 100);
      const tx = x + (seed % 30);
      ctx.fillRect(tx - 5, baseY - th * 0.55, 10, th * 0.55 + H * 0.2);
      ctx.beginPath(); ctx.arc(tx, baseY - th * 0.72, th * 0.3, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(tx - th * 0.2, baseY - th * 0.55, th * 0.22, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(tx + th * 0.2, baseY - th * 0.58, th * 0.24, 0, 6.283); ctx.fill();
    }
    ctx.fillRect(0, baseY, W, H - baseY);
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.55, p.sky[1]); g.addColorStop(1, p.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const rayAlpha = s.rays / 100;
    if (rayAlpha > 0) for (let i = 0; i < 6; i++) {
      const rx = W * (0.14 + i * 0.15) + Math.sin(t * 0.24 + i * 1.8) * 22;
      const grad = ctx.createLinearGradient(rx, 0, rx + W * 0.1, H);
      grad.addColorStop(0, 'rgba(' + p.ray + ',' + (0.2 * rayAlpha).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(' + p.ray + ',0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(rx, -10); ctx.lineTo(rx + W * 0.045, -10);
      ctx.lineTo(rx + W * 0.17, H); ctx.lineTo(rx + W * 0.05, H);
      ctx.closePath(); ctx.fill();
    }
    treeLayer(H * 0.72, p.far, 4242, 0.52);
    const bigX = W * 0.68 + (px - 0.5) * 16;
    ctx.fillStyle = p.mid;
    ctx.beginPath();
    ctx.moveTo(bigX - W * 0.045, H);
    ctx.quadraticCurveTo(bigX - W * 0.02, H * 0.42, bigX - W * 0.012, H * 0.2);
    ctx.lineTo(bigX + W * 0.014, H * 0.2);
    ctx.quadraticCurveTo(bigX + W * 0.025, H * 0.5, bigX + W * 0.055, H);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = p.mid; ctx.lineCap = 'round';
    [[-0.16, 0.3, 15], [0.15, 0.26, 13], [-0.1, 0.18, 10], [0.11, 0.15, 9]].forEach(b => {
      ctx.lineWidth = b[2];
      ctx.beginPath();
      ctx.moveTo(bigX, H * (b[1] + 0.14));
      ctx.quadraticCurveTo(bigX + W * b[0] * 0.6, H * b[1], bigX + W * b[0], H * (b[1] - 0.04));
      ctx.stroke();
    });
    ctx.fillStyle = p.leaf;
    [[0, 0.1, 0.15], [-0.14, 0.2, 0.11], [0.14, 0.17, 0.12], [-0.07, 0.05, 0.1], [0.08, 0.04, 0.1]].forEach(c => {
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.ellipse(bigX + W * c[0], H * c[1], W * c[2], H * c[2] * 0.62, 0, 0, 6.283);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.save(); ctx.shadowColor = p.glow; ctx.shadowBlur = 30; ctx.fillStyle = p.glow;
    ctx.beginPath(); ctx.ellipse(bigX, H * 0.72, 9, 15, 0, 0, 6.283); ctx.fill();
    ctx.restore();
    treeLayer(H * 0.9, p.near, 9876, 0.4);
    for (const sp of spores) {
      sp.y -= dt * 0.008; if (sp.y < -0.02) sp.y = 1.02;
      const x = (sp.x + Math.sin(t * 0.5 + sp.ph) * 0.012) * W;
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t + sp.ph));
      ctx.fillStyle = '#ecfdf5';
      ctx.beginPath(); ctx.arc(x, sp.y * H, 1.7, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const count = Math.round(flies.length * s.fireflies / 100);
    for (let i = 0; i < count; i++) {
      const f = flies[i];
      const x = (f.x + Math.sin(t * f.v + f.ph) * 0.03) * W;
      const y = (f.y + Math.cos(t * f.v * 0.8 + f.ph * 1.7) * 0.035) * H;
      const pulse = Math.max(0, Math.sin(t * 1.7 + f.ph * 3));
      ctx.save();
      ctx.shadowColor = p.glow; ctx.shadowBlur = 14 * pulse;
      ctx.globalAlpha = 0.15 + 0.85 * pulse;
      ctx.fillStyle = p.glow;
      ctx.beginPath(); ctx.arc(x, y, 2.3, 0, 6.283); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'fireflies') s.fireflies = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'rays') s.rays = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'birds';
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
