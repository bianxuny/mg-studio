// 胸廓 —— 解剖版网格（照着 Fab「Anatomy human rib cage」的比例重建）
//   · 12 对肋骨（骨性段）+ 肋软骨（独立 group，从骨端接到胸骨 / 肋弓）
//   · 胸骨：胸骨柄（上宽）→ 胸骨体 → 剑突（下尖）
//   · 12 节胸椎：椎体 + 横突 + 棘突（棘突向后下方斜着叠瓦）
// 只做 Canvas 2D 平涂：3D 数学只用来算顶点与面法线，落笔是按面朝向分三档灰 + 深灰轮廓。
//
// 体坐标（乘 SC 前）：u 横向（+ = 画面右）、v 前方（+ = 朝向镜头）、y 向上。
// 比例：整高 ≈ 37 单位 ≈ 29 cm；最宽处 2×WMAX = 34 单位 ≈ 28 cm；前后 22 单位 ≈ 18 cm。
import { clamp, lerp } from '../../core/math.js';

export { P3, toUV, fromBody, BODY_SC } from '../../core/elements/boneframe.js';
import { P3, toUV, fromBody, F_DIR, L_DIR, SCALE as SC } from '../../core/elements/boneframe.js';

const n3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };
// 按站点在剖面表里取值（线性插值）
const prof = (arr, s) => {
  const x = clamp(s) * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(x));
  return lerp(arr[i], arr[i + 1], x - i);
};

// ── 截面 ──
const CS6 = [[1, 0], [0.5, 0.87], [-0.5, 0.87], [-1, 0], [-0.5, -0.87], [0.5, -0.87]];
const CS8 = [[1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71], [0, -1], [0.71, -0.71]];

// ── 沿折线扫出环 → 环之间 loft 成三角面 ──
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

