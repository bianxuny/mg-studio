// 芦苇荡 —— 画面层（完全沿用《郁金香花园》02：内方区茂密不透明 · 外圈稀疏半透明）
// 结构、密度、风过、四步的节奏全部与 02 一致，只做两处改动：
//   ① 郁金香换成芦苇丛（绿色秆叶 + 金褐色花穗，IBM Carbon 色板）
//   ② 不画脚印 —— 脚下与周围的芦苇照样倒伏、被推开，但地面上不留印子
import { rng, clamp, lerp, TAU, DEG, outCubic, inOut, ss } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { reedClump } from './reed.js';
import { ACTS, STEP, WIND } from './timeline.js';
import FOOT from './assets/footprints.json';

export const CONFIG = {
  reedScale: 0.46,     // 与 02 的 flowerScale 同量级；芦苇的局部高度更大，所以看起来更高
  garden: { inner: 31, outer: 46, innerGap: 2.5, outerGap: [6.5, 10], outerAlpha: [0.55, 0.38, 0.22] },
  footClear: 2.6,      // 落脚点周围空出的范围（世界单位）
  footReach: 9,        // 落脚点「前方」（向镜头方向）一起倒伏的距离
};

// 原稿 SVG 的菱形框 = 花园内区：用三个角把 SVG 坐标仿射映射到世界坐标 (X, Z)
function svgToWorld(inner) {
  const [x0, y0] = [81.0344, 0.780841], [x1, y1] = [155.96, 56.9749], [x2, y2] = [4.77249, 43.1486];
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  const ia = (y2 - y0) / det, ib = -(x2 - x0) / det, ic = -(y1 - y0) / det, id = (x1 - x0) / det;
  return (x, y) => { const dx = x - x0, dy = y - y0, s = ia * dx + ib * dy, r = ic * dx + id * dy; return [-inner + 2 * inner * s, -inner + 2 * inner * r]; };
}

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const G = CONFIG.garden;

  // ── 落点：仍然沿用 02 的脚印原点，只用来决定哪里的芦苇倒伏、哪里被推开（不画出来）──
  const toW = svgToWorld(G.inner);
  const feet = [];
  for (let i = 0; i < FOOT.length; i += 5) {
    const pts = [];
    for (const d of FOOT.slice(i, i + 5)) for (const m of d.matchAll(/(-?\d*\.?\d+)[ ,](-?\d*\.?\d+)/g)) pts.push(toW(+m[1], +m[2]));
    const cX = pts.reduce((a, p) => a + p[0], 0) / pts.length, cZ = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    feet.push({ pts, cX, cZ });
  }
  const STEPS = [ACTS.第一步, ACTS.第二步, ACTS.第三步, ACTS.第四步];
  feet.slice().sort((a, b) => (b.cX + b.cZ) - (a.cX + a.cZ)).forEach((f, i) => (f.t = STEPS[i]));
  const underFoot = (X, Z, foot) => foot.pts.some(([px, pz]) => {
    const dx = X - px, dz = Z - pz, fwd = (dx + dz) / Math.SQRT2, side = (dx - dz) / Math.SQRT2;
    return Math.hypot(dx, dz) < CONFIG.footClear || (fwd > 0 && fwd < CONFIG.footReach && Math.abs(side) < CONFIG.footClear * (1 - 0.35 * fwd / CONFIG.footReach));
  });

  // ── 芦苇的位置：内区按最小间距密铺，外圈越往外越疏（与 02 同一套采样、同一 seed）──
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
  })).sort((a, b) => (a.X + a.Z) - (b.X + b.Z));   // 远 → 近
  const inner = clumps.filter(f => f.band < 0);
  const ring = [0, 1, 2].map(b => ({ far: clumps.filter(f => f.band === b && f.X + f.Z < 0), near: clumps.filter(f => f.band === b && f.X + f.Z >= 0) }));
  console.log('[reed] inner', inner.length, 'ring', clumps.length - inner.length);

  // ── 每丛芦苇：在哪一步倒伏；哪些步会把它推开（距离、方向）──
  const sideOf = (f, ft) => Math.sign(iso(f.X, 0, f.Z)[0] - iso(ft.cX, 0, ft.cZ)[0]) || 1;
  for (const f of clumps) {
    f.foot = feet.findIndex(ft => underFoot(f.X, f.Z, ft));
    if (f.foot >= 0) {
      const ft = feet[f.foot], d = Math.hypot(f.X - ft.cX, f.Z - ft.cZ);
      f.gone = ft.t + clamp(d / 9) * STEP.foldSpread;
      f.dir = sideOf(f, ft);
    } else f.gone = Infinity;
    f.pushes = f.foot >= 0 ? [] : feet.map(ft => {
      const d = Math.hypot(f.X - ft.cX, f.Z - ft.cZ);
      if (d > STEP.pushRadius) return null;
      const k = Math.pow(1 - d / STEP.pushRadius, 0.8);
      return { t: ft.t + d * STEP.pushWave, amp: STEP.push * k * sideOf(f, ft), pre: ft.t - STEP.anticip };
    }).filter(Boolean);
  }
  // 风：前沿按屏幕横坐标从左扫到右
  const xs = clumps.map(f => iso(f.X, 0, f.Z)[0]), xMin = Math.min(...xs), xMax = Math.max(...xs), wr = rng(57);
  clumps.forEach((f, i) => {
    const target = (xs[i] - xMin) / (xMax - xMin);
    let a = ACTS.风过, b = ACTS.余波;
    for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (F.wind(m) < target) a = m; else b = m; }
    f.tw = (a + b) / 2 + (wr() - 0.5) * 0.08;
    f.wk = (0.8 + wr() * 0.4) * (f.ring ? 0.8 : 1);
  });
  console.log('[steps] clumps folded', clumps.filter(f => f.foot >= 0).length);

  function reed(fl, t, c) {
    const sh = reedClump(fl.v, fl.toneSel);
    const [x, y] = iso(fl.X, 0, fl.Z), k = CONFIG.reedScale * u * fl.s;
    const ew = t - fl.tw;
    const gust = ew > 0 ? WIND.lean * fl.wk * Math.exp(-ew * WIND.damp) * Math.sin(ew * WIND.spring) : 0;
    const gf = inOut(clamp((t - fl.gone) / STEP.fold));
    // 没有脚印，所以倒下的芦苇要长回来：倒伏 × 恢复
    const gr = inOut(clamp((t - fl.gone - STEP.fold - STEP.recoverGap) / STEP.recover));
    const g = gf * (1 - gr);
    if (g >= 1) return;
    const fold = g * STEP.foldLean * (fl.dir || 0), alpha = 1 - ss(clamp((g - 0.7) / 0.3));
    let push = 0;
    for (const p of fl.pushes) {
      push += 0.18 * p.amp * ss(clamp((t - p.pre) / STEP.anticip)) * (1 - ss(clamp((t - p.t) / 0.25)));
      const e = t - p.t; if (e > 0) push += p.amp * Math.exp(-e * STEP.pushDamp) * Math.sin(e * STEP.pushFreq);
    }
    // 随风摆动：三层不同频率的正弦叠加 —— 慢的整片起伏、中速的行波、快的细碎抖动；
    // 相位里带上 X+Z，邻近的芦苇错开，整片像一层层推过去
    const wave = (fl.X + fl.Z) * 0.16;
    const idle = fl.wk * (
      2.4 * Math.sin(t * 1.05 + fl.ph) +
      1.5 * Math.sin(t * 0.55 + fl.ph * 1.7 + wave) +
      0.9 * Math.sin(t * 2.30 + fl.ph * 2.1 - wave * 1.7)
    );
    const sway = idle + gust + push + fold;
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(sway * DEG); c.scale(k * lerp(1, 0.75, g), k * lerp(1, 0.25, g));
    c.lineCap = 'round';
    for (const b of sh.batches) { c.strokeStyle = b.stroke; c.lineWidth = b.width; c.stroke(b.path); }
    c.restore(); c.globalAlpha = 1;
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
    // 没有脚印：地面保持干净
    ring.forEach((b, i) => band(b.far, G.outerAlpha[i], t));
    for (const fl of inner) reed(fl, t, ctx);
    ring.forEach((b, i) => band(b.near, G.outerAlpha[i], t));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render };
}
