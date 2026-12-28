// 离线生成胸廓 3D 资产 —— 输出 assets/ribcage.glb（+ riblines.json 给藤蔓用）
//
// 为什么离线生成：几何一旦落成真正的 .glb，就可以直接丢进 Blender 或任何 glTF 查看器
// 检查和修改；运行时只负责加载和烘焙，面数不再受主线程预算限制。将来换成扫描模型时，
// 只需要把 assets/ribcage.glb 换掉，渲染代码一行不用改。
//
// 解剖参数（体坐标：u 横向 / v 前方 / y 向上，1 单位 ≈ 0.69 cm）：
//   · 12 对肋骨：绕胸腔椭圆的连续弧，从肋头 → 肋角 → 肋软骨交界 → 胸骨 / 肋弓
//   · 胸骨：柄 → 胸骨角（最前）→ 体 → 剑突
//   · 12 节胸椎：椎体 + 椎弓根 + 横突 + 椎板 + 棘突 + 上下关节突
// 用法：node tools/build-ribcage.mjs
import fs from 'node:fs';
import path from 'node:path';
import { writeGLB } from './lib/glb-write.mjs';
import { F_DIR, L_DIR, SCALE as SC } from '../core/elements/boneframe.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const out = (...a) => console.log(...a);

// ════════════════════════════════════════════════════════════════════
// 小工具
// ════════════════════════════════════════════════════════════════════
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };

const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// 按折线站点取值（stops = [[s, v], ...]）
function curveAt(stops, s) {
  if (s <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (s <= stops[i][0]) {
      const [s0, v0] = stops[i - 1], [s1, v1] = stops[i];
      return lerp(v0, v1, sm((s - s0) / Math.max(1e-9, s1 - s0)));
    }
  }
  return stops[stops.length - 1][1];
}

// ── 环 → 三角面 ──
function loftRings(rings, caps = true) {
  const n = rings[0].length, m = rings.length;
  const pos = [], idx = [];
  for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]);
  for (let k = 0; k < m - 1; k++) {
    const a = k * n, b = (k + 1) * n;
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      idx.push(a + j, a + j2, b + j2, a + j, b + j2, b + j);
    }
  }
  if (caps) {
    const first = 0, last = (m - 1) * n;
    for (let j = 1; j < n - 1; j++) {
      idx.push(first, first + j + 1, first + j);
      idx.push(last, last + j, last + j + 1);
    }
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

// ── 沿中心线扫管：截面 = 椭圆 (hw 沿 B / ht 沿 R) ──
function tube(centers, hwAt, htAt, { seg = 12, axisOf = p => [0, p[1], 0] } = {}) {
  const rings = [];
  for (let k = 0; k < centers.length; k++) {
    const p = centers[k];
    const p0 = centers[Math.max(0, k - 1)], p1 = centers[Math.min(centers.length - 1, k + 1)];
    const T = nrm([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
    const ax = axisOf(p);
    let R = nrm([p[0] - ax[0], 0, p[2] - ax[2]]);
    if (!isFinite(R[0]) || Math.hypot(R[0], R[2]) < 1e-6) R = [0, 0, 1];
    let B = nrm(cross(T, R));
    if (Math.hypot(B[0], B[1], B[2]) < 0.2) B = [0, 1, 0];
    const hw = typeof hwAt === 'function' ? hwAt(k, k / (centers.length - 1)) : hwAt;
    const ht = typeof htAt === 'function' ? htAt(k, k / (centers.length - 1)) : htAt;
    const ring = [];
    for (let j = 0; j < seg; j++) {
      const th = (j / seg) * TAU;
      const a = Math.cos(th), b = Math.sin(th);
      ring.push([
        p[0] + (B[0] * hw * a + R[0] * ht * b),
        p[1] + (B[1] * hw * a + R[1] * ht * b),
        p[2] + (B[2] * hw * a + R[2] * ht * b),
      ]);
    }
    rings.push(ring);
  }
  return loftRings(rings);
}

// ── 竖直堆叠（椎体、胸骨）：截面是 (u,v) 平面上的圆角矩形 ──
function stackY(stations, { seg = 20, round = 0.62 } = {}) {
  const rings = stations.map(({ y, u = 0, v = 0, hw, hd }) => {
    const ring = [];
    for (let j = 0; j < seg; j++) {
      const th = (j / seg) * TAU;
      const c = Math.cos(th), s = Math.sin(th);
      // 超椭圆：round=1 是椭圆，越小越方
      const a = Math.sign(c) * Math.pow(Math.abs(c), round);
      const b = Math.sign(s) * Math.pow(Math.abs(s), round);
      ring.push([u + a * hw, y, v + b * hd]);
    }
    return ring;
  });
  return loftRings(rings);
}

// ── 合并若干 { pos, idx } ──
function merge(...parts) {
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.pos.length / 3; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const p of parts) {
    pos.set(p.pos, vo * 3);
    for (let k = 0; k < p.idx.length; k++) idx[io + k] = p.idx[k] + vo;
    vo += p.pos.length / 3; io += p.idx.length;
  }
  return { pos, idx };
}

// ── 面绕向统一朝外 ──
function orient({ pos, idx }) {
  let cx = 0, cy = 0, cz = 0, n = pos.length / 3;
  for (let i = 0; i < pos.length; i += 3) { cx += pos[i]; cy += pos[i + 1]; cz += pos[i + 2]; }
  cx /= n; cy /= n; cz /= n;
  for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
    const nn = cross(
      [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]],
      [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]],
    );
    const fx = (pos[a] + pos[b] + pos[c]) / 3 - cx;
    const fy = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3 - cy;
    const fz = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 - cz;
    if (nn[0] * fx + nn[1] * fy + nn[2] * fz < 0) {
      const t = idx[f + 1]; idx[f + 1] = idx[f + 2]; idx[f + 2] = t;
    }
  }
  return { pos, idx };
}

