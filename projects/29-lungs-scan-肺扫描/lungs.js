// ════════════════════════════════════════════════════════════════
//  肺扫描 · 造型数据（冠状位解剖轮廓 + 半调点阵，局部坐标单位 = 设计单位 u，y 向下为正）
//
//  结构按真实解剖来：
//    · 右肺（画面左）：三叶 —— 上叶 / 中叶 / 下叶，斜裂 + 水平裂；更宽更高
//    · 左肺（画面右）：两叶 —— 斜裂；内侧下缘心切迹 + 舌叶，内侧上缘主动脉压迹
//    · 气管（软骨环）→ 隆突 → 右主支气管（粗短陡）/ 左主支气管（细长横）
//    · 支气管树：从肺门放射的叶 / 段 / 三级细支，末端带肺泡小簇
//    · 半调点阵：轮廓带深色点、内部粉点 / 青绿点成片、肺裂留缝、支气管树用深色点链
//    · 9 个 landmark：目标点 + 方框位置（扫描线经过时点亮）
//
//  随机量在 createLungs() 里一次算好（同一 seed → 每帧一致）
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, TAU } from '../../core/math.js';

export const CONFIG = {
  scale: 1.06,         // 造型整体放大倍数（局部单位 → 设计单位）
  step: 1.12,          // 半调点阵间距
};

const cr = (a, b, c, d, u) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);

export function closedSpline(pts, seg = 8) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < seg; j++) {
      const u = j / seg;
      out.push([cr(p0[0], p1[0], p2[0], p3[0], u), cr(p0[1], p1[1], p2[1], p3[1], u)]);
    }
  }
  return out;
}

export function openSpline(pts, seg = 10) {
  const n = pts.length, out = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let j = 0; j < seg; j++) {
      const u = j / seg;
      out.push([cr(p0[0], p1[0], p2[0], p3[0], u), cr(p0[1], p1[1], p2[1], p3[1], u)]);
    }
  }
  out.push(pts[n - 1]);
  return out;
}

// 按弧长重采样一条折线
function resample(pts, step) {
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1], b = pts[i];
    let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (seg < 1e-9) continue;
    let d = step - acc;
    while (d <= seg) {
      const k = d / seg;
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      d += step;
    }
    acc = seg - (d - step);
  }
  return out;
}

// ── 轮廓（顺时针，从肺尖开始）
const SIL_R = [
  [-12.0, -38.4], [-19.0, -36.6], [-26.0, -32.6], [-31.0, -26.4], [-33.8, -18.4], [-35.2, -9.0],
  [-35.6, 0.0], [-35.2, 9.0], [-34.0, 18.0], [-31.8, 26.0], [-28.6, 32.2], [-24.4, 35.6],
  [-19.2, 37.2], [-13.6, 37.2], [-9.0, 35.4], [-6.0, 31.6],
  [-4.6, 26.0], [-4.1, 18.0], [-3.9, 9.0], [-4.0, 0.0], [-4.4, -6.0],
  [-6.4, -10.5], [-7.2, -14.5], [-6.0, -18.5],
  [-4.6, -22.5], [-4.0, -27.5], [-4.6, -32.0], [-6.8, -35.8], [-9.2, -37.8],
];
const SIL_L = [
  [10.0, -37.6], [16.5, -36.0], [22.6, -32.4], [27.6, -26.6], [30.8, -19.2], [32.5, -10.5],
  [33.2, -1.0], [33.0, 8.5], [32.0, 17.0], [30.0, 24.8], [27.0, 30.8], [23.0, 34.6],
  [18.4, 36.6], [13.8, 36.8], [10.6, 35.2], [8.9, 31.4],
  [8.7, 24.0], [9.8, 18.5], [11.8, 14.0], [13.6, 9.6], [13.8, 6.2], [12.0, 3.6],
  [9.0, 1.4], [6.4, -3.0], [5.8, -6.6],
  [7.2, -10.8], [7.9, -14.8], [6.4, -18.8],
  [5.2, -22.8], [5.6, -27.0], [5.4, -31.0], [6.4, -34.4], [8.4, -36.8],
];

