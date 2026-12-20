(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const palettes = [
    { a: '#a78bfa', b: '#22d3ee', bg: ['#04010f', '#150b33', '#062a38'], floor: '167,139,250' },
    { a: '#4ade80', b: '#a3e635', bg: ['#010a04', '#052e16', '#122b05'], floor: '74,222,128' },
    { a: '#f472b6', b: '#fb923c', bg: ['#12020c', '#3d0a2e', '#381203'], floor: '244,114,182' },
    { a: '#38bdf8', b: '#818cf8', bg: ['#01040f', '#0a1a3d', '#1e1b4b'], floor: '56,189,248' }
  ];
  const s = { palette: 0, autoRotate: true, labels: true, glow: 65, search: '' };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const TYPES = {
    folder: { label: 'Folder', color: '#facc15' },
    image: { label: 'Image', color: '#f472b6' },
    video: { label: 'Video', color: '#fb7185' },
    audio: { label: 'Audio', color: '#a78bfa' },
    code: { label: 'Code', color: '#34d399' },
    doc: { label: 'Document', color: '#38bdf8' },
    archive: { label: 'Archive', color: '#fb923c' },
    app: { label: 'App', color: '#818cf8' },
    other: { label: 'File', color: '#94a3b8' }
  };
  const EXT = {
    image: 'png jpg jpeg gif webp bmp svg ico avif'.split(' '),
    video: 'mp4 mkv mov avi webm wmv'.split(' '),
    audio: 'mp3 wav flac ogg m4a aac'.split(' '),
    code: 'js ts cs py java c cpp h rs go html css json xml yml yaml toml ps1 sh lua'.split(' '),
    doc: 'txt md pdf doc docx xls xlsx ppt pptx csv log'.split(' '),
    archive: 'zip rar 7z tar gz iso'.split(' '),
    app: 'exe msi dll bat cmd com'.split(' ')
  };
  function typeOf(name, isDir) {
    if (isDir) return 'folder';
    const ext = (name.split('.').pop() || '').toLowerCase();
    for (const [type, exts] of Object.entries(EXT)) if (exts.includes(ext)) return type;
    return 'other';
  }
  const fmtSize = n => {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(u.length - 1, Math.floor(Math.log10(n) / 3));
    return (n / Math.pow(1000, i)).toFixed(i ? 1 : 0) + ' ' + u[i];
  };

  // ---- demo tree (replaced when the user loads a real folder) ----
  const F = (name, size) => ({ name, size, children: null, modified: Date.now() - ((name.length * 37 + size) % 400) * 86400000 });
  const D = (name, children) => ({ name, size: 0, children });
  function demoTree() {
    const projects = ['WickedWallpaper', 'WickedVmSandbox', 'Wicked-Moderator', 'Siramadas', 'WickedKlipz', 'WicKleaner']
      .map(p => D(p, [
        D('src', [F('main.cs', 48200), F('app.js', 92100), F('index.html', 18400), F('styles.css', 12700)]),
        D('assets', [F('logo.png', 842000), F('banner.jpg', 2400000), F('intro.mp4', 48200000)]),
        F('README.md', 6400), F('CHANGELOG.md', 9800), F('release.zip', 18400000)]));
    return D('Wicked PC', [
      D('Projects', projects),
      D('Pictures', [
        D('Wallpapers', Array.from({ length: 18 }, (_, i) => F('wicked-' + (i + 1) + '.png', 900000 + i * 370000))),
        D('Screenshots', Array.from({ length: 12 }, (_, i) => F('shot-' + (i + 1) + '.jpg', 420000 + i * 90000))),
        F('profile.png', 640000)]),
      D('Music', Array.from({ length: 14 }, (_, i) => F('track-' + (i + 1) + '.mp3', 3200000 + i * 410000))),
      D('Videos', [F('gameplay.mp4', 940000000), F('edit-final.mov', 1500000000), F('clip.mkv', 620000000)]),
      D('Documents', [F('notes.txt', 4200), F('budget.xlsx', 88000), F('resume.pdf', 240000), F('ideas.md', 12600)]),
      D('Downloads', [F('setup.exe', 68400000), F('pack.zip', 212000000), F('font-pack.zip', 8400000), F('manual.pdf', 5100000)]),
      D('Games', [D('SaveGarage', [F('save1.dat', 204800), F('save2.dat', 198400)]),
        F('game-installer.msi', 2400000000)])
    ]);
  }
  function finalize(node, path) {
    node.path = path;
    node.type = typeOf(node.name, !!node.children);
    if (node.children) {
      node.children.forEach(c => finalize(c, path + '/' + c.name));
      node.size = node.children.reduce((sum, c) => sum + c.size, 0);
      node.count = node.children.reduce((sum, c) => sum + 1 + (c.count || 0), 0);
    } else node.count = 0;
    return node;
  }

  let root = finalize(demoTree(), 'Wicked PC');
  let stack = [root];
  let items = [];          // laid-out towers for current folder
  let hovered = null, selected = null;
  let query = '', matches = [], matchIdx = -1;
  let view = 'city', sortMode = 'name', heightMode = 'log', colorMode = 'type';

  // ---- camera ----
  const cam = { yaw: -0.65, pitch: 0.72, dist: 1, tx: 0, ty: 0 };
  const canvas = $('scene'), ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  addEventListener('resize', resize);

  // ---- layout: folders are districts, files are buildings (fsv/Treemapolis idea) ----
  function layout() {
    const folder = stack[stack.length - 1];
    let children = [...(folder.children || [])];
    if (sortMode === 'name') children.sort((a, b) =>
      (b.children ? 1 : 0) - (a.children ? 1 : 0) || a.name.localeCompare(b.name));
    else if (sortMode === 'size') children.sort((a, b) => b.size - a.size);
    else if (sortMode === 'modified') children.sort((a, b) => (b.modified || 0) - (a.modified || 0));
    else children.sort((a, b) => a.type.localeCompare(b.type) || b.size - a.size);
    // Aggregate the smallest items past 140 towers (Treemapolis/WinDirStat
    // keep maps readable the same way) into one honest summary tower.
    if (children.length > 140) {
      const bySize = [...children].sort((a, b) => b.size - a.size);
      const kept = bySize.slice(0, 139);
      const rest = bySize.slice(139);
      kept.push({ name: '+' + rest.length + ' smaller items', type: 'other',
        size: rest.reduce((sum, c) => sum + c.size, 0), children: null,
        path: folder.path + '/(+smaller items)', count: rest.length, aggregated: true });
      children = kept;
    }
    const maxSize = Math.max(1, ...children.map(c => c.size));
    const heightFor = c => {
      if (heightMode === 'true') return 0.25 + (c.size / maxSize) * 5.2;
      return 0.45 + Math.log10(c.size + 10) / Math.log10(maxSize + 10) * 3.4;
    };
    items = children.map((node, i) => {
      let x, z;
      if (view === 'city') {
        const cols = Math.ceil(Math.sqrt(children.length * 1.5));
        x = (i % cols) - (cols - 1) / 2;
        z = Math.floor(i / cols) - (Math.ceil(children.length / cols) - 1) / 2;
        x *= 1.55; z *= 1.55;
      } else if (view === 'orbit') {
        const ring = Math.floor(Math.sqrt(i)) + 1;
        const per = ring * 8;
        const idx = i - (ring - 1) * (ring - 1) - (ring - 1) * 2;
        const ang = (idx / per) * Math.PI * 2 + ring * 0.4;
        x = Math.cos(ang) * ring * 1.7; z = Math.sin(ang) * ring * 1.7;
      } else {
        const ang = i * 2.39996, r = Math.sqrt(i + 0.5) * 1.05;
        x = Math.cos(ang) * r; z = Math.sin(ang) * r;
      }
      return { node, x, z, h: heightFor(node), w: node.children ? 0.62 : 0.46,
        lift: 0, phase: (i * 0.618) % 1, screen: null };
    });
    updateChrome();
    runSearch(false);
  }

  // ---- 3D projection (own engine, no dependencies) ----
  function project(x, y, z) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    let rx = x * cy - z * sy;
    let rz = x * sy + z * cy;
    let ry = y * cp - rz * sp;
    rz = y * sp + rz * cp;
    const scale = Math.min(W, H) * 0.085 * cam.dist;
    const persp = 26 / (26 + rz);
    return {
      x: W / 2 + cam.tx + rx * scale * persp,
      y: H * 0.58 + cam.ty - ry * scale * persp,
      depth: rz, scale: scale * persp
    };
  }
  function shade(hex, f) {
    if (!hex.startsWith('#')) {
      const m = hex.match(/hsl\((\d+),(\d+)%,(\d+)%\)/);
      if (m) return 'hsl(' + m[1] + ',' + m[2] + '%,' + Math.min(88, Math.round(m[3] * f)) + '%)';
      return hex;
    }
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  function poly(pts, fill) {
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }

  let stars = Array.from({ length: 130 }, () => [Math.random(), Math.random(), Math.random()]);
  function draw(t) {
    const p = palettes[s.palette] || palettes[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.bg[0]); g.addColorStop(0.55, p.bg[1]); g.addColorStop(1, p.bg[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    for (const [sx, sy, sp] of stars) {
      ctx.globalAlpha = 0.15 + 0.5 * Math.abs(Math.sin(t * 0.0007 + sp * 9));
      ctx.fillRect(sx * W, sy * H * 0.6, 1.7, 1.7);
    }
    ctx.globalAlpha = 1;
    if (s.autoRotate && !reduced && !dragging) cam.yaw += 0.00045;

    // floor grid / district slab
    const extent = Math.max(4, ...items.map(i => Math.max(Math.abs(i.x), Math.abs(i.z)))) + 1.6;
    const corners = [[-extent, -extent], [extent, -extent], [extent, extent], [-extent, extent]]
      .map(([x, z]) => project(x, 0, z));
    poly(corners, 'rgba(' + p.floor + ',.07)');
    ctx.strokeStyle = 'rgba(' + p.floor + ',.28)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    corners.forEach((c, i) => i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y));
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = 'rgba(' + p.floor + ',.13)'; ctx.lineWidth = 1;
    for (let i = -Math.floor(extent); i <= extent; i++) {
      let a = project(i, 0, -extent), b = project(i, 0, extent);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      a = project(-extent, 0, i); b = project(extent, 0, i);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    const sorted = [...items].sort((a, b) =>
      project(b.x, 0, b.z).depth - project(a.x, 0, a.z).depth);
    for (const item of sorted) {
      const isMatch = matches.includes(item);
      const target = (item === hovered ? 0.85 : 0) + (isMatch ? 0.45 + 0.16 * Math.sin(t * 0.005 + item.phase * 6) : 0)
        + (item === selected ? 0.35 : 0);
      item.lift += (target - item.lift) * 0.14;
      const bob = reduced ? 0 : Math.sin(t * 0.0012 + item.phase * 6.28) * 0.035;
      const base = item.lift + bob;
      const w = item.w, h = item.h;
      const ageDays = item.node.modified ? (Date.now() - item.node.modified) / 86400000 : 9999;
      const c = colorMode === 'size'
        ? 'hsl(' + Math.round(210 - Math.min(1, Math.log10(item.node.size + 10) / 10) * 210) + ',90%,60%)'
        : colorMode === 'age'
          ? 'hsl(' + Math.round(140 - Math.min(1, ageDays / 365) * 140) + ',85%,' +
            Math.round(62 - Math.min(1, ageDays / 365) * 24) + '%)'
          : TYPES[item.node.type].color;
      const v = [
        project(item.x - w, base, item.z - w), project(item.x + w, base, item.z - w),
        project(item.x + w, base, item.z + w), project(item.x - w, base, item.z + w),
        project(item.x - w, base + h, item.z - w), project(item.x + w, base + h, item.z - w),
        project(item.x + w, base + h, item.z + w), project(item.x - w, base + h, item.z + w)
      ];
      // shadow
      const sh = [project(item.x - w, 0, item.z - w), project(item.x + w, 0, item.z - w),
        project(item.x + w, 0, item.z + w), project(item.x - w, 0, item.z + w)];
      poly(sh, 'rgba(0,0,0,.42)');
      const glowOn = item === hovered || isMatch || item === selected;
      if (glowOn) { ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 26 * (s.glow / 65); }
      poly([v[3], v[2], v[6], v[7]], shade(c, 0.52));            // front
      poly([v[1], v[2], v[6], v[5]], shade(c, 0.72));            // right
      poly([v[0], v[1], v[5], v[4]], shade(c, 0.4));             // back-left
      poly([v[4], v[5], v[6], v[7]], shade(c, 1.18));            // roof
      if (glowOn) ctx.restore();
      // lit windows on tall towers
      if (h > 1.6) {
        ctx.fillStyle = 'rgba(255,246,200,.85)';
        const rows = Math.min(9, Math.floor(h * 2.2));
        for (let r = 0; r < rows; r++) for (let col = 0; col < 3; col++) {
          if (((r * 7 + col * 13 + (item.phase * 97 | 0)) % 3) === 0) continue;
          const fx = item.x - w + (col + 0.5) * (2 * w / 3);
          const fy = base + (r + 0.7) * (h / (rows + 0.6));
          const pt = project(fx, fy, item.z + w + 0.001);
          ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * 0.001 + r + col));
          ctx.fillRect(pt.x - 1.6, pt.y - 1.6, 3.2, 3.2);
        }
        ctx.globalAlpha = 1;
      }
      // beacon for folders
      if (item.node.children) {
        const top = project(item.x, base + h + 0.34 + Math.sin(t * 0.003 + item.phase * 6) * 0.06, item.z);
        ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 16;
        ctx.fillStyle = '#fff7ed';
        ctx.beginPath(); ctx.arc(top.x, top.y, 3.4, 0, 6.283); ctx.fill();
        ctx.restore();
      }
      item.screen = { x: (v[4].x + v[6].x) / 2, y: (v[4].y + v[6].y) / 2,
        r: Math.max(16, Math.abs(v[6].x - v[4].x) * 0.75), top: v[4].y, bottom: v[2].y };
      if (s.labels && (item === hovered || isMatch || item === selected || items.length <= 26)) {
        const label = item.node.name.length > 24 ? item.node.name.slice(0, 23) + '…' : item.node.name;
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        const tw = ctx.measureText(label).width;
        const lx = item.screen.x - tw / 2 - 8, ly = item.screen.top - 34;
        ctx.fillStyle = 'rgba(8,5,24,.78)';
        ctx.beginPath(); ctx.roundRect(lx, ly, tw + 16, 22, 8); ctx.fill();
        ctx.strokeStyle = glowOn ? c : 'rgba(255,255,255,.18)';
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillText(label, lx + 8, ly + 15);
      }
    }
    requestAnimationFrame(draw);
  }

  // ---- search (plain text + operators: type:image, is:folder, size:>10mb) ----
  function parseQuery(q) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return item => terms.every(term => {
      if (term.startsWith('type:')) return item.node.type === term.slice(5);
      if (term.startsWith('ext:')) return item.node.name.toLowerCase().endsWith('.' + term.slice(4));
      const age = term.match(/^(newer|older):(\d+)d$/);
      if (age) {
        if (!item.node.modified) return false;
        const days = (Date.now() - item.node.modified) / 86400000;
        return age[1] === 'newer' ? days <= Number(age[2]) : days > Number(age[2]);
      }
      if (term === 'is:folder' || term === 'is:dir') return !!item.node.children;
      if (term === 'is:file') return !item.node.children;
      const m = term.match(/^size:([<>])(\d+(?:\.\d+)?)(kb|mb|gb|b)?$/);
      if (m) {
        const mult = { b: 1, kb: 1e3, mb: 1e6, gb: 1e9 }[m[3] || 'b'];
        const limit = parseFloat(m[2]) * mult;
        return m[1] === '>' ? item.node.size > limit : item.node.size < limit;
      }
      return item.node.name.toLowerCase().includes(term);
    });
  }
  function runSearch(announce = true) {
    query = $('search').value.trim();
    matches = query ? items.filter(parseQuery(query)) : [];
    matchIdx = matches.length ? 0 : -1;
    if (announce) updateStats();
  }
  $('search').addEventListener('input', () => runSearch());
  document.addEventListener('keydown', e => {
    if (e.key === '/' && document.activeElement !== $('search')) {
      e.preventDefault(); $('search').focus();
    } else if ((e.key === 'n' || e.key === 'N') && matches.length && document.activeElement !== $('search')) {
      matchIdx = (matchIdx + 1) % matches.length;
      select(matches[matchIdx]);
    } else if (e.key === 'Backspace' && document.activeElement !== $('search')) goBack();
    else if (e.key === 'Escape') { $('search').value = ''; runSearch(); }
  });

  // ---- inspector / chrome ----
  function describe(item) {
    const n = item.node;
    $('info-name').textContent = n.name;
    const lines = [
      TYPES[n.type].label + ' · ' + fmtSize(n.size),
      n.children ? n.children.length + ' items inside · ' + n.count + ' total below' : 'File tower height = size',
      n.modified ? 'Modified ' + new Date(n.modified).toLocaleDateString() : '',
      n.path
    ];
    $('info-meta').innerHTML = lines.map(l => l.replace(/[<>&"]/g, '')).join('<br>');
    const btn = $('info-action');
    btn.style.display = n.children ? '' : 'none';
    btn.textContent = 'Open folder';
    btn.onclick = () => enter(item);
  }
  function select(item) {
    selected = item;
    if (item) describe(item);
  }
  function updateStats() {
    const folder = stack[stack.length - 1];
    const files = items.filter(i => !i.node.children).length;
    const dirs = items.length - files;
    $('stats-line').innerHTML =
      '<b>' + folder.name.replace(/[<>&"]/g, '') + '</b> · ' + dirs + ' folders · ' + files +
      ' files · ' + fmtSize(folder.size) +
      (query ? '<br>Search “' + query.replace(/[<>&"]/g, '') + '”: <b>' + matches.length + ' match' +
        (matches.length === 1 ? '' : 'es') + '</b> (press N to cycle)' : '');
    $('legend').innerHTML = Object.values(TYPES).map(t =>
      '<span><span class="swatch" style="background:' + t.color + '"></span>' + t.label + '</span>').join('');
  }
  function updateChrome() {
    $('crumbs').innerHTML = stack.map((node, i) =>
      (i ? '<span class="crumb-sep">›</span>' : '') +
      '<span class="crumb' + (i === stack.length - 1 ? ' here' : '') + '" data-i="' + i + '">' +
      node.name.replace(/[<>&"]/g, '') + '</span>').join('');
    $('crumbs').querySelectorAll('.crumb').forEach(el =>
      el.addEventListener('click', () => {
        stack = stack.slice(0, Number(el.dataset.i) + 1);
        selected = null; layout();
      }));
    updateStats();
  }
  function enter(item) {
    if (!item.node.children) { select(item); return; }
    stack.push(item.node);
    selected = null; hovered = null;
    cam.yaw = -0.65; cam.pitch = 0.72; cam.dist = 1; cam.tx = 0; cam.ty = 0;
    layout();
  }
  function goBack() {
    if (stack.length > 1) { stack.pop(); selected = null; layout(); }
  }
  $('back-btn').addEventListener('click', goBack);
  $('view').addEventListener('change', e => { view = e.target.value; layout(); });
  $('sort').addEventListener('change', e => { sortMode = e.target.value; layout(); });

  // ---- pointer: orbit, zoom, hover-raise, click ----
  let dragging = false, dragMoved = 0, lastX = 0, lastY = 0;
  function pick(x, y) {
    let best = null, bestScore = 1e9;
    for (const item of items) {
      if (!item.screen) continue;
      const dx = x - item.screen.x;
      const withinY = y >= item.screen.top - 14 && y <= item.screen.bottom + 8;
      if (!withinY || Math.abs(dx) > item.screen.r) continue;
      const score = Math.abs(dx) + Math.abs(y - item.screen.y) * 0.25;
      if (score < bestScore) { bestScore = score; best = item; }
    }
    return best;
  }
  canvas.addEventListener('pointermove', e => {
    if (dragging) {
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      dragMoved += Math.abs(dx) + Math.abs(dy);
      if (e.shiftKey) { cam.tx += dx; cam.ty += dy; }
      else {
        cam.yaw += dx * 0.005;
        cam.pitch = Math.max(0.18, Math.min(1.35, cam.pitch + dy * 0.004));
      }
      lastX = e.clientX; lastY = e.clientY;
      return;
    }
    const hit = pick(e.clientX, e.clientY);
    if (hit !== hovered) {
      hovered = hit;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (hit) describe(hit);
    }
  });
  canvas.addEventListener('pointerdown', e => {
    dragging = true; dragMoved = 0; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup', e => {
    dragging = false;
    if (dragMoved > 6) return;
    const hit = pick(e.clientX, e.clientY);
    if (!hit) { selected = null; return; }
    if (hit.node.children && selected === hit) enter(hit);
    else if (hit.node.children && e.detail === 2) enter(hit);
    else select(hit);
  });
  canvas.addEventListener('dblclick', e => {
    const hit = pick(e.clientX, e.clientY);
    if (hit && hit.node.children) enter(hit);
  });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    cam.dist = Math.max(0.35, Math.min(3.2, cam.dist * (e.deltaY < 0 ? 1.1 : 0.9)));
  }, { passive: false });

  // ---- load a real folder (read-only: names + sizes, nothing uploaded) ----
  async function readDirHandle(handle, depth) {
    const node = { name: handle.name, size: 0, children: [] };
    if (depth > 6) return node;
    for await (const entry of handle.values()) {
      if (entry.kind === 'directory') node.children.push(await readDirHandle(entry, depth + 1));
      else {
        try {
          const file = await entry.getFile();
          node.children.push({ name: entry.name, size: file.size, children: null, modified: file.lastModified || 0 });
        } catch { node.children.push({ name: entry.name, size: 0, children: null }); }
      }
      if (node.children.length > 4000) break;
    }
    return node;
  }
  function adoptTree(tree, label) {
    root = finalize(tree, label || tree.name);
    stack = [root]; selected = null; hovered = null;
    $('search').value = '';
    layout();
    $('info-name').textContent = root.name;
    $('info-meta').textContent = 'Loaded read-only: ' + root.count + ' items, ' + fmtSize(root.size) +
      '. Only names and sizes were read — file contents never leave your PC.';
  }
  function treeFromFiles(files) {
    const rootNode = { name: 'Dropped files', size: 0, children: [] };
    const dirs = new Map([['', rootNode]]);
    for (const file of files) {
      const parts = (file.webkitRelativePath || file.name).split('/');
      let path = '';
      for (let i = 0; i < parts.length - 1; i++) {
        const parent = dirs.get(path);
        path = path ? path + '/' + parts[i] : parts[i];
        if (!dirs.has(path)) {
          const dir = { name: parts[i], size: 0, children: [] };
          parent.children.push(dir);
          dirs.set(path, dir);
        }
      }
      dirs.get(path).children.push({ name: parts[parts.length - 1], size: file.size, children: null, modified: file.lastModified || 0 });
    }
    if (rootNode.children.length === 1 && rootNode.children[0].children) return rootNode.children[0];
    return rootNode;
  }
  $('load-btn').addEventListener('click', async () => {
    if (window.showDirectoryPicker) {
      try {
        const handle = await showDirectoryPicker();
        adoptTree(await readDirHandle(handle, 0), handle.name);
        return;
      } catch { /* user cancelled: fall through quietly */ return; }
    }
    $('file-input').click();
  });
  $('file-input').addEventListener('change', e => {
    if (e.target.files.length) adoptTree(treeFromFiles([...e.target.files]));
  });
  addEventListener('dragover', e => { e.preventDefault(); $('drop-veil').classList.add('on'); });
  addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop-veil').classList.remove('on'); });
  addEventListener('drop', e => {
    e.preventDefault();
    $('drop-veil').classList.remove('on');
    if (e.dataTransfer.files.length) adoptTree(treeFromFiles([...e.dataTransfer.files]));
  });

  // ---- properties ----
  function applyProps() {
    const p = palettes[s.palette] || palettes[0];
    document.body.style.setProperty('--accent', p.a);
    document.body.style.setProperty('--accent2', p.b);
    if (s.search && $('search').value !== s.search) { $('search').value = s.search; runSearch(); }
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'heightMode') { heightMode = Number(value) === 1 ? 'true' : 'log'; layout(); return; }
    if (name === 'colorMode') { colorMode = Number(value) === 1 ? 'size' : Number(value) === 2 ? 'age' : 'type'; return; }
    if (!(name in s)) return;
    if (typeof s[name] === 'boolean') s[name] = !!value;
    else if (typeof s[name] === 'number') s[name] = Number(value) || 0;
    else s[name] = String(value);
    applyProps();
  };

  // ================= 3D Files v2: tools, minimap, bookmarks =================
  const esc = s => String(s).replace(/[<>&"]/g, '');
  const v2css = document.createElement('style');
  v2css.textContent = `
    #tools{position:fixed;left:18px;top:150px;z-index:11;width:min(340px,calc(100vw - 36px));
      padding:16px 18px;opacity:0;pointer-events:none;transform:translateY(-10px);transition:.25s}
    #tools.open{opacity:1;pointer-events:auto;transform:none}
    #tools h4{font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:var(--accent2);margin-bottom:11px}
    #tools .row{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:11px}
    #tools-list{max-height:300px;overflow:auto;font-size:13px}
    .tool-item{display:flex;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:11px;cursor:pointer}
    .tool-item:hover{background:rgba(255,255,255,.1)} .tool-item span{opacity:.75;white-space:nowrap}
    #chips{position:fixed;top:142px;left:50%;transform:translateX(-50%);z-index:8;display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
    .chip{padding:6px 13px;border-radius:99px;border:1px solid var(--glass-border);background:rgba(10,6,28,.55);
      color:inherit;font:inherit;font-size:12px;font-weight:650;cursor:pointer;backdrop-filter:blur(12px)}
    .chip.on{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#0b0618;border-color:transparent}
    #minimap{position:fixed;right:18px;top:150px;z-index:9;width:150px;height:150px;border-radius:18px;cursor:pointer}
    #info-bookmark{margin-top:9px;margin-left:8px}`;
  document.head.appendChild(v2css);

  const toolsPanel = document.createElement('aside');
  toolsPanel.id = 'tools'; toolsPanel.className = 'glass';
  toolsPanel.innerHTML = '<h4>Wicked tools</h4><div class="row">' +
    ['Largest files', 'Duplicates', 'Bookmarks', 'Type breakdown', 'Export report', 'Screenshot']
      .map((label, i) => '<button class="btn" data-tool="' + i + '">' + label + '</button>').join('') +
    '</div><div id="tools-list">Pick a tool. Largest and duplicates scan the whole loaded tree, read-only.</div>';
  document.body.appendChild(toolsPanel);
  $('tools-btn').addEventListener('click', () => toolsPanel.classList.toggle('open'));

  const bookmarkBtn = document.createElement('button');
  bookmarkBtn.id = 'info-bookmark'; bookmarkBtn.className = 'btn';
  bookmarkBtn.textContent = 'Bookmark';
  $('info').appendChild(bookmarkBtn);
  const getBookmarks = () => { try { return JSON.parse(localStorage.getItem('wicked-3d:bookmarks') || '[]'); } catch { return []; } };
  bookmarkBtn.addEventListener('click', () => {
    const node = (selected || hovered)?.node;
    if (!node) return;
    const list = getBookmarks();
    const i = list.indexOf(node.path);
    if (i >= 0) list.splice(i, 1); else list.push(node.path);
    try { localStorage.setItem('wicked-3d:bookmarks', JSON.stringify(list)); } catch { /* ignore */ }
    bookmarkBtn.textContent = i >= 0 ? 'Bookmark' : 'Bookmarked ✓';
  });

  function walk(node, parents, out) {
    out.push({ node, parents });
    for (const child of node.children || []) walk(child, [...parents, node], out);
    return out;
  }
  function navigateTo(entry) {
    stack = [...entry.parents, ...(entry.node.children ? [entry.node] : [])];
    if (!stack.length) stack = [root];
    layout();
    const item = items.find(i => i.node === entry.node);
    if (item) { select(item); flyTo(item); }
    toolsPanel.classList.remove('open');
  }
  let flyTarget = null;
  function flyTo(item) {
    flyTarget = { item, dist: Math.max(cam.dist, 1.6), until: performance.now() + 1400 };
  }
  const _draw = draw;
  draw = t => {
    if (flyTarget && flyTarget.item.screen) {
      const dx = W / 2 - flyTarget.item.screen.x;
      const dy = H * 0.46 - flyTarget.item.screen.y;
      cam.tx += dx * 0.06; cam.ty += dy * 0.06;
      cam.dist += (flyTarget.dist - cam.dist) * 0.05;
      if (performance.now() > flyTarget.until) flyTarget = null;
    }
    _draw(t);
  };

  function listEntries(entries, emptyText) {
    $('tools-list').innerHTML = entries.length
      ? entries.map((e, i) => '<div class="tool-item" data-i="' + i + '"><b>' + esc(e.node.name) +
          '</b><span>' + esc(e.note || fmtSize(e.node.size)) + '</span></div>').join('')
      : '<p style="opacity:.75">' + emptyText + '</p>';
    $('tools-list').querySelectorAll('.tool-item').forEach(el =>
      el.addEventListener('click', () => navigateTo(entries[Number(el.dataset.i)])));
  }
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  toolsPanel.querySelectorAll('[data-tool]').forEach(btn =>
    btn.addEventListener('click', () => {
      const all = walk(root, [], []);
      const files = all.filter(e => !e.node.children);
      switch (Number(btn.dataset.tool)) {
        case 0:
          listEntries([...files].sort((a, b) => b.node.size - a.node.size).slice(0, 15),
            'No files in this tree.');
          break;
        case 1: {
          const seen = new Map(), dupes = [];
          for (const e of files) {
            const key = e.node.name.toLowerCase() + '|' + e.node.size;
            if (seen.has(key)) dupes.push({ ...e, note: 'dupe · ' + fmtSize(e.node.size) });
            else seen.set(key, e);
          }
          listEntries(dupes.slice(0, 30), 'No duplicates (same name + size) found. Clean.');
          break;
        }
        case 2: {
          const marks = getBookmarks();
          listEntries(all.filter(e => marks.includes(e.node.path)),
            'No bookmarks yet. Hover a tower and press Bookmark (or B).');
          break;
        }
        case 3: {
          const totals = {};
          for (const e of files) totals[e.node.type] = (totals[e.node.type] || 0) + e.node.size;
          $('tools-list').innerHTML = Object.entries(totals)
            .sort((a, b) => b[1] - a[1])
            .map(([type, size]) => '<div class="tool-item"><b><span class="swatch" style="background:' +
              TYPES[type].color + '"></span>' + TYPES[type].label + '</b><span>' + fmtSize(size) +
              ' · ' + Math.round(size / Math.max(1, root.size) * 100) + '%</span></div>').join('');
          break;
        }
        case 4: {
          const lines = ['Wicked 3D Files report', 'Root: ' + root.name,
            'Items: ' + root.count + ' · Total: ' + fmtSize(root.size), '', 'Largest files:'];
          [...files].sort((a, b) => b.node.size - a.node.size).slice(0, 25)
            .forEach(e => lines.push('  ' + fmtSize(e.node.size).padStart(10) + '  ' + e.node.path));
          lines.push('', 'Generated locally by Wicked Wallpaper. Read-only scan.');
          download('wicked-3d-report.txt', new Blob([lines.join('\n')], { type: 'text/plain' }));
          $('tools-list').textContent = 'Report downloaded.';
          break;
        }
        case 5:
          canvas.toBlob(blob => { if (blob) download('wicked-3d-city.png', blob); });
          $('tools-list').textContent = 'Screenshot downloaded.';
          break;
      }
    }));

  // type filter chips
  const chips = document.createElement('div');
  chips.id = 'chips';
  chips.innerHTML = Object.entries(TYPES).map(([type, t]) =>
    '<button class="chip" data-type="' + type + '">' + t.label + '</button>').join('');
  document.body.appendChild(chips);
  chips.querySelectorAll('.chip').forEach(chip => chip.addEventListener('click', () => {
    const q = 'type:' + chip.dataset.type;
    const active = $('search').value.trim() === q;
    $('search').value = active ? '' : q;
    chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', !active && c === chip));
    runSearch();
  }));

  // minimap (top-down dots; click to pan the camera there)
  const minimap = document.createElement('canvas');
  minimap.id = 'minimap'; minimap.className = 'glass';
  minimap.width = 300; minimap.height = 300;
  document.body.appendChild(minimap);
  const mm = minimap.getContext('2d');
  setInterval(() => {
    const p = palettes[s.palette] || palettes[0];
    mm.clearRect(0, 0, 300, 300);
    mm.fillStyle = 'rgba(8,5,24,.55)';
    mm.fillRect(0, 0, 300, 300);
    const extent = Math.max(4, ...items.map(i => Math.max(Math.abs(i.x), Math.abs(i.z)))) + 1;
    for (const item of items) {
      const x = 150 + item.x / extent * 140, y = 150 + item.z / extent * 140;
      mm.fillStyle = item === hovered || item === selected ? '#ffffff' : TYPES[item.node.type].color;
      mm.beginPath();
      mm.arc(x, y, item.node.children ? 6 : 4, 0, 6.283);
      mm.fill();
    }
    mm.strokeStyle = p.b; mm.lineWidth = 2;
    mm.strokeRect(96, 96, 108, 108);
  }, 300);
  minimap.addEventListener('click', e => {
    const r = minimap.getBoundingClientRect();
    cam.tx += (0.5 - (e.clientX - r.left) / r.width) * 420;
    cam.ty += (0.5 - (e.clientY - r.top) / r.height) * 300;
  });

  // extra keys: arrows cycle, B bookmark, F fullscreen, R reset camera
  document.addEventListener('keydown', e => {
    if (document.activeElement === $('search')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      if (!items.length) return;
      const cur = items.indexOf(selected);
      const next = items[(cur + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length];
      select(next); flyTo(next);
    } else if (e.key === 'b' || e.key === 'B') bookmarkBtn.click();
    else if (e.key === 'f' || e.key === 'F') {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.();
    } else if (e.key === 'r' || e.key === 'R') {
      cam.yaw = -0.65; cam.pitch = 0.72; cam.dist = 1; cam.tx = 0; cam.ty = 0;
    }
  });

  resize();
  layout();
  applyProps();
  requestAnimationFrame(draw);
})();
