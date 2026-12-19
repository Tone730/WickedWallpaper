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

  const s={trackTitle:'Wicked Mix',artist:'Your music',style:0,spin:true};
  let fft=new Array(128).fill(0), level=0;
  window.livelyAudioListener=data=>{
    if(!data||!data.length) return;
    fft=Array.from(data).slice(0,128);
    level=fft.reduce((a,b)=>a+b,0)/fft.length;
  };
  function draw(){
    const g=ctx.createRadialGradient(W/2,H/2,0,W/2,H/2,Math.max(W,H)*.7);
    g.addColorStop(0,'#2e1065'); g.addColorStop(.55,'#150830'); g.addColorStop(1,'#07020f');
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    const cx=W/2, cy=H*.44, R=Math.min(W,H)*.21*(1+Math.min(.12,level*.5));
    const idle = level<.004;
    const val=i=> idle ? .25+.2*Math.sin(t*2+i*.35) : Math.min(1,fft[i]*2.4);
    if(s.style===0){
      for(let i=0;i<96;i++){ const a=i/96*6.283, v=val(i%128);
        ctx.strokeStyle='hsl('+(280+i*1.4)+',90%,'+(58+v*22)+'%)'; ctx.lineWidth=4;
        ctx.beginPath();
        ctx.moveTo(cx+Math.cos(a)*(R+18),cy+Math.sin(a)*(R+18));
        ctx.lineTo(cx+Math.cos(a)*(R+18+v*R*.75),cy+Math.sin(a)*(R+18+v*R*.75));
        ctx.stroke(); }
    } else if(s.style===1){
      const bw=W/72;
      for(let i=0;i<72;i++){ const v=val(Math.floor(i/72*127));
        ctx.fillStyle='hsl('+(190+i*2.2)+',90%,60%)';
        ctx.beginPath(); ctx.roundRect(i*bw+2,H-v*H*.5,bw-4,v*H*.5,5); ctx.fill(); }
    } else {
      ctx.strokeStyle='#22d3ee'; ctx.lineWidth=3.5; ctx.beginPath();
      for(let i=0;i<128;i++){ const x=i/127*W, y=cy+Math.sin(i*.4+t*3)*val(i)*H*.2;
        i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
      ctx.stroke();
    }
    const disc=ctx.createRadialGradient(cx-R*.3,cy-R*.3,R*.1,cx,cy,R);
    disc.addColorStop(0,'#3b0764'); disc.addColorStop(.7,'#111827'); disc.addColorStop(1,'#000');
    ctx.fillStyle=disc; ctx.beginPath(); ctx.arc(cx,cy,R,0,6.283); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.14)';
    for(let r=R*.45;r<R;r+=R*.13){ ctx.beginPath(); ctx.arc(cx,cy,r,0,6.283); ctx.stroke(); }
    const label=ctx.createLinearGradient(cx-R*.34,cy-R*.34,cx+R*.34,cy+R*.34);
    label.addColorStop(0,'#db2777'); label.addColorStop(1,'#7c3aed');
    ctx.fillStyle=label; ctx.beginPath(); ctx.arc(cx,cy,R*.34,0,6.283); ctx.fill();
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(cx,cy,R*.055,0,6.283); ctx.fill();
    if(s.spin){ const a=t*.9;
      ctx.fillStyle='rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.arc(cx+Math.cos(a)*R*.8,cy+Math.sin(a)*R*.8,4,0,6.283); ctx.fill(); }
    ctx.textAlign='center'; ctx.fillStyle='#fff';
    ctx.font='800 '+Math.round(Math.min(W,H)*.045)+'px "Segoe UI",sans-serif';
    ctx.fillText(s.trackTitle||'Now Playing',cx,H*.82);
    ctx.font='600 '+Math.round(Math.min(W,H)*.026)+'px "Segoe UI",sans-serif';
    ctx.globalAlpha=.75; ctx.fillText(s.artist||'',cx,H*.875); ctx.globalAlpha=1;
    ctx.textAlign='left';
  }
  window.livelyPropertyListener=(name,value)=>{
    if(name==='trackTitle') s.trackTitle=String(value);
    else if(name==='artist') s.artist=String(value);
    else if(name==='style') s.style=Number(value)||0;
    else if(name==='spin') s.spin=!!value;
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
