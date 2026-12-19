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

  const s = { weather: false, latitude: '40.71', longitude: '-74.01', scene: 0 };
  let cond = 'clear', temp = null, label = 'Preview: clear day', drops = [], clouds = [];
  const LABELS = { clear:'Clear sky', cloud:'Cloudy', rain:'Rain', snow:'Snow', storm:'Thunderstorm', fog:'Fog' };
  function onResize(){ drops = Array.from({length:220},()=>({x:Math.random(),y:Math.random(),v:.5+Math.random()}));
    clouds = Array.from({length:9},(_,i)=>({x:Math.random(),y:.06+Math.random()*.3,s:.7+Math.random(),v:.004+Math.random()*.008})); }
  async function fetchWeather(){
    if(!s.weather) return;
    try{
      const url='https://api.open-meteo.com/v1/forecast?latitude='+encodeURIComponent(s.latitude)+
        '&longitude='+encodeURIComponent(s.longitude)+'&current=temperature_2m,weather_code';
      const d=await (await fetch(url)).json();
      const code=d.current.weather_code; temp=Math.round(d.current.temperature_2m);
      cond = code===0?'clear':code<=3?'cloud':code===45||code===48?'fog':
        (code>=71&&code<=77)||code===85||code===86?'snow':code>=95?'storm':'rain';
      label=LABELS[cond];
    }catch(e){ label='Weather unavailable'; }
  }
  setInterval(fetchWeather, 15*60*1000);
  function draw(){
    const scenes=['clear','rain','snow','storm','sunset'];
    const mode = s.weather ? cond : scenes[s.scene];
    const skies={clear:['#38bdf8','#bae6fd'],cloud:['#64748b','#cbd5e1'],rain:['#334155','#64748b'],
      snow:['#7dd3fc','#e0f2fe'],storm:['#1e293b','#475569'],fog:['#94a3b8','#e2e8f0'],sunset:['#7c2d12','#f59e0b']};
    const sky=ctx.createLinearGradient(0,0,0,H);
    sky.addColorStop(0,skies[mode][0]); sky.addColorStop(1,skies[mode][1]);
    ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);
    if(mode==='clear'||mode==='sunset'){
      const sx=W*.78,sy=H*(mode==='sunset'?.55:.22);
      const g=ctx.createRadialGradient(sx,sy,0,sx,sy,180);
      g.addColorStop(0,'rgba(253,224,71,.95)'); g.addColorStop(1,'rgba(253,224,71,0)');
      ctx.fillStyle=g; ctx.beginPath(); ctx.arc(sx,sy,180,0,6.283); ctx.fill();
    }
    ctx.fillStyle='rgba(255,255,255,.85)';
    for(const c of clouds){ c.x=(c.x+c.v*.016)%1.2-.1;
      for(let i=0;i<4;i++){ ctx.beginPath();
        ctx.ellipse(c.x*W+i*46*c.s, c.y*H+Math.sin(i*2+t)*4, 52*c.s, 22*c.s, 0, 0, 6.283); ctx.fill(); } }
    ctx.fillStyle='#14532d';
    ctx.beginPath(); ctx.moveTo(0,H);
    for(let x=0;x<=W;x+=40) ctx.lineTo(x, H*.82-Math.sin(x*.004+2)*36);
    ctx.lineTo(W,H); ctx.fill();
    ctx.fillStyle='#166534';
    ctx.beginPath(); ctx.moveTo(0,H);
    for(let x=0;x<=W;x+=40) ctx.lineTo(x, H*.9-Math.sin(x*.005)*26);
    ctx.lineTo(W,H); ctx.fill();
    if(mode==='rain'||mode==='storm'){
      ctx.strokeStyle='rgba(186,230,253,.65)'; ctx.lineWidth=1.4; ctx.beginPath();
      for(const d of drops){ d.y=(d.y+d.v*.02)%1; const x=d.x*W,y=d.y*H;
        ctx.moveTo(x,y); ctx.lineTo(x-4,y+16); }
      ctx.stroke();
      if(mode==='storm' && Math.random()<.006){ ctx.fillStyle='rgba(255,255,220,.35)'; ctx.fillRect(0,0,W,H); }
    }
    if(mode==='snow'){ ctx.fillStyle='rgba(255,255,255,.9)';
      for(const d of drops){ d.y=(d.y+d.v*.004)%1;
        ctx.beginPath(); ctx.arc(d.x*W+Math.sin(t+d.x*9)*14, d.y*H, 2.4, 0, 6.283); ctx.fill(); } }
    if(mode==='fog'){ ctx.fillStyle='rgba(226,232,240,.35)';
      for(let i=0;i<5;i++) ctx.fillRect(0,H*(.45+i*.11)+Math.sin(t*.4+i)*8,W,44); }
    ctx.fillStyle='rgba(8,20,40,.55)';
    ctx.beginPath(); ctx.roundRect(34,34,330,104,20); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='700 44px "Segoe UI",sans-serif';
    ctx.fillText(temp!==null&&s.weather?temp+'°':'--°',58,92);
    ctx.font='600 19px "Segoe UI",sans-serif'; ctx.globalAlpha=.9;
    ctx.fillText(s.weather?label:'Preview: '+mode+' (enable live weather)',58,122);
    ctx.globalAlpha=1;
  }
  window.livelyPropertyListener=(name,value)=>{
    if(name==='weather'){ s.weather=!!value; fetchWeather(); }
    else if(name==='latitude'){ s.latitude=String(value); fetchWeather(); }
    else if(name==='longitude'){ s.longitude=String(value); fetchWeather(); }
    else if(name==='scene') s.scene=Number(value)||0;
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
