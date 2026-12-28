// 腿骨 —— 几何：2D（SVG 原件整平）与 3D（多块骨头拼成的骨架，含脚掌）
// 3D 只用来算位置/法线；落笔仍是 2D 平涂：白填充 + 一条中性深灰描边，无光照。
// 世界坐标：X 向右后、Z 向左后、Y 向上；等距投影用 core/iso.js 的 iso()。
import LEG from '../assets/leg.json';

const sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;

// ── SVG：骨骼路径（已剔除胶片边框与软组织）与它的比例 ──
export const SVG_LEG = {
  viewBox: LEG.viewBox,
  film: LEG.film,
  bones: LEG.bones,
  height: 95.3,         // 骨高（SVG 单位，实测：bbox 32.2 → 127.5）
  base: [78.0, 127.5],  // 脚底中点（SVG 单位）
  tilt: -4.4,           // 原稿里骨骼的倾角（度）：顶端偏右 4.4°，整平时转回来
};

// ── 3D 骨架：每条骨 = 3D 折线 + 每点半径 ──
const H = 62;                       // 骨高（世界单位，脚底落在地面 y≈0.8）
const AX = 1.7, AZ = 0.15;          // 胫骨轴线的水平位置

function tube(pts, r, n = 6) {      // 沿折线细分，便于取点与描边
  const out = { pts: [], r: [] };
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < n; j++) {
    const k = j / n;
    out.pts.push([lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k), lerp(pts[i][2], pts[i + 1][2], k)]);
    out.r.push(lerp(r[i], r[i + 1], k));
  }
  out.pts.push(pts[pts.length - 1]); out.r.push(r[r.length - 1]);
  return out;
}

export function skeleton() {
  const parts = [];

  // 胫骨：踝 → 膝，中段略细，膝部膨大
  {
    const pts = [], rs = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, y = lerp(4.4, H - 1.2, t);
      pts.push([AX + 0.45 * Math.sin(Math.PI * t), y, AZ]);
      rs.push(3.5 - 0.5 * sm((t - 0.15) / 0.35) + 3.1 * Math.exp(-(((t - 0.90) / 0.16) ** 2)));
    }
    parts.push({ name: 'tibia', ...tube(pts, rs) });
  }
  // 腓骨：细，外侧，两端不到顶
  {
    const pts = [], rs = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, y = lerp(4.2, H - 6.0, t);
      pts.push([AX + 4.3 - 0.5 * Math.sin(Math.PI * t), y, AZ - 0.5]);
      rs.push(1.45 - 0.3 * sm((t - 0.1) / 0.3) + 0.3 * Math.exp(-(((t - 0.05) / 0.08) ** 2)) + 0.3 * Math.exp(-(((t - 0.97) / 0.06) ** 2)));
    }
    parts.push({ name: 'fibula', ...tube(pts, rs) });
  }
  // 膝：两枚髁（左右各一个短粗块），读作膝关节

  // 踝：内外踝两个小疙瘩
  for (const dz of [-2.5, 2.5]) {
    parts.push({ name: 'malleolus', ...tube([[AX, 5.4, AZ + dz], [AX, 4.4, AZ + dz]], [1.45, 1.25], 3) });
  }
  // 跟骨（脚跟）
  parts.push({ name: 'heel', ...tube([[AX, 4.2, AZ], [AX - 2.6, 2.6, AZ + 0.1], [AX - 5.6, 1.7, AZ + 0.15]], [2.3, 2.0, 1.45], 5) });
  // 距骨 + 中足
  parts.push({ name: 'midfoot', ...tube([[AX, 4.3, AZ], [AX + 2.6, 3.4, AZ], [AX + 4.4, 3.0, AZ]], [2.0, 1.85, 1.7], 4) });
  // 跖骨 ×5：向外扇形展开；每根再接两节趾骨
  const META = 5;
  for (let i = 0; i < META; i++) {
    const k = i / (META - 1), spread = lerp(-3.1, 3.1, k);
    const base = [AX + 4.3, 3.0, AZ + spread * 0.35];
    const mid = [AX + 8.4, 2.1, AZ + spread * 0.72];
    const tip = [AX + 12.2, 1.35, AZ + spread];
    parts.push({ name: 'meta', ...tube([base, mid, tip], [1.15, 0.95, 0.85], 4) });
    const t1 = [tip[0] + 2.9, 1.1, tip[2] + spread * 0.08];
    const t2 = [t1[0] + 2.1, 0.95, t1[2]];
    parts.push({ name: 'toe', ...tube([tip, t1, t2], [0.8, 0.7, 0.55], 3) });
  }
  return parts;
}

