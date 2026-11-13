// ASCII night bloom: the queen of the night (Epiphyllum oxypetalum) opens
// after dark and closes again by dawn. One loop is one night, from 7 pm to
// 6:30 am, compressed into about 40 seconds.
//
// Flat, scalloped leaf-stems arch up from below. Long floral tubes hook up
// from their edges and lift heavy buds that unfurl into wide white flowers.
// Fireflies drift in and follow the pointer; a hawk moth comes to feed.
// At first light the flowers droop and close.
(() => {
  'use strict';

  const RAMP = " .'`,:;~-+=<>!?ilcvxzoaeXYUJCLQ0OZmwqpdbkh#MW&8%B@";
  const WORLD_W = 1200;
  const WORLD_H = 1000;
  const FPS = 30;
  const TAU = Math.PI * 2;

  // timeline (seconds)
  const TUBE_AT = [1.8, 2.6, 3.4];
  const OPEN_AT = [6.5, 9.0, 11.5];
  const OPEN_DUR = 6;
  const FIREFLY_START = 7;
  const MOTH_IN = 15, MOTH_OUT = 23;
  const DAWN = 26;
  const FADE = 35;
  const CYCLE = 39;

  const PALETTES = [
    { // moonlight: the real flower
      name: 'moonlight',
      skyDusk: ['#0c0d30', '#2b1546', '#6e2c4c'], skyNight: ['#000000', '#020309', '#0b0a1c'], skyDawn: ['#12224a', '#45305a', '#d27a5a'],
      star: '220,228,255', moon: '#d6defa',
      leaf0: '#123d1c', leaf1: '#2e7a2c', leaf2: '#5aa83c', rib: 'rgba(170,210,120,0.55)',
      tube: '#8a4e3a', sepal: '#d39466', sepalTip: '#f0c49a',
      petal: '#fbf8ef', petalEdge: '#ffffff', throat: '#d8ecb4', stamen: '#f6efc8', anther: '#fff0a0', stigma: '#fffbe0',
      wilt: '#b59a7a', firefly: '#d8ff6a', moth: '#b8865c', mothBand: '#4a2e20', aura: '255,255,240', ink: '#c8d2f0',
    },
    { // bioluminescent: an imagined night in a glowing forest
      name: 'bioluminescent',
      skyDusk: ['#03122a', '#0c2a46', '#1d5a6a'], skyNight: ['#000000', '#01060a', '#031418'], skyDawn: ['#120a3a', '#3a1a6a', '#b04aa0'],
      star: '150,255,240', moon: '#9ffff0',
      leaf0: '#032a2e', leaf1: '#0a6a68', leaf2: '#1ec8b0', rib: 'rgba(120,255,230,0.6)',
      tube: '#7a2a8a', sepal: '#ff4fd8', sepalTip: '#ffb0f0',
      petal: '#8ff6ff', petalEdge: '#e8ffff', throat: '#3a5aff', stamen: '#ffe2ff', anther: '#ff9af4', stigma: '#ffffff',
      wilt: '#4a5a8a', firefly: '#ff7af0', moth: '#8a7aff', mothBand: '#3a2a8a', aura: '120,240,255', ink: '#9ff6ec',
    },
  ];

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
  const wrapPi = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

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

  // a still night: only the faintest breathing movement, anchored at the ground
  let T = 0;
  function sway(x, y) {
    const lift = clamp((1000 - y) / 800, 0, 1);
    return [x + Math.sin(T * 0.6 + y * 0.004) * 5 * lift, y + Math.sin(T * 0.45 + x * 0.003) * 2 * lift];
  }

  // ---------- scene ----------
  function buildScene() {
    const r = rng(5);
    const S = {};

    // flat leaf-stems fanning up from a hidden pot below the frame
    S.leaves = [
      [-170, 0.95], [-125, 1.05], [-95, 1.0], [-70, 0.75], [-45, 0.95], [-20, 0.9], [-150, 0.7], [-30, 0.7],
    ].map(([deg, k], i) => {
      const base = [600 + (r() - 0.5) * 80, 1060];
      const len = 560 * k + r() * 80;
      const a = rad(deg + (r() - 0.5) * 10);
      // arch: rise steeply, then bend out and over
      const outward = Math.cos(a) * len;
      const tip = [base[0] + outward * 1.05, base[1] + Math.sin(a) * len * 0.72 + Math.abs(outward) * 0.12];
      const pts = [base, [base[0] + outward * 0.15, base[1] - len * 0.55], [base[0] + outward * 0.7, tip[1] - len * 0.18], tip];
      return { pts, w: 34 + r() * 18, waves: 7 + Math.floor(r() * 4), start: i * 0.25 + r() * 0.3, back: i >= 6 };
    });

    // three flowers, the largest in the middle
    const heads = [
      { x: 600, y: 410, R: 170, side: 1 },
      { x: 300, y: 560, R: 120, side: -1 },
      { x: 905, y: 520, R: 130, side: 1 },
    ];
    S.flowers = heads.map((h, i) => {
      // the tube hooks down from a leaf edge, then curves up to hold the flower
      const base = [h.x - h.side * 120, h.y + 330];
      const tube = [base, [base[0] + h.side * 40, base[1] + 70], [h.x - h.side * 30, h.y + 210], [h.x, h.y]];
      const ring = (n, jit) => Array.from({ length: n }, (_, k) => (k / n) * TAU + (r() - 0.5) * jit);
      return {
        ...h, tube,
        tubeAt: TUBE_AT[i], openAt: OPEN_AT[i], wiltDelay: i * 1.2,
        sepals: ring(16, 0.25), sepalLen: Array.from({ length: 16 }, () => 0.95 + r() * 0.25),
        outer: ring(11, 0.15), inner: ring(9, 0.2),
        stamens: Array.from({ length: 34 }, () => [r() * TAU, 0.6 + r() * 0.4, (r() - 0.5) * 0.6]),
      };
    });

    S.stars = Array.from({ length: 280 }, () => ({
      x: r() * WORLD_W, y: Math.pow(r(), 1.3) * 820, b: 0.12 + r() * 0.35 + (r() < 0.06 ? 0.45 : 0), s: 3 + r() * 4, ph: r() * TAU, sp: 0.8 + r() * 2.5,
    }));

    S.fireflies = Array.from({ length: 30 }, () => ({
      hx: 120 + r() * 960, hy: 250 + r() * 650, ox: (r() - 0.5) * 260, oy: (r() - 0.5) * 200,
      ax: 30 + r() * 70, ay: 20 + r() * 50, fx: 0.2 + r() * 0.5, fy: 0.25 + r() * 0.5, ph: r() * TAU, blink: 1.2 + r() * 1.8,
      delay: r() * 6,
    }));
    return S;
  }

  // ---------- sky ----------
  function skyColors(pal) {
    const night = smooth(0, 5, T);
    const dawn = smooth(DAWN, DAWN + 7, T);
    return [0, 1, 2].map((i) => mix(mix(pal.skyDusk[i], pal.skyNight[i], night), pal.skyDawn[i], dawn));
  }

  function drawSky(g, S, pal) {
    const [top, mid, low] = skyColors(pal);
    const grad = g.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, top);
    grad.addColorStop(0.55, mid);
    grad.addColorStop(1, low);
    g.fillStyle = grad;
    g.fillRect(-400, -200, WORLD_W + 800, WORLD_H + 400);

    const vis = smooth(1, 5, T) * (1 - smooth(DAWN, DAWN + 5, T));
    if (vis > 0) {
      for (const s of S.stars) {
        const tw = 0.55 + 0.45 * Math.sin(T * s.sp + s.ph);
        g.fillStyle = `rgba(${pal.star},${s.b * tw * vis})`;
        g.fillRect(s.x, s.y, s.s, s.s);
      }
    }

    // a crescent moon arcs slowly over the left of the sky
    const mt = prog(T, 0, DAWN + 6);
    const mx = lerp(110, 440, mt), my = 360 - Math.sin(mt * Math.PI) * 70;
    const moonVis = smooth(0.5, 4, T) * (1 - 0.6 * smooth(DAWN + 2, DAWN + 8, T));
    g.save();
    g.globalAlpha = moonVis;
    const halo = g.createRadialGradient(mx, my, 40, mx, my, 200);
    halo.addColorStop(0, `rgba(${rgbOf(pal.moon).join(',')},0.16)`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(mx, my, 200, 0, TAU); g.fill();
    g.beginPath(); g.arc(mx, my, 58, 0, TAU); g.clip();
    g.fillStyle = pal.moon;
    g.fillRect(mx - 60, my - 60, 120, 120);
    g.fillStyle = mid;
    g.beginPath(); g.arc(mx + 26, my - 14, 54, 0, TAU); g.fill();
    g.restore();
  }

  // ---------- plant ----------
  function drawLeaf(g, lf, pal, wilt) {
    const p = easeOut(prog(T, lf.start, 2.8));
    if (!p) return;
    const N = 48;
    const L = [], R = [];
    for (let i = 0; i <= N; i++) {
      const t = (p * i) / N;
      const c = bez(lf.pts, t);
      const a = bezAngle(lf.pts, t);
      // lance shape with scalloped (crenate) margins
      const body = Math.pow(Math.sin(Math.PI * clamp(t * 0.98 + 0.02, 0, 1)), 0.75);
      const scallop = 0.82 + 0.22 * Math.abs(Math.sin(t * lf.waves * Math.PI));
      const w = lf.w * body * scallop * (0.5 + 0.5 * p);
      const nx = -Math.sin(a), ny = Math.cos(a);
      L.push(sway(c[0] + nx * w, c[1] + ny * w));
      R.push(sway(c[0] - nx * w, c[1] - ny * w));
    }
    g.beginPath();
    g.moveTo(L[0][0], L[0][1]);
    for (const q of L) g.lineTo(q[0], q[1]);
    for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
    g.closePath();
    const b = sway(...lf.pts[0]), e = sway(...bez(lf.pts, p));
    const grad = g.createLinearGradient(b[0], b[1], e[0], e[1]);
    const shade = lf.back ? 0.45 : 0;
    grad.addColorStop(0, mix(pal.leaf0, '#000000', shade));
    grad.addColorStop(0.6, mix(pal.leaf1, '#000000', shade));
    grad.addColorStop(1, mix(pal.leaf2, '#000000', shade + wilt * 0.2));
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.6)';
    g.lineWidth = 5;
    g.stroke();
    // midrib
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const q = sway(...bez(lf.pts, (p * i) / N));
      i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]);
    }
    g.strokeStyle = pal.rib;
    g.lineWidth = 4;
    g.stroke();
  }

  function strokeCurve(g, pts, upto, width, color) {
    if (upto <= 0) return;
    const N = 30;
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const q = sway(...bez(pts, (upto * i) / N));
      i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]);
    }
    g.lineWidth = width;
    g.strokeStyle = color;
    g.lineCap = 'round';
    g.stroke();
  }

  function sepalPath(g, L, W) {
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(L * 0.5, -W, L, 0);
    g.quadraticCurveTo(L * 0.5, W, 0, 0);
  }
  function petalPath(g, L, W) {
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(L * 0.2, -W * 0.5, L * 0.7, -W * 1.15, L, 0);
    g.bezierCurveTo(L * 0.7, W * 1.15, L * 0.2, W * 0.5, 0, 0);
  }

  function flowerState(f) {
    const tube = easeOut(prog(T, f.tubeAt, 2.6));
    const bud = easeOut(prog(T, f.tubeAt + 1.6, 3));
    const wilt = smooth(DAWN + f.wiltDelay, DAWN + f.wiltDelay + 6, T);
    const open = easeInOut(prog(T, f.openAt, OPEN_DUR)) * (1 - 0.78 * wilt);
    return { tube, bud, open, wilt };
  }

  function drawFlower(g, f, pal) {
    const { tube, bud, open, wilt } = flowerState(f);
    strokeCurve(g, f.tube, tube, f.R * 0.075, pal.tube);
    if (tube < 0.85 || !bud) return;

    const [x, y] = sway(f.x, f.y);
    // closed, everything points along the tube; open, it fans out to face us.
    // at dawn the head droops sideways on its tube.
    const dir = bezAngle(f.tube, 1) + f.side * wilt * rad(65);
    const R = f.R * (0.4 + 0.6 * bud);
    const fade = (c) => mix(c, pal.wilt, wilt * 0.7);

    // scent made visible: a faint aura around the open flower
    if (open > 0.2) {
      const aura = g.createRadialGradient(x, y, R * 0.3, x, y, R * 1.9);
      aura.addColorStop(0, `rgba(${pal.aura},${0.12 * open})`);
      aura.addColorStop(1, `rgba(${pal.aura},0)`);
      g.fillStyle = aura;
      g.beginPath(); g.arc(x, y, R * 1.9, 0, TAU); g.fill();
    }

    g.save();
    g.translate(x, y);
    g.scale(1, lerp(1, 0.86, open));
    const spread = (a) => dir + wrapPi(a - dir) * open;
    const narrow = 0.35 + 0.65 * open;

    const drawSepals = () => {
      f.sepals.forEach((a, k) => {
        g.save();
        g.rotate(spread(a) + Math.sin(T * 0.8 + k) * 0.015);
        const L = R * 1.08 * f.sepalLen[k] * (0.55 + 0.45 * open);
        sepalPath(g, L, R * 0.075 * (1 + (1 - open)));
        const grad = g.createLinearGradient(0, 0, L, 0);
        grad.addColorStop(0, fade(pal.tube));
        grad.addColorStop(0.5, fade(pal.sepal));
        grad.addColorStop(1, fade(pal.sepalTip));
        g.fillStyle = grad;
        g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.5)';
        g.lineWidth = 3;
        g.stroke();
        g.restore();
      });
    };
    const drawPetals = (angles, len, wid) => {
      angles.forEach((a) => {
        g.save();
        g.rotate(spread(a));
        const L = R * len * (0.5 + 0.5 * open);
        petalPath(g, L, R * wid * narrow);
        const grad = g.createLinearGradient(0, 0, L, 0);
        grad.addColorStop(0, fade(pal.throat));
        grad.addColorStop(0.35, fade(pal.petal));
        grad.addColorStop(1, fade(pal.petalEdge));
        g.fillStyle = grad;
        g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.55)';
        g.lineWidth = 4;
        g.stroke();
        g.restore();
      });
    };

    // the bud is wrapped in its reddish sepals; once open they lie behind the white cup
    if (open < 0.35) {
      drawPetals(f.outer, 0.85, 0.2);
      drawSepals();
    } else {
      drawSepals();
      drawPetals(f.outer, 0.85, 0.2);
      drawPetals(f.inner, 0.62, 0.22);
    }

    // a dense brush of stamens and the star-shaped stigma
    const st = smooth(0.45, 1, open);
    if (st > 0) {
      for (const [a, l, c] of f.stamens) {
        const L = R * 0.36 * l * st;
        const ex = Math.cos(a) * L, ey = Math.sin(a) * L;
        g.strokeStyle = fade(pal.stamen);
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(ex * 0.5 - ey * c, ey * 0.5 + ex * c, ex, ey); g.stroke();
        g.fillStyle = fade(pal.anther);
        g.beginPath(); g.arc(ex, ey, 3.5, 0, TAU); g.fill();
      }
      g.fillStyle = fade(pal.stigma);
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const rr = (i % 2 ? 0.05 : 0.16) * R * st;
        const a = (i / 24) * TAU + T * 0.05;
        i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath(); g.fill();
    }
    g.restore();
  }

  // ---------- night life ----------
  let pointer = null;
  function drawFireflies(g, S, pal) {
    const vis = smooth(FIREFLY_START, FIREFLY_START + 3, T) * (1 - smooth(DAWN + 1, DAWN + 5, T));
    if (vis <= 0) return;
    const rgb = rgbOf(pal.firefly).join(',');
    for (const f of S.fireflies) {
      const here = smooth(FIREFLY_START + f.delay, FIREFLY_START + f.delay + 2, T) * vis;
      if (!here) continue;
      // each firefly wanders around a home point; the homes drift toward the pointer
      if (pointer) {
        f.hx = lerp(f.hx, pointer[0] + f.ox, 0.02);
        f.hy = lerp(f.hy, pointer[1] + f.oy, 0.02);
      }
      const x = f.hx + Math.sin(T * f.fx + f.ph) * f.ax + Math.sin(T * f.fx * 2.3) * 12;
      const y = f.hy + Math.sin(T * f.fy + f.ph * 1.7) * f.ay;
      const b = Math.pow(Math.max(0, Math.sin(T * f.blink + f.ph)), 3) * here;
      if (b < 0.02) continue;
      const glow = g.createRadialGradient(x, y, 0, x, y, 20);
      glow.addColorStop(0, `rgba(${rgb},${b})`);
      glow.addColorStop(0.35, `rgba(${rgb},${b * 0.45})`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = glow;
      g.beginPath(); g.arc(x, y, 20, 0, TAU); g.fill();
    }
  }

  function mothAt(S) {
    if (T < MOTH_IN || T > MOTH_OUT + 4) return null;
    const f = S.flowers[0];
    const [fx, fy] = sway(f.x, f.y);
    const hover = [fx + f.R * 1.05 + Math.sin(T * 2.7) * 18, fy - f.R * 0.8 + Math.sin(T * 4.1) * 12];
    if (T < MOTH_IN + 4) {
      // swoop in from the upper right in a loose spiral
      const k = easeInOut(prog(T, MOTH_IN, 4));
      const loop = (1 - k) * 160;
      return [lerp(1350, hover[0], k) + Math.cos(k * 9) * loop, lerp(120, hover[1], k) + Math.sin(k * 9) * loop * 0.6];
    }
    if (T > MOTH_OUT) {
      const k = easeInOut(prog(T, MOTH_OUT, 4));
      return [lerp(hover[0], -200, k), lerp(hover[1], 80, k) - Math.sin(k * Math.PI) * 120];
    }
    return hover;
  }

  function drawMoth(g, S, pal) {
    const m = mothAt(S);
    if (!m) return;
    const [x, y] = m;
    const flap = 0.25 + 0.75 * Math.abs(Math.sin(T * 26));
    g.save();
    g.translate(x, y);
    g.scale(1.9, 1.9);
    // head to the left, tilted down toward the flower's throat
    g.rotate(rad(-28));
    // hind wings, fore wings, then the body; wings fold toward the body as they beat
    const wing = (sx, sy, len, wid, col) => {
      g.save();
      g.scale(1, sy);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.3 * sx, -wid, len * sx, -wid * 0.35);
      g.quadraticCurveTo(len * 0.7 * sx, wid * 0.4, 0, wid * 0.25);
      g.fillStyle = col;
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      g.lineWidth = 3;
      g.stroke();
      g.restore();
    };
    wing(1, flap, 38, 26, pal.mothBand);
    wing(1, -flap, 38, 26, pal.mothBand);
    wing(1, flap, 62, 30, pal.moth);
    wing(1, -flap, 62, 30, pal.moth);
    g.fillStyle = pal.mothBand;
    g.beginPath(); g.ellipse(-6, 0, 30, 8, 0, 0, TAU); g.fill();
    // the long proboscis reaches toward the flower's throat
    g.strokeStyle = pal.moth;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(-34, 2); g.quadraticCurveTo(-80, 6, -125, 26); g.stroke();
    g.restore();
  }

  function drawScene(g, S, pal) {
    drawSky(g, S, pal);
    const wilt = smooth(DAWN, DAWN + 8, T);
    for (const lf of S.leaves) if (lf.back) drawLeaf(g, lf, pal, wilt);
    for (const lf of S.leaves) if (!lf.back) drawLeaf(g, lf, pal, wilt);
    // back flowers first, the big one in front
    drawFlower(g, S.flowers[1], pal);
    drawFlower(g, S.flowers[2], pal);
    drawFlower(g, S.flowers[0], pal);
    drawFireflies(g, S, pal);
    drawMoth(g, S, pal);
    // the night fades out before it starts again
    const out = smooth(FADE, CYCLE - 0.5, T);
    if (out > 0) {
      g.fillStyle = `rgba(0,0,0,${out})`;
      g.fillRect(-400, -200, WORLD_W + 800, WORLD_H + 400);
    }
  }

  // ---------- ascii renderer ----------
  const screen = document.getElementById('screen');
  const sctx = screen.getContext('2d');
  const off = document.createElement('canvas');
  const octx = off.getContext('2d', { willReadFrequently: true });

  let cols = 0, rows = 0, cellW = 0, cellH = 0, fontSize = 0, dpr = 1;
  let view = { sx: 1, ox: 0, oy: 0, aspect: 2 };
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
    fontSize = clamp(Math.floor(Math.min(w / 120, h / 85)), 5, 11);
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

  function clockText() {
    // 19:00 at the start, 06:30 at the fade
    const mins = (19 * 60 + (clamp(T, 0, FADE) / FADE) * 690) % 1440;
    const hh = String(Math.floor(mins / 60)).padStart(2, '0');
    const mm = String(Math.floor(mins % 60)).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function drawOverlay(pal) {
    const w = window.innerWidth, h = window.innerHeight;
    const size = Math.max(11, Math.round(fontSize * 1.4));
    const alpha = smooth(0.5, 2, T) * (1 - smooth(FADE, CYCLE - 0.5, T));
    sctx.globalAlpha = alpha * 0.8;
    sctx.fillStyle = pal.ink;
    sctx.textBaseline = 'top';
    sctx.font = `bold ${size * 1.6}px ${FONT}`;
    sctx.fillText(clockText(), size * 2, size * 1.6);
    sctx.font = `italic ${size}px ${FONT}`;
    sctx.fillText('epiphyllum oxypetalum · queen of the night', size * 2, size * 1.6 + size * 2.2);
    const lines = ['she opens once, after dark,', 'and is gone by morning.'];
    const shown = Math.floor((T - (DAWN + 3)) * 16);
    if (shown > 0) {
      sctx.textAlign = 'right';
      sctx.textBaseline = 'alphabetic';
      let left = shown;
      lines.forEach((line, i) => {
        sctx.fillText(line.slice(0, clamp(left, 0, line.length)), w - size * 2, h - size * 2 - (lines.length - 1 - i) * size * 1.6);
        left -= line.length + 6;
      });
      sctx.textAlign = 'left';
    }
    sctx.globalAlpha = 1;
  }

  function render(S, pal) {
    const aspect = cellH / cellW;
    // cover the screen; crop the edges rather than letterbox
    const sx = Math.max(cols / WORLD_W, (rows * aspect) / WORLD_H);
    const ox = (cols - WORLD_W * sx) / 2, oy = (rows - (WORLD_H * sx) / aspect) / 2;
    view = { sx, ox, oy, aspect };
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.fillStyle = '#000';
    octx.fillRect(0, 0, cols, rows);
    octx.setTransform(sx, 0, 0, sx / aspect, ox, oy);

    drawScene(octx, S, pal);

    const data = octx.getImageData(0, 0, cols, rows).data;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.fillStyle = '#000';
    sctx.fillRect(0, 0, screen.width, screen.height);
    sctx.save();
    sctx.globalAlpha = 0.5;
    sctx.filter = `blur(${Math.round(cellH * 0.6)}px)`;
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(off, 0, 0, cols * cellW, rows * cellH);
    sctx.restore();
    sctx.textBaseline = 'top';
    sctx.font = `bold ${fontSize}px ${FONT}`;
    const n = RAMP.length - 1;
    const flick = Math.floor(T * 6);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const m = Math.max(r, g, b);
        if (m < 16) continue;
        const v = m / 255;
        const h = ((x * 73856093) ^ (y * 19349663) ^ (flick * 83492791)) >>> 0;
        const j = h % 5 === 0 ? (h & 8 ? 2 : -2) : 0;
        const idx = clamp(Math.round(Math.pow(v, 0.8) * n) + j, 1, n);
        const k = Math.min(1.3, (36 + 219 * v) / m);
        sctx.fillStyle = style(Math.min(255, (r * k) | 0) & 0xf8, Math.min(255, (g * k) | 0) & 0xf8, Math.min(255, (b * k) | 0) & 0xf8);
        sctx.fillText(RAMP[idx], x * cellW, y * cellH);
      }
    }
    drawOverlay(pal);
  }

  // ---------- loop ----------
  const S = buildScene();
  let palette = 0;
  let t0 = performance.now();
  let last = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 1000 / FPS) return;
    last = now;
    T = ((now - t0) / 1000) % CYCLE;
    render(S, PALETTES[palette]);
  }

  const replay = () => { t0 = performance.now(); };
  window.addEventListener('resize', resize);
  screen.addEventListener('click', replay);
  window.addEventListener('pointermove', (e) => {
    // screen pixels → world units, so fireflies gather where the pointer is
    const cx = e.clientX / cellW, cy = e.clientY / cellH;
    pointer = [(cx - view.ox) / view.sx, (cy - view.oy) / (view.sx / view.aspect)];
  });
  window.addEventListener('pointerleave', () => { pointer = null; });
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'r') replay();
    if (e.key === 'p' || e.key === 'c') palette = (palette + 1) % PALETTES.length;
  });

  // ?t=14 starts 14s into the night, ?p=1 picks a palette
  const q = new URLSearchParams(location.search);
  if (q.has('p')) palette = clamp(+q.get('p') | 0, 0, PALETTES.length - 1);
  if (q.has('t')) t0 = performance.now() - +q.get('t') * 1000;

  resize();
  requestAnimationFrame(frame);
})();
