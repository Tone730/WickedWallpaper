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
    { sky: ['#070a22', '#151a48', '#2a2768', '#513a7e'], moon: '#fff6d8', halo: '196,181,253', far: '#252260', mid: '#171747', near: '#0c1030', water: ['#122052', '#1c3c78', '#2b5c98'], petal: '196,181,253', grass: '#0a1428' },
    { sky: ['#1c0b2e', '#431a4a', '#7a2c5c', '#c05c78'], moon: '#fff1e2', halo: '251,182,206', far: '#5a2258', mid: '#38143f', near: '#1c0c26', water: ['#2a1a4a', '#4a2a6a', '#7a4a8a'], petal: '249,168,212', grass: '#150a22' },
    { sky: ['#031a1c', '#0a3236', '#155a54', '#2b7a68'], moon: '#f2fff4', halo: '134,239,172', far: '#0f4a44', mid: '#0a2e30', near: '#051a1c', water: ['#0c2e34', '#125054', '#1e7a72'], petal: '167,243,208', grass: '#061614' }
  ];
  const s = { moonGlow: 85, rabbits: true, ripples: 60, palette: 0, ambientSound: false, soundVolume: 40 };
  let stars = [], fireflies = [], petals = [], rings = [], koi = [], nextRing = 0.6;

  function onResize() {
    stars = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random() * 0.68, r: 0.4 + Math.random() * 1.5, ph: Math.random() * 6.28 }));
    fireflies = Array.from({ length: 28 }, () => ({ x: Math.random(), y: 0.45 + Math.random() * 0.48, ph: Math.random() * 6.28, sp: 0.3 + Math.random() * 0.7 }));
    petals = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 2 + Math.random() * 4, a: Math.random() * 6.28, va: (Math.random() - 0.5) * 1.8, ph: Math.random() * 6.28, v: 0.018 + Math.random() * 0.035 }));
    koi = Array.from({ length: 5 }, (_, i) => ({ ph: i * 1.7, sp: 0.25 + Math.random() * 0.22, rx: 0.3 + Math.random() * 0.25, ry: 0.16 + Math.random() * 0.12, size: 0.8 + Math.random() * 0.5, col: i % 2 ? [255, 150, 86] : [255, 206, 150] }));
    rings = [];
  }

  function ridge(baseY, amp, seed, color, offY) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8)
      ctx.lineTo(x, baseY - Math.sin(x * 0.0032 + seed) * amp - Math.sin(x * 0.009 + seed * 2.2) * amp * 0.35 + offY);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }

  function drawMoon(p, par, parY) {
    const cx = W * 0.52 + par * 20, cy = H * 0.27 + parY * 12, r = Math.min(W, H) * 0.115;
    const halo = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * (3.2 + s.moonGlow / 45));
    halo.addColorStop(0, 'rgba(' + p.halo + ',' + (0.34 * s.moonGlow / 100).toFixed(3) + ')');
    halo.addColorStop(1, 'rgba(' + p.halo + ',0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.shadowColor = p.moon; ctx.shadowBlur = 55 * s.moonGlow / 100;
    const mg = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
    mg.addColorStop(0, '#fffdf2'); mg.addColorStop(0.7, p.moon); mg.addColorStop(1, 'rgba(230,220,190,.95)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.fill(); ctx.restore();
    ctx.fillStyle = 'rgba(196,178,138,.22)';
    [[-0.3, -0.2, 0.22, 0.16], [0.2, 0.12, 0.28, 0.2], [-0.12, 0.36, 0.17, 0.12], [0.36, -0.28, 0.14, 0.1], [-0.48, 0.12, 0.1, 0.08]].forEach(c => {
      ctx.beginPath(); ctx.ellipse(cx + c[0] * r, cy + c[1] * r, c[2] * r, c[3] * r, 0.3, 0, 6.283); ctx.fill();
    });
    return { cx, cy, r };
  }

  function drawWisteria(p, par) {
    const sway = Math.sin(t * 0.9) * 6;
    const clusters = [[0.02, -0.04, 110, 0], [0.11, -0.05, 78, 1], [0.19, -0.06, 58, 2], [0.98, -0.04, 120, 1], [0.89, -0.05, 86, 0], [0.81, -0.06, 62, 2]];
    clusters.forEach(([fx, fy, len, ci], idx) => {
      const bx = fx * W + par * 14, by = fy * H;
      const col = ci === 0 ? '167,139,250' : ci === 1 ? '196,181,253' : '139,92,246';
      ctx.strokeStyle = 'rgba(46,32,68,.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(fx < 0.5 ? -20 : W + 20, by + 16); ctx.quadraticCurveTo(bx, by - 4, bx, by + 20); ctx.stroke();
      const sway2 = sway * (0.5 + (idx % 3) * 0.2);
      for (let k = 0; k < 9; k++) {
        const f = k / 8;
        const x = bx + sway2 * f + Math.sin(t * 1.1 + k * 0.7 + idx) * 3;
        const y = by + 18 + len * f;
        const rr = 7 + (1 - f) * 9;
        ctx.fillStyle = 'rgba(' + col + ',' + (0.78 - f * 0.42).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.72, 0.2, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.15)';
        ctx.beginPath(); ctx.ellipse(x - rr * 0.2, y - rr * 0.2, rr * 0.4, rr * 0.24, 0.2, 0, 6.283); ctx.fill();
      }
    });
  }

  function drawRabbit(cx, baseY, scale, flip, seed) {
    const breathe = Math.sin(t * 1.6 + seed) * 2.2;
    const twitch = Math.max(0, Math.sin(t * 0.7 + seed * 3)) * 0.08;
    ctx.save();
    ctx.translate(cx, baseY); ctx.scale(flip * scale, scale);
    ctx.fillStyle = 'rgba(6,8,22,.97)';
    ctx.beginPath(); ctx.ellipse(0, -20 + breathe * 0.25, 34, 25 + breathe, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(28, -42, 16, 0, 6.283); ctx.fill();
    for (let e = 0; e < 2; e++) {
      ctx.save();
      ctx.translate(22 + e * 12, -52);
      ctx.rotate((e ? 0.18 + twitch : -0.12 - twitch * 0.4));
      ctx.beginPath(); ctx.ellipse(0, -18, 5.5, 23, 0, 0, 6.283); ctx.fill();
      ctx.restore();
    }
    ctx.beginPath(); ctx.ellipse(-33, -14 + breathe * 0.2, 10, 9, 0, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = (px - 0.5), parY = (py - 0.5);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.38, p.sky[1]);
    g.addColorStop(0.7, p.sky[2]); g.addColorStop(1, p.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    for (const st of stars) {
      const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.7 + st.ph));
      ctx.fillStyle = 'rgba(235,240,255,' + (tw * 0.9).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(st.x * W + par * 10, st.y * H + parY * 6, st.r, 0, 6.283); ctx.fill();
    }

    const moon = drawMoon(p, par, parY);

    // faint cloud bands
    for (let i = 0; i < 4; i++) {
      const cx = ((t * (0.006 + i * 0.002) + i * 0.27) % 1.3 - 0.15) * W;
      const cy = H * (0.22 + i * 0.07);
      ctx.fillStyle = 'rgba(230,225,255,' + (0.045 + i * 0.012) + ')';
      ctx.beginPath(); ctx.ellipse(cx, cy, W * 0.2, H * 0.02, 0, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + W * 0.07, cy + 6, W * 0.12, H * 0.016, 0, 0, 6.283); ctx.fill();
    }

    ridge(H * 0.64, H * 0.075, 1.4, p.far, parY * 7);
    ridge(H * 0.73, H * 0.055, 4.2, p.mid, parY * 12);

    // pond
    const pondY = H * 0.79;
    const pond = ctx.createLinearGradient(0, pondY - H * 0.05, 0, H);
    pond.addColorStop(0, p.water[0]); pond.addColorStop(0.5, p.water[1]); pond.addColorStop(1, p.water[2]);
    ctx.save();
    ctx.beginPath(); ctx.ellipse(W * 0.5 + par * 16, pondY + H * 0.07, W * 0.58, H * 0.18, 0, 0, 6.283); ctx.fillStyle = pond; ctx.fill();
    ctx.clip();
    // moon reflection column
    for (let i = 0; i < 12; i++) {
      const yy = pondY - H * 0.01 + i * H * 0.021;
      const ww = (moon.r * 1.5) * (1 - i * 0.045) * (0.7 + 0.3 * Math.sin(t * 2.1 + i * 0.9));
      ctx.fillStyle = 'rgba(255,246,214,' + (0.26 * s.moonGlow / 100 * (1 - i / 14)).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(moon.cx + Math.sin(t * 1.3 + i) * 8, yy, Math.max(2, ww), H * 0.007, 0, 0, 6.283); ctx.fill();
    }
    // koi
    for (const k of koi) {
      const a = t * k.sp + k.ph;
      const kx = W * 0.5 + Math.cos(a) * W * k.rx;
      const ky = pondY + H * 0.08 + Math.sin(a * 1.4) * H * k.ry;
      const dir = -Math.sin(a) >= 0 ? 1 : -1;
      ctx.save(); ctx.translate(kx, ky); ctx.scale(dir * k.size, k.size);
      ctx.fillStyle = 'rgba(' + k.col.join(',') + ',.72)';
      ctx.beginPath(); ctx.ellipse(0, 0, 15, 5.5, 0, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-24, -6); ctx.lineTo(-24, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // ripple rings
    if (s.ripples > 0) {
      nextRing -= dt;
      if (nextRing <= 0) {
        rings.push({ x: W * (0.2 + Math.random() * 0.6), y: pondY + H * (0.02 + Math.random() * 0.14), r: 4, life: 1, max: 30 + Math.random() * 55 });
        nextRing = 0.5 + Math.random() * 1.8 * (1 - s.ripples / 140);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i]; r.life -= dt * 0.45; r.r += dt * r.max;
        if (r.life <= 0) { rings.splice(i, 1); continue; }
        ctx.strokeStyle = 'rgba(210,232,255,' + (r.life * 0.35 * s.ripples / 100).toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(r.x + par * 16, r.y, r.r, r.r * 0.28, 0, 0, 6.283); ctx.stroke();
      }
    }
    ctx.restore();

    // near hills + grass
    ridge(H * 0.85, H * 0.06, 7.8, p.near, parY * 18);
    ctx.fillStyle = p.grass;
    ctx.beginPath();
    ctx.moveTo(W * 0.5, H);
    ctx.quadraticCurveTo(W * 0.68, H * 0.78, W + 40, H * 0.79);
    ctx.lineTo(W + 40, H); ctx.closePath(); ctx.fill();

    if (s.rabbits) {
      const baseScale = Math.min(W, H) / 430;
      drawRabbit(W * 0.77 + par * 30, H * 0.84 + parY * 16, baseScale * 1.05, -1, 0.4);
      drawRabbit(W * 0.87 + par * 34, H * 0.86 + parY * 18, baseScale * 0.74, -1, 2.9);
    }

    drawWisteria(p, par);

    // fireflies
    for (const f of fireflies) {
      const fx = (f.x + Math.sin(t * f.sp + f.ph) * 0.018) * W + par * 22;
      const fy = (f.y + Math.cos(t * f.sp * 0.8 + f.ph) * 0.025) * H + parY * 10;
      const a = 0.25 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.3 + f.ph), 3);
      const grd = ctx.createRadialGradient(fx, fy, 0, fx, fy, 12);
      grd.addColorStop(0, 'rgba(253,230,138,' + (a * 0.55).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(253,230,138,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(fx, fy, 12, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255,248,196,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(fx, fy, 1.7, 0, 6.283); ctx.fill();
    }

    // falling petals
    for (const pt of petals) {
      pt.y += pt.v * dt; pt.x += Math.sin(t * 0.9 + pt.ph) * 0.012 * dt * 6; pt.a += pt.va * dt;
      if (pt.y > 1.03) { pt.y = -0.03; pt.x = Math.random(); }
      const x = pt.x * W + par * 26, y = pt.y * H;
      ctx.save(); ctx.translate(x, y); ctx.rotate(pt.a);
      ctx.fillStyle = 'rgba(' + p.petal + ',.78)';
      ctx.beginPath(); ctx.moveTo(0, -pt.r);
      ctx.quadraticCurveTo(pt.r, -pt.r * 0.35, 0, pt.r);
      ctx.quadraticCurveTo(-pt.r, -pt.r * 0.35, 0, -pt.r);
      ctx.fill(); ctx.restore();
    }
  }

  window.livelyPropertyListener = (name, value) => {
    if (name === 'moonGlow') s.moonGlow = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'rabbits') s.rabbits = !!value;
    else if (name === 'ripples') s.ripples = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized koto / night-garden sound (no audio files, CC0) ----
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.40, step = 0;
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
    function tone(freq, dur, gainVal, type, when, slideTo) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      const t0 = ac.currentTime + (when || 0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur * 0.8);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gainVal, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function pluck(freq, gainVal) {
      tone(freq, 2.4, gainVal || 0.045, 'triangle');
      tone(freq * 2, 1.1, (gainVal || 0.045) * 0.32, 'sine', 0.005);
      tone(freq * 3.01, 0.45, (gainVal || 0.045) * 0.12, 'sine', 0.01);
    }
    function waterDrop() {
      tone(720 + Math.random() * 520, 0.16, 0.035, 'sine', 0, 1500 + Math.random() * 500);
    }
    function schedule() {
      if (!on) return;
      const scale = [293.66, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
      if (Math.random() < 0.72) {
        const f = scale[(Math.random() * scale.length) | 0];
        pluck(f);
        if (Math.random() < 0.35) pluck(f * 1.5, 0.026);
      }
      if (Math.random() < 0.55) {
        const c = 3600 + Math.random() * 900;
        for (let i = 0; i < 4; i++) tone(c, 0.055, 0.008, 'sine', i * 0.085);
      }
      if (Math.random() < 0.22) waterDrop();
      if (step % 9 === 0) {
        [146.83, 220.0, 293.66, 369.99].forEach(f => tone(f, 6.5, 0.022, 'sine'));
      }
      step++;
      timer = setTimeout(schedule, 1200 + Math.random() * 1700);
    }
    function start() {
      if (on) return;
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state === 'suspended') ac.resume();
        master = ac.createGain(); master.gain.value = volume * 0.9;
        const comp = ac.createDynamicsCompressor();
        master.connect(comp); comp.connect(ac.destination);
        nodes = [];
        on = true;
        noiseLoop('lowpass', 660, 0.02, 0.06, 0.011);
        schedule();
      } catch (e) { on = false; }
    }
    function stop() {
      on = false;
      if (timer) clearTimeout(timer);
      nodes.forEach(n => { try { n.stop(); } catch (e) { /* ignore */ } });
      nodes = [];
      if (master) { try { master.disconnect(); } catch (e) { /* ignore */ } master = null; }
    }
    return {
      setEnabled(v) { if (v) start(); else stop(); },
      setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master) master.gain.value = volume * 0.9; },
      unlock() { if (ac && ac.state === 'suspended') ac.resume(); }
    };
  })();
  const basePropertyListener = window.livelyPropertyListener;
  window.livelyPropertyListener = (name, value) => {
    if (name === 'ambientSound') { s.ambientSound = !!value; SoundEngine.setEnabled(s.ambientSound); }
    else if (name === 'soundVolume') { s.soundVolume = Number(value) || 0; SoundEngine.setVolume(s.soundVolume / 100); }
    else if (basePropertyListener) basePropertyListener(name, value);
  };
  window.addEventListener('pointerdown', () => SoundEngine.unlock());
  window.addEventListener('keydown', () => SoundEngine.unlock());

  resize();
  setTimeout(() => { if (s.ambientSound) SoundEngine.setEnabled(true); }, 450);
  requestAnimationFrame(frame);
})();

