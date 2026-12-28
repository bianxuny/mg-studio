// 胸廓 —— 解剖版网格（第 3 版：照参考模型重建）
// 参考：projects/25-reference/rib-reference.jpg —— 一套实体解剖模型的特写
//   · 肋骨是圆管，不是扁板；管径约等于肋间隙，所以缝窄、骨架看着密
//   · 骨性段与肋软骨是同一根连续管，只在交界处有一道浅浅的收腰（模型的粘接缝）
//   · 整条肋骨是绕胸腔椭圆的一段连续弧，从肋骨头一直绕到胸骨 / 肋弓，中间不断
//   · 上肋降得陡（pump-handle），下肋降得平（bucket-handle），最后 10 对汇成肋弓
//   · 胸骨：柄 → 胸骨角（最前的一点）→ 体 → 剑突，做成薄板而不是圆柱
//   · 12 节胸椎：椎体 + 横突（伸出去接住肋结节）+ 棘突（长、向后下叠瓦）
// 只做 Canvas 2D 平涂：3D 数学只用来算顶点与面法线，落笔是按面朝向分三档灰 + 深灰轮廓。
//
// 体坐标（乘 SC 前）：u 横向（+ = 画面右）、v 前方（+ = 朝向镜头）、y 向上。
// 比例：1 单位 ≈ 0.69 cm；整高 ≈ 40 单位 ≈ 27 cm，最宽处 2×WMAX = 41 单位 ≈ 28 cm。
import { clamp, lerp } from '../../core/math.js';

export { P3, toUV, fromBody, BODY_SC } from '../../core/elements/boneframe.js';
import { P3, toUV, fromBody, F_DIR, L_DIR, SCALE as SC } from '../../core/elements/boneframe.js';

const n3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const prof = (arr, s) => {
  const x = clamp(s) * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(x));
  return lerp(arr[i], arr[i + 1], x - i);
};

// ── 截面 ──
const CS6 = [[1, 0], [0.5, 0.87], [-0.5, 0.87], [-1, 0], [-0.5, -0.87], [0.5, -0.87]];
const CS8 = [[1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71], [0, -1], [0.71, -0.71]];
// 胸骨专用的「薄板」截面：八边形，横向比前后向宽得多
const CSP = [[1, 0.55], [0.55, 1], [-0.55, 1], [-1, 0.55], [-1, -0.55], [-0.55, -1], [0.55, -1], [1, -0.55]];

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

// 竖直堆环（椎体、胸骨这种沿 y 的实体）
function stackY(stations, cs = CS8) {
  const rings = stations.map(({ y, u = 0, v = 0, hw, hd }) =>
    cs.map(([a, b]) => P3(u + a * hw, y, v + b * hd)));
  return loft(rings);
}

// ════════════════════════════════════════════════════════════════════
// 解剖尺寸表
// ════════════════════════════════════════════════════════════════════
const RIBS = 12;

// 椎体高度：T1 在最上，T12 在最下，每节 3.40 单位（≈ 2.35 cm；
// 12 节共 37 单位 ≈ 26 cm，和真实的胸椎段长度一致）
const YV = i => 47.0 - 3.40 * i;

// ── 胸腔平面：每根肋骨都是绕椭圆中心 (0, VC) 的一段弧 ──
// 弧的正面顶点（v = VC + BD）正好落在胸骨前表面附近。
const VC = -1.10;
const BD = 10.40;

// 各肋的最大半宽（第 8 对最宽，上下迅速收窄）
const WMAX = 20.40;
const WB = [0.440, 0.580, 0.700, 0.800, 0.880, 0.940, 0.990, 1.000, 0.980, 0.920, 0.740, 0.580];
const W = i => WMAX * WB[i];

const UJOINT = 1.85;        // 肋骨头到中线的距离（后端起点）

// 骨性段 / 软骨段的交界弧角（× π）：肋软骨交界大约在最大半宽的 54 % 处
const PH1K = [0.855, 0.855, 0.855, 0.855, 0.852, 0.848, 0.842, 0.820, 0.790, 0.750, 0.660, 0.580];

