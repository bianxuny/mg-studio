// ════════════════════════════════════════════════════════════════
//  点阵水母 · 造型 + 生物力学姿态（33 / 38 共用）
//
//  造型：圆顶伞盖（近半圆）+ 深色圆点 + 伞口荷叶边 + 下垂的细长触手
//        （整体轮廓是「伞盖 + 飘带」，不是一个球）
//  画法：Canvas 2D 平涂，只有半调方点
//
//  姿态（仿生）：
//    · c = 收缩程度（功率冲程）—— 伞盖变窄变高，伞口（缘膜）向内卷收
//    · 触手 / 口腕不是自己摆，而是被水流拖着：drag 越大越绷直、贴向身后；
//      减速滑行时慢慢散开、轻摆
//    · 头顶（伞顶）朝向游动方向，触手拖在身后
//
//  局部坐标：伞顶 y = 0，伞口 y = HB，半宽 1（对应 R 像素）。
//  所有随机量在模块加载时用 rng(seed) 一次算好 → 任意帧可复现。
//
//  配色走 `theme`：'pink'（33 粉红）· 'ice'（38 深海冰蓝）。
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, ss, TAU } from '../math.js';

export const THEMES = {
  // 33：IBM Carbon magenta 色阶
  pink: {
    pink: '#FF7EB6',     // 伞盖主色
    pinkHi: '#FFAFD2',   // 伞褶、荷叶边
    pinkPale: '#FFE4F0', // 高光
    pinkMid: '#EE5396',  // 伞口暗带、触手
    pinkDeep: '#D02670', // 圆点
  },
  // 38：深海冰蓝（点阵在半调小尺寸下仍要看得见）
  ice: {
    pink: '#8FBAFF',     // 伞盖主色（浅冰蓝）
    pinkHi: '#BED8FF',   // 伞褶、荷叶边
    pinkPale: '#ECF4FF', // 高光
    pinkMid: '#6FA0F0',  // 伞口暗带、触手
    pinkDeep: '#6B9BF0', // 圆点
  },
};

// 兼容旧命名：默认粉色主题
export const JC = THEMES.pink;

// 伞盖比例（R 为单位）：宽 2R、高 HB + LIP → 整体「伞盖 + 触手」高约 2.6R，不做成球
export const BELL = {
  HB: 0.94,    // 伞顶到伞口的高度
  LIP: 0.11,   // 伞口荷叶边下垂量
  WRINK: 0.24, // 收缩时伞盖横向收窄最多 24%
  TALL: 0.10,  // 收缩时伞盖竖向拉高 10%
};

const { HB, LIP, WRINK, TALL } = BELL;

// 伞盖上的圆点：[cx, cy, rx, ry, rot]（规范坐标，按 HB/0.80 换算）
const KY = HB / 0.80;
const SPOTS = [
  [-0.50, 0.34, 0.135, 0.105, -0.35],
  [-0.12, 0.20, 0.085, 0.070, 0.20],
  [0.22, 0.42, 0.150, 0.110, 0.15],
  [0.62, 0.30, 0.095, 0.075, 0.50],
  [-0.68, 0.60, 0.075, 0.060, -0.20],
  [0.55, 0.62, 0.080, 0.062, 0.25],
  [0.02, 0.63, 0.070, 0.052, 0.0],
].map(([cx, cy, rx, ry, rot]) => [cx, cy * KY, rx, ry * KY, rot]);

// 左上高光椭圆：[cx, cy, rx, ry, rot]
const HI = [-0.34, 0.21 * KY, 0.56, 0.23 * KY, -0.35];

// 触手（细长、长度不一，约 1.1–1.7R）；tone 是主题里的颜色键
const TENT = [
  { x: -0.86, len: 1.18, w: 0.022, tone: 'pinkMid', po: 0.9, waves: 1.35 },
  { x: -0.62, len: 1.54, w: 0.026, tone: 'pink', po: 0.2, waves: 1.55 },
  { x: -0.38, len: 1.28, w: 0.024, tone: 'pinkMid', po: 1.6, waves: 1.25 },
  { x: -0.14, len: 1.62, w: 0.027, tone: 'pink', po: 2.4, waves: 1.70 },
  { x: 0.12, len: 1.36, w: 0.025, tone: 'pinkMid', po: 0.5, waves: 1.30 },
  { x: 0.36, len: 1.70, w: 0.027, tone: 'pink', po: 3.1, waves: 1.60 },
  { x: 0.60, len: 1.32, w: 0.024, tone: 'pinkMid', po: 1.2, waves: 1.40 },
  { x: 0.84, len: 1.08, w: 0.021, tone: 'pinkHi', po: 2.0, waves: 1.20 },
];
// 口腕：藏在伞口中间的两条，更宽、更浅
const ORAL = [
  { x: -0.26, len: 0.82, w: 0.052, tone: 'pinkHi', po: 0.3, waves: 0.95 },
  { x: 0.22, len: 0.90, w: 0.056, tone: 'pinkHi', po: 1.8, waves: 1.05 },
];