// ── 肺裂
const FISS_R = [
  [[-30.6, -9.5], [-24.0, -9.8], [-17.5, -9.0], [-11.5, -7.9], [-7.4, -7.2]],
  [[-28.2, -9.9], [-23.4, -4.6], [-18.6, 2.4], [-14.2, 10.2], [-10.6, 19.0], [-8.2, 27.2], [-7.3, 32.4]],
];
const FISS_L = [
  [[25.4, -10.4], [21.2, -4.2], [17.4, 3.0], [14.2, 10.6], [11.8, 19.0], [10.4, 26.8], [9.9, 31.8]],
];

// ── 支气管树：[pts, w0, w1]
const TREE_R = [
  [[[-6.8, -14.2], [-7.6, -18.5], [-9.2, -23.0], [-11.8, -28.5], [-14.6, -33.2], [-16.0, -35.4]], 1.55, 0.55],
  [[[-9.2, -23.0], [-13.6, -26.2], [-18.4, -29.6]], 0.80, 0.42],
  [[[-7.6, -18.5], [-5.6, -24.0], [-5.8, -29.6]], 0.72, 0.40],
  [[[-6.8, -14.2], [-11.4, -13.0], [-16.8, -12.4], [-22.4, -11.6], [-27.6, -10.2]], 1.35, 0.50],
  [[[-16.8, -12.4], [-20.4, -16.0], [-24.6, -19.8]], 0.70, 0.38],
  [[[-6.8, -14.2], [-8.2, -8.5], [-10.4, -2.5], [-13.4, 4.5], [-16.0, 12.5], [-18.4, 21.0], [-19.6, 28.5]], 1.60, 0.58],
  [[[-8.2, -8.5], [-13.2, -6.6], [-19.0, -4.8], [-25.0, -3.0]], 0.85, 0.42],
  [[[-13.4, 4.5], [-10.0, 8.0], [-8.8, 14.5], [-9.2, 21.0], [-10.0, 26.5]], 0.75, 0.40],
  [[[-16.0, 12.5], [-21.0, 14.6], [-25.4, 18.8]], 0.70, 0.38],
  [[[-10.4, -2.5], [-16.0, -1.0], [-21.5, 1.8]], 0.68, 0.38],
  [[[-11.8, -28.5], [-9.6, -31.5], [-8.6, -34.6]], 0.45, 0.22],
  [[[-18.4, -29.6], [-21.4, -27.6], [-24.2, -26.2]], 0.42, 0.20],
  [[[-22.4, -11.6], [-25.4, -13.6], [-28.0, -15.8]], 0.42, 0.20],
  [[[-19.0, -4.8], [-21.4, -7.2], [-24.0, -8.8]], 0.42, 0.20],
  [[[-16.0, 12.5], [-19.8, 9.6], [-23.4, 7.2]], 0.42, 0.20],
  [[[-10.0, 26.5], [-13.2, 28.0], [-15.6, 30.6]], 0.42, 0.20],
  [[[-21.5, 1.8], [-23.0, 5.2], [-25.6, 8.2]], 0.40, 0.20],
];
const TREE_L = [
  [[[7.2, -14.4], [8.2, -19.0], [10.0, -24.0], [12.6, -29.6], [14.6, -33.6], [15.4, -35.0]], 1.50, 0.55],
  [[[10.0, -24.0], [14.6, -27.2], [19.0, -30.4]], 0.78, 0.42],
  [[[8.2, -19.0], [6.4, -24.4], [6.2, -29.8]], 0.70, 0.40],
  [[[7.2, -14.4], [10.4, -10.2], [13.2, -5.2], [13.8, 0.6], [12.4, 6.8]], 1.25, 0.50],
  [[[13.2, -5.2], [17.6, -7.4], [22.0, -10.0]], 0.68, 0.38],
  [[[7.2, -14.4], [8.4, -7.8], [10.6, -0.6], [13.8, 7.2], [16.6, 15.5], [18.4, 23.0], [18.4, 29.4]], 1.60, 0.58],
  [[[8.4, -7.8], [13.6, -6.0], [19.4, -4.2], [24.6, -2.6]], 0.85, 0.42],
  [[[13.8, 7.2], [10.4, 10.6], [9.8, 17.0], [10.6, 23.5], [11.6, 28.0]], 0.74, 0.40],
  [[[16.6, 15.5], [21.6, 17.0], [25.4, 21.0]], 0.70, 0.38],
  [[[12.6, -29.6], [10.6, -32.2], [9.8, -34.8]], 0.45, 0.22],
  [[[19.0, -30.4], [22.2, -28.6], [24.8, -27.2]], 0.42, 0.20],
  [[[22.0, -10.0], [25.0, -12.0], [27.6, -14.2]], 0.42, 0.20],
  [[[19.4, -4.2], [21.8, -6.6], [24.4, -8.2]], 0.42, 0.20],
  [[[16.6, 15.5], [20.8, 12.2], [24.4, 9.6]], 0.42, 0.20],
  [[[11.6, 28.0], [14.8, 29.6], [17.0, 32.0]], 0.42, 0.20],
  [[[24.6, -2.6], [26.2, 0.6], [28.0, 3.8]], 0.40, 0.20],
];

