(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const palettes = [
    { a: '#a78bfa', b: '#22d3ee', bg: ['#07031a', '#1e1b4b', '#083344'], orbs: ['167,139,250', '34,211,238', '244,114,182'] },
    { a: '#f472b6', b: '#fb923c', bg: ['#17040f', '#500f35', '#431407'], orbs: ['244,114,182', '251,146,60', '253,224,71'] },
    { a: '#34d399', b: '#22d3ee', bg: ['#02120c', '#06392b', '#0c2a3d'], orbs: ['52,211,153', '34,211,238', '163,230,53'] },
    { a: '#facc15', b: '#f472b6', bg: ['#140b02', '#3d2a05', '#3d0a2a'], orbs: ['250,204,21', '244,114,182', '251,146,60'] }
  ];
  const s = { palette: 0, dock: 0, iconSize: 64, labels: true, glass: 60, userName: 'Wicked User', workspaces: true, dockSize: 54, autohide: false, magnify: true };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Simple original glyph icons (inline SVG, no emoji, no brand marks).
  const GLYPHS = {
    folder: '<path d="M4 20a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2Z" fill="#fff" opacity=".95"/>',
    files3d: '<path d="M12 2 21 7v10l-9 5-9-5V7Z" fill="none" stroke="#fff" stroke-width="2"/><path d="M12 12 21 7M12 12v10M12 12 3 7" stroke="#fff" stroke-width="2" fill="none"/>',
    browser: '<circle cx="12" cy="12" r="9" fill="none" stroke="#fff" stroke-width="2"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" stroke="#fff" stroke-width="1.6" fill="none"/>',
    music: '<path d="M9 18V5l11-2v13" fill="none" stroke="#fff" stroke-width="2.2"/><circle cx="6.5" cy="18" r="2.8" fill="#fff"/><circle cx="17.5" cy="16" r="2.8" fill="#fff"/>',
    photo: '<rect x="3" y="5" width="18" height="15" rx="2" fill="none" stroke="#fff" stroke-width="2"/><circle cx="8.5" cy="10" r="1.8" fill="#fff"/><path d="m5 19 5-5 3 3 3-4 3 4" stroke="#fff" stroke-width="2" fill="none"/>',
    code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    game: '<rect x="2.5" y="8" width="19" height="9" rx="4.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M8 10.5v4M6 12.5h4" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="11" r="1.3" fill="#fff"/><circle cx="18.4" cy="13.6" r="1.3" fill="#fff"/>',
    chat: '<path d="M4 5h16v11H9l-5 4Z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><circle cx="8.5" cy="10.5" r="1.3" fill="#fff"/><circle cx="12.5" cy="10.5" r="1.3" fill="#fff"/><circle cx="16.5" cy="10.5" r="1.3" fill="#fff"/>',
    mail: '<rect x="3" y="6" width="18" height="13" rx="2" fill="none" stroke="#fff" stroke-width="2"/><path d="m4 8 8 6 8-6" stroke="#fff" stroke-width="2" fill="none"/>',
    store: '<path d="M5 8h14l-1.2 11a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8Z" fill="none" stroke="#fff" stroke-width="2"/><path d="M8.5 10V6.5a3.5 3.5 0 0 1 7 0V10" stroke="#fff" stroke-width="2" fill="none"/>',
    settings: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="#fff" stroke-width="2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>',
    terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2.5" fill="none" stroke="#fff" stroke-width="2"/><path d="m7 9 3.5 3L7 15M12.5 15.5H17" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>',
    trash: '<path d="M4.5 6.5h15M9.5 6V4h5v2M6.5 6.5l1 13h9l1-13" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>',
    widgets: '<rect x="3.5" y="3.5" width="8" height="8" rx="2.5" fill="#fff"/><rect x="13.5" y="3.5" width="7" height="5" rx="2.5" fill="#fff" opacity=".75"/><rect x="13.5" y="10.5" width="7" height="10" rx="2.5" fill="#fff" opacity=".9"/><rect x="3.5" y="13.5" width="8" height="7" rx="2.5" fill="#fff" opacity=".6"/>',
    start: '<path d="M12 3l1.9 5.6L20 10l-6.1 1.4L12 17l-1.9-5.6L4 10l6.1-1.4Z" fill="#fff"/><circle cx="18.6" cy="17.8" r="1.7" fill="#fff" opacity=".85"/>',
    shield: '<path d="M12 3 5 5.5v6c0 4.6 3 7.7 7 9.5 4-1.8 7-4.9 7-9.5v-6Z" fill="none" stroke="#fff" stroke-width="2"/><path d="m9 12 2.2 2.2L15.5 10" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
    note: '<path d="M6 3h9l4 4v14H6Z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M9 12h7M9 16h5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'
  };
  const svg = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (GLYPHS[name] || GLYPHS.folder) + '</svg>';

  const APPS = [
    { name: '3D Files', glyph: 'files3d', c: ['#7c3aed', '#22d3ee'], desc: 'Your folders and files as an interactive 3D city. Hover a tower and it rises; search and matches light up. Open the “Wicked 3D Files” wallpaper for the full explorer, and load a real folder there with the picker — names and sizes only, nothing uploaded.' },
    { name: 'Widgets', glyph: 'widgets', c: ['#db2777', '#f59e0b'], desc: 'Clock, calendar, system pulse, weather, notes, to-do, battery and a music visualizer as draggable glass widgets. Open the “Wicked Widgets” wallpaper to use them.' },
    { name: 'Browser', glyph: 'browser', c: ['#0284c7', '#2dd4bf'], desc: 'A pinned slot for your web browser. In the native overlay phase this launches your real default browser.' },
    { name: 'Music', glyph: 'music', c: ['#e11d48', '#a855f7'], desc: 'A pinned slot for your music app, with the widgets visualizer reacting to whatever is playing.' },
    { name: 'Photos', glyph: 'photo', c: ['#f59e0b', '#ef4444'], desc: 'A pinned slot for your pictures and wallpaper library.' },
    { name: 'Code', glyph: 'code', c: ['#0f766e', '#22c55e'], desc: 'A pinned slot for your editor and projects — WickedVmSandbox, WickedWallpaper and friends.' },
    { name: 'Games', glyph: 'game', c: ['#4f46e5', '#db2777'], desc: 'A pinned slot for your game library. Pair it with a Gaming profile so wallpapers pause while you play.' },
    { name: 'Chat', glyph: 'chat', c: ['#5865f2', '#7c3aed'], desc: 'A pinned slot for Discord and messages.' },
    { name: 'Mail', glyph: 'mail', c: ['#0369a1', '#38bdf8'], desc: 'A pinned slot for your mailbox.' },
    { name: 'Store', glyph: 'store', c: ['#b45309', '#f59e0b'], desc: 'A pinned slot for Siramadas House of Accessories and app stores.' },
    { name: 'Terminal', glyph: 'terminal', c: ['#14532d', '#22c55e'], desc: 'A pinned slot for your terminal. Hacker Terminal wallpaper pairs well with this one.' },
    { name: 'Shield', glyph: 'shield', c: ['#065f46', '#34d399'], desc: 'Wicked protection: sandbox checks, tripwire and the planned wallpaper safety scanner.' },
    { name: 'Notes', glyph: 'note', c: ['#a16207', '#facc15'], desc: 'Quick notes live in the Widgets layer and save locally on your PC.' },
    { name: 'Settings', glyph: 'settings', c: ['#475569', '#94a3b8'], desc: 'Customize this desktop from the wallpaper Customize panel: palette, dock position, icon size, labels and glass strength.' }
  ];
  const DESKTOP_ICONS = [
    { name: '3D Files', glyph: 'files3d', c: ['#7c3aed', '#22d3ee'] },
    { name: 'Widgets', glyph: 'widgets', c: ['#db2777', '#f59e0b'] },
    { name: 'Projects', glyph: 'folder', c: ['#b45309', '#facc15'] },
    { name: 'Downloads', glyph: 'folder', c: ['#0369a1', '#38bdf8'] },
    { name: 'Pictures', glyph: 'photo', c: ['#f59e0b', '#ef4444'] },
    { name: 'Music', glyph: 'music', c: ['#e11d48', '#a855f7'] },
    { name: 'Games', glyph: 'game', c: ['#4f46e5', '#db2777'] },
    { name: 'Recycle Bin', glyph: 'trash', c: ['#334155', '#64748b'] }
  ];
  const tileBg = c => 'background:linear-gradient(145deg,' + c[0] + ',' + c[1] + ');--glow:' + c[1] + '88';

  // ---- background ----
  const bg = $('bg'), bctx = bg.getContext('2d');
  let W = 0, H = 0, orbs = [], mx = 0.5, my = 0.5;
  function resize() {
    W = bg.width = innerWidth; H = bg.height = innerHeight;
    orbs = Array.from({ length: 8 }, (_, i) => ({
      x: Math.random(), y: Math.random(), r: 0.22 + Math.random() * 0.3,
      vx: (Math.random() - 0.5) * 0.007, vy: (Math.random() - 0.5) * 0.007, c: i % 3 }));
  }
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth; my = e.clientY / innerHeight; });
  function drawBg(t) {
    const p = palettes[s.palette] || palettes[0];
    const g = bctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, p.bg[0]); g.addColorStop(0.55, p.bg[1]); g.addColorStop(1, p.bg[2]);
    bctx.fillStyle = g; bctx.fillRect(0, 0, W, H);
    for (const o of orbs) {
      if (!reduced) { o.x += o.vx * 0.016; o.y += o.vy * 0.016;
        if (o.x < -0.2 || o.x > 1.2) o.vx *= -1;
        if (o.y < -0.2 || o.y > 1.2) o.vy *= -1; }
      const x = (o.x + (mx - 0.5) * 0.04) * W, y = (o.y + (my - 0.5) * 0.04) * H;
      const r = o.r * Math.max(W, H);
      const rg = bctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(' + p.orbs[o.c] + ',.36)');
      rg.addColorStop(1, 'rgba(' + p.orbs[o.c] + ',0)');
      bctx.fillStyle = rg; bctx.beginPath(); bctx.arc(x, y, r, 0, 6.283); bctx.fill();
    }
    bctx.strokeStyle = 'rgba(255,255,255,.045)'; bctx.lineWidth = 1;
    const horizon = H * 0.86;
    for (let i = 0; i <= 24; i++) {
      bctx.beginPath();
      bctx.moveTo(W / 2 + (i - 12) * W * 0.02, horizon);
      bctx.lineTo(W / 2 + (i - 12) * W * 0.14, H);
      bctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const y = horizon + Math.pow(i / 6, 1.7) * (H - horizon);
      bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(W, y); bctx.stroke();
    }
    requestAnimationFrame(drawBg);
  }

  // ---- window mock ----
  const win = $('window');
  function openApp(app) {
    $('win-title').textContent = app.name;
    $('win-body').textContent = app.desc ||
      'This is a Wicked Desktop pinned slot. The native overlay phase will launch the real app from here; the wallpaper layer itself never hides or replaces your Windows taskbar.';
    win.classList.add('open');
    document.querySelectorAll('.dock-btn[data-app="' + app.name + '"]').forEach(b => b.classList.add('running'));
  }
  $('win-close').addEventListener('click', () => win.classList.remove('open'));
  $('win-min').addEventListener('click', () => win.classList.remove('open'));

  // ---- desktop icons ----
  $('icons').innerHTML = DESKTOP_ICONS.map((icon, i) =>
    '<div class="icon" data-i="' + i + '" tabindex="0"><div class="tile" style="' + tileBg(icon.c) + '">' +
    svg(icon.glyph) + '</div><span>' + icon.name + '</span></div>').join('');
  $('icons').addEventListener('click', e => {
    const el = e.target.closest('.icon'); if (!el) return;
    document.querySelectorAll('.icon').forEach(i => i.classList.remove('selected'));
    el.classList.add('selected');
  });
  $('icons').addEventListener('dblclick', e => {
    const el = e.target.closest('.icon'); if (!el) return;
    const icon = DESKTOP_ICONS[Number(el.dataset.i)];
    openApp(APPS.find(a => a.name === icon.name) || { name: icon.name });
  });

  // ---- dock / taskbar ----
  let activeWs = 1;
  const dockApps = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('wicked-desktop:pinned') || 'null');
      if (Array.isArray(saved) && saved.length) return saved.filter(n => APPS.some(a => a.name === n));
    } catch { /* first run */ }
    return ['3D Files', 'Widgets', 'Browser', 'Music', 'Code', 'Games', 'Chat', 'Settings'];
  })();
  function renderDock() {
    const p = palettes[s.palette] || palettes[0];
    let html = '<button class="dock-btn" id="start-btn" style="background:linear-gradient(145deg,' + p.a + ',' + p.b + ');--glow:' + p.b + '88">' +
      svg('start') + '<span class="tip">Start</span></button><div class="sep"></div>';
    for (const name of dockApps) {
      const app = APPS.find(a => a.name === name);
      html += '<button class="dock-btn" data-app="' + app.name + '" style="' + tileBg(app.c) + '">' +
        svg(app.glyph) + '<span class="tip">' + app.name + '</span><span class="dot"></span></button>';
    }
    if (s.workspaces) {
      html += '<div class="sep"></div><div id="workspaces" title="Workspaces">' +
        [1, 2, 3, 4].map(n => '<button class="ws-dot' + (n === activeWs ? ' on' : '') +
          '" data-ws="' + n + '" aria-label="Workspace ' + n + '"></button>').join('') + '</div>';
    }
    html += '<div class="sep"></div><div id="tray"><button class="tray-btn" id="quick-btn" title="Quick settings">' + svg('settings') + '</button>' +
      '<button class="tray-btn" id="bell-btn" title="Notifications">' + svg('chat') + '<span id="bell-badge"></span></button>' +
      '<div id="tray-stats">CPU –<br>RAM –</div><div id="tray-batt"></div>' +
      '<div id="clock" title="Calendar"><b>--:--</b><span></span></div></div>';
    $('dock').innerHTML = html;
    $('start-btn').addEventListener('click', e => {
      e.stopPropagation();
      $('start').classList.toggle('open');
      if ($('start').classList.contains('open')) $('start-search').focus();
    });
    $('dock').querySelectorAll('[data-ws]').forEach(btn =>
      btn.addEventListener('click', () => {
        activeWs = Number(btn.dataset.ws);
        renderDock();
        openApp({ name: 'Workspace ' + activeWs,
          desc: 'Workspace switcher (Seelen UI / YASB style). In the native phase each workspace gets its own wallpaper, pinned apps and widget layout; switching animates between them.' });
      }));
    $('dock').querySelectorAll('[data-app]').forEach(btn =>
      btn.addEventListener('click', () => openApp(APPS.find(a => a.name === btn.dataset.app))));
    tickClock();
    bindTrayExtras();
  }

  // ---- start menu ----
  function renderStart(filter) {
    const list = APPS.filter(a => !filter || a.name.toLowerCase().includes(filter.toLowerCase()));
    $('start-grid').innerHTML = list.length ? list.map(app =>
      '<div class="start-app" data-app="' + app.name + '"><div class="tile" style="' + tileBg(app.c) + '">' +
      svg(app.glyph) + '</div><span>' + app.name + '</span></div>').join('')
      : '<div style="grid-column:1/-1;opacity:.7;padding:12px 4px">No apps match “' + filter.replace(/[<>&"]/g, '') + '”.</div>';
    $('start-grid').querySelectorAll('[data-app]').forEach(el =>
      el.addEventListener('click', () => {
        $('start').classList.remove('open');
        openApp(APPS.find(a => a.name === el.dataset.app));
      }));
  }
  $('start-search').addEventListener('input', e => renderStart(e.target.value.trim()));
  $('power-btn').addEventListener('click', () => {
    $('start').classList.remove('open');
    openApp({ name: 'Power', desc: 'Sleep, restart and shut down stay with Windows — Wicked Desktop never takes over power controls. This button is a placeholder for the native overlay phase, where it will open the real Windows power menu.' });
  });
  document.addEventListener('click', e => {
    if (!$('start').contains(e.target) && e.target.id !== 'start-btn') $('start').classList.remove('open');
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { $('start').classList.remove('open'); win.classList.remove('open'); }
  });

  // ---- clock + tray stats ----
  function tickClock() {
    const now = new Date();
    const clock = $('clock'); if (!clock) return;
    clock.innerHTML = '<b>' + now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + '</b>' +
      '<span>' + now.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + '</span>';
  }
  setInterval(tickClock, 1000);
  window.livelySystemInformation = json => {
    try {
      const d = typeof json === 'string' ? JSON.parse(json) : json;
      const el = $('tray-stats'); if (!el) return;
      const ram = d.TotalRam ? Math.round((d.TotalRam - d.CurrentRamAvail) / d.TotalRam * 100) : 0;
      el.innerHTML = 'CPU ' + Math.round(d.CurrentCpu) + '%<br>RAM ' + ram + '%';
    } catch { /* keep last */ }
  };

  // ---- properties ----
  function applyProps() {
    const p = palettes[s.palette] || palettes[0];
    document.body.style.setProperty('--accent', p.a);
    document.body.style.setProperty('--accent2', p.b);
    document.body.style.setProperty('--icon', Math.max(40, Math.min(96, s.iconSize)) + 'px');
    document.body.style.setProperty('--glass', 'rgba(18,14,38,' + (0.25 + s.glass / 100 * 0.55).toFixed(2) + ')');
    document.body.style.setProperty('--blur', Math.round(8 + s.glass / 100 * 28) + 'px');
    document.body.classList.toggle('no-labels', !s.labels);
    document.body.classList.toggle('dock-left', s.dock === 1);
    document.body.classList.toggle('dock-right', s.dock === 2);
    document.body.classList.toggle('dock-autohide', !!s.autohide);
    document.body.style.setProperty('--dockbtn', Math.max(40, Math.min(76, s.dockSize || 54)) + 'px');
    $('user-name').textContent = s.userName || 'Wicked User';
    $('avatar').textContent = (s.userName || 'W').trim().charAt(0).toUpperCase() || 'W';
    renderDock();
  }
  window.livelyPropertyListener = (name, value) => {
    if (!(name in s)) return;
    if (typeof s[name] === 'boolean') s[name] = !!value;
    else if (typeof s[name] === 'number') s[name] = Number(value) || 0;
    else s[name] = String(value);
    applyProps();
  };

  // ================= Desktop Suite v2: taskbar enhancements =================
  const store = {
    get(k, fallback) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? fallback; } catch { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full/blocked */ } }
  };
  const runningApps = new Set();
  const _openApp = openApp;
  openApp = app => {
    runningApps.add(app.name);
    const recent = store.get('wicked-desktop:recent', []).filter(n => n !== app.name);
    recent.unshift(app.name);
    store.set('wicked-desktop:recent', recent.slice(0, 6));
    _openApp(app);
    markRunning();
  };
  function markRunning() {
    document.querySelectorAll('.dock-btn[data-app]').forEach(b =>
      b.classList.toggle('running', runningApps.has(b.dataset.app)));
  }
  function savePinned() { store.set('wicked-desktop:pinned', dockApps); }
  function togglePin(name) {
    const i = dockApps.indexOf(name);
    if (i >= 0) dockApps.splice(i, 1); else dockApps.push(name);
    savePinned(); renderDock(); markRunning();
  }

  // injected styles + panels (quick settings, notifications, calendar, menu)
  const v2css = document.createElement('style');
  v2css.textContent = `
    .tray-btn{position:relative;width:38px;height:38px;border-radius:12px;border:1px solid var(--glass-border);
      background:rgba(255,255,255,.08);color:#fff;cursor:pointer;display:grid;place-items:center;flex:none}
    .tray-btn:hover{background:rgba(255,255,255,.18)} .tray-btn svg{width:60%;height:60%}
    #bell-badge{position:absolute;top:-5px;right:-5px;min-width:17px;height:17px;border-radius:99px;padding:0 4px;
      background:#e11d48;color:#fff;font-size:10.5px;font-weight:800;display:none;place-items:center}
    #tray-batt{font-size:11px;opacity:.85;font-variant-numeric:tabular-nums;text-align:center}
    #clock{cursor:pointer;border-radius:12px;padding:4px 8px} #clock:hover{background:rgba(255,255,255,.1)}
    body.dock-autohide #dock{transition:transform .35s cubic-bezier(.2,1,.3,1),opacity .35s;opacity:.4}
    body.dock-autohide:not(.dock-left):not(.dock-right) #dock{transform:translateX(-50%) translateY(72%)}
    body.dock-autohide.dock-left #dock{transform:translateY(-50%) translateX(-72%)}
    body.dock-autohide.dock-right #dock{transform:translateY(-50%) translateX(72%)}
    body.dock-autohide #dock:hover{transform:translateX(-50%) translateY(0);opacity:1}
    body.dock-autohide.dock-left #dock:hover{transform:translateY(-50%) translateX(0)}
    body.dock-autohide.dock-right #dock:hover{transform:translateY(-50%) translateX(0)}
    .panel{position:fixed;right:16px;bottom:96px;width:min(360px,calc(100vw - 32px));border-radius:24px;
      padding:18px;z-index:32;opacity:0;pointer-events:none;transform:translateY(16px) scale(.98);
      transition:.25s cubic-bezier(.2,1.2,.3,1)}
    .panel.open{opacity:1;pointer-events:auto;transform:none}
    .panel h4{font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:var(--accent2);margin-bottom:12px}
    .qs-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}
    .qs-tile{padding:13px 6px;border-radius:16px;border:1px solid var(--glass-border);cursor:pointer;text-align:center;
      background:rgba(255,255,255,.06);color:inherit;font:inherit;font-size:12px;font-weight:650;transition:.18s}
    .qs-tile svg{width:24px;height:24px;display:block;margin:0 auto 6px}
    .qs-tile.on{background:linear-gradient(145deg,var(--accent),var(--accent2));color:#0b0618;border-color:transparent}
    .qs-row{display:flex;align-items:center;gap:11px;margin-top:14px;font-size:12.5px;font-weight:650}
    .qs-row input{flex:1;accent-color:var(--accent)}
    .notif{display:flex;gap:11px;padding:11px;border-radius:15px;background:rgba(255,255,255,.07);margin-bottom:8px}
    .notif .tile{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;flex:none}
    .notif .tile svg{width:58%;height:58%} .notif b{font-size:13.5px} .notif p{font-size:12.5px;opacity:.85;line-height:1.45}
    #cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font-size:13px}
    #cal-grid span{padding:7px 0;border-radius:9px} #cal-grid .dow{opacity:.55;font-size:11px;font-weight:700}
    #cal-grid .today{background:linear-gradient(145deg,var(--accent),var(--accent2));color:#0b0618;font-weight:800}
    #cal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
    #ctx{position:fixed;z-index:40;min-width:210px;border-radius:16px;padding:6px;display:none}
    #ctx button{display:block;width:100%;text-align:left;padding:10px 13px;border:0;border-radius:11px;background:transparent;
      color:inherit;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}
    #ctx button:hover{background:rgba(255,255,255,.13)}
    #dim{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:60}
    #recent-row{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
    .recent-chip{padding:7px 13px;border-radius:99px;border:1px solid var(--glass-border);
      background:rgba(255,255,255,.08);color:inherit;font:inherit;font-size:12.5px;font-weight:650;cursor:pointer}
    .recent-chip:hover{background:rgba(255,255,255,.17)}`;
  document.head.appendChild(v2css);

  const dim = document.createElement('div'); dim.id = 'dim'; document.body.appendChild(dim);
  const panels = {};
  for (const id of ['quick', 'notifs', 'calendar']) {
    const el = document.createElement('section');
    el.id = id + '-panel'; el.className = 'panel glass';
    document.body.appendChild(el); panels[id] = el;
  }
  function togglePanel(id) {
    for (const [k, el] of Object.entries(panels))
      el.classList.toggle('open', k === id && !el.classList.contains('open'));
    $('start').classList.remove('open');
  }

  // quick settings (visual toggles + real brightness dim)
  const QS = [
    { id: 'wifi', name: 'Wi-Fi', glyph: 'browser', on: true },
    { id: 'bt', name: 'Bluetooth', glyph: 'chat', on: true },
    { id: 'airplane', name: 'Airplane', glyph: 'start', on: false },
    { id: 'night', name: 'Night light', glyph: 'photo', on: false },
    { id: 'focus', name: 'Focus', glyph: 'shield', on: false },
    { id: 'battery', name: 'Battery saver', glyph: 'widgets', on: false }
  ];
  function renderQuick() {
    panels.quick.innerHTML = '<h4>Quick settings</h4><div class="qs-grid">' +
      QS.map(q => '<button class="qs-tile' + (q.on ? ' on' : '') + '" data-qs="' + q.id + '">' +
        svg(q.glyph) + q.name + '</button>').join('') + '</div>' +
      '<div class="qs-row"><span>Brightness</span><input id="qs-bright" type="range" min="30" max="100" value="' +
      store.get('wicked-desktop:bright', 100) + '"></div>' +
      '<div class="qs-row"><span>Volume</span><input id="qs-vol" type="range" min="0" max="100" value="' +
      store.get('wicked-desktop:vol', 60) + '"></div>' +
      '<p style="font-size:11.5px;opacity:.65;margin-top:12px">Brightness dims this desktop layer. System toggles are visual here; Windows keeps the real switches.</p>';
    panels.quick.querySelectorAll('[data-qs]').forEach(btn => btn.addEventListener('click', () => {
      const q = QS.find(x => x.id === btn.dataset.qs);
      q.on = !q.on;
      if (q.id === 'airplane' && q.on) QS.find(x => x.id === 'wifi').on = false;
      if (q.id === 'night') dim.style.background = q.on ? '#3a1c00' : '#000';
      renderQuick();
    }));
    const bright = panels.quick.querySelector('#qs-bright');
    const applyBright = () => {
      dim.style.opacity = String((100 - Number(bright.value)) / 100 * 0.72);
      store.set('wicked-desktop:bright', Number(bright.value));
    };
    bright.addEventListener('input', applyBright); applyBright();
    panels.quick.querySelector('#qs-vol').addEventListener('input', e =>
      store.set('wicked-desktop:vol', Number(e.target.value)));
  }
  renderQuick();

  // notifications
  let notifs = [
    { app: 'Shield', title: 'Wicked protection', body: 'Sandbox and tripwire are standing by. Nothing suspicious today.' },
    { app: '3D Files', title: 'Explore in 3D', body: 'Load a folder and hover the towers — the biggest files stand tallest.' },
    { app: 'Store', title: 'Siramadas', body: 'Your catalog is live. Add the first product batch whenever you are ready.' }
  ];
  function renderNotifs() {
    panels.notifs.innerHTML = '<h4>Notifications</h4>' + (notifs.length
      ? notifs.map((n, i) => {
          const app = APPS.find(a => a.name === n.app) || APPS[0];
          return '<div class="notif"><div class="tile" style="' + tileBg(app.c) + '">' + svg(app.glyph) +
            '</div><div style="flex:1"><b>' + n.title + '</b><p>' + n.body + '</p></div>' +
            '<button class="win-btn" data-dismiss="' + i + '">✕</button></div>';
        }).join('') + '<button class="foot-btn" id="notif-clear">Clear all</button>'
      : '<p style="opacity:.75;font-size:13.5px">All clear. No notifications.</p>');
    panels.notifs.querySelectorAll('[data-dismiss]').forEach(btn =>
      btn.addEventListener('click', () => { notifs.splice(Number(btn.dataset.dismiss), 1); renderNotifs(); updateBadge(); }));
    const clear = panels.notifs.querySelector('#notif-clear');
    if (clear) clear.addEventListener('click', () => { notifs = []; renderNotifs(); updateBadge(); });
  }
  function updateBadge() {
    const badge = $('bell-badge'); if (!badge) return;
    badge.textContent = notifs.length;
    badge.style.display = notifs.length ? 'grid' : 'none';
  }
  renderNotifs();

  // calendar popover
  let calOffset = 0;
  function renderCalendar() {
    const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + calOffset);
    const year = base.getFullYear(), month = base.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    let cells = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => '<span class="dow">' + d + '</span>').join('');
    cells += '<span></span>'.repeat(firstDow);
    for (let d = 1; d <= days; d++) {
      const isToday = d === today.getDate() && month === today.getMonth() && year === today.getFullYear();
      cells += '<span class="' + (isToday ? 'today' : '') + '">' + d + '</span>';
    }
    panels.calendar.innerHTML = '<div id="cal-head"><button class="win-btn" id="cal-prev">‹</button><b>' +
      base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) +
      '</b><button class="win-btn" id="cal-next">›</button></div><div id="cal-grid">' + cells + '</div>';
    panels.calendar.querySelector('#cal-prev').addEventListener('click', () => { calOffset--; renderCalendar(); });
    panels.calendar.querySelector('#cal-next').addEventListener('click', () => { calOffset++; renderCalendar(); });
  }
  renderCalendar();

  // tray extras bound after every dock render
  let batteryText = '';
  if (navigator.getBattery) navigator.getBattery().then(batt => {
    const upd = () => {
      batteryText = Math.round(batt.level * 100) + '%' + (batt.charging ? ' charging' : '');
      const el = $('tray-batt'); if (el) el.textContent = batteryText;
    };
    batt.addEventListener('levelchange', upd);
    batt.addEventListener('chargingchange', upd);
    upd();
  }).catch(() => {});
  function bindTrayExtras() {
    const quick = $('quick-btn'), bell = $('bell-btn'), clock = $('clock');
    if (quick) quick.addEventListener('click', e => { e.stopPropagation(); togglePanel('quick'); });
    if (bell) bell.addEventListener('click', e => { e.stopPropagation(); togglePanel('notifs'); });
    if (clock) clock.addEventListener('click', e => { e.stopPropagation(); calOffset = 0; renderCalendar(); togglePanel('calendar'); });
    const batt = $('tray-batt'); if (batt) batt.textContent = batteryText;
    updateBadge(); markRunning();
  }
  document.addEventListener('click', e => {
    for (const el of Object.values(panels))
      if (el.classList.contains('open') && !el.contains(e.target)) el.classList.remove('open');
  });

  // dock magnification (bottom dock)
  $('dock').addEventListener('pointermove', e => {
    if (!s.magnify || s.dock !== 0) return;
    document.querySelectorAll('.dock-btn').forEach(btn => {
      const r = btn.getBoundingClientRect();
      const dist = Math.abs(e.clientX - (r.left + r.width / 2));
      const scale = 1 + Math.max(0, 1 - dist / 130) * 0.34;
      btn.style.transform = 'translateY(' + (-(scale - 1) * 26) + 'px) scale(' + scale.toFixed(3) + ')';
    });
  });
  $('dock').addEventListener('pointerleave', () =>
    document.querySelectorAll('.dock-btn').forEach(btn => { btn.style.transform = ''; }));

  // context menus: pin/unpin, open, hide icon
  const ctx = document.createElement('div');
  ctx.id = 'ctx'; ctx.className = 'glass';
  document.body.appendChild(ctx);
  function showCtx(x, y, items) {
    ctx.innerHTML = items.map((item, i) => '<button data-i="' + i + '">' + item.label + '</button>').join('');
    ctx.style.display = 'block';
    ctx.style.left = Math.min(x, innerWidth - 230) + 'px';
    ctx.style.top = Math.min(y, innerHeight - items.length * 44 - 16) + 'px';
    ctx.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
      ctx.style.display = 'none';
      items[Number(btn.dataset.i)].run();
    }));
  }
  document.addEventListener('click', () => { ctx.style.display = 'none'; });
  const hiddenIcons = new Set(store.get('wicked-desktop:hidden-icons', []));
  function applyHiddenIcons() {
    document.querySelectorAll('.icon').forEach(el => {
      const name = DESKTOP_ICONS[Number(el.dataset.i)].name;
      el.style.display = hiddenIcons.has(name) ? 'none' : '';
    });
  }
  applyHiddenIcons();
  document.addEventListener('contextmenu', e => {
    const iconEl = e.target.closest('.icon');
    const dockBtn = e.target.closest('.dock-btn[data-app]');
    const startApp = e.target.closest('.start-app');
    const name = iconEl ? DESKTOP_ICONS[Number(iconEl.dataset.i)].name
      : dockBtn ? dockBtn.dataset.app
      : startApp ? startApp.dataset.app : null;
    if (!name) return;
    e.preventDefault();
    const app = APPS.find(a => a.name === name) || { name };
    const items = [
      { label: 'Open ' + name, run: () => openApp(app) },
      { label: dockApps.includes(name) ? 'Unpin from taskbar' : 'Pin to taskbar', run: () => togglePin(name) }
    ];
    if (iconEl) items.push({ label: 'Hide desktop icon', run: () => {
      hiddenIcons.add(name);
      store.set('wicked-desktop:hidden-icons', [...hiddenIcons]);
      applyHiddenIcons();
    } });
    if (hiddenIcons.size) items.push({ label: 'Show all desktop icons', run: () => {
      hiddenIcons.clear();
      store.set('wicked-desktop:hidden-icons', []);
      applyHiddenIcons();
    } });
    showCtx(e.clientX, e.clientY, items);
  });

  // start menu: recent row + Enter opens first match
  const recentRow = document.createElement('div');
  recentRow.id = 'recent-row';
  $('start-grid').before(recentRow);
  function renderRecent() {
    const recent = store.get('wicked-desktop:recent', []);
    recentRow.innerHTML = recent.length
      ? recent.map(n => '<button class="recent-chip" data-app="' + n + '">' + n + '</button>').join('')
      : '';
    recentRow.querySelectorAll('[data-app]').forEach(btn =>
      btn.addEventListener('click', () => {
        $('start').classList.remove('open');
        openApp(APPS.find(a => a.name === btn.dataset.app) || { name: btn.dataset.app });
      }));
  }
  $('start-btn')?.addEventListener('click', renderRecent);
  document.addEventListener('click', e => { if (e.target.id === 'start-btn') renderRecent(); });
  $('start-search').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const first = $('start-grid').querySelector('.start-app');
    if (first) {
      $('start').classList.remove('open');
      openApp(APPS.find(a => a.name === first.dataset.app));
    }
  });
  renderRecent();

  addEventListener('resize', resize);
  resize(); renderStart(''); applyProps();
  requestAnimationFrame(drawBg);
})();