// ── 伞盖变形：把静止坐标 (x, y) 在收缩 c 下变成新坐标
//    s = 0 伞顶 → 1 伞口；伞口缘膜内卷（越靠口收得越多、并向上提）
function deform(x, y, s, c) {
  const wx = 1 - WRINK * c * (1 + 0.18 * s * s);
  const yy = y * (1 + TALL * c) - 0.085 * HB * c * ss(clamp((s - 0.72) / 0.28));
  return [x * wx, yy];
}
// 伞口高度（静止）
const RIM_Y = HB;
// 伞口某点的 s（由 x 反推：rim 处 halfwidth=1，x=sin(sπ/2)）
const sAtRimX = x => (2 / Math.PI) * Math.asin(clamp(Math.abs(x), 0, 1));

function inEllipse(e, x, y) {
  const dx = x - e[0], dy = y - e[1];
  const c = Math.cos(e[4]), s = Math.sin(e[4]);
  const u = (dx * c + dy * s) / e[2], v = (-dx * s + dy * c) / e[3];
  return u * u + v * v < 1;
}

// ── 点云：伞盖内部的半调方点 + 伞口荷叶边（一次算好，颜色存主题键，绘制时再解析）
let _cloud = null;
function getCloud() {
  if (_cloud) return _cloud;
  const r = rng(3301);
  const step = 0.050;
  const dots = [];
  for (let gy = 0.01; gy < HB; gy += step) {
    // 该高度上的半宽：x = sin(sπ/2)，y = HB(1 - cos(sπ/2)) → s = acos(1 - y/HB)·2/π
    const s = (2 / Math.PI) * Math.acos(clamp(1 - gy / HB, 0, 1));
    const hw = Math.sin(s * Math.PI / 2);
    if (hw < 0.04) continue;
    for (let gx = -hw; gx <= hw; gx += step) {
      const x = gx + (r() - 0.5) * step * 0.92;
      const y = gy + (r() - 0.5) * step * 0.92;
      const k1 = r(), k2 = r(), k3 = r();
      const s2 = (2 / Math.PI) * Math.acos(clamp(1 - y / HB, 0, 1));
      const hw2 = Math.sin(s2 * Math.PI / 2);
      if (hw2 < 0.03 || Math.abs(x) > hw2) continue;

      // 密度：中心密、边缘疏；顶部稀疏；伞口暗带加密
      const e = Math.abs(x) / hw2;
      const spot = SPOTS.some(sp => inEllipse(sp, x, y));
      let drop = 0.05 + 0.42 * ss(clamp((e - 0.76) / 0.24)) + 0.34 * ss(clamp((0.09 * KY - y) / (0.09 * KY)));
      if (spot) drop *= 0.20;
      if (k1 < drop) continue;

      let tone = 'pink', big = 1;
      if (spot) { tone = 'pinkDeep'; big = 1.12; }
      else if (y > HB * 0.80) tone = 'pinkMid';
      else if (inEllipse(HI, x, y)) tone = k2 < 0.45 ? 'pinkPale' : 'pinkHi';

      // 显影顺序：先伞顶后伞口
      dots.push({ x, y, s: s2, tone, rr: (0.019 + 0.007 * k3) * big, ph: k2 * TAU, dly: 0.02 + 0.52 * s2 });
    }
  }

  // 伞口荷叶边：9 个圆瓣，稍微垂在伞口下面（浅粉）
  const lobes = 9;
  for (let i = 0; i < lobes; i++) {
    const cx = lerp(-0.84, 0.84, i / (lobes - 1));
    const cy = HB + LIP * 0.42;
    const rx = 0.115, ry = LIP * 0.92;
    for (let n = 0; n < 16; n++) {
      const a = r() * TAU, d = Math.sqrt(r());
      const x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry;
      dots.push({
        x, y, s: 1, lobe: true,
        tone: (i + n) % 4 === 0 ? 'pink' : 'pinkHi',
        rr: 0.017 + 0.006 * r(), ph: r() * TAU, dly: 0.50 + 0.10 * r(),
      });
    }
  }
  _cloud = dots;
  return dots;
}

