// Original looping wallpapers for the app. Every scene is a pure function of
// p (0…1 through the loop), so the last frame meets the first.
// Drawn in 1920×1080 units; the renderer scales to the output size.
const W = 1920, H = 1080, TAU = Math.PI * 2;

// ---------- helpers ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, k) => a + (b - a) * k;
const wave = (p, k = 1, phase = 0) => Math.sin(TAU * (p * k + phase));

function vgrad(c, y0, y1, stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  return g;
}
function fillAll(c, style) { c.fillStyle = style; c.fillRect(0, 0, W, H); }
function glow(c, x, y, r, rgb, a = 1, mode = 'lighter', fall = 2.4) {
  c.save();
  c.globalCompositeOperation = mode;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  // Smooth falloff instead of a hard-edged cone.
  for (let i = 0; i <= 8; i++) {
    const k = i / 8;
    g.addColorStop(k, `rgba(${rgb},${a * Math.pow(1 - k, fall)})`);
  }
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}
function disc(c, x, y, r, style) { c.fillStyle = style; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
function poly(c, pts, style) {
  c.fillStyle = style; c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath(); c.fill();
}
function stars(c, p, seed, n, yMax, { drift = 0, size = 1.4 } = {}) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = Math.pow(r(), 1.25) * yMax, s = (0.35 + r() * r()) * size;
    const k = 1 + Math.floor(r() * 3), ph = r();
    const a = 0.45 + 0.35 * r() + 0.2 * wave(p, k, ph);
    c.fillStyle = `rgba(235,240,255,${Math.max(0, a)})`;
    c.beginPath(); c.arc((x + drift * p * W + W) % W, y, s, 0, TAU); c.fill();
  }
}
// Smooth, tileable ridge height from a few harmonics of the tile width.
function ridge(seed, harmonics) {
  const r = rng(seed);
  const hs = harmonics.map(([k, a]) => [k, a, r()]);
  return u => hs.reduce((s, [k, a, ph]) => s + a * Math.sin(TAU * (u * k + ph)), 0);
}
function hills(c, fn, base, amp, tile, shift, style) {
  c.fillStyle = style; c.beginPath(); c.moveTo(-4, H);
  for (let x = -4; x <= W + 8; x += 6) c.lineTo(x, base - amp * fn((x + shift) / tile));
  c.lineTo(W + 8, H); c.closePath(); c.fill();
}
// A tile-wide skyline drawn repeatedly; shift must be a multiple of tile per loop.
function skyline(c, seed, { tile, shift, base, minH, maxH, minW, maxW, style, lit, litA = 0.8, p = 0, gap = 0 }) {
  const r = rng(seed), b = [];
  let x = 0;
  while (x < tile - minW) {
    const w = Math.min(lerp(minW, maxW, r()), tile - x);
    b.push({ x, w: w - gap, h: lerp(minH, maxH, Math.pow(r(), 1.4)), roof: r(), seed: Math.floor(r() * 1e6) });
    x += w;
  }
  const s0 = ((shift % tile) + tile) % tile;
  for (let o = -s0; o < W + 10; o += tile) {
    for (const d of b) {
      const X = o + d.x;
      if (X > W + 10 || X + d.w < -10) continue;
      const y = base - d.h;
      c.fillStyle = style;
      c.fillRect(X, y, d.w + 0.6, d.h + 2);
      if (d.roof > 0.82) c.fillRect(X + d.w * 0.48, y - d.h * 0.18, 2.4, d.h * 0.18);
      else if (d.roof > 0.62) c.fillRect(X + d.w * 0.2, y - 12, d.w * 0.6, 14);
      if (!lit) continue;
      const q = rng(d.seed), cw = 9, ch = 13;
      for (let wy = y + 12; wy < base - 8; wy += ch) for (let wx = X + 6; wx < X + d.w - 8; wx += cw) {
        const v = q(), blink = q(), hue = q();
        if (v < 0.62) continue;
        let a = litA * (0.35 + 0.65 * q());
        if (blink > 0.985) a *= wave(p, 1, blink * 40) > 0 ? 1 : 0.15;
        c.fillStyle = lit[Math.floor(hue * lit.length)].replace('A', a.toFixed(3));
        c.fillRect(wx, wy, 4.2, 6.2);
      }
    }
  }
}
function cloud(c, x, y, s, style) {
  c.fillStyle = style; c.beginPath();
  [[0, 0, 1], [0.9, -0.35, 1.25], [2, -0.1, 1], [2.9, 0.12, 0.75], [-0.85, 0.15, 0.7]].forEach(([dx, dy, r]) => {
    c.moveTo(x + dx * s + r * s, y + dy * s); c.arc(x + dx * s, y + dy * s, r * s, 0, TAU);
  });
  c.fill();
}
function wheel(c, x, y, r, a, { tyre = '#07070c', rim = '#aab4cc', hub = '#20222e', spokes = 5, thin = false } = {}) {
  disc(c, x, y, r, tyre);
  c.save(); c.translate(x, y); c.rotate(a);
  c.strokeStyle = rim; c.lineCap = 'round';
  c.lineWidth = r * (thin ? 0.05 : 0.07);
  c.beginPath(); c.arc(0, 0, r * (thin ? 0.86 : 0.7), 0, TAU); c.stroke();
  c.lineWidth = r * (thin ? 0.045 : 0.13);
  for (let i = 0; i < spokes; i++) {
    const t = (i / spokes) * TAU;
    c.beginPath(); c.moveTo(Math.cos(t) * r * 0.16, Math.sin(t) * r * 0.16);
    c.lineTo(Math.cos(t) * r * (thin ? 0.84 : 0.66), Math.sin(t) * r * (thin ? 0.84 : 0.66)); c.stroke();
  }
  c.restore();
  disc(c, x, y, r * 0.17, hub);
}

const scenes = {};

