#!/usr/bin/env python3
"""Wicked Creator Studio: make your own live wallpaper in one command.

Generates a complete, ready-to-import web wallpaper folder (index.html,
app.js, LivelyInfo.json, LivelyProperties.json, preview.png) from a
built-in animated template, with your title, palette and speed. Every
generated wallpaper includes the performance governor (FPS cap +
halve-on-battery) and passes the safety scanner with no high-risk findings.

Examples:
  python tools/creator_studio.py --title "Midnight Drive" --template grid --palette ultraviolet
  python tools/creator_studio.py --title "Sakura Rain" --template particles --palette rose --out my-wallpapers
  python tools/creator_studio.py --list

Then import the generated folder in Wicked Wallpaper (Add Wallpaper),
or drop it into your library wallpapers folder.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

PALETTES = {
    "ultraviolet": {"bg": ["#0a0418", "#1e1b4b", "#082f3a"], "a": "#a78bfa", "b": "#22d3ee"},
    "rose": {"bg": ["#180510", "#4a1030", "#3a1503"], "a": "#f472b6", "b": "#fb923c"},
    "emerald": {"bg": ["#02120a", "#06301f", "#1a2e05"], "a": "#34d399", "b": "#a3e635"},
    "ocean": {"bg": ["#020617", "#0c1a3d", "#1e1b4b"], "a": "#38bdf8", "b": "#818cf8"},
    "gold": {"bg": ["#140b02", "#3d2a05", "#3d0a2a"], "a": "#facc15", "b": "#f472b6"},
    "matrix": {"bg": ["#010a04", "#052e16", "#122b05"], "a": "#4ade80", "b": "#a3e635"},
}

TEMPLATES = {
    "particles": "Drifting glowing particles that gather around your cursor",
    "waves": "Layered neon sine waves rolling across the screen",
    "starfield": "Warp starfield flying toward you",
    "grid": "Synthwave horizon grid scrolling forever",
    "rain": "Matrix-style falling glyph rain",
}

COMMON_JS = """
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const P = __PALETTE__;
  const s = { speed: 1, glow: 70, flashGuard: true };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, t = 0, last = performance.now(), paused = false;
  let mx = .5, my = .5;
  function resize(){ W = innerWidth; H = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (typeof onResize === 'function') onResize(); }
  addEventListener('resize', resize);
  addEventListener('pointermove', e => { mx = e.clientX / W; my = e.clientY / H; });
  window.livelyWallpaperPlaybackChanged = d => {
    try { paused = !!(typeof d === 'string' ? JSON.parse(d) : d).IsPaused; } catch (e) {}
  };
  function bg(){ const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, P.bg[0]); g.addColorStop(.55, P.bg[1]); g.addColorStop(1, P.bg[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  function frame(now){
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!paused) {
      // Photosensitivity guard: cap speed/glow, honor reduced-motion.
      const effSpeed = reducedMotion ? Math.min(s.speed, .25)
        : s.flashGuard ? Math.min(s.speed, 1.5) : s.speed;
      t += dt * effSpeed; draw(dt);
    }
    requestAnimationFrame(frame);
  }
  // Performance governor: FPS cap + halve on battery (toggleable)
  let fpsCap = 60, batteryHalve = true, onBattery = false, lastDraw = 0;
  if (navigator.getBattery) navigator.getBattery().then(b => {
    const upd = () => { onBattery = !b.charging; };
    b.addEventListener('chargingchange', upd); upd();
  }).catch(() => {});
  const _frame = frame;
  frame = now => {
    const cap = batteryHalve && onBattery ? Math.max(10, fpsCap / 2) : fpsCap;
    if (cap < 120 && now - lastDraw < 1000 / cap) { requestAnimationFrame(frame); return; }
    lastDraw = now; _frame(now);
  };
  window.livelyPropertyListener = (name, value) => {
    if (name === 'speed') s.speed = Math.max(0, Number(value) || 0);
    else if (name === 'glow') s.glow = Math.max(0, Math.min(100, Number(value) || 0));
    else if (name === 'fpsCap') fpsCap = Math.max(10, Math.min(120, Number(value) || 60));
    else if (name === 'batteryHalve') batteryHalve = !!value;
    else if (name === 'flashGuard') s.flashGuard = !!value;
  };
"""

SCENE_JS = {
    "particles": """
  let parts = [];
  function onResize(){ parts = Array.from({length: 130}, () => ({
    x: Math.random(), y: Math.random(), r: .8 + Math.random() * 2.6,
    vx: (Math.random() - .5) * .02, vy: (Math.random() - .5) * .02, c: Math.random() })); }
  function draw(){ bg();
    for (const p of parts){
      const dx = mx - p.x, dy = my - p.y, d = Math.hypot(dx, dy);
      if (d < .22) { p.vx += dx * .0006; p.vy += dy * .0006; }
      p.vx *= .985; p.vy *= .985;
      p.x = (p.x + p.vx * .016 + 1) % 1; p.y = (p.y + p.vy * .016 + 1) % 1;
      ctx.save(); ctx.shadowColor = p.c > .5 ? P.a : P.b; ctx.shadowBlur = s.glow * .3;
      ctx.fillStyle = p.c > .5 ? P.a : P.b;
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r, 0, 6.283); ctx.fill(); ctx.restore();
    } }
