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
import { reedClump, sprout } from './reed.js';
import { drawClock, CLOCK_SQUASH } from './clock.js';
import { plume } from './plume.js';
import { ACTS, WIND } from './timeline.js';

export const CONFIG = {
  reedScale: 0.46,
  garden: { inner: 31, outer: 46, innerGap: 2.5, outerGap: [6.5, 10], outerAlpha: [0.55, 0.38, 0.22] },
  // the clock floats above the marsh; cx/cy are fractions of the canvas, r of the width
  clock: { cx: 0.5, cy: 0.255, r: 0.155 },
};

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const G = CONFIG.garden;
  const NO_CLOCK = /[?&]noclock/.test(location.search);   // ?noclock — view the marsh on its own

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

  // Clock sits above the marsh, 4/5 as wide as the core field.
  // Measured on the inner clumps only — the ring is backdrop, not core.
  {
    const xsAll = inner.map(f => iso(f.X, 0, f.Z)[0]).sort((a, b) => a - b);
    const q = p => xsAll[Math.round(p * (xsAll.length - 1))];
    let top = Infinity;
    for (const f of inner) {
      const [sx, sy] = iso(f.X, 0, f.Z);
      const hgt = reedClump(f.v, f.toneSel).H * CONFIG.reedScale * f.s * 1.7 * u;   // stem + plume, in px
      if (sy - hgt < top) top = sy - hgt;
    }
    const core = q(0.96) - q(0.04);            // trimmed span — the outliers are strays, not the core
    const R = Math.max(core * 1.30 / 2, W * 0.355);
    CONFIG.clock.r = R / W;
    // as large as the frame allows: the rim never leaves the top edge, even if that
    // means the lower edge grazes the tops of the reeds
    CONFIG.clock.cy = Math.max(top + 14 - R * Math.tan(30 * DEG), R * Math.tan(30 * DEG) + 30) / H;
    console.log('[clock] core', Math.round(core), 'top', Math.round(top), 'clock w', Math.round(2 * R), 'cy', Math.round(CONFIG.clock.cy * H), 'y0', Math.round(CONFIG.clock.cy * H - R * Math.tan(30 * DEG)));
  }

  // -- wind: two fronts sweeping left to right; arrival spread linearly by screen x --
  const xs = clumps.map(f => iso(f.X, 0, f.Z)[0]), xMin = Math.min(...xs), xMax = Math.max(...xs), wr = rng(57);
  clumps.forEach((f, i) => {
    const px = (xs[i] - xMin) / (xMax - xMin);
    f.tw1 = ACTS.第一阵风 + px * 1.20 + (wr() - 0.5) * 0.10;
    f.tw2 = ACTS.第二阵风 + px * 1.05 + (wr() - 0.5) * 0.12;
    f.tw3 = ACTS.回春风 + px * 0.95 + (wr() - 0.5) * 0.10;   // the front that runs through the new green
    f.wk = (0.8 + wr() * 0.4) * (f.ring ? 0.8 : 1);
    f.ph2 = wr() * TAU;
  });

  // one front: bend, spring back, settle
  const front = (ew, lean, wk) => ew > 0 ? lean * wk * Math.exp(-ew * WIND.damp) * Math.sin(ew * WIND.spring) : 0;
  const ease = x => { const k = clamp(x); return k * k * (3 - 2 * k); };

  // -- the ending -------------------------------------------------------------
  // The dial floats until the empty beat runs out, then drops straight down onto the
  // ground plane; spring runs back out from the point where it landed.
  const landX = W * CONFIG.clock.cx;
  const landY = iso(0, 0, 0)[1];           // ground plane at the centre of the field
  const CLOCK_R = W * CONFIG.clock.r;
  const CLOCK_Y0 = H * CONFIG.clock.cy;
  const CLOCK_Y1 = landY;                  // the face comes to rest on the ground

  // No impact any more. As the green ring passes, each clump bows outward once and
  // rises again: a breath running across the field, not a kick.
  function shock(t, sx, wk) {
    const dx = sx - landX;
    const e = t - ACTS.复苏 - Math.abs(dx) / SPRING_SPEED;
    if (e <= 0 || e > 2.2) return 0;
    return 7 * wk * Math.exp(-e * 2.4) * Math.sin(e * 5.5) * (dx < 0 ? -1 : 1);
  }

  // spring front: ground distance from the landing point decides when each clump turns,
  // and the same number draws the ring that carries it across the field
  const SPRING_SPEED = 700;                // px/s
  for (const f of clumps) {
    const [sx, sy] = iso(f.X, 0, f.Z);
    f.st = ACTS.复苏 + Math.hypot(sx - landX, sy - landY) / SPRING_SPEED;
  }
  const grow = x => { const k = clamp(x), b = 1.7; return 1 + (b + 1) * Math.pow(k - 1, 3) + b * Math.pow(k - 1, 2); };

  // The clump draws in three passes: `body` is the stems and leaves and stays put,
  // `plume` is the spike's spine and cream barbs, `white` is the pure-white barbs —
  // those last ones are painted after the warm tint, otherwise the sunset wash
  // turns them cream. Both plume passes ride on fl.pv, which drops to zero when
  // the clock takes that clump's spike: by the end the marsh is bare stem.
  //
  // `spring` swaps the palette to green (same geometry), `mul` is the cross-fade
  // weight of that pass, `sp` is how far the new shoots have come up.
  function reed(fl, t, c, part, spring = 0, mul = 1, sp = 0) {
    const sh = reedClump(fl.v, fl.toneSel, spring);
    const [x, y] = iso(fl.X, 0, fl.Z), k = CONFIG.reedScale * u * fl.s;

    const gust = front(t - fl.tw1, WIND.lean, fl.wk)
               + front(t - fl.tw2, WIND.lean * WIND.second, fl.wk)
               + front(t - fl.tw3, WIND.lean * 1.15, fl.wk);

    // screen-x and depth axes: waves travel sideways, depth adds a slight offset so the crests are not straight
    const hs = fl.X - fl.Z, ds = fl.X + fl.Z;
    // a very slow travelling wave: some patches swing wide, others barely move — this is the layering
    const band = 0.55 + 0.45 * Math.sin(t * 0.90 - hs * 0.22 + fl.ph2);
    const idle = fl.wk * band * (
      2.8 * Math.sin(t * 1.05 + hs * 0.20 + ds * 0.05 + fl.ph) +   // main wave
      1.8 * Math.sin(t * 0.58 + hs * 0.12 + ds * 0.09 + fl.ph * 1.7) +  // slow layer
      1.1 * Math.sin(t * 2.20 + hs * 0.34 + ds * 0.03 + fl.ph * 2.1)    // fine flutter
    );

    const sway = idle + gust + shock(t, x, fl.wk);
    const keep = part === 'body' ? 1 : fl.pv;
    if (keep <= 0.002 || mul <= 0.002) return;       // its spike is gone / this pass has faded out
    c.save(); c.globalAlpha = fl.da * keep * mul; c.translate(x, y); c.rotate(sway * DEG); c.scale(k, k);
    c.lineCap = 'round';
    for (const b of sh.batches) {
      const want = part === 'body' ? b.kind === 'body'
        : part === 'white' ? b.kind === 'white'
        : b.kind === 'spine' || b.kind === 'barb';
      if (!want) continue;
      c.strokeStyle = b.stroke; c.lineWidth = b.width; c.stroke(b.path);
    }
    // spring: young blades push up out of the root behind the old ones
    if (part === 'body' && spring && sp > 0.004) {
      c.save(); c.scale(sp, sp);
      c.strokeStyle = '#6FDC8C'; c.lineWidth = 1.9 / (k * sp);
      c.stroke(sprout(fl.v, sh.H));
      c.restore();
    }
    c.restore();
  }

  // -- the funnel: every spike leaves the marsh and spirals into the clock ------
  // Continuous, not waved. One curve drives it: it sets how fast the field is being
  // stripped, and it is normalised so the curve spends exactly one clump per step —
  // the whole marsh is emptied, and the last second of the film is bare stems.
  // Every spike travels a straight generator of one cone — wide over the field,
  // pinched to nothing at the dial's centre — and the swirl tightens as the mouth
  // closes, so the whole thing reads as an inverted funnel, never a sideways sweep.
  // Accelerating: almost nothing at first, then the pull builds and builds — the
  // densest moment is the last one, and then it snaps shut.
  const SHAPE = [[2.60, 0.22], [3.30, 0.34], [4.00, 0.52], [4.70, 0.76],
                 [5.40, 1.06], [6.10, 1.42], [6.80, 1.82], [7.50, 2.25]];
  const shapeAt = tt => {
    if (tt <= SHAPE[0][0] || tt >= SHAPE[SHAPE.length - 1][0]) return 0;
    for (let i = 1; i < SHAPE.length; i++) {
      if (tt <= SHAPE[i][0]) {
        const [t0, v0] = SHAPE[i - 1], [t1, v1] = SHAPE[i];
        const k = (tt - t0) / (t1 - t0);
        return v0 + (v1 - v0) * (k * k * (3 - 2 * k));
      }
    }
    return 0;
  };

  const clockX = W * CONFIG.clock.cx, clockY = H * CONFIG.clock.cy;
  const HERE = (f, hk) => { const [sx, sy] = iso(f.X, 0, f.Z); return [sx, sy - reedClump(f.v, f.toneSel).H * CONFIG.reedScale * f.s * hk * u]; };

  const pw = rng(88);
  const donors = clumps.slice();                      // the ring is emptied too, not just the core
  for (let i = donors.length - 1; i > 0; i--) { const j = Math.floor(pw() * (i + 1)); const d = donors[i]; donors[i] = donors[j]; donors[j] = d; }

  // sample the curve, then normalise it to exactly `donors.length` spikes
  const DT = 1 / 120, T0 = ACTS.吸入, T1 = 7.5;
  const NG = Math.ceil((T1 - T0) / DT) + 1;
  const rate = new Float64Array(NG);
  for (let i = 0; i < NG; i++) rate[i] = shapeAt(T0 + i * DT);
  let area = 0;
  for (let i = 0; i < NG - 1; i++) area += (rate[i] + rate[i + 1]) * 0.5 * DT;
  const norm = donors.length / area;
  for (let i = 0; i < NG; i++) rate[i] *= norm;
  const PEAK = Math.max(...rate);
  const rateAt = t => {
    if (t <= T0 || t >= T1) return 0;
    const f = (t - T0) / DT, i = Math.min(NG - 2, Math.floor(f));
    return rate[i] + (rate[i + 1] - rate[i]) * (f - i);
  };

  const plumes = [];
  {
    const cum = new Float64Array(NG);
    for (let i = 1; i < NG; i++) cum[i] = cum[i - 1] + (rate[i - 1] + rate[i]) * 0.5 * DT;
    let ci = 0;
    for (let n = 0; n < donors.length; n++) {
      const want = (n + 0.5) / donors.length * cum[NG - 1];
      while (ci < NG - 2 && cum[ci + 1] < want) ci++;
      const f = donors[n];
      const tt = T0 + ci * DT;
      const [x, y] = HERE(f, 1.45);
      const r0 = Math.hypot(x - clockX, y - clockY);
      if (f.t0 === undefined) f.t0 = tt + 0.02;
      plumes.push({
        f, t0: tt, x: x + (pw() - 0.5) * 14, y: y + (pw() - 0.5) * 16, r0,
        a0: Math.atan2(y - clockY, x - clockX),
        fly: (0.78 + Math.min(0.42, r0 / 1100)) * (1 - 0.28 * clamp((tt - T0) / (T1 - T0))),   // later spikes are pulled faster        // deeper in the field: a slightly longer climb
        sc: 52 + pw() * 40,
        v: Math.floor(pw() * 16),
        // the marsh is mixed — white spikes, cream spikes, a few gold ones — so the
        // lifted ones are mixed too, and each keeps a little of its own transparence
        tone: (pw() < 0.28 ? '#FFFFFF' : pw() < 0.60 ? '#F4EBD4' : pw() < 0.84 ? '#E9D8AE' : '#DCC489'),
        op: 0.52 + pw() * 0.48,
      });
    }
  }

  // position on the cone at `u` (0 = lift-off, 1 = the centre of the dial).
  // The radius falls exactly with the climb, so no plume ever leaves the cone;
  // the swirl rides on u²'⁶, which keeps the early rise near vertical and winds
  // tight where the mouth is narrow.
  const SWIRL = 0.7;
  function at(pl, u) {
    const k = Math.pow(1 - u, 1.55);          // wide over the field, pinched to a narrow throat
    const th = pl.a0 + SWIRL * Math.pow(u, 2.5);
    return [clockX + Math.cos(th) * pl.r0 * k, clockY + Math.sin(th) * pl.r0 * k];
  }

  function pose(pl, e) {
    const u = clamp(e / pl.fly, 0, 1);
    const p = at(pl, u), q = at(pl, Math.min(1, u + 0.035));
    // It lifts off upright, the way it stood in the marsh, and only leans into the
    // flow over the first half — otherwise the take-off reads as spikes already fallen flat.
    const want = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2;
    let d = want; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
    const k = Math.min(1, u / 0.45), lean = k * k * (3 - 2 * k);
    return {
      x: p[0], y: p[1],
      rot: want - d * (1 - lean),                                // the tip leads
      sc: (1 - 0.58 * u) * pl.sc,
      a: u < 0.06 ? u / 0.06 : u > 0.70 ? Math.max(0, 1 - (u - 0.70) / 0.23) : 1,
    };
  }

  function drawPlumes(c, t) {
    c.lineCap = 'round';
    for (const pl of plumes) {
      const e = t - pl.t0;
      if (e < 0 || e > pl.fly) continue;
      const f = plume(pl.v);
      for (const [dt, al] of [[0.030, 0.22], [0.065, 0.10]]) {
        if (e - dt < 0) continue;
        const g = pose(pl, e - dt);
        if (g.a <= 0) continue;
        c.save(); c.globalAlpha = al * g.a * pl.op;
        c.translate(g.x, g.y); c.rotate(g.rot); c.scale(g.sc, g.sc);
        c.strokeStyle = pl.tone; c.lineWidth = 1.4 / g.sc; c.stroke(f); c.restore();
      }
      const p = pose(pl, e);
      if (p.a <= 0) continue;
      c.save(); c.globalAlpha = p.a * pl.op;
      c.translate(p.x, p.y); c.rotate(p.rot); c.scale(p.sc, p.sc);
      c.strokeStyle = pl.tone; c.lineWidth = 1.5 / p.sc; c.stroke(f); c.restore();
    }
  }

  // -- hand time: the dial itself never turns; the hands race as the pull builds --
  // After it lands the movement settles to a slow crawl — the clock never stops, it
  // just comes down to the speed of the field waking up.
  const handAt = (() => {
    const DT = 1 / 120, N = Math.ceil((ACTS.结束 + 1) / DT), tab = new Float32Array(N);
    let a = 0;
    for (let i = 0; i < N; i++) {
      tab[i] = a;
      const tt = i * DT;
      const hush = 1 - 0.85 * ease((tt - 7.5) / 0.6);           // field empty: the hands nearly stop
      const rush = 7 * ease((tt - ACTS.落下 + 0.15) / 0.5);      // then race as the dial drops
      a += ((1 + 5 * Math.pow(rateAt(tt) / PEAK, 1.2)) * hush + rush) * DT;
    }
    return t => {
      const f = clamp(t, 0, ACTS.结束) / DT, i = Math.min(N - 2, Math.floor(f));
      return tab[i] + (tab[i + 1] - tab[i]) * (f - i);
    };
  })();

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
  let SK = 0;                                   // 0 = sunset, 1 = spring; set at the top of render()
  const glow = document.createElement('canvas');
  glow.width = Math.round(W * GLOW); glow.height = Math.round(H * GLOW);
  const gctx = glow.getContext('2d');

  const band = (list, a, t) => {
    if (!list.length) return;
    for (const part of ['body', 'plume']) {
      octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H);
      for (const fl of list) clumpPass(fl, octx, part, t);
      fctx.save(); fctx.globalAlpha = a; fctx.drawImage(off, 0, 0); fctx.restore();
    }
    octx.clearRect(0, 0, W, H);
    for (const fl of list) clumpPass(fl, octx, 'white', t);
    wctx.save(); wctx.globalAlpha = a; wctx.drawImage(off, 0, 0); wctx.restore();
  };

  // A soft gold gradient over the reeds, light from the upper left, plus a shade that
  // pools at the bases. Both are clipped to the reeds by 'source-atop'.
  // SK is how far the scene has turned to spring: the low sunset wash drains away and
  // a cool green-gold light takes its place, otherwise the new green reads as olive.
  const tint = () => {
    const w = 1 - 0.86 * SK;
    fctx.save();
    fctx.globalCompositeOperation = 'source-atop';
    // a diagonal wash along the light: saturated amber up-left, nothing at the far corner
    const wash = fctx.createLinearGradient(W * 0.16, H * 0.34, W * 0.88, H * 0.94);
    wash.addColorStop(0, `rgba(255,166,46,${0.26 * w})`);
    wash.addColorStop(0.45, `rgba(255,190,96,${0.10 * w})`);
    wash.addColorStop(1, 'rgba(255,206,128,0.01)');
    fctx.fillStyle = wash; fctx.fillRect(0, 0, W, H);
    if (SK > 0.002) {
      const sp = fctx.createLinearGradient(W * 0.16, H * 0.34, W * 0.88, H * 0.94);
      sp.addColorStop(0, `rgba(196,236,120,${0.14 * SK})`);
      sp.addColorStop(1, `rgba(210,240,150,${0.01 * SK})`);
      fctx.fillStyle = sp; fctx.fillRect(0, 0, W, H);
    }
    // thicker air the further back you look
    const haze = fctx.createLinearGradient(0, H * 0.34, 0, H * 0.82);
    haze.addColorStop(0, `rgba(255,226,172,${0.20 * w})`);
    haze.addColorStop(0.5, `rgba(255,218,160,${0.06 * w})`);
    haze.addColorStop(1, 'rgba(255,214,140,0)');
    fctx.fillStyle = haze; fctx.fillRect(0, 0, W, H);
    const occl = fctx.createLinearGradient(0, H * 0.50, 0, H * 0.84);
    occl.addColorStop(0, 'rgba(122,84,28,0)');
    occl.addColorStop(0.55, `rgba(122,84,28,${0.10 * w})`);
    occl.addColorStop(1, `rgba(122,84,28,${0.22 * w})`);
    fctx.fillStyle = occl; fctx.fillRect(0, 0, W, H);
    fctx.restore();
  };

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
    // gold backlight, cooling toward a fresh lime as the field turns over
    gctx.fillStyle = `rgba(${Math.round(255 - 85 * SK)},${Math.round(178 + 40 * SK)},${Math.round(70 + 50 * SK)},0.80)`;
    gctx.fillRect(0, 0, glow.width, glow.height);
    gctx.globalCompositeOperation = 'source-over';
  }

  // one clump, drawn in both tones while the wavefront crosses it
  function clumpPass(fl, c, part, t) {
    const g = fl.gr;
    if (g < 1) reed(fl, t, c, part, 0, 1 - g);
    if (g > 0) reed(fl, t, c, part, 1, g, fl.sp);
  }

  function render(t) {
    // a clump loses its whole spike the moment the clock takes it — stems and leaves
    // stay, so the field empties down to bare stalk by the end
    const ramp = e => e <= 0 ? 0 : e < 0.55 ? e / 0.55 : 1;
    SK = ease((t - ACTS.落地) / 1.55);                 // the light turns over with the field
    for (const f of clumps) {
      f.pv = f.t0 === undefined ? 1 : 1 - ramp(t - f.t0);
      f.gr = ease((t - f.st) / 0.34);                  // gold -> green, per clump
      f.sp = grow((t - f.st - 0.18) / 0.55);           // new shoots, with a little overshoot
    }
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.globalCompositeOperation = 'source-over'; fctx.globalAlpha = 1;
    fctx.clearRect(0, 0, W, H);
    wctx.clearRect(0, 0, W, H);
    ring.forEach((b, i) => band(b.far, G.outerAlpha[i], t));
    for (const fl of inner) { clumpPass(fl, fctx, 'body', t); clumpPass(fl, fctx, 'plume', t); clumpPass(fl, wctx, 'white', t); }
    ring.forEach((b, i) => band(b.near, G.outerAlpha[i], t));
    tint(); halo(); edgeLight();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
    // the shadows change season with the field: warm brown under the gold stems,
    // a cooler grey-green under the new growth
    ctx.fillStyle = `rgba(${Math.round(138 - 44 * SK)},${Math.round(106 + 16 * SK)},${Math.round(50 + 44 * SK)},${0.13 - 0.01 * SK})`;
    ctx.fill(SHADOW);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(glow, -7, -7, W, H);
    ctx.globalAlpha = 1;
    ctx.drawImage(field, 0, 0);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(rim, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(whiteCv, 0, 0);
    // the clock fades in after the first gust; the dial stays still, only the hands move.
    // After the empty beat it falls straight down onto the ground, and the white face
    // drains out on the way so it lands as bare line work — the spring reads through it.
    const ca = clamp((t - ACTS.时钟淡入) / 0.9);
    if (CONFIG.clock && !NO_CLOCK && ca > 0) {
      // No impact: it keeps its speed, goes straight through the ground plane and is gone.
      const k = (t - ACTS.落下) / (ACTS.落地 - ACTS.落下), kc = clamp(k);
      const v1 = 3 * (CLOCK_Y1 - CLOCK_Y0);                   // speed at the ground (d/dk of k³)
      const cy = k <= 1 ? lerp(CLOCK_Y0, CLOCK_Y1, kc * kc * kc) : CLOCK_Y1 + v1 * (k - 1) * 0.22;
      const sink = ease((t - ACTS.落地) / 0.30);              // under the ground: drains out
      const face = 1 - 0.86 * ease((kc - 0.25) / 0.60);
      const land = ease((t - ACTS.落下 - 0.10) / 0.62);         // the ink deepens as it comes down
      if (sink < 1) {
        ctx.save(); ctx.globalAlpha = ca * ca * (3 - 2 * ca) * (1 - sink);
        drawClock(ctx, landX, cy, CLOCK_R * (1 - 0.10 * sink), handAt(t), 0, face, land);
        ctx.restore();
      }
    }
    // impact: two iso rings running out across the ground from under the dial
    // where it went through: the rim leaves a gold hairline on the ground that opens out
    const ie = t - ACTS.落地;
    if (ie > 0 && ie < 0.9) {
      const q = ie / 0.9, a = Math.pow(1 - q, 2);
      const rr = CLOCK_R * (1 + 0.35 * (1 - Math.pow(1 - q, 3)));
      ctx.beginPath(); ctx.ellipse(landX, landY, rr, rr * CLOCK_SQUASH, 0, 0, TAU);
      ctx.lineWidth = 1.1; ctx.strokeStyle = `rgba(201,151,0,${0.55 * a})`; ctx.stroke();
    }
    // the spring front itself: a ring running out over the ground, green right behind it
    const fb = t - ACTS.复苏;
    if (fb > 0) {
      const rr = fb * SPRING_SPEED;
      // three fine lines trailing each other instead of one fat band
      for (const [lag, w, al] of [[0, 1.3, 0.50], [16, 0.9, 0.26], [34, 0.7, 0.12]]) {
        const r = rr - lag;
        if (r <= 4 || r > 760) continue;
        const fade = 1 - ease((r - 380) / 360);           // gone by the time it leaves the field
        ctx.beginPath(); ctx.ellipse(landX, landY, r, r * CLOCK_SQUASH, 0, 0, TAU);
        ctx.lineWidth = w; ctx.strokeStyle = `rgba(30,150,66,${al * fade})`; ctx.stroke();
      }
    }
    drawPlumes(ctx, t);
  }
  return { render };
}
