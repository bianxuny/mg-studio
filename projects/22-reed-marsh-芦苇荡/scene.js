// Reed marsh — scene layer: wind only, layered sway, no footstep disturbance yet.
// Sampling, density, inner/outer banding and frame size all follow project 02.
//
// Two things add up:
//   1. gust — two wind fronts sweep left to right. Each clump's arrival time comes
//      from its screen x, then it does one damped oscillation (bend, spring back, settle).
//   2. idle — four sines at different wavelengths. The phase carries screen x (X-Z)
//      and a little depth (X+Z), so the field does not move as one block but in layers;
//      a very slow travelling `band` wave makes one patch swing wide while another
//      barely moves. The layering mostly comes from that.
import { rng, clamp, lerp, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { reedClump } from './reed.js';
import { ACTS, WIND } from './timeline.js';

export const CONFIG = {
  reedScale: 0.46,
  garden: { inner: 31, outer: 46, innerGap: 2.5, outerGap: [6.5, 10], outerAlpha: [0.55, 0.38, 0.22] },
};

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const G = CONFIG.garden;

  // -- clump positions: dense inner field, thinning outer ring (same seed and sampler as 02) --
  const rg = rng(31), pts = [], CELL = 10, cell = new Map();
  const sqr = (X, Z) => Math.pow(Math.abs(X) ** 6 + Math.abs(Z) ** 6, 1 / 6) / (1 + 0.035 * Math.sin(X * 0.23 + 1.3) * Math.cos(Z * 0.19 - 0.4));
  const near = (X, Z, min) => {
    const gx = Math.floor(X / CELL), gz = Math.floor(Z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of cell.get(`${gx + i},${gz + j}`) || []) if ((p.X - X) ** 2 + (p.Z - Z) ** 2 < min * min) return true;
    return false;
  };
  for (let tries = 0; pts.length < 800 && tries < 300000; tries++) {
    const R = G.outer + 2, X = (rg() - 0.5) * 2 * R, Z = (rg() - 0.5) * 2 * R, r = sqr(X, Z);
    if (r > G.outer) continue;
    const ring = r > G.inner, kr = ring ? clamp((r - G.inner) / (G.outer - G.inner)) : 0;
    if (ring && rg() > lerp(0.8, 0.35, kr)) continue;
    const min = ring ? lerp(G.outerGap[0], G.outerGap[1], kr) : G.innerGap * (1 + 0.15 * Math.sin(X * 0.3) * Math.cos(Z * 0.27));
    if (near(X, Z, min)) continue;
    const p = { X, Z, ring, kr }; pts.push(p);
    const k = `${Math.floor(X / CELL)},${Math.floor(Z / CELL)}`; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p);
  }
  const clumps = pts.map(p => ({
    ...p, v: Math.floor(rg() * 36), toneSel: rg() < 0.42 ? 1 : 0,
    s: (0.78 + rg() * 0.30) * (p.ring ? 0.85 : 1),
    ph: rg() * TAU, band: p.ring ? Math.min(2, Math.floor(p.kr * 3)) : -1,
  })).sort((a, b) => (a.X + a.Z) - (b.X + b.Z));   // far -> near
  const inner = clumps.filter(f => f.band < 0);
  const ring = [0, 1, 2].map(b => ({ far: clumps.filter(f => f.band === b && f.X + f.Z < 0), near: clumps.filter(f => f.band === b && f.X + f.Z >= 0) }));
  console.log('[reed] inner', inner.length, 'ring', clumps.length - inner.length);

  // Depth: things near the camera are solid, things far back go faint.
  // X+Z is depth on the iso plane (larger = closer), so alpha rides on it.
  {
    let d0 = Infinity, d1 = -Infinity;
    for (const f of clumps) { const d = f.X + f.Z; if (d < d0) d0 = d; if (d > d1) d1 = d; }
    for (const f of clumps) {
      const t = (f.X + f.Z - d0) / (d1 - d0 || 1);
      f.da = f.band >= 0 ? 1 : 0.52 + 0.48 * (t * t * (3 - 2 * t));
    }
  }

  // -- wind: two fronts sweeping left to right; arrival spread linearly by screen x --
  const xs = clumps.map(f => iso(f.X, 0, f.Z)[0]), xMin = Math.min(...xs), xMax = Math.max(...xs), wr = rng(57);
  clumps.forEach((f, i) => {
    const px = (xs[i] - xMin) / (xMax - xMin);
    f.tw1 = ACTS.第一阵风 + px * 1.20 + (wr() - 0.5) * 0.10;
    f.tw2 = ACTS.第二阵风 + px * 1.05 + (wr() - 0.5) * 0.12;
    f.wk = (0.8 + wr() * 0.4) * (f.ring ? 0.8 : 1);
    f.ph2 = wr() * TAU;
  });

  // one front: bend, spring back, settle
  const front = (ew, lean, wk) => ew > 0 ? lean * wk * Math.exp(-ew * WIND.damp) * Math.sin(ew * WIND.spring) : 0;

  // `white` splits the draw: undefined = everything, true = white barbs only,
  // false = everything except white barbs (those get painted after the warm tint,
  // otherwise the sunset wash turns them cream).
  function reed(fl, t, c, white) {
    const sh = reedClump(fl.v, fl.toneSel);
    const [x, y] = iso(fl.X, 0, fl.Z), k = CONFIG.reedScale * u * fl.s;

    const gust = front(t - fl.tw1, WIND.lean, fl.wk)
               + front(t - fl.tw2, WIND.lean * WIND.second, fl.wk);

    // screen-x and depth axes: waves travel sideways, depth adds a slight offset so the crests are not straight
    const hs = fl.X - fl.Z, ds = fl.X + fl.Z;
    // a very slow travelling wave: some patches swing wide, others barely move — this is the layering
    const band = 0.55 + 0.45 * Math.sin(t * 0.90 - hs * 0.22 + fl.ph2);
    const idle = fl.wk * band * (
      2.8 * Math.sin(t * 1.05 + hs * 0.20 + ds * 0.05 + fl.ph) +   // main wave
      1.8 * Math.sin(t * 0.58 + hs * 0.12 + ds * 0.09 + fl.ph * 1.7) +  // slow layer
      1.1 * Math.sin(t * 2.20 + hs * 0.34 + ds * 0.03 + fl.ph * 2.1)    // fine flutter
    );

    const sway = idle + gust;
    c.save(); c.globalAlpha = fl.da; c.translate(x, y); c.rotate(sway * DEG); c.scale(k, k);
    c.lineCap = 'round';
    for (const b of sh.batches) {
      if (white !== undefined && (b.stroke === '#FFFFFF') !== white) continue;
      c.strokeStyle = b.stroke; c.lineWidth = b.width; c.stroke(b.path);
    }
    c.restore();
  }

  // -- static ground shadows: one flattened ellipse per clump, stretched away from the light --
  // The light sits low in the upper left, so every shadow runs to the lower right — on the
  // isometric ground that is the world +X direction (screen right and down).
  const SHADOW = new Path2D();
  {
    const N = 12;
    for (const f of clumps) {
      if (f.band >= 0) continue;            // only the inner field casts a shadow; the ring is backdrop
      const sh = reedClump(f.v, f.toneSel);
      const wh = sh.H * CONFIG.reedScale * f.s;
      const L = wh * 0.95, Wd = wh * 0.45, cxs = f.X + L * 0.5;
      for (let k = 0; k <= N; k++) {
        const a = (k / N) * TAU;
        const [sx, sy] = iso(cxs + (L / 2) * Math.cos(a), 0, f.Z + (Wd / 2) * Math.sin(a));
        if (k) SHADOW.lineTo(sx, sy); else SHADOW.moveTo(sx, sy);
      }
      SHADOW.closePath();
    }
  }

  const field = document.createElement('canvas'); field.width = W; field.height = H; const fctx = field.getContext('2d');
  const whiteCv = document.createElement('canvas'); whiteCv.width = W; whiteCv.height = H; const wctx = whiteCv.getContext('2d');
  const off = document.createElement('canvas'); off.width = W; off.height = H; const octx = off.getContext('2d');
  const GLOW = 0.5;
  const glow = document.createElement('canvas');
  glow.width = Math.round(W * GLOW); glow.height = Math.round(H * GLOW);
  const gctx = glow.getContext('2d');

  const band = (list, a, t) => {
    if (!list.length) return;
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H);
    for (const fl of list) reed(fl, t, octx, false);
    fctx.save(); fctx.globalAlpha = a; fctx.drawImage(off, 0, 0); fctx.restore();
    octx.clearRect(0, 0, W, H);
    for (const fl of list) reed(fl, t, octx, true);
    wctx.save(); wctx.globalAlpha = a; wctx.drawImage(off, 0, 0); wctx.restore();
  };

  // A soft gold gradient over the reeds, light from the upper left, plus a shade that
  // pools at the bases. Both are clipped to the reeds by 'source-atop'.
  function tint() {
    fctx.save();
    fctx.globalCompositeOperation = 'source-atop';
    // a diagonal wash along the light: saturated amber up-left, nothing at the far corner
    const wash = fctx.createLinearGradient(W * 0.16, H * 0.34, W * 0.88, H * 0.94);
    wash.addColorStop(0, 'rgba(255,166,46,0.26)');
    wash.addColorStop(0.45, 'rgba(255,190,96,0.10)');
    wash.addColorStop(1, 'rgba(255,206,128,0.01)');
    fctx.fillStyle = wash; fctx.fillRect(0, 0, W, H);
    // thicker air the further back you look
    const haze = fctx.createLinearGradient(0, H * 0.34, 0, H * 0.82);
    haze.addColorStop(0, 'rgba(255,226,172,0.20)');
    haze.addColorStop(0.5, 'rgba(255,218,160,0.06)');
    haze.addColorStop(1, 'rgba(255,214,140,0)');
    fctx.fillStyle = haze; fctx.fillRect(0, 0, W, H);
    const occl = fctx.createLinearGradient(0, H * 0.50, 0, H * 0.84);
    occl.addColorStop(0, 'rgba(122,84,28,0)');
    occl.addColorStop(0.55, 'rgba(122,84,28,0.10)');
    occl.addColorStop(1, 'rgba(122,84,28,0.22)');
    fctx.fillStyle = occl; fctx.fillRect(0, 0, W, H);
    fctx.restore();
  }

  // Rim light: the field shifted toward the light, with the field itself punched out,
  // leaves only the upper-left edge of every stroke — the sun catching the fibres.
  const rim = document.createElement('canvas'); rim.width = W; rim.height = H; const rctx = rim.getContext('2d');
  function edgeLight() {
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.globalCompositeOperation = 'source-over';
    rctx.clearRect(0, 0, W, H);
    rctx.drawImage(field, -2.2, -2.2);
    rctx.globalCompositeOperation = 'destination-out';
    rctx.drawImage(field, 0, 0);
    rctx.globalCompositeOperation = 'source-in';
    rctx.fillStyle = 'rgba(255,240,198,0.95)';
    rctx.fillRect(0, 0, W, H);
    rctx.globalCompositeOperation = 'source-over';
  }

  // Backlight halo: a blurred, gold silhouette of the field, pushed toward the light.
  function halo() {
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.globalCompositeOperation = 'source-over';
    gctx.clearRect(0, 0, glow.width, glow.height);
    gctx.filter = 'blur(5px)';
    gctx.drawImage(field, 0, 0, glow.width, glow.height);
    gctx.filter = 'none';
    gctx.globalCompositeOperation = 'source-in';
    gctx.fillStyle = 'rgba(255,178,70,0.80)';
    gctx.fillRect(0, 0, glow.width, glow.height);
    gctx.globalCompositeOperation = 'source-over';
  }

  function render(t) {
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.globalCompositeOperation = 'source-over'; fctx.globalAlpha = 1;
    fctx.clearRect(0, 0, W, H);
    wctx.clearRect(0, 0, W, H);
    ring.forEach((b, i) => band(b.far, G.outerAlpha[i], t));
    for (const fl of inner) { reed(fl, t, fctx, false); reed(fl, t, wctx, true); }
    ring.forEach((b, i) => band(b.near, G.outerAlpha[i], t));
    tint(); halo(); edgeLight();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
    ctx.fillStyle = 'rgba(138,106,50,0.13)';
    ctx.fill(SHADOW);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(glow, -7, -7, W, H);
    ctx.globalAlpha = 1;
    ctx.drawImage(field, 0, 0);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(rim, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(whiteCv, 0, 0);
  }
  return { render };
}
