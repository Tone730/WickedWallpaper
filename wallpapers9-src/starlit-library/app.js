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
    { wall: ['#1c1014', '#2a1718', '#38201c'], shelf: '#24120f', shelfEdge: '#4a2a20', back: '#140b0c', books: [[142, 52, 56], [52, 90, 120], [176, 132, 62], [88, 58, 120], [62, 112, 92], [150, 86, 52], [116, 44, 76], [46, 108, 116]], window: ['#0a1330', '#1a2b5c', '#33487a'], rain: '180,214,255', lamp: [255, 198, 108], lampCore: [255, 234, 180], rug: '#5a2230', wood: '#42281c', star: '#fff4d6', bookGlow: [255, 196, 120], moon: '#fff2cc' },
    { wall: ['#1a0c18', '#2e1226', '#421a2c'], shelf: '#2a1220', shelfEdge: '#58303a', back: '#180a12', books: [[170, 62, 92], [100, 62, 130], [188, 118, 96], [62, 96, 130], [146, 82, 64], [80, 52, 110], [196, 146, 86], [120, 50, 84]], window: ['#1c1032', '#3a2058', '#613878'], rain: '220,196,255', lamp: [255, 178, 120], lampCore: [255, 230, 200], rug: '#6a2a44', wood: '#482a26', star: '#fff0e0', bookGlow: [255, 160, 150], moon: '#ffe6e0' },
    { wall: ['#0c1a16', '#122822', '#18362c'], shelf: '#10201b', shelfEdge: '#2e5244', back: '#08120f', books: [[56, 122, 98], [150, 116, 62], [48, 92, 112], [124, 62, 72], [84, 112, 66], [58, 72, 118], [168, 132, 86], [72, 132, 118]], window: ['#071a24', '#0e3a4a', '#1c5a64'], rain: '170,236,240', lamp: [255, 208, 120], lampCore: [255, 240, 196], rug: '#284a3e', wood: '#2e2c1e', star: '#f2fff8', bookGlow: [170, 240, 200], moon: '#f4fff4' }
  ];
  const s = { rain: 60, floatingBooks: 65, candleGlow: 75, palette: 0, ambientSound: false, soundVolume: 38 };
  let drops = [], floaters = [], dust = [], sparks = [], rainStreaks = [];

  function onResize() {
    drops = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), len: 6 + Math.random() * 16, sp: 0.5 + Math.random() * 0.9, a: 0.25 + Math.random() * 0.4 }));
    rainStreaks = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random(), len: 10 + Math.random() * 26, sp: 1.2 + Math.random() * 1.2, a: 0.1 + Math.random() * 0.25 }));
    floaters = Array.from({ length: 9 }, (_, i) => ({
      cx: 0.12 + Math.random() * 0.76, cy: 0.2 + Math.random() * 0.48, ax: 0.05 + Math.random() * 0.08, ay: 0.04 + Math.random() * 0.05,
      ph: Math.random() * 6.28, sp: 0.18 + Math.random() * 0.24, rot: (Math.random() - 0.5) * 0.8, vr: (Math.random() - 0.5) * 0.25,
      w: 24 + Math.random() * 20, h: 16 + Math.random() * 10, ci: i % 8, open: Math.random() > 0.5, page: Math.random() * 6.28
    }));
    dust = Array.from({ length: 55 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, ph: Math.random() * 6.28, v: 0.005 + Math.random() * 0.012 }));
    sparks = [];
  }

  function drawWindow(p, par, parY) {
    const wx = W * 0.275 + par * 12, wy = H * 0.08 + parY * 6, ww = W * 0.46, wh = H * 0.62;
    ctx.save();
    // outer gothic arch path
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    ctx.lineTo(wx, wy + wh * 0.28);
    ctx.quadraticCurveTo(wx, wy + wh * 0.05, wx + ww * 0.5, wy);
    ctx.quadraticCurveTo(wx + ww, wy + wh * 0.05, wx + ww, wy + wh * 0.28);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
    wg.addColorStop(0, p.window[0]); wg.addColorStop(0.55, p.window[1]); wg.addColorStop(1, p.window[2]);
    ctx.fillStyle = wg; ctx.fill();
    ctx.clip();

    // stars and moon
    for (let i = 0; i < 48; i++) {
      const sx = wx + ((i * 97) % 100) / 100 * ww, sy = wy + ((i * 53) % 100) / 100 * wh * 0.55;
      const tw = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.3));
      ctx.fillStyle = 'rgba(235,242,255,' + (tw * (1 - ((i * 53) % 100) / 130)).toFixed(3) + ')';
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    const moonX = wx + ww * 0.68 + par * 16, moonY = wy + wh * 0.24 + parY * 8, moonR = Math.min(W, H) * 0.052;
    const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 5);
    halo.addColorStop(0, 'rgba(255,244,214,.28)'); halo.addColorStop(1, 'rgba(255,244,214,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(moonX, moonY, moonR * 5, 0, 6.283); ctx.fill();
    ctx.save(); ctx.shadowColor = p.moon; ctx.shadowBlur = 26;
    ctx.fillStyle = p.moon; ctx.beginPath(); ctx.arc(moonX, moonY, moonR, 0, 6.283); ctx.fill(); ctx.restore();

    // distant rooftops
    ctx.fillStyle = 'rgba(4,6,18,.55)';
    for (let i = 0; i < 7; i++) {
      const bw = ww * (0.12 + ((i * 7) % 4) * 0.025), bh = wh * (0.06 + ((i * 5) % 5) * 0.02);
      ctx.fillRect(wx + i * ww * 0.145 - 4, wy + wh * 0.9 - bh, bw, bh + 10);
    }

    // drops running down glass
    const dc = Math.round(drops.length * s.rain / 100);
    for (let i = 0; i < dc; i++) {
      const d = drops[i];
      d.y += d.sp * dt * 0.25; d.x += Math.sin(t * 0.6 + i) * 0.0002;
      if (d.y > 1.02) { d.y = -0.04; d.x = Math.random(); }
      const dx = wx + d.x * ww, dy = wy + d.y * wh;
      ctx.strokeStyle = 'rgba(' + p.rain + ',' + d.a.toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 1.5, dy + d.len); ctx.stroke();
      ctx.fillStyle = 'rgba(' + p.rain + ',' + (d.a * 1.4).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(dx - 1.5, dy + d.len, 1.6, 0, 6.283); ctx.fill();
    }
    // thin diagonal rain outside
    const rc = Math.round(rainStreaks.length * s.rain / 100);
    for (let i = 0; i < rc; i++) {
      const r = rainStreaks[i];
      r.y += r.sp * dt; r.x -= r.sp * dt * 0.3;
      if (r.y > 1.08) { r.y = -0.08; r.x = Math.random() * 1.25; }
      const rx = wx + r.x * ww, ry = wy + r.y * wh;
      ctx.strokeStyle = 'rgba(' + p.rain + ',' + r.a.toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - r.len * 0.3, ry + r.len); ctx.stroke();
    }
    ctx.restore();

    // arch frame
    ctx.save();
    ctx.strokeStyle = '#4a2c1e'; ctx.lineWidth = Math.max(7, W * 0.009);
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    ctx.lineTo(wx, wy + wh * 0.28);
    ctx.quadraticCurveTo(wx, wy + wh * 0.05, wx + ww * 0.5, wy);
    ctx.quadraticCurveTo(wx + ww, wy + wh * 0.05, wx + ww, wy + wh * 0.28);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.stroke();
    // mullions
    ctx.lineWidth = Math.max(5, W * 0.006);
    ctx.beginPath(); ctx.moveTo(wx + ww * 0.5, wy + 4); ctx.lineTo(wx + ww * 0.5, wy + wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wx, wy + wh * 0.42); ctx.lineTo(wx + ww, wy + wh * 0.42); ctx.stroke();
    ctx.lineWidth = Math.max(3, W * 0.004);
    ctx.beginPath(); ctx.moveTo(wx + ww * 0.25, wy + wh * 0.16); ctx.lineTo(wx + ww * 0.25, wy + wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wx + ww * 0.75, wy + wh * 0.16); ctx.lineTo(wx + ww * 0.75, wy + wh); ctx.stroke();
    // windowsill
    ctx.fillStyle = '#2c1812'; ctx.fillRect(wx - W * 0.025, wy + wh, ww + W * 0.05, Math.max(10, H * 0.024));
    ctx.fillStyle = p.shelfEdge; ctx.fillRect(wx - W * 0.025, wy + wh, ww + W * 0.05, 3);
    ctx.restore();
  }

  function drawShelves(p, side, par) {
    const shelfW = W * 0.235;
    const x0 = side === 0 ? 0 + par * -6 : W - shelfW + par * 6;
    // side case
    ctx.fillStyle = p.shelf;
    ctx.fillRect(x0, 0, shelfW, H);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(side === 0 ? shelfW - 8 : x0, 0, 8, H);
    const rows = 5, rowH = H / rows;
    for (let r = 0; r < rows; r++) {
      const y0 = r * rowH + H * 0.035;
      const bh = rowH * 0.77;
      // compartment back
      ctx.fillStyle = p.back;
      ctx.fillRect(x0 + shelfW * 0.05, y0, shelfW * 0.9, bh);
      ctx.fillStyle = 'rgba(255,255,255,.035)';
      ctx.fillRect(x0 + shelfW * 0.05, y0, shelfW * 0.9, 4);
      // books
      let bx = x0 + shelfW * 0.075;
      let k = 0;
      while (bx < x0 + shelfW * 0.925) {
        const seed = (r * 31 + k * 17 + side * 53) % 97;
        const bw = shelfW * (0.038 + (seed % 5) * 0.008);
        const bhh = bh * (0.56 + (seed % 7) * 0.055);
        const col = p.books[(seed + r) % p.books.length];
        const lean = (seed % 11 === 0) ? 0.16 : 0;
        ctx.save();
        ctx.translate(bx, y0 + bh);
        ctx.rotate(lean);
        ctx.fillStyle = 'rgb(' + col.join(',') + ')';
        ctx.fillRect(0, -bhh, bw, bhh);
        ctx.fillStyle = 'rgba(255,255,255,.14)';
        ctx.fillRect(0, -bhh, bw * 0.22, bhh);
        ctx.fillStyle = 'rgba(0,0,0,.18)';
        ctx.fillRect(bw * 0.78, -bhh, bw * 0.22, bhh);
        // spine bands
        ctx.fillStyle = 'rgba(255,230,180,.35)';
        ctx.fillRect(0, -bhh * 0.82, bw, 2);
        ctx.fillRect(0, -bhh * 0.2, bw, 2);
        if (seed % 4 === 0) {
          ctx.fillStyle = 'rgba(255,240,210,.5)';
          ctx.fillRect(bw * 0.28, -bhh * 0.6, bw * 0.44, bhh * 0.18);
        }
        ctx.restore();
        bx += bw + 1.5;
        k++;
        if (bx > x0 + shelfW * 0.925) break;
      }
      // shelf plank
      ctx.fillStyle = p.shelfEdge;
      ctx.fillRect(x0 + shelfW * 0.03, y0 + bh, shelfW * 0.94, Math.max(5, H * 0.012));
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.fillRect(x0 + shelfW * 0.03, y0 + bh + Math.max(5, H * 0.012), shelfW * 0.94, 3);
    }
    // vertical pillar edge
    ctx.fillStyle = p.shelfEdge;
    ctx.fillRect(side === 0 ? shelfW - 6 : x0, 0, 6, H);
  }

  function drawLampAndDesk(p, par, parY) {
    const deskY = H * 0.78 + parY * 6;
    // desk top
    const dx = W * 0.25 + par * 8, dw = W * 0.5;
    ctx.fillStyle = p.wood;
    ctx.fillRect(dx, deskY, dw, H * 0.045);
    ctx.fillStyle = 'rgba(255,220,160,.12)';
    ctx.fillRect(dx, deskY, dw, 4);
    ctx.fillStyle = '#241410';
    ctx.fillRect(dx + dw * 0.05, deskY + H * 0.045, W * 0.018, H * 0.2);
    ctx.fillRect(dx + dw * 0.9, deskY + H * 0.045, W * 0.018, H * 0.2);
    // desk apron
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(dx + W * 0.02, deskY + H * 0.03, dw - W * 0.04, H * 0.018);

    // open book on desk
    const bx = W * 0.47 + par * 10, by = deskY - H * 0.004;
    ctx.fillStyle = '#f0e2c2';
    ctx.beginPath(); ctx.moveTo(bx - W * 0.055, by); ctx.quadraticCurveTo(bx - W * 0.025, by - H * 0.028, bx, by - H * 0.004); ctx.quadraticCurveTo(bx + W * 0.025, by - H * 0.028, bx + W * 0.055, by); ctx.lineTo(bx + W * 0.042, by + H * 0.014); ctx.quadraticCurveTo(bx + W * 0.02, by - H * 0.004, bx, by + H * 0.014); ctx.quadraticCurveTo(bx - W * 0.02, by - H * 0.004, bx - W * 0.042, by + H * 0.014); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,48,.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(bx, by - H * 0.003); ctx.lineTo(bx, by + H * 0.013); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,60,48,.22)';
    for (let i = 0; i < 3; i++) {
      const yy = by - H * 0.012 + i * H * 0.005;
      ctx.beginPath(); ctx.moveTo(bx - W * 0.036, yy + i * 2); ctx.quadraticCurveTo(bx - W * 0.02, yy - 3, bx - W * 0.008, yy + 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + W * 0.008, yy + 3); ctx.quadraticCurveTo(bx + W * 0.02, yy - 3, bx + W * 0.036, yy + i * 2); ctx.stroke();
    }

    // candle cluster
    const cands = [[W * 0.36, 0.06, 0.014], [W * 0.385, 0.042, 0.012], [W * 0.63, 0.07, 0.016], [W * 0.655, 0.036, 0.011]];
    const glow = s.candleGlow / 100;
    // warm pool of light across desk
    const pool = ctx.createRadialGradient(W * 0.5 + par * 8, deskY - H * 0.02, 10, W * 0.5 + par * 8, deskY - H * 0.02, W * 0.24);
    pool.addColorStop(0, 'rgba(' + p.lamp.join(',') + ',' + (0.2 * glow).toFixed(3) + ')'); pool.addColorStop(1, 'rgba(' + p.lamp.join(',') + ',0)');
    ctx.fillStyle = pool; ctx.beginPath(); ctx.ellipse(W * 0.5 + par * 8, deskY - H * 0.004, W * 0.22, H * 0.06, 0, 0, 6.283); ctx.fill();

    cands.forEach(([cx0, ch, cw], i) => {
      const flick = 0.82 + 0.18 * Math.sin(t * 9 + i * 2.3) + 0.06 * Math.sin(t * 23 + i);
      const cx = cx0 + par * 14, base = deskY + 2, height = H * ch * 0.62;
      // holder
      ctx.fillStyle = '#7a5a32';
      ctx.beginPath(); ctx.ellipse(cx, base, cw * W * 1.5, cw * W * 0.45, 0, 0, 6.283); ctx.fill();
      // candle
      ctx.fillStyle = '#f4e6cc';
      ctx.fillRect(cx - cw * W * 0.5, base - height, cw * W, height);
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      ctx.fillRect(cx - cw * W * 0.42, base - height, cw * W * 0.24, height);
      // flame halo
      const fy = base - height - H * 0.018;
      const fr = H * 0.04 * glow * flick;
      const fg = ctx.createRadialGradient(cx, fy, 1, cx, fy, fr * 2.6);
      fg.addColorStop(0, 'rgba(' + p.lampCore.join(',') + ',' + (0.42 * glow).toFixed(3) + ')');
      fg.addColorStop(0.4, 'rgba(' + p.lamp.join(',') + ',' + (0.16 * glow).toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(' + p.lamp.join(',') + ',0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(cx, fy, fr * 2.6, 0, 6.283); ctx.fill();
      // flame
      ctx.save(); ctx.translate(cx, fy); ctx.scale(1, 1.9 * flick);
      ctx.fillStyle = 'rgba(' + p.lampCore.join(',') + ',.96)';
      ctx.beginPath(); ctx.moveTo(0, -fr * 0.4); ctx.quadraticCurveTo(fr * 0.42, 0, 0, fr * 0.36); ctx.quadraticCurveTo(-fr * 0.42, 0, 0, -fr * 0.4); ctx.fill();
      ctx.restore();
      // wick
      ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx, base - height); ctx.lineTo(cx, fy + fr * 0.2); ctx.stroke();
      // rising sparks
      if (Math.random() < 0.05 * glow) sparks.push({ x: cx + (Math.random() - 0.5) * 8, y: fy, r: 0.8 + Math.random() * 1.2, life: 1, vy: -10 - Math.random() * 18, vx: (Math.random() - 0.5) * 8 });
    });
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i]; sp.life -= dt * 0.55; sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      if (sp.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.fillStyle = 'rgba(' + p.lampCore.join(',') + ',' + (sp.life * 0.75).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r, 0, 6.283); ctx.fill();
    }
  }

  function drawFloatingBooks(p, par, parY) {
    const count = Math.round(floaters.length * s.floatingBooks / 100);
    for (let i = 0; i < count; i++) {
      const b = floaters[i];
      const x = (b.cx + Math.sin(t * b.sp + b.ph) * b.ax) * W + par * 28;
      const y = (b.cy + Math.cos(t * b.sp * 0.8 + b.ph * 1.7) * b.ay) * H + parY * 16;
      const w = b.w * (Math.min(W, H) / 720 + 0.35), h = b.h * (Math.min(W, H) / 720 + 0.35);
      const rot = b.rot + Math.sin(t * b.sp * 0.7 + b.ph) * 0.22 + t * b.vr * 0.08;
      const col = p.books[b.ci % p.books.length];
      ctx.save();
      ctx.translate(x, y); ctx.rotate(rot);
      // glow
      const bg = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 1.5);
      bg.addColorStop(0, 'rgba(' + p.bookGlow.join(',') + ',.13)'); bg.addColorStop(1, 'rgba(' + p.bookGlow.join(',') + ',0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, w * 1.5, 0, 6.283); ctx.fill();
      // cover
      ctx.fillStyle = 'rgb(' + col.join(',') + ')';
      ctx.beginPath(); ctx.moveTo(-w * 0.5, -h * 0.36); ctx.lineTo(w * 0.5, -h * 0.5); ctx.lineTo(w * 0.54, h * 0.36); ctx.lineTo(-w * 0.46, h * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.beginPath(); ctx.moveTo(w * 0.5, -h * 0.5); ctx.lineTo(w * 0.54, h * 0.36); ctx.lineTo(w * 0.44, h * 0.38); ctx.lineTo(w * 0.4, -h * 0.48); ctx.closePath(); ctx.fill();
      // pages
      ctx.fillStyle = 'rgba(248,238,214,.95)';
      ctx.beginPath(); ctx.moveTo(-w * 0.44, -h * 0.28); ctx.lineTo(w * 0.42, -h * 0.4); ctx.lineTo(w * 0.45, h * 0.28); ctx.lineTo(-w * 0.41, h * 0.4); ctx.closePath(); ctx.fill();
      // text lines
      ctx.strokeStyle = 'rgba(100,74,58,.35)'; ctx.lineWidth = 1;
      for (let k = 0; k < 4; k++) {
        const fy = -h * 0.2 + k * h * 0.13;
        ctx.beginPath(); ctx.moveTo(-w * 0.34, fy + 2); ctx.lineTo(w * 0.3, fy - 3); ctx.stroke();
      }
      // bookmark ribbon
      ctx.strokeStyle = 'rgba(255,196,120,.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w * 0.12, h * 0.36); ctx.lineTo(w * 0.14, h * 0.6 + Math.sin(t * 3 + b.page) * 3); ctx.stroke();
      ctx.restore();
    }
  }

  function draw(dt) {
    const p = palettes[s.palette] || palettes[0];
    const par = (px - 0.5), parY = (py - 0.5);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.wall[0]); g.addColorStop(0.5, p.wall[1]); g.addColorStop(1, p.wall[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // ceiling shadow beams
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(0, 0, W, H * 0.035);
    for (let i = 0; i < 4; i++) ctx.fillRect(i * W * 0.27 + W * 0.08, 0, 10, H * 0.035);

    drawWindow(p, par, parY);
    drawShelves(p, 0, par);
    drawShelves(p, 1, par);

    // floor
    const floorY = H * 0.87;
    const fg = ctx.createLinearGradient(0, floorY, 0, H);
    fg.addColorStop(0, '#2a1612'); fg.addColorStop(1, '#110908');
    ctx.fillStyle = fg; ctx.fillRect(0, floorY, W, H - floorY);
    for (let x = 0; x < W; x += W * 0.07) {
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, floorY); ctx.lineTo(x - W * 0.02, H); ctx.stroke();
    }
    // rug
    ctx.fillStyle = p.rug;
    ctx.beginPath(); ctx.ellipse(W * 0.5 + par * 12, H * 0.94, W * 0.28, H * 0.1, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,170,.18)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(W * 0.5 + par * 12, H * 0.94, W * 0.24, H * 0.08, 0, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,170,.1)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(W * 0.5 + par * 12, H * 0.94, W * 0.15, H * 0.05, 0, 0, 6.283); ctx.stroke();

    drawLampAndDesk(p, par, parY);
    drawFloatingBooks(p, par, parY);

    // dust motes in candle/window light
    for (const d of dust) {
      const x = (d.x + Math.sin(t * 0.3 + d.ph) * 0.02) * W + par * 20;
      const y = (d.y + Math.cos(t * 0.25 + d.ph) * 0.018) * H + parY * 10;
      const a = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(t * 1.3 + d.ph));
      ctx.fillStyle = 'rgba(255,230,190,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, d.r, 0, 6.283); ctx.fill();
    }

    // gentle vignette
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.3, W * 0.5, H * 0.48, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.38)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  window.livelyPropertyListener = (name, value) => {
    if (name === 'rain') s.rain = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'floatingBooks') s.floatingBooks = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'candleGlow') s.candleGlow = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'palette') s.palette = Number(value) || 0;
  };

  // ---- Original synthesized cozy-library sound (no audio files, CC0) ----
  const SoundEngine = (() => {
    let ac = null, master = null, nodes = [], timer = null, on = false, volume = 0.38, bar = 0, pageTimer = null;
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
      src.connect(f); f.connect(g); g.connect(master); src.start(); nodes.push(src);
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
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.06);
    }
    function pageTurn() {
      const src = ac.createBufferSource(); src.buffer = noiseBuffer();
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400 + Math.random() * 1400; f.Q.value = 1.4;
      const g = ac.createGain(); const t0 = ac.currentTime;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.035, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + 0.32);
    }
    function schedule() {
      if (!on) return;
      const chords = [[130.81, 196.0, 261.63, 329.63], [110.0, 164.81, 220.0, 261.63], [146.83, 220.0, 293.66, 369.99], [98.0, 146.83, 196.0, 246.94]];
      const c = chords[bar % 4];
      c.forEach((f, i) => tone(f, 4.2, 0.032, i === 0 ? 'sine' : 'triangle', i * 0.06));
      const mel = [523.25, 587.33, 659.25, 783.99, 880, 987.77];
      const n = 1 + (bar % 2);
      for (let i = 0; i < n; i++) tone(mel[(Math.random() * mel.length) | 0], 2.8, 0.018, 'sine', 1.4 + i * 1.25);
      if (bar % 2 === 1) pageTurn();
      bar++;
      timer = setTimeout(schedule, 4000);
    }
    function start() {
      if (on) return;
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state === 'suspended') ac.resume();
        master = ac.createGain(); master.gain.value = volume * 0.9;
        const comp = ac.createDynamicsCompressor();
        master.connect(comp); comp.connect(ac.destination);
        nodes = []; on = true;
        noiseLoop('lowpass', 1700, 0.11, 0.08, 0.03);
        noiseLoop('bandpass', 3600, 0.028, 0.13, 0.015);
        schedule();
      } catch (e) { on = false; }
    }
    function stop() {
      on = false;
      if (timer) clearTimeout(timer);
      if (pageTimer) clearTimeout(pageTimer);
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

  onResize();
  resize();
  requestAnimationFrame(frame);
})();