const P3 = (u, y, v) => [u, y, v];

// ════════════════════════════════════════════════════════════════════
// 解剖尺寸表
// ════════════════════════════════════════════════════════════════════
const RIBS = 12;

// 椎体高度：T1 在最上，T12 在最下，每节 3.40 单位（≈ 2.35 cm）
const YV = i => 47.0 - 3.40 * i;

// 胸腔平面椭圆
const VC = -1.10, BD = 10.40;
const WMAX = 20.40;
const WB = [0.520, 0.630, 0.720, 0.800, 0.870, 0.930, 0.975, 1.000, 1.000, 0.960, 0.850, 0.700];
const W = i => WMAX * WB[i];
const UJOINT = 1.85;

// 骨性段 / 软骨段交界弧角（× π）
const PH1K = [0.800, 0.812, 0.824, 0.834, 0.842, 0.846, 0.842, 0.820, 0.762, 0.700, 0.640, 0.570];

// 骨性段前端（肋软骨交界）的高度 —— 它比软骨贴到胸骨的高度要低，
// 所以肋软骨是向内侧一路上斜的（参考图里最明显的一条）。
const YA = [41.0, 35.2, 31.6, 28.2, 24.8, 21.4, 18.4, 17.2, 15.0, 12.4, 10.0, 7.2];
// 肋软骨贴到胸骨的高度（第 1–7 对，真肋）
const SA = [41.2, 35.5, 31.9, 28.5, 25.1, 21.8, 18.8];

// 胸骨：[y, 半宽, v] —— 柄是一块宽板（约占胸廓宽 18 %），体渐窄，剑突尖
const STERN_ST = [
  [15.8, 0.26, 7.30],   // 剑突尖
  [17.2, 0.58, 7.52],
  [18.6, 1.02, 7.72],
  [20.0, 1.44, 7.86],   // 剑胸关节
  [21.6, 2.28, 8.00],
  [24.4, 2.58, 8.12],
  [28.0, 2.74, 8.20],
  [31.6, 2.84, 8.24],
  [34.2, 2.80, 8.30],   // 胸骨角：柄的下缘压在体上
  [34.4, 3.46, 8.34],
  [38.2, 3.58, 8.30],
  [41.0, 3.36, 8.14],
  [41.6, 2.84, 8.04],   // 颈静脉切迹
];
const VD = 0.62;

