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
    { sky: ['#0a0718', '#1a0e2c', '#2c1238'], neonA: [244, 114, 182], neonB: [56, 189, 248], neonC: [192, 132, 252], awning: ['#9f2d36', '#7a1f30'], warm: [255, 172, 92], puddle: [255, 140, 150], wood: '#2a1718' },
    { sky: ['#04101c', '#0a2234', '#12384a'], neonA: [56, 189, 248], neonB: [45, 212, 191], neonC: [129, 140, 248], awning: ['#1f5668', '#174052'], warm: [255, 200, 120], puddle: [110, 220, 240], wood: '#122024' },
    { sky: ['#160c10', '#2d1418', '#431e1c'], neonA: [251, 146, 60], neonB: [244, 114, 182], neonC: [253, 224, 71], awning: ['#8a4a22', '#683418'], warm: [255, 188, 96], puddle: [255, 176, 110], wood: '#2a1a12' }
  ];
  const s = { rain: 65, steam: 70, neon: 75, palette: 0, ambientSound: false, soundVolume: 40 };
  let drops = [], splashes = [], steam = [], catBlink = 0, nextBlink = 2.5;

  function onResize() {
    drops = Array.from({ length: 220 }, () => ({
      x: Math.random(), y: Math.random(), len: 10 + Math.random() * 22, sp: 0.7 + Math.random() * 0.8, a: 0.25 + Math.random() * 0.45
    }));
    splashes = [];
    steam = Array.from({ length: 70 }, () => ({
      x: Math.random(), y: Math.random(), r: 8 + Math.random() * 24, ph: Math.random() * 6.28, v: 0.03 + Math.random() * 0.05
    }));
  }

  function drawNeonSign(x, y, w, h, col, par, label) {
    const glow = s.neon / 100;
    ctx.save();
    ctx.shadowColor = 'rgb(' + col.join(',') + ')';
    ctx.shadowBlur = 26 * glow;
    ctx.strokeStyle = 'rgba(' + col.join(',') + ',' + (0.55 + 0.45 * glow).toFixed(3) + ')';
    ctx.lineWidth = 3 + 2 * glow;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = 'rgba(' + col.join(',') + ',' + (0.08 + 0.1 * glow).toFixed(3) + ')';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(' + col.map(c => Math.min(255, c + 90)).join(',') + ',' + (0.5 + 0.5 * glow).toFixed(3) + ')';
    ctx.font = '700 ' + Math.round(Math.min(w * 0.34, 22)) + 'px "Segoe UI", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2);
    ctx.restore();
  }

  function drawCat(cx, baseY, scale) {
    const breathe = Math.sin(t * 1.7) * 1.6;
    const tail = Math.sin(t * 1.2) * 0.25;
    catBlink -= 1 / 60;
    if (catBlink < 0) catBlink = 0;
    ctx.save(); ctx.translate(cx, baseY); ctx.scale(scale, scale);
    ctx.fillStyle = '#140c12';
    ctx.beginPath(); ctx.ellipse(0, -26 + breathe * 0.2, 19, 28 + breathe * 0.3, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -58 + breathe * 0.2, 14, 0, 6.283); ctx.fill();
    [-1, 1].forEach(side => {
      ctx.beginPath();
      ctx.moveTo(side * 12, -66 + breathe * 0.2);
      ctx.lineTo(side * 15, -82 + breathe * 0.2);
      ctx.lineTo(side * 4, -70 + breathe * 0.2);
      ctx.closePath(); ctx.fill();
    });
    ctx.strokeStyle = '#140c12'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(15, -8);
    ctx.quadraticCurveTo(38, -4, 34 + tail * 20, -30 + tail * 8);
    ctx.stroke();
    if (catBlink <= 0.05) {
      ctx.fillStyle = 'rgba(253,230,138,.92)';
      [-5, 5].forEach(dx => { ctx.beginPath(); ctx.ellipse(dx, -59 + breathe * 0.2, 2.4, 2.8, 0, 0, 6.283); ctx.fill(); });
    }
    ctx.restore();
  }

  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = (px - 0.5), parY = (py - 0.5);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.55, p.sky[1]); g.addColorStop(1, p.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // distant buildings
    ctx.fillStyle = 'rgba(8,6,18,.85)';
    for (let i = 0; i < 16; i++) {
      const bw = W / 14 + 10, bh = H * (0.16 + ((i * 29) % 11) * 0.02);
      const bx = i * (W / 15) - 12;
      ctx.fillRect(bx, H * 0.58 - bh, bw, bh + H * 0.12);
      ctx.fillStyle = 'rgba(255,210,140,.16)';
      for (let k = 0; k < 3; k++) {
        if ((i + k) % 3 === 0) ctx.fillRect(bx + 8 + k * 10, H * 0.58 - bh + 14 + k * 18, 5, 7);
      }
      ctx.fillStyle = 'rgba(8,6,18,.85)';
    }

    // back neon signs
    drawNeonSign(W * 0.035 + par * 18, H * 0.17, W * 0.075, H * 0.2, p.neonA, par, 'BAR');
    drawNeonSign(W * 0.115 + par * 24, H * 0.27, W * 0.065, H * 0.16, p.neonB, par, '24H');
    drawNeonSign(W * 0.885 + par * 26, H * 0.14, W * 0.07, H * 0.22, p.neonC, par, 'éºº');
    drawNeonSign(W * 0.8 + par * 20, H * 0.31, W * 0.055, H * 0.13, p.neonA, par, 'OPEN');

    // wet ground
    const gy = H * 0.76;
    const gg = ctx.createLinearGradient(0, gy, 0, H);
    gg.addColorStop(0, '#17101f'); gg.addColorStop(1, '#08060f');
    ctx.fillStyle = gg; ctx.fillRect(0, gy, W, H - gy);
    ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(0, gy, W, 2);

    // neon puddle reflections
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const refl = [[W * 0.07, p.neonA, 46], [W * 0.15, p.neonB, 36], [W * 0.91, p.neonC, 48], [W * 0.82, p.neonA, 34], [W * 0.5, p.warm, 80]];
    refl.forEach(([x, col, w], idx) => {
      for (let k = 0; k < 7; k++) {
        const yy = gy + 10 + k * (H * 0.032);
        const wob = Math.sin(t * 1.6 + idx + k * 0.8) * 6;
        const ww = w * (0.6 + k * 0.12) * (0.65 + 0.35 * s.neon / 100);
        ctx.fillStyle = 'rgba(' + col.join(',') + ',' + (0.12 * (1 - k / 8) * (0.5 + s.neon / 100)).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(x + par * 18 + wob, yy, ww, 3.2, 0, 0, 6.283); ctx.fill();
      }
    });
    ctx.restore();

    // stall structure
    const sx = W * 0.27 + par * 10, sw = W * 0.48, topY = H * 0.36, baseY = H * 0.78;
    ctx.fillStyle = p.wood;
    ctx.fillRect(sx + sw * 0.03, topY + H * 0.1, sw * 0.94, baseY - topY - H * 0.1);
    // warm interior
    const ig = ctx.createLinearGradient(0, topY + H * 0.12, 0, baseY);
    ig.addColorStop(0, 'rgba(255,172,92,.72)'); ig.addColorStop(1, 'rgba(120,58,36,.5)');
    ctx.fillStyle = ig; ctx.fillRect(sx + sw * 0.07, topY + H * 0.14, sw * 0.86, (baseY - topY) * 0.54);
    // counter
    ctx.fillStyle = '#3a201b';
    ctx.fillRect(sx + sw * 0.04, baseY - H * 0.16, sw * 0.92, H * 0.035);
    ctx.fillStyle = '#22120f';
    ctx.fillRect(sx + sw * 0.06, baseY - H * 0.125, sw * 0.88, H * 0.14);
    for (let i = 0; i < 4; i++) {
      const lx = sx + sw * 0.14 + i * sw * 0.22;
      ctx.fillStyle = 'rgba(255,214,150,.12)';
      ctx.fillRect(lx - 3, baseY - H * 0.12, 6, H * 0.12);
    }
    // awning
    const awY = topY + H * 0.08;
    ctx.fillStyle = p.awning[1];
    ctx.beginPath();
    ctx.moveTo(sx - W * 0.025, awY + H * 0.02);
    ctx.lineTo(sx + sw + W * 0.025, awY + H * 0.02);
    ctx.lineTo(sx + sw * 0.92, awY - H * 0.075);
    ctx.lineTo(sx + sw * 0.08, awY - H * 0.075);
    ctx.closePath(); ctx.fill();
    const stripes = 6;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? p.awning[0] : p.awning[1];
      const x0 = sx + sw * 0.08 + (sw * 0.84) * (i / stripes);
      const x1 = sx + sw * 0.08 + (sw * 0.84) * ((i + 1) / stripes);
      ctx.beginPath();
      ctx.moveTo(x0, awY - H * 0.075);
      ctx.lineTo(x1, awY - H * 0.075);
      ctx.lineTo(x1 + (i - stripes / 2) * 6, awY + H * 0.02);
      ctx.lineTo(x0 + (i - stripes / 2) * 6, awY + H * 0.02);
      ctx.closePath(); ctx.fill();
    }
    // noren curtains
    for (let i = 0; i < 4; i++) {
      const nx = sx + sw * 0.18 + i * sw * 0.17, nw = sw * 0.145, nh = H * 0.105;
      const sway = Math.sin(t * 1.3 + i * 0.5) * 2;
      ctx.fillStyle = '#2a2048';
      ctx.beginPath();
      ctx.moveTo(nx, awY + H * 0.02);
      ctx.lineTo(nx + nw, awY + H * 0.02);
      ctx.lineTo(nx + nw + sway, awY + H * 0.02 + nh);
      ctx.lineTo(nx + sway, awY + H * 0.02 + nh);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(238,234,255,.82)';
      ctx.font = '700 ' + Math.round(nh * 0.44) + 'px "Segoe UI", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('éºº', nx + nw / 2 + sway * 0.5, awY + H * 0.02 + nh * 0.52);
    }
    // hanging lanterns
    [[sx + sw * 0.05, awY + H * 0.05, 17], [sx + sw * 0.95, awY + H * 0.05, 17], [sx + sw * 0.52, awY - H * 0.06, 13]].forEach(([lx, ly, r]) => {
      ctx.strokeStyle = '#2a1714'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx, ly - r * 2); ctx.lineTo(lx, ly - r * 1.15); ctx.stroke();
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, r * 4);
      glow.addColorStop(0, 'rgba(255,160,80,.36)'); glow.addColorStop(1, 'rgba(255,160,80,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, r * 4, 0, 6.283); ctx.fill();
      ctx.save(); ctx.shadowColor = '#ff9f55'; ctx.shadowBlur = 24;
      ctx.fillStyle = '#ffb066';
      ctx.beginPath(); ctx.ellipse(lx, ly, r * 0.74, r * 1.05, 0, 0, 6.283); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#3a1a14';
      ctx.fillRect(lx - r * 0.45, ly - r * 1.15, r * 0.9, r * 0.2);
      ctx.fillRect(lx - r * 0.45, ly + r * 0.95, r * 0.9, r * 0.2);
    });
    // pots
    const potY = baseY - H * 0.16;
    [0.3, 0.52, 0.72].forEach((f, i) => {
      const px0 = sx + sw * f, pw = sw * 0.12;
      ctx.fillStyle = '#24222e';
      ctx.beginPath(); ctx.ellipse(px0, potY, pw / 2, pw * 0.28, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#4a4858';
      ctx.beginPath(); ctx.ellipse(px0, potY - pw * 0.16, pw / 2, pw * 0.1, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255,245,230,.2)';
      ctx.beginPath(); ctx.ellipse(px0, potY - pw * 0.16, pw * 0.38, pw * 0.06, 0, 0, 6.283); ctx.fill();
    });
    // steam rising
    const scount = Math.round(steam.length * s.steam / 100);
    for (let i = 0; i < scount; i++) {
      const sp = steam[i];
      sp.y -= sp.v * dt; sp.x += Math.sin(t * 0.8 + sp.ph) * 0.0006;
      if (sp.y < -0.1) { sp.y = 1.08; sp.x = 0.25 + Math.random() * 0.5; }
      const sxp = (0.28 + sp.x * 0.44) * W + par * 14;
      const syp = (0.42 + sp.y * 0.36) * H;
      const a = Math.sin(Math.min(1, Math.max(0, (1.1 - sp.y))) * Math.PI) * 0.09 * s.steam / 100;
      const grd = ctx.createRadialGradient(sxp, syp, 0, sxp, syp, sp.r * 2.4);
      grd.addColorStop(0, 'rgba(255,245,235,' + a.toFixed(3) + ')'); grd.addColorStop(1, 'rgba(255,245,235,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(sxp, syp, sp.r * 2.4, 0, 6.283); ctx.fill();
    }
    // cat on stool
    const catX = sx - sw * 0.06 + par * 16, catY = baseY - H * 0.02;
    ctx.fillStyle = '#2c1c1a'; ctx.fillRect(catX - 22, catY - 12, 44, 8);
    ctx.fillRect(catX - 18, catY - 4, 6, 36); ctx.fillRect(catX + 12, catY - 4, 6, 36);
    drawCat(catX, catY - 12, Math.min(W, H) / 470);

    // rain
    const rc = Math.round(drops.length * s.rain / 100);
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < rc; i++) {
      const d = drops[i];
      d.y += d.sp * dt * 1.5; d.x -= d.sp * dt * 0.34;
      if (d.y > 1.08) { d.y = -0.08; d.x = Math.random() * 1.2; }
      if (d.x < -0.05) d.x = 1.05;
      const rx = d.x * W + par * 20, ry = d.y * H;
      ctx.strokeStyle = 'rgba(190,220,255,' + d.a.toFixed(3) + ')';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - d.len * 0.34, ry + d.len); ctx.stroke();
    }
    ctx.restore();
    // splashes
    if (Math.random() < 0.5) splashes.push({ x: Math.random() * W, y: gy + Math.random() * (H - gy), r: 1, life: 1 });
    for (let i = splashes.length - 1; i >= 0; i--) {
      const sp = splashes[i]; sp.life -= dt * 2.4; sp.r += dt * 26;
      if (sp.life <= 0) { splashes.splice(i, 1); continue; }
      ctx.strokeStyle = 'rgba(200,225,255,' + (sp.life * 0.35).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, sp.r, sp.r * 0.3, 0, 0, 6.283); ctx.stroke();
    }
  }

  window.livelyPropertyListener = (name, value) => {
    if (name === 'rain') s.rain = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'steam') s.steam = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'neon') s.neon = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized rainy-night lo-fi sound (no audio files, CC0) ----
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.40, bar = 0;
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
      g.gain.linearRampToValueAtTime(gainVal, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function schedule() {
      if (!on) return;
      const chords = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63], [196, 246.94, 293.66, 349.23], [164.81, 196, 246.94, 293.66]];
      const notes = [523.25, 587.33, 659.25, 783.99, 880];
      chords[bar % 4].forEach(f => tone(f, 3.7, 0.03, 'triangle'));
      tone(chords[bar % 4][0] / 2, 3.7, 0.05, 'sine');
      if (bar % 2 === 0) tone(notes[(Math.random() * notes.length) | 0], 2.4, 0.022, 'sine', 1.6);
      bar++;
      timer = setTimeout(schedule, 3400);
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
        noiseLoop('lowpass', 1500, 0.14, 0.11, 0.035);
        noiseLoop('bandpass', 3100, 0.045, 0.17, 0.02);
        noiseLoop('lowpass', 2400, 0.01);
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
  setTimeout(() => { if (s.ambientSound) SoundEngine.setEnabled(true); }, 400);
  requestAnimationFrame(frame);
})();

