// 腿骨 —— 几何：2D（SVG 原件整平）与 3D（多块骨头拼成的骨架，含脚掌）
// 3D 只用来算位置/法线；落笔仍是 2D 平涂：白填充 + 一条中性深灰描边，无光照。
// 世界坐标：X 向右后、Z 向左后、Y 向上；等距投影用 core/iso.js 的 iso()。
import LEG from './assets/leg.json';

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

// ── 胸廓：12 对肋骨 + 胸骨 + 脊柱（同样的 {pts, r} 结构，直接复用采样与描边）──
export function ribcage() {
  const parts = [];
  // 朝向：正面偏左 58°（不是正对角），胸骨在屏幕左下、脊柱右上，前后不重叠
  const PHI = 58 * Math.PI / 180;
  const D = [Math.cos(PHI), Math.sin(PHI)];      // 前（朝向镜头）
  const L = [Math.sin(PHI), -Math.cos(PHI)];     // 侧（屏幕向右）
  const RIBS = 12, N = 18;
  const Y0 = 52, Y1 = 7;                         // 第 1 对到第 12 对的脊柱端高度
  const yOf = t => lerp(Y0, Y1, t);
  // 侧面最大半径：上窄下宽，最宽在第 8–9 对附近，浮肋再收一点
  const rOf = t => t < 0.62 ? lerp(8.4, 14.4, sm(t / 0.62)) : lerp(14.4, 12.6, sm((t - 0.62) / 0.38));
  // 前端（贴胸骨）的半宽：上端窄（胸骨柄）、下端宽（胸骨体）
  const fOf = t => lerp(4.2, 5.2, sm(t * 1.15));

  for (let i = 0; i < RIBS; i++) {
    const t = i / (RIBS - 1);
    const y0 = yOf(t);
    const R = rOf(t), F = fOf(t);
    const drop = i >= 10 ? 1.0 : 1.6 + 3.0 * t;          // 越往下，向前下垂越多（浮肋不垂）
    const amax = i >= 10 ? lerp(2.05, 1.45, (i - 10) / 1) : Math.PI * 0.995;  // 最后两对是浮肋，不到胸骨

    for (const side of [-1, 1]) {
      const pts = [], rs = [];
      for (let k = 0; k <= N; k++) {
        const a = (amax * k) / N;
        const lobe = R * (0.92 + 0.14 * Math.sin(a));
        const kf = sm((a - 0.66 * Math.PI) / (0.34 * Math.PI));
        const rr = lerp(lobe, F, kf);            // 到前端统一收到 F，肋骨都落到胸骨上
        const ux = Math.cos(a) * -D[0] + Math.sin(a) * side * L[0];
        const uz = Math.cos(a) * -D[1] + Math.sin(a) * side * L[1];
        const y = y0 - drop * Math.pow(a / Math.PI, 1.35);
        pts.push([ux * rr, y, uz * rr]);
        rs.push(0.58 + 0.12 * Math.cos(a));      // 靠脊柱略粗，靠胸骨略细
      }
      parts.push({ name: 'rib', ...tube(pts, rs, 1) });
    }
  }
  // 胸骨：正前方一块竖板，上窄下宽
  parts.push({ name: 'sternum', ...tube([
    [D[0] * 3.0, 51.5, D[1] * 3.0], [D[0] * 3.9, 42, D[1] * 3.9],
    [D[0] * 5.0, 28, D[1] * 5.0], [D[0] * 5.2, 15, D[1] * 5.2]], [1.15, 1.55, 1.6, 1.15], 5) });
  // 脊柱：后方一列；每对肋骨的起点处加一块椎体
  parts.push({ name: 'spine', ...tube([[-D[0] * 5.4, 50.5, -D[1] * 5.4], [-D[0] * 5.8, 30, -D[1] * 5.8], [-D[0] * 5.5, 6, -D[1] * 5.5]], [1.5, 1.7, 1.4], 8) });
  for (let i = 0; i < RIBS; i++) {
    const half = 1.5;
    const y = yOf(i / (RIBS - 1));
    parts.push({ name: 'vertebra', ...tube([
      [-D[0] * 5.6 - L[0] * half, y, -D[1] * 5.6 - L[1] * half],
      [-D[0] * 5.6 + L[0] * half, y, -D[1] * 5.6 + L[1] * half]], [1.3, 1.3], 2) });
  }
  return parts;
}