// ── 气管 + 主支气管；隆突在肺尖下方
const TRACHEA_LINE = [[0, -48.0], [0, -41.0], [0, -33.0], [0, -27.4], [0, -24.4]];
const MAIN_R = [[[0, -25.0], [-1.5, -22.6], [-4.5, -18.6], [-7.3, -14.4]], 4.3, 3.5];
const MAIN_L = [[[0, -25.0], [1.9, -22.6], [4.8, -18.8], [7.7, -15.0]], 3.8, 3.0];

// ── 示踪路径：气管口 → 隆突 → 左主支气管 → 左肺下叶支气管
const TRACER_RAW = [
  [0, -48.5], [0, -41], [0, -33], [0, -25.4], [1.9, -22.6], [4.8, -18.8], [7.7, -15.0],
  [8.4, -7.8], [10.6, -0.6], [13.8, 7.2], [16.6, 15.5],
];

// ── 9 个 landmark：t 目标点 / b 方框中心 / side 0 右肺 · 1 左肺 · -1 气管（不随呼吸动）
const LANDMARKS = [
  { id: '1', t: [0.0, -43.5], b: [-11.5, -45.5], side: -1, lab: 'left' },   // 气管上段
  { id: '2', t: [-12.5, -34.5], b: [-22.0, -38.0], side: 0, lab: 'left' },  // 右肺尖
  { id: '3', t: [13.5, -33.5], b: [24.0, -37.5], side: 1, lab: 'right' },   // 左肺尖
  { id: '4', t: [0.0, -23.5], b: [11.5, -22.5], side: -1, lab: 'right' },   // 隆突
  { id: '5', t: [-7.5, -13.0], b: [-15.0, -15.5], side: 0, lab: 'left' },   // 右肺门
  { id: '6', t: [8.4, -13.0], b: [16.5, -10.5], side: 1, lab: 'right' },    // 左肺门
  { id: '7', t: [29.5, -2.0], b: [35.8, -5.0], side: 1, lab: 'right' },     // 左肺外缘
  { id: '8', t: [16.6, 15.5], b: [25.0, 19.0], side: 1, lab: 'right' },     // 左肺下叶（示踪终点）
  { id: '9', t: [-18.0, 28.0], b: [-30.5, 26.0], side: 0, lab: 'left' },    // 右肺底
];

function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function distToPoly(x, y, poly) {
  let best = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j][0], ay = poly[j][1], bx = poly[i][0], by = poly[i][1];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2);
    const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    if (d < best) best = d;
  }
  return best;
}

