// ════════════════════════════════════════════════════════════════
//  二进制多肽 · 造型 + 平涂绘制
//  3D 只用来算位置（正交投影）；落笔一律两色平涂：本色 + 本色混 45% 白
//  局部坐标：x 向右 · y 朝向观众 · z 向上（单位 ≈ 1 个键长）
// ════════════════════════════════════════════════════════════════
import { PALETTE as P } from '../../core/palette.js';
import { petalTones } from '../../core/elements/petal.js';
import { rng, clamp, lerp, TAU } from '../../core/math.js';
import { drawGlyph } from '../../core/sprites.js';

// 原子：N/O 用系列蓝，C 用金属灰，H 用更浅的灰（与参考图一致）
export const ELEM = {
  N: { r: 0.74, base: P.blue,  glyph: [P.blue, P.blue2, P.blue3], ink: P.blueDeep },
  O: { r: 0.64, base: P.blue,  glyph: [P.blue, P.blue2, P.blue3], ink: P.blueDeep },
  C: { r: 0.70, base: P.gray2, glyph: ['#878D96', P.gray, '#697077'], ink: P.ink },
  H: { r: 0.42, base: P.gray3, glyph: [P.gray, '#878D96'], ink: P.gray },
};

const GEOM_SCALE = 1.4;   // 坐标整体放大：让球与球之间留出看得见的键

// 三肽骨架（示意结构，非权威构象）：N端 → C端
const ATOMS = [
  ['N1',  'N',   0.00,  0.00,  0.00],
  ['CA1', 'C',   1.55,  0.55,  1.15],
  ['C1',  'C',   2.15,  1.35,  2.75],
  ['O1',  'O',   3.35,  1.90,  3.35],
  ['N2',  'N',   1.35,  2.10,  3.90],
  ['CA2', 'C',  -0.25,  2.90,  4.75],
  ['C2',  'C',  -1.80,  2.55,  6.45],
  ['O2',  'O',  -3.20,  3.15,  6.65],
  ['N3',  'N',  -2.05,  1.20,  7.85],
  ['CA3', 'C',  -3.25,  0.55,  8.95],
  ['C3',  'C',  -3.70, -0.45, 10.45],
  ['O3',  'O',  -2.60, -0.85, 11.25],
  ['O4',  'O',  -5.05, -0.85, 10.85],
  ['CB1', 'C',   2.75, -0.35,  0.65],
  ['CB2', 'C',  -1.45,  3.90,  5.35],
  // 氢
  ['H1a', 'H',  -1.20,  0.80, -0.40],
  ['H1b', 'H',  -0.55, -1.30,  0.60],
  ['HN2', 'H',   1.95,  3.05,  4.70],
  ['HN3', 'H',  -2.90,  0.95,  8.90],
  ['HC1', 'H',   0.95,  1.50,  0.30],
  ['HC2', 'H',   0.55,  4.00,  4.30],
  ['HC3', 'H',  -4.40,  1.10,  8.50],
  ['HB1a', 'H',  4.15, -0.50,  0.45],
  ['HB1b', 'H',  2.75, -1.70,  0.90],
  ['HB1c', 'H',  2.85,  0.25, -0.75],
  ['HB2a', 'H', -2.20,  5.10,  5.50],
  ['HB2b', 'H', -0.40,  4.75,  5.65],
  ['HB2c', 'H', -2.55,  3.80,  4.25],
];

const BONDS = [
  ['N1', 'CA1'], ['CA1', 'C1'], ['C1', 'O1', 2], ['C1', 'N2'], ['N2', 'CA2'],
  ['CA2', 'C2'], ['C2', 'O2', 2], ['C2', 'N3'], ['N3', 'CA3'], ['CA3', 'C3'],
  ['C3', 'O3', 2], ['C3', 'O4'],
  ['CA1', 'CB1'], ['CA2', 'CB2'],
  ['N1', 'H1a'], ['N1', 'H1b'], ['N2', 'HN2'], ['N3', 'HN3'],
  ['CA1', 'HC1'], ['CA2', 'HC2'], ['CA3', 'HC3'],
  ['CB1', 'HB1a'], ['CB1', 'HB1b'], ['CB1', 'HB1c'],
  ['CB2', 'HB2a'], ['CB2', 'HB2b'], ['CB2', 'HB2c'],
];

// ── 正交相机：绕 z 轴转 yaw，再按 tilt 俯视；返回 [屏幕 x, 屏幕 y, 深度] ──
export function camera({ yaw = 0.42, tilt = 0.30, scale = 1, cx = 0, cy = 0 }) {
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
  return ([x, y, z]) => {
    const x1 = x * cyaw + y * syaw, y1 = -x * syaw + y * cyaw;
    return [cx + x1 * scale, cy + (y1 * st - z * ct) * scale, y1 * ct + z * st];
  };
}

// 光：世界坐标里从左前上方来（与 15 锁链同一个方向）。只用来分「原色 / 亮面」两档，不做渐变
const LIGHT_W = (() => { const l = Math.hypot(-0.42, 0.55, 0.72); return [-0.42 / l, 0.55 / l, 0.72 / l]; })();