// ── 触手 / 口腕点链：存（第几条、走到哪 q、横向偏移、点径、相位）
const TENT_DOTS = (() => {
  const r = rng(2601);
  const arr = [];
  for (const [list, tag] of [[TENT, 't'], [ORAL, 'o']]) {
    list.forEach((t, ti) => {
      const n = Math.max(10, Math.round(t.len / (tag === 'o' ? 0.034 : 0.032)));
      for (let i = 0; i < n; i++) {
        const q = (i + 0.5) / n;
        arr.push({
          tag, ti, q,
          off: (r() - 0.5) * (tag === 'o' ? 2.1 : 1.25),
          rr: (tag === 'o' ? 0.0135 : 0.0125) + 0.006 * r(),
          ph: r() * TAU,
          dly: 0.55 + 0.45 * q,
        });
      }
    });
  }
  return arr;
})();

// ════════════════════════════════════════════════════════════════
//  对外：在 (x, y) 画一只水母，伞盖半宽 R 像素；(x, y) = 伞顶
//  o: { c: 0..1 收缩, tilt: 伞顶朝向（弧度，0 = 正上）, alpha, phase,
//       enter: 0..1 显影, drag: 0..1 速度（决定触手绷直程度）,
//       theme: 'pink' | 'ice', dot: 点径倍率（小尺寸放大，半调才看得出来） }
// ════════════════════════════════════════════════════════════════
export function drawJelly(ctx, x, y, R, o = {}) {
  const th = THEMES[o.theme] || THEMES.pink;
  const c = clamp(o.c ?? 0);
  const phase = o.phase ?? 0;
  const tilt = o.tilt ?? 0;
  const a0 = o.alpha ?? 1;
  const enter = clamp(o.enter ?? 1);
  const drag = clamp(o.drag ?? 0);
  const dsc = o.dot ?? 1;
  if (a0 <= 0.001 || enter <= 0.0001) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(R, R);
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = 1;

  // 伞口根部（收缩时跟着变形）
  const rimY = RIM_Y * (1 + TALL * c) - 0.085 * HB * c;

  // ① 触手 / 口腕：在伞盖后面
  for (const d of TENT_DOTS) {
    const e = clamp((enter - d.dly * 0.45) / 0.5);
    if (e <= 0) continue;
    const ek = ss(e);
    const t = (d.tag === 'o' ? ORAL : TENT)[d.ti];
    const q = d.q;
    const s = sAtRimX(t.x);
    const [rx0] = deform(t.x, rimY, s, c);

    // 绷直（drag 大）：触手被水流拉直、贴向身后（局部 +y）；但摆动始终保留
    const L = t.len * (1 - 0.10 * c) * (1 + 0.10 * drag);
    const bunch = 1 - 0.28 * c * q;                               // 收缩时拢向中轴
    const flare = (1 - drag) * 0.18 * Math.sign(t.x) * Math.pow(q, 1.7);
    // 行进波：相位沿触手长度滞后 → 一条真正的飘带（不只是整体平移）
    const amp = 0.075 + 0.055 * (1 - drag) + 0.035 * c;
    const wave = amp * Math.pow(q, 1.30) * Math.sin(phase + t.po + TAU * t.waves * q)
      + 0.022 * Math.pow(q, 1.8) * Math.sin(phase * 1.7 + t.po * 2.1 - TAU * 0.6 * q);
    const px = rx0 * bunch + flare + wave;
    const py = rimY + L * q * (1 - 0.06 * Math.abs(flare) - 0.04 * Math.abs(wave));

    const w = lerp(t.w, t.w * 0.28, Math.pow(q, 0.8));
    const rr = d.rr * lerp(1, 0.52, q) * dsc;
    const a = a0 * lerp(0.95, 0.30, Math.pow(q, 1.15)) * (0.84 + 0.16 * Math.sin(phase + d.ph));
    const out = (1 - ek) * 0.55;
    ctx.globalAlpha = clamp(a * (0.10 + 0.90 * ek));
    ctx.fillStyle = th[t.tone];
    ctx.fillRect(px + d.off * w + out * Math.sign(t.x || 1) * 0.5 - rr,
      py + out * 0.5 - rr, rr * 2, rr * 2);
  }

  // ② 伞盖点云 + 伞口荷叶边
  const cloud = getCloud();
  for (const d of cloud) {
    const e = clamp((enter - d.dly * 0.45) / 0.5);
    if (e <= 0) continue;
    const ek = ss(e);
    const [bx, by] = deform(d.x, d.y, d.s, c);
    const out = (1 - ek) * 0.55;
    const px = bx + out * Math.sign(d.x || 1) * 0.85;
    const py = by - out * 0.55;
    const a = a0 * (0.82 + 0.18 * Math.sin(phase * 0.8 + d.ph)) * (0.10 + 0.90 * ek);
    ctx.globalAlpha = clamp(a);
    ctx.fillStyle = th[d.tone];
    const rr = d.rr * (d.lobe ? 1 : 1 + 0.06 * c) * dsc;
    ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }

  ctx.restore();
  ctx.globalAlpha = prevAlpha;
}