// ---------- 1. Night Drive: a coupe on a coast road ----------
scenes['night-drive'] = {
  title: 'Night Drive', interests: ['cars', 'cities'],
  draw(c, p) {
    fillAll(c, vgrad(c, 0, 760, [[0, '#0a0726'], [0.45, '#2a0f55'], [0.75, '#8a1f78'], [1, '#ff6a5c']]));
    stars(c, p, 11, 260, 430);
    // Sun, sliced like a blind.
    const sx = 1310, sy = 560, sr = 205;
    glow(c, sx, sy, 760, '255,120,110', 0.55);
    c.save(); c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.clip();
    c.fillStyle = vgrad(c, sy - sr, sy + sr, [[0, '#ffe27a'], [0.5, '#ff8a5c'], [1, '#ff3d81']]);
    c.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    c.globalCompositeOperation = 'destination-out';
    c.restore();
    for (let i = 0; i < 7; i++) {
      const k = (i + p) / 7, y = sy - 10 + k * sr, h = 3 + k * 15;
      const half = Math.sqrt(Math.max(0, sr * sr - (y - sy) ** 2)) + 3;
      const mix = Math.min(1, (y - 480) / 280);
      c.fillStyle = `rgb(${Math.round(lerp(120, 236, mix))},${Math.round(lerp(28, 92, mix))},${Math.round(lerp(112, 98, mix))})`;
      c.fillRect(sx - half, y, half * 2, h);
    }
    hills(c, ridge(3, [[1, 0.6], [2, 0.5], [5, 0.22], [9, 0.1]]), 660, 95, 2400, p * 2400 * 0, '#4a1560');
    skyline(c, 21, { tile: 1920, shift: p * 1920, base: 770, minH: 60, maxH: 260, minW: 44, maxW: 110, style: '#25093f', lit: ['rgba(255,214,140,A)', 'rgba(120,220,255,A)', 'rgba(255,120,200,A)'], litA: 0.75, p });
    // Sea strip with light.
    c.fillStyle = vgrad(c, 762, 830, [[0, '#6d1a63'], [1, '#1a0830']]); c.fillRect(0, 766, W, 80);
    const q = rng(9);
    for (let i = 0; i < 90; i++) {
      const y = 770 + q() * 52, near = 1 - Math.min(1, Math.abs(q() - 0.5) * 2);
      const x = sx + (q() - 0.5) * 900 * (1 - near * 0.6), w = 20 + q() * 90;
      c.fillStyle = `rgba(255,150,130,${0.10 + 0.28 * near * (0.5 + 0.5 * wave(p, 2, q()))})`;
      c.fillRect(x - w / 2, y, w, 1.8);
    }
    // Road.
    c.fillStyle = vgrad(c, 826, H, [[0, '#1c0f33'], [0.35, '#130a26'], [1, '#07040f']]); c.fillRect(0, 826, W, H);
    // Guard rail + posts.
    c.fillStyle = '#3c1d57'; c.fillRect(0, 806, W, 9); c.fillStyle = 'rgba(255,140,160,.55)'; c.fillRect(0, 805, W, 2);
    for (let x = -((p * 24 * 160) % 160); x < W + 20; x += 160) { c.fillStyle = '#2b1342'; c.fillRect(x, 806, 9, 28); }
    // Lane dashes.
    for (let x = -((p * 16 * 360) % 360); x < W + 200; x += 360) {
      c.fillStyle = 'rgba(255,228,190,.85)';
      poly(c, [[x, 1002], [x + 170, 1002], [x + 160, 1013], [x - 14, 1013]], 'rgba(255,228,190,.8)');
    }
    // Car.
    const bob = 1.6 * wave(p, 9) + 0.9 * wave(p, 14, 0.3);
    const cx = 610 + 26 * wave(p, 1), gy = 958;
    glow(c, cx + 330, gy + 8, 520, '20,0,40', 0.0);
    c.save(); c.globalAlpha = 0.6; c.fillStyle = '#030108'; c.beginPath(); c.ellipse(cx + 330, gy + 4, 390, 15, 0, 0, TAU); c.fill(); c.restore();
    // Headlight beam.
    c.save(); c.globalCompositeOperation = 'lighter';
    const beam = c.createLinearGradient(cx + 670, 0, cx + 1290, 0);
    beam.addColorStop(0, 'rgba(255,240,200,.50)'); beam.addColorStop(0.35, 'rgba(255,232,190,.18)'); beam.addColorStop(1, 'rgba(255,232,190,0)');
    c.fillStyle = beam; c.beginPath(); c.moveTo(cx + 668, gy - 82 + bob); c.lineTo(cx + 1290, gy - 170); c.lineTo(cx + 1290, gy + 74); c.lineTo(cx + 668, gy - 66 + bob); c.fill();
    c.restore();
    c.save(); c.translate(cx, gy - 176 + bob);
    const body = new Path2D('M6 116 C4 92 22 78 60 72 L150 62 C200 20 262 2 338 2 C410 2 452 26 502 62 C580 66 648 78 668 98 C678 108 678 128 670 140 L620 148 L604 148 A62 62 0 0 0 480 148 L214 148 A62 62 0 0 0 90 148 L30 146 C12 142 6 132 6 116 Z');
    c.fillStyle = vgrad(c, 0, 150, [[0, '#ff4f8b'], [0.42, '#e01f62'], [0.6, '#8d0f49'], [1, '#2a0420']]); c.fill(body);
    c.save(); c.clip(body);
    // Sky reflection sliding along the flank.
    c.globalCompositeOperation = 'lighter';
    for (let i = -1; i < 5; i++) {
      const rx = 700 - ((p * 8 + i) % 5) * 220;
      const g = c.createLinearGradient(rx, 0, rx + 170, 0);
      g.addColorStop(0, 'rgba(255,190,170,0)'); g.addColorStop(0.5, 'rgba(255,200,180,.22)'); g.addColorStop(1, 'rgba(255,190,170,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(rx + 40, 60); c.lineTo(rx + 210, 60); c.lineTo(rx + 170, 104); c.lineTo(rx, 104); c.fill();
    }
    c.restore();
    c.strokeStyle = 'rgba(255,196,200,.75)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(40, 78); c.bezierCurveTo(200, 70, 480, 68, 652, 92); c.stroke();
    // Glass.
    const glass = new Path2D('M176 62 C216 32 268 16 330 16 L330 62 Z M344 16 C404 18 438 36 474 62 L344 62 Z');
    c.fillStyle = vgrad(c, 14, 64, [[0, '#ffb199'], [0.5, '#6b2a77'], [1, '#170a2c']]); c.fill(glass);
    // Driver.
    c.fillStyle = '#12061f'; c.beginPath(); c.arc(380, 44, 13, 0, TAU); c.fill(); c.fillRect(364, 54, 36, 10);
    // Sill, door, lights.
    c.strokeStyle = 'rgba(30,0,24,.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(338, 64); c.lineTo(334, 132); c.moveTo(478, 66); c.bezierCurveTo(486, 90, 474, 112, 462, 134); c.stroke();
    c.fillStyle = '#fff6d8'; c.beginPath(); c.moveTo(622, 88); c.lineTo(664, 97); c.lineTo(668, 108); c.lineTo(632, 102); c.fill();
    c.fillStyle = '#ff2546'; c.fillRect(8, 88, 34, 9);
    c.restore();
    glow(c, cx + 664, gy - 74 + bob, 130, '255,236,190', 0.9);
    glow(c, cx + 14, gy - 84 + bob, 120, '255,30,70', 0.75);
    // Tail light streaks.
    c.save(); c.globalCompositeOperation = 'lighter';
    const st = c.createLinearGradient(cx - 420, 0, cx + 14, 0); st.addColorStop(0, 'rgba(255,30,80,0)'); st.addColorStop(1, 'rgba(255,40,80,.55)');
    c.fillStyle = st; c.fillRect(cx - 420, gy - 87 + bob, 434, 5); c.restore();
    const spin = p * TAU * 26;
    wheel(c, cx + 152, gy - 40, 48, spin); wheel(c, cx + 542, gy - 40, 48, spin);
    // Streetlights passing, in front.
    for (let i = 0; i < 2; i++) {
      const x = W + 300 - (((p * 4 + i / 2) % 1) * (W + 600));
      c.fillStyle = '#0b0416'; c.fillRect(x, 250, 13, 850); c.fillRect(x - 128, 250, 134, 9);
      c.fillStyle = '#ffe9c0'; c.fillRect(x - 126, 259, 62, 6);
      glow(c, x - 96, 268, 240, '255,200,140', 0.6);
    }
  },
};

// ---------- 2. Sunset Run: chasing a car down an open road ----------
scenes['sunset-run'] = {
  title: 'Sunset Run', interests: ['cars', 'nature'],
  draw(c, p) {
    const hz = 560;
    fillAll(c, vgrad(c, 0, hz, [[0, '#123a63'], [0.4, '#3f6c8c'], [0.72, '#f2a65e'], [1, '#ffd9a0']]));
    glow(c, 960, hz - 30, 900, '255,170,80', 0.7);
    disc(c, 960, hz - 46, 84, '#fff3cf'); glow(c, 960, hz - 46, 260, '255,230,170', 0.8);
    const q = rng(5);
    for (let i = 0; i < 9; i++) {
      const y = 120 + q() * 270, s = 14 + q() * 26, x = ((q() + p * (i % 2 ? 1 : 1)) % 1) * (W + 500) - 250;
      c.save(); c.scale(1, 0.42); cloud(c, x, y / 0.42, s, `rgba(255,214,176,${0.20 + q() * 0.25})`); c.restore();
    }
    hills(c, ridge(8, [[1, 0.7], [2, 0.45], [3, 0.4], [7, 0.13], [13, 0.06]]), hz + 5, 105, W, 0, '#7a5a6e');
    hills(c, ridge(18, [[1, 0.5], [3, 0.5], [5, 0.25], [11, 0.09]]), hz + 14, 58, W, 0, '#4c3a55');
    // Desert floor with moving bands.
    c.fillStyle = vgrad(c, hz, H, [[0, '#c98350'], [0.25, '#9a5638'], [1, '#3a1d22']]); c.fillRect(0, hz, W, H - hz);
    const Z = z => hz + 520 / z, X = (x, z) => 960 + x / z;
    const n = 26, sh = (p * 24) % 1;
    for (let i = n; i > 0; i--) {
      const z0 = (i - sh) * 0.5 + 0.35, z1 = z0 + 0.25; if (z0 <= 0.3) continue;
      c.fillStyle = 'rgba(70,28,28,.10)'; c.fillRect(0, Z(z1), W, Z(z0) - Z(z1));
    }
    // Road.
    poly(c, [[956, hz], [964, hz], [X(900, 0.9), H + 40], [X(-900, 0.9), H + 40]], vgrad(c, hz, H, [[0, '#6b4a50'], [0.3, '#3c2c3a'], [1, '#1c1522']]));
    [[-1, 1], [1, 1]].forEach(([s]) => poly(c, [[960 + s * 3.2, hz], [960 + s * 3.8, hz], [X(s * 860, 0.9), H + 40], [X(s * 826, 0.9), H + 40]], 'rgba(255,236,200,.75)'));
    for (let i = n; i > 0; i--) {
      const z0 = (i - ((p * 24) % 1)) * 0.5 + 0.32, z1 = z0 + 0.2; if (z0 < 0.36) continue;
      poly(c, [[X(-10, z1), Z(z1)], [X(10, z1), Z(z1)], [X(10, z0), Z(z0)], [X(-10, z0), Z(z0)]], 'rgba(255,214,130,.92)');
    }
    // Roadside poles and cacti streaming past.
    const items = 12, r = rng(33);
    const list = [];
    for (let i = 0; i < items; i++) list.push({ side: i % 2 ? 1 : -1, off: 1150 + r() * 900, kind: r() > 0.5, u: i / items });
    list.map(o => ({ ...o, z: 0.42 + ((o.u - p * 2 + 4) % 1) * 6 })).sort((a, b) => b.z - a.z).forEach(o => {
      const x = X(o.side * o.off, o.z), y = Z(o.z), s = 1 / o.z, a = Math.min(1, (6.42 - o.z) * 1.2);
      c.globalAlpha = Math.max(0, a);
      c.strokeStyle = c.fillStyle = '#2b1826'; c.lineCap = 'round';
      if (o.kind) { // cactus
        c.lineWidth = 26 * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 190 * s);
        c.moveTo(x, y - 70 * s); c.lineTo(x - 52 * s, y - 70 * s); c.lineTo(x - 52 * s, y - 130 * s);
        c.moveTo(x, y - 100 * s); c.lineTo(x + 50 * s, y - 100 * s); c.lineTo(x + 50 * s, y - 150 * s); c.lineWidth = 20 * s; c.stroke();
      } else { // utility pole
        c.lineWidth = 11 * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 420 * s); c.moveTo(x - 70 * s, y - 385 * s); c.lineTo(x + 70 * s, y - 385 * s); c.stroke();
      }
      c.globalAlpha = 1;
    });
    // Car from behind.
    const cx = 960 + 185 + 14 * wave(p, 1), gy = 862, b = 1.4 * wave(p, 11);
    const d = rng(71);
    for (let i = 0; i < 40; i++) { // dust from the back wheels, soft and low
      const u = (d() + p * (2 + Math.floor(d() * 2))) % 1, side = d() > 0.5 ? 1 : -1;
      glow(c, cx + side * (150 + u * 150 * d()), gy - 6 + u * 46, 26 + u * 84, '236,180,120', 0.20 * (1 - u) * Math.min(1, u * 5), 'source-over', 1.6);
    }
    c.save(); c.globalAlpha = 0.55; c.fillStyle = '#0c060f'; c.beginPath(); c.ellipse(cx - 12, gy + 2, 232, 17, 0, 0, TAU); c.fill(); c.restore();
    c.save(); c.translate(cx, gy + b);
    c.fillStyle = '#08060c'; c.beginPath(); c.roundRect(-190, -60, 62, 66, 9); c.roundRect(128, -60, 62, 66, 9); c.fill();
    c.fillStyle = vgrad(c, -160, -14, [[0, '#ffd08a'], [0.25, '#2f8f9b'], [0.62, '#12525f'], [1, '#07232c']]);
    c.fill(new Path2D('M-204 -54 C-208 -92 -196 -112 -166 -118 L-126 -122 L-96 -166 C-90 -176 -78 -180 -60 -180 L60 -180 C78 -180 90 -176 96 -166 L126 -122 L166 -118 C196 -112 208 -92 204 -54 L198 -26 C196 -18 188 -14 178 -14 L-178 -14 C-188 -14 -196 -18 -198 -26 Z'));
    c.fillStyle = vgrad(c, -172, -122, [[0, '#ffe3b0'], [0.55, '#c77b56'], [1, '#33222e']]);
    c.fill(new Path2D('M-106 -124 L-82 -162 C-78 -168 -72 -170 -62 -170 L62 -170 C72 -170 78 -168 82 -162 L106 -124 Z'));
    c.fillStyle = 'rgba(20,10,20,.65)'; c.beginPath(); c.arc(-44, -138, 13, 0, TAU); c.fill(); c.fillRect(-62, -128, 36, 6);
    c.fillStyle = '#0a2f39'; c.fillRect(-190, -100, 380, 30);
    c.fillStyle = '#ff3b2f'; c.fillRect(-186, -96, 102, 20); c.fillRect(84, -96, 102, 20);
    c.fillStyle = '#ffd7c4'; c.fillRect(-182, -90, 94, 3); c.fillRect(88, -90, 94, 3);
    c.fillStyle = '#e8e0cf'; c.fillRect(-36, -60, 72, 22); c.fillStyle = '#05161c'; c.fillRect(-196, -34, 392, 14);
    c.fillStyle = 'rgba(255,236,190,.8)'; c.fillRect(-60, -181, 120, 2.6);
    c.restore();
    glow(c, cx - 134, gy - 86 + b, 130, '255,60,40', 0.55); glow(c, cx + 134, gy - 86 + b, 130, '255,60,40', 0.55);
  },
};

