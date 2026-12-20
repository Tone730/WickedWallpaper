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
    { sky: ['#090420', '#1b1048', '#3b1d62', '#7c2d6b'], glow: '#c084fc', ink: '#080416', street: '#140b2a', lanterns: [[255, 148, 76], [255, 96, 76], [255, 196, 96], [255, 116, 146]] },
    { sky: ['#1a0826', '#3b1246', '#6b1d4f', '#b23a6a'], glow: '#fb7185', ink: '#120618', street: '#200c24', lanterns: [[255, 170, 110], [255, 120, 150], [255, 210, 130], [255, 150, 90]] },
    { sky: ['#03141c', '#0a2b3d', '#135368', '#2b7a78'], glow: '#67e8f9', ink: '#041018', street: '#081a24', lanterns: [[255, 190, 110], [255, 130, 100], [255, 224, 150], [255, 110, 130]] }
  ];
  const s = { lanterns: 80, fireworks: true, petals: 55, palette: 0, ambientSound: false, soundVolume: 42 };
  let stars = [], lanterns = [], embers = [], bursts = [], nextBurst = 1.2;

  function onResize() {
    stars = Array.from({ length: 120 }, () => ({
      x: Math.random(), y: Math.random() * 0.62, r: 0.5 + Math.random() * 1.4, ph: Math.random() * 6.28
    }));
    lanterns = [];
    const rows = [
      { y: 0.09, sag: 0.13, n: 12, r: 13 },
      { y: 0.22, sag: 0.15, n: 11, r: 16 },
      { y: 0.37, sag: 0.11, n: 10, r: 19 }
    ];
    rows.forEach((row, ri) => {
      for (let i = 0; i < row.n; i++) {
        lanterns.push({
          u: (i + 0.5) / row.n, row: ri, y: row.y, sag: row.sag, r: row.r * (Math.min(W, H) / 720 + 0.35),
          ph: Math.random() * 6.28, ci: (i + ri) % 4, x0: 0.04, x1: 0.96
        });
      }
    });
    embers = Array.from({ length: 80 }, () => ({
      x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.4, v: 0.006 + Math.random() * 0.018, ph: Math.random() * 6.28
    }));
    bursts = [];
    nextBurst = 0.8;
  }

  function drawPagoda(cx, baseY, scale, color) {
    ctx.fillStyle = color;
    ctx.fillRect(cx - 36 * scale, baseY - 82 * scale, 72 * scale, 82 * scale);
    for (let i = 0; i < 4; i++) {
      const yy = baseY - 82 * scale - i * 34 * scale;
      const w = (120 - i * 18) * scale;
      ctx.beginPath();
      ctx.moveTo(cx - w / 2 - 16 * scale, yy);
      ctx.quadraticCurveTo(cx, yy - 12 * scale, cx + w / 2 + 16 * scale, yy);
      ctx.lineTo(cx + w / 2, yy + 8 * scale);
      ctx.lineTo(cx - w / 2, yy + 8 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(cx - (52 - i * 12) * scale, yy + 8 * scale, (104 - i * 24) * scale, 26 * scale);
    }
    ctx.fillRect(cx - 3 * scale, baseY - 235 * scale, 6 * scale, 42 * scale);
  }

  function spawnBurst() {
    if (bursts.length > 4) return;
    const p = palettes[s.palette] || palettes[0];
    const cx = W * (0.16 + Math.random() * 0.68);
    const cy = H * (0.10 + Math.random() * 0.26);
    const base = p.lanterns[(Math.random() * p.lanterns.length) | 0];
    const parts = [];
    const count = 26 + (Math.random() * 16 | 0);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.283 + Math.random() * 0.12;
      const sp = 42 + Math.random() * 92;
      parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.2 + Math.random() * 0.9, age: 0, r: 1.4 + Math.random() * 1.8 });
    }
    bursts.push({ cx, cy, parts, base, age: 0, life: 2.2, flash: 1 });
  }

  function drawFireworks(dt) {
    if (s.fireworks) {
      nextBurst -= dt;
      if (nextBurst <= 0) { spawnBurst(); nextBurst = 1.5 + Math.random() * 2.6; }
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += dt;
      if (b.age > b.life) { bursts.splice(i, 1); continue; }
      const fade = Math.max(0, 1 - b.age / b.life);
      if (b.age < 0.16) {
        ctx.save();
        ctx.globalAlpha = (1 - b.age / 0.16) * 0.5;
        ctx.fillStyle = 'rgb(' + b.base.join(',') + ')';
        ctx.beginPath(); ctx.arc(b.cx, b.cy, 26 + b.age * 220, 0, 6.283); ctx.fill();
        ctx.restore();
      }
      for (const p of b.parts) {
        p.age += dt;
        p.vy += 42 * dt;
        p.vx *= (1 - 0.9 * dt);
        p.vy *= (1 - 0.55 * dt);
        p.x += p.vx * dt; p.y += p.vy * dt;
        const a = Math.max(0, 1 - p.age / p.life) * fade;
        if (a <= 0) continue;
        ctx.strokeStyle = 'rgba(' + b.base.map((c, k) => Math.min(255, c + k * 12)).join(',') + ',' + a.toFixed(3) + ')';
        ctx.lineWidth = p.r;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
        ctx.fillStyle = 'rgba(255,248,230,' + (a * 0.8).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.55, 0, 6.283); ctx.fill();
      }
    }
  }

  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = (px - 0.5), parY = (py - 0.5);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.4, p.sky[1]);
    g.addColorStop(0.72, p.sky[2]); g.addColorStop(1, p.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    for (const st of stars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.3 + st.ph));
      ctx.fillStyle = 'rgba(235,240,255,' + (tw * 0.85).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(st.x * W + par * 8, st.y * H + parY * 5, st.r, 0, 6.283); ctx.fill();
    }

    // soft moon glow behind pagoda
    const mg = ctx.createRadialGradient(W * 0.78 + par * 12, H * 0.23 + parY * 8, 4, W * 0.78 + par * 12, H * 0.23 + parY * 8, Math.min(W, H) * 0.32);
    mg.addColorStop(0, 'rgba(255,236,200,.32)'); mg.addColorStop(1, 'rgba(255,236,200,0)');
    ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.shadowColor = '#fff4d6'; ctx.shadowBlur = 45; ctx.fillStyle = '#fff4d6';
    ctx.beginPath(); ctx.arc(W * 0.78 + par * 12, H * 0.23 + parY * 8, Math.min(W, H) * 0.055, 0, 6.283); ctx.fill(); ctx.restore();

    drawFireworks(dt);

    // distant skyline & pagoda
    ctx.fillStyle = p.ink;
    for (let i = 0; i < 18; i++) {
      const bw = W / 16 + 6, bh = H * (0.06 + ((i * 37) % 10) * 0.012);
      const bx = i * (W / 17) - 10;
      ctx.fillRect(bx, H * 0.72 - bh, bw, bh + H * 0.05);
    }
    drawPagoda(W * 0.76 + par * 14, H * 0.72 + parY * 5, Math.min(W, H) / 900 + 0.35, p.ink);

    // dark festival ground
    ctx.fillStyle = p.street; ctx.fillRect(0, H * 0.72, W, H * 0.28);
    const wg = ctx.createLinearGradient(0, H * 0.72, 0, H);
    wg.addColorStop(0, 'rgba(255,170,110,.12)'); wg.addColorStop(1, 'rgba(0,0,0,.4)');
    ctx.fillStyle = wg; ctx.fillRect(0, H * 0.72, W, H * 0.28);

    // stalls left and right
    const stallW = W * 0.17, stallTop = H * 0.56;
    [[0, 1], [W - stallW, -1]].forEach(([sx, dir]) => {
      ctx.fillStyle = p.ink;
      ctx.fillRect(sx, stallTop, stallW, H * 0.18);
      ctx.fillStyle = 'rgba(190,52,60,.95)';
      ctx.beginPath();
      ctx.moveTo(sx - (dir < 0 ? 16 : 0), stallTop);
      ctx.lineTo(sx + stallW + (dir > 0 ? 16 : 0), stallTop);
      ctx.lineTo(sx + stallW * 0.88 - (dir > 0 ? 0 : 8), stallTop - H * 0.055);
      ctx.lineTo(sx + stallW * 0.12 + (dir > 0 ? 0 : 8), stallTop - H * 0.055);
      ctx.closePath(); ctx.fill();
      const cols = 2 + (s.lanterns > 55 ? 1 : 0);
      for (let k = 0; k < cols; k++) {
        const wx = sx + stallW * (0.18 + k * 0.36);
        ctx.fillStyle = 'rgba(255,184,102,.28)';
        ctx.fillRect(wx, stallTop + H * 0.04, stallW * 0.22, H * 0.085);
        ctx.save(); ctx.shadowColor = '#ffb45e'; ctx.shadowBlur = 18;
        ctx.fillStyle = '#ffd08a';
        ctx.beginPath(); ctx.ellipse(wx + stallW * 0.11, stallTop + H * 0.075, stallW * 0.075, H * 0.022, 0, 0, 6.283); ctx.fill();
        ctx.restore();
      }
    });

    // reflection streaks on wet ground
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < lanterns.length; i += 2) {
      const l = lanterns[i];
      const col = p.lanterns[l.ci];
      const lx = (l.x0 + l.u * (l.x1 - l.x0)) * W + par * (18 + l.row * 8);
      const rg = ctx.createLinearGradient(0, H * 0.74, 0, H);
      rg.addColorStop(0, 'rgba(' + col.join(',') + ',' + (0.16 * s.lanterns / 100).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(' + col.join(',') + ',0)');
      ctx.fillStyle = rg;
      ctx.fillRect(lx - 9, H * 0.74, 18, H * 0.24);
    }
    ctx.restore();

    // lantern strings
    const showCount = Math.round(lanterns.length * s.lanterns / 100);
    const rows = new Map();
    for (let i = 0; i < lanterns.length; i++) {
      const l = lanterns[i];
      if (!rows.has(l.row)) rows.set(l.row, []);
      rows.get(l.row).push(l);
    }
    rows.forEach(rowLs => {
      // string
      ctx.strokeStyle = 'rgba(120,74,64,.75)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      rowLs.forEach((l, idx) => {
        const x = (l.x0 + l.u * (l.x1 - l.x0)) * W + par * (18 + l.row * 8);
        const y = (l.y + Math.sin(Math.PI * l.u) * l.sag) * H + parY * (6 + l.row * 4);
        if (idx === 0) ctx.moveTo(x - W * 0.03, y - 4); else ctx.lineTo(x, y);
        if (idx === rowLs.length - 1) ctx.lineTo(x + W * 0.03, y - 4);
      });
      ctx.stroke();
    });
    for (let i = 0; i < showCount; i++) {
      const l = lanterns[i];
      const col = p.lanterns[l.ci];
      const sway = Math.sin(t * 1.4 + l.ph) * 4;
      const x = (l.x0 + l.u * (l.x1 - l.x0)) * W + par * (18 + l.row * 8) + sway;
      const y = (l.y + Math.sin(Math.PI * l.u) * l.sag) * H + parY * (6 + l.row * 4) + Math.abs(sway) * 0.25;
      const r = l.r;
      ctx.strokeStyle = 'rgba(100,62,52,.9)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + r * 0.55); ctx.stroke();
      const grd = ctx.createRadialGradient(x, y + r, 1, x, y + r, r * 3.6);
      grd.addColorStop(0, 'rgba(' + col.join(',') + ',.38)');
      grd.addColorStop(1, 'rgba(' + col.join(',') + ',0)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(x, y + r, r * 3.6, 0, 6.283); ctx.fill();
      ctx.save();
      ctx.shadowColor = 'rgb(' + col.join(',') + ')'; ctx.shadowBlur = 22;
      const lg = ctx.createLinearGradient(x - r, 0, x + r, 0);
      lg.addColorStop(0, 'rgba(' + col.join(',') + ',.65)');
      lg.addColorStop(0.45, '#fff3d6');
      lg.addColorStop(1, 'rgba(' + col.map(c => Math.round(c * 0.62)).join(',') + ',.9)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.ellipse(x, y + r, r * 0.72, r * 1.05, 0, 0, 6.283); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#3a1c18';
      ctx.fillRect(x - r * 0.45, y + r * 0.02, r * 0.9, r * 0.18);
      ctx.fillRect(x - r * 0.45, y + r * 1.88, r * 0.9, r * 0.18);
      ctx.fillStyle = 'rgba(255,245,220,.7)';
      ctx.fillRect(x - r * 0.42, y + r * 0.2, r * 0.84, r * 0.06);
    }

    // floating embers / petals
    const ecount = Math.round(embers.length * s.petals / 100);
    for (let i = 0; i < ecount; i++) {
      const e = embers[i];
      e.y -= e.v * dt * (0.7 + s.petals / 100);
      e.x += Math.sin(t * 1.2 + e.ph) * 0.00025 * dt * 60;
      if (e.y < -0.02) { e.y = 1.02; e.x = Math.random(); }
      const ex = e.x * W + par * 10, ey = e.y * H;
      ctx.fillStyle = 'rgba(255,190,110,' + (0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 3 + e.ph))).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(ex, ey, e.r, 0, 6.283); ctx.fill();
    }
  }

  window.livelyPropertyListener = (name, value) => {
    if (name === 'lanterns') s.lanterns = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'fireworks') s.fireworks = !!value;
    else if (name === 'petals') s.petals = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized festival sound (no audio files, CC0) ----
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.42, step = 0;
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
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur * 0.7);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gainVal, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function taiko(strong) {
      tone(strong ? 96 : 78, strong ? 0.55 : 0.35, strong ? 0.14 : 0.075, 'sine', 0, strong ? 46 : 40);
      tone(strong ? 180 : 150, 0.11, 0.035, 'triangle', 0, 80);
    }
    function chime() {
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      tone(scale[(Math.random() * scale.length) | 0], 2.2, 0.032, 'sine');
      if (Math.random() < 0.5) tone(scale[(Math.random() * scale.length) | 0] * 2, 1.5, 0.014, 'sine', 0.22);
    }
    function boom() {
      tone(62 + Math.random() * 18, 1.4, 0.11, 'sine', 0, 32);
      for (let i = 0; i < 5; i++) tone(900 + Math.random() * 1600, 0.04, 0.018, 'square', 0.12 + Math.random() * 0.8);
    }
    function schedule() {
      if (!on) return;
      const beat = [1, 0, 1, 1, 0, 1, 0, 1][step % 8];
      if (beat) taiko(step % 8 === 0);
      if (step % 6 === 2) chime();
      if (step % 15 === 9) boom();
      step++;
      timer = setTimeout(schedule, 430);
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
        noiseLoop('lowpass', 340, 0.045, 0.09, 0.018);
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
  setTimeout(() => { if (s.ambientSound) SoundEngine.setEnabled(true); }, 350);
  requestAnimationFrame(frame);
})();

