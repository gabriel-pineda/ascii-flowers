// ASCII sakura: a gnarled cherry branch reaches across a red evening sun.
// Buds swell and open in a wave from the trunk to the twig tips, then the
// spring wind starts to take the petals. Move the pointer to make a gust.
//
// Same technique as the lilies: vector shapes on a tiny offscreen canvas,
// one pixel per character cell, redrawn as coloured glyphs.
(() => {
  'use strict';

  const RAMP = ' .,:;~-=+*%#&@';
  const WORLD_W = 1300;
  const WORLD_H = 950;
  const FPS = 30;
  const TAU = Math.PI * 2;

  const PALETTES = [
    { // somei-yoshino: pale pink, almost white
      name: 'somei-yoshino',
      petal: '#ffc8d8', edge: '#fff2f5', heart: '#e2557c', eye: '#a3173f', bud: '#d9406c',
      stamen: '#ffe7ee', anther: '#f2c14e',
      sun: '#b8202e', mountain: '#271a33', snow: '#6d5d80', mist: '120,70,110',
      bark: '#5b3a33', barkHi: '#8a6153', ink: '#ffd9e4',
    },
    { // yae-zakura: double, deep pink, under a golden sun
      name: 'yae-zakura',
      petal: '#ff7aa8', edge: '#ffc2d6', heart: '#c71f5d', eye: '#7d0c35', bud: '#b31650',
      stamen: '#ffd0e0', anther: '#ffd36a',
      sun: '#d9861e', mountain: '#2a1a24', snow: '#7a5a66', mist: '140,80,70',
      bark: '#4e2f2a', barkHi: '#7f5446', ink: '#ffb0cc',
    },
    { // ume: red plum blossom under a cold moon
      name: 'ume',
      petal: '#f0294b', edge: '#ff8c9c', heart: '#8c0a24', eye: '#5c0618', bud: '#9a0c2a',
      stamen: '#ffe08a', anther: '#ffd23c',
      sun: '#a9b7e6', mountain: '#141a30', snow: '#5d6a90', mist: '70,80,130',
      bark: '#3d3030', barkHi: '#6e5a58', ink: '#ff9aa8',
    },
  ];

  const HAIKU = ['one soft gust of spring', 'a branch lets each petal go', 'pink snow, drifting east'];

  // ---------- helpers ----------
  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const prog = (T, start, dur) => clamp((T - start) / dur, 0, 1);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const rad = (d) => (d * Math.PI) / 180;

  function rgbOf(c) {
    if (c[0] === '#') {
      const n = parseInt(c.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    return c.match(/\d+/g).slice(0, 3).map(Number);
  }
  function mix(a, b, t) {
    const A = rgbOf(a), B = rgbOf(b);
    return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
  }
  function bez(p, t) {
    const u = 1 - t;
    return [
      u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
      u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1],
    ];
  }
  function bezAngle(p, t) {
    const a = bez(p, Math.max(0, t - 0.01)), b = bez(p, Math.min(1, t + 0.01));
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  // ---------- wind ----------
  // The branch is anchored off the left edge, so points further right swing more.
  // `gust` rises with the scripted spring wind and with pointer movement.
  let T = 0;
  let gust = 0;
  let pointerGust = 0;
  function windAt(t) {
    const g = Math.pow(Math.max(0, Math.sin(t * 0.42 - 1.2)), 3);
    return smooth(9, 13, t) * (0.35 + 0.65 * g);
  }
  function sway(x, y) {
    const lift = Math.pow(clamp((x + 80) / 1200, 0, 1), 1.4);
    const amp = 5 + gust * 18;
    return [
      x + Math.sin(T * 1.3 + y * 0.01) * amp * 0.35 * lift,
      y + Math.sin(T * 0.9 + x * 0.006) * amp * lift + gust * 10 * lift,
    ];
  }

  // ---------- scene ----------
  const SUN_DUR = 6;
  const BUD_GROW = 1.0;
  const OPEN_DUR = 1.6;
  const SHED_START = 10;
  const HAIKU_START = 12.5;

  function buildScene() {
    const r = rng(17);
    const S = { branches: [], blossoms: [] };

    const grow = (p0, ang, len, width, start, depth) => {
      const p3 = [p0[0] + Math.cos(ang) * len, p0[1] + Math.sin(ang) * len];
      // gnarled: push the control points off the straight line
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      const j1 = (r() - 0.5) * len * 0.4, j2 = (r() - 0.5) * len * 0.4;
      const pts = [
        p0,
        [lerp(p0[0], p3[0], 0.33) + nx * j1, lerp(p0[1], p3[1], 0.33) + ny * j1],
        [lerp(p0[0], p3[0], 0.66) + nx * j2, lerp(p0[1], p3[1], 0.66) + ny * j2],
        p3,
      ];
      const dur = 0.5 + len / 450;
      S.branches.push({ pts, w0: width, w1: width * 0.55, start, dur, depth });

      if (depth > 0) {
        const kids = depth >= 3 ? 3 : 2 + (r() < 0.4 ? 1 : 0);
        for (let k = 0; k < kids; k++) {
          const t = depth >= 3 ? 0.25 + k * 0.27 + r() * 0.08 : 0.4 + r() * 0.55;
          const side = k % 2 ? 1 : -1;
          const p = bez(pts, t);
          // cherry limbs spread sideways; a slight pull back toward horizontal
          let a = bezAngle(pts, t) + side * rad(22 + r() * 30);
          a = lerp(a, rad(-12), 0.18);
          grow(p, a, len * (0.48 + r() * 0.2), lerp(width, width * 0.55, t) * 0.62, start + dur * t, depth - 1);
        }
      }

      // blossom clusters on the thin outer twigs
      if (depth <= 1) {
        const n = depth === 0 ? 1 + Math.floor(r() * 2) : (r() < 0.5 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const t = depth === 0 ? 0.55 + (i / n) * 0.45 : 0.35 + r() * 0.6;
          const p = bez(pts, t);
          const m = 1 + Math.floor(r() * 3);
          for (let j = 0; j < m; j++) {
            const off = r() * TAU, d = 30 + r() * 30;
            const x = p[0] + Math.cos(off) * d, y = p[1] + Math.sin(off) * d - 6;
            S.blossoms.push({
              bx: p[0], by: p[1], x, y,
              size: 36 + r() * 18,
              rot: r() * TAU,
              tilt: 0.55 + r() * 0.45,
              at: start + dur * t,
              openAt: Math.max(start + dur * t + 1.4, 4.2 + ((x + 80) / 1300) * 5.2 + r() * 1.1),
              maxOpen: r() < 0.12 ? 0.25 : 1,
              rnd: Array.from({ length: 10 }, r),
            });
          }
        }
      }
    };

    // the main limb from the lower left, and a thinner one drooping in from the top
    grow([-80, 800], rad(-24), 620, 66, 0.2, 4);
    grow([-80, 70], rad(16), 430, 34, 1.4, 3);

    // a deterministic draw order mixes near and far blossoms
    S.blossoms.sort((a, b) => a.rnd[9] - b.rnd[9]);

    S.mist = Array.from({ length: 5 }, (_, i) => ({ y: 760 + i * 38, w: 500 + r() * 400, speed: 6 + r() * 10, x: r() * WORLD_W, a: 0.18 + r() * 0.14 }));
    return S;
  }

  // ---------- drawing ----------
  function strokeTaper(g, pts, upto, w0, w1, color) {
    if (upto <= 0) return;
    const N = 26;
    g.strokeStyle = color;
    g.lineCap = 'round';
    let prev = sway(...pts[0]);
    for (let i = 1; i <= N; i++) {
      const t = (upto * i) / N;
      const q = sway(...bez(pts, t));
      g.lineWidth = lerp(w0, w1, t);
      g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(q[0], q[1]); g.stroke();
      prev = q;
    }
  }

  function drawBackdrop(g, S, pal) {
    // the evening sun rises behind everything
    const sy = lerp(820, 380, easeOut(prog(T, 0, SUN_DUR)));
    const glow = g.createRadialGradient(930, sy, 120, 930, sy, 420);
    glow.addColorStop(0, `rgba(${rgbOf(pal.sun).join(',')},0.22)`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, WORLD_W, WORLD_H);
    g.fillStyle = mix(pal.sun, '#000000', 0.38);
    g.beginPath(); g.arc(930, sy, 170, 0, TAU); g.fill();
    // thin dark bands slice the lower half of the sun, like an old woodblock print
    g.fillStyle = '#000';
    for (let i = 0; i < 4; i++) {
      const by = sy + 40 + i * 34;
      g.fillRect(740, by, 380, 5 + i * 3);
    }

    // a distant snow-capped volcano
    const mx = 820, my = 520;
    g.fillStyle = pal.mountain;
    g.beginPath();
    g.moveTo(240, WORLD_H); g.lineTo(mx - 90, my + 10);
    g.quadraticCurveTo(mx, my - 18, mx + 90, my + 10);
    g.lineTo(WORLD_W + 120, WORLD_H); g.closePath(); g.fill();
    g.fillStyle = pal.snow;
    g.beginPath();
    g.moveTo(mx - 90, my + 10); g.quadraticCurveTo(mx, my - 18, mx + 90, my + 10);
    for (let i = 0; i <= 8; i++) {
      const x = lerp(mx + 120, mx - 120, i / 8);
      g.lineTo(x, my + 52 + (i % 2 ? -18 : 6));
    }
    g.closePath(); g.fill();

    // slow banks of mist at the foot of the mountain
    for (const m of S.mist) {
      const x = ((m.x + T * m.speed) % (WORLD_W + m.w)) - m.w * 0.5;
      const grad = g.createRadialGradient(x, m.y, 10, x, m.y, m.w * 0.5);
      grad.addColorStop(0, `rgba(${pal.mist},${m.a})`);
      grad.addColorStop(1, `rgba(${pal.mist},0)`);
      g.fillStyle = grad;
      g.save(); g.translate(x, m.y); g.scale(1, 0.12); g.translate(-x, -m.y);
      g.beginPath(); g.arc(x, m.y, m.w * 0.5, 0, TAU); g.fill();
      g.restore();
    }
  }

  function drawBranches(g, S, pal) {
    for (const b of S.branches) {
      const p = easeOut(prog(T, b.start, b.dur));
      if (!p) continue;
      strokeTaper(g, b.pts, p, b.w0, b.w1, pal.bark);
    }
    // a lighter ridge along the top of the thicker limbs gives the bark some form
    for (const b of S.branches) {
      if (b.depth < 2) continue;
      const p = easeOut(prog(T, b.start, b.dur));
      if (!p) continue;
      const lifted = b.pts.map(([x, y]) => [x, y - b.w0 * 0.22]);
      strokeTaper(g, lifted, p * 0.97, b.w0 * 0.28, b.w1 * 0.2, pal.barkHi);
    }
  }

  function petalPath(g, L, W) {
    // a cherry petal has a small notch at the tip
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(L * 0.25, -W * 0.95, L * 0.95, -W * 1.0, L, -W * 0.3);
    g.lineTo(L * 0.84, 0);
    g.lineTo(L, W * 0.3);
    g.bezierCurveTo(L * 0.95, W * 1.0, L * 0.25, W * 0.95, 0, 0);
  }

  function blossomState(b) {
    const grow = easeOut(prog(T, b.at + 0.3, BUD_GROW));
    const open = easeInOut(prog(T, b.openAt, OPEN_DUR)) * b.maxOpen;
    return { grow, open };
  }

  function drawBlossom(g, b, pal) {
    const { grow, open } = blossomState(b);
    if (!grow) return;
    const [bx, by] = sway(b.bx, b.by);
    const [x, y] = sway(b.x, b.y);
    // short pedicel back to the twig
    g.strokeStyle = pal.bark;
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(lerp(bx, x, grow), lerp(by, y, grow)); g.stroke();

    g.save();
    g.translate(x, y);
    g.rotate(b.rot + Math.sin(T * 1.7 + b.rnd[0] * 6) * 0.08 * (1 + gust * 3));
    g.scale(1, lerp(1, b.tilt, open));

    if (open < 0.05) {
      const r = b.size * 0.24 * grow;
      g.fillStyle = mix(pal.bud, '#000000', 0.1);
      g.beginPath(); g.ellipse(0, 0, r * 1.3, r, 0, 0, TAU); g.fill();
      g.fillStyle = pal.bud;
      g.beginPath(); g.ellipse(-r * 0.3, -r * 0.2, r * 0.7, r * 0.55, 0, 0, TAU); g.fill();
      g.restore();
      return;
    }

    const L = b.size * (0.35 + 0.65 * open);
    const W = b.size * 0.5 * (0.4 + 0.6 * open);
    const petalCol = mix(pal.bud, pal.petal, smooth(0, 0.6, open));
    for (let k = 0; k < 5; k++) {
      g.save();
      g.rotate((k * TAU) / 5 * open + b.rnd[k] * 0.15);
      const grad = g.createLinearGradient(0, 0, L, 0);
      grad.addColorStop(0, pal.heart);
      grad.addColorStop(0.35, petalCol);
      grad.addColorStop(1, pal.edge);
      petalPath(g, L * (0.92 + b.rnd[k + 5] * 0.16), W);
      g.fillStyle = grad;
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.7)';
      g.lineWidth = 5;
      g.stroke();
      g.restore();
    }
    // crimson eye and a ring of stamens
    g.fillStyle = pal.eye;
    g.beginPath(); g.arc(0, 0, b.size * 0.16 * open, 0, TAU); g.fill();
    const st = smooth(0.5, 1, open);
    if (st > 0) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + b.rnd[i % 10];
        const l = b.size * 0.42 * st;
        g.strokeStyle = pal.stamen;
        g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke();
        g.fillStyle = pal.anther;
        g.beginPath(); g.arc(Math.cos(a) * l, Math.sin(a) * l, 2.6, 0, TAU); g.fill();
      }
    }
    g.restore();
  }

  // ---------- falling petals ----------
  let petals = [];
  let shedCarry = 0;
  function shed(S, dt) {
    const rate = windAt(T) * 26 + pointerGust * 90;
    shedCarry += rate * dt;
    while (shedCarry >= 1) {
      shedCarry -= 1;
      const b = S.blossoms[(Math.random() * S.blossoms.length) | 0];
      if (blossomState(b).open < 0.9) continue;
      const [x, y] = sway(b.x, b.y);
      petals.push({
        x, y, vx: 20 + Math.random() * 30, vy: 10,
        rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 6,
        flip: Math.random() * TAU, size: b.size * (0.42 + Math.random() * 0.18),
        tint: Math.random(), phase: Math.random() * TAU,
      });
    }
    const wind = 40 + gust * 260;
    for (const p of petals) {
      p.vx = lerp(p.vx, wind + Math.sin(T * 2.1 + p.phase) * 45, 1 - Math.pow(0.2, dt));
      p.vy = lerp(p.vy, 55 + Math.sin(T * 3 + p.phase * 2) * 35, 1 - Math.pow(0.3, dt));
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.flip += dt * (3 + p.tint * 3);
    }
    petals = petals.filter((p) => p.x < WORLD_W + 120 && p.y < WORLD_H + 60);
    if (petals.length > 900) petals.splice(0, petals.length - 900);
  }

  function drawPetals(g, pal) {
    for (const p of petals) {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      // tumbling: the petal flips edge-on and back as it falls
      g.scale(1, 0.25 + 0.75 * Math.abs(Math.sin(p.flip)));
      g.translate(-p.size * 0.5, 0);
      petalPath(g, p.size, p.size * 0.5);
      g.fillStyle = mix(pal.petal, pal.edge, p.tint);
      g.fill();
      g.restore();
    }
  }

  function drawScene(g, S, pal) {
    drawBackdrop(g, S, pal);
    drawBranches(g, S, pal);
    for (const b of S.blossoms) drawBlossom(g, b, pal);
    drawPetals(g, pal);
  }

  // ---------- ascii renderer ----------
  const screen = document.getElementById('screen');
  const sctx = screen.getContext('2d');
  const off = document.createElement('canvas');
  const octx = off.getContext('2d', { willReadFrequently: true });

  let cols = 0, rows = 0, cellW = 0, cellH = 0, fontSize = 0, dpr = 1;
  const styleCache = new Map();
  function style(r, g, b) {
    const key = (r << 16) | (g << 8) | b;
    let s = styleCache.get(key);
    if (!s) { s = `rgb(${r},${g},${b})`; styleCache.set(key, s); }
    return s;
  }
  const FONT = 'Menlo, Consolas, "DejaVu Sans Mono", monospace';

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    fontSize = clamp(Math.floor(Math.min(w / 120, h / 80)), 5, 11);
    sctx.font = `bold ${fontSize}px ${FONT}`;
    cellW = sctx.measureText('M').width || fontSize * 0.6;
    cellH = fontSize;
    screen.width = Math.floor(w * dpr);
    screen.height = Math.floor(h * dpr);
    cols = Math.ceil(w / cellW);
    rows = Math.ceil(h / cellH);
    off.width = cols;
    off.height = rows;
  }

  function drawHaiku(pal) {
    const shown = Math.floor((T - HAIKU_START) * 16);
    if (shown <= 0) return;
    const size = Math.max(11, Math.round(fontSize * 1.5));
    sctx.font = `italic ${size}px ${FONT}`;
    sctx.textBaseline = 'alphabetic';
    sctx.textAlign = 'right';
    const w = window.innerWidth, h = window.innerHeight;
    let left = shown;
    HAIKU.forEach((line, i) => {
      const part = line.slice(0, clamp(left, 0, line.length));
      left -= line.length + 6;
      sctx.fillStyle = pal.ink;
      sctx.globalAlpha = 0.85;
      sctx.fillText(part, w - size * 2, h - size * 2 - (HAIKU.length - 1 - i) * size * 1.6);
    });
    sctx.globalAlpha = 1;
    sctx.textAlign = 'left';
    sctx.font = `bold ${fontSize}px ${FONT}`;
  }

  function render(S, pal) {
    const aspect = cellH / cellW;
    const sx = Math.max(cols / WORLD_W, (rows * aspect) / WORLD_H);
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.fillStyle = '#000';
    octx.fillRect(0, 0, cols, rows);
    // cover the screen (crop rather than letterbox), anchored to the left where the branch grows from
    octx.setTransform(sx, 0, 0, sx / aspect, Math.min(0, (cols - WORLD_W * sx) / 2), (rows - (WORLD_H * sx) / aspect) / 2);

    drawScene(octx, S, pal);

    const data = octx.getImageData(0, 0, cols, rows).data;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.fillStyle = '#000';
    sctx.fillRect(0, 0, screen.width, screen.height);
    sctx.save();
    sctx.globalAlpha = 0.45;
    sctx.filter = `blur(${Math.round(cellH * 0.45)}px)`;
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(off, 0, 0, cols * cellW, rows * cellH);
    sctx.restore();
    sctx.textBaseline = 'top';
    sctx.font = `bold ${fontSize}px ${FONT}`;
    const n = RAMP.length - 1;
    const flick = Math.floor(T * 8);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const m = Math.max(r, g, b);
        if (m < 14) continue;
        const v = m / 255;
        const h = ((x * 73856093) ^ (y * 19349663) ^ (flick * 83492791)) >>> 0;
        const j = h % 7 === 0 ? (h & 8 ? 1 : -1) : 0;
        const idx = clamp(Math.round(Math.pow(v, 0.7) * n) + j, 1, n);
        const k = Math.min(1.25, (40 + 215 * v) / m);
        sctx.fillStyle = style(Math.min(255, (r * k) | 0) & 0xf8, Math.min(255, (g * k) | 0) & 0xf8, Math.min(255, (b * k) | 0) & 0xf8);
        sctx.fillText(RAMP[idx], x * cellW, y * cellH);
      }
    }
    drawHaiku(pal);
  }

  // ---------- loop ----------
  const S = buildScene();
  let palette = 0;
  let t0 = performance.now();
  let last = 0;
  let prevT = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 1000 / FPS) return;
    last = now;
    T = (now - t0) / 1000;
    const dt = clamp(T - prevT, 0, 0.1);
    prevT = T;
    pointerGust *= Math.pow(0.15, dt);
    gust = clamp(windAt(T) + pointerGust, 0, 1.6);
    if (T > SHED_START) shed(S, dt);
    render(S, PALETTES[palette]);
  }

  const replay = () => { t0 = performance.now(); prevT = 0; petals = []; pointerGust = 0; };
  window.addEventListener('resize', resize);
  screen.addEventListener('click', replay);
  let lastX = null;
  window.addEventListener('pointermove', (e) => {
    if (lastX !== null) pointerGust = clamp(pointerGust + Math.abs(e.clientX - lastX) / window.innerWidth * 1.5, 0, 1);
    lastX = e.clientX;
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'r') replay();
    if (e.key === 'p' || e.key === 'c') { palette = (palette + 1) % PALETTES.length; replay(); }
  });

  // ?t=8 starts 8s in, ?p=1 picks a palette
  const q = new URLSearchParams(location.search);
  if (q.has('p')) palette = clamp(+q.get('p') | 0, 0, PALETTES.length - 1);
  if (q.has('t')) {
    const start = +q.get('t');
    t0 = performance.now() - start * 1000;
    prevT = start;
    // run the petal simulation forward so a deep link opens mid-snowfall
    for (T = Math.max(SHED_START, start - 12); T < start; T += 1 / FPS) {
      gust = windAt(T);
      shed(S, 1 / FPS);
    }
  }

  resize();
  requestAnimationFrame(frame);
})();
