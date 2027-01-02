/* Draws the eight scrolling worlds.
 *
 * Every world is five layers: a still sky, then far / mid / near / ground strips that scroll at
 * different speeds. Each strip is drawn on a loop (anything that runs off the right edge comes
 * back in on the left), so it repeats with no seam.
 *
 * Runs inside a browser canvas. See tools/make-scenes.mjs.
 */
'use strict';

const SIZES = { sky: [440, 956, 2], far: [720, 420, 2], mid: [640, 340, 2], near: [560, 230, 3], ground: [480, 104, 3] };

function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.save = () => a;
  next.load = (v) => { a = v; };
  return next;
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const rgba = (c, a = 1) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
const mix = (a, b, t) => {
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

class Layer {
  constructor(kind, seed) {
    const [w, h, k] = SIZES[kind];
    this.W = w; this.H = h; this.kind = kind;
    this.cv = document.createElement('canvas');
    this.cv.width = w * k; this.cv.height = h * k;
    this.c = this.cv.getContext('2d');
    this.c.scale(k, k);
    this.r = makeRng(seed);
  }
  rnd(a = 0, b = 1) { return a + (b - a) * this.r(); }
  pick(list) { return list[Math.floor(this.r() * list.length)]; }

  /** Draw something at x, repeated so it wraps round the edges. */
  at(x, fn) {
    const { c, W, r } = this;
    const state = r.save();
    for (const dx of [-W, 0, W]) { r.load(state); c.save(); c.translate(x + dx, 0); fn(c); c.restore(); }
  }
  grad(y0, y1, list) {
    const g = this.c.createLinearGradient(0, y0, 0, y1);
    list.forEach(([o, col, a = 1]) => g.addColorStop(o, rgba(col, a)));
    return g;
  }
  fillAll(style) { this.c.fillStyle = style; this.c.fillRect(0, 0, this.W, this.H); }
  glow(x, y, r, col, a = 1, mode = 'screen', sx = 1, sy = 1) {
    const c = this.c;
    c.save(); c.globalCompositeOperation = mode; c.translate(x, y); c.scale(sx, sy);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(0.35, rgba(col, a * 0.5)); g.addColorStop(0.7, rgba(col, a * 0.14)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2); c.restore();
  }
  /** Loopable smooth hills: waves that complete a whole number of turns across the strip. */
  waves(base, parts) {
    const ph = parts.map(() => this.rnd(0, 6.283));
    return (x) => base + parts.reduce((s, [n, amp], i) => s + amp * Math.sin((6.28318 * n * x) / this.W + ph[i]), 0);
  }
  /** Loopable jagged ridge. */
  jag(base, amp, cells, octaves = 4) {
    const tabs = [];
    for (let o = 0; o < octaves; o++) tabs.push(Array.from({ length: cells << o }, () => this.r()));
    return (x) => {
      let y = 0, a = 1, tot = 0;
      tabs.forEach((t) => {
        const p = ((((x % this.W) + this.W) % this.W) / this.W) * t.length;
        const i = Math.floor(p), f = p - i;
        y += a * (t[i % t.length] * (1 - f) + t[(i + 1) % t.length] * f); tot += a; a *= 0.46;
      });
      return base - amp * (y / tot);
    };
  }
  hill(f, style, rim) {
    const { c, W, H } = this;
    c.beginPath(); c.moveTo(-2, H + 2);
    for (let x = -2; x <= W + 2; x += 1) c.lineTo(x, f(x));
    c.lineTo(W + 2, H + 2); c.closePath(); c.fillStyle = style; c.fill();
    if (rim) {
      c.beginPath();
      for (let x = -2; x <= W + 2; x += 1) (x < -1 ? c.moveTo(x, f(x)) : c.lineTo(x, f(x)));
      c.lineWidth = rim.w || 1.5; c.strokeStyle = rim.s; c.stroke();
    }
  }
  /** Mist that settles at the foot of a strip and ties it to the one behind. */
  mist(y0, y1, col, a) {
    const c = this.c; c.save(); c.globalCompositeOperation = 'source-atop';
    c.fillStyle = this.grad(y0, y1, [[0, col, 0], [1, col, a]]); c.fillRect(0, y0, this.W, this.H - y0); c.restore();
  }
  /** Fine grain stops big gradients showing bands. */
  grain(a = 5) {
    const { cv, c } = this; const d = c.getImageData(0, 0, cv.width, cv.height); const p = d.data;
    for (let i = 0; i < p.length; i += 4) { const n = (this.r() - 0.5) * a; p[i] += n; p[i + 1] += n; p[i + 2] += n; }
    c.putImageData(d, 0, 0);
  }
  stars(n, yMax, col = '#FFFFFF') {
    const c = this.c;
    for (let i = 0; i < n; i++) {
      const y = this.rnd(0, 1) ** 1.25 * yMax, x = this.rnd(0, this.W), s = this.rnd() < 0.88 ? this.rnd(0.35, 0.95) : this.rnd(1, 1.7);
      c.fillStyle = rgba(this.pick([col, '#BFD8FF', '#FFE3F4']), this.rnd(0.35, 0.95) * (1 - y / yMax * 0.6));
      c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
      if (s > 1.35) this.flare(x, y, this.rnd(6, 12), '#DCE8FF', 0.7);
    }
  }
  flare(x, y, r, col, a) {
    const c = this.c; this.glow(x, y, r * 0.9, col, a * 0.8);
    c.save(); c.globalCompositeOperation = 'screen'; c.translate(x, y);
    for (const q of [0, 1.5708]) {
      c.save(); c.rotate(q); const g = c.createLinearGradient(-r, 0, r, 0);
      g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.5, rgba('#FFFFFF', a)); g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, r, 0.7, 0, 0, 7); c.fill(); c.restore();
    }
    c.restore();
  }
  puff(x, y, s, top, bottom, a = 1, seed = 1) {
    const c = this.c, r = makeRng(seed);
    const blobs = []; const n = 9;
    for (let i = 0; i < n; i++) { const t = i / (n - 1) - 0.5; blobs.push([t * s * 2.1, -Math.cos(t * 3) * s * 0.36 * (0.6 + r() * 0.7), s * (0.28 + 0.3 * Math.cos(t * 2.8) + r() * 0.1)]); }
    c.save(); c.translate(x, y); c.globalAlpha = a;
    const g = c.createLinearGradient(0, -s * 0.95, 0, s * 0.4); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g;
    c.beginPath(); blobs.forEach(([bx, by, br]) => { c.moveTo(bx + br, by); c.arc(bx, by, br, 0, 7); }); c.rect(-s * 0.95, -s * 0.15, s * 1.9, s * 0.4); c.fill();
    c.restore();
  }
}

/** Two-tone mountain range: a lit face and a shaded face on every peak. */
function peaks(L, { n, base, lo, hi, wide = 0.75, lit, shade, snow, snowShade, rough = 0.1 }) {
  const list = Array.from({ length: n }, (_, i) => ({ x: ((i + L.rnd(0.1, 0.9)) * L.W) / n, h: L.rnd(lo, hi), w: L.rnd(0.85, 1.2) * wide, s: L.rnd(0, 1e6) }));
  list.sort((a, b) => b.h - a.h);
  for (const p of list) {
    const r = makeRng(p.s), steps = 9;
    const L1 = [], R1 = [], M = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, half = p.h * p.w * t;
      const j = () => (r() - 0.5) * p.h * rough * (t > 0 && t < 1 ? 1 : 0);
      L1.push([-half + j(), -p.h + p.h * t + j() * 0.4]); R1.push([half * 1.05 + j(), -p.h + p.h * t + j() * 0.4]);
      M.push([half * 0.22 + (i % 2 ? 1 : -1) * p.h * 0.07 * t + j(), -p.h + p.h * t]);
    }
    L.at(p.x, (c) => {
      c.translate(0, base);
      const poly = (a, b, style) => { c.beginPath(); a.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); [...b].reverse().forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fillStyle = style; c.fill(); };
      const g1 = c.createLinearGradient(0, -p.h, 0, 0); g1.addColorStop(0, lit[0]); g1.addColorStop(1, lit[1]);
      const g2 = c.createLinearGradient(0, -p.h, 0, 0); g2.addColorStop(0, shade[0]); g2.addColorStop(1, shade[1]);
      poly(L1, R1, g1); poly(M, R1, g2);
      if (snow) {
        const k = 4, zig = (side) => side.slice(0, k + 1);
        const edge = []; const a = L1[k], b = R1[k];
        for (let i = 0; i <= 8; i++) { const t = i / 8; edge.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + (i % 2 ? -p.h * 0.1 : p.h * 0.05) * (i && i < 8 ? 1 : 0)]); }
        c.save(); c.beginPath(); zig(L1).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); edge.forEach(([x, y]) => c.lineTo(x, y)); zig(R1).reverse().forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fillStyle = snow; c.fill();
        c.clip(); poly(M, R1, snowShade); c.restore();
      }
    });
  }
}

function pine(c, h, col, hi) {
  c.fillStyle = mix(col, '#000000', 0.35); c.fillRect(-h * 0.025, -h * 0.14, h * 0.05, h * 0.16);
  for (let i = 0; i < 5; i++) {
    const y = -h * (0.1 + i * 0.17), w = h * (0.3 - i * 0.048), t = h * 0.31;
    c.beginPath(); c.moveTo(0, y - t); c.quadraticCurveTo(w * 0.35, y - t * 0.3, w, y); c.quadraticCurveTo(w * 0.5, y - h * 0.03, w * 0.34, y + h * 0.012); c.quadraticCurveTo(0, y - h * 0.02, -w * 0.34, y + h * 0.012); c.quadraticCurveTo(-w * 0.5, y - h * 0.03, -w, y); c.quadraticCurveTo(-w * 0.35, y - t * 0.3, 0, y - t); c.closePath();
    const g = c.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, hi); g.addColorStop(0.5, col); g.addColorStop(1, mix(col, '#000000', 0.22)); c.fillStyle = g; c.fill();
  }
}

