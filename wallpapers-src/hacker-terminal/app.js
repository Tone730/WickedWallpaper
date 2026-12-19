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
    { bg: '#020603', fg: '#4ade80', dim: 'rgba(74,222,128,.55)', bright: '#dcfce7', accent: '#22d3ee' },
    { bg: '#0d0702', fg: '#fbbf24', dim: 'rgba(251,191,36,.55)', bright: '#fef3c7', accent: '#f97316' },
    { bg: '#020617', fg: '#38bdf8', dim: 'rgba(56,189,248,.55)', bright: '#e0f2fe', accent: '#a78bfa' }
  ];
  const s = { speed: 50, palette: 0, scanlines: true };
  const LINES = [
    '$ wicked --scan --deep ./target', '[ok] handshake complete ......... 12ms',
    '$ nmap -sV 192.168.1.0/24', '  22/tcp open  ssh', '  443/tcp open https',
    '$ ./exploit --check', '[*] probing services...', '[+] 3 services fingerprinted',
    '$ hashcat -m 0 hashes.txt wordlist', '  progress [########------] 57%',
    '$ tail -f /var/log/auth.log', '  session opened for user wicked',
    '$ python3 recon.py --stealth', '[*] mapping routes...', '[+] 14 hosts alive',
    '$ openssl s_client -connect host:443', '  verify return code: 0 (ok)',
    '$ ./tunnel --up', '[ok] encrypted tunnel established',
    '0x0000  7f 45 4c 46 02 01 01 00  00 00 00 00 00 00 00 00',
    '0x0010  02 00 3e 00 01 00 00 00  78 5a 40 00 00 00 00 00',
    '$ whoami', '  wicked', '$ uptime', '  up 13:37, load average: 0.42',
    '[*] rotating proxies... done', '[+] trace complete: clean'
  ];
  let lines = [], current = '', lineIdx = 0, charTimer = 0, lineTimer = 0;
  function onResize() { lines = []; current = ''; }
  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * 0.75);
    glow.addColorStop(0, 'rgba(255,255,255,.045)');
    glow.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    const font = Math.max(14, Math.round(Math.min(W, H) / 34));
    const lh = font * 1.55, maxLines = Math.floor((H * 0.84) / lh);
    charTimer += dt * (6 + s.speed * 0.9);
    while (charTimer > 1) {
      charTimer -= 1;
      const target = LINES[lineIdx % LINES.length];
      if (current.length < target.length) {
        current += target[current.length];
      } else {
        lineTimer += 1;
        if (lineTimer > 9) {
          lines.push(current);
          if (lines.length > maxLines) lines.shift();
          current = ''; lineIdx += 1; lineTimer = 0;
        }
      }
    }
    ctx.font = font + 'px Consolas, "Cascadia Mono", monospace';
    ctx.textBaseline = 'top';
    const x0 = W * 0.07, y0 = H * 0.09;
    ctx.fillStyle = p.dim;
    ctx.fillText('wicked@terminal: ~/ops', x0, y0 - lh * 1.2);
    lines.forEach((line, i) => {
      ctx.fillStyle = line.startsWith('$') ? p.bright : line.includes('[+]') || line.includes('[ok]') ? p.accent : p.fg;
      ctx.globalAlpha = 0.35 + 0.65 * (i + 1) / Math.max(1, lines.length);
      ctx.fillText(line, x0, y0 + i * lh);
    });
    ctx.globalAlpha = 1;
    const cy = y0 + lines.length * lh;
    ctx.fillStyle = current.startsWith('$') ? p.bright : p.fg;
    ctx.fillText(current, x0, cy);
    if (Math.sin(t * 4.4) > 0) {
      const cw = ctx.measureText(current).width;
      ctx.fillStyle = p.fg;
      ctx.fillRect(x0 + cw + 3, cy + 2, font * 0.58, font * 1.05);
    }
    const barW = W * 0.3, barX = W - barW - W * 0.06, barY = H * 0.1;
    ctx.fillStyle = p.dim;
    ctx.fillText('SYS', barX, barY - lh);
    ['CPU', 'MEM', 'NET', 'GPU'].forEach((label, i) => {
      const v = 0.35 + 0.3 * Math.sin(t * (0.7 + i * 0.23) + i * 2.2) + 0.18 * Math.sin(t * 2.7 + i);
      const y = barY + i * lh * 1.35;
      ctx.fillStyle = p.dim; ctx.fillText(label, barX, y);
      ctx.strokeStyle = p.dim; ctx.lineWidth = 1;
      ctx.strokeRect(barX + font * 3.4, y + 2, barW - font * 3.4, font * 0.72);
      ctx.fillStyle = v > 0.78 ? p.accent : p.fg;
      ctx.fillRect(barX + font * 3.4 + 2, y + 4, (barW - font * 3.4 - 4) * Math.max(0.03, Math.min(1, v)), font * 0.72 - 4);
    });
    if (s.scanlines) {
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.6);
      const sweep = ((t * 0.07) % 1.3) * H;
      ctx.fillStyle = 'rgba(255,255,255,.035)';
      ctx.fillRect(0, sweep, W, H * 0.09);
    }
    ctx.textBaseline = 'alphabetic';
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'speed') s.speed = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
    else if (name === 'scanlines') s.scanlines = !!value;
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'keys';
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
