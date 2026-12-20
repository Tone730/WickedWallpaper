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
    { bg: '#020812', dot: '56,189,248', arc: '#22d3ee', node: '#e0f2fe', text: 'rgba(125,211,252,.75)' },
    { bg: '#020603', dot: '74,222,128', arc: '#4ade80', node: '#dcfce7', text: 'rgba(134,239,172,.75)' },
    { bg: '#0a0418', dot: '167,139,250', arc: '#c084fc', node: '#f5d0fe', text: 'rgba(196,181,253,.75)' }
  ];
  const s = { speed: 50, arcs: 60, palette: 0 };
  const CITIES = [
    [40.7, -74], [51.5, -0.12], [35.7, 139.7], [-33.9, 151.2], [55.8, 37.6],
    [19.1, 72.9], [-23.5, -46.6], [30, 31.2], [1.35, 103.8], [37.8, -122.4],
    [48.9, 2.35], [25.2, 55.3], [-26.2, 28], [59.3, 18.1], [43.7, -79.4]];
  let dots = [], arcs = [], nextArc = 0;
  function onResize() {
    dots = [];
    for (let lat = -72; lat <= 72; lat += 5.2) {
      const ring = Math.max(6, Math.round(46 * Math.cos(lat * Math.PI / 180)));
      for (let i = 0; i < ring; i++)
        dots.push({ lat, lon: (i / ring) * 360 - 180 + (lat % 10) });
    }
  }
  function project(lat, lon, rot, cx, cy, R) {
    const la = lat * Math.PI / 180, lo = (lon + rot) * Math.PI / 180;
    const x = Math.cos(la) * Math.sin(lo), y = Math.sin(la), z = Math.cos(la) * Math.cos(lo);
    const tilt = 0.36;
    const y2 = y * Math.cos(tilt) - z * Math.sin(tilt);
    const z2 = y * Math.sin(tilt) + z * Math.cos(tilt);
    return { x: cx + x * R, y: cy - y2 * R, z: z2 };
  }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) {
      const x = (i * 173.3) % W, y = (i * 97.7) % H;
      ctx.globalAlpha = 0.15 + 0.4 * Math.abs(Math.sin(t * 0.8 + i));
      ctx.fillStyle = '#e2e8f0'; ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    const cx = W * 0.5 + (px - 0.5) * 22, cy = H * 0.52, R = Math.min(W, H) * 0.37;
    const rot = t * (2 + s.speed * 0.16);
    const halo = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R * 1.35);
    halo.addColorStop(0, 'rgba(' + p.dot + ',.14)');
    halo.addColorStop(1, 'rgba(' + p.dot + ',0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.35, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(' + p.dot + ',.4)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.283); ctx.stroke();
    for (const d of dots) {
      const pt = project(d.lat, d.lon, rot, cx, cy, R);
      if (pt.z < -0.12) continue;
      ctx.globalAlpha = 0.16 + 0.72 * Math.max(0, pt.z);
      ctx.fillStyle = 'rgb(' + p.dot + ')';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 1.5 + pt.z * 0.9, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    nextArc -= dt;
    if (nextArc <= 0 && arcs.length < 14 * s.arcs / 100 + 1) {
      const a = CITIES[(Math.random() * CITIES.length) | 0];
      let b = CITIES[(Math.random() * CITIES.length) | 0];
      if (b !== a) arcs.push({ a, b, k: 0 });
      nextArc = 0.5 + Math.random() * 1.1;
    }
    arcs = arcs.filter(arc => arc.k < 1.5);
    ctx.lineWidth = 1.8;
    for (const arc of arcs) {
      arc.k += dt * 0.55;
      const pa = project(arc.a[0], arc.a[1], rot, cx, cy, R);
      const pb = project(arc.b[0], arc.b[1], rot, cx, cy, R);
      if (pa.z < -0.25 || pb.z < -0.25) continue;
      const mxp = (pa.x + pb.x) / 2, myp = (pa.y + pb.y) / 2;
      const lift = 1 + Math.hypot(pb.x - pa.x, pb.y - pa.y) / R * 0.34;
      const qx = cx + (mxp - cx) * lift, qy = cy + (myp - cy) * lift;
      const drawK = Math.min(1, arc.k);
      ctx.globalAlpha = arc.k > 1 ? Math.max(0, 1 - (arc.k - 1) * 2) : 0.9;
      ctx.strokeStyle = p.arc;
      ctx.save(); ctx.shadowColor = p.arc; ctx.shadowBlur = 8;
      ctx.beginPath();
      for (let i = 0; i <= 24 * drawK; i++) {
        const u = i / 24;
        const x = (1 - u) * (1 - u) * pa.x + 2 * (1 - u) * u * qx + u * u * pb.x;
        const y = (1 - u) * (1 - u) * pa.y + 2 * (1 - u) * u * qy + u * u * pb.y;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.restore();
      ctx.fillStyle = p.node;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 3, 0, 6.283); ctx.fill();
      if (arc.k >= 1) {
        ctx.beginPath(); ctx.arc(pb.x, pb.y, 3 + Math.sin(t * 6) * 1.2, 0, 6.283); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.font = '13px Consolas, monospace';
    ctx.fillStyle = p.text;
    const feed = ['node ' + (1000 + ((t * 7) | 0) % 9000) + ' :: handshake ok',
      'route via ' + CITIES[((t * 0.5) | 0) % CITIES.length].join(', '),
      'latency ' + (8 + ((t * 13) | 0) % 40) + 'ms  jitter 1ms',
      'packets ' + (12000 + ((t * 431) | 0) % 8000) + '  loss 0.0%'];
    feed.forEach((line, i) => ctx.fillText(line, W * 0.05, H * 0.86 + i * 20));
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'speed') s.speed = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'arcs') s.arcs = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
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
