// ════════════════════════════════════════════════════════════════
//  锁链：环环相扣的 3D 环（第一版的手感）
//  · 每节环是一个空间圆：c + R·(cosθ·T + sinθ·N)。T = 链条切向，
//    N = 与 T 垂直的两个方向之一，相邻两节交替 → 互相穿过对方的孔
//  · 正交投影；按「每一小段的深度」排序绘制 → 环与环、链与链的遮挡天然正确
//  · 颜色照项目规则：petalTones(原色) 两档 + 按深度改透明度；不描边高光、不做渐变
// ════════════════════════════════════════════════════════════════
import { TAU } from '../../core/math.js';
import { petalTones } from '../../core/elements/petal.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const lerp01 = (a, b, k) => a + (b - a) * (k < 0 ? 0 : k > 1 ? 1 : k);
export const rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };

const rgbOf = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

// 沿一条 3D 折线排链节：pts = [[x,y,z], …]（密集采样）
export function makePathChain(pts, { R = 60, gap = 1.58 } = {}) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + len(sub(pts[i], pts[i - 1])));
  const total = L[L.length - 1];
  let k = 0;
  const at = s => {
    const t = s < 0 ? 0 : s > total ? total : s;
    while (k < L.length - 2 && L[k + 1] < t) k++;
    return lerp3(pts[k], pts[k + 1], (t - L[k]) / Math.max(1e-6, L[k + 1] - L[k]));
  };
  const pitch = R * gap, out = [];
  for (let i = 0, s = 0; s <= total; i++, s += pitch) {
    const c = at(s);
    const T = nrm(sub(at(s + 2), at(Math.max(0, s - 2))));
    const ref = Math.abs(T[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const U = nrm(cross(T, ref)), V = nrm(cross(T, U));
    out.push({ c, T, N: i % 2 ? V : U, R, a: 1, s });      // s = 沿链的弧长（生长按它推进）
  }
  return out;
}

/**
 * drawLinks(ctx, { chains, tube, el, az, base, ox, oy, scale })
 *   chains: [{ links, spin }] —— spin 固定传 0（这个项目不旋转）
 *   el/az:  相机仰角 / 方位角（弧度）
 *   ox/oy:  世界原点的屏幕位置
 */
export function drawLinks(ctx, { chains, tube, el, az = 0, seg = 28, base = '#697077',
                                ox = 0, oy = 0, scale = 1, alpha = 1 }) {
  const ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(az), sa = Math.sin(az);
  // 光（世界坐标，指向光源）：左上偏前；只用来决定每一段是亮面还是原色
  const LN = Math.hypot(-0.42, 0.66, 0.62), LX = -0.42 / LN, LY = 0.66 / LN, LZ = 0.62 / LN;
  const T2 = petalTones(base), LO = rgbOf(T2.lo), HI = rgbOf(T2.hi);
  const items = [];
  let dmin = Infinity, dmax = -Infinity;

  for (const { links, spin = 0 } of chains) {
    for (const L of links) {
      if (L.a <= 0.002) continue;
      const c = rotY(L.c, spin), T = rotY(L.T, spin), N = rotY(L.N, spin);
      const pts = [], lit = [];
      for (let i = 0; i < seg; i++) {
        const th = (i / seg) * TAU, ct = Math.cos(th), st = Math.sin(th);
        const n = [T[0] * ct + N[0] * st, T[1] * ct + N[1] * st, T[2] * ct + N[2] * st];
        const p = add(c, mul(n, L.R));
        const x1 = p[0] * ca + p[2] * sa, z1 = -p[0] * sa + p[2] * ca;
        pts.push([x1, -(p[1] * ce - z1 * se), p[1] * se + z1 * ce]);
        lit.push(n[0] * LX + n[1] * LY + n[2] * LZ);
      }
      for (let i = 0; i < seg; i++) {
        const a = pts[i], b = pts[(i + 1) % seg], d = (a[2] + b[2]) / 2;
        if (d < dmin) dmin = d; if (d > dmax) dmax = d;
        items.push({ ax: ox + a[0] * scale, ay: oy + a[1] * scale, bx: ox + b[0] * scale, by: oy + b[1] * scale,
          d, lit: (lit[i] + lit[(i + 1) % seg]) / 2, a: L.a });
      }
    }
  }
  items.sort((p, q) => p.d - q.d);                              // 远的先画

  const w = 2 * tube * scale;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of items) {
    const u = dmax > dmin ? (s.d - dmin) / (dmax - dmin) : 1;    // 0 远 → 1 近
    const k = lerp01(0, 1, (s.lit + 0.15) / 1.15);              // 朝光的段偏亮面
    ctx.globalAlpha = alpha * s.a * lerp01(0.45, 1, u);         // 远淡近实只改透明度
    ctx.strokeStyle = `rgb(${LO[0] + (HI[0] - LO[0]) * k | 0},${LO[1] + (HI[1] - LO[1]) * k | 0},${LO[2] + (HI[2] - LO[2]) * k | 0})`;
    ctx.lineWidth = w * lerp01(0.92, 1.06, u);
    ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
