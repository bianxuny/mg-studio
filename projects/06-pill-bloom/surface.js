// 药丸表皮（3D 胶囊）采样 + 「沿表面法线生长」的郁金香绘制
// 胶囊几何取自 01 的 Figma 药丸原件：轴线倾斜 8°（右端偏下），圆柱段长 24.14，半径 6.3（Figma 单位），中心 = PILL.center
// 坐标：t 沿轴（右为正）、y 沿「上法线」、z 朝向观众（>0 在前面，可见）
import { rng, lerp, TAU, DEG } from '../../core/math.js';
import { tulipShapes } from '../../core/elements/tulip.js';

export const CAPSULE = { Lc: 24.14, r: 6.3, angle: 8 };
const A = [Math.cos(CAPSULE.angle * DEG), Math.sin(CAPSULE.angle * DEG)];     // 轴方向（屏幕）
const N = [Math.sin(CAPSULE.angle * DEG), -Math.cos(CAPSULE.angle * DEG)];    // 上法线（屏幕）

/**
 * 在胶囊表面撒点（按面积均匀 + 密度函数 + 最小间距）
 * density(n) → 0–1：n = { nt, ny, nz } 为表面法线；越大越密
 */
export function sampleCapsule({ minD = 1.7, density = () => 1, seed = 5, seamGap = 0.7, tries = 80000 } = {}) {
  const { Lc, r } = CAPSULE, h = Lc / 2;
  const aCyl = TAU * r * Lc, aCap = 2 * TAU * r * r;
  const R = rng(seed), pts = [];
  for (let k = 0; k < tries; k++) {
    let t, nt, ny, nz;
    if (R() * (aCyl + aCap) < aCyl) {
      t = (R() - 0.5) * Lc; const ph = R() * TAU; nt = 0; ny = Math.cos(ph); nz = Math.sin(ph);
      if (Math.abs(t) < seamGap) continue;                     // 接缝处留一道空隙
    } else {
      let x, y, z, d; do { x = R() * 2 - 1; y = R() * 2 - 1; z = R() * 2 - 1; d = Math.hypot(x, y, z); } while (d > 1 || d < 1e-3);
      nt = x / d; ny = y / d; nz = z / d; t = (nt >= 0 ? h : -h) + r * nt;
    }
    const n = { nt, ny, nz }, dn = density(n);
    if (dn <= 0.01 || R() > dn) continue;
    const md = minD / Math.sqrt(Math.max(dn, 0.15));
    const p = { t, y: r * ny, z: r * nz, ...n, md };
    if (pts.some(q => (q.t - p.t) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 < ((q.md + md) / 2) ** 2)) continue;
    pts.push(p);
  }
  return pts;
}

// 表面点 → 屏幕：C = 药丸中心（屏幕），k = 每 Figma 单位的像素
export function project(p, C, k) {
  const x = C[0] + k * (p.t * A[0] + p.y * N[0]), y = C[1] + k * (p.t * A[1] + p.y * N[1]);
  const vx = p.nt * A[0] + p.ny * N[0], vy = p.nt * A[1] + p.ny * N[1];
  return { x, y, f: Math.hypot(p.nt, p.ny), ang: Math.atan2(vy, vx) };   // f = 法线在屏幕上的投影长度（1 = 侧面，0 = 正对观众）
}

const cache = new Map();
function shape(o, bend, stem, tone) {
  const key = `${o}|${bend}|${stem}|${tone}`;
  if (!cache.has(key)) {
    const T = tulipShapes(o, { bend, stem, tone });
    cache.set(key, { ...T, paths: T.parts.map(p => ({ ...p, path: new Path2D(p.d) })) });
  }
  return cache.get(key);
}

/**
 * 沿屏幕方向 ang（法线投影）画一朵郁金香，根在 (x, y)
 * f：透视缩短（朝向观众的花茎变短，花头保持一定大小）
 */
export function drawTulipAlong(ctx, fl, x, y, ang, f, kt) {
  const sh = shape(fl.o, fl.bend, fl.stem, fl.tone), [gx, gy] = sh.ground;
  const sy = lerp(0.42, 1, f);
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang + Math.PI / 2); ctx.scale(kt, kt * sy); ctx.translate(-gx, -gy);
  for (const p of sh.paths) {
    if (p.stroke) { ctx.globalAlpha = p.opacity ?? 1; ctx.strokeStyle = p.stroke; ctx.lineWidth = p.width; ctx.lineCap = 'round'; ctx.stroke(p.path); ctx.globalAlpha = 1; }
    else { ctx.fillStyle = p.fill; ctx.fill(p.path); }
  }
  ctx.restore();
}
