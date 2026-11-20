// 花园：与 02-tulip-garden 相同的布局与郁金香（内方区密不透明 · 外圈疏半透明），去掉脚印
// 这里只负责「位置 + 画一朵花」，花头/茎叶可分别控制，供吹散动画使用
import { rng, clamp, lerp, TAU, DEG } from '../../core/math.js';
import { tulipShapes } from '../../core/elements/tulip.js';

export const GARDEN = { inner: 31, outer: 46, innerGap: 2.5, outerGap: [6.5, 10], outerAlpha: [0.55, 0.38, 0.22], flowerScale: 0.42 };

const cache = new Map();
export function shape(o, bend, stem, tone) {
  const key = `${o}|${bend}|${stem}|${tone}`;
  if (!cache.has(key)) {
    const T = tulipShapes(o, { bend, stem, tone }), groups = {};
    for (const p of T.parts) (groups[p.layer] ||= []).push({ ...p, path: new Path2D(p.d) });
    cache.set(key, { ...T, groups });
  }
  return cache.get(key);
}

export function layoutGarden() {
  const G = GARDEN, rg = rng(31), pts = [], CELL = 10, cell = new Map();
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
  return pts.map(p => {
    const v = rg();
    return { ...p, o: p.ring ? (v < 0.35 ? 0 : v < 0.7 ? 0.5 : 1) : (v < 0.12 ? 0 : v < 0.42 ? 0.5 : 1),
      s: (0.74 + rg() * 0.26) * (p.ring ? 0.85 : 1), bend: Math.round((rg() - 0.5) * 8) / 5, stem: [0.85, 0.95, 1.05, 1.15][Math.floor(rg() * 4)],
      tone: rg() < 0.2 ? 1 : rg() < 0.25 ? -1 : 0, ph: rg() * TAU, band: p.ring ? Math.min(2, Math.floor(p.kr * 3)) : -1 };
  }).sort((a, b) => (a.X + a.Z) - (b.X + b.Z));   // 远 → 近
}

// 画一朵：head = 花头不透明度（0 = 外层花瓣已被吹走），bud = 残留花苞的大小（0–1），green = 茎叶不透明度，sway = 倾斜角（度）
// 外层花瓣吹走后，茎顶留一个小花苞（郁金香花苞形 o=0，深一级色阶）—— 让人还认得出是郁金香
export const BUD = { scale: 0.75, tone: -1 };
export function drawFlower(c, fl, iso, u, { head = 1, bud = 0, green = 1, sway = 0 } = {}) {
  if (head <= 0.004 && green <= 0.004 && bud <= 0.004) return;
  const sh = shape(fl.o, fl.bend, fl.stem, fl.tone), [gx, gy] = sh.ground;
  const [x, y] = iso(fl.X, 0, fl.Z), k = GARDEN.flowerScale * u * fl.s;
  c.save(); c.translate(x, y); c.rotate(sway * DEG); c.scale(k, k); c.translate(-gx, -gy);
  const fill = (g, a) => {
    if (a <= 0.004) return;
    for (const p of sh.groups[g] || []) {
      if (p.stroke) { c.globalAlpha = a * (p.opacity ?? 1); c.strokeStyle = p.stroke; c.lineWidth = p.width; c.lineCap = 'round'; c.stroke(p.path); }
      else { c.globalAlpha = a; c.fillStyle = p.fill; c.fill(p.path); }
    }
  };
  for (const g of ['leafL', 'stem', 'leafR']) fill(g, green);
  if (bud > 0.004) {   // 残留花苞：与花头同一底点（局部原点 = 花托），缩放后画花苞形
    const b = shape(0, fl.bend, fl.stem, BUD.tone);
    c.save(); c.scale(BUD.scale * bud, BUD.scale * bud);
    for (const g of ['back', 'sideL', 'sideR', 'front']) for (const p of b.groups[g] || []) {
      if (p.stroke) continue;
      c.globalAlpha = green; c.fillStyle = p.fill; c.fill(p.path);   // 外圈半透明时跟随茎叶透明度
    }
    c.restore();
  }
  for (const g of ['inner', 'back', 'sideL', 'sideR', 'front']) fill(g, head);
  c.restore(); c.globalAlpha = 1;
}