const sternHW = y => {
  if (y <= STERN_ST[0][0]) return STERN_ST[0][1];
  for (let i = 1; i < STERN_ST.length; i++) {
    if (y <= STERN_ST[i][0]) {
      const [y0, w0] = STERN_ST[i - 1], [y1, w1] = STERN_ST[i];
      return lerp(w0, w1, sm((y - y0) / Math.max(1e-6, y1 - y0)));
    }
  }
  return STERN_ST[STERN_ST.length - 1][1];
};

// 肋弓：剑胸关节 → 第 10 对肋软骨（第 8–10 对的软骨都斜着汇到这条线上）
const ARCH = [{ u: 7.20, y: 19.4 }, { u: 11.80, y: 17.0 }, { u: 15.60, y: 14.6 }];

// 肋骨管径（s = 骨性段的 0..1）
const RIB_R = [
  [0.00, 1.14], [0.05, 1.18], [0.12, 0.88], [0.24, 1.00],
  [0.38, 1.08], [0.58, 0.98], [0.80, 0.84], [1.00, 0.72],
];
const RIB_H = [   // 竖径 / 横径之比（真实肋骨是一点扁的，肋角处最扁）
  [0.00, 0.96], [0.10, 0.92], [0.24, 1.02], [0.38, 1.14],
  [0.60, 1.10], [0.82, 1.02], [1.00, 0.94],
];
const CART_R = [
  [0.00, 0.64], [0.22, 0.60], [0.55, 0.62], [0.80, 0.70], [1.00, 0.78],
];

// ════════════════════════════════════════════════════════════════════
// 单根肋骨：肋头 → 肋角 → 肋软骨交界 → 胸骨 / 肋弓 / 游端
// ════════════════════════════════════════════════════════════════════
function ribPath(i, side) {
  const w = W(i), y0 = YV(i), yA = YA[i];
  const ph0 = Math.asin(clamp(UJOINT / w, 0, 0.98));
  const ph1 = PH1K[i] * Math.PI;
  const P = (ph, y) => [side * w * Math.sin(ph), y, VC - BD * Math.cos(ph)];

  // 骨性段：高度几乎全部在后段（肋角附近）就降完，前段近乎水平 ——
  // 参考图里正面看到的肋骨是一道道横带，不是往下淌的波浪。
  const NB = 46, bone = [], boneS = [];
  for (let k = 0; k <= NB; k++) {
    const s = k / NB;
    bone.push(P(lerp(ph0, ph1, s), y0 - (y0 - yA) * (1 - Math.pow(1 - s, 2.0))));
    boneS.push(s);
  }

  // 软骨段：沿同一弧继续绕向中线，同时向上斜（真肋贴胸骨、假肋汇入肋弓）
  let phE, yE;
  if (i >= 7 && i <= 9) {
    const a = ARCH[i - 7];
    phE = Math.PI - Math.asin(clamp(a.u / w, 0, 0.98));
    yE = a.y;
  } else if (i >= 10) {
    // 浮肋：短、向下外斜、末端收成尖
    phE = ph1 + 0.08 * Math.PI;
    yE = yA - 0.9;
  } else {
    yE = SA[i];
    phE = Math.PI - Math.asin(clamp((sternHW(yE) + 0.06) / w, 0, 0.98));
  }
  const NC = 16, cart = [];
  for (let k = 1; k <= NC; k++) {
    const s = k / NC;
    cart.push(P(lerp(ph1, phE, s), lerp(yA, yE, sm(s))));
  }

  // 整条一根管子：骨 + 软骨共用一条弧，交界处收一下（实体模型上的粘接缝）
  const centers = [...bone, ...cart];
  const nB = bone.length;
  const hwAt = (k) => {
    if (k < nB) {
      const s = k / (nB - 1);
      return curveAt(RIB_R, s) * curveAt(RIB_H, s);
    }
    if (k === nB) return curveAt(CART_R, 0) * 0.98;
    return curveAt(CART_R, (k - nB) / (centers.length - 1 - nB));
  };
  const htAt = (k) => {
    if (k < nB) return curveAt(RIB_R, k / (nB - 1));
    if (k === nB) return curveAt(CART_R, 0);
    return curveAt(CART_R, (k - nB) / (centers.length - 1 - nB));
  };

  return { centers, nB, bone, cart };
}

