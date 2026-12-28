// 肋骨圣诞树 —— 12 层肋骨按锥形堆成树，脊柱当树干
//
// 用的是和 19 号「胸廓」同一套做法：每层一对肋骨，从脊柱向外、向前扫成一个枝；
// 只是宽度曲线翻过来了（底最宽、顶收窄），绕行角度收到 0.56π（枝张开而不合拢），
// 肋软骨与胸骨全部去掉 —— 那些会把树封成一个桶。
// 只做 Canvas 2D 平涂：3D 数学只算顶点与法线，落笔按面朝向分三档灰 + 深灰轮廓。
import { clamp, lerp, TAU } from '../../core/math.js';
import { P3 } from '../../core/elements/boneframe.js';

export const TREE = {
  tiers: 12,
  top: 50,          // 最上层肋骨的高度（世界单位）
  gap: 3.75,        // 层间距
  wmax: 26,         // 最宽层（最底）的半宽
  th: 0.56,         // 绕行角度（× π）：枝张开到侧前方就收住，不合拢
  v0: -3.0,         // 树干在体坐标的 v
  vE: 9.0,          // 枝端的前后位置
  trunkBase: -1.5,
  trunkTopPad: 5.5,
};
const TRUNK_R = [2.00, 1.00];

const n3 = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const CS6 = [[1, 0], [0.5, 0.87], [-0.5, 0.87], [-1, 0], [-0.5, -0.87], [0.5, -0.87]];
const CS8 = [[1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71], [0, -1], [0.71, -0.71]];
const prof = (arr, s) => {
  const x = clamp(s) * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(x));
  return lerp(arr[i], arr[i + 1], x - i);
};

function loft(rings) {
  const tris = [], n = rings[0].length;
  for (let k = 0; k < rings.length - 1; k++) {
    const A = rings[k], B = rings[k + 1];
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      tris.push([A[j], A[j2], B[j2]], [A[j], B[j2], B[j]]);
    }
  }
  const f = rings[0], l = rings[rings.length - 1];
  for (let j = 1; j < n - 1; j++) {
    tris.push([f[0], f[j + 1], f[j]]);
    tris.push([l[0], l[j], l[j + 1]]);
  }
  return tris;
}

// B = 近似竖直（宽的方向），R = 径向（厚的方向）
function sweep(centers, hw, ht, { cs = CS6 } = {}) {
  const rings = [];
  for (let k = 0; k < centers.length; k++) {
    const p = centers[k];
    const p0 = centers[Math.max(0, k - 1)], p1 = centers[Math.min(centers.length - 1, k + 1)];
    const T = n3([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
    let R = n3([p[0], 0, p[2]]);
    if (Math.abs(R[0]) < 1e-6 && Math.abs(R[2]) < 1e-6) R = [1, 0, 0];
    let B = n3(crs(T, R));
    if (Math.hypot(B[0], B[1], B[2]) < 0.2) B = [0, 1, 0];
    const w = typeof hw === 'function' ? hw(k) : hw;
    const t = typeof ht === 'function' ? ht(k) : ht;
    rings.push(cs.map(([a, b]) => [
      p[0] + B[0] * w * a + R[0] * t * b,
      p[1] + B[1] * w * a + R[1] * t * b,
      p[2] + B[2] * w * a + R[2] * t * b,
    ]));
  }
  return loft(rings);
}

function stackY(stations, cs = CS8) {
  const rings = stations.map(({ y, u = 0, v = 0, hw, hd }) =>
    cs.map(([a, b]) => P3(u + a * hw, y, v + b * hd)));
  return loft(rings);
}

function orient(tris) {
  if (!tris.length) return;
  let cx = 0, cy = 0, cz = 0, n = 0;
  for (const t of tris) for (const q of t) { cx += q[0]; cy += q[1]; cz += q[2]; n++; }
  cx /= n; cy /= n; cz /= n;
  for (const t of tris) {
    const [A, B, C] = t;
    const nn = crs([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [C[0] - A[0], C[1] - A[1], C[2] - A[2]]);
    const fx = (A[0] + B[0] + C[0]) / 3 - cx, fy = (A[1] + B[1] + C[1]) / 3 - cy, fz = (A[2] + B[2] + C[2]) / 3 - cz;
    if (nn[0] * fx + nn[1] * fy + nn[2] * fz < 0) { t[1] = C; t[2] = B; }
  }
}

// ── 锥形：第 i 层（0 = 顶）的半宽 ──
export const yOf = i => TREE.top - TREE.gap * i;
export const wOf = i => TREE.wmax * (0.14 + 0.86 * Math.pow(i / (TREE.tiers - 1), 0.72));

// ── 一根枝条的中心线（世界坐标，未落地）──
function ribCurve(i, side) {
  const N = 16, y0 = yOf(i), W = wOf(i);
  const th = TREE.th * Math.PI;
  const drop = 0.9 + W * 0.075;                 // 越长的枝垂得越多
  const pts = [];
  for (let k = 0; k <= N; k++) {
    const s = k / N, a = th * s;
    const u = 1.5 + (W - 1.5) * Math.sin(a);
    const v = lerp(TREE.v0, TREE.vE, (1 - Math.cos(a)) / 2);
    const y = y0 - drop * Math.pow(s, 1.5);
    pts.push(P3(side * u, y, v));
  }
  return pts;
}

export function xmasMesh() {
  const groups = [];

  // ── 树干：脊柱，带椎体式的节节鼓起 ──
  {
    const st = [];
    const M = 40;
    for (let k = 0; k <= M; k++) {
      const t = k / M;
      const y = lerp(TREE.trunkBase, TREE.top + TREE.trunkTopPad, t);
      let r = lerp(TRUNK_R[0], TRUNK_R[1], Math.pow(t, 0.85));
      // 每层一个鼓起，像堆起来的椎体
      const ph = ((y - yOf(TREE.tiers - 1)) / TREE.gap) % 1;
      r *= 1 + 0.13 * Math.pow(0.5 + 0.5 * Math.cos(TAU * (ph < 0 ? ph + 1 : ph)), 6);
      st.push({ y, v: TREE.v0, hw: r, hd: r * 0.92 });
    }
    groups.push({ name: 'trunk', tris: stackY(st) });
  }

  // ── 12 层枝条 ──
  const lines = [];
  for (let i = 0; i < TREE.tiers; i++) {
    for (const side of [-1, 1]) {
      const pts = ribCurve(i, side);
      const N = pts.length - 1;
      groups.push({
        name: 'rib',        // 藤模块按 'rib' 找骨面（与 19 号同一套约定）
        tier: i, side,
        tris: sweep(
          pts,
          k => prof([1.38, 1.18, 0.96, 0.72, 0.50], k / N),
          k => prof([0.60, 0.53, 0.45, 0.36, 0.23], k / N),
          { cs: CS6 },
        ),
      });
      lines.push({ rib: i, side, pts, cart: pts });
    }
  }

  for (const g of groups) orient(g.tris);

  // ── 落地：最低点站在网格平面 y ≈ 0.8 ──
  const verts = new Set();
  for (const g of groups) for (const t of g.tris) for (const q of t) verts.add(q);
  let minY = Infinity;
  for (const q of verts) if (q[1] < minY) minY = q[1];
  const dy = 0.8 - minY;
  for (const q of verts) q[1] += dy;
  for (const l of lines) for (const q of l.pts) q[1] += dy;
  for (const l of lines) l.cart = l.pts;

  const star = P3(0, TREE.top + TREE.trunkTopPad + 3.2, TREE.v0);
  star[1] += dy;

  return { groups, lines, star };
}