// ---------- 3. The Swell: a surfer on a rolling wave ----------
scenes['the-swell'] = {
  title: 'The Swell', interests: ['surfing', 'nature'],
  draw(c, p) {
    fillAll(c, vgrad(c, 0, 640, [[0, '#0d4f7c'], [0.4, '#2f93a8'], [0.75, '#ffc98a'], [1, '#ffe7be']]));
    glow(c, 1420, 470, 900, '255,176,96', 0.42, 'source-over', 1.8); disc(c, 1420, 452, 92, '#fffbe8'); glow(c, 1420, 452, 240, '255,240,190', 0.35);
    const q = rng(6);
    for (let i = 0; i < 7; i++) { const x = ((q() + p) % 1) * (W + 700) - 350, y = 90 + q() * 230, s = 18 + q() * 30; c.save(); c.scale(1, 0.38); cloud(c, x, y / 0.38, s, `rgba(255,255,255,${0.14 + q() * 0.2})`); c.restore(); }
    // Headland with palms.
    c.fillStyle = '#1c5b6b'; c.beginPath(); c.moveTo(0, 520); c.bezierCurveTo(140, 440, 330, 470, 470, 540); c.lineTo(620, 590); c.lineTo(0, 600); c.fill();
    [[120, 474, 70], [180, 462, 92], [262, 470, 64]].forEach(([x, y, h], i) => {
      const sway = 6 * wave(p, 2, i * 0.2); c.strokeStyle = '#174c5a'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 6, y - h * 0.6, x + 14 + sway, y - h); c.stroke();
      for (let k = 0; k < 7; k++) { const a = -Math.PI + (k / 6) * Math.PI; c.lineWidth = 4; c.beginPath(); c.moveTo(x + 14 + sway, y - h); c.quadraticCurveTo(x + 14 + sway + Math.cos(a) * 24, y - h + Math.sin(a) * 20 - 8, x + 14 + sway * 1.5 + Math.cos(a) * 40, y - h + Math.sin(a) * 12 + 14); c.stroke(); }
    });
    // Sea to the horizon, sun glitter.
    c.fillStyle = vgrad(c, 560, 760, [[0, '#7fc3b9'], [0.3, '#2a8f9e'], [1, '#116a80']]); c.fillRect(0, 560, W, 300);
    for (let i = 0; i < 150; i++) {
      const y = 564 + Math.pow(q(), 1.6) * 190, sp = 40 + (y - 560) * 1.9, x = 1420 + (q() + q() - 1) * sp * 1.7, w = 8 + (y - 560) * 0.3 * q();
      c.fillStyle = `rgba(255,246,214,${0.5 * Math.max(0, wave(p, 2 + Math.floor(q() * 3), q()))})`; c.fillRect(x - w, y, w * 2, 2);
    }
    // Rolling wave layers. Each travels a whole number of tiles.
    const layer = (seed, base, amp, tile, k, top, bottom, foam) => {
      const f = ridge(seed, [[1, 0.62], [2, 0.28], [3, 0.14]]), sh = k * p * tile, bobY = 10 * wave(p, 1, seed * 0.13);
      const Y = x => base + bobY - amp * f((x + sh) / tile);
      c.fillStyle = vgrad(c, base - amp, base + 260, [[0, top], [1, bottom]]);
      c.beginPath(); c.moveTo(-5, H); for (let x = -5; x < W + 8; x += 5) c.lineTo(x, Y(x)); c.lineTo(W + 8, H); c.fill();
      if (foam) {
        c.strokeStyle = `rgba(255,255,255,${foam})`; c.lineWidth = 3.2; c.beginPath();
        for (let x = -5; x < W + 8; x += 5) { x < 0 ? c.moveTo(x, Y(x) + 1) : c.lineTo(x, Y(x) + 1); } c.stroke();
        const r2 = rng(seed * 7 + 1);
        for (let i = 0; i < 120; i++) {
          const u = r2() * tile * 2, x = ((u - sh) % (tile * 2) + tile * 2) % (tile * 2); if (x > W + 60) continue;
          const dy = r2() * 120, w = 14 + r2() * 70, slope = (Y(x + 4) - Y(x - 4)) / 8;
          c.save(); c.translate(x, Y(x) + 8 + dy); c.rotate(Math.atan(slope) * 0.9);
          c.fillStyle = `rgba(255,255,255,${foam * 0.34 * (1 - dy / 130)})`; c.beginPath(); c.ellipse(0, 0, w, 2.1, 0, 0, TAU); c.fill(); c.restore();
        }
      }
      return Y;
    };
    layer(4, 720, 26, 960, 1, '#2b9aa6', '#0c5b74', 0.35);
    const Y = layer(12, 830, 84, 1920, 1, '#35b8b4', '#07495f', 0.75);
    // Surfer rides the main wave near its face.
    const sx = 760 + 60 * wave(p, 1, 0.1), sl = Math.atan((Y(sx + 30) - Y(sx - 30)) / 60);
    c.save(); c.translate(sx, Y(sx) + 6); c.rotate(sl * 0.85 - 0.05);
    c.fillStyle = '#fff4dc'; c.beginPath(); c.moveTo(-112, 2); c.quadraticCurveTo(-20, 16, 96, 2); c.quadraticCurveTo(122, -4, 134, -18); c.quadraticCurveTo(60, -6, -112, -4); c.fill();
    c.fillStyle = '#ff6a4d'; c.beginPath(); c.moveTo(-60, 5); c.quadraticCurveTo(0, 11, 60, 4); c.lineTo(60, 0); c.quadraticCurveTo(0, 5, -60, 0); c.fill();
    const lean = 4 * wave(p, 2);
    c.strokeStyle = c.fillStyle = '#0b2a3a'; c.lineCap = c.lineJoin = 'round';
    c.lineWidth = 15; c.beginPath(); c.moveTo(-44, -6); c.lineTo(-34, -40); c.lineTo(-4, -56 + lean * 0.4); c.lineTo(24, -36); c.lineTo(36, -6); c.stroke();
    c.strokeStyle = '#ff6a4d'; c.lineWidth = 19; c.beginPath(); c.moveTo(-26, -45); c.lineTo(-4, -56 + lean * 0.4); c.lineTo(14, -44); c.stroke(); c.strokeStyle = '#0b2a3a';
    c.lineWidth = 23; c.beginPath(); c.moveTo(-2, -66 + lean * 0.4); c.lineTo(16 + lean, -100); c.stroke();
    c.lineWidth = 9; c.beginPath(); c.moveTo(-54, -92 - lean * 2); c.lineTo(-20, -88); c.lineTo(16 + lean, -98); c.lineTo(50, -84); c.lineTo(78, -98 + lean * 2); c.stroke();
    c.beginPath(); c.arc(24 + lean, -122, 13, 0, TAU); c.fill();
    c.restore();
    // Spray off the tail.
    const s = rng(50);
    for (let i = 0; i < 80; i++) {
      const u = (s() + p * (3 + Math.floor(s() * 3))) % 1, a = s(), x = sx - 96 - u * (110 + a * 170), y = Y(sx - 96) - Math.sin(u * Math.PI) * (30 + a * 88) + u * 26;
      c.fillStyle = `rgba(255,255,255,${0.75 * (1 - u)})`; c.beginPath(); c.arc(x, y, 1.6 + 4.4 * s() * (1 - u * 0.5), 0, TAU); c.fill();
    }
    layer(23, 965, 44, 1920, 2, '#1c8fa0', '#04364a', 0.5);
    layer(31, 1062, 30, 960, 3, '#0d6a80', '#02202f', 0.3);
  },
};

