(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const palettes = [
    { a: '#a78bfa', b: '#22d3ee', bg: ['#07031a', '#1e1b4b', '#083344'], orbs: ['167,139,250', '34,211,238', '244,114,182'] },
    { a: '#f472b6', b: '#fb923c', bg: ['#17040f', '#500f35', '#431407'], orbs: ['244,114,182', '251,146,60', '253,224,71'] },
    { a: '#34d399', b: '#22d3ee', bg: ['#02120c', '#06392b', '#0c2a3d'], orbs: ['52,211,153', '34,211,238', '163,230,53'] },
    { a: '#facc15', b: '#f472b6', bg: ['#140b02', '#3d2a05', '#3d0a2a'], orbs: ['250,204,21', '244,114,182', '251,146,60'] }
  ];
  const s = { palette: 0, dock: 0, iconSize: 64, labels: true, glass: 60, userName: 'Wicked User', workspaces: true };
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
  const dockApps = ['3D Files', 'Widgets', 'Browser', 'Music', 'Code', 'Games', 'Chat', 'Settings'];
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
    html += '<div class="sep"></div><div id="tray"><div id="tray-stats">CPU –<br>RAM –</div>' +
      '<div id="clock"><b>--:--</b><span></span></div></div>';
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

  addEventListener('resize', resize);
  resize(); renderStart(''); applyProps();
  requestAnimationFrame(drawBg);
})();