// 骨性段前端的高度（= 该肋软骨的高度）
//   1 → 胸骨柄下份；2 → 胸骨角；7 → 剑胸关节；8–10 → 肋弓；11/12 是浮肋
const YA = [40.2, 34.4, 31.2, 28.0, 24.8, 21.6, 18.8, 15.2, 12.4, 9.6, 11.2, 7.9];

// ── 胸骨：[y, 半宽, v] —— 颈静脉切迹 → 柄 → 胸骨角（最前）→ 体 → 剑胸关节 → 剑突 ──
const STERN_ST = [
  [15.0, 0.24, 7.30],   // 剑突尖
  [16.4, 0.48, 7.52],
  [17.8, 0.86, 7.72],
  [18.8, 1.18, 7.84],   // 剑胸关节
  [20.4, 1.78, 7.98],
  [23.6, 2.02, 8.12],
  [28.0, 2.14, 8.20],
  [33.4, 2.22, 8.24],
  [34.4, 2.18, 8.30],   // 胸骨角：柄的下缘压在体上
  [34.6, 2.62, 8.34],
  [38.2, 2.74, 8.30],
  [41.0, 2.56, 8.14],
  [41.6, 2.16, 8.04],   // 颈静脉切迹
];
const VD = 0.62;          // 胸骨前后半厚（薄板）

const sternHW = y => {
  if (y <= STERN_ST[0][0]) return STERN_ST[0][1];
  for (let i = 1; i < STERN_ST.length; i++) {
    const [y1, w1] = STERN_ST[i];
    if (y <= y1) {
      const [y0, w0] = STERN_ST[i - 1];
      return lerp(w0, w1, sm((y - y0) / Math.max(1e-6, y1 - y0)));
    }
  }
  return STERN_ST[STERN_ST.length - 1][1];
};

// ── 肋弓：剑胸关节 → 第 10 对肋软骨（真实肋弓下缘就是这条线）──
const ARCH = [
  { u: 4.60, y: 16.2 },
  { u: 7.40, y: 13.4 },
  { u: 10.60, y: 10.6 },
];

// ── 单根肋骨的整条弧：肋骨头 → 肋角 → 肋软骨交界 → 胸骨 / 肋弓 ──
// 整条是一根连续的管子，骨与软骨共用同一条椭圆弧，所以曲率不断。
function ribPath(i, side) {
  const w = W(i), y0 = YV(i), yA = YA[i];
  const ph0 = Math.asin(clamp(UJOINT / w, 0, 0.98));
  const ph1 = PH1K[i] * Math.PI;
  const P = (ph, y) => P3(side * w * Math.sin(ph), y, VC - BD * Math.cos(ph));

  // 骨性段：先陡降再放平 —— 肋角在整条弧的 1/5 处，之后才是主要的下坡
  const NB = 22, pts = [], rad = [];
  for (let k = 0; k <= NB; k++) {
    const s = k / NB;
    pts.push(P(lerp(ph0, ph1, s), y0 - (y0 - yA) * (1 - Math.pow(1 - s, 1.55))));
    // 管径：肋头最粗 → 肋角处次之 → 前端收细
    rad.push(prof([1.02, 1.08, 1.02, 0.92, 0.80, 0.68], s));
  }
  const sJ = NB;                       // 骨 / 软骨的分界（数组下标）

  // 软骨段：沿同一弧继续绕向中线
  let phE, yE;
  if (i >= 7 && i <= 9) {
    const a = ARCH[i - 7];
    phE = Math.PI - Math.asin(clamp(a.u / w, 0, 0.98));
    yE = a.y;
  } else if (i >= 10) {
    // 浮肋：短、向内收、末端收成尖，不向外扎出去
    phE = ph1 + 0.052 * Math.PI;
    yE = yA - (i === 10 ? 1.15 : 1.05);
  } else {
    phE = Math.PI - Math.asin(clamp((sternHW(yA) + 0.06) / w, 0, 0.98));
    yE = yA;
  }
  const NC = 12;
  for (let k = 1; k <= NC; k++) {
    const s = k / NC;
    pts.push(P(lerp(ph1, phE, s), lerp(yA, yE, sm(s))));
    // 交界处收一下（模型上那道粘接缝），中段均匀，贴胸骨处略微膨大
    rad.push(prof([0.62, 0.60, 0.58, 0.60, 0.74], s));
  }
  return { pts, rad, sJ };
}

// ════════════════════════════════════════════════════════════════════
let GROUND_DY = 0;