// ---------- 4. Floodlights: a football night ----------
scenes['floodlights'] = {
  title: 'Floodlights', interests: ['football'],
  draw(c, p) {
    fillAll(c, vgrad(c, 0, 620, [[0, '#030814'], [0.6, '#0b1f3d'], [1, '#17406a']]));
    stars(c, p, 77, 120, 260, { size: 1.1 });
    // Stand: tiers with a twinkling crowd.
    const tiers = [[430, 520, '#0a1830'], [520, 610, '#0c1d38'], [610, 700, '#0e2241']];
    c.fillStyle = '#060f1f'; c.beginPath(); c.moveTo(0, 330); c.quadraticCurveTo(960, 410, W, 330); c.lineTo(W, 720); c.lineTo(0, 720); c.fill();
    c.strokeStyle = 'rgba(150,200,255,.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 330); c.quadraticCurveTo(960, 410, W, 330); c.stroke();
    const q = rng(41), cols = ['#e7ecf7', '#d43b4b', '#3467c9', '#f2c14a', '#8fa2c4', '#c7d0e2'];
    for (let row = 0; row < 17; row++) for (let i = 0; i < 230; i++) {
      const u = i / 229, curve = 1 - Math.pow(u * 2 - 1, 2), y = 372 + row * 19.5 + curve * (58 - row * 2.6) + (q() - 0.5) * 4;
      const x = u * W + (q() - 0.5) * 6, col = cols[Math.floor(q() * cols.length)], ph = q(), skip = q();
      if (skip < 0.14 || y > 712) continue;
      const jump = 2.4 * Math.max(0, Math.sin(TAU * (p * 2 - u * 1 + 0.2)) ** 7) * 5; // a Mexican wave
      c.globalAlpha = 0.20 + 0.32 * (row / 17) + 0.10 * wave(p, 3, ph) + jump * 0.03;
      c.fillStyle = col; c.beginPath(); c.arc(x, y - jump, 3.5, 0, TAU); c.fill();
      c.fillRect(x - 4, y + 3 - jump, 8, 8);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 46; i++) { // camera flashes
      const x = q() * W, y = 400 + q() * 280, on = Math.max(0, wave(p, 1 + Math.floor(q() * 3), q())) ** 60;
      if (on > 0.02) { glow(c, x, y, 40, '255,255,255', on); disc(c, x, y, 2.4, `rgba(255,255,255,${on})`); }
    }
    // Advertising boards.
    c.fillStyle = '#071427'; c.fillRect(0, 700, W, 34);
    for (let i = 0; i < 9; i++) { const x = ((i / 9 + p) % 1) * (W + 240) - 240; const g = c.createLinearGradient(x, 0, x + 200, 0); g.addColorStop(0, 'rgba(60,200,255,0)'); g.addColorStop(0.5, 'rgba(60,220,255,.75)'); g.addColorStop(1, 'rgba(60,200,255,0)'); c.fillStyle = g; c.fillRect(x, 706, 200, 22); }
    // Pitch in perspective, mown stripes.
    const top = 734, vx = 960, P = (x, z) => [vx + x / z, top - 60 + 406 / z];
    for (let i = 0; i < 14; i++) {
      const y0 = top + Math.pow(i / 14, 1.55) * (H - top), y1 = top + Math.pow((i + 1) / 14, 1.55) * (H - top) + 1;
      c.fillStyle = i % 2 ? '#1c7a3c' : '#17683a'; c.fillRect(0, y0, W, y1 - y0);
    }
    c.fillStyle = vgrad(c, top, H, [[0, 'rgba(190,255,200,.16)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,20,10,.62)']]); c.fillRect(0, top, W, H - top);
    // Penalty area + goal.
    c.strokeStyle = 'rgba(240,255,244,.82)'; c.lineWidth = 5; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, 752); c.lineTo(W, 752); c.stroke();
    c.beginPath(); c.moveTo(560, 752); c.lineTo(420, 872); c.lineTo(1500, 872); c.lineTo(1360, 752); c.stroke();
    c.lineWidth = 4; c.beginPath(); c.moveTo(740, 752); c.lineTo(690, 792); c.lineTo(1230, 792); c.lineTo(1180, 752); c.stroke();
    c.lineWidth = 6; c.beginPath(); c.ellipse(960, 872, 190, 44, 0, 0, Math.PI); c.stroke();
    c.strokeStyle = 'rgba(230,240,255,.20)'; c.lineWidth = 1.4;
    for (let i = 0; i <= 20; i++) { const x = 790 + i * 17; c.beginPath(); c.moveTo(x, 602); c.lineTo(790 + (x - 790) * 0.9 + 17, 742); c.stroke(); }
    for (let i = 0; i <= 9; i++) { c.beginPath(); c.moveTo(790, 602 + i * 16); c.lineTo(1130, 602 + i * 16); c.stroke(); }
    c.strokeStyle = '#f7fbff'; c.lineWidth = 8; c.lineCap = 'square'; c.beginPath(); c.moveTo(790, 752); c.lineTo(790, 602); c.lineTo(1130, 602); c.lineTo(1130, 752); c.stroke();
    // Floodlight pylons and beams.
    [[190, 1], [1730, -1]].forEach(([x, s], k) => {
      c.strokeStyle = '#0a1526'; c.lineWidth = 12; c.beginPath(); c.moveTo(x, 420); c.lineTo(x, 150); c.stroke();
      c.save(); c.translate(x, 132); c.rotate(s * 0.10);
      c.fillStyle = '#0a1526'; c.fillRect(-108, -58, 216, 104);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) disc(c, -88 + i * 35, -38 + r * 32, 11, '#fbfdff'); c.restore();
      const a = 0.62 + 0.04 * wave(p, 2, k * 0.5);
      glow(c, x, 128, 430, '190,220,255', a); glow(c, x, 128, 170, '255,255,255', 0.9);
      c.save(); c.globalCompositeOperation = 'lighter';
      const g = c.createLinearGradient(x, 130, 960, 900); g.addColorStop(0, 'rgba(170,210,255,.26)'); g.addColorStop(1, 'rgba(170,210,255,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(x - 90, 130); c.lineTo(x + 90, 130); c.lineTo(960 + s * 760, H); c.lineTo(960 - s * 240, H); c.fill(); c.restore();
    });
    // Drifting mist.
    for (let i = 0; i < 12; i++) { const x = ((q() + p) % 1) * (W + 900) - 450; glow(c, x, 620 + q() * 260, 330, '150,200,240', 0.05); }
    // The ball, keeping itself up.
    const hop = Math.abs(Math.sin(Math.PI * p * 6)), by = 962 - hop * 205, br = 52;
    c.save(); c.globalAlpha = 0.55 - hop * 0.32; c.fillStyle = '#04150b'; c.beginPath(); c.ellipse(960, 1018, 62 - hop * 20, 12 - hop * 4, 0, 0, TAU); c.fill(); c.restore();
    c.save(); c.translate(960, by); c.beginPath(); c.arc(0, 0, br, 0, TAU); c.clip();
    c.fillStyle = '#f7f9fc'; c.fillRect(-br, -br, br * 2, br * 2);
    const rot = p * TAU * 2;
    const patch = (ax, ay) => { // point on a sphere, rolled about X
      const y1 = Math.cos(ay) * Math.sin(ax), z1 = Math.cos(ay) * Math.cos(ax), x1 = Math.sin(ay);
      return [x1, y1, z1];
    };
    for (let i = 0; i < 12; i++) {
      const lat = i === 0 ? Math.PI / 2 : i === 11 ? -Math.PI / 2 : (i <= 5 ? 0.464 : -0.464), lon = (i <= 5 ? i : i + 0.5) * TAU / 5;
      let v = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
      const cs = Math.cos(rot), sn = Math.sin(rot); v = [v[0], v[1] * cs - v[2] * sn, v[1] * sn + v[2] * cs];
      const tl = 0.45; v = [v[0] * Math.cos(tl) - v[1] * Math.sin(tl), v[0] * Math.sin(tl) + v[1] * Math.cos(tl), v[2]];
      if (v[2] < -0.1) continue;
      const ang = Math.atan2(v[1], v[0]), rr = Math.hypot(v[0], v[1]);
      c.save(); c.translate(v[0] * br, v[1] * br); c.rotate(ang); c.scale(Math.max(0.12, v[2]), 1);
      c.strokeStyle = '#aab3c4'; c.lineWidth = 2.2; for (let k = 0; k < 5; k++) { const t = k / 5 * TAU + 0.3; c.beginPath(); c.moveTo(Math.cos(t) * 17, Math.sin(t) * 17); c.lineTo(Math.cos(t) * 34, Math.sin(t) * 34); c.stroke(); }
      c.fillStyle = '#141b2b'; c.beginPath(); for (let k = 0; k < 5; k++) { const t = k / 5 * TAU + 0.3; c.lineTo(Math.cos(t) * 18, Math.sin(t) * 18); } c.fill(); c.restore();
    }
    const sh = c.createRadialGradient(-16, -20, 6, 0, 0, br * 1.05); sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(0.55, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(6,20,40,.55)');
    c.fillStyle = sh; c.fillRect(-br, -br, br * 2, br * 2); c.restore();
  },
};

