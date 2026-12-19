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
    { bg: '#02120a', trace: 'rgba(22,101,52,.85)', pulse: '#34d399', chip: '#052e1b', chipEdge: '#10b981', text: 'rgba(167,243,208,.8)' },
    { bg: '#020a1c', trace: 'rgba(30,64,175,.85)', pulse: '#38bdf8', chip: '#0a1f44', chipEdge: '#2563eb', text: 'rgba(191,219,254,.8)' },
    { bg: '#140b04', trace: 'rgba(146,64,14,.85)', pulse: '#f59e0b', chip: '#2a1708', chipEdge: '#d97706', text: 'rgba(254,215,170,.8)' }
  ];
  const s = { speed: 50, density: 60, palette: 0 };
  let traces = [], chips = [];
  function onResize() {
    const grid = Math.max(34, Math.min(W, H) / 16);
    traces = [];
    let seed = 13579;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 90; i++) {
      let x = Math.round(rand() * W / grid) * grid;
      let y = Math.round(rand() * H / grid) * grid;
      const pts = [[x, y]];
      const segs = 3 + (rand() * 5 | 0);
      for (let j = 0; j < segs; j++) {
        if (rand() < 0.5) x += (rand() < 0.5 ? -1 : 1) * grid * (1 + (rand() * 4 | 0));
        else y += (rand() < 0.5 ? -1 : 1) * grid * (1 + (rand() * 4 | 0));
        pts.push([x, y]);
      }
      let len = 0;
      for (let j = 1; j < pts.length; j++) len += Math.abs(pts[j][0] - pts[j - 1][0]) + Math.abs(pts[j][1] - pts[j - 1][1]);
      traces.push({ pts, len, ph: rand() });
    }
    chips = [
      { x: 0.5, y: 0.5, w: 0.17, label: 'WICKED-01' },
      { x: 0.18, y: 0.26, w: 0.1, label: 'MEM' },
      { x: 0.82, y: 0.3, w: 0.11, label: 'GPU' },
      { x: 0.24, y: 0.78, w: 0.12, label: 'NET' },
      { x: 0.8, y: 0.76, w: 0.1, label: 'I/O' }];
  }
  function pointAt(trace, dist) {
    let d = dist;
    for (let j = 1; j < trace.pts.length; j++) {
      const [x1, y1] = trace.pts[j - 1], [x2, y2] = trace.pts[j];
      const seg = Math.abs(x2 - x1) + Math.abs(y2 - y1);
      if (d <= seg) {
        const k = seg === 0 ? 0 : d / seg;
        return [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k];
      }
      d -= seg;
    }
    return trace.pts[trace.pts.length - 1];
  }
  function draw() {
    const p = palettes[s.palette] || palettes[0];
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
    const count = Math.round(traces.length * s.density / 100);
    ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
    for (let i = 0; i < count; i++) {
      const tr = traces[i];
      ctx.strokeStyle = p.trace;
      ctx.beginPath();
      tr.pts.forEach((pt, j) => j === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1]));
      ctx.stroke();
      ctx.fillStyle = p.trace;
      [tr.pts[0], tr.pts[tr.pts.length - 1]].forEach(pt => {
        ctx.beginPath(); ctx.arc(pt[0], pt[1], 4.4, 0, 6.283); ctx.fill();
      });
    }
    for (let i = 0; i < count; i++) {
      const tr = traces[i];
      const cycle = (t * (0.05 + s.speed * 0.004) + tr.ph) % 1;
      const head = cycle * (tr.len + 130);
      ctx.save();
      ctx.shadowColor = p.pulse; ctx.shadowBlur = 12;
      ctx.strokeStyle = p.pulse; ctx.lineWidth = 3;
      ctx.beginPath();
      let started = false;
      for (let d = Math.max(0, head - 110); d <= Math.min(tr.len, head); d += 9) {
        const [x, y] = pointAt(tr, d);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      if (started) ctx.stroke();
      ctx.restore();
    }
    for (const chip of chips) {
      const cw = chip.w * W, ch = cw * 0.72;
      const cx = chip.x * W + (px - 0.5) * 10, cy = chip.y * H;
      ctx.fillStyle = p.chip;
      ctx.strokeStyle = p.chipEdge; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(cx - cw / 2, cy - ch / 2, cw, ch, 8); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = p.chipEdge; ctx.lineWidth = 3;
      const pins = Math.max(4, Math.round(cw / 22));
      for (let i = 0; i < pins; i++) {
        const pxp = cx - cw / 2 + (i + 0.5) * cw / pins;
        ctx.beginPath();
        ctx.moveTo(pxp, cy - ch / 2); ctx.lineTo(pxp, cy - ch / 2 - 12);
        ctx.moveTo(pxp, cy + ch / 2); ctx.lineTo(pxp, cy + ch / 2 + 12);
        ctx.stroke();
      }
      ctx.fillStyle = p.text;
      ctx.font = '600 ' + Math.max(11, cw * 0.11) + 'px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(chip.label, cx, cy + 4);
      ctx.textAlign = 'left';
      ctx.save(); ctx.shadowColor = p.pulse; ctx.shadowBlur = 16;
      ctx.fillStyle = p.pulse;
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 3 + chip.x * 9);
      ctx.beginPath(); ctx.arc(cx + cw / 2 - 13, cy - ch / 2 + 13, 4, 0, 6.283); ctx.fill();
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'speed') s.speed = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'density') s.density = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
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