// 把光投到屏幕空间：返回 [lx, ly, lz]，lz 指向观众（决定亮面覆盖多少）
export function lightScreen({ yaw = 0.42, tilt = 0.30 }) {
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
  const [X, Y, Z] = LIGHT_W;
  const x1 = X * cyaw + Y * syaw, y1 = -X * syaw + Y * cyaw;
  const lx = x1, ly = y1 * st - Z * ct, lz = y1 * ct + Z * st;
  const n = Math.hypot(lx, ly, lz) || 1;
  return [lx / n, ly / n, lz / n];
}

// 本色向白混 k（暂无调用，留给需要浅色字的段落）
function lighten(hex, k = 0.6) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = v => Math.round(v + (255 - v) * k);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

// 建模型：原子 + 键 + 每颗原子的 0/1 壳（位置一次算好，seed 固定）
export function buildModel(seed = 17) {
  const R = rng(seed);
  const byId = new Map();
  const atoms = ATOMS.map(([id, el, x, y, z]) => {
    const e = ELEM[el], tone = petalTones(e.base);
    const a = { id, el, p: [x * GEOM_SCALE, y * GEOM_SCALE, z * GEOM_SCALE], r: e.r, base: e.base, hi: tone.hi, ink: e.ink, glyphCols: e.glyph, cloud: [] };
    byId.set(id, a); return a;
  });

  // 居中到包围盒中心
  const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const a of atoms) for (let k = 0; k < 3; k++) { bb[k] = Math.min(bb[k], a.p[k]); bb[k + 3] = Math.max(bb[k + 3], a.p[k]); }
  const mid = [0, 1, 2].map(k => (bb[k] + bb[k + 3]) / 2);
  for (const a of atoms) a.p = a.p.map((v, k) => v - mid[k]);

  const bonds = BONDS.map(([u, v, order = 1]) => ({ a: byId.get(u), b: byId.get(v), order }));

  // 0/1 壳：按球的正截面均匀撒点 + 每枚一个来自远方的入场方向
  for (const a of atoms) {
    const n = Math.round(1100 * a.r * a.r);           // 重原子 ~530–600 枚，氢 ~195 枚
    for (let i = 0; i < n; i++) {
      const ang = R() * TAU, rad = Math.sqrt(R()) * 0.92;
      const th = R() * TAU, ph = Math.acos(2 * R() - 1);  // 入场方向（球面均匀）
      const dist = 16 + R() * 30;
      const col = a.glyphCols[Math.floor(R() * a.glyphCols.length)];
      a.cloud.push({
        ux: Math.cos(ang) * rad, uy: Math.sin(ang) * rad,
        ch: R() < 0.5 ? '0' : '1',
        col,
        a: 0.78 + R() * 0.22,
        s: 0.78 + R() * 0.44,
        dx: Math.sin(ph) * Math.cos(th) * dist,
        dy: Math.sin(ph) * Math.sin(th) * dist,
        dz: Math.cos(ph) * dist,
        lag: R() * 0.55,                                  // 吸附到位的时间错落
        ph: R() * TAU,
      });
    }
  }

  return { atoms, bonds, bb: [bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]] };
}

// 适配画幅：让模型投影后正好占 targetH 像素高，中心落在 (cx, cy)
export function fit(model, { cx, cy, targetH, yaw = 0.42, tilt = 0.30 }) {
  const cam = camera({ yaw, tilt, scale: 1, cx: 0, cy: 0 });
  let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
  for (const a of model.atoms) {
    const [sx, sy] = cam(a.p);
    y0 = Math.min(y0, sy - a.r); y1 = Math.max(y1, sy + a.r);
    x0 = Math.min(x0, sx - a.r); x1 = Math.max(x1, sx + a.r);
  }
  const scale = targetH / (y1 - y0);
  const ox = cx - ((x0 + x1) / 2) * scale, oy = cy - ((y0 + y1) / 2) * scale;
  const c = camera({ yaw, tilt, scale, cx: ox, cy: oy });
  return { project: c, scale, ox, oy, yaw, tilt, light: lightScreen({ yaw, tilt }) };
}

// 把模型摆到屏幕：每个原子 → { x, y, r, depth }，按深度排序（远 → 近）
export function place(model, pose) {
  const out = model.atoms.map(a => {
    const [x, y, d] = pose.project(a.p);
    return { a, x, y, r: a.r * pose.scale, depth: d };
  });
  out.sort((m, n) => m.depth - n.depth);
  return out;
}

