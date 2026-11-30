// ASCII sakura: a gnarled cherry branch reaches across a red evening sun.
// Buds swell and open in a wave from the trunk to the twig tips, then the
// spring wind starts to take the petals. Move the pointer to make a gust.
//
// The scene is drawn with canvas shapes; ../shared/ascii-screen.js turns it
// into coloured glyphs.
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
  const { rng, clamp, lerp, prog, easeOut, easeInOut, smooth, rad, rgbOf, mix, bez, bezAngle } = AsciiScreen.util;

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
  const view = AsciiScreen.create({
    canvas: screen, ramp: RAMP, world: [WORLD_W, WORLD_H],
    anchorLeft: true, // the branch grows in from the left edge
    density: [120, 80],
    glow: { alpha: 0.45, blur: 0.45 },
    floor: 14, curve: 0.7,
    shimmer: { rate: 8, odds: 7, step: 1 },
    lift: { base: 40, max: 1.25 },
  });

  // the haiku types itself out, bottom right
  function drawHaiku(ctx, pal) {
    const shown = Math.floor((T - HAIKU_START) * 16);
    if (shown <= 0) return;
    const size = Math.max(11, Math.round(view.fontSize * 1.5));
    ctx.font = `italic ${size}px ${view.font}`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'right';
    ctx.fillStyle = pal.ink;
    ctx.globalAlpha = 0.85;
    const right = innerWidth - size * 2, bottom = innerHeight - size * 2;
    let budget = shown;
    HAIKU.forEach((line, i) => {
      ctx.fillText(line.slice(0, clamp(budget, 0, line.length)), right, bottom - (HAIKU.length - 1 - i) * size * 1.6);
      budget -= line.length + 6; // a short pause between lines
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  const render = (S, pal) => view.draw(T, (g) => drawScene(g, S, pal), (ctx) => drawHaiku(ctx, pal));

  // ---------- loop ----------
  const S = buildScene();
  let palette = 0;
  let t0 = performance.now();
  let prevT = 0;

  function tick(now) {
    T = (now - t0) / 1000;
    const dt = clamp(T - prevT, 0, 0.1);
    prevT = T;
    pointerGust *= Math.pow(0.15, dt);
    gust = clamp(windAt(T) + pointerGust, 0, 1.6);
    if (T > SHED_START) shed(S, dt);
    render(S, PALETTES[palette]);
  }

  const replay = () => { t0 = performance.now(); prevT = 0; petals = []; pointerGust = 0; };
  window.addEventListener('resize', view.resize);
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

  view.resize();
  AsciiScreen.loop(FPS, tick);
})();