function ribMesh(i, side) {
  const { centers } = ribPath(i, side);
  return orient(tube(centers, (k) => {
    const nB = ribPath(i, side).nB;
    if (k < nB) {
      const s = k / (nB - 1);
      return curveAt(RIB_R, s) * curveAt(RIB_H, s);
    }
    const s = clamp((k - nB) / (centers.length - 1 - nB));
    return k === nB ? curveAt(CART_R, 0) * 0.98 : curveAt(CART_R, s);
  }, (k) => {
    const nB = ribPath(i, side).nB;
    if (k < nB) return curveAt(RIB_R, k / (nB - 1));
    return k === nB ? curveAt(CART_R, 0) : curveAt(CART_R, clamp((k - nB) / (centers.length - 1 - nB)));
  }, { seg: 12 }));
}

// ════════════════════════════════════════════════════════════════════
// 一节胸椎：椎体 + 椎弓根 + 椎板 + 横突 + 棘突 + 上下关节突
// ════════════════════════════════════════════════════════════════════
const VC_BODY = -12.55;

function vertebraMesh(i) {
  const y = YV(i), vc = VC_BODY;
  const pieces = [];

  // 椎体：中间略鼓，上下是椎间盘的收口
  pieces.push(stackY([
    { y: y - 1.30, v: vc, hw: 2.02, hd: 1.58 },
    { y: y - 1.05, v: vc, hw: 2.22, hd: 1.75 },
    { y: y - 0.30, v: vc, hw: 2.28, hd: 1.81 },
    { y: y + 0.55, v: vc, hw: 2.24, hd: 1.78 },
    { y: y + 1.15, v: vc, hw: 2.04, hd: 1.60 },
    { y: y + 1.34, v: vc, hw: 1.86, hd: 1.46 },
  ], { seg: 22, round: 1.0 }));

  for (const side of [-1, 1]) {
    // 椎弓根：把椎体后外侧接到关节突
    pieces.push(tube([
      P3(side * 1.95, y + 0.38, vc - 1.10),
      P3(side * 2.16, y + 0.42, vc - 2.05),
      P3(side * 2.10, y + 0.44, vc - 2.60),
    ], k => [0.62, 0.56, 0.50][k], k => [0.58, 0.50, 0.46][k], { seg: 10 }));

    // 椎板：两片斜板在棘突根部会合
    pieces.push(tube([
      P3(side * 2.10, y + 0.44, vc - 2.60),
      P3(side * 1.45, y + 0.40, vc - 3.30),
      P3(side * 0.70, y + 0.34, vc - 3.85),
      P3(side * 0.16, y + 0.28, vc - 4.10),
    ], k => [0.34, 0.30, 0.28, 0.26][k], k => [0.60, 0.54, 0.46, 0.40][k], { seg: 8 }));

    // 横突：从椎弓根基部向外后，末端略膨（肋结节落在它前面）
    pieces.push(tube([
      P3(side * 2.10, y + 0.42, vc - 2.20),
      P3(side * 3.10, y + 0.40, vc - 2.55),
      P3(side * 4.20, y + 0.34, vc - 2.80),
      P3(side * 5.00, y + 0.26, vc - 2.92),
    ], k => [0.54, 0.48, 0.44, 0.40][k], k => [0.50, 0.42, 0.36, 0.32][k], { seg: 8 }));

    // 上关节突：朝上的一小块
    pieces.push(tube([
      P3(side * 2.05, y + 0.55, vc - 2.70),
      P3(side * 2.05, y + 1.25, vc - 2.95),
      P3(side * 1.95, y + 1.62, vc - 3.05),
    ], k => [0.44, 0.40, 0.32][k], k => [0.38, 0.34, 0.28][k], { seg: 8 }));

    // 下关节突：朝下的一小块
    pieces.push(tube([
      P3(side * 2.05, y - 0.35, vc - 2.70),
      P3(side * 2.00, y - 1.00, vc - 2.90),
      P3(side * 1.92, y - 1.35, vc - 2.98),
    ], k => [0.44, 0.38, 0.30][k], k => [0.38, 0.32, 0.26][k], { seg: 8 }));
  }

  // 棘突：长、向后下方斜，tip 落到下一节椎体的高度 —— 胸椎特有的叠瓦排列
  pieces.push(tube([
    P3(0, y + 0.42, vc - 3.75),
    P3(0, y + 0.10, vc - 4.45),
    P3(0, y - 0.85, vc - 5.15),
    P3(0, y - 1.90, vc - 5.55),
    P3(0, y - 2.55, vc - 5.70),
  ], k => [0.46, 0.40, 0.34, 0.26, 0.16][k], k => [0.52, 0.46, 0.38, 0.28, 0.16][k],
    { seg: 10, axisOf: p => [0, p[1], 0] }));

  return orient(merge(...pieces));
}

