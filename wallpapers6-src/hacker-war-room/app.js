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

  const s={speed:1,alerts:true};
  const logs=['> handshake ok','> node 7 synced','> scan complete: clean','> packet burst 4.2k',
    '> firewall holding','> trace blocked','> vault sealed','> uplink stable'];
  function panel(x,y,w,h,title){
    ctx.fillStyle='rgba(2,24,14,.82)'; ctx.strokeStyle='rgba(74,222,128,.5)'; ctx.lineWidth=1.4;
    ctx.beginPath(); ctx.roundRect(x,y,w,h,14); ctx.fill(); ctx.stroke();
    ctx.fillStyle='#4ade80'; ctx.font='700 13px Consolas,monospace';
    ctx.fillText(title,x+16,y+26);
  }
  function draw(){
    ctx.fillStyle='#010a05'; ctx.fillRect(0,0,W,H);
    ctx.strokeStyle='rgba(74,222,128,.08)';
    for(let x=0;x<W;x+=44){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke(); }
    for(let y=0;y<H;y+=44){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }
    const pw=W*.3, ph=H*.36;
    panel(W*.04,H*.07,pw,ph,'NETWORK TRAFFIC');
    ctx.strokeStyle='#22d3ee'; ctx.lineWidth=2.4; ctx.beginPath();
    for(let i=0;i<=60;i++){ const x=W*.06+i/60*pw*.86;
      const y=H*.07+ph*.62-Math.abs(Math.sin(i*.5+t*2.4*s.speed))*ph*.42;
      i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
    ctx.stroke();
    panel(W*.37,H*.07,pw,ph,'GLOBAL PINGS');
    for(let i=0;i<42;i++){
      const x=W*.39+((i*97)%Math.round(pw*.86)), y=H*.15+((i*57)%Math.round(ph*.68));
      const pulse=.4+.6*Math.abs(Math.sin(t*2+i));
      ctx.fillStyle='rgba(74,222,128,'+pulse+')';
      ctx.beginPath(); ctx.arc(x,y,3.4,0,6.283); ctx.fill();
      if(i%6===0){ ctx.strokeStyle='rgba(34,211,238,.35)';
        ctx.beginPath(); ctx.arc(x,y,10+((t*22+i*7)%26),0,6.283); ctx.stroke(); }
    }
    panel(W*.7,H*.07,W*.26,ph,'THREAT LEVEL');
    const threat=.5+.42*Math.sin(t*.7*s.speed);
    ctx.fillStyle='#052e16'; ctx.fillRect(W*.73,H*.2,W*.2,26);
    ctx.fillStyle=threat>.78?'#ef4444':threat>.55?'#f59e0b':'#22c55e';
    ctx.fillRect(W*.73,H*.2,W*.2*threat,26);
    ctx.fillStyle='#dcfce7'; ctx.font='800 30px Consolas,monospace';
    ctx.fillText(Math.round(threat*100)+'%',W*.73,H*.34);
    panel(W*.04,H*.5,W*.62,H*.42,'LIVE LOG');
    ctx.font='15px Consolas,monospace';
    const start=Math.floor(t*1.6*s.speed);
    for(let i=0;i<11;i++){
      ctx.fillStyle=i===10?'#bbf7d0':'rgba(134,239,172,.72)';
      ctx.fillText(logs[(start+i)%logs.length]+'  ['+((start+i)*7919%100000)+']',W*.07,H*.58+i*H*.033);
    }
    panel(W*.7,H*.5,W*.26,H*.42,'SYSTEMS');
    const sys=[['CPU',.45+.3*Math.sin(t*1.7)],['GPU',.6+.25*Math.cos(t*1.3)],
      ['RAM',.52+.12*Math.sin(t*.6)],['NET',.38+.34*Math.sin(t*2.2)]];
    sys.forEach(([name,v],i)=>{
      ctx.fillStyle='#86efac'; ctx.font='700 14px Consolas,monospace';
      ctx.fillText(name,W*.73,H*.6+i*H*.085);
      ctx.fillStyle='#052e16'; ctx.fillRect(W*.73,H*.615+i*H*.085,W*.2,12);
      ctx.fillStyle='#22c55e'; ctx.fillRect(W*.73,H*.615+i*H*.085,W*.2*Math.max(.05,Math.min(1,v)),12);
    });
    if(s.alerts && Math.sin(t*.7*s.speed)>.93){
      ctx.strokeStyle='rgba(239,68,68,.8)'; ctx.lineWidth=5; ctx.strokeRect(4,4,W-8,H-8);
    }
  }
  window.livelyPropertyListener=(name,value)=>{
    if(name==='speed') s.speed=Math.max(0,Number(value)||0);
    else if(name==='alerts') s.alerts=!!value;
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

  // ---- Performance governor: FPS cap + battery halve (toggleable) ----
  let fpsCap = 60, batteryHalve = true, onBattery = false, lastDraw = 0;
  if (navigator.getBattery) navigator.getBattery().then(b => {
    const upd = () => { onBattery = !b.charging; };
    b.addEventListener('chargingchange', upd); upd();
  }).catch(() => {});
  const _frame = frame;
  frame = now => {
    const cap = batteryHalve && onBattery ? Math.max(10, fpsCap / 2) : fpsCap;
    if (cap < 120 && now - lastDraw < 1000 / cap) { requestAnimationFrame(frame); return; }
    lastDraw = now;
    _frame(now);
  };
  const _listener = window.livelyPropertyListener;
  window.livelyPropertyListener = (name, value) => {
    if (name === 'fpsCap') { fpsCap = Math.max(10, Math.min(120, Number(value) || 60)); return; }
    if (name === 'batteryHalve') { batteryHalve = !!value; return; }
    if (_listener) _listener(name, value);
  };

  resize();
  requestAnimationFrame(frame);
})();