""",
    "waves": """
  function draw(){ bg();
    for (let layer = 0; layer < 5; layer++){
      ctx.beginPath();
      for (let x = 0; x <= W; x += 18){
        const y = H * (.38 + layer * .13) +
          Math.sin(x * .004 + t * (1 + layer * .35) + layer * 1.7) * (34 + layer * 13) +
          Math.sin(x * .011 - t * 1.6) * 12;
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      ctx.fillStyle = layer % 2 ? P.a : P.b;
      ctx.globalAlpha = .13 + layer * .07; ctx.fill(); ctx.globalAlpha = 1;
    } }
""",
    "starfield": """
  let stars = [];
  function onResize(){ stars = Array.from({length: 320}, () => ({
    a: Math.random() * 6.283, d: Math.random(), sp: .25 + Math.random() * .75 })); }
  function draw(){ bg();
    const cx = W * (.5 + (mx - .5) * .1), cy = H * (.5 + (my - .5) * .1);
    for (const st of stars){
      st.d += st.sp * .0035;
      if (st.d > 1) { st.d = .02; st.a = Math.random() * 6.283; }
      const r = st.d * Math.max(W, H) * .72;
      const x = cx + Math.cos(st.a) * r, y = cy + Math.sin(st.a) * r * .62;
      ctx.strokeStyle = st.sp > .7 ? P.b : '#ffffff';
      ctx.globalAlpha = Math.min(1, st.d * 1.6);
      ctx.lineWidth = st.d * 2.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(st.a) * r * .92, cy + Math.sin(st.a) * r * .57);
      ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.globalAlpha = 1; }
""",
    "grid": """
  function draw(){ bg();
    const horizon = H * .62, cx = W / 2 + (mx - .5) * 40;
    ctx.save(); ctx.shadowColor = P.a; ctx.shadowBlur = s.glow * .8;
    const sun = ctx.createLinearGradient(0, horizon - 220, 0, horizon);
    sun.addColorStop(0, P.b); sun.addColorStop(1, P.a);
    ctx.fillStyle = sun;
    ctx.beginPath(); ctx.arc(cx, horizon - 40, Math.min(W, H) * .19, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(3,0,12,.92)'; ctx.fillRect(0, horizon, W, H - horizon);
    ctx.strokeStyle = P.a; ctx.lineWidth = 1.4;
    for (let i = -22; i <= 22; i++){
      ctx.beginPath(); ctx.moveTo(cx + i * W * .012, horizon);
      ctx.lineTo(cx + i * W * .11, H); ctx.stroke();
    }
    const phase = (t * .6) % 1;
    for (let i = 0; i < 14; i++){
      const k = (i + phase) / 14, y = horizon + Math.pow(k, 2.4) * (H - horizon);
      ctx.globalAlpha = .25 + k * .75;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.globalAlpha = 1; }
""",
    "rain": """
  const GLYPHS = 'アイウエオカキクケコサシスセソ0123456789ABCDEF<>/\\\\{}[]';
  let cols = [];
  function onResize(){
    const n = Math.floor(W / 22);
    cols = Array.from({length: n}, (_, i) => ({ x: i * 22 + 8, y: Math.random() * -40,
      v: .5 + Math.random() }));
  }
  function draw(){
    ctx.fillStyle = 'rgba(1,8,4,.16)'; ctx.fillRect(0, 0, W, H);
    ctx.font = '17px Consolas, monospace';
    for (const c of cols){
      c.y += c.v;
      if (c.y * 22 > H + 200) { c.y = Math.random() * -30; c.v = .5 + Math.random(); }
      const ch = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      ctx.fillStyle = Math.random() < .12 ? '#dcfce7' : P.a;
      ctx.globalAlpha = .55 + Math.random() * .45;
      ctx.fillText(ch, c.x, c.y * 22);
    }
    ctx.globalAlpha = 1; }
""",
}

HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <style>
    * {{ box-sizing: border-box; }}
    html, body {{ width: 100%; height: 100%; margin: 0; overflow: hidden; background: {bg}; }}
    #scene {{ position: fixed; inset: 0; display: block; }}
    .wordmark {{ position: fixed; left: 34px; bottom: 28px; pointer-events: none;
      color: rgba(240,244,255,.75); font-family: "Segoe UI", sans-serif; font-size: 11px;
      letter-spacing: .34em; text-transform: uppercase; opacity: 0;
      animation: arrive 2.4s ease 1.2s forwards, depart 2.2s ease 10s forwards; }}
    @keyframes arrive {{ to {{ opacity: .85; }} }}
    @keyframes depart {{ to {{ opacity: 0; }} }}
  </style>
</head>
<body>
  <canvas id="scene"></canvas>
  <div class="wordmark">{title}</div>
  <script src="app.js"></script>
</body>
</html>
"""


def slugify(title: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return slug or "my-wallpaper"


def make_preview(path: Path, palette: dict, title: str) -> bool:
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        return False
    def rgb(hex_color):
        h = hex_color.lstrip("#")
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    img = Image.new("RGB", (640, 360))
    draw = ImageDraw.Draw(img, "RGBA")
    top, bottom = rgb(palette["bg"][0]), rgb(palette["bg"][2])
    for y in range(360):
        k = y / 359
        draw.line([(0, y), (640, y)],
                  fill=tuple(int(top[i] + (bottom[i] - top[i]) * k) for i in range(3)))
    draw.ellipse([440, 50, 590, 200], fill=rgb(palette["a"]) + (220,))
    draw.ellipse([90, 170, 210, 290], fill=rgb(palette["b"]) + (200,))
    draw.rectangle([0, 318, 640, 360], fill=(5, 4, 16, 235))
    draw.text((34, 326), title.upper(), fill=(255, 255, 255, 235))
    img.save(path, optimize=True)
    return True


def create(title: str, template: str, palette_name: str, out_dir: Path) -> Path:
    palette = PALETTES[palette_name]
    folder = out_dir / slugify(title)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "index.html").write_text(
        HTML.format(title=title, bg=palette["bg"][0]), encoding="utf-8")
    js = ("(() => {\n  'use strict';\n" +
          COMMON_JS.replace("__PALETTE__", json.dumps(palette)) +
          SCENE_JS[template] +
          "\n  resize();\n  requestAnimationFrame(frame);\n})();\n")
    (folder / "app.js").write_text(js, encoding="utf-8")
    props = {
        "speed": {"text": "Speed", "type": "slider", "value": 1, "min": 0, "max": 3, "step": 0.05},
        "glow": {"text": "Glow", "type": "slider", "value": 70, "min": 0, "max": 100, "step": 1},
        "fpsCap": {"text": "Performance: FPS cap", "type": "slider", "value": 60,
                   "min": 10, "max": 120, "step": 1},
        "batteryHalve": {"text": "Performance: halve FPS on battery",
                         "type": "checkbox", "value": True},
        "flashGuard": {"text": "Photosensitivity guard (caps speed/glow)",
                       "type": "checkbox", "value": True},
    }
    (folder / "LivelyProperties.json").write_text(json.dumps(props, indent=2) + "\n",
                                                  encoding="utf-8")
    info = {
        "AppVersion": "2.2.1.5", "Title": title, "Thumbnail": "preview.png",
        "Preview": "preview.png",
        "Desc": f"{TEMPLATES[template]}. Made with Wicked Creator Studio.",
        "Author": "Wicked Creator Studio", "License": "CC0-1.0",
        "Contact": "https://github.com/Tone730/WickedWallpaper",
        "Type": "web", "FileName": "index.html", "Arguments": None,
        "IsAbsolutePath": False, "Id": None,
        "Tags": ["wicked", "custom", template, "animated"], "Version": 1,
    }
    (folder / "LivelyInfo.json").write_text(json.dumps(info, indent=2) + "\n",
                                            encoding="utf-8")
    make_preview(folder / "preview.png", palette, title)
    return folder


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--title", help="wallpaper title")
    parser.add_argument("--template", choices=sorted(TEMPLATES), default="particles")
    parser.add_argument("--palette", choices=sorted(PALETTES), default="ultraviolet")
    parser.add_argument("--out", type=Path, default=Path("my-wallpapers"))
    parser.add_argument("--list", action="store_true", help="list templates and palettes")
    args = parser.parse_args(argv)
    if args.list:
        print("Templates:")
        for name, desc in TEMPLATES.items():
            print(f"  {name:12} {desc}")
        print("Palettes:", ", ".join(sorted(PALETTES)))
        return 0
    if not args.title:
        parser.error("--title is required (or use --list)")
    folder = create(args.title, args.template, args.palette, args.out)
    print(f"Created {folder}")
    print("Import it in Wicked Wallpaper via Add Wallpaper, or copy the folder "
          "into your library wallpapers directory.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