// ════════════════════════════════════════════════════════════════════
// 组装
// ════════════════════════════════════════════════════════════════════
const parts = [];
const lines = [];

for (let i = 0; i < RIBS; i++) {
  for (const side of [-1, 1]) {
    const tag = `${side > 0 ? 'R' : 'L'}${String(i + 1).padStart(2, '0')}`;
    parts.push({ name: `rib-${tag}`, ...ribMesh(i, side) });
    const { bone, cart } = ribPath(i, side);
    lines.push({ rib: i, side, pts: bone, cart });
  }
}

// 胸骨：柄 / 体 / 剑突三段
{
  const st = STERN_ST.map(([y, hw, v]) => ({ y, hw, hd: VD, v }));
  for (const [a, b, name] of [[0, 3, 'xiphoid'], [3, 8, 'body'], [8, 12, 'manubrium']]) {
    const sub = st.slice(a, b + 1);
    parts.push({ name: `sternum-${name}`, ...orient(stackY(sub, { seg: 24, round: 0.55 })) });
  }
}

for (let i = 0; i < RIBS; i++) {
  parts.push({ name: `vertebra-T${String(i + 1).padStart(2, '0')}`, ...vertebraMesh(i) });
}

// ════════════════════════════════════════════════════════════════════
// 肺 —— 右肺三叶、左肺两叶 + 心切迹
// 外表面跟着肋骨的内轮廓走（同一套椭圆），所以肺一定装得进胸廓；
// 叶与叶之间留一道缝，平涂时靠明暗差把斜裂和水平裂读出来。
// ════════════════════════════════════════════════════════════════════
const Wof = y => {
  if (y >= YV(0)) return WMAX * WB[0];
  for (let i = 1; i < RIBS; i++) {
    if (y >= YV(i)) {
      const t = (YV(i - 1) - y) / (YV(i - 1) - YV(i));
      return WMAX * lerp(WB[i - 1], WB[i], t);
    }
  }
  return WMAX * WB[RIBS - 1];
};

// 胖瘦随高度：肺尖收成一小团，肺底圆钝地收住（膈面）
const LUNG_A = [
  [8.6, 0], [9.8, 0.52], [11.6, 0.82], [14, 0.95], [18, 1],
  [26, 1], [34, 0.96], [39, 0.85], [42.5, 0.64], [44.6, 0.34], [46.6, 0],
];

// 斜裂：(v, y) 平面上从后上 (v=-8, y=36) 走到前下 (v=7, y=20)
const vOblique = y => -8 + (36 - y) * (15 / 16);

// 左肺心切迹：前缘被心脏压进去
const V_NOTCH = [[19, 9.4], [22, 7.0], [25, 4.6], [28, 4.4], [31, 6.6], [33, 9.4]];

const lungCfg = side => (side > 0
  ? { uMed: 2.0, ru: 0.76, rv: 0.78 }    // 右肺：宽、短
  : { uMed: 2.0, ru: 0.70, rv: 0.79 });  // 左肺：窄、长

const PSI = (v, Rv) => Math.acos(clamp((VC - v) / Math.max(1e-6, Rv), -1, 1));

function lobeMesh(side, yHi, yLo, psiOf, notch, nArc = 16, nY = 26) {
  const cfg = lungCfg(side);
  const rings = [];
  for (let k = 0; k <= nY; k++) {
    const y = lerp(yHi, yLo, k / nY);
    const a = curveAt(LUNG_A, y);
    if (a <= 0.004) continue;
    const Ru = a * cfg.ru * (Wof(y) - cfg.uMed);
    const Rv = a * cfg.rv * BD;
    const [lo, hi] = psiOf(y, Rv);
    if (hi - lo < 0.03) continue;
    const ring = [];
    for (let j = 0; j <= nArc; j++) {
      const psi = lerp(lo, hi, j / nArc);
      let v = VC - Rv * Math.cos(psi);
      if (notch) v = Math.min(v, curveAt(V_NOTCH, y));
      ring.push([side * (cfg.uMed + Ru * Math.sin(psi)), y, v]);
    }
    rings.push(ring);
  }
  if (rings.length < 2) return null;
  return orient(loftRings(rings));
}