// ---------- 5. Night Rider: a motorbike in neon rain ----------
scenes['night-rider'] = {
  title: 'Night Rider', interests: ['motorbikes', 'cities'],
  draw(c, p) {
    fillAll(c, vgrad(c, 0, 800, [[0, '#04101c'], [0.55, '#0a2c3c'], [1, '#12606a']]));
    glow(c, 1500, 640, 900, '40,220,210', 0.28); glow(c, 380, 640, 800, '255,60,140', 0.24);
    skyline(c, 51, { tile: 1920, shift: 0, base: 800, minH: 260, maxH: 620, minW: 90, maxW: 210, style: '#0a2432', lit: ['rgba(120,230,230,A)', 'rgba(255,220,160,A)'], litA: 0.32, p, gap: 14 });
    skyline(c, 63, { tile: 1920, shift: p * 1920, base: 812, minH: 120, maxH: 440, minW: 110, maxW: 240, style: '#061722', lit: ['rgba(110,240,230,A)', 'rgba(255,200,120,A)', 'rgba(255,90,160,A)'], litA: 0.6, p, gap: 20 });
    // Neon signs on the nearer row, moving with it.
    const q = rng(88), neon = ['255,70,150', '60,240,225', '255,190,70', '150,120,255'];
    for (let i = 0; i < 9; i++) {
      const x = (((i / 9 - p + 2) % 1) * 1.25 - 0.12) * W, y = 400 + q() * 230, col = neon[i % 4], v = q() > 0.5, w = v ? 30 : 120 + q() * 60, h = v ? 130 + q() * 60 : 34;
      const a = 0.85 + 0.15 * wave(p, 6, q());
      glow(c, x + w / 2, y + h / 2, 210, col, 0.35 * a);
      c.strokeStyle = `rgba(${col},${a})`; c.lineWidth = 4.5; c.strokeRect(x, y, w, h);
      c.fillStyle = `rgba(${col},${0.75 * a})`;
      const n = 4; for (let k = 0; k < n; k++) v ? c.fillRect(x + 8, y + 12 + k * (h - 16) / n, w - 16, (h - 16) / n - 12) : c.fillRect(x + 12 + k * (w - 16) / n, y + 9, (w - 16) / n - 10, h - 18);
    }
    // Wet road with reflections.
    c.fillStyle = vgrad(c, 806, H, [[0, '#0b2d38'], [0.3, '#071a24'], [1, '#02070c']]); c.fillRect(0, 808, W, H);
    for (let i = 0; i < 9; i++) {
      const x = (((i / 9 - p + 2) % 1) * 1.25 - 0.12) * W + 40, col = neon[i % 4];
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 24; k++) { const y = 816 + k * 9.5; c.fillStyle = `rgba(${col},${0.15 * (1 - k / 24)})`; c.fillRect(x - 24 + 7 * wave(p, 4, k * 0.17), y, 74, 5); } c.restore();
    }
    for (let x = -((p * 18 * 320) % 320); x < W + 200; x += 320) poly(c, [[x, 1016], [x + 150, 1016], [x + 142, 1025], [x - 12, 1025]], 'rgba(190,250,250,.6)');
    // Bike + rider.
    const gy = 968, cx = 900 + 34 * wave(p, 1), b = 1.5 * wave(p, 10) + 0.8 * wave(p, 17, .2);
    c.save(); c.globalAlpha = 0.65; c.fillStyle = '#01050a'; c.beginPath(); c.ellipse(cx, gy + 4, 250, 13, 0, 0, TAU); c.fill(); c.restore();
    c.save(); c.globalCompositeOperation = 'lighter';
    const beam = c.createLinearGradient(cx + 200, 0, cx + 880, 0); beam.addColorStop(0, 'rgba(210,255,250,.55)'); beam.addColorStop(1, 'rgba(210,255,250,0)');
    c.fillStyle = beam; c.beginPath(); c.moveTo(cx + 200, gy - 196 + b); c.lineTo(cx + 900, gy - 280); c.lineTo(cx + 900, gy + 60); c.lineTo(cx + 200, gy - 172 + b); c.fill(); c.restore();
    const spin = p * TAU * 24;
    wheel(c, cx - 170, gy - 72, 72, spin, { rim: '#ff4a96', spokes: 6 }); wheel(c, cx + 196, gy - 72, 72, spin, { rim: '#3ef0e0', spokes: 6 });
    c.save(); c.translate(cx, gy + b); c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = '#223240'; c.lineWidth = 15; c.beginPath(); c.moveTo(196, -72); c.lineTo(146, -206); c.stroke();
    c.lineWidth = 17; c.beginPath(); c.moveTo(-170, -72); c.lineTo(-20, -92); c.stroke();
    c.fillStyle = '#101a24'; c.beginPath(); c.moveTo(-60, -58); c.lineTo(70, -58); c.lineTo(100, -140); c.lineTo(-70, -140); c.fill();
    c.fillStyle = '#2b3a49'; c.beginPath(); c.arc(10, -88, 27, 0, TAU); c.fill(); c.strokeStyle = '#5c7388'; c.lineWidth = 4; c.stroke();
    c.strokeStyle = '#8fa3b5'; c.lineWidth = 11; c.beginPath(); c.moveTo(40, -52); c.lineTo(-120, -52); c.lineTo(-214, -84); c.stroke();
    c.fillStyle = vgrad(c, -236, -110, [[0, '#ff5fa5'], [0.6, '#c01864'], [1, '#4d0630']]);
    c.fill(new Path2D('M-238 -190 L-120 -160 L-28 -156 C0 -200 60 -214 116 -204 C150 -222 188 -214 214 -190 C206 -172 176 -160 156 -156 L120 -104 L44 -122 L-60 -130 L-128 -142 Z'));
    c.strokeStyle = 'rgba(255,214,232,.8)'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-224, -186); c.lineTo(-118, -158); c.moveTo(-10, -172); c.bezierCurveTo(24, -200, 70, -206, 116, -200); c.stroke();
    c.fillStyle = 'rgba(150,250,245,.45)'; c.beginPath(); c.moveTo(132, -210); c.quadraticCurveTo(168, -250, 176, -214); c.fill();
    c.fillStyle = '#eafffd'; c.beginPath(); c.moveTo(190, -202); c.lineTo(215, -188); c.lineTo(192, -176); c.fill();
    c.fillStyle = '#ff2b4e'; c.fillRect(-244, -194, 26, 8);
    // Rider, tucked.
    c.strokeStyle = c.fillStyle = '#0c141d';
    c.lineWidth = 34; c.beginPath(); c.moveTo(-74, -178); c.lineTo(20, -262); c.stroke();
    c.lineWidth = 28; c.beginPath(); c.moveTo(-70, -174); c.lineTo(30, -150); c.lineTo(-24, -82); c.stroke();
    c.lineWidth = 18; c.beginPath(); c.moveTo(14, -258); c.lineTo(66, -206); c.lineTo(134, -216); c.stroke();
    c.beginPath(); c.arc(56, -292, 32, 0, TAU); c.fill();
    c.fillStyle = '#ff5fa5'; c.beginPath(); c.arc(56, -292, 32, -2.7, -0.75); c.lineTo(56, -300); c.fill();
    c.fillStyle = '#56f5ea'; c.beginPath(); c.moveTo(60, -304); c.lineTo(88, -302); c.quadraticCurveTo(90, -290, 82, -282); c.lineTo(62, -286); c.fill();
    c.strokeStyle = 'rgba(86,245,234,.65)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-84, -196); c.lineTo(2, -276); c.stroke();
    c.restore();
    glow(c, cx + 206, gy - 188 + b, 160, '200,255,250', 0.9); glow(c, cx - 232, gy - 190 + b, 120, '255,40,80', 0.8);
    c.save(); c.globalCompositeOperation = 'lighter'; const st = c.createLinearGradient(cx - 760, 0, cx - 232, 0); st.addColorStop(0, 'rgba(255,40,100,0)'); st.addColorStop(1, 'rgba(255,50,100,.6)'); c.fillStyle = st; c.fillRect(cx - 760, gy - 193 + b, 528, 5); c.restore();
    // Rain.
    const r = rng(99); c.lineCap = 'butt';
    for (let i = 0; i < 260; i++) {
      const depth = r(), k = 5 + Math.floor(depth * 5), u = (r() + p * k) % 1, x0 = r() * (W + 500), y = u * (H + 160) - 80, x = x0 - u * 300, len = 26 + depth * 46;
      c.strokeStyle = `rgba(190,245,250,${0.08 + depth * 0.2})`; c.lineWidth = 1 + depth * 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x - len * 0.28, y + len); c.stroke();
    }
  },
};