// ── 平涂球（两色：本色 + 原色混 45% 白），mat 决定亮面怎么落笔 ──
//  term  受光半球整片亮面，边界 = 明暗交界线（椭圆）
//  edge  球身实色，只有受光侧一圈亮边（15 锁链 v1 的做法）
//  split 沿光向把球切成两半（花瓣式分面）
//  dot   受光半球 + 一枚小高光点
export function drawSphere(ctx, x, y, r, base, hi, alpha = 1, L = [0, -0.6, 0.8], mat = 'term') {
  if (alpha <= 0.004 || r < 0.4) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = base;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  const m = Math.hypot(L[0], L[1]);
  if (m > 1e-3) {
    const a = Math.atan2(L[1], L[0]);
    if (mat === 'edge') {
      ctx.strokeStyle = hi;
      ctx.lineWidth = r * 0.24;
      ctx.beginPath(); ctx.arc(x, y, r * 0.88, a - 1.22, a + 1.22); ctx.stroke();
    } else if (mat === 'split') {
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
      ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = hi; ctx.fillRect(0, -r, r, 2 * r);
      ctx.restore();
    } else {
      const e = r * Math.min(1, Math.abs(L[2]));
      ctx.save();
      ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = hi;
      ctx.beginPath(); ctx.ellipse(0, 0, Math.max(0.001, e), r, 0, 0, TAU); ctx.fill();
      ctx.restore();
      if (mat === 'dot') {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(x + L[0] * r * 0.34, y + L[1] * r * 0.34, r * 0.15, 0, TAU); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

// 0/1 壳：壳里的每枚字形按 offset 画在球面上（g = 覆盖进度，light = 底下实体球的比例）
// 球还在时 0/1 用「墨色」（同色系更深一档），像写在球面上；球褪掉后换成亮色
export function drawCloud(ctx, s, g = 1, size = 3, t = 0, grow = 1, light = 0) {
  if (g <= 0.004) return;
  const r = s.r * grow;
  for (const q of s.a.cloud) {
    const local = q.ph + t * 0.6;
    const x = s.x + (q.ux + Math.cos(local) * 0.03) * r;
    const y = s.y + (q.uy + Math.sin(local) * 0.03) * r;
    const a = clamp(g * (q.a * (1 + 0.15 * Math.sin(local))));
    if (light > 0.004) drawGlyph(ctx, q.ch, s.a.ink, x, y, size * q.s, a * (0.55 + 0.45 * light));
    if (light < 0.996) drawGlyph(ctx, q.ch, q.col, x, y, size * q.s, a * (1 - light));
  }
}

// 键：中心到中心的细线，双键画两条；depth 排在内层
export function drawBonds(ctx, placed, { scale, color = P.gray, width = 0.095, alpha = 1 }) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.8, width * scale);
  ctx.lineCap = 'round';
  const pos = new Map(placed.map(p => [p.a, p]));
  const sorted = [...placed].sort((m, n) => m.depth - n.depth);
  const seen = new Set();
  for (const p of sorted) {
    for (const b of p.a.__bonds || []) {
      const key = b.a.id + '|' + b.b.id;
      if (seen.has(key)) continue; seen.add(key);
      const A = pos.get(b.a), B = pos.get(b.b);
      if (b.a.el === 'H' || b.b.el === 'H') ctx.globalAlpha = alpha * 0.75; else ctx.globalAlpha = alpha;
      if (b.order === 2) {
        const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1;
        const nx = -dy / L * p.r * 0.30, ny = dx / L * p.r * 0.30;
        ctx.beginPath(); ctx.moveTo(A.x + nx, A.y + ny); ctx.lineTo(B.x + nx, B.y + ny);
        ctx.moveTo(A.x - nx, A.y - ny); ctx.lineTo(B.x - nx, B.y - ny); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function linkBonds(model) {
  for (const a of model.atoms) a.__bonds = [];
  for (const b of model.bonds) { b.a.__bonds.push(b); b.b.__bonds.push(b); }
  return model;
}

// 一步到位：把固体模型画出来（静态确认页 / 动画里都走这个）
// st = { solid 实体透明度, glyph 0/1 覆盖, size 字号(px), grow 壳的蓬松度, t 时间, bond 键透明度 }
export function drawPeptide(ctx, model, pose, st) {
  const placed = place(model, pose);
  const { solid = 1, glyph = 0, sizeK = 0.115, grow = 1, t = 0, bond = 1, mat = 'edge' } = st || {};
  const L = pose.light || lightScreen(pose);
  if (bond > 0.004) drawBonds(ctx, placed, { scale: pose.scale, alpha: bond });
  // 远淡近实：深度只改透明度，不改颜色（与 07–15 一致）
  let dmin = Infinity, dmax = -Infinity;
  for (const s of placed) { dmin = Math.min(dmin, s.depth); dmax = Math.max(dmax, s.depth); }
  for (const s of placed) {
    const u = dmax > dmin ? (s.depth - dmin) / (dmax - dmin) : 1;
    if (solid > 0.004) drawSphere(ctx, s.x, s.y, s.r, s.a.base, s.a.hi, solid * lerp(0.74, 1, u), L, mat);
    if (glyph > 0.004) drawCloud(ctx, s, glyph, s.r * sizeK, t, grow, solid);   // 0/1 贴在球面上：画在球之后
  }
  ctx.globalAlpha = 1;
}