// 扫掠：B = 近似竖直（宽的方向），R = 径向（厚的方向）
function sweep(centers, hw, ht, { cs = CS6, twist = 0, axisOf = p => [0, p[1], 0] } = {}) {
  const rings = [];
  for (let k = 0; k < centers.length; k++) {
    const p = centers[k];
    const p0 = centers[Math.max(0, k - 1)], p1 = centers[Math.min(centers.length - 1, k + 1)];
    const T = n3([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
    const ax = axisOf(p);
    let R = n3([p[0] - ax[0], 0, p[2] - ax[2]]);
    if (!isFinite(R[0]) || (Math.abs(R[0]) < 1e-6 && Math.abs(R[2]) < 1e-6)) R = [L_DIR[0], 0, L_DIR[1]];
    let B = n3(crs(T, R));
    if (Math.hypot(B[0], B[1], B[2]) < 0.2) B = [0, 1, 0];
    const w = typeof hw === 'function' ? hw(k) : hw;
    const t = typeof ht === 'function' ? ht(k) : ht;
    const ph = typeof twist === 'function' ? twist(k) : twist;
    const cp = Math.cos(ph), sp = Math.sin(ph);
    rings.push(cs.map(([a, b]) => {
      const aa = a * cp - b * sp, bb = a * sp + b * cp;
      return [
        p[0] + B[0] * w * aa + R[0] * t * bb,
        p[1] + B[1] * w * aa + R[1] * t * bb,
        p[2] + B[2] * w * aa + R[2] * t * bb,
      ];
    }));
  }
  return loft(rings);
}

// 竖直堆环（椎体、胸骨这种沿 y 的实体）：截面是 (u,v) 平面上的椭圆
function stackY(stations, cs = CS8) {
  const rings = stations.map(({ y, u = 0, v = 0, hw, hd }) =>
    cs.map(([a, b]) => P3(u + a * hw, y, v + b * hd)));
  return loft(rings);
}

// ════════════════════════════════════════════════════════════════════
// 骨架尺寸表
// ════════════════════════════════════════════════════════════════════
const RIBS = 12;
const WMAX = 20.5;          // 最大半宽（第 8 对附近）
const YV = i => 49.0 - 2.95 * i;                       // 第 i+1 节胸椎的高度
const VSPINE = i => -11.0 - 0.8 * Math.sin(Math.PI * i / 11);   // 胸椎后凸：中段更靠后
const VS = 10.0;            // 胸骨中线（v 方向）
const STERN = {           // 胸骨 / 肋弓上的附着点高度
  manubTop: 45.6, angle: 38.0, bodyEnd: 23.1, tip: 20.2,
};

// 各肋的最大半宽（× WMAX）：上窄 → 第 8 对最宽 → 下肋迅速收短
const WB = [0.43, 0.60, 0.72, 0.81, 0.89, 0.95, 0.99, 1.00, 0.99, 0.94, 0.72, 0.52];
// 骨性段的末端角（× π）：前 10 对绕到前面，11、12 是浮肋，绕得少
const TH = [0.80, 0.80, 0.80, 0.80, 0.80, 0.80, 0.80, 0.80, 0.80, 0.80, 0.66, 0.56];

// 肋弓：从剑突根部向外下方的一条连续弧（第 7–10 对的软骨都落在这条线上）
const archPt = t => ({
  u: lerp(2.30, 11.6, t),
  y: STERN.bodyEnd - (STERN.bodyEnd - 15.4) * Math.pow(t, 0.80),
});

// 肋软骨的落点：1–7 到胸骨，8–10 汇入肋弓，11–12 自由端
const CART = [
  ...Array.from({ length: 7 }, (_, i) => ({ u: -1, y: YV(i) - 7.6, arch: false })),   // u 由胸骨宽度决定
  ...[0.44, 0.70, 1.00].map(t => ({ ...archPt(t), arch: true })),
  { u: -0.1, y: 15.2, arch: false, free: true }, { u: -0.1, y: 12.6, arch: false, free: true },
];
const BONE_END_DY = [1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.1, 1.1, 1.1, 1.3, 1.2];
// 浮肋（11、12）的软骨末端横向位置（体坐标 u 的绝对值）
const FREE_U = [11.4, 8.9];

// 胸骨轮廓站点（y, 半宽）：柄最宽 → 体渐窄 → 剑突收尖。渲染与软骨落点共用这张表。
const STERN_ST = [
  [STERN.tip, 0.24], [STERN.tip + 1.2, 0.60], [STERN.bodyEnd - 1.4, 1.18], [STERN.bodyEnd, 1.86],
  [STERN.bodyEnd + 3, 2.16], [STERN.bodyEnd + 7, 2.40], [STERN.angle - 1, 2.56], [STERN.angle, 2.62],
  [STERN.angle + 2.2, 2.76], [STERN.manubTop - 1.2, 2.86], [STERN.manubTop, 2.66],
];
const sternHW = y => {
  if (y <= STERN_ST[0][0]) return STERN_ST[0][1];
  for (let i = 1; i < STERN_ST.length; i++) {
    const [y1, w1] = STERN_ST[i];
    if (y <= y1) {
      const [y0, w0] = STERN_ST[i - 1];
      return lerp(w0, w1, sm((y - y0) / (y1 - y0)));
    }
  }
  return STERN_ST[STERN_ST.length - 1][1];
};

// ── 一根肋骨：返回骨性段 + 软骨段的折线（体坐标）──
function ribCurve(i) {
  const N = 18;
  const W = WMAX * WB[i], y0 = YV(i), v0 = VSPINE(i);
  const th = TH[i] * Math.PI;
  const yEnd = CART[i].y + BONE_END_DY[i];
  const vE = 11.3, drop = y0 - yEnd;
  const out = [];
  for (const side of [-1, 1]) {
    const pts = [];
    for (let k = 0; k <= N; k++) {
      const s = k / N, a = th * s;
      const u = 2.2 + (W - 2.2) * Math.sin(a);
      const v = lerp(v0, vE, (1 - Math.cos(a)) / 2);
      const y = y0 - drop * Math.pow(s, 1.35);
      pts.push(P3(side * u, y, v));
    }
    out.push({ side, pts, N });
  }
  return out;
}

// ── 肋软骨：从骨端走到胸骨边 / 肋弓点 ──
function cartCurve(i, end) {
  const N = 10, side = end.side;
  const last = end.pts[end.pts.length - 1];
  const c = CART[i];
  let tgt;
  if (c.free) tgt = P3(side * FREE_U[i - 10], c.y, 9.6);
  else if (c.arch) tgt = P3(side * c.u, c.y, 9.9);
  else tgt = P3(side * (sternHW(c.y) + 0.15), c.y, VS + 0.15);
  // 中间点稍微下垂 + 前凸（肋骨软骨的弧）
  const mid = [
    (last[0] + tgt[0]) / 2, (last[1] + tgt[1]) / 2 - 0.55, (last[2] + tgt[2]) / 2,
  ];
  const pts = [];
  for (let k = 0; k <= N; k++) {
    const s = k / N, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, d = s * s;
    pts.push([
      a * last[0] + b * mid[0] + d * tgt[0],
      a * last[1] + b * mid[1] + d * tgt[1],
      a * last[2] + b * mid[2] + d * tgt[2],
    ]);
  }
  return pts;
}

// ════════════════════════════════════════════════════════════════════
let GROUND_DY = 0;

export function ribMesh() {
  const groups = [];

  // ── 12 对肋骨 + 肋软骨 ──
  for (let i = 0; i < RIBS; i++) {
    for (const end of ribCurve(i)) {
      const { pts, N } = end;
      // 骨性段：后段圆、中段宽扁（竖着的一道带）、前端收细
      const tris = sweep(pts, k => prof([0.60, 0.92, 1.26, 1.42, 1.32, 0.82], k / N),
        k => prof([0.52, 0.44, 0.38, 0.33, 0.26, 0.17], k / N), { cs: CS6 });
      groups.push({ name: 'rib', tris });

      // 肋软骨：更圆、比骨细一点，末端略微膨大（与胸骨相接的关节）
      const cp = cartCurve(i, end);
      const cN = cp.length - 1;
      groups.push({
        name: 'cartilage',
        tris: sweep(cp, k => (CART[i].free
          ? prof([0.62, 0.56, 0.48, 0.34, 0.14], k / cN)
          : prof([0.62, 0.54, 0.50, 0.50, 0.56], k / cN)),
          k => (CART[i].free
            ? prof([0.50, 0.45, 0.38, 0.27, 0.12], k / cN)
            : prof([0.50, 0.43, 0.39, 0.40, 0.46], k / cN)),
          { cs: CS6, twist: 0, axisOf: p => [0, p[1], 0] }),
      });
    }
  }

  // ── 胸骨：柄（上宽）→ 体（中部略收，下段再收）→ 剑突（尖）──
  {
    // 切成剑突 / 胸骨体 / 胸骨柄三段：出骨时能一段段出现，张合也各有相位
    const st = STERN_ST.map(([y, k]) => ({
      y, hw: k, hd: 1.05 + (y > STERN.angle ? 0.16 : 0) + (y < STERN.bodyEnd ? 0.06 : 0), v: VS / SC,
    }));
    for (const [a, b] of [[0, 3], [3, 7], [7, 10]]) groups.push({ name: 'sternum', tris: stackY(st.slice(a, b + 1)) });
  }

  // ── 12 节胸椎：椎体 + 横突 + 棘突 ──
  for (let i = 0; i < RIBS; i++) {
    const tris = [];
    const y = YV(i), vc = VSPINE(i);
    // 椎体：中间略鼓，上下收（椎间盘处留缝）
    tris.push(...stackY([
      { y: y - 1.12, v: vc, hw: 1.92, hd: 1.55 },
      { y: y - 0.78, v: vc, hw: 2.10, hd: 1.72 },
      { y: y + 0.55, v: vc, hw: 2.06, hd: 1.70 },
      { y: y + 1.12, v: vc, hw: 1.88, hd: 1.52 },
    ]));
    // 横突：向侧后方伸，末端一个小结节（肋骨结节就落在它上面）
    for (const side of [-1, 1]) {
      tris.push(...sweep([
        P3(side * 1.9, y + 0.55, vc - 0.2),
        P3(side * 2.9, y + 0.42, vc - 1.1),
        P3(side * 3.5, y + 0.18, vc - 1.9),
        P3(side * 3.9, y + 0.06, vc - 2.3),
      ], k => [0.52, 0.50, 0.48, 0.40][k], k => [0.55, 0.50, 0.44, 0.36][k], { cs: CS6 }));
    }
    // 棘突：从椎体后方伸出，向后下方斜（胸椎棘突叠瓦状）
    tris.push(...sweep([
      P3(0, y + 0.62, vc - 1.35),
      P3(0, y + 0.10, vc - 2.35),
      P3(0, y - 0.85, vc - 3.30),
      P3(0, y - 1.75, vc - 3.95),
    ], k => [0.95, 0.80, 0.60, 0.34][k], k => [0.55, 0.46, 0.36, 0.22][k],
      { cs: CS6, twist: () => 0, axisOf: p => [0, p[1], 0] }));
    groups.push({ name: 'spine', tris });
  }

  // ── 每个 group 自己把三角面绕向统一朝外（之后 scene.js 的朝向判定就变成空操作）──
  for (const g of groups) orient(g.tris);

  // ── 落到地面：最低点站在网格平面 y ≈ 0.8 ──
  // 顶点被多个三角面共享，先按数组去重再平移，否则同一个顶点会被移多次
  const verts = new Set();
  for (const g of groups) for (const t of g.tris) for (const q of t) verts.add(q);
  let minY = Infinity;
  for (const q of verts) if (q[1] < minY) minY = q[1];
  const dy = 0.8 - minY;
  for (const q of verts) q[1] += dy;
  GROUND_DY = dy;

  return groups;
}

// 用一个内部参考点把整组的三角形绕向统一（面法线朝外）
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

// ── 肋骨与肋软骨的中心线（世界坐标，已落地位移）──
// 给藤蔓用：沿单根肋骨绕圈，需要的是中心线而不是三角面。
export function ribLines() {
  ribMesh();                       // 先算一次，拿到落地位移
  const lift = p => [p[0], p[1] + GROUND_DY, p[2]];
  const out = [];
  for (let i = 0; i < RIBS; i++) {
    for (const end of ribCurve(i)) {
      out.push({
        rib: i, side: end.side,
        pts: end.pts.map(lift),
        cart: cartCurve(i, end).map(lift),
      });
    }
  }
  return out;
}