// ---------- 6. Rooftop Watch: a caped hero over the city ----------
scenes['rooftop-watch'] = {
  title: 'Rooftop Watch', interests: ['superheroes', 'cities'],
  draw(c, p) {
    fillAll(c, vgrad(c, 0, 900, [[0, '#070b1e'], [0.5, '#16234f'], [0.82, '#4a3f7d'], [1, '#a05a7d']]));
    stars(c, p, 3, 200, 520);
    const mx = 1290, my = 360; glow(c, mx, my, 700, '180,200,255', 0.5); disc(c, mx, my, 208, '#eef2ff');
    [[-70, -60, 34], [40, 30, 52], [90, -90, 22], [-40, 90, 28], [-120, 30, 18]].forEach(([x, y, r]) => disc(c, mx + x, my + y, r, 'rgba(190,202,232,.55)'));
    const q = rng(15);
    for (let i = 0; i < 9; i++) { const u = (q() + p) % 1, x = u * (W + 1000) - 500, y = 180 + q() * 380; c.save(); c.scale(1, 0.3); cloud(c, x, y / 0.3, 34 + q() * 40, `rgba(${i % 2 ? '120,130,190' : '60,74,130'},${0.18 + q() * 0.2})`); c.restore(); }
    // Search beams.
    [[420, 0], [1660, 0.5]].forEach(([x, ph]) => {
      const a = -Math.PI / 2 + 0.36 * wave(p, 1, ph); c.save(); c.globalCompositeOperation = 'lighter'; c.translate(x, 860); c.rotate(a);
      const g = c.createLinearGradient(0, 0, 900, 0); g.addColorStop(0, 'rgba(200,215,255,.34)'); g.addColorStop(1, 'rgba(200,215,255,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, -8); c.lineTo(900, -84); c.lineTo(900, 84); c.lineTo(0, 8); c.fill(); c.restore();
    });
    skyline(c, 7, { tile: 1920, shift: 0, base: 1080, minH: 330, maxH: 640, minW: 60, maxW: 140, style: '#1b2450', lit: ['rgba(255,220,160,A)', 'rgba(170,200,255,A)'], litA: 0.42, p, gap: 5 });
    c.fillStyle = vgrad(c, 560, 1080, [[0, 'rgba(120,90,150,0)'], [1, 'rgba(150,90,140,.45)']]); c.fillRect(0, 560, W, 520);
    skyline(c, 29, { tile: 1920, shift: 0, base: 1080, minH: 150, maxH: 420, minW: 90, maxW: 190, style: '#0d1433', lit: ['rgba(255,214,140,A)', 'rgba(255,240,210,A)'], litA: 0.85, p, gap: 10 });
    // Moving traffic glints between towers.
    for (let i = 0; i < 26; i++) { const d = i % 2 ? 1 : -1, u = ((q() + d * p * 2) % 1 + 1) % 1; disc(c, u * W, 1046 + (i % 2) * 14 + q() * 8, 2.4, d > 0 ? 'rgba(255,90,90,.9)' : 'rgba(255,245,210,.9)'); }
    // Rooftop.
    poly(c, [[0, 806], [660, 806], [660, H], [0, H]], '#060918'); c.fillStyle = '#0c1230'; c.fillRect(0, 788, 690, 22);
    c.fillStyle = 'rgba(150,170,240,.5)'; c.fillRect(0, 787, 690, 2.4);
    c.fillStyle = '#060918'; c.fillRect(70, 640, 150, 150); poly(c, [[60, 640], [230, 640], [145, 580]], '#060918'); c.fillRect(300, 730, 90, 60);
    c.fillRect(420, 560, 5, 230); disc(c, 422, 556, 5, `rgba(255,70,80,${0.35 + 0.65 * Math.max(0, wave(p, 4))})`); glow(c, 422, 556, 60, '255,60,70', 0.7 * Math.max(0, wave(p, 4)));
    // Hero.
    const hx = 588, hy = 788, br = 2 * wave(p, 3);
    c.save(); c.translate(hx, hy); c.lineCap = c.lineJoin = 'round';
    // Cape: a cloth strip with travelling waves, streaming left.
    const cape = (off, col, edge) => {
      const topPts = [], botPts = [];
      for (let i = 0; i <= 22; i++) {
        const k = i / 22, amp = 34 * k;
        const wv = amp * Math.sin(TAU * (p * 3 - k * 1.15 + off)) + amp * 0.35 * Math.sin(TAU * (p * 5 - k * 2.3 + off));
        topPts.push([-12 - k * 300, -224 - br + k * 36 + wv * 0.8]);
        botPts.push([-26 - k * 250, -150 + k * 158 + wv]);
      }
      c.fillStyle = col; c.beginPath(); topPts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); botPts.reverse().forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fill();
      if (edge) { c.strokeStyle = edge; c.lineWidth = 3; c.beginPath(); topPts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
    };
    cape(0.14, '#5c1026'); cape(0, '#b3203f', 'rgba(255,170,170,.7)');
    c.strokeStyle = c.fillStyle = '#080c20';
    c.lineWidth = 29; c.beginPath(); c.moveTo(-9, -122); c.lineTo(-20, -62); c.lineTo(-28, -12); c.moveTo(9, -122); c.lineTo(20, -62); c.lineTo(28, -12); c.stroke();
    c.beginPath(); c.ellipse(-24, -4, 26, 9, 0, 0, TAU); c.ellipse(34, -4, 26, 9, 0, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-42, -218 - br); c.quadraticCurveTo(0, -238 - br, 42, -218 - br); c.lineTo(26, -108); c.lineTo(-26, -108); c.fill();
    c.lineWidth = 22; c.beginPath(); c.moveTo(-36, -206 - br); c.lineTo(-58, -158); c.lineTo(-26, -122); c.moveTo(36, -206 - br); c.lineTo(60, -160); c.lineTo(28, -122); c.stroke();
    c.beginPath(); c.arc(0, -256 - br, 25, 0, TAU); c.fill(); c.fillRect(-9, -240 - br, 18, 20);
    c.strokeStyle = 'rgba(200,215,255,.85)'; c.lineWidth = 3; // moon rim light
    c.beginPath(); c.arc(0, -256 - br, 25, -1.1, 0.9); c.moveTo(40, -216 - br); c.lineTo(61, -160); c.moveTo(37, -64); c.lineTo(44, -14); c.stroke();
    c.restore();
    for (let i = 0; i < 5; i++) { // birds
      const u = (i * 0.013 + p) % 1, x = -120 + u * (W + 300), y = 250 + i * 16 + 26 * Math.sin(u * 9 + i), f = 9 * wave(p, 16, i * 0.21);
      c.strokeStyle = 'rgba(20,26,60,.9)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 15 - i % 2 * 5, y - f); c.quadraticCurveTo(x - 5, y - 4, x, y); c.quadraticCurveTo(x + 5, y - 4, x + 15, y - f); c.stroke();
    }
  },
};

// ---------- 7. Grand Voyage: a sailing ship at golden hour ----------
scenes['grand-voyage'] = {
  title: 'Grand Voyage', interests: ['onePiece', 'nature'],
  draw(c, p) {
    fillAll(c, vgrad(c, 0, 700, [[0, '#1d6fb8'], [0.45, '#5fb4dc'], [0.8, '#ffe1a6'], [1, '#ffc27a']]));
    glow(c, 520, 600, 950, '255,190,104', 0.55, 'source-over', 1.8); disc(c, 520, 560, 88, '#fffdf0'); glow(c, 520, 560, 240, '255,244,200', 0.35);
    const q = rng(12);
    // Towering cumulus.
    const puff = (x, y, s, seed) => {
      const r = rng(seed), g = vgrad(c, y - s * 4.4, y + s, [[0, 'rgba(255,255,255,.96)'], [0.55, 'rgba(255,240,216,.85)'], [1, 'rgba(255,214,160,0)']]);
      c.fillStyle = g; c.beginPath();
      for (let i = 0; i < 20; i++) { const k = i / 19 * 2 - 1, dx = k * 4.2 * s, top = (1 - k * k) * 3.2 * s; for (let h = 0; h <= top; h += s * 0.8) { const rr = s * (0.62 + r() * 0.5), X = x + dx + (r() - 0.5) * s * 0.7, Y = y - h; c.moveTo(X + rr, Y); c.arc(X, Y, rr, 0, TAU); } }
      c.fill();
    };
    [[0.10, 640, 40, 1], [0.38, 650, 58, 2], [0.66, 640, 46, 3], [0.88, 655, 34, 4]].forEach(([u, y, s, k]) => puff(((u + p) % 1) * (W + 800) - 400, y, s, k * 31));
    c.fillStyle = vgrad(c, 380, 690, [[0, 'rgba(255,225,170,0)'], [1, 'rgba(255,205,140,.75)']]); c.fillRect(0, 380, W, 310);
    // Island.
    poly(c, [[1530, 690], [1580, 600], [1620, 560], [1650, 470], [1690, 450], [1720, 540], [1780, 585], [1850, 640], [1900, 690]], '#5a93a8');
    poly(c, [[1450, 692], [1540, 650], [1640, 632], [1760, 655], [1920, 640], [1920, 692]], '#3d7a8c');
    c.fillStyle = vgrad(c, 688, H, [[0, '#ffd694'], [0.06, '#5fbfc4'], [0.3, '#1f8fb0'], [1, '#07395c']]); c.fillRect(0, 688, W, H);
    for (let i = 0; i < 170; i++) { const y = 692 + Math.pow(q(), 1.7) * 200, x = 520 + (q() + q() - 1) * (60 + (y - 690) * 2.2), w = 6 + (y - 690) * 0.26 * q(); c.fillStyle = `rgba(255,248,214,${0.65 * Math.max(0, wave(p, 2 + Math.floor(q() * 3), q()))})`; c.fillRect(x - w, y, w * 2, 2.1); }
    const sea = (seed, base, amp, tile, k, top, bot, foam) => { const f = ridge(seed, [[1, 0.6], [2, 0.3], [4, 0.1]]), sh = k * p * tile, Y = x => base - amp * f((x + sh) / tile); c.fillStyle = vgrad(c, base - amp, base + 230, [[0, top], [1, bot]]); c.beginPath(); c.moveTo(-5, H); for (let x = -5; x < W + 8; x += 5) c.lineTo(x, Y(x)); c.lineTo(W + 8, H); c.fill(); c.strokeStyle = `rgba(255,255,255,${foam})`; c.lineWidth = 2.6; c.beginPath(); for (let x = 0; x < W + 8; x += 5) x ? c.lineTo(x, Y(x)) : c.moveTo(x, Y(x)); c.stroke(); return Y; };
    sea(2, 780, 12, 640, 1, '#3aa9bd', '#1a7a9e', 0.25);
    // Ship.
    const pitch = 0.035 * wave(p, 2), heave = 9 * wave(p, 2, 0.18), sx = 1010 + 40 * wave(p, 1);
    c.save(); c.translate(sx, 872 + heave); c.rotate(pitch); c.scale(1.12, 1.12);
    const mast = (x, h) => { c.fillStyle = '#5b3a24'; c.fillRect(x - 5, -h, 10, h - 60); };
    mast(-130, 420); mast(30, 520); mast(180, 380);
    const puffy = 0.88 + 0.12 * wave(p, 2, 0.4);
    const sail = (x, y, w, h, stripe) => {
      const bulge = 46 * puffy, path = new Path2D(`M${x - w / 2} ${y} Q${x} ${y + 9} ${x + w / 2} ${y} Q${x + w / 2 + bulge} ${y + h * 0.55} ${x + w * 0.6} ${y + h} Q${x + 6} ${y + h - 17} ${x - w * 0.52} ${y + h} Q${x - w / 2 + bulge * 0.75} ${y + h * 0.5} ${x - w / 2} ${y} Z`);
      c.save(); c.clip(path); const g = c.createLinearGradient(x - w / 2, 0, x + w / 2 + bulge, 0); g.addColorStop(0, '#fff1cf'); g.addColorStop(0.6, '#fffaf0'); g.addColorStop(1, '#e2c9a0'); c.fillStyle = g; c.fillRect(x - w, y - 10, w * 2.4, h + 30);
      if (stripe) { c.fillStyle = 'rgba(214,66,54,.9)'; for (let i = 0; i < 3; i++) { const sx0 = x - w / 2 + (i + 0.5) * w / 3; c.beginPath(); c.moveTo(sx0 - w * 0.075, y); c.quadraticCurveTo(sx0 - w * 0.075 + bulge, y + h * 0.5, sx0 - w * 0.08, y + h); c.lineTo(sx0 + w * 0.09, y + h); c.quadraticCurveTo(sx0 + w * 0.09 + bulge, y + h * 0.5, sx0 + w * 0.075, y); c.fill(); } }
      c.restore(); c.fillStyle = '#4a2f1e'; c.fillRect(x - w / 2 - 10, y - 5, w + 20, 7);
    };
    sail(-130, -392, 100, 88); sail(-130, -290, 140, 126);
    sail(30, -490, 130, 104); sail(30, -372, 190, 178, true);
    sail(180, -350, 96, 80); sail(180, -258, 132, 112);
    c.fillStyle = '#fff3d6'; c.beginPath(); c.moveTo(200, -330); c.quadraticCurveTo(300, -210, 372, -128); c.quadraticCurveTo(270, -150, 206, -132); c.fill();
    c.strokeStyle = 'rgba(70,44,28,.8)'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(180, -376); c.lineTo(394, -122); c.moveTo(30, -516); c.lineTo(180, -376); c.moveTo(30, -516); c.lineTo(-130, -414); c.moveTo(-130, -414); c.lineTo(-262, -110); c.stroke();
    c.fillStyle = '#7a4a2b'; c.beginPath(); c.moveTo(232, -78); c.lineTo(400, -128); c.lineTo(402, -120); c.lineTo(240, -58); c.fill();
    c.fillStyle = vgrad(c, -110, 40, [[0, '#a9683a'], [0.45, '#7c4526'], [1, '#3d1f14']]);
    c.fill(new Path2D('M-280 -112 L-176 -112 L-168 -78 L176 -78 L190 -96 L268 -100 C254 -40 224 20 190 44 L-206 44 C-250 16 -276 -40 -280 -112 Z'));
    c.fillStyle = '#f3c65f'; c.fillRect(-278, -112, 104, 6); c.fillRect(-170, -78, 346, 5); c.fillRect(190, -99, 78, 5);
    c.strokeStyle = 'rgba(40,18,10,.45)'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-262 + i * 12, -58 + i * 22); c.lineTo(240 - i * 14, -58 + i * 22); c.stroke(); }
    for (let i = 0; i < 6; i++) { c.fillStyle = '#2a140c'; c.fillRect(-140 + i * 50, -46, 20, 17); }
    [[-256, -96], [-230, -96], [-204, -96]].forEach(([x, y]) => { c.fillStyle = '#ffe28c'; c.fillRect(x, y, 14, 18); });
    // Pennant (plain).
    c.fillStyle = '#d6402f'; c.beginPath(); c.moveTo(30, -560); for (let i = 0; i <= 14; i++) { const k = i / 14; c.lineTo(30 + k * 96, -556 + k * 6 + 9 * k * Math.sin(TAU * (p * 6 - k * 1.2))); } for (let i = 14; i >= 0; i--) { const k = i / 14; c.lineTo(30 + k * 96, -530 - k * 14 + 9 * k * Math.sin(TAU * (p * 6 - k * 1.2))); } c.fill();
    c.fillStyle = '#5b3a24'; c.fillRect(27, -566, 6, 60);
    c.restore();
    // Bow wave.
    const s = rng(77); for (let i = 0; i < 70; i++) { const u = (s() + p * (2 + Math.floor(s() * 3))) % 1, side = s() > 0.35 ? 1 : -1, x = side > 0 ? sx + 232 + u * 60 * s() : sx - 210 - u * 170, y = 912 - Math.sin(u * Math.PI) * 44 * s() * (side > 0 ? 1.3 : 0.5); c.fillStyle = `rgba(255,255,255,${0.7 * (1 - u)})`; c.beginPath(); c.arc(x, y, 2 + s() * 6, 0, TAU); c.fill(); }
    sea(9, 918, 22, 960, 1, '#2196b4', '#0a4d74', 0.55); sea(14, 1016, 26, 1920, 3, '#12749a', '#062b48', 0.4);
    for (let i = 0; i < 6; i++) { const u = (i * 0.17 + p) % 1, x = -80 + u * (W + 160), y = 250 + 90 * Math.sin(i * 2.1) + 34 * Math.sin(u * TAU * 2 + i), f = 14 * wave(p, 10 + i, i * 0.3); c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 27, y - f); c.quadraticCurveTo(x - 9, y - 9, x, y); c.quadraticCurveTo(x + 9, y - 9, x + 27, y - f); c.stroke(); }
  },
};