export function ribMesh() {
  const groups = [];

  // ── 12 对肋骨（骨 + 软骨连成一根）──
  for (let i = 0; i < RIBS; i++) {
    for (const side of [-1, 1]) {
      const { pts, rad } = ribPath(i, side);
      groups.push({
        name: 'rib',
        // 圆管：竖径略大于横径（真实肋骨是一点扁的），其余交给 shader 般的分档灰
        tris: sweep(pts, k => rad[k], k => rad[k] * 0.86, { cs: CS6 }),
      });
    }
  }

  // ── 胸骨：薄板，柄最宽，胸骨角处最前 ──
  {
    const st = STERN_ST.map(([y, hw, v]) => ({ y, hw, hd: VD, v }));
    for (const [a, b] of [[0, 3], [3, 8], [8, 12]]) {
      groups.push({ name: 'sternum', tris: stackY(st.slice(a, b + 1), CSP) });
    }
  }

  // ── 12 节胸椎 ──
  const VC_BODY = -12.55;
  for (let i = 0; i < RIBS; i++) {
    const tris = [];
    const y = YV(i), vc = VC_BODY;
    // 椎体：宽 ≈ 3.2 cm，深 ≈ 2.5 cm；上下收窄处是椎间盘
    tris.push(...stackY([
      { y: y - 1.30, v: vc, hw: 2.08, hd: 1.62 },
      { y: y - 0.92, v: vc, hw: 2.28, hd: 1.80 },
      { y: y + 0.70, v: vc, hw: 2.24, hd: 1.78 },
      { y: y + 1.30, v: vc, hw: 2.06, hd: 1.60 },
    ]));
    for (const side of [-1, 1]) {
      // 横突：从椎体后外侧伸出去，末端膨大（肋结节落在它前面）。
      // 参考模型里它基本被肋骨挡住，所以做得短、贴着椎体走。
      tris.push(...sweep([
        P3(side * 2.20, y + 0.58, vc - 0.50),
        P3(side * 3.30, y + 0.46, vc - 1.05),
        P3(side * 4.30, y + 0.24, vc - 1.48),
        P3(side * 4.95, y + 0.02, vc - 1.66),
      ], k => [0.62, 0.56, 0.50, 0.40][k], k => [0.58, 0.50, 0.42, 0.34][k], { cs: CS6 }));
      // 上关节突：给横突根部一点体积
      tris.push(...sweep([
        P3(side * 2.00, y + 0.70, vc - 1.35),
        P3(side * 2.30, y + 1.20, vc - 1.95),
      ], k => [0.50, 0.34][k], k => [0.46, 0.32][k], { cs: CS6 }));
    }
    // 棘突：长、向后下方斜，tip 落在下一节椎体的高度 —— 胸椎特有的叠瓦状
    tris.push(...sweep([
      P3(0, y + 0.80, vc - 1.45),
      P3(0, y + 0.34, vc - 2.60),
      P3(0, y - 0.95, vc - 3.70),
      P3(0, y - 2.15, vc - 4.35),
    ], k => [1.02, 0.86, 0.62, 0.32][k], k => [0.58, 0.48, 0.36, 0.20][k],
      { cs: CS6, twist: () => 0, axisOf: p => [0, p[1], 0] }));
    groups.push({ name: 'spine', tris });
  }

  // ── 每个 group 自己把三角面绕向统一朝外 ──
  for (const g of groups) orient(g.tris);

  // ── 落到地面：最低点站在网格平面 y ≈ 0.8 ──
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

// ── 单根肋骨的中心线（世界坐标，已落地位移）──
// 给藤蔓用：沿单根肋骨绕圈，需要的是中心线而不是三角面。
export function ribLines() {
  ribMesh();                       // 先算一次，拿到落地位移
  const lift = p => [p[0], p[1] + GROUND_DY, p[2]];
  const out = [];
  for (let i = 0; i < RIBS; i++) {
    for (const side of [-1, 1]) {
      const { pts, sJ } = ribPath(i, side);
      out.push({
        rib: i, side,
        pts: pts.slice(0, sJ + 1).map(lift),     // 骨性段
        cart: pts.slice(sJ).map(lift),           // 肋软骨段
      });
    }
  }
  return out;
}