// 半调点阵配色索引：0 轮廓深色 · 1–3 玫瑰粉（中/深/浅）· 4–5 青绿（深/浅）· 6 支气管深色
export const TONES = ['#7B3E4E', '#EFA7B3', '#E78F9F', '#F6C9D0', '#1F9C8B', '#4FB4A3', '#8B4657'];

export function createLungs(cfg = CONFIG) {
  const step = cfg.step;

  const buildSide = (silPts, fissPts, treeDef, hilum, li) => {
    const r = rng(291 + li * 17);
    const sil = closedSpline(silPts, 8);
    const fiss = fissPts.map(f => openSpline(f, 10));
    const tree = treeDef.map(([pts, w0, w1]) => ({ pts: openSpline(pts, 10), w0, w1 }));
    const maxDist = 52;

    const dots = [];
    // ── 半调方格点阵
    let row = 0;
    for (let y = -40; y <= 39; y += step * 0.866, row++) {
      const xo = row % 2 ? step * 0.5 : 0;
      for (let x = -37 + xo; x <= 37; x += step) {
        if (!inPoly(x, y, sil)) continue;
        const d = distToPoly(x, y, sil);
        // 肺裂留缝
        let fd = 1e9;
        for (const f of fiss) for (const q of f) { const dd = Math.hypot(x - q[0], y - q[1]); if (dd < fd) fd = dd; }
        if (d > 1.15 && fd < 0.62) continue;

        const hd = Math.hypot(x - hilum[0], y - hilum[1]);
        const order = clamp(hd / maxDist + (r() - 0.5) * 0.06);
        const jit = r();

        if (d < 1.3) {
          dots.push({ x, y, r: 0.38 + 0.12 * r(), tone: 0, a: 0.94, order, jit, ph: r() * TAU, sp: 0.5 + 0.7 * r(), kind: 0 });
          continue;
        }
        // 内部：底部 / 内侧 / 肺裂 / 肺门附近更密
        const py = clamp((y + 38) / 76);
        const mn = li === 0 ? clamp((x + 35) / 70) : clamp((35 - x) / 70);
        const nz = 0.5 + 0.5 * Math.sin(x * 0.36 + y * 0.21 + li * 1.7) * Math.cos(y * 0.30 - x * 0.15 + li);
        const fboost = fd < 2.2 ? 0.5 * (1 - fd / 2.2) : 0;
        const hboost = hd < 10 ? 0.4 * (1 - hd / 10) : 0;
        const p = clamp(0.24 + 0.42 * py + 0.24 * mn + 0.24 * nz + fboost + hboost);
        if (r() > p) continue;

        // 青绿成片（类似参考图的绿色区块）
        const tm = Math.sin(x * 0.42 + y * 0.17 + li * 2.1) * Math.cos(y * 0.36 - x * 0.19 + li * 0.7);
        let tone;
        if (tm > 0.38 && r() < 0.72) tone = r() < 0.45 ? 4 : 5;
        else {
          const n1 = 0.5 + 0.5 * Math.sin(x * 0.31 + y * 0.24 + li) * Math.cos(y * 0.27 - x * 0.12 + li * 0.5);
          tone = n1 < 0.36 ? 2 : (n1 < 0.72 ? 1 : 3);
        }
        dots.push({
          x, y, r: 0.24 + 0.26 * r(), tone, a: 0.62 + 0.34 * r(),
          order, jit, ph: r() * TAU, sp: 0.5 + 0.9 * r(), kind: 1,
        });
      }
    }

    // ── 支气管树：沿样条的深色点链，近粗远细
    for (const br of tree) {
      const path = resample(br.pts, 0.74);
      const n = path.length;
      for (let i = 0; i < n; i++) {
        const [x, y] = path[i];
        if (!inPoly(x, y, sil) || distToPoly(x, y, sil) < 1.05) continue;
        const f = i / Math.max(1, n - 1);
        const w = lerp(br.w0, br.w1, f);
        const hd = Math.hypot(x - hilum[0], y - hilum[1]);
        dots.push({
          x, y, r: 0.24 + w * 0.26, tone: 6, a: 0.88,
          order: clamp(hd / maxDist + r() * 0.04), jit: r(), ph: r() * TAU, sp: 0.5 + 0.7 * r(), kind: 2,
        });
      }
    }
    // 末端肺泡小簇
    for (const br of tree) {
      const e = br.pts[br.pts.length - 1], e2 = br.pts[br.pts.length - 3];
      const ang = Math.atan2(e[1] - e2[1], e[0] - e2[0]);
      for (const off of [0, 1.6, 1.6]) {
        const a = ang + (off ? (off === 1.6 ? 0.75 : -0.75) : 0);
        const px = e[0] + Math.cos(a) * (off ? 1.7 : 0), py = e[1] + Math.sin(a) * (off ? 1.7 : 0);
        if (!inPoly(px, py, sil) || distToPoly(px, py, sil) < 1.05) continue;
        const hd = Math.hypot(px - hilum[0], py - hilum[1]);
        dots.push({ x: px, y: py, r: off ? 0.3 : 0.42, tone: 6, a: 0.8, order: clamp(hd / maxDist), jit: r(), ph: r() * TAU, sp: 0.6, kind: 2 });
      }
    }

    return { dots, hilum, fiss, tree, sil };
  };

  const sides = [
    buildSide(SIL_R, FISS_R, TREE_R, [-6.9, -14.4], 0),
    buildSide(SIL_L, FISS_L, TREE_L, [7.3, -14.8], 1),
  ];

  // ── 气管 + 主支气管点阵（静态，不随呼吸动）
  const air = [];
  const trLine = resample(openSpline(TRACHEA_LINE, 12), 0.95);
  for (const [x, y] of trLine) {
    for (const s of [-1, 1]) air.push({ x: x + s * 1.55, y, r: 0.42, tone: 6, a: 0.9, order: clamp((-y - 24) / 26), jit: 0 });
  }
  // 软骨环（更小更淡）
  for (let y = -46.0; y <= -27.2; y += 2.1) {
    for (let k = -2; k <= 2; k++) {
      const x = k * 0.9;
      air.push({ x, y: y + 0.42 * (1 - (k / 2) ** 2), r: 0.22, tone: 6, a: 0.5, order: clamp((-y - 24) / 26), jit: 0 });
    }
  }
  for (const [def, w0, w1] of [MAIN_R, MAIN_L]) {
    const path = resample(openSpline(def, 12), 0.68);
    const n = path.length;
    for (let i = 0; i < n; i++) {
      const [x, y] = path[i];
      air.push({ x, y, r: 0.2 + lerp(w0, w1, i / (n - 1)) * 0.12, tone: 6, a: 0.88, order: 0, jit: 0 });
    }
  }

  // ── 示踪路径
  const tp = openSpline(TRACER_RAW, 14);
  const tLen = [0];
  for (let i = 1; i < tp.length; i++) tLen.push(tLen[i - 1] + Math.hypot(tp[i][0] - tp[i - 1][0], tp[i][1] - tp[i - 1][1]));
  const tTotal = tLen[tLen.length - 1];
  function tracerAt(s) {
    const d = clamp(s, 0, 1) * tTotal;
    let i = 1;
    while (i < tLen.length - 1 && tLen[i] < d) i++;
    const k = clamp((d - tLen[i - 1]) / (tLen[i] - tLen[i - 1] || 1));
    return [lerp(tp[i - 1][0], tp[i][0], k), lerp(tp[i - 1][1], tp[i][1], k)];
  }

  return {
    scale: cfg.scale, sides, air, landmarks: LANDMARKS,
    tracerAt, tracerTotal: tTotal, tracerEnd: tp[tp.length - 1],
  };
}