// ── 采样：在骨面上撒点，返回位置 + 法线 + 轴心（用于前后排序）──
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function sampleSkeleton({ minD = 2.6, seed = 7, footDensity = 0.55, parts: partsIn = null } = {}) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const parts = partsIn || skeleton();
  const pts = [];
  const near = (X, Y, Z) => pts.some(p => (p.X - X) ** 2 + (p.Y - Y) ** 2 + (p.Z - Z) ** 2 < minD * minD);
  const isFoot = n => n === 'heel' || n === 'midfoot' || n === 'meta' || n === 'toe';
  const baseCount = { tibia: 150, fibula: 46, condyle: 7, malleolus: 5, heel: 22, midfoot: 16, meta: 12, toe: 9,
    rib: 7, sternum: 14, spine: 8, vertebra: 3 };

  for (const part of parts) {
    const target = Math.max(1, Math.round((baseCount[part.name] ?? 10) * (isFoot(part.name) ? footDensity : 1)));
    const segs = []; let total = 0;
    for (let i = 0; i < part.pts.length - 1; i++) {
      const p0 = part.pts[i], p1 = part.pts[i + 1];
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) * part.r[i];
      segs.push({ p0, p1, len, r0: part.r[i], r1: part.r[i + 1] }); total += len;
    }
    let made = 0;
    for (let i = 0; i < target * 40 && made < target; i++) {
      let pick = rnd() * total, s = segs[0];
      for (const g of segs) { pick -= g.len; if (pick <= 0) { s = g; break; } }
      const k = rnd();
      const ax = [lerp(s.p0[0], s.p1[0], k), lerp(s.p0[1], s.p1[1], k), lerp(s.p0[2], s.p1[2], k)];
      const rr = lerp(s.r0, s.r1, k);
      const dir = nrm([s.p1[0] - s.p0[0], s.p1[1] - s.p0[1], s.p1[2] - s.p0[2]]);
      const ref = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const n1 = nrm(cross(dir, ref)), n2 = nrm(cross(dir, n1));
      const th = rnd() * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th);
      const n = [n1[0] * ct + n2[0] * st, n1[1] * ct + n2[1] * st, n1[2] * ct + n2[2] * st];
      const X = ax[0] + n[0] * rr, Y = ax[1] + n[1] * rr, Z = ax[2] + n[2] * rr;
      if (near(X, Y, Z)) continue;
      pts.push({ part: part.name, X, Y, Z, nx: n[0], ny: n[1], nz: n[2], ax: ax[0], az: ax[2] });
      made++;
    }
  }
  return pts;
}


// ════════════════════════════════════════════════════════════════════
// 胸廓（低多边形网格）：12 对肋骨 + 胸骨 + 脊柱
// 每块骨是一个 group（三角面数组），渲染时整组先描深灰轮廓、再填白 ——
// 所以面片之间不出现内部边，只在骨与骨的重叠处留一条线。
// 体坐标：u 横向（+ = 画面右）、v 前方（+ = 朝向镜头）、y 向上。
// ════════════════════════════════════════════════════════════════════
const PHI = 62 * Math.PI / 180;                      // 身体朝向：胸口朝镜头偏左，胸骨在前、脊柱在后分开
const SC = 1.22;                                     // 整体尺度（与腿骨的存在感对齐）
const F_DIR = [Math.cos(PHI), Math.sin(PHI)];        // 前 → 世界 (X,Z)
const L_DIR = [Math.sin(PHI), -Math.cos(PHI)];       // u → 世界 (X,Z)
const P3 = (u, y, v) => [F_DIR[0] * v * SC + L_DIR[0] * u * SC, y * SC, F_DIR[1] * v * SC + L_DIR[1] * u * SC];
const n3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

