// 郁金香花园 —— 画面层（沿用《坠入数字海》定稿的花园：内方区茂密不透明 · 外圈稀疏半透明）
import { rng, clamp, lerp, TAU, DEG, gauss } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { tulipShapes } from '../../core/elements/tulip.js';

export const CONFIG = {
  flowerScale: 0.42,  // 与 digital-sea 相同
  // 内区（黑框）/ 外圈（红框）—— 世界单位，与网格同坐标；外圈三档不透明度
  garden: { inner: 31, outer: 46, innerGap: 2.5, outerGap: [6.5, 10], outerAlpha: [0.55, 0.38, 0.22] },
};

const shapeCache = new Map();
function shape(o, bend, stem, tone) {
  const key = `${o}|${bend}|${stem}|${tone}`;
  if (!shapeCache.has(key)) {
    const T = tulipShapes(o, { bend, stem, tone }), groups = {};
    for (const p of T.parts) (groups[p.layer] ||= []).push({ ...p, path: new Path2D(p.d) });
    shapeCache.set(key, { ...T, groups });
  }
  return shapeCache.get(key);
}

export async function createScene(canvas, S) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const G = CONFIG.garden;

  // ── 花的位置：内区按最小间距密铺，外圈越往外越疏 ──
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
  const flowers = pts.map(p => {
    const v = rg();
    return { ...p, o: p.ring ? (v < 0.35 ? 0 : v < 0.7 ? 0.5 : 1) : (v < 0.12 ? 0 : v < 0.42 ? 0.5 : 1),
      s: (0.74 + rg() * 0.26) * (p.ring ? 0.85 : 1), bend: Math.round((rg() - 0.5) * 8) / 5, stem: [0.85, 0.95, 1.05, 1.15][Math.floor(rg() * 4)],
      tone: rg() < 0.2 ? 1 : rg() < 0.25 ? -1 : 0, ph: rg() * TAU, band: p.ring ? Math.min(2, Math.floor(p.kr * 3)) : -1 };
  }).sort((a, b) => (a.X + a.Z) - (b.X + b.Z));   // 远 → 近
  const inner = flowers.filter(f => f.band < 0);
  const ring = [0, 1, 2].map(b => ({ far: flowers.filter(f => f.band === b && f.X + f.Z < 0), near: flowers.filter(f => f.band === b && f.X + f.Z >= 0) }));
  console.log('[garden] inner', inner.length, 'ring', flowers.length - inner.length);

  function tulip(fl, t, c) {
    const sh = shape(fl.o, fl.bend, fl.stem, fl.tone), [gx, gy] = sh.ground;
    const [x, y] = iso(fl.X, 0, fl.Z), k = CONFIG.flowerScale * u * fl.s;
    const sway = 0.6 * Math.sin(t * 1.3 + fl.ph);           // 与 digital-sea 结尾相同的微风
    c.save(); c.globalAlpha = 1; c.translate(x, y); c.rotate(sway * DEG); c.scale(k, k); c.translate(-gx, -gy);
    for (const g of ['leafL', 'stem', 'leafR', 'inner', 'back', 'sideL', 'sideR', 'front']) for (const p of sh.groups[g] || []) {
      if (p.stroke) { c.globalAlpha = p.opacity ?? 1; c.strokeStyle = p.stroke; c.lineWidth = p.width; c.lineCap = 'round'; c.stroke(p.path); c.globalAlpha = 1; }
      else { c.fillStyle = p.fill; c.fill(p.path); }
    }
    c.restore();
  }

  const off = document.createElement('canvas'); off.width = W; off.height = H; const octx = off.getContext('2d');
  const band = (list, a, t) => {
    if (!list.length) return;
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H); octx.setTransform(ctx.getTransform());
    for (const fl of list) tulip(fl, t, octx);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.drawImage(off, 0, 0); ctx.restore();
  };

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    const z = S.zoom, fx = W / 2, fy = H * 0.58;
    ctx.translate(fx, fy); ctx.scale(z, z); ctx.translate(-fx, -fy);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
    ring.forEach((b, i) => band(b.far, G.outerAlpha[i], t));
    for (const fl of inner) tulip(fl, t, ctx);
    ring.forEach((b, i) => band(b.near, G.outerAlpha[i], t));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render };
}
