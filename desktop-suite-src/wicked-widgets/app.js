(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const palettes = [
    { a: '#a78bfa', b: '#22d3ee', bg: ['#0a0418', '#1e1b4b', '#082f3a'], orbs: ['167,139,250', '34,211,238', '244,114,182'] },
    { a: '#f472b6', b: '#fb923c', bg: ['#180510', '#4a1030', '#3a1503'], orbs: ['244,114,182', '251,146,60', '253,224,71'] },
    { a: '#34d399', b: '#a3e635', bg: ['#02120a', '#06301f', '#1a2e05'], orbs: ['52,211,153', '163,230,53', '34,211,238'] },
    { a: '#38bdf8', b: '#818cf8', bg: ['#020617', '#0c1a3d', '#1e1b4b'], orbs: ['56,189,248', '129,140,248', '45,212,191'] }
  ];
  const s = { palette: 0, glass: 55, hour24: false, weather: false, latitude: '40.71', longitude: '-74.01',
    showClock: true, showCalendar: true, showSystem: true, showWeather: true,
    showNotes: true, showTodo: true, showViz: true, showFocus: true, showBattery: true,
    showPomodoro: true, showCountdown: true, showHabits: true, showWorld: true, lock: false, layoutPreset: 0 };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- animated gradient-mesh background ----
  const bg = $('bg'), bctx = bg.getContext('2d');
  let W = 0, H = 0, orbs = [];
  function resize() {
    W = bg.width = innerWidth; H = bg.height = innerHeight;
    orbs = Array.from({ length: 7 }, (_, i) => ({
      x: Math.random(), y: Math.random(), r: 0.24 + Math.random() * 0.3,
      vx: (Math.random() - 0.5) * 0.008, vy: (Math.random() - 0.5) * 0.008, c: i % 3 }));
    layout(false);
  }
  let mx = 0.5, my = 0.5;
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
      const x = (o.x + (mx - 0.5) * 0.03) * W, y = (o.y + (my - 0.5) * 0.03) * H;
      const r = o.r * Math.max(W, H);
      const rg = bctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(' + p.orbs[o.c] + ',.34)');
      rg.addColorStop(1, 'rgba(' + p.orbs[o.c] + ',0)');
      bctx.fillStyle = rg; bctx.beginPath(); bctx.arc(x, y, r, 0, 6.283); bctx.fill();
    }
    bctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 70; i++) {
      const x = (i * 173.3) % W, y = (i * 97.7) % H;
      bctx.globalAlpha = 0.1 + 0.35 * Math.abs(Math.sin(t * 0.0006 + i));
      bctx.fillRect(x, y, 1.6, 1.6);
    }
    bctx.globalAlpha = 1;
    requestAnimationFrame(drawBg);
  }

  // ---- layout + drag (positions persist) ----
  const store = {
    get(k, d) { try { const v = localStorage.getItem('wicked-widgets:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('wicked-widgets:' + k, JSON.stringify(v)); } catch { /* private mode */ } }
  };
  const widgets = [...document.querySelectorAll('.widget')];
  function layout(keep) {
    const saved = store.get('pos', {});
    for (const w of widgets) {
      const pos = saved[w.id];
      if (pos && keep !== false) { w.style.left = pos[0] + 'px'; w.style.top = pos[1] + 'px'; }
      else if (!w.style.left) {
        w.style.left = Math.min(innerWidth - 330, innerWidth * Number(w.dataset.x) / 100) + 'px';
        w.style.top = Math.min(innerHeight - 190, innerHeight * Number(w.dataset.y) / 100) + 'px';
      }
    }
  }
  for (const w of widgets) {
    w.addEventListener('pointerdown', e => {
      if (s.lock || e.target.matches('textarea, input, li, .box')) return;
      const startX = e.clientX - w.offsetLeft, startY = e.clientY - w.offsetTop;
      w.classList.add('dragging');
      const move = ev => {
        // Snap to screen edges and other widgets (Rainmeter-style, 12px).
        let x = Math.max(0, Math.min(innerWidth - 80, ev.clientX - startX));
        let y = Math.max(0, Math.min(innerHeight - 60, ev.clientY - startY));
        const snap = 12;
        if (x < snap) x = 0;
        if (y < snap) y = 0;
        if (innerWidth - (x + w.offsetWidth) < snap) x = innerWidth - w.offsetWidth;
        if (innerHeight - (y + w.offsetHeight) < snap) y = innerHeight - w.offsetHeight;
        for (const other of widgets) {
          if (other === w || other.style.display === 'none') continue;
          if (Math.abs(x - other.offsetLeft) < snap) x = other.offsetLeft;
          if (Math.abs(y - other.offsetTop) < snap) y = other.offsetTop;
          if (Math.abs(x - (other.offsetLeft + other.offsetWidth + 14)) < snap)
            x = other.offsetLeft + other.offsetWidth + 14;
          if (Math.abs(y - (other.offsetTop + other.offsetHeight + 14)) < snap)
            y = other.offsetTop + other.offsetHeight + 14;
        }
        w.style.left = x + 'px';
        w.style.top = y + 'px';
      };
      const up = () => {
        w.classList.remove('dragging');
        removeEventListener('pointermove', move); removeEventListener('pointerup', up);
        const saved = store.get('pos', {});
        saved[w.id] = [w.offsetLeft, w.offsetTop];
        store.set('pos', saved);
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
    });
  }

  // ---- clock + calendar ----
  function tickClock() {
    const now = new Date();
    let h = now.getHours();
    const ampm = h >= 12 ? ' PM' : ' AM';
    if (!s.hour24) h = h % 12 || 12;
    $('clock-time').innerHTML = '<b>' + String(h).padStart(2, '0') + '</b>:' +
      String(now.getMinutes()).padStart(2, '0') +
      '<span style="font-size:22px;opacity:.7">' + (s.hour24 ? '' : ampm) + '</span>';
    $('clock-date').textContent = now.toLocaleDateString(undefined,
      { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const y = now.getFullYear(), m = now.getMonth();
    $('cal-title').textContent = now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const first = new Date(y, m, 1).getDay();
    const days = new Date(y, m + 1, 0).getDate();
    const prevDays = new Date(y, m, 0).getDate();
    let html = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => '<div class="dow">' + d + '</div>').join('');
    for (let i = first - 1; i >= 0; i--) html += '<div class="day dim">' + (prevDays - i) + '</div>';
    for (let d = 1; d <= days; d++)
      html += '<div class="day' + (d === now.getDate() ? ' today' : '') + '">' + d + '</div>';
    const tail = (7 - (first + days) % 7) % 7;
    for (let d = 1; d <= tail; d++) html += '<div class="day dim">' + d + '</div>';
    $('cal-grid').innerHTML = html;
  }
  setInterval(tickClock, 1000); tickClock();

  // ---- system stats (Lively API, honest fallback) ----
  let sysSeen = false;
  const fmtRate = v => v >= 1048576 ? (v / 1048576).toFixed(1) + ' MB/s'
    : v >= 1024 ? (v / 1024).toFixed(0) + ' KB/s' : Math.round(v) + ' B/s';
  function setGauge(name, pct, label) {
    $(name + '-fill').style.width = Math.max(0, Math.min(100, pct)) + '%';
    $(name + '-val').textContent = label;
  }
  window.livelySystemInformation = json => {
    try {
      const d = typeof json === 'string' ? JSON.parse(json) : json;
      sysSeen = true;
      setGauge('cpu', d.CurrentCpu, Math.round(d.CurrentCpu) + '%');
      setGauge('gpu', d.CurrentGpu3D, Math.round(d.CurrentGpu3D) + '%');
      const used = d.TotalRam - d.CurrentRamAvail;
      setGauge('ram', d.TotalRam ? used / d.TotalRam * 100 : 0,
        (used / 1024).toFixed(1) + ' / ' + (d.TotalRam / 1024).toFixed(0) + ' GB');
      const net = (d.CurrentNetDown || 0) + (d.CurrentNetUp || 0);
      setGauge('net', Math.min(100, net / 125000), '↓ ' + fmtRate(d.CurrentNetDown || 0) + ' ↑ ' + fmtRate(d.CurrentNetUp || 0));
      $('sys-note').textContent = [d.NameCpu, d.NameGpu].filter(Boolean).join(' · ') || 'Live system data';
    } catch { /* keep last values */ }
  };
  setTimeout(() => { if (!sysSeen) $('sys-note').textContent = 'Enable “System information” for this wallpaper in Wicked Wallpaper to see live stats.'; }, 4000);

  // ---- weather (opt-in, Open-Meteo, no key) ----
  const WMO = { 0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Rain showers', 81: 'Rain showers', 82: 'Violent showers',
    95: 'Thunderstorm', 96: 'Thunderstorm + hail', 99: 'Thunderstorm + hail' };
  async function loadWeather() {
    if (!s.weather) return;
    const lat = parseFloat(s.latitude), lon = parseFloat(s.longitude);
    if (!isFinite(lat) || !isFinite(lon)) { $('weather-desc').textContent = 'Set a valid latitude / longitude in Customize.'; return; }
    try {
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
        '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
        '&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1';
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status);
      const d = await res.json(), c = d.current;
      $('weather-temp').textContent = Math.round(c.temperature_2m) + '°C';
      $('weather-desc').textContent = (WMO[c.weather_code] || 'Conditions') + ' · feels like ' + Math.round(c.apparent_temperature) + '°';
      $('weather-meta').innerHTML =
        '<span>H ' + Math.round(d.daily.temperature_2m_max[0]) + '° / L ' + Math.round(d.daily.temperature_2m_min[0]) + '°</span>' +
        '<span>Humidity ' + c.relative_humidity_2m + '%</span>' +
        '<span>Wind ' + Math.round(c.wind_speed_10m) + ' km/h</span>';
    } catch {
      $('weather-desc').textContent = 'Weather unavailable (offline or blocked). Retrying later.';
    }
  }
  setInterval(loadWeather, 15 * 60 * 1000);

  // ---- notes + todo (persist locally, never uploaded) ----
  const notes = $('notes');
  notes.value = store.get('notes', '');
  notes.addEventListener('input', () => store.set('notes', notes.value));
  let todos = store.get('todos', [
    { text: 'Pick a Wicked wallpaper', done: true },
    { text: 'Arrange these widgets', done: false },
    { text: 'Try the 3D file explorer', done: false }]);
  function renderTodos() {
    $('todo-list').innerHTML = todos.map((t, i) =>
      '<li data-i="' + i + '" class="' + (t.done ? 'done' : '') + '"><span class="box">' +
      (t.done ? '✓' : '') + '</span><span>' + t.text.replace(/[<>&"]/g, '') + '</span></li>').join('');
    store.set('todos', todos);
  }
  $('todo-list').addEventListener('click', e => {
    const li = e.target.closest('li'); if (!li) return;
    const i = Number(li.dataset.i);
    if (e.shiftKey) todos.splice(i, 1); else todos[i].done = !todos[i].done;
    renderTodos();
  });
  $('todo-add').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      todos.push({ text: e.target.value.trim().slice(0, 80), done: false });
      e.target.value = ''; renderTodos();
    }
  });
  renderTodos();

  // ---- focus quote (rotates daily) ----
  const QUOTES = [
    'Make it wicked, then make it work.',
    'Small steps, shipped daily, beat big plans.',
    'Your desktop should feel like yours.',
    'Focus is a feature. Turn everything else off.',
    'Build the thing you wish existed.',
    'Calm screen, clear mind.',
    'Done and checked beats perfect and pending.'];
  $('focus-quote').textContent = QUOTES[Math.floor(Date.now() / 86400000) % QUOTES.length];

  // ---- battery ----
  if (navigator.getBattery) navigator.getBattery().then(b => {
    const update = () => {
      $('battery-fill').style.width = Math.round(b.level * 100) + '%';
      $('battery-pct').textContent = Math.round(b.level * 100) + '%' + (b.charging ? ' ⚡' : '');
    };
    b.addEventListener('levelchange', update); b.addEventListener('chargingchange', update); update();
  }).catch(() => { $('battery-pct').textContent = 'n/a'; });
  else $('battery-pct').textContent = 'n/a';

  // ---- audio visualizer ----
  const viz = $('viz'), vctx = viz.getContext('2d');
  let audio = null, audioAt = 0;
  window.livelyAudioListener = data => { audio = data; audioAt = performance.now(); };
  function drawViz(t) {
    const p = palettes[s.palette] || palettes[0];
    vctx.clearRect(0, 0, viz.width, viz.height);
    const bars = 36, bw = viz.width / bars;
    const live = audio && performance.now() - audioAt < 1500;
    for (let i = 0; i < bars; i++) {
      let v;
      if (live) {
        const idx = Math.floor(Math.pow(i / bars, 1.6) * (audio.length - 1));
        v = Math.min(1, audio[idx] * 1.6);
      } else v = 0.12 + 0.1 * Math.abs(Math.sin(t * 0.0016 + i * 0.55));
      const h = Math.max(4, v * (viz.height - 12));
      const grad = vctx.createLinearGradient(0, viz.height, 0, viz.height - h);
      grad.addColorStop(0, p.a); grad.addColorStop(1, p.b);
      vctx.fillStyle = grad;
      vctx.beginPath();
      vctx.roundRect(i * bw + 2, viz.height - h, bw - 4, h, 4);
      vctx.fill();
    }
    requestAnimationFrame(drawViz);
  }

  // ---- properties ----
  function applyProps() {
    const p = palettes[s.palette] || palettes[0];
    document.body.style.setProperty('--accent', p.a);
    document.body.style.setProperty('--accent2', p.b);
    document.body.style.setProperty('--glass', 'rgba(255,255,255,' + (0.03 + s.glass / 100 * 0.1).toFixed(3) + ')');
    document.body.style.setProperty('--blur', Math.round(6 + s.glass / 100 * 26) + 'px');
    const map = { 'w-clock': s.showClock, 'w-cal': s.showCalendar, 'w-sys': s.showSystem,
      'w-weather': s.showWeather, 'w-notes': s.showNotes, 'w-todo': s.showTodo,
      'w-viz': s.showViz, 'w-focus': s.showFocus, 'w-battery': s.showBattery,
      'w-pomodoro': s.showPomodoro, 'w-countdown': s.showCountdown, 'w-habits': s.showHabits, 'w-world': s.showWorld };
    for (const [id, on] of Object.entries(map)) $(id).style.display = on ? '' : 'none';
    tickClock(); loadWeather();
  }
  const PRESETS = [
    null, // dashboard: saved/default positions
    { 'w-clock': [3, 5], 'w-cal': [3, 32], 'w-sys': [3, 62], 'w-weather': [76, 5],
      'w-notes': [76, 38], 'w-todo': [76, 66], 'w-viz': [38, 76], 'w-focus': [38, 5], 'w-battery': [38, 40] },
    { 'w-clock': [36, 8], 'w-focus': [36, 38], 'w-viz': [36, 62] }
  ];
  function applyPreset(n) {
    const preset = PRESETS[n];
    if (!preset) { layout(true); return; }
    for (const w of widgets) {
      const pos = preset[w.id];
      if (pos) {
        w.style.left = Math.min(innerWidth - 330, innerWidth * pos[0] / 100) + 'px';
        w.style.top = Math.min(innerHeight - 190, innerHeight * pos[1] / 100) + 'px';
      }
    }
  }
  window.livelyPropertyListener = (name, value) => {
    if (name === 'layoutPreset') { s.layoutPreset = Number(value) || 0; applyPreset(s.layoutPreset); return; }
    if (name in s) {
      if (typeof s[name] === 'boolean') s[name] = !!value;
      else if (typeof s[name] === 'number') s[name] = Number(value) || 0;
      else s[name] = String(value);
      applyProps();
    }
  };

  // ---- Widgets v2: pomodoro, countdown, habits, world clock ----
  let pomoLeft = 25 * 60, pomoRunning = false, pomoBreak = false, pomoTimer = null;
  function pomoRender() {
    const m = Math.floor(pomoLeft / 60), sec = pomoLeft % 60;
    $('pomo-time').textContent = String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
    $('pomo-state').textContent = pomoBreak ? 'Break — breathe' : 'Focus session';
    $('pomo-toggle').textContent = pomoRunning ? 'Pause' : 'Start';
  }
  $('pomo-toggle').addEventListener('click', () => {
    pomoRunning = !pomoRunning;
    clearInterval(pomoTimer);
    if (pomoRunning) pomoTimer = setInterval(() => {
      pomoLeft--;
      if (pomoLeft <= 0) {
        pomoBreak = !pomoBreak;
        pomoLeft = (pomoBreak ? 5 : 25) * 60;
      }
      pomoRender();
    }, 1000);
    pomoRender();
  });
  $('pomo-reset').addEventListener('click', () => {
    pomoRunning = false; pomoBreak = false; pomoLeft = 25 * 60;
    clearInterval(pomoTimer); pomoRender();
  });
  pomoRender();

  function countRender() {
    const saved = store.get('countdown', {});
    if (saved.date) $('count-date').value = saved.date;
    if (saved.name) $('count-name').value = saved.name;
    if (!saved.date) { $('count-days').textContent = '–'; return; }
    const days = Math.ceil((new Date(saved.date + 'T00:00:00') - new Date()) / 86400000);
    $('count-days').textContent = days > 0 ? days + (days === 1 ? ' day' : ' days')
      : days === 0 ? 'Today!' : Math.abs(days) + ' days ago';
    $('count-label').textContent = saved.name || 'Countdown';
  }
  const countSave = () => {
    store.set('countdown', { date: $('count-date').value, name: $('count-name').value });
    countRender();
  };
  $('count-date').addEventListener('change', countSave);
  $('count-name').addEventListener('input', countSave);
  countRender();

  function habitRender() {
    const today = new Date().toDateString();
    let habits = store.get('habits', [
      { name: 'Build something wicked', done: '' },
      { name: 'Move your body', done: '' },
      { name: 'No doomscrolling', done: '' }]);
    $('habit-list').innerHTML = habits.map((h, i) =>
      '<div class="habit' + (h.done === today ? ' done' : '') + '"><span>' +
      h.name.replace(/[<>&"]/g, '') + '</span><button data-i="' + i + '">' +
      (h.done === today ? '✓' : '') + '</button></div>').join('');
    $('habit-list').querySelectorAll('button').forEach(btn =>
      btn.addEventListener('click', () => {
        const h = habits[Number(btn.dataset.i)];
        h.done = h.done === today ? '' : today;
        store.set('habits', habits);
        habitRender();
      }));
    $('habit-add').onkeydown = e => {
      if (e.key !== 'Enter' || !$('habit-add').value.trim()) return;
      habits.push({ name: $('habit-add').value.trim(), done: '' });
      $('habit-add').value = '';
      store.set('habits', habits);
      habitRender();
    };
  }
  habitRender();

  const CITIES = [['New York', 'America/New_York'], ['Los Angeles', 'America/Los_Angeles'],
    ['London', 'Europe/London'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney']];
  function worldRender() {
    $('world-list').innerHTML = CITIES.map(([name, tz]) =>
      '<div class="world-row"><span>' + name + '</span><b>' +
      new Date().toLocaleTimeString(undefined,
        { hour: 'numeric', minute: '2-digit', timeZone: tz }) + '</b></div>').join('');
  }
  worldRender();
  setInterval(worldRender, 30000);

  addEventListener('resize', resize);
  resize(); layout(true); applyProps();
  requestAnimationFrame(drawBg);
  requestAnimationFrame(drawViz);
})();