const CS6 = [[1, 0], [0.55, 1], [-0.55, 1], [-1, 0], [-0.55, -1], [0.55, -1]];   // 六边形截面
const CS4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
// 横截面的侧向参考点：让 R 落在 lateral 上（竖直骨段若用身体轴会与切线平行、截面退化）
const axSide = p => [p[0] + L_DIR[0], p[1], p[2] + L_DIR[1]];

// 沿折线扫出实体：hw = 沿 B 的半宽，ht = 沿径向的半厚（都可给函数，逐站变化）
function sweep(centers, hw, ht, cs, axisOf) {
  const rings = [];
  for (let k = 0; k < centers.length; k++) {
    const p = centers[k];
    const p0 = centers[Math.max(0, k - 1)], p1 = centers[Math.min(centers.length - 1, k + 1)];
    const T = n3([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
    const ax = axisOf(p);
    let R = n3([p[0] - ax[0], 0, p[2] - ax[2]]);
    if (!isFinite(R[0]) || (R[0] === 0 && R[2] === 0)) R = [L_DIR[0], 0, L_DIR[1]];
    let B = n3(cross(T, R));
    if (Math.hypot(B[0], B[1], B[2]) < 0.2) B = [0, 1, 0];
    const w = typeof hw === 'function' ? hw(k) : hw;
    const t = typeof ht === 'function' ? ht(k) : ht;
    rings.push(cs.map(([a, b]) => [p[0] + B[0] * w * a + R[0] * t * b, p[1] + B[1] * w * a + R[1] * t * b, p[2] + B[2] * w * a + R[2] * t * b]));
  }
  const tris = [], n = cs.length;
  for (let k = 0; k < rings.length - 1; k++) {
    const A = rings[k], Bn = rings[k + 1];
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      tris.push([A[j], A[j2], Bn[j2]], [A[j], Bn[j2], Bn[j]]);
    }
  }
  const last = rings[rings.length - 1];
  for (let j = 1; j < n - 1; j++) {
    tris.push([rings[0][0], rings[0][j + 1], rings[0][j]]);
    tris.push([last[0], last[j], last[j + 1]]);
  }
  return tris;
}

export function ribMesh() {
  const groups = [];
  const RIBS = 12, N = 20;
  const BF = 9.4;                                   // 前端（胸骨面）统一的深度
  const yTop = t => 50 - 39 * Math.pow(t, 1.22);
  const Wof = t => t < 0.63 ? lerp(7.0, 15.0, sm(t / 0.63)) : lerp(15.0, 11.6, sm((t - 0.63) / 0.37));
  const Bof = t => t < 0.63 ? lerp(5.1, 9.2, sm(t / 0.63)) : lerp(9.2, 7.8, sm((t - 0.63) / 0.37));
  // 弧长：前 7 对到胸骨；8–10 到肋缘；11、12 是浮肋
  const AMAX = [1, 1, 1, 1, 1, 1, 1, 0.985, 0.955, 0.925, 0.74, 0.60].map(k => Math.PI * k);
  const sternHW = y => y >= 45 ? lerp(3.25, 3.75, sm((y - 45) / 8))
    : y >= 29 ? lerp(2.55, 3.25, sm((y - 29) / 16))
      : lerp(0.75, 2.55, sm((y - 24) / 5));

  // ── 肋骨：曲线 + 扁截面（宽 1.3、厚 0.5）──
  for (let i = 0; i < RIBS; i++) {
    const t = i / (RIBS - 1), W = Wof(t), Bb = Bof(t), yt = yTop(t);
    const amax = AMAX[i], drop = 3.4 + 7.2 * sm(t);
    for (const side of [-1, 1]) {
      const ctr = [];
      for (let k = 0; k <= N; k++) {
        const a = amax * k / N;
        const y = yt - drop * Math.pow(a / Math.PI, 1.45);
        const v = lerp(-Bb, BF, (1 - Math.cos(a)) / 2);
        const edge = i <= 6 ? sternHW(y) - 0.2 : 0;                 // 前 7 对落到胸骨边
        const u = (Math.sin(a) * W * (0.94 + 0.10 * Math.sin(a)) + edge * sm(a / amax)) * side;
        ctr.push(P3(u, y, v));
      }
      const tris = sweep(ctr, k => 1.55 - 0.50 * (k / N), k => 0.32 - 0.08 * (k / N), CS6,
        p => [0, p[1], 0]);
      groups.push({ name: 'rib', tris });
    }
  }

  // ── 胸骨：一块竖板，上宽（柄）中直（体）下尖（剑突）──
  {
    const LV = [[44.0, 1.78], [42, 1.62], [38, 1.55], [34, 1.5], [30.5, 1.42], [28.4, 1.0], [27.2, 0.35]];
    const vB = BF - 0.05, vF = BF + 0.52, tris = [];
    const quad = (A, B, C, D) => tris.push([A, B, C], [A, C, D]);
    const ring = (y, w) => [P3(w, y, vF), P3(-w, y, vF), P3(-w, y, vB), P3(w, y, vB)];
    const R = LV.map(([y, w]) => ring(y, w));
    for (let k = 0; k < R.length - 1; k++) for (let j = 0; j < 4; j++) {
      const j2 = (j + 1) % 4;
      quad(R[k][j], R[k][j2], R[k + 1][j2], R[k + 1][j]);
    }
    quad(R[0][0], R[0][1], R[0][2], R[0][3]);
    const L = R[R.length - 1];
    quad(L[0], L[1], L[2], L[3]);
    groups.push({ name: 'sternum', tris });
  }

  // ── 脊柱：11 块椎体 + 棘突，连成一列（细，藏在肋骨后面）──
  {
    const tris = [];
    for (let i = 1; i < RIBS; i++) {
      const t = i / (RIBS - 1), Bb = Bof(t), y = yTop(t) - 0.5;
      // 椎体：前后薄、左右宽的一段方柱（横截面沿 lateral 展开）
      tris.push(...sweep([P3(0, y, -Bb - 0.1), P3(0, y, -Bb - 1.9)], 1.05, 1.5, CS4, axSide));
      // 棘突：向后下方伸出，逐渐收细
      tris.push(...sweep([
        P3(0, y - 0.2, -Bb - 1.8), P3(0, y - 1.5, -Bb - 3.2), P3(0, y - 2.2, -Bb - 3.8),
      ], k => [0.58, 0.36, 0.18][k], k => [0.66, 0.42, 0.2][k], CS4, axSide));
    }
    groups.push({ name: 'spine', tris });
  }

  // 落到地面：把整体下移，使最低点站在网格平面（y ≈ 0.8）上
  let minY = Infinity;
  for (const g of groups) for (const tri of g.tris) for (const q of tri) if (q[1] < minY) minY = q[1];
  const dy = 0.8 - minY;
  for (const g of groups) for (const tri of g.tris) for (const q of tri) q[1] += dy;

  return groups;
}

// ── 在网格面上撒点（按面积加权），返回位置 + 面法线 ──
export function sampleMesh(groups, { count = 190, minD = 2.2, seed = 7 } = {}) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const faces = [];
  let total = 0;
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  for (const g of groups) for (const [A, B, C] of g.tris) {
    const ab = sub(B, A), ac = sub(C, A);
    const n = cross(ab, ac);
    const area = Math.hypot(n[0], n[1], n[2]) / 2;
    if (area < 1e-6) continue;
    const c = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
    faces.push({ A, B, C, c, n: n3(n), area, part: g.name });
    total += area;
  }
  const pts = [];
  const near = (p) => pts.some(q => (q.X - p[0]) ** 2 + (q.Y - p[1]) ** 2 + (q.Z - p[2]) ** 2 < minD * minD);
  for (let tries = 0; tries < count * 60 && pts.length < count; tries++) {
    let pick = rnd() * total, f = faces[0];
    for (const g of faces) { pick -= g.area; if (pick <= 0) { f = g; break; } }
    let r1 = rnd(), r2 = rnd();
    if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const X = f.A[0] + (f.B[0] - f.A[0]) * r1 + (f.C[0] - f.A[0]) * r2;
    const Y = f.A[1] + (f.B[1] - f.A[1]) * r1 + (f.C[1] - f.A[1]) * r2;
    const Z = f.A[2] + (f.B[2] - f.A[2]) * r1 + (f.C[2] - f.A[2]) * r2;
    if (near([X, Y, Z])) continue;
    pts.push({ part: f.part, X, Y, Z, nx: f.n[0], ny: f.n[1], nz: f.n[2], ax: 0, az: 0 });
  }
  return pts;
}