// ---------- 8. Ringed World ----------
scenes['ringed-world'] = {
  title: 'Ringed World', interests: ['space', 'minimal'],
  draw(c, p) {
    fillAll(c, vgrad(c, 0, H, [[0, '#05060f'], [0.6, '#0c1027'], [1, '#1a1238']]));
    glow(c, 420, 880, 1100, '110,60,190', 0.30); glow(c, 1650, 180, 900, '30,110,190', 0.26);
    stars(c, p, 101, 620, H, { size: 1.5 });
    const X = 1080, Y = 520, R = 270, tilt = -0.36;
    const ring = front => {
      c.save(); c.translate(X, Y); c.rotate(tilt); c.scale(1, 0.24);
      c.beginPath(); front ? c.rect(-900, 0, 1800, 900) : c.rect(-900, -900, 1800, 900); c.clip();
      const r = rng(8);
      for (let i = 0; i < 62; i++) { const rr = 345 + i * 5.1, gap = i > 34 && i < 39; if (gap) continue; const k = r(); c.strokeStyle = `rgba(${Math.round(lerp(214, 255, k))},${Math.round(lerp(168, 222, k))},${Math.round(lerp(140, 190, k))},${0.20 + 0.55 * r()})`; c.lineWidth = 5.4; c.beginPath(); c.arc(0, 0, rr, 0, TAU); c.stroke(); }
      const q = rng(19); // ice glinting around the ring
      for (let i = 0; i < 240; i++) { const a = q() * TAU + p * TAU * (i % 3 === 0 ? 1 : 1), rr = 350 + q() * 305; c.fillStyle = `rgba(255,250,236,${0.35 + 0.5 * q()})`; c.beginPath(); c.ellipse(Math.cos(a) * rr, Math.sin(a) * rr, 1.7, 6.5, 0, 0, TAU); c.fill(); }
      c.restore();
    };
    ring(false);
    glow(c, X, Y, 460, '255,170,120', 0.30);
    c.save(); c.beginPath(); c.arc(X, Y, R, 0, TAU); c.clip(); c.translate(X, Y); c.rotate(tilt);
    c.fillStyle = vgrad(c, -R, R, [[0, '#f0b98a'], [0.5, '#d9825f'], [1, '#8c3f55']]); c.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
    const b = rng(27), cols = ['255,226,184', '186,92,82', '245,176,130', '140,62,84', '255,210,160'];
    for (let i = 0; i < 17; i++) { const y = -R + i * 32, f = ridge(200 + i, [[1, 0.6], [2, 0.4], [5, 0.2]]), h = 14 + b() * 20; c.fillStyle = `rgba(${cols[i % 5]},${0.32 + 0.25 * b()})`; c.beginPath(); for (let x = -R; x <= R; x += 6) c.lineTo(x, y + 6 * f(x / 1080 + p * (1 + (i % 2)))); for (let x = R; x >= -R; x -= 6) c.lineTo(x, y + h + 6 * f(x / 1080 + p * (1 + (i % 2)) + 0.31)); c.fill(); }
    const u = ((p + 0.2) % 1) * 2 - 1; c.fillStyle = 'rgba(150,50,60,.75)'; c.beginPath(); c.ellipse(u * R * 1.25, 78, 52 * Math.sqrt(Math.max(0.03, 1 - u * u)), 22, 0, 0, TAU); c.fill();
    c.restore();
    c.save(); c.beginPath(); c.arc(X, Y, R + 1, 0, TAU); c.clip(); const sh = c.createRadialGradient(X - 150, Y - 140, 40, X - 60, Y - 50, R * 1.5); sh.addColorStop(0, 'rgba(255,240,214,.25)'); sh.addColorStop(0.45, 'rgba(10,6,30,.05)'); sh.addColorStop(1, 'rgba(6,4,24,.96)'); c.fillStyle = sh; c.fillRect(X - R, Y - R, R * 2, R * 2); c.restore();
    ring(true);
    const a = p * TAU, mx = X + Math.cos(a) * 720, my = Y + Math.sin(a) * 150 - Math.cos(a) * 250, mr = 30 + 7 * Math.sin(a);
    const behind = Math.sin(a) < 0 && Math.hypot(mx - X, my - Y) < R + mr;
    if (!behind) { disc(c, mx, my, mr, '#c9d3ea'); disc(c, mx - 8, my + 6, mr * 0.25, 'rgba(120,132,170,.6)'); disc(c, mx + 9, my - 7, mr * 0.18, 'rgba(120,132,170,.6)'); const g = c.createRadialGradient(mx - mr * 0.5, my - mr * 0.5, 2, mx, my, mr * 1.15); g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(5,6,20,.85)'); disc(c, mx, my, mr + 0.6, g); }
    const t = (p * 1 + 0.35) % 1; if (t < 0.09) { const k = t / 0.09, sx = 260 + k * 560, sy = 130 + k * 210, al = Math.sin(k * Math.PI); c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(sx - 190, sy - 71, sx, sy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(255,255,255,${al})`); c.strokeStyle = g; c.lineWidth = 3; c.beginPath(); c.moveTo(sx - 190, sy - 71); c.lineTo(sx, sy); c.stroke(); c.restore(); }
  },
};

// ---------- 9. Firefly Woods ----------
scenes['firefly-woods'] = {
  title: 'Firefly Woods', interests: ['nature', 'anime'],
  draw(c, p) {
    fillAll(c, vgrad(c, 0, H, [[0, '#0b2b3a'], [0.45, '#1e6b66'], [0.72, '#8fc79a'], [1, '#143b36']]));
    glow(c, 960, 560, 820, '230,255,190', 0.55);
    const r = rng(61);
    const trees = (n, col, w0, w1, y, sway) => { for (let i = 0; i < n; i++) { const x = (i + 0.2 + r() * 0.6) * W / n, w = lerp(w0, w1, r()), s = sway * wave(p, 1, r()); c.fillStyle = col; c.beginPath(); c.moveTo(x - w * 0.9, y); c.quadraticCurveTo(x - w * 0.45, y - 220, x - w * 0.36 + s, -10); c.lineTo(x + w * 0.36 + s, -10); c.quadraticCurveTo(x + w * 0.45, y - 220, x + w * 0.9, y); c.fill(); for (let k = 0; k < 3; k++) { const by = 80 + r() * 380, d = r() > 0.5 ? 1 : -1; c.strokeStyle = col; c.lineWidth = w * 0.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, by); c.quadraticCurveTo(x + d * 60, by - 20, x + d * (110 + r() * 80) + s, by - 80 - r() * 60); c.stroke(); } } };
    const canopy = (y, s, col, n, sway) => { c.fillStyle = col; for (let i = 0; i < n; i++) { const x = (i + r()) * W / n, d = sway * wave(p, 1, r()); disc(c, x + d, y - r() * s * 1.2, s * (0.7 + r() * 0.8), col); } };
    trees(13, '#4f9b85', 30, 48, 800, 2); canopy(40, 80, '#5aa78c', 26, 5);
    c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 7; i++) { const x = 380 + i * 190, a = 0.07 + 0.05 * wave(p, 1, i * 0.27); const g = c.createLinearGradient(x, 0, x - 260, 900); g.addColorStop(0, `rgba(240,255,200,${a * 1.7})`); g.addColorStop(1, 'rgba(240,255,200,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(x, -10); c.lineTo(x + 80, -10); c.lineTo(x - 150, 920); c.lineTo(x - 360, 920); c.fill(); } c.restore();
    trees(9, '#256b61', 50, 74, 860, 3); canopy(10, 110, '#2a7465', 20, 7);
    hills(c, ridge(5, [[1, 0.6], [2, 0.4], [5, 0.15]]), 830, 34, W, 0, '#1c5a4f');
    // Stream.
    c.fillStyle = vgrad(c, 830, H, [[0, '#c4efc2'], [0.35, '#4fa79a'], [1, '#17525a']]); c.beginPath(); c.moveTo(930, 830); c.bezierCurveTo(1090, 890, 760, 940, 640, H); c.lineTo(1330, H); c.bezierCurveTo(1230, 960, 1180, 890, 985, 830); c.fill();
    for (let i = 0; i < 40; i++) { const u = (r() + p * (1 + Math.floor(r() * 2))) % 1, y = 842 + u * u * 238, k = u * u, cx = lerp(965, 985, k) + (r() - 0.5) * lerp(40, 520, k) + Math.sin(u * 5) * 30; c.fillStyle = `rgba(240,255,232,${0.4 * Math.sin(u * Math.PI)})`; c.fillRect(cx - 24 * k - 4, y, 48 * k + 8, 2.4); }
    trees(5, '#0d3632', 80, 122, 1010, 4); canopy(-30, 150, '#0f3c36', 15, 9);
    hills(c, ridge(14, [[1, 0.5], [3, 0.4], [6, 0.2]]), 1016, 44, W, 0, '#0a2d2a');
    c.lineCap = 'round'; for (let i = 0; i < 230; i++) { const x = r() * W, h = 24 + r() * 74, y = 1086, s = 10 * wave(p, 2, x / W * 1.5); if (x > 690 && x < 1290) { r(); continue; } c.strokeStyle = r() > 0.5 ? '#0c3a33' : '#124d42'; c.lineWidth = 4.4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x, y - h * 0.6, x + s, y - h); c.stroke(); }
    // A deer lifting its head.
    const nod = Math.max(0, Math.sin(TAU * p)) * 0.5;
    c.save(); c.translate(1500, 912); c.scale(1.15, 1.15); c.fillStyle = c.strokeStyle = '#092724'; c.lineWidth = 8; c.beginPath(); c.moveTo(-52, 0); c.lineTo(-50, -56); c.moveTo(-34, 0); c.lineTo(-38, -56); c.moveTo(40, 0); c.lineTo(38, -56); c.moveTo(54, 0); c.lineTo(48, -56); c.stroke(); c.beginPath(); c.ellipse(0, -70, 62, 25, 0.03, 0, TAU); c.fill(); c.save(); c.translate(48, -82); c.rotate(-0.1 + nod); c.lineWidth = 19; c.beginPath(); c.moveTo(0, 0); c.lineTo(30, -56); c.stroke(); c.beginPath(); c.ellipse(46, -64, 24, 11, 0.35, 0, TAU); c.fill(); c.lineWidth = 4; c.beginPath(); c.moveTo(28, -72); c.lineTo(12, -112); c.moveTo(20, -92); c.lineTo(2, -98); c.moveTo(34, -74); c.lineTo(42, -118); c.moveTo(38, -96); c.lineTo(56, -108); c.stroke(); c.restore(); c.restore();
    for (let i = 0; i < 90; i++) { // fireflies on closed paths
      const x0 = r() * W, y0 = 420 + r() * 620, a = 30 + r() * 80, k = 1 + Math.floor(r() * 2), ph = r(), on = Math.max(0, wave(p, 2 + Math.floor(r() * 3), r())), x = x0 + a * Math.sin(TAU * (p * k + ph)), y = y0 + a * 0.6 * Math.cos(TAU * (p * k + ph * 2)), s = 1.4 + r() * 2.2;
      glow(c, x, y, 34 * (0.7 + s / 3), '226,255,130', 0.75 * on); disc(c, x, y, s, `rgba(250,255,214,${0.25 + 0.75 * on})`);
    }
  },
};

// ---------- 10. Drift: slow colour ----------
scenes['drift'] = {
  title: 'Drift', interests: ['minimal'],
  draw(c, p) {
    fillAll(c, vgrad(c, 0, H, [[0, '#101a3c'], [1, '#2a1140']]));
    const blob = (k, ph, x, y, ax, ay, r, col, a) => glow(c, x + ax * wave(p, k, ph), y + ay * wave(p, k, ph + 0.25), r, col, a, 'source-over', 1.25);
    blob(1, 0.0, 330, 260, 260, 160, 1200, '24,132,235', 0.95); blob(1, 0.4, 1560, 230, 280, 190, 1100, '244,72,126', 0.95);
    blob(1, 0.7, 1180, 1000, 360, 130, 1050, '255,146,66', 0.95); blob(1, 0.2, 260, 1040, 240, 160, 950, '104,58,226', 0.95); blob(1, 0.55, 960, 500, 260, 210, 560, '255,206,170', 0.62);
    // Silk folds.
    for (let l = 0; l < 7; l++) {
      const f = ridge(300 + l, [[1, 0.6], [2, 0.3]]), base = 250 + l * 118; c.beginPath(); c.moveTo(-5, H);
      for (let x = -5; x <= W + 5; x += 8) c.lineTo(x, base + 90 * f(x / 2600 + p) + 46 * wave(p, 1, l * 0.14 + x / 5200));
      c.lineTo(W + 5, H); c.closePath(); c.fillStyle = vgrad(c, base - 90, base + 300, [[0, 'rgba(255,255,255,.115)'], [0.4, 'rgba(255,255,255,.02)'], [1, 'rgba(10,0,40,.10)']]); c.fill();
    }
  },
};

if (typeof window !== 'undefined') window.scenes = scenes;