const lungParts = [];
for (const side of [-1, 1]) {
  const tag = side > 0 ? 'R' : 'L';
  // 下叶：斜裂的后下方
  const inf = lobeMesh(side, 36.5, 8.6, (y, Rv) => [0.02, PSI(vOblique(y), Rv) - 0.02], false);
  if (inf) lungParts.push({ name: `lung-${tag}-inferior`, ...inf });
  // 上叶：斜裂的前上方（左肺带心切迹）
  const sup = lobeMesh(side, 47.2, 17,
    (y, Rv) => [PSI(vOblique(y), Rv) + 0.02, Math.PI - 0.02], side < 0);
  if (sup) lungParts.push({ name: `lung-${tag}-superior`, ...sup });
  // 右肺中叶：水平裂与斜裂之间
  if (side > 0) {
    const mid = lobeMesh(side, 26, 17, (y, Rv) => {
      const a = PSI(-2, Rv) + 0.02, b = PSI(vOblique(y), Rv) - 0.02;
      return a < b ? [a, b] : [1, 0];
    }, false);
    if (mid) lungParts.push({ name: 'lung-R-middle', ...mid });
  }
}

// 体坐标 (u, y, v) → 世界坐标，和 core/elements/boneframe.js 的 P3 完全一致：
// 绕竖轴转 62°（身体朝向镜头偏左），整体乘 SC。
const FLIP = true;   // 整体反转 180°
{
  // u 和 v 同时取反 = 绕竖轴转半圈
  const sgn = FLIP ? -1 : 1;
  const toX = (u, v) => SC * (F_DIR[0] * v + L_DIR[0] * u);
  const toZ = (u, v) => SC * (F_DIR[1] * v + L_DIR[1] * u);
  const conv = (arr) => {
    for (let i = 0; i < arr.length; i += 3) {
      const u = sgn * arr[i], y = arr[i + 1], v = sgn * arr[i + 2];
      arr[i] = toX(u, v); arr[i + 1] = y * SC; arr[i + 2] = toZ(u, v);
    }
  };
  for (const p of parts) conv(p.pos);
  for (const p of lungParts) conv(p.pos);
  for (const l of lines) { for (const q of l.pts) conv(q); for (const q of l.cart) conv(q); }
}

// 落地位移：最低点站在 y = 0.8
{
  const all = [...parts, ...lungParts];
  let minY = Infinity;
  for (const p of all) for (let k = 1; k < p.pos.length; k += 3) if (p.pos[k] < minY) minY = p.pos[k];
  const dy = 0.8 - minY;
  for (const p of all) for (let k = 1; k < p.pos.length; k += 3) p.pos[k] += dy;
  for (const l of lines) for (const q of [...l.pts, ...l.cart]) q[1] += dy;
  out(`[ribcage] ground shift ${dy.toFixed(2)}`);
}

let nv = 0, nf = 0;
for (const p of parts) { nv += p.pos.length / 3; nf += p.idx.length / 3; }

const dir = path.resolve('projects/25-bone-bloom-branch-骨骼分支/assets');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'ribcage.glb'), Buffer.from(writeGLB(parts, {
  generator: 'MG Studio · build-ribcage.mjs',
})));
fs.writeFileSync(path.join(dir, 'lungs.glb'), Buffer.from(writeGLB(lungParts, {
  generator: 'MG Studio · build-ribcage.mjs',
})));
fs.writeFileSync(path.join(dir, 'riblines.json'), JSON.stringify(lines));

out(`[ribcage] ${parts.length} parts · ${nv} verts · ${nf} tris`);
out(`[ribcage] -> ${path.join(dir, 'ribcage.glb')}`);
{
  let lv = 0, lf = 0;
  for (const p of lungParts) { lv += p.pos.length / 3; lf += p.idx.length / 3; }
  out(`[lungs] ${lungParts.length} lobes · ${lv} verts · ${lf} tris`);
}
