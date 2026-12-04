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

  function reed(fl, t, c) {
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
    c.save(); c.translate(x, y); c.rotate(sway * DEG); c.scale(k, k);
    c.lineCap = 'round';
    for (const b of sh.batches) { c.strokeStyle = b.stroke; c.lineWidth = b.width; c.stroke(b.path); }
    c.restore();
  }

  const off = document.createElement('canvas'); off.width = W; off.height = H; const octx = off.getContext('2d');
  const band = (list, a, t) => {
    if (!list.length) return;
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H); octx.setTransform(ctx.getTransform());
    for (const fl of list) reed(fl, t, octx);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.drawImage(off, 0, 0); ctx.restore();
  };

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
    ring.forEach((b, i) => band(b.far, G.outerAlpha[i], t));
    for (const fl of inner) reed(fl, t, ctx);
    ring.forEach((b, i) => band(b.near, G.outerAlpha[i], t));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render };
}
