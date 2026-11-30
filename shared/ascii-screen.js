// ascii-screen: draw a scene with ordinary canvas shapes, then show it as
// coloured text. Used by the sakura and night bloom scenes.
//
// The scene is drawn onto a tiny offscreen canvas that has one pixel per
// character cell. Each pixel then becomes one glyph: the brighter the pixel,
// the denser the glyph, and the glyph takes the pixel's colour. A soft,
// blurred copy of the tiny canvas sits underneath as a glow.
//
//   const screen = AsciiScreen.create({ canvas, ramp: ' .:-=+*#%@', world: [1200, 1000] });
//   AsciiScreen.loop(30, (now) => screen.draw(T, (g) => drawScene(g), (ctx) => drawText(ctx)));
//
// The small maths helpers in AsciiScreen.util are standard formulas.
window.AsciiScreen = (() => {
  'use strict';

  // ---------- maths helpers ----------
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  // 0 → 1 over [start, start + dur]
  const prog = (T, start, dur) => clamp((T - start) / dur, 0, 1);
  const easeOut = (t) => 1 - (1 - t) ** 3;                                   // cubic ease-out
  const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2); // cubic ease-in-out
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }; // smoothstep
  const rad = (deg) => deg * Math.PI / 180;
  const TAU = Math.PI * 2;
  const wrapPi = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);          // angle into [-π, π)

  // Seeded random numbers: mulberry32 (public domain). The same seed always
  // gives the same scene.
  function rng(seed) {
    let a = seed >>> 0;
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let z = a;
      z = Math.imul(z ^ (z >>> 15), z | 1);
      z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };
  }

  // '#rrggbb' or 'rgb(r,g,b)' / 'rgba(...)' → [r, g, b]
  function rgbOf(c) {
    if (c.charAt(0) === '#') {
      const v = parseInt(c.slice(1, 7), 16);
      return [v >> 16, (v >> 8) & 0xff, v & 0xff];
    }
    const parts = c.slice(c.indexOf('(') + 1).split(',');
    return [parseFloat(parts[0]), parseFloat(parts[1]), parseFloat(parts[2])];
  }
  function mix(a, b, t) {
    const p = rgbOf(a), q = rgbOf(b);
    const ch = (i) => Math.round(p[i] + (q[i] - p[i]) * t);
    return 'rgb(' + ch(0) + ',' + ch(1) + ',' + ch(2) + ')';
  }

  // Cubic Bézier through four control points [[x,y] x4], and its direction.
  function bez(p, t) {
    const s = 1 - t;
    const w0 = s * s * s, w1 = 3 * s * s * t, w2 = 3 * s * t * t, w3 = t * t * t;
    return [
      w0 * p[0][0] + w1 * p[1][0] + w2 * p[2][0] + w3 * p[3][0],
      w0 * p[0][1] + w1 * p[1][1] + w2 * p[2][1] + w3 * p[3][1],
    ];
  }
  function bezAngle(p, t) {
    const s = 1 - t;
    // derivative of the cubic
    const dx = 3 * (s * s * (p[1][0] - p[0][0]) + 2 * s * t * (p[2][0] - p[1][0]) + t * t * (p[3][0] - p[2][0]));
    const dy = 3 * (s * s * (p[1][1] - p[0][1]) + 2 * s * t * (p[2][1] - p[1][1]) + t * t * (p[3][1] - p[2][1]));
    return Math.atan2(dy, dx);
  }

  // ---------- the screen ----------
  // options:
  //   canvas      the visible <canvas>
  //   ramp        glyphs from dim to bright; ramp[0] is never drawn
  //   world       [w, h] of the scene's own coordinates
  //   anchorLeft  when the screen is wider than the scene, keep its left edge in view
  //   density     [w, h]: font size = min(width / w, height / h), 5 to 11 px
  //   glow        { alpha, blur } blur is a fraction of the cell height
  //   floor       pixels darker than this (0-255) stay empty
  //   curve       brightness → glyph exponent (below 1 favours dense glyphs)
  //   shimmer     { rate, odds, step } every `rate` times a second, about 1 cell
  //               in `odds` uses a glyph `step` places denser or lighter
  //   lift        { base, max } dim pixels are brightened toward `base`, at most ×max
  function create(o) {
    const canvas = o.canvas;
    const ctx = canvas.getContext('2d');
    const tiny = document.createElement('canvas');
    const tctx = tiny.getContext('2d', { willReadFrequently: true });
    const RAMP = o.ramp;
    const [WW, WH] = o.world;
    const density = o.density || [120, 80];
    const glow = o.glow || { alpha: 0.45, blur: 0.45 };
    const floor = o.floor == null ? 14 : o.floor;
    const curve = o.curve || 0.7;
    const shimmer = o.shimmer || { rate: 8, odds: 7, step: 1 };
    const lift = o.lift || { base: 40, max: 1.25 };
    const FONT = 'Menlo, Consolas, "DejaVu Sans Mono", monospace';

    const s = { cols: 0, rows: 0, cellW: 0, cellH: 0, fontSize: 0, dpr: 1, font: FONT, view: { sx: 1, ox: 0, oy: 0, aspect: 2 } };

    // one CSS colour string per (quantised) colour, made once
    const colours = new Map();
    const colour = (r, g, b) => {
      const key = r * 65536 + g * 256 + b;
      let c = colours.get(key);
      if (c === undefined) { c = 'rgb(' + r + ',' + g + ',' + b + ')'; colours.set(key, c); }
      return c;
    };

    s.resize = function () {
      const w = innerWidth, h = innerHeight;
      s.dpr = Math.min(2, devicePixelRatio || 1);
      s.fontSize = clamp(Math.floor(Math.min(w / density[0], h / density[1])), 5, 11);
      ctx.font = 'bold ' + s.fontSize + 'px ' + FONT;
      s.cellW = ctx.measureText('M').width || s.fontSize * 0.6;
      s.cellH = s.fontSize;
      canvas.width = Math.floor(w * s.dpr);
      canvas.height = Math.floor(h * s.dpr);
      s.cols = Math.ceil(w / s.cellW);
      s.rows = Math.ceil(h / s.cellH);
      tiny.width = s.cols;
      tiny.height = s.rows;
    };

    // screen position (CSS px) → scene coordinates
    s.toWorld = function (px, py) {
      const v = s.view;
      return [(px / s.cellW - v.ox) / v.sx, (py / s.cellH - v.oy) * v.aspect / v.sx];
    };

    // T: scene time in seconds (drives the shimmer)
    // scene(g): draws the scene in world coordinates on the tiny canvas
    // overlay(ctx): optional, draws crisp text on top, in CSS px
    s.draw = function (T, scene, overlay) {
      const { cols, rows, cellW, cellH } = s;
      // Cells are taller than wide, so the tiny canvas is squashed by `aspect`.
      // Scale to cover the whole screen; crop rather than letterbox.
      const aspect = cellH / cellW;
      const sx = Math.max(cols / WW, rows * aspect / WH);
      let ox = (cols - WW * sx) / 2;
      if (o.anchorLeft) ox = Math.min(0, ox);
      const oy = (rows - WH * sx / aspect) / 2;
      s.view = { sx, ox, oy, aspect };

      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.fillStyle = '#000';
      tctx.fillRect(0, 0, cols, rows);
      tctx.setTransform(sx, 0, 0, sx / aspect, ox, oy);
      scene(tctx);
      const px = tctx.getImageData(0, 0, cols, rows).data;

      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, innerWidth, innerHeight);
      // glow: the tiny canvas, stretched and blurred
      ctx.save();
      ctx.globalAlpha = glow.alpha;
      ctx.filter = 'blur(' + Math.round(cellH * glow.blur) + 'px)';
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tiny, 0, 0, cols * cellW, rows * cellH);
      ctx.restore();

      ctx.font = 'bold ' + s.fontSize + 'px ' + FONT;
      ctx.textBaseline = 'top';
      const top = RAMP.length - 1;
      const tick = Math.floor(T * shimmer.rate);
      let p = 0;
      for (let y = 0; y < rows; y++) {
        const py = y * cellH;
        for (let x = 0; x < cols; x++, p += 4) {
          const r = px[p], g = px[p + 1], b = px[p + 2];
          const peak = r > g ? (r > b ? r : b) : (g > b ? g : b);
          if (peak < floor) continue;
          const v = peak / 255;
          // a few cells step one glyph up or down, changing a few times a second
          const n = cellNoise(x, y, tick);
          const nudge = n % shimmer.odds === 0 ? ((n >> 3) & 1 ? shimmer.step : -shimmer.step) : 0;
          const level = clamp(Math.round(v ** curve * top) + nudge, 1, top);
          // dim pixels get a lift so dark colours still read as colour
          const gain = Math.min(lift.max, (lift.base + (255 - lift.base) * v) / peak);
          ctx.fillStyle = colour(q8(r * gain), q8(g * gain), q8(b * gain));
          ctx.fillText(RAMP[level], x * cellW, py);
        }
      }
      if (overlay) overlay(ctx);
    };

    return s;
  }

  // integer noise per cell and time step
  function cellNoise(x, y, t) {
    let h = (x * 374761393 + y * 668265263 + t * 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }
  // clamp to a byte and drop the low 3 bits, so there are fewer distinct colours
  const q8 = (v) => (v > 255 ? 255 : v | 0) & 0xf8;

  // Run `tick(now)` at most `fps` times a second.
  function loop(fps, tick) {
    let last = 0;
    const step = (now) => {
      requestAnimationFrame(step);
      if (now - last < 1000 / fps) return;
      last = now;
      tick(now);
    };
    requestAnimationFrame(step);
  }

  return {
    create, loop,
    util: { clamp, lerp, prog, easeOut, easeInOut, smooth, rad, wrapPi, TAU, rng, rgbOf, mix, bez, bezAngle },
  };
})();