const WORLDS = {
  // ───────────────────────── SPACE ─────────────────────────
  space: {
    sky(L) {
      const { c, W, H } = L;
      L.fillAll(L.grad(0, H, [[0, '#05061A'], [0.24, '#120F42'], [0.46, '#32176F'], [0.62, '#7A2A94'], [0.74, '#D94F8E'], [0.82, '#FF9A7A'], [1, '#FFC08A']]));
      c.save(); c.filter = 'blur(16px)';
      for (let i = 0; i < 26; i++) { const t = i / 25; L.glow(W * (-0.1 + 1.2 * t) + L.rnd(-26, 26), H * (0.5 - 0.34 * t) + L.rnd(-34, 34), L.rnd(34, 92), L.pick(['#FF4DB8', '#7A4DFF', '#3DA9FF', '#C24BFF']), L.rnd(0.18, 0.42), 'screen', 1.5, 0.8); }
      c.restore();
      L.stars(260, H * 0.66);
      // ringed planet
      const px = W * 0.73, py = H * 0.235, R = 66; L.glow(px, py, 150, '#FF8AD0', 0.35);
      const ring = (front) => { c.save(); c.translate(px, py); c.rotate(-0.36); c.beginPath(); c.rect(-200, front ? 0 : -200, 400, 200); c.clip(); [[118, 11, 0.85, '#FFD9B8'], [103, 9, 0.6, '#FF9AC8'], [91, 4, 0.5, '#C9A4FF']].forEach(([r, w, a, col]) => { c.beginPath(); c.ellipse(0, 0, r, r * 0.25, 0, 0, 7); c.lineWidth = w; c.strokeStyle = rgba(col, a); c.stroke(); }); c.restore(); };
      ring(false);
      c.save(); c.beginPath(); c.arc(px, py, R, 0, 7); c.clip(); c.translate(px, py); c.rotate(-0.36);
      const g = c.createLinearGradient(0, -R, 0, R); [['0', '#FFD3A8'], ['0.2', '#FF9F8A'], ['0.34', '#F26D9C'], ['0.5', '#B84CC0'], ['0.66', '#8040C8'], ['0.82', '#5A34B0'], ['1', '#3A2390']].forEach(([o, k]) => g.addColorStop(+o, k)); c.fillStyle = g; c.fillRect(-R, -R, 2 * R, 2 * R);
      for (let i = 0; i < 9; i++) { c.fillStyle = rgba(L.pick(['#FFFFFF', '#6A2AA8']), 0.1); c.beginPath(); c.ellipse(L.rnd(-20, 20), -R + (i * 2 * R) / 8, R * 1.1, L.rnd(1.5, 5), 0, 0, 7); c.fill(); }
      c.rotate(0.36); const sh = c.createRadialGradient(-R * 0.45, -R * 0.5, R * 0.2, 0, 0, R * 1.15); sh.addColorStop(0, 'rgba(255,255,255,.32)'); sh.addColorStop(0.45, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(12,4,48,.86)'); c.fillStyle = sh; c.fillRect(-R, -R, 2 * R, 2 * R); c.restore();
      ring(true);
      const mx = W * 0.17, my = H * 0.4, m = 17; L.glow(mx, my, 44, '#9AD0FF', 0.4); const mg = c.createRadialGradient(mx - 6, my - 6, 2, mx, my, m); mg.addColorStop(0, '#F2F8FF'); mg.addColorStop(0.6, '#9DB4E8'); mg.addColorStop(1, '#3A3F9A'); c.fillStyle = mg; c.beginPath(); c.arc(mx, my, m, 0, 7); c.fill();
      L.glow(W * 0.5, H * 0.8, 330, '#FFC08A', 0.5, 'screen', 1.3, 0.5); L.grain();
    },
    far(L) { peaks(L, { n: 7, base: 420, lo: 120, hi: 270, wide: 0.5, lit: ['#C66BC0', '#8A4AA8'], shade: ['#6B3296', '#5A2C8C'], rough: 0.12 }); L.mist(190, 420, '#F07A96', 0.75); },
    mid(L) {
      const f = L.jag(250, 110, 6, 5); L.hill(f, L.grad(140, 340, [[0, '#5B2C90'], [1, '#33196B']]), { s: rgba('#FF9AD0', 0.55), w: 1.6 });
      [[90, 34], [330, 46], [520, 28]].forEach(([x, r]) => L.at(x, (c) => { const y = Math.max(f(x - r), f(x + r), f(x)) + 4; c.translate(0, y); const g = c.createRadialGradient(-r * 0.4, -r * 0.6, 2, 0, 0, r); g.addColorStop(0, '#C9FBFF'); g.addColorStop(0.4, '#5B8CE8'); g.addColorStop(1, '#3A2390'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, Math.PI, 0); c.fill(); c.strokeStyle = rgba('#BFF6FF', 0.6); c.lineWidth = 1.2; for (const k of [0.33, 0.66]) { c.beginPath(); c.ellipse(0, 0, r * k, r, 0, Math.PI, 0); c.stroke(); } c.beginPath(); c.ellipse(0, -r * 0.45, r * 0.88, r * 0.16, 0, 0, Math.PI); c.stroke(); }));
      [[200, 88], [430, 120], [600, 70]].forEach(([x, h]) => { L.at(x, (c) => { c.translate(0, f(x) + 6); c.fillStyle = '#3A1D74'; c.beginPath(); c.moveTo(-6, 0); c.lineTo(-1.6, -h); c.lineTo(1.6, -h); c.lineTo(6, 0); c.fill(); c.fillRect(-11, -h * 0.62, 22, 3); c.fillRect(-8, -h * 0.8, 16, 2.4); }); L.at(x, () => L.glow(0, f(x) + 6 - h, 15, '#4DF3FF', 0.95, 'lighter')); });
      L.mist(190, 340, '#B2407F', 0.5);
    },
    near(L) {
      const f = L.jag(150, 92, 7, 5); L.hill(f, L.grad(60, 230, [[0, '#2A1560'], [1, '#150A38']]), { s: rgba('#7A5CFF', 0.7), w: 1.8 });
      for (let i = 0; i < 6; i++) { const x = (i + 0.5) * (L.W / 6) + L.rnd(-26, 26), col = L.pick(['#3DF3FF', '#FF5CC8', '#8F7BFF']), s = L.rnd(0.7, 1.25); L.at(x, () => L.glow(0, f(x) - 12, 52 * s, col, 0.5, 'lighter')); L.at(x, (c) => { c.translate(0, f(x) + 7); [[-9, 24, -0.34], [8, 30, 0.28], [0, 46, 0]].forEach(([dx, h, a]) => { c.save(); c.translate(dx * s, 0); c.rotate(a); h *= s; const w = 6.5 * s; c.fillStyle = mix(col, '#FFFFFF', 0.5); c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w, -h * 0.72); c.lineTo(0, -h); c.lineTo(0, 0); c.fill(); c.fillStyle = mix(col, '#1A0A50', 0.28); c.beginPath(); c.moveTo(w, 0); c.lineTo(w, -h * 0.68); c.lineTo(0, -h); c.lineTo(0, 0); c.fill(); c.restore(); }); }); }
    },
    ground(L) {
      const f = L.waves(18, [[1, 3], [3, 2.2], [5, 1]]); L.hill(f, L.grad(10, 104, [[0, '#4A2C96'], [0.3, '#2A1866'], [1, '#0F0730']]), { s: '#A98CFF', w: 2.4 });
      for (let i = 0; i < 8; i++) { const x = L.rnd(0, L.W), y = L.rnd(34, 92), r = L.rnd(9, 26) * (0.6 + y / 120); L.at(x, (c) => { c.fillStyle = 'rgba(10,4,36,.6)'; c.beginPath(); c.ellipse(0, y, r, r * 0.3, 0, 0, 7); c.fill(); c.strokeStyle = rgba('#8F73FF', 0.55); c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, y + 1.4, r, r * 0.3, 0, 0.2, 2.94); c.stroke(); }); }
    },
  },

  // ───────────────────────── CITY ─────────────────────────
  city: {
    sky(L) {
      const { c, W, H } = L;
      L.fillAll(L.grad(0, H, [[0, '#070724'], [0.22, '#1A1350'], [0.44, '#4A1C86'], [0.6, '#A2338F'], [0.72, '#F0607E'], [0.82, '#FFA070'], [1, '#FFD08A']]));
      L.stars(120, H * 0.42);
      const sx = W * 0.66, sy = H * 0.5, R = 84; L.glow(sx, sy, 250, '#FF8A9A', 0.6); const g = c.createLinearGradient(0, sy - R, 0, sy + R); g.addColorStop(0, '#FFF0C2'); g.addColorStop(0.5, '#FFB08A'); g.addColorStop(1, '#FF6A92'); c.fillStyle = g; c.beginPath(); c.arc(sx, sy, R, 0, 7); c.fill();
      c.save(); c.filter = 'blur(5px)'; for (let i = 0; i < 11; i++) { c.fillStyle = rgba(L.pick(['#FF9AB8', '#6A2A9A', '#FFC2A0']), L.rnd(0.18, 0.42)); c.beginPath(); c.ellipse(L.rnd(0, W), H * L.rnd(0.34, 0.66), L.rnd(50, 150), L.rnd(3, 8), 0, 0, 7); c.fill(); } c.restore(); L.grain();
    },
    far(L) { WORLDS.city._towers(L, { n: 22, lo: 120, hi: 300, w: [26, 52], col: ['#9A4496', '#C05A90'], win: '#FFD9A8', winA: 0.28, neon: 0 }); L.mist(170, 420, '#FF8F86', 0.72); },
    _towers(L, { n, lo, hi, w, col, win, winA, neon, step = 7 }) {
      const list = Array.from({ length: n }, (_, i) => ({ x: ((i + L.rnd(-0.2, 0.9)) * L.W) / n, h: L.rnd(lo, hi), w: L.rnd(w[0], w[1]), top: Math.floor(L.rnd(0, 5)), s: L.rnd(0, 1e6) })).sort((a, b) => b.h - a.h);
      for (const t of list) L.at(t.x, (c) => {
        const r = makeRng(t.s), y = L.H - t.h; c.fillStyle = L.grad(y, L.H, [[0, col[0]], [1, col[1]]]);
        const W2 = t.w / 2; c.beginPath();
        if (t.top === 1) { c.moveTo(-W2, L.H); c.lineTo(-W2, y + 16); c.lineTo(W2 * 0.3, y); c.lineTo(W2, y + 10); c.lineTo(W2, L.H); } else if (t.top === 2) { c.rect(-W2, y + 14, t.w, t.h); c.rect(-W2 * 0.6, y + 4, t.w * 0.6, 14); c.rect(-1.2, y - 22, 2.4, 28); } else if (t.top === 3) { c.rect(-W2, y + 10, t.w, t.h); c.moveTo(-W2, y + 10); c.quadraticCurveTo(0, y - 14, W2, y + 10); } else { c.rect(-W2, y, t.w, t.h); if (t.top === 4) c.rect(W2 * 0.3, y - 16, 2, 18); }
        c.fill();
        c.fillStyle = 'rgba(255,255,255,.09)'; c.fillRect(-W2, y + 18, 2.4, t.h);
        c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(W2 * 0.35, y + 18, W2 * 0.65, t.h);
        for (let yy = y + 24; yy < L.H - 6; yy += step) for (let xx = -W2 + 5; xx < W2 - 5; xx += step * 0.9) if (r() < 0.42) { c.fillStyle = rgba(r() < 0.75 ? win : ['#6FF1FF', '#FF7AC8', '#FFFFFF'][Math.floor(r() * 3)], winA * (0.5 + r() * 0.9)); c.fillRect(xx, yy, step * 0.42, step * 0.5); }
        if (neon && r() < neon) { const k = ['#3DF3FF', '#FF3DA8', '#FFB02E', '#8F7BFF', '#3DFFB0'][Math.floor(r() * 5)], nh = 40 + r() * 52, nx = r() < 0.5 ? -W2 - 2 : W2 - 7, ny = y + 28 + r() * 24; c.shadowColor = k; c.shadowBlur = 26; c.fillStyle = rgba(k, 0.92); c.fillRect(nx, ny, 9, nh); c.shadowBlur = 0; c.fillStyle = rgba('#FFFFFF', 0.85); for (let q = ny + 5; q < ny + nh - 6; q += 9) c.fillRect(nx + 2.4, q, 4.2, 4.6); }
        if (neon && r() < 0.5) { const k = ['#3DF3FF', '#FF3DA8', '#8F7BFF'][Math.floor(r() * 3)]; c.shadowColor = k; c.shadowBlur = 18; c.fillStyle = k; c.fillRect(-W2, y + (t.top === 0 ? 0 : 14), t.w, 2.2); c.shadowBlur = 0; }
        if (t.top === 2) { c.shadowColor = '#FF3D5E'; c.shadowBlur = 20; c.fillStyle = '#FF8A9A'; c.beginPath(); c.arc(0, y - 23, 2.4, 0, 7); c.fill(); c.shadowBlur = 0; }
      });
    },
    mid(L) { WORLDS.city._towers(L, { n: 11, lo: 130, hi: 300, w: [44, 78], col: ['#3A1E7C', '#5E2684'], win: '#FFE0A0', winA: 0.75, neon: 0.85, step: 9 }); L.mist(190, 340, '#D0488C', 0.5); },
    near(L) {
      WORLDS.city._towers(L, { n: 6, lo: 90, hi: 190, w: [64, 96], col: ['#170E42', '#251258'], win: '#FFD58A', winA: 0.9, neon: 1, step: 11 });
      const c = L.c, y = 128; c.fillStyle = '#0D0830'; c.fillRect(0, y, L.W, 17); for (let i = 0; i < 4; i++) L.at((i + 0.5) * (L.W / 4), (k) => { k.fillStyle = '#0D0830'; k.beginPath(); k.moveTo(-19, y + 16); k.lineTo(19, y + 16); k.lineTo(8, y + 34); k.lineTo(8, 230); k.lineTo(-8, 230); k.lineTo(-8, y + 34); k.fill(); });
      c.save(); c.shadowColor = '#FF3DA8'; c.shadowBlur = 24; c.fillStyle = '#FF6BC0'; c.fillRect(-20, y + 1, L.W + 40, 2.6); c.shadowColor = '#3DF3FF'; c.fillStyle = '#8FF9FF'; c.fillRect(-20, y + 12, L.W + 40, 2); c.restore();
      for (let i = 0; i < 9; i++) L.at(L.rnd(0, L.W), (k) => { const len = L.rnd(30, 84), col = L.pick(['#FFF0C2', '#FF5C7A', '#FFC27A']); const g = k.createLinearGradient(0, 0, len, 0); g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, 0.95)); k.fillStyle = g; k.fillRect(0, y - L.rnd(2, 5), len, 1.8); });
    },
    ground(L) {
      const c = L.c; L.fillAll(L.grad(0, 104, [[0, '#2A1560'], [0.16, '#1A0F46'], [1, '#080420']]));
      c.save(); c.globalCompositeOperation = 'screen'; c.filter = 'blur(9px)'; for (let i = 0; i < 20; i++) L.at(L.rnd(0, L.W), (k) => { const col = L.pick(['#FF3DA8', '#3DF3FF', '#FFB02E', '#8F7BFF']), w = L.rnd(8, 26); const g = k.createLinearGradient(0, 8, 0, 104); g.addColorStop(0, rgba(col, 0.5)); g.addColorStop(1, rgba(col, 0)); k.fillStyle = g; k.beginPath(); k.ellipse(0, 50, w / 2, 54, 0, 0, 7); k.fill(); }); c.restore();
      c.save(); c.shadowColor = '#3DF3FF'; c.shadowBlur = 24; c.fillStyle = '#B4FBFF'; c.fillRect(-20, 2, L.W + 40, 3); c.restore();
      for (let i = 0; i < 4; i++) L.at(i * 120 + 20, (k) => { k.fillStyle = 'rgba(255,255,255,.85)'; k.beginPath(); k.moveTo(8, 54); k.lineTo(66, 54); k.lineTo(58, 60); k.lineTo(0, 60); k.fill(); });
      c.fillStyle = rgba('#FF6BC0', 0.9); c.fillRect(0, 90, L.W, 2.4);
    },
  },

  // ───────────────────────── FOREST ─────────────────────────
  forest: {
    sky(L) {
      const { c, W, H } = L;
      L.fillAll(L.grad(0, H, [[0, '#0A3552'], [0.24, '#12697A'], [0.46, '#3FAE93'], [0.63, '#A5DA8C'], [0.77, '#F4F0A0'], [1, '#FFE9A8']]));
      const sx = W * 0.7, sy = H * 0.4; L.glow(sx, sy, 300, '#FFF6B8', 0.85); c.fillStyle = '#FFFCE0'; c.beginPath(); c.arc(sx, sy, 40, 0, 7); c.fill();
      c.save(); c.globalCompositeOperation = 'screen'; c.filter = 'blur(7px)'; c.translate(sx, sy); for (let i = 0; i < 15; i++) { c.save(); c.rotate(0.35 + i * 0.2 + L.rnd(-0.06, 0.06)); const g = c.createLinearGradient(0, 0, 640, 0); g.addColorStop(0, rgba('#FFF6B8', 0.34)); g.addColorStop(1, rgba('#FFF6B8', 0)); c.fillStyle = g; c.beginPath(); c.moveTo(20, -4); c.lineTo(700, -L.rnd(16, 46)); c.lineTo(700, L.rnd(16, 46)); c.lineTo(20, 4); c.fill(); c.restore(); } c.restore();
      [[0.18, 0.14, 46, 0.5], [0.62, 0.09, 34, 0.4], [0.9, 0.25, 40, 0.42], [0.3, 0.3, 30, 0.34]].forEach(([x, y, s, a], i) => L.puff(W * x, H * y, s, '#FFFFFF', '#8FD8CC', a, i + 3));
      c.strokeStyle = rgba('#0A3B4A', 0.55); c.lineWidth = 1.6; c.lineCap = 'round'; [[0.3, 0.44], [0.36, 0.425], [0.25, 0.46]].forEach(([x, y]) => { c.beginPath(); c.moveTo(W * x - 7, H * y - 2); c.quadraticCurveTo(W * x - 3, H * y - 6, W * x, H * y); c.quadraticCurveTo(W * x + 3, H * y - 6, W * x + 7, H * y - 2); c.stroke(); }); L.grain();
    },
    far(L) { peaks(L, { n: 6, base: 420, lo: 140, hi: 270, wide: 0.7, lit: ['#9FDCB4', '#8CCFA4'], shade: ['#63B49E', '#6FBC9C'] }); const f = L.jag(310, 50, 20, 3); L.hill(f, '#5AAE94'); for (let i = 0; i < 46; i++) { const x = (i * L.W) / 46 + L.rnd(-5, 5), h = L.rnd(36, 74); L.at(x, (c) => { c.translate(0, f(x) + 14); pine(c, h, '#56AA92', '#78C4A2'); }); } L.mist(230, 420, '#E4F0A8', 0.78); },
    mid(L) { const f = L.waves(226, [[1, 20], [2, 12], [5, 4]]); L.hill(f, L.grad(180, 340, [[0, '#2E937A'], [1, '#1C7468']])); const list = Array.from({ length: 24 }, (_, i) => [(i * L.W) / 24 + L.rnd(-10, 10), L.rnd(84, 176)]).sort((a, b) => b[1] - a[1]); list.forEach(([x, h]) => L.at(x, (c) => { c.translate(0, f(x) + 16); pine(c, h, '#1F8271', '#57BE96'); })); L.mist(210, 340, '#A9DB94', 0.55); },
    near(L) {
      const f = L.waves(140, [[1, 15], [3, 8]]);
      [[60, 0.95], [250, 0.72], [392, 1.02], [520, 0.66]].forEach(([x, s]) => L.at(x, (c) => { c.translate(0, f(x) + 16); c.scale(s, s); c.fillStyle = '#083A3C'; c.beginPath(); c.moveTo(-10, 4); c.quadraticCurveTo(-4, -40, -6, -72); c.lineTo(6, -72); c.quadraticCurveTo(5, -40, 13, 4); c.fill(); c.strokeStyle = '#083A3C'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -48); c.lineTo(20, -76); c.moveTo(0, -56); c.lineTo(-19, -80); c.stroke(); [[-24, -84, 25], [24, -84, 25], [0, -104, 31], [-12, -76, 20], [14, -74, 20]].forEach(([bx, by, br]) => { const g = c.createRadialGradient(bx - br * 0.4, by - br * 0.5, 2, bx, by, br); g.addColorStop(0, '#4DB98A'); g.addColorStop(0.55, '#14705F'); g.addColorStop(1, '#0A4A48'); c.fillStyle = g; c.beginPath(); c.arc(bx, by, br, 0, 7); c.fill(); }); }));
      L.hill(f, L.grad(110, 230, [[0, '#0F5E52'], [1, '#07383A']]), { s: rgba('#7FE0A4', 0.6), w: 1.8 });
      for (let i = 0; i < 15; i++) { const x = L.rnd(0, L.W), s = L.rnd(0.6, 1.15); L.at(x, (c) => { c.translate(0, f(x) + 5); c.scale(s, s); c.strokeStyle = L.pick(['#157A62', '#1C8F6C', '#0C5A4E']); c.lineWidth = 3; c.lineCap = 'round'; for (const a of [-1, -0.55, -0.15, 0.25, 0.65, 1.05]) { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(a * 12, -20, a * 27, -19 + Math.abs(a) * 11); c.stroke(); } }); }
      [[150, 1], [455, 0.8]].forEach(([x, s]) => { L.at(x, () => L.glow(0, f(x) - 17, 46, '#8FFFD8', 0.5, 'lighter')); L.at(x, (c) => { c.translate(0, f(x) + 4); c.scale(s, s); [[0, 1], [15, 0.62]].forEach(([dx, k]) => { c.save(); c.translate(dx, 0); c.scale(k, k); c.fillStyle = '#D6FFF0'; c.fillRect(-2.6, -18, 5.2, 19); const g = c.createLinearGradient(0, -33, 0, -15); g.addColorStop(0, '#B8FFE8'); g.addColorStop(1, '#2FC9A8'); c.fillStyle = g; c.beginPath(); c.moveTo(-15, -15); c.quadraticCurveTo(-13, -33, 0, -33); c.quadraticCurveTo(13, -33, 15, -15); c.fill(); c.restore(); }); }); });
    },
    ground(L) {
      const f = L.waves(20, [[1, 3], [4, 1.6]]); for (let i = 0; i < 170; i++) { const x = L.rnd(0, L.W), h = L.rnd(6, 17), b = L.rnd(-5, 5); L.at(x, (c) => { c.strokeStyle = L.pick(['#2FA36A', '#1F8A60', '#58C47A']); c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, f(x) + 3); c.quadraticCurveTo(b * 0.3, f(x) - h * 0.6, b, f(x) - h); c.stroke(); }); }
      L.hill(f, L.grad(12, 104, [[0, '#2C9A64'], [0.22, '#12614F'], [1, '#052A2E']]), { s: '#8CEB9A', w: 2.2 });
      for (let i = 0; i < 24; i++) L.at(L.rnd(0, L.W), (c) => { const y = L.rnd(36, 98); c.fillStyle = L.pick(['rgba(140,235,154,.22)', 'rgba(3,26,30,.5)']); c.beginPath(); c.ellipse(0, y, L.rnd(5, 24), L.rnd(1.4, 4), 0, 0, 7); c.fill(); });
      for (let i = 0; i < 7; i++) { const x = L.rnd(0, L.W); L.at(x, (c) => { const y = f(x) - L.rnd(4, 10); c.fillStyle = L.pick(['#FFFFFF', '#FFD92E', '#FF9AC8']); for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(Math.cos(k * 1.257) * 2.9, y + Math.sin(k * 1.257) * 2.9, 2.1, 0, 7); c.fill(); } c.fillStyle = '#FF9F1C'; c.beginPath(); c.arc(0, y, 1.7, 0, 7); c.fill(); }); }
    },
  },

  // ───────────────────────── DESERT ─────────────────────────
  desert: {
    sky(L) {
      const { c, W, H } = L;
      L.fillAll(L.grad(0, H, [[0, '#2A1E5E'], [0.2, '#5E2E7A'], [0.4, '#B8477A'], [0.57, '#F27A62'], [0.7, '#FFB067'], [0.82, '#FFDD94'], [1, '#FFE8B0']]));
      L.stars(50, H * 0.24); const sx = W * 0.64, sy = H * 0.475; L.glow(sx, sy, 300, '#FFE3A0', 0.85); [[66, 0.16], [54, 0.28]].forEach(([r, a]) => { c.fillStyle = rgba('#FFF6D0', a); c.beginPath(); c.arc(sx, sy, r, 0, 7); c.fill(); }); c.fillStyle = '#FFF9E2'; c.beginPath(); c.arc(sx, sy, 43, 0, 7); c.fill();
      c.save(); c.filter = 'blur(4px)'; for (let i = 0; i < 13; i++) { const y = L.rnd(0.24, 0.64); c.fillStyle = rgba(y < 0.42 ? '#FF9AA0' : '#FFE0B0', L.rnd(0.2, 0.45)); c.beginPath(); c.ellipse(L.rnd(0, W), H * y, L.rnd(50, 140), L.rnd(2.5, 7), 0, 0, 7); c.fill(); } c.restore();
      const bal = (x, y, s, k) => { c.save(); c.translate(W * x, H * y); c.scale(s, s); for (let i = 0; i < 6; i++) { const a = -25 + i * 8.4; c.fillStyle = k[i % k.length]; c.beginPath(); c.moveTo(0, 32); c.quadraticCurveTo(a * 1.5, 8, a, -4); c.quadraticCurveTo(a * 0.9, -26, 0, -28); c.quadraticCurveTo((a + 8.4) * 0.9, -26, a + 8.4, -4); c.quadraticCurveTo((a + 8.4) * 1.5, 8, 0, 32); c.fill(); } const g = c.createRadialGradient(-10, -12, 2, 0, 0, 32); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(0.6, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(60,10,60,.35)'); c.fillStyle = g; c.beginPath(); c.arc(0, -3, 26, 0, 7); c.fill(); c.strokeStyle = '#5E2E4A'; c.lineWidth = 1; c.beginPath(); c.moveTo(-5, 27); c.lineTo(-4, 38); c.moveTo(5, 27); c.lineTo(4, 38); c.stroke(); c.fillStyle = '#7A3A3A'; c.fillRect(-5, 37, 10, 7); c.restore(); };
      bal(0.2, 0.2, 1, ['#FF5C5C', '#FFD27A', '#FFF3D6']); bal(0.43, 0.31, 0.5, ['#5B8CE8', '#FFF3D6', '#FF9A7A']); L.grain();
    },
    far(L) { const mesa = (x, w, h, a, b) => L.at(x, (c) => { const r = makeRng(Math.floor(x)); const y = 420 - h; c.fillStyle = L.grad(y, 420, [[0, a], [1, b]]); c.beginPath(); c.moveTo(-w * 1.25, 420); c.quadraticCurveTo(-w * 0.8, y + h * 0.7, -w * 0.62, y + h * 0.36); c.lineTo(-w * 0.55, y + h * 0.33); c.lineTo(-w * 0.5, y + 4); for (let i = 0; i <= 5; i++) c.lineTo(-w * 0.5 + (w * i) / 5, y + (r() < 0.5 ? 0 : 5)); c.lineTo(w * 0.55, y + h * 0.33); c.lineTo(w * 0.64, y + h * 0.36); c.quadraticCurveTo(w * 0.84, y + h * 0.7, w * 1.3, 420); c.fill(); c.fillStyle = 'rgba(122,40,90,.28)'; c.beginPath(); c.moveTo(w * 0.12, y + 3); c.lineTo(w * 0.5, y + 4); c.lineTo(w * 0.55, y + h * 0.33); c.lineTo(w * 0.64, y + h * 0.36); c.quadraticCurveTo(w * 0.84, y + h * 0.7, w * 1.3, 420); c.lineTo(w * 0.3, 420); c.lineTo(w * 0.22, y + h * 0.4); c.fill(); c.strokeStyle = 'rgba(255,224,176,.2)'; c.lineWidth = 1.5; for (const q of [0.14, 0.25]) { c.beginPath(); c.moveTo(-w * 0.5, y + h * q); c.lineTo(w * 0.5, y + h * q + 2); c.stroke(); } }); mesa(110, 110, 210, '#E07A6E', '#F29A74'); mesa(250, 54, 250, '#D66C70', '#F09474'); mesa(420, 140, 170, '#E58472', '#F5A276'); mesa(590, 70, 230, '#DA706E', '#F09474'); mesa(680, 40, 180, '#E07A6E', '#F29A74'); L.mist(220, 420, '#FFC988', 0.78); },
    _dune(L, f, a, b, lit) { L.hill(f, L.grad(0, L.H, [[0, a], [1, b]]), null); const c = L.c; c.save(); c.globalCompositeOperation = 'source-atop'; for (let x = 0; x < L.W; x += 1) { const s = f(x + 3) - f(x - 3); if (s < 0) { c.fillStyle = rgba(lit, Math.min(0.55, -s * 0.11)); const y = f(x); const g = c.createLinearGradient(0, y, 0, y + 92); g.addColorStop(0, rgba(lit, Math.min(0.62, -s * 0.13))); g.addColorStop(1, rgba(lit, 0)); c.fillStyle = g; c.fillRect(x, y - 1, 1.4, 94); } } c.restore(); },
    mid(L) { const f = L.waves(210, [[1, 46], [2, 24], [3, 9]]); WORLDS.desert._dune(L, f, '#C4506A', '#DE6E66', '#FFC27A'); L.at(470, (c) => { const y = f(470) + 12; c.translate(0, y); c.fillStyle = '#A83F62'; c.beginPath(); c.moveTo(-58, 6); c.quadraticCurveTo(-54, -84, -10, -96); c.quadraticCurveTo(40, -102, 54, -56); c.quadraticCurveTo(62, -20, 66, 6); c.lineTo(36, 6); c.quadraticCurveTo(34, -44, 10, -62); c.quadraticCurveTo(-22, -66, -28, 6); c.fill(); c.strokeStyle = 'rgba(255,194,122,.7)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-56, 0); c.quadraticCurveTo(-52, -82, -10, -94); c.quadraticCurveTo(14, -98, 30, -88); c.stroke(); }); L.mist(230, 340, '#F58F6A', 0.5); },
    _cactus(c, h, col, hi) { c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = h * 0.17; c.beginPath(); c.moveTo(0, 4); c.lineTo(0, -h); c.stroke(); c.lineWidth = h * 0.12; c.beginPath(); c.moveTo(0, -h * 0.38); c.lineTo(-h * 0.28, -h * 0.42); c.lineTo(-h * 0.29, -h * 0.72); c.moveTo(0, -h * 0.52); c.lineTo(h * 0.27, -h * 0.56); c.lineTo(h * 0.28, -h * 0.86); c.stroke(); c.strokeStyle = hi; c.lineWidth = h * 0.03; c.beginPath(); c.moveTo(-h * 0.045, -4); c.lineTo(-h * 0.045, -h); c.moveTo(-h * 0.315, -h * 0.48); c.lineTo(-h * 0.315, -h * 0.72); c.moveTo(h * 0.25, -h * 0.62); c.lineTo(h * 0.25, -h * 0.86); c.stroke(); },
    near(L) { const f = L.waves(140, [[1, 24], [2, 13], [4, 4]]); [[70, 84], [235, 54], [330, 104], [500, 66]].forEach(([x, h]) => L.at(x, (c) => { c.translate(0, f(x) + 6); WORLDS.desert._cactus(c, h, '#5A1F4E', 'rgba(255,150,110,.75)'); })); WORLDS.desert._dune(L, f, '#8A2F5C', '#6B2350', '#FF9A6A'); [[150, 26], [415, 34]].forEach(([x, s]) => L.at(x, (c) => { c.translate(0, f(x) + 6); c.fillStyle = '#4E1A46'; c.beginPath(); c.moveTo(-s, 2); c.lineTo(-s * 0.7, -s * 0.5); c.lineTo(-s * 0.1, -s * 0.76); c.lineTo(s * 0.6, -s * 0.44); c.lineTo(s, 2); c.fill(); c.fillStyle = 'rgba(255,154,106,.5)'; c.beginPath(); c.moveTo(-s * 0.7, -s * 0.5); c.lineTo(-s * 0.1, -s * 0.76); c.lineTo(-s * 0.2, -s * 0.34); c.lineTo(-s, 2); c.fill(); })); },
    ground(L) { const f = L.waves(18, [[1, 4], [3, 2]]); L.hill(f, L.grad(10, 104, [[0, '#B24A62'], [0.26, '#74285A'], [1, '#2E0F3C']]), { s: '#FFC28A', w: 2.4 }); const c = L.c; c.lineCap = 'round'; for (let j = 0; j < 6; j++) { const g = L.waves(34 + j * 12, [[2, 2.4], [5, 1.4], [9, 0.8]]); c.strokeStyle = rgba(j % 2 ? '#FFB07A' : '#2A0C38', j % 2 ? 0.22 : 0.34); c.lineWidth = 1.5 + j * 0.3; c.beginPath(); for (let x = -2; x <= L.W + 2; x += 2) (x < 0 ? c.moveTo(x, g(x)) : c.lineTo(x, g(x))); c.stroke(); } },
  },

  // ───────────────────────── ARCTIC ─────────────────────────
  arctic: {
    sky(L) {
      const { c, W, H } = L;
      L.fillAll(L.grad(0, H, [[0, '#030A26'], [0.24, '#082058'], [0.48, '#12588E'], [0.66, '#3DA8BE'], [0.8, '#B5EFE4'], [1, '#E6FFF6']])); L.stars(230, H * 0.55);
      c.save(); c.globalCompositeOperation = 'screen'; c.filter = 'blur(5px)'; const rib = (y0, amp, h, a, b, al, ph) => { for (let x = -12; x < W + 12; x += 3) { const t = x / W, y = H * y0 + Math.sin(t * 5 + ph) * amp + Math.sin(t * 11 + ph * 2) * amp * 0.36, hh = h * (0.66 + 0.34 * Math.sin(t * 17 + ph * 3)) * (0.75 + 0.25 * Math.sin(t * 43)); const g = c.createLinearGradient(0, y - hh, 0, y + 12); g.addColorStop(0, rgba(b, 0)); g.addColorStop(0.5, rgba(b, al * 0.5)); g.addColorStop(0.9, rgba(a, al)); g.addColorStop(1, rgba(a, 0)); c.fillStyle = g; c.fillRect(x, y - hh, 4.4, hh + 12); } }; rib(0.3, 40, 190, '#3DFFB0', '#7A5CFF', 0.75, 0.6); rib(0.43, 30, 130, '#4DF3E0', '#C24BFF', 0.55, 2.4); rib(0.2, 26, 110, '#8FFF9A', '#3DA9FF', 0.42, 4.2); c.restore();
      const mx = W * 0.79, my = H * 0.13; L.glow(mx, my, 90, '#DCF2FF', 0.6); const g = c.createRadialGradient(mx - 8, my - 8, 2, mx, my, 25); g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#BCD8F5'); c.fillStyle = g; c.beginPath(); c.arc(mx, my, 24, 0, 7); c.fill(); L.grain();
    },
    far(L) { peaks(L, { n: 6, base: 420, lo: 180, hi: 320, wide: 0.66, lit: ['#8CC6E8', '#8FD0E4'], shade: ['#3F7FB8', '#5AA2CC'], snow: '#F6FDFF', snowShade: '#A9CDEA', rough: 0.1 }); L.mist(230, 420, '#C4F2EA', 0.76); },
    mid(L) { const f = L.waves(250, [[1, 12], [3, 7]]); [[70, 120, 130], [215, 84, 96], [350, 150, 160], [520, 96, 112]].forEach(([x, w, h]) => L.at(x, (c) => { const r = makeRng(x + 9); c.translate(0, f(x) + 16); const p = [[-w / 2, 0], [-w * 0.42, -h * 0.56], [-w * 0.2, -h * (0.78 + r() * 0.1)], [w * 0.04, -h], [w * 0.3, -h * 0.7], [w * 0.5, 0]]; const g = c.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, '#DDF6FF'); g.addColorStop(0.5, '#7CC4EA'); g.addColorStop(1, '#3C8CC4'); c.fillStyle = g; c.beginPath(); p.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.fill(); c.fillStyle = rgba('#1F66A8', 0.5); c.beginPath(); c.moveTo(w * 0.04, -h); c.lineTo(w * 0.3, -h * 0.7); c.lineTo(w * 0.5, 0); c.lineTo(w * 0.1, 0); c.lineTo(-w * 0.03, -h * 0.45); c.fill(); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.moveTo(-w * 0.2, -h * 0.8); c.lineTo(w * 0.04, -h); c.lineTo(-w * 0.03, -h * 0.45); c.lineTo(-w * 0.15, -h * 0.5); c.fill(); })); L.hill(f, L.grad(230, 340, [[0, '#BDE6F7'], [1, '#6FB4DC']]), { s: '#FFFFFF', w: 2 }); L.mist(240, 340, '#8FD8E4', 0.35); },
    near(L) { const f = L.waves(146, [[1, 16], [2, 9], [5, 3]]); [[40, 104], [128, 72], [300, 126], [372, 84], [500, 98]].forEach(([x, h]) => L.at(x, (c) => { c.translate(0, f(x) + 12); pine(c, h, '#1B5A8C', '#3F8CBE'); for (let i = 0; i < 5; i++) { const y = -h * (0.1 + i * 0.17), w = h * (0.3 - i * 0.048); c.fillStyle = '#F2FBFF'; c.beginPath(); c.moveTo(-w * 0.1, y - h * 0.23); c.quadraticCurveTo(-w * 0.44, y - h * 0.1, -w, y); c.quadraticCurveTo(-w * 0.46, y - h * 0.055, -w * 0.16, y - h * 0.075); c.quadraticCurveTo(w * 0.1, y - h * 0.05, w * 0.42, y - h * 0.045); c.quadraticCurveTo(w * 0.12, y - h * 0.14, -w * 0.1, y - h * 0.23); c.fill(); } })); L.at(212, () => L.glow(0, f(212) - 2, 60, '#FFC27A', 0.55, 'lighter')); L.at(212, (c) => { c.translate(0, f(212) + 9); const g = c.createRadialGradient(-12, -24, 3, 0, 0, 38); g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#8FC4E8'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 35, Math.PI, 0); c.fill(); c.beginPath(); c.arc(25, 0, 17, Math.PI, 0); c.fill(); c.strokeStyle = rgba('#5A9CCB', 0.6); c.lineWidth = 1.3; [0.36, 0.7].forEach((k) => { c.beginPath(); c.arc(0, 8, 35 * k + 4, Math.PI * 1.06, -0.06 * Math.PI); c.stroke(); }); c.fillStyle = '#FFB85C'; c.beginPath(); c.arc(28, 0, 10, Math.PI, 0); c.fill(); }); L.hill(f, L.grad(120, 230, [[0, '#E9F8FF'], [0.4, '#8FC8EA'], [1, '#4A8EC4']]), { s: '#FFFFFF', w: 2.6 }); },
    ground(L) { const f = L.waves(18, [[1, 4], [2, 2.4], [5, 1]]); L.hill(f, L.grad(10, 104, [[0, '#FFFFFF'], [0.2, '#BFE3F7'], [0.55, '#5FA3D6'], [1, '#1F5A96']]), { s: '#FFFFFF', w: 3 }); for (let i = 0; i < 13; i++) L.at(L.rnd(0, L.W), (c) => { const y = L.rnd(40, 96); c.fillStyle = L.pick(['rgba(255,255,255,.4)', 'rgba(20,70,130,.24)']); c.beginPath(); c.ellipse(0, y, L.rnd(14, 46), L.rnd(2, 6), 0, 0, 7); c.fill(); }); for (let i = 0; i < 22; i++) L.at(L.rnd(0, L.W), (c) => { c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.arc(0, L.rnd(24, 96), L.rnd(0.6, 1.5), 0, 7); c.fill(); }); },
  },

  // ───────────────────────── OCEAN ─────────────────────────
  ocean: {
    sky(L) {
      const { c, W, H } = L;
      L.fillAll(L.grad(0, H, [[0, '#C9FFF2'], [0.06, '#6FEBE2'], [0.22, '#20B4D2'], [0.48, '#0E74B8'], [0.74, '#0A4590'], [1, '#08276A']]));
      c.save(); c.globalCompositeOperation = 'screen'; c.filter = 'blur(8px)'; for (let i = 0; i < 11; i++) { const x = W * (i / 10) + L.rnd(-16, 16), w = L.rnd(12, 38), s = (x / W - 0.45) * 210; const g = c.createLinearGradient(0, 0, 0, H * 0.82); g.addColorStop(0, rgba('#D6FFF6', L.rnd(0.35, 0.7))); g.addColorStop(1, rgba('#3DD6E8', 0)); c.fillStyle = g; c.beginPath(); c.moveTo(x - w * 0.4, -10); c.lineTo(x + w * 0.4, -10); c.lineTo(x + s + w * 1.7, H * 0.86); c.lineTo(x + s - w * 1.7, H * 0.86); c.fill(); } c.restore();
      c.save(); c.globalCompositeOperation = 'screen'; for (let i = 0; i < 30; i++) { c.strokeStyle = rgba('#FFFFFF', L.rnd(0.2, 0.6)); c.lineWidth = L.rnd(1, 3); c.lineCap = 'round'; const x = L.rnd(-20, W), y = L.rnd(2, 42); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 16, y - 5, x + L.rnd(22, 62), y + L.rnd(-2, 3)); c.stroke(); } c.restore();
      for (let i = 0; i < 44; i++) { const x = L.rnd(0, W), y = L.rnd(0.1, 0.9) * H, r = L.rnd(1, 5.4); c.strokeStyle = rgba('#D6FFFA', 0.55); c.lineWidth = 1; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.fillStyle = rgba('#FFFFFF', 0.13); c.fill(); c.fillStyle = rgba('#FFFFFF', 0.8); c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, 7); c.fill(); }
      c.fillStyle = rgba('#0A4A8C', 0.5); for (let i = 0; i < 17; i++) { const x = W * 0.3 + L.rnd(-70, 90), y = H * 0.36 + L.rnd(-34, 34) + (x - W * 0.3) * 0.12, s = L.rnd(0.6, 1.1); c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); c.ellipse(0, 0, 8, 3.4, 0, 0, 7); c.moveTo(-6, 0); c.lineTo(-13, -4); c.lineTo(-13, 4); c.fill(); c.restore(); } L.grain();
    },
    far(L) { const f = L.jag(330, 160, 6, 4); L.hill(f, L.grad(150, 420, [[0, '#2F8FC4'], [1, '#1766A8']])); L.at(250, (c) => { c.translate(0, 420); c.fillStyle = '#2784BC'; c.beginPath(); c.moveTo(-96, 0); c.quadraticCurveTo(-104, -170, -36, -214); c.quadraticCurveTo(44, -238, 88, -170); c.quadraticCurveTo(112, -96, 108, 0); c.lineTo(58, 0); c.quadraticCurveTo(60, -110, 16, -144); c.quadraticCurveTo(-42, -148, -46, 0); c.fill(); }); L.mist(190, 420, '#1E86BE', 0.7); },
    _coral(c, h, col) { c.strokeStyle = col; c.lineCap = 'round'; const br = (x, y, a, l, w) => { if (l < h * 0.09) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); br(x2, y2, a - 0.44, l * 0.72, w * 0.76); br(x2, y2, a + 0.42, l * 0.7, w * 0.76); }; br(0, 4, -1.57, h * 0.36, h * 0.12); },
    _kelp(c, h, col, hi, r) { const n = 9; c.strokeStyle = col; c.lineWidth = 3.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 6); const P = []; for (let i = 0; i <= n; i++) { const y = (-h * i) / n, x = Math.sin(i * 0.8 + r) * 9; P.push([x, y]); c.lineTo(x, y); } c.stroke(); P.forEach(([x, y], i) => { if (!i) return; for (const s of [-1, 1]) { c.save(); c.translate(x, y); c.rotate(s * 0.7); c.fillStyle = s < 0 ? hi : col; c.beginPath(); c.ellipse(s * 9, 0, 11 * (1 - i / (n * 1.7)), 3.4, 0, 0, 7); c.fill(); c.restore(); } }); },
    mid(L) { const f = L.jag(266, 60, 6, 4); for (let i = 0; i < 11; i++) { const x = (i + 0.5) * (L.W / 11) + L.rnd(-16, 16), h = L.rnd(96, 216), q = L.rnd(0, 6); L.at(x, (c) => { c.translate(0, f(x) + 8); WORLDS.ocean._kelp(c, h, '#12609C', '#1F82B8', q); }); } L.hill(f, L.grad(190, 340, [[0, '#14609E'], [1, '#0D4684']]), { s: rgba('#5CD6F0', 0.5), w: 1.6 }); [[80, 62], [290, 76], [470, 58], [585, 50]].forEach(([x, h]) => L.at(x, (c) => { c.translate(0, f(x) + 6); WORLDS.ocean._coral(c, h, '#2A7FC0'); })); L.mist(230, 340, '#0F6AAE', 0.45); },
    near(L) {
      const f = L.jag(168, 50, 6, 4);
      [[52, 92, '#FF6B9A'], [188, 72, '#FFA24D'], [330, 104, '#C46BFF'], [462, 78, '#FF6B7A']].forEach(([x, h, col]) => { L.at(x, () => L.glow(0, f(x) - h * 0.45, h * 0.85, col, 0.26, 'lighter')); L.at(x, (c) => { c.translate(0, f(x) + 8); WORLDS.ocean._coral(c, h, mix(col, '#1A2A78', 0.28)); c.save(); c.translate(-1.5, -2); WORLDS.ocean._coral(c, h * 0.96, rgba(mix(col, '#FFFFFF', 0.25), 0.35)); c.restore(); }); });
      [[116, 3], [262, 4], [404, 3], [532, 4]].forEach(([x, n]) => L.at(x, (c) => { c.translate(0, f(x) + 9); for (let i = 0; i < n; i++) { const dx = (i - (n - 1) / 2) * 16, h = 30 + ((i * 37 + x) % 34), col = ['#3DE0D0', '#5B8CFF', '#FFD15C'][(i + x) % 3]; const g = c.createLinearGradient(dx - 7, 0, dx + 7, 0); g.addColorStop(0, mix(col, '#FFFFFF', 0.35)); g.addColorStop(1, mix(col, '#0A2A78', 0.5)); c.fillStyle = g; c.beginPath(); c.moveTo(dx - 5, 4); c.lineTo(dx - 7, -h); c.lineTo(dx + 7, -h); c.lineTo(dx + 5, 4); c.fill(); c.fillStyle = mix(col, '#06184A', 0.62); c.beginPath(); c.ellipse(dx, -h, 7, 3, 0, 0, 7); c.fill(); } }));
      L.hill(f, L.grad(120, 230, [[0, '#0F4684'], [1, '#08285E']]), { s: rgba('#5CD6F0', 0.55), w: 1.8 });
    },
    ground(L) { const f = L.waves(18, [[1, 4], [3, 2]]); L.hill(f, L.grad(10, 104, [[0, '#5AB0CC'], [0.22, '#2678A8'], [1, '#08285E']]), { s: '#B8F4F4', w: 2.4 }); const c = L.c; c.save(); c.globalCompositeOperation = 'screen'; for (let i = 0; i < 30; i++) L.at(L.rnd(0, L.W), (k) => { const y = L.rnd(28, 96), w = L.rnd(14, 44); k.strokeStyle = rgba('#8FF3F0', L.rnd(0.14, 0.38)); k.lineWidth = L.rnd(1, 2.4); k.beginPath(); k.moveTo(-w, y); k.quadraticCurveTo(-w * 0.3, y - 6, 0, y); k.quadraticCurveTo(w * 0.4, y + 6, w, y - 1); k.stroke(); }); c.restore(); [[90, 50], [300, 72], [410, 44]].forEach(([x, y]) => L.at(x, (k) => { k.fillStyle = '#FF8F5C'; k.strokeStyle = '#FF8F5C'; k.lineWidth = 4; k.lineJoin = 'round'; k.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - 1.57, r = i % 2 ? 3.4 : 8.4; (i ? k.lineTo : k.moveTo).call(k, Math.cos(a) * r, y + Math.sin(a) * r * 0.62); } k.closePath(); k.fill(); k.stroke(); })); },
  },

  // ───────────────────────── VOLCANO ─────────────────────────
  volcano: {
    sky(L) {
      const { c, W, H } = L;
      L.fillAll(L.grad(0, H, [[0, '#14060F'], [0.2, '#38091F'], [0.42, '#7C1424'], [0.6, '#CE3A1E'], [0.74, '#FF7E2A'], [0.86, '#FFC05A'], [1, '#FFD98A']])); L.glow(W * 0.42, H * 0.74, 340, '#FFB03D', 0.55, 'screen', 1.3, 0.7);
      c.save(); c.filter = 'blur(3px)'; const sm = [[0.16, 0.13, 78], [0.5, 0.07, 92], [0.86, 0.15, 80], [0.34, 0.235, 56], [0.72, 0.26, 62], [0.04, 0.3, 54]]; sm.forEach(([x, y, s], i) => { L.puff(W * x, H * y + 7, s, '#E8481C', '#FF8A3D', 0.5, i + 2); L.puff(W * x, H * y, s, '#2A0A1C', '#5E1426', 0.92, i + 2); }); c.restore();
      for (let i = 0; i < 90; i++) { const x = L.rnd(0, W), y = L.rnd(0.12, 0.86) * H, r = L.rnd(0.5, 2); L.glow(x, y, r * 5, '#FF9A2E', 0.55); c.fillStyle = '#FFE58A'; c.beginPath(); c.arc(x, y, r * 0.8, 0, 7); c.fill(); } L.grain();
    },
    far(L) {
      const cone = (x, w, h, big) => { L.at(x, () => L.glow(0, 420 - h, big ? 160 : 90, '#FF7A1F', big ? 0.9 : 0.6, 'lighter')); L.at(x, (c) => { const y = 420 - h, t = w * 0.13; c.fillStyle = L.grad(y, 420, [[0, '#5A1422'], [1, '#A8321E']]); c.beginPath(); c.moveTo(-w, 420); c.quadraticCurveTo(-w * 0.3, y + h * 0.42, -t, y); c.lineTo(-t * 0.4, y + 6); c.lineTo(t * 0.3, y + 3); c.lineTo(t, y); c.quadraticCurveTo(w * 0.34, y + h * 0.46, w, 420); c.fill(); c.fillStyle = 'rgba(20,4,14,.3)'; c.beginPath(); c.moveTo(0, y + 6); c.lineTo(t, y); c.quadraticCurveTo(w * 0.34, y + h * 0.46, w, 420); c.lineTo(w * 0.1, 420); c.fill(); c.save(); c.shadowColor = '#FF6A1F'; c.shadowBlur = 24; c.lineCap = 'round'; [[-0.3, 1], [0.15, 0.8], [0.5, 0.55]].forEach(([k, len], i) => { c.beginPath(); c.moveTo(t * k, y + 4); let px = t * k, py = y + 4; for (let q = 1; q <= 6; q++) { px += (k * w * 0.1 + (q % 2 ? 7 : -6)) * 0.9; py += (h * len) / 7; c.lineTo(px, py); } c.strokeStyle = '#FF6A1F'; c.lineWidth = (big ? 8 : 4) - i * 1.6; c.stroke(); c.strokeStyle = '#FFE58A'; c.lineWidth = (big ? 3 : 1.5) - i * 0.5; c.stroke(); }); c.restore(); if (big) { const r = makeRng(5); for (let i = 0; i < 46; i++) { const a = -1.57 + (r() - 0.5) * 1.3, d = 16 + r() * 104, fx = Math.cos(a) * d, fy = y + Math.sin(a) * d + (d * d) / 420; c.fillStyle = rgba(r() < 0.5 ? '#FFE58A' : '#FF8A1F', 1 - d / 150); c.beginPath(); c.arc(fx, fy, 1.4 + r() * 3.2 * (1 - d / 150), 0, 7); c.fill(); } } }); };
      cone(560, 150, 180, false); cone(230, 222, 258, true); const f = L.jag(350, 70, 9, 4); L.hill(f, L.grad(280, 420, [[0, '#8A2420'], [1, '#C4481E']])); L.mist(250, 420, '#FF8A2E', 0.66);
    },
    mid(L) { const f = L.jag(260, 170, 9, 5); L.hill(f, L.grad(90, 340, [[0, '#4A0F20'], [1, '#7E1E1C']]), { s: rgba('#FF8A3D', 0.6), w: 1.6 }); [[96, 1], [236, 0.7], [372, 1.1], [500, 0.8], [600, 0.6]].forEach(([x, s]) => { L.at(x, () => L.glow(0, f(x) + 70, 76 * s, '#FF6A1F', 0.5, 'lighter')); L.at(x, (c) => { const r = makeRng(x); c.save(); c.shadowColor = '#FF5A1F'; c.shadowBlur = 22; c.lineCap = 'round'; c.lineJoin = 'round'; let px = 0, py = f(x) + 12; const P = [[px, py]]; while (py < 330) { px += (r() - 0.5) * 22; py += 13; P.push([px, py]); } const go = (w, col) => { c.strokeStyle = col; for (let i = 1; i < P.length; i++) { c.lineWidth = w * s * Math.min(1, 0.25 + i * 0.16); c.beginPath(); c.moveTo(...P[i - 1]); c.lineTo(...P[i]); c.stroke(); } }; go(7, '#FF5A1F'); c.shadowBlur = 0; go(4, '#FF9A2E'); go(1.7, '#FFF0B0'); c.restore(); }); }); L.mist(230, 340, '#E8501C', 0.5); },
    near(L) { const n = 21, ws = Array.from({ length: n }, () => L.rnd(20, 34)), k = L.W / ws.reduce((a, b) => a + b, 0), cols = []; let x = 0; ws.forEach((w) => { cols.push([x, w * k]); x += w * k; }); const h = L.waves(110, [[1, 30], [2, 22], [5, 12]]); cols.forEach(([a, w], i) => L.at(a, (c) => { const y = Math.max(34, h(a) + L.rnd(-20, 20)); const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#4E1828'); g.addColorStop(0.35, '#2A0A1A'); g.addColorStop(1, '#12040E'); c.fillStyle = g; c.fillRect(0, y, w + 0.8, 230 - y); c.fillStyle = '#7A2A30'; c.beginPath(); c.moveTo(0, y); c.lineTo(w * 0.3, y - 6); c.lineTo(w * 0.8, y - 6); c.lineTo(w + 0.8, y); c.lineTo(w * 0.7, y + 4); c.lineTo(w * 0.2, y + 4); c.fill(); c.strokeStyle = rgba('#FF8A3D', 0.55); c.lineWidth = 1.3; c.beginPath(); c.moveTo(0, y); c.lineTo(w * 0.3, y - 6); c.lineTo(w * 0.8, y - 6); c.stroke(); if (i % 4 === 1) { c.save(); c.shadowColor = '#FF6A1F'; c.shadowBlur = 20; c.strokeStyle = '#FF8A1F'; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); let px = w * 0.5, py = y + 16; c.moveTo(px, py); while (py < 226) { px = w * (0.3 + 0.4 * ((Math.sin(py * 7.7) + 1) / 2)); py += 15; c.lineTo(px, py); } c.stroke(); c.strokeStyle = '#FFE58A'; c.lineWidth = 1.1; c.stroke(); c.restore(); } })); },
    ground(L) { const c = L.c; L.fillAll(L.grad(0, 104, [[0, '#FFD25C'], [0.1, '#FF8A1F'], [0.5, '#F0441C'], [1, '#8A1220']])); for (let i = 0; i < 26; i++) L.at(L.rnd(0, L.W), (k) => { const y = L.rnd(14, 100), w = L.rnd(20, 62); k.strokeStyle = rgba(L.pick(['#FFE58A', '#FFF6C2', '#C4200C']), 0.45); k.lineWidth = L.rnd(1, 3.4); k.lineCap = 'round'; k.beginPath(); k.moveTo(-w, y); k.quadraticCurveTo(0, y - 6, w, y); k.stroke(); }); for (let i = 0; i < 10; i++) { const x = (i * L.W) / 10 + L.rnd(-12, 12), y = L.rnd(22, 92), w = L.rnd(20, 46) * (0.6 + y / 120); L.at(x, (k) => { k.fillStyle = '#16060F'; k.beginPath(); k.moveTo(-w, y); k.lineTo(-w * 0.6, y - w * 0.2); k.lineTo(w * 0.1, y - w * 0.27); k.lineTo(w * 0.72, y - w * 0.15); k.lineTo(w, y + 2); k.lineTo(w * 0.5, y + w * 0.16); k.lineTo(-w * 0.5, y + w * 0.14); k.fill(); k.fillStyle = '#4A1626'; k.beginPath(); k.moveTo(-w * 0.9, y - 1); k.lineTo(-w * 0.58, y - w * 0.18); k.lineTo(w * 0.1, y - w * 0.25); k.lineTo(w * 0.68, y - w * 0.13); k.lineTo(w * 0.2, y - w * 0.05); k.fill(); }); } c.fillStyle = '#FFF3C2'; c.fillRect(0, 0, L.W, 2.4); },
  },

  // ───────────────────────── CANDY ─────────────────────────
  candy: {
    sky(L) {
      const { c, W, H } = L;
      L.fillAll(L.grad(0, H, [[0, '#4A8CF0'], [0.24, '#7FBDFF'], [0.48, '#C2D6FF'], [0.64, '#FFC9EA'], [0.8, '#FFE0CC'], [1, '#FFF0D6']]));
      c.save(); c.globalAlpha = 0.6; c.filter = 'blur(1.6px)'; ['#FF7A9A', '#FFB36B', '#FFE77A', '#8FEBA4', '#7FD0FF', '#C29BFF'].forEach((k, i) => { c.strokeStyle = k; c.lineWidth = 11; c.beginPath(); c.arc(W * 0.34, H * 0.66, 292 - i * 11, Math.PI * 1.02, Math.PI * 1.98); c.stroke(); }); c.restore();
      L.glow(W * 0.8, H * 0.12, 190, '#FFFFFF', 0.8); [[0.2, 0.13, 54, 1], [0.78, 0.2, 60, 1], [0.46, 0.31, 40, 0.9], [0.95, 0.37, 48, 0.9], [0.07, 0.42, 46, 0.86], [0.62, 0.47, 36, 0.75]].forEach(([x, y, s, a], i) => L.puff(W * x, H * y, s, '#FFFFFF', i % 2 ? '#FFB8E0' : '#FFC9E6', a, i + 11));
      for (let i = 0; i < 36; i++) { c.save(); c.translate(L.rnd(0, W), L.rnd(0, H * 0.7)); c.rotate(L.rnd(0, 6)); c.fillStyle = rgba(L.pick(['#FF7AB8', '#FFE45C', '#7FE0FF', '#FFFFFF', '#A98CFF']), 0.7); c.beginPath(); c.roundRect(-4, -1.4, 8, 2.8, 1.4); c.fill(); c.restore(); } L.grain(3);
    },
    far(L) { const dome = (x, w, h, a, b) => L.at(x, (c) => { c.translate(0, 420); c.fillStyle = (() => { const g = c.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, mix(a, '#FFFFFF', 0.3)); g.addColorStop(0.5, a); g.addColorStop(1, b); return g; })(); c.beginPath(); c.moveTo(-w, 0); c.bezierCurveTo(-w * 0.96, -h * 1.34, w * 0.96, -h * 1.34, w, 0); c.fill(); c.save(); c.clip(); c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(-w, -h * 1.2); c.lineTo(w, -h * 1.2); c.lineTo(w, -h * 0.56); for (let i = 0; i <= 8; i++) { const x2 = w - (i * 2 * w) / 8; c.quadraticCurveTo(x2 + w / 8, -h * (i % 2 ? 0.44 : 0.7), x2, -h * 0.6); } c.fill(); c.fillStyle = 'rgba(214,160,210,.35)'; c.beginPath(); c.ellipse(w * 0.55, -h * 0.72, w * 0.4, h * 0.42, 0, 0, 7); c.fill(); c.restore(); c.fillStyle = '#FF4D6D'; c.beginPath(); c.arc(0, -h * 1.03, w * 0.11, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(-w * 0.035, -h * 1.06, w * 0.03, 0, 7); c.fill(); }); dome(90, 104, 168, '#FFB3D9', '#E38AC2'); dome(300, 130, 224, '#B8EBD6', '#86CDB8'); dome(500, 110, 182, '#D9C2FF', '#B296EA'); dome(660, 92, 150, '#FFD9A8', '#F2B27A'); dome(200, 78, 118, '#FFD9A8', '#F2B27A'); dome(405, 74, 110, '#FFB3D9', '#E38AC2'); L.mist(220, 420, '#FFE6EE', 0.72); },
    _lolly(c, h, r, a, b) { c.fillStyle = '#FFFFFF'; c.fillRect(-2.6, -h, 5.2, h + 5); c.fillStyle = 'rgba(200,140,190,.5)'; c.fillRect(0.8, -h, 1.8, h + 5); c.save(); c.translate(0, -h); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip(); c.fillStyle = a; c.fillRect(-r, -r, 2 * r, 2 * r); c.strokeStyle = b; c.lineWidth = r * 0.25; c.lineCap = 'round'; c.beginPath(); for (let t = 0; t < 15; t += 0.1) { const q = (t / 15) * r * 1.06; (t ? c.lineTo : c.moveTo).call(c, Math.cos(t) * q, Math.sin(t) * q); } c.stroke(); const g = c.createRadialGradient(-r * 0.4, -r * 0.45, 1, 0, 0, r); g.addColorStop(0, 'rgba(255,255,255,.65)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(120,20,100,.32)'); c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore(); },
    _cane(c, h, w) { const path = () => { c.beginPath(); c.moveTo(0, 5); c.lineTo(0, -h); c.arc(w * 1.7, -h, w * 1.7, Math.PI, 0.15); }; c.lineCap = 'round'; c.strokeStyle = '#FFFFFF'; c.lineWidth = w; path(); c.stroke(); c.strokeStyle = '#FF3D6E'; c.setLineDash([w * 0.72, w * 0.95]); c.lineCap = 'butt'; path(); c.stroke(); c.setLineDash([]); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = w * 0.2; c.save(); c.translate(-w * 0.24, 0); path(); c.stroke(); c.restore(); },
    mid(L) { const f = L.waves(238, [[1, 22], [2, 14], [4, 5]]); [[70, 128, 34, '#FF8AC0', '#FFFFFF'], [215, 92, 25, '#7FD8FF', '#FFFFFF'], [350, 146, 38, '#FFC75C', '#FF7A9A'], [560, 110, 30, '#B99BFF', '#FFFFFF']].forEach(([x, h, r, a, b]) => L.at(x, (c) => { c.translate(0, f(x) + 4); WORLDS.candy._lolly(c, h, r, a, b); })); [[142, 78, 10], [460, 96, 12]].forEach(([x, h, w]) => L.at(x, (c) => { c.translate(0, f(x) + 4); WORLDS.candy._cane(c, h, w); })); L.hill(f, L.grad(190, 340, [[0, '#FFA3CF'], [1, '#F283BC']]), { s: '#FFE3F2', w: 2.6 }); [[20, 24, '#8FEBB8'], [280, 30, '#FFD15C'], [410, 22, '#7FD8FF'], [630, 26, '#FF7A9A']].forEach(([x, s, k]) => L.at(x, (c) => { c.translate(0, f(x) + 8); const g = c.createRadialGradient(-s * 0.4, -s * 0.9, 2, 0, -s * 0.3, s * 1.4); g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.3, k); g.addColorStop(1, mix(k, '#A03A8A', 0.45)); c.fillStyle = g; c.beginPath(); c.moveTo(-s, 0); c.bezierCurveTo(-s * 0.9, -s * 1.9, s * 0.9, -s * 1.9, s, 0); c.fill(); })); L.mist(250, 340, '#FFC2E0', 0.45); },
    near(L) { const f = L.waves(150, [[1, 17], [3, 8]]); [[56, 86, 25, '#FF5CA8', '#FFFFFF'], [420, 98, 28, '#5CC8FF', '#FFF3B0']].forEach(([x, h, r, a, b]) => L.at(x, (c) => { c.translate(0, f(x) + 6); WORLDS.candy._lolly(c, h, r, a, b); })); [[180, 74, 12], [500, 58, 10]].forEach(([x, h, w]) => L.at(x, (c) => { c.translate(0, f(x) + 6); WORLDS.candy._cane(c, h, w); })); L.at(302, (c) => { c.translate(0, f(302) + 8); c.fillStyle = '#FF9F4D'; c.beginPath(); c.moveTo(-30, -36); c.lineTo(30, -36); c.lineTo(22, 4); c.lineTo(-22, 4); c.fill(); c.strokeStyle = '#D9702A'; c.lineWidth = 2; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 12, -36); c.lineTo(i * 9, 4); c.stroke(); } [[0, -42, 34, 17], [0, -58, 25, 14], [0, -72, 15, 11]].forEach(([x, y, rx, ry], i) => { const g = c.createLinearGradient(-rx, 0, rx, 0); g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, i % 2 ? '#FFB8DC' : '#FF9ACC'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); }); c.fillStyle = '#FF2E5C'; c.beginPath(); c.arc(0, -86, 7, 0, 7); c.fill(); }); L.hill(f, L.grad(120, 230, [[0, '#8A4A3A'], [1, '#5A2A2E']]), null); const c = L.c; c.fillStyle = '#FFF3FA'; c.beginPath(); c.moveTo(-4, 0); for (let x = -4; x <= L.W + 4; x += 2) c.lineTo(x, f(x) - 2); for (let x = L.W + 4; x >= -4; x -= 2) c.lineTo(x, f(x) + 13 + 9 * Math.sin((x / L.W) * 6.28318 * 15)); c.fill(); for (let i = 0; i < 46; i++) { const x = L.rnd(0, L.W), y = f(x) + L.rnd(1, 11), a = L.rnd(0, 3), k = L.pick(['#FF5CA8', '#5CC8FF', '#FFD92E', '#8F7BFF', '#3DD68C']); L.at(x, (q) => { q.translate(0, y); q.rotate(a); q.fillStyle = k; q.beginPath(); q.roundRect(-4, -1.4, 8, 2.8, 1.4); q.fill(); }); } },
    ground(L) { const c = L.c; L.fillAll(L.grad(0, 104, [[0, '#F7B977'], [0.5, '#D98A4A'], [1, '#9A4F2A']])); for (let i = 0; i < 60; i++) L.at(L.rnd(0, L.W), (k) => { k.fillStyle = L.pick(['rgba(122,58,26,.35)', 'rgba(255,230,190,.35)']); k.beginPath(); k.arc(0, L.rnd(50, 102), L.rnd(0.8, 2.6), 0, 7); k.fill(); }); const d = (x) => 46 + 11 * Math.sin((x / L.W) * 6.28318 * 9) + 5 * Math.sin((x / L.W) * 6.28318 * 4 + 1); c.fillStyle = L.grad(0, 62, [[0, '#FF8FC8'], [1, '#FF5CA8']]); c.beginPath(); c.moveTo(-2, 0); c.lineTo(L.W + 2, 0); for (let x = L.W + 2; x >= -2; x -= 2) c.lineTo(x, d(x)); c.fill(); c.strokeStyle = 'rgba(190,30,110,.5)'; c.lineWidth = 2.4; c.beginPath(); for (let x = -2; x <= L.W + 2; x += 2) (x < 0 ? c.moveTo(x, d(x)) : c.lineTo(x, d(x))); c.stroke(); c.fillStyle = '#FFE0F0'; c.fillRect(0, 0, L.W, 4); for (let i = 0; i < 40; i++) { const x = L.rnd(0, L.W), y = L.rnd(9, 40), a = L.rnd(0, 3), k = L.pick(['#FFFFFF', '#5CC8FF', '#FFE45C', '#8F7BFF', '#3DD68C']); L.at(x, (q) => { q.translate(0, y); q.rotate(a); q.fillStyle = k; q.beginPath(); q.roundRect(-5, -1.7, 10, 3.4, 1.7); q.fill(); }); } },
  },
};

window.drawScene = (world, kind) => {
  const seed = [...(world + kind)].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const L = new Layer(kind, seed);
  WORLDS[world][kind](L);
  return L.cv.toDataURL('image/png');
};
window.SCENE_WORLDS = Object.keys(WORLDS);
