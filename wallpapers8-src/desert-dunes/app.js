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

  const s={wind:55,sun:60};
  let grains=[];
  function onResize(){ grains=Array.from({length:200},()=>({x:Math.random(),y:.45+Math.random()*.5,v:.5+Math.random()})); }
  function dune(baseY,amp,color,phase){
    ctx.fillStyle=color; ctx.beginPath(); ctx.moveTo(0,H);
    for(let x=0;x<=W;x+=30) ctx.lineTo(x,baseY-Math.sin(x*.0028+phase)*amp-Math.sin(x*.008+phase*2)*amp*.22);
    ctx.lineTo(W,H); ctx.fill();
  }
  function draw(){
    const sky=ctx.createLinearGradient(0,0,0,H*.7);
    sky.addColorStop(0,'#7c2d12'); sky.addColorStop(.6,'#ea580c'); sky.addColorStop(1,'#fbbf24');
    ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);
    const sr=Math.min(W,H)*(.1+s.sun/100*.22);
    const g=ctx.createRadialGradient(W*.68,H*.4,0,W*.68,H*.4,sr*2.4);
    g.addColorStop(0,'rgba(254,243,199,.95)'); g.addColorStop(1,'rgba(254,243,199,0)');
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#fef3c7'; ctx.beginPath(); ctx.arc(W*.68,H*.4,sr,0,6.283); ctx.fill();
    dune(H*.68,54,'#b45309',1.2);
    dune(H*.8,44,'#92400e',3.4);
    dune(H*.93,34,'#78350f',5.1);
    ctx.fillStyle='#451a03';
    for(let i=0;i<4;i++){
      const x=((W*.15+i*74+t*14)%(W+240))-120, y=H*.8-Math.sin(x*.0028+3.4)*44-16;
      ctx.beginPath(); ctx.ellipse(x,y,20,9,0,0,6.283); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x+18,y-10,8,6,-.5,0,6.283); ctx.fill();
      ctx.fillRect(x-14,y+4,4,15); ctx.fillRect(x+10,y+4,4,15);
    }
    const n=Math.round(grains.length*s.wind/100);
    ctx.strokeStyle='rgba(253,224,171,.55)'; ctx.lineWidth=1.4; ctx.beginPath();
    for(let i=0;i<n;i++){ const gr=grains[i];
      gr.x=(gr.x+gr.v*.004)%1;
      ctx.moveTo(gr.x*W,gr.y*H+Math.sin(t*2+gr.x*9)*5);
      ctx.lineTo(gr.x*W+26,gr.y*H+Math.sin(t*2+gr.x*9)*5-3); }
    ctx.stroke();
  }
  window.livelyPropertyListener=(name,value)=>{
    if(name==='wind') s.wind=Math.max(0,Math.min(100,Number(value)||0));
    else if(name==='sun') s.sun=Math.max(10,Math.min(100,Number(value)||60));
  };

  // ---- Original synthesized ambient sound (no audio files, CC0) ----
  // Toggle in the customize panel: ambientSound + soundVolume.
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.4;
    const MODE = 'ocean';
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
