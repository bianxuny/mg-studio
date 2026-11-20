// 郁金香花园 —— 画面层（沿用《坠入数字海》定稿的花园：内方区茂密不透明 · 外圈稀疏半透明）
// 脚印 = 用户「一步一脚印」SVG 原件（assets/footprints.json）；风过花海 → 四步依次踩下，脚下的花倒伏消失、脚印显现
import { rng, clamp, lerp, TAU, DEG, outCubic, inOut, ss } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { tulipShapes } from '../../core/elements/tulip.js';
import { ACTS, STEP, WIND } from './timeline.js';
import FOOT from './assets/footprints.json';

export const CONFIG = {
  flowerScale: 0.42,  // 与 digital-sea 相同
  // 内区（黑框）/ 外圈（红框）—— 世界单位，与网格同坐标；外圈三档不透明度
  garden: { inner: 31, outer: 46, innerGap: 2.5, outerGap: [6.5, 10], outerAlpha: [0.55, 0.38, 0.22] },
  footClear: 2.6,      // 踩下后脚印周围空出的范围（世界单位）
  footReach: 9,        // 脚印「前方」（向镜头方向）一起消失的距离，避免近处花遮住脚印
  footColor: '#343A3F', footAlpha: 0.85,
};

// 原稿 SVG 的菱形框 = 花园内区（黑框）：用三个角把 SVG 坐标仿射映射到世界坐标 (X, Z)
//   上角 (81.03,0.78) → (-31,-31) · 右角 (155.96,56.97) → (31,-31) · 左角 (4.77,43.15) → (-31,31)
function svgToWorld(inner) {
  const [x0, y0] = [81.0344, 0.780841], [x1, y1] = [155.96, 56.9749], [x2, y2] = [4.77249, 43.1486];
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  const ia = (y2 - y0) / det, ib = -(x2 - x0) / det, ic = -(y1 - y0) / det, id = (x1 - x0) / det;
  return (x, y) => { const dx = x - x0, dy = y - y0, s = ia * dx + ib * dy, r = ic * dx + id * dy; return [-inner + 2 * inner * s, -inner + 2 * inner * r]; };
}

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

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const G = CONFIG.garden;

  // ── 脚印：SVG → 世界坐标；每只脚（4 趾 + 1 掌）算出世界坐标里的点，用来排除花 ──
  const toW = svgToWorld(G.inner);
  const feet = [];
  for (let i = 0; i < FOOT.length; i += 5) {
    const pts = [], svg = [];
    for (const d of FOOT.slice(i, i + 5)) for (const m of d.matchAll(/(-?\d*\.?\d+)[ ,](-?\d*\.?\d+)/g)) { svg.push([+m[1], +m[2]]); pts.push(toW(+m[1], +m[2])); }
    const cX = pts.reduce((a, p) => a + p[0], 0) / pts.length, cZ = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const sx = svg.reduce((a, p) => a + p[0], 0) / svg.length, sy = svg.reduce((a, p) => a + p[1], 0) / svg.length;
    feet.push({ pts, cX, cZ, sx, sy, paths: FOOT.slice(i, i + 5).map(d => new Path2D(d)) });
  }
  // 走路顺序：从离镜头最近的一只开始，向远处走（脚尖朝向画面深处）
  const STEPS = [ACTS.第一步, ACTS.第二步, ACTS.第三步, ACTS.第四步];
  feet.slice().sort((a, b) => (b.cX + b.cZ) - (a.cX + a.cZ)).forEach((f, i) => (f.t = STEPS[i]));
  // 花长在地面上会向上挡住它「后面」的地面 → 不只脚印本身，脚印前方（X+Z 更大、更靠镜头）一段也要空出来
  const underFoot = (X, Z, foot) => foot.pts.some(([px, pz]) => {
    const dx = X - px, dz = Z - pz, fwd = (dx + dz) / Math.SQRT2, side = (dx - dz) / Math.SQRT2;
    return Math.hypot(dx, dz) < CONFIG.footClear || (fwd > 0 && fwd < CONFIG.footReach && Math.abs(side) < CONFIG.footClear * (1 - 0.35 * fwd / CONFIG.footReach));
  });
  // SVG 坐标 → 屏幕（等距投影也是仿射，合成一个 setTransform 直接画原件路径）
  const [o0x, o0y] = iso(...[toW(0, 0)].map(([X, Z]) => [X, 0, Z])[0]);
  const [o1x, o1y] = iso(...[toW(1, 0)].map(([X, Z]) => [X, 0, Z])[0]);
  const [o2x, o2y] = iso(...[toW(0, 1)].map(([X, Z]) => [X, 0, Z])[0]);
  const FOOT_M = [o1x - o0x, o1y - o0y, o2x - o0x, o2y - o0y, o0x, o0y];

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

  // ── 每朵花：被哪一步踩掉（-1 = 不会）；哪些步会把它推开（距离、方向）──
  const sideOf = (f, ft) => Math.sign(iso(f.X, 0, f.Z)[0] - iso(ft.cX, 0, ft.cZ)[0]) || 1;   // 屏幕上远离脚印的一侧
  for (const f of flowers) {
    f.foot = feet.findIndex(ft => underFoot(f.X, f.Z, ft));
    if (f.foot >= 0) {
      const ft = feet[f.foot], d = Math.hypot(f.X - ft.cX, f.Z - ft.cZ);
      f.gone = ft.t + clamp(d / 9) * STEP.foldSpread;          // 中心先倒，边缘后倒
      f.dir = sideOf(f, ft);
    } else f.gone = Infinity;
    f.pushes = f.foot >= 0 ? [] : feet.map(ft => {
      const d = Math.hypot(f.X - ft.cX, f.Z - ft.cZ);
      if (d > STEP.pushRadius) return null;
      const k = Math.pow(1 - d / STEP.pushRadius, 0.8);
      return { t: ft.t + d * STEP.pushWave, amp: STEP.push * k * sideOf(f, ft), pre: ft.t - STEP.anticip };
    }).filter(Boolean);
  }
  // 风：前沿按屏幕横坐标从左扫到右；对 GSAP 的 wind 采样器二分出每朵花的到达时刻
  const xs = flowers.map(f => iso(f.X, 0, f.Z)[0]), xMin = Math.min(...xs), xMax = Math.max(...xs), wr = rng(57);
  flowers.forEach((f, i) => {
    const target = (xs[i] - xMin) / (xMax - xMin);
    let a = ACTS.风过, b = ACTS.余波;
    for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (F.wind(m) < target) a = m; else b = m; }
    f.tw = (a + b) / 2 + (wr() - 0.5) * 0.08;
    f.wk = (0.8 + wr() * 0.4) * (f.ring ? 0.8 : 1);
  });
  console.log('[steps] flowers under feet', flowers.filter(f => f.foot >= 0).length);

  function tulip(fl, t, c) {
    const sh = shape(fl.o, fl.bend, fl.stem, fl.tone), [gx, gy] = sh.ground;
    const [x, y] = iso(fl.X, 0, fl.Z), k = CONFIG.flowerScale * u * fl.s;
    // 风过：弯腰 → 回弹 → 衰减
    const ew = t - fl.tw;
    const gust = ew > 0 ? WIND.lean * fl.wk * Math.exp(-ew * WIND.damp) * Math.sin(ew * WIND.spring) : 0;
    // 被踩：向外倒伏、同时缩短沉下，最后 30% 才淡出（柔和，不是一下子没了）
    const g = inOut(clamp((t - fl.gone) / STEP.fold)); if (g >= 1) return;
    const fold = g * STEP.foldLean * (fl.dir || 0), alpha = 1 - ss(clamp((g - 0.7) / 0.3));
    // 被推：落脚前微微让开（预兆）→ 波纹到达时被推开 → 一圈圈回弹
    let push = 0;
    for (const p of fl.pushes) {
      push += 0.18 * p.amp * ss(clamp((t - p.pre) / STEP.anticip)) * (1 - ss(clamp((t - p.t) / 0.25)));
      const e = t - p.t; if (e > 0) push += p.amp * Math.exp(-e * STEP.pushDamp) * Math.sin(e * STEP.pushFreq);
    }
    const sway = 0.6 * Math.sin(t * 1.3 + fl.ph) + gust + push + fold;
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(sway * DEG); c.scale(k * lerp(1, 0.75, g), k * lerp(1, 0.25, g)); c.translate(-gx, -gy);
    for (const g of ['leafL', 'stem', 'leafR', 'inner', 'back', 'sideL', 'sideR', 'front']) for (const p of sh.groups[g] || []) {
      if (p.stroke) { c.globalAlpha = alpha * (p.opacity ?? 1); c.strokeStyle = p.stroke; c.lineWidth = p.width; c.lineCap = 'round'; c.stroke(p.path); c.globalAlpha = alpha; }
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
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
    // 脚印（贴地，原件路径）
    for (const ft of feet) {
      const k = outCubic(clamp((t - ft.t - STEP.pressDelay) / STEP.press)); if (k <= 0) continue;
      const sc = lerp(1.06, 1, k);   // 从略大压到原尺寸 = 踩实的感觉（随花倒伏同步显现）
      ctx.save(); ctx.setTransform(...FOOT_M); ctx.translate(ft.sx, ft.sy); ctx.scale(sc, sc); ctx.translate(-ft.sx, -ft.sy);
      ctx.globalAlpha = CONFIG.footAlpha * k; ctx.fillStyle = CONFIG.footColor;
      for (const p of ft.paths) ctx.fill(p);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    ring.forEach((b, i) => band(b.far, G.outerAlpha[i], t));
    for (const fl of inner) tulip(fl, t, ctx);
    ring.forEach((b, i) => band(b.near, G.outerAlpha[i], t));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render };
}
