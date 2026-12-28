// ════════════════════════════════════════════════════════════════
//  遥测鳐 · 机体 + 波动鳍推进 + 骨骼层（26/28/30/31/32/37/38/40/41 共用）
//
//  运动模型（rajiform / manta 式）：
//    · 胸鳍是一整片膜，竖向位移 y = A(t,ζ) · sin(φ − k·t − lag·|ζ|)
//    · 波从**鼻尖往尾部**传；翼尖相位滞后 → 翼缘自然卷浪
//    · A 在鼻尖几乎为 0，往翼尖、往中段增大（真实鳐鱼的振幅包络）
//    · 身体随拍动做极轻的升沉 + 俯仰；尾巴是被动拖拽，相位再滞后
//    · 前进速度随拍动轻微脉动（下拍推力大）
//
//  几何是真 3D 的（位置要投到等距地面），落笔仍然只有平涂小点。
//  随机量在 createRay() 里一次算好（同一 seed → 每帧一致）。
//
//  配色走 `theme`：'light'（白底系列蓝）· 'deep'（近黑底提亮版，38 用）。
//  骨骼层默认不进正片，只用于诊断 / 透明核心。
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, ss, TAU } from '../math.js';
import { PALETTE as P } from '../palette.js';

export const CONFIG = {
  span: 27,          // 半翼展（世界单位）
  len: 44,           // 体长（鼻 → 尾根）
  tail: 26,          // 尾巴长度
  seed: 26,
  step: 1.78,        // 点阵间距（越小越密）
  jitter: 0.72,
  size: [0.50, 1.05],
  // 运动参数
  amp: 1.30,         // 翼尖最大竖向振幅（世界单位）——下潜段要看出起伏
  k: 6.3,            // 波数：一个体长里约 1 个波长（参考：波从前往后传）
  tailAmp: 5.2,      // 尾巴横向甩动幅度（独立于鳍波）
  lag: 0.70,         // 翼尖相对翼根的相位滞后
  hz: 0.95,          // 基础拍动频率
};

// ── 两套点阵配色 ─────────────────────────────────────────────────
// 比例表：[颜色, 权重]；flatMap 取整后做加权抽样池。
const DEEP_ICE = '#EDF5FF', DEEP_ICE2 = '#D0E2FF', DEEP_HI = '#A6C8FF',
  DEEP_LT = '#78A9FF', DEEP_BL = '#4589FF', DEEP_TEAL = '#3DDBD9';

export const THEMES = {
  // 白底：系列蓝，近中线沉、靠翼缘亮
  light: {
    tone: [
      [P.blue, 30], [P.blue2, 32], [P.blueLight, 18],
      [P.blueHi, 9], [P.blue3, 6], [P.teal, 4], [P.green3, 3],
    ],
    toneByZone: (e, u) => {
      if (e > 0.70) return u < 0.55 ? P.blueHi : (u < 0.86 ? P.blueLight : P.blue2);
      if (e > 0.38) return u < 0.48 ? P.blueLight : (u < 0.86 ? P.blue2 : P.blue);
      return u < 0.42 ? P.blue : (u < 0.74 ? P.blue3 : (u < 0.94 ? P.blue2 : P.teal));
    },
    tail: q => (q > 0.7 ? P.blue2 : P.blue),
    wake: q => (q < 0.35 ? P.teal : (q < 0.7 ? P.blue2 : P.blueHi)),
  },
  // 深底：同系列蓝整体提亮（冰白 → 冰蓝 → 亮蓝），保证近黑背景上看得见
  deep: {
    tone: [
      [DEEP_BL, 34], [DEEP_LT, 34], [DEEP_HI, 18],
      [DEEP_ICE, 6], [DEEP_ICE2, 6], [DEEP_TEAL, 4], [DEEP_LT, 4],
    ],
    toneByZone: (e, u) => {
      if (e > 0.70) return u < 0.55 ? DEEP_ICE : (u < 0.86 ? DEEP_HI : DEEP_LT);
      if (e > 0.38) return u < 0.48 ? DEEP_HI : (u < 0.86 ? DEEP_LT : DEEP_BL);
      return u < 0.42 ? DEEP_BL : (u < 0.74 ? '#2F6BFF' : (u < 0.94 ? DEEP_LT : DEEP_TEAL));
    },
    tail: q => (q > 0.7 ? DEEP_LT : DEEP_BL),
    wake: q => (q < 0.35 ? DEEP_TEAL : (q < 0.7 ? DEEP_LT : DEEP_ICE)),
  },
};

// 俯视轮廓：t = 0 鼻尖 → 1 尾根，半宽单位 = span
const KNOTS = [
  [0.00, 0.030], [0.05, 0.135], [0.14, 0.335], [0.30, 0.680],
  [0.46, 0.950], [0.55, 1.000], [0.63, 0.930], [0.74, 0.665], [0.86, 0.360], [1.00, 0.095],
];

// 半宽剖面用 Catmull-Rom 过节点：切线连续，轮廓才是一条顺的曲线
const KT = KNOTS.map(k => k[0]), KW = KNOTS.map(k => k[1]);

export function halfSpan(t) {
  if (t <= 0) return KW[0];
  if (t >= 1) return KW[KW.length - 1];
  let i = 0;
  while (i < KT.length - 2 && t > KT[i + 1]) i++;
  const u = (t - KT[i]) / (KT[i + 1] - KT[i]);
  const p0 = KW[Math.max(0, i - 1)], p1 = KW[i], p2 = KW[i + 1], p3 = KW[Math.min(KW.length - 1, i + 2)];
  const v = 0.5 * (2 * p1
    + (-p0 + p2) * u
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u
    + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  return Math.max(0, v);
}

// 振幅包络：起于鼻尖（几乎不动），中段最大，尾根略收
export const chordGain = t => 0.06 + 0.94 * ss(clamp(t / 0.42)) * (1 - 0.28 * ss(clamp((t - 0.66) / 0.34)));
// 横向包络：中线几乎不动，翼缘最大
export const tipGain = z => (0.08 + 0.92 * Math.pow(Math.abs(z), 1.45)) * (1 - 0.18 * ss(clamp((Math.abs(z) - 0.86) / 0.14)));

export function createRay(cfg = CONFIG) {
  const { span, len: L, tail: TL, seed, step, jitter } = cfg;
  const th = THEMES[cfg.theme] || THEMES.light;
  const r = rng(seed);

  const tones = th.tone.flatMap(([c, n]) => Array(Math.round(n / 4)).fill(c));
  const pickTone = () => tones[Math.floor(r() * tones.length)];
  // 靠近中线更沉，靠翼缘更亮更稀：层次来自明度，不来自描边
  const toneByZone = th.toneByZone;

  const dots = [];
  const push = (t, z, o = {}) => {
    const hw = Math.max(1e-3, span * halfSpan(t));
    const zz = o.rim ? Math.sign(z || 1) * hw : z;
    dots.push({
      t,
      z: zz,
      zeta: clamp(zz / hw, -1, 1),
      d: t * L,                       // 距鼻尖的弧长（世界单位）
      r: lerp(cfg.size[0], cfg.size[1], r()) * (1 - 0.30 * ss(clamp((t - 0.25) / 0.75))),
      tone: o.tone ?? toneByZone(clamp(zz / hw, -1, 1), r()),
      rim: !!o.rim,
      ph: r() * TAU,
      dly: r() * 0.4 + t * 0.25,
    });
  };

  // ── 主点阵：俯视平面上的抖动网格
  const dt = step / L;
  for (let t = 0.006; t < 0.998; t += dt) {
    const hw = span * halfSpan(t);
    if (hw < 0.5) continue;
    for (let z = -hw; z <= hw; z += step) {
      const jt = t + (r() - 0.5) * dt * jitter;
      const jz = z + (r() - 0.5) * step * jitter;
      const jhw = span * halfSpan(jt);
      if (Math.abs(jz) > jhw) continue;
      const ez = Math.abs(jz / jhw);
      // 密度：头部最密，沿身轴往后逐渐稀疏；翼缘再化开
      const chordDrop = 0.03 + 0.40 * ss(clamp((jt - 0.12) / 0.80));
      const rimDrop = 0.46 * ss(clamp((ez - 0.74) / 0.26));
      if (r() < chordDrop + rimDrop) continue;
      push(jt, jz);
    }
  }

  // ── 翼脉：沿鳍条方向的细线（真实鳐鱼的 fin rays）
  for (let kk = 0; kk < 7; kk++) {
    const t0 = 0.22 + 0.085 * kk;
    const t1 = Math.min(0.97, t0 + 0.30);
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 7; i++) {
        const q = i / 7;
        const t = lerp(t0, t1, q);
        const hw = span * halfSpan(t);
        push(t, side * hw * (0.30 + 0.70 * q));
      }
    }
  }

  // ── 尾巴：细鞭，末段收细
  for (let i = 0; i <= 64; i++) {
    const q = i / 64;
    dots.push({
      t: 1 + q,
      z: 0,
      zeta: 0,
      d: L + q * TL,
      r: lerp(0.44, 0.26, q),
      tone: th.tail(q),
      rim: false,
      ph: r() * TAU,
      dly: 0.2 + q * 0.45,
    });
  }

  // ── 尾迹粒子：尾巴甩出来的细屑，越远越散、越小、越淡
  for (let i = 0; i < 110; i++) {
    const q = Math.pow(r(), 1.35);                 // 0 贴尾尖 → 1 拖得最远
    const tt = 1.30 + q * 0.95;
    dots.push({
      t: tt,
      z: (r() - 0.5) * (1.6 + q * 30),             // 横向散开
      zeta: 0,
      d: L + (0.30 + q * 0.95) * TL,
      r: lerp(0.95, 0.30, q),
      tone: th.wake(q),
      rim: false,
      ph: r() * TAU,
      dly: 0.55 + q * 0.45,
      wake: q,
    });
  }

  return { dots, L, TL, span, cfg };
}

// ── 姿态 + 波动 → 世界坐标 → iso 屏幕
//  p: { x, z, alt, yaw, pitch, roll, amp, phase }
// 尾巴相对机体中线的横向/竖向位移（q: 0 尾根 → 1 尾尖）
export function tailOffset(p, q, cfg = CONFIG) {
  const ph = p.phase * 0.92 - q * 2.9 - 0.75;
  const env = Math.pow(q, 1.45);
  return [
    cfg.tailAmp * env * Math.sin(ph) + Math.sin(q * Math.PI * 0.85) * 1.5 * q,
    cfg.tailAmp * 0.26 * Math.pow(q, 1.7) * Math.cos(ph + 0.55),
  ];
}

// 机体坐标 (u 沿身轴朝鼻尖, w 横向, h 高) → 屏幕坐标
// 与 placeRay 末尾的旋转完全一致，骨骼层靠它贴在同一副身体上
export function bodyPoint(p, k, iso, u, w, h = 0, cfg = CONFIG) {
  const pit = p.pitch + Math.sin(p.phase - 1.4) * 0.028;
  const cp = Math.cos(pit), sp = Math.sin(pit);
  const cr = Math.cos(p.roll), sr = Math.sin(p.roll);
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
  const bob = Math.sin(p.phase - 0.9) * cfg.amp * 0.16;
  const x1 = u * cp - h * sp, y1 = u * sp + h * cp;
  const y2 = y1 * cr - w * sr, z2 = y1 * sr + w * cr;
  return iso(p.x + (x1 * cy - z2 * sy), p.alt + bob + y2, p.z + (x1 * sy + z2 * cy));
}

export function placeRay(ray, p, d, k, iso) {
  const { L, cfg } = ray;
  const t = d.t;
  const ax = L * 0.5 - d.d;                 // 鼻尖在 +x

  // 竖向位移：波的传播 + 翼尖滞后
  let y = 0, z = d.z;
  if (t <= 1) {
    // 基础波 + 二次谐波：波峰不会被削平，表面看起来是「细密地颤」而不是整片掀动
    const A = p.amp * cfg.amp * chordGain(t) * tipGain(d.zeta);
    const ph = p.phase - cfg.k * (t * Math.PI * 2) - cfg.lag * Math.abs(d.zeta);
    y = A * (Math.sin(ph) + 0.32 * Math.sin(2 * ph + 0.7));
    // 逐点细颤：每个点有自己的相位，幅度极小，只加颗粒感
    y += 0.055 * cfg.amp * Math.sin(p.phase * 2.1 + d.ph) * Math.abs(d.zeta);
  } else {
    // 尾巴：一根被拖动的软鞭 —— 相位沿长度连续滞后，幅度随距离平滑增长
    const [dz, dy] = tailOffset(p, clamp(t - 1), cfg);
    z += dz; y += dy;
  }

  // 蜷鳍：靠目标那一侧的翼缘抬起来并向内收
  let curlLift = 0;
  if (p.curl > 0.001 && t <= 1) {
    const side = d.zeta * (p.curlSide ?? 1) > 0 ? 1 : -0.12;
    curlLift = p.curl * cfg.amp * 4.2 * side * ss(clamp((Math.abs(d.zeta) - 0.22) / 0.78));
    y += curlLift;
    z -= curlLift * 0.35 * Math.sign(d.zeta);
  }

  // 机体升沉 + 俯仰（拍动的反作用）
  const bob = Math.sin(p.phase - 0.9) * cfg.amp * 0.16;
  const pit = p.pitch + Math.sin(p.phase - 1.4) * 0.028;

  const cp = Math.cos(pit), sp = Math.sin(pit);
  const cr = Math.cos(p.roll), sr = Math.sin(p.roll);
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);

  const x1 = ax * cp - y * sp, y1 = ax * sp + y * cp;
  const y2 = y1 * cr - z * sr, z2 = y1 * sr + z * cr;
  const wx = x1 * cy - z2 * sy;
  const wz = x1 * sy + z2 * cy;

  return iso(p.x + wx, p.alt + bob + y2, p.z + wz);
}

export function drawRay(ctx, ray, p, k, S, iso, aMul = 1) {
  const enter = S?.enter ?? 1;
  const size = S?.dotSize ?? 1;
  const pulse = S?.pulse ?? 0;
  const ampNow = p.amp;

  for (const d of ray.dots) {
    const e = clamp((enter - d.dly * 0.35) / 0.5);
    if (e <= 0) continue;
    const ek = ss(e);

    const [sx, sy, dep] = placeRay(ray, p, d, k, iso);

    // 显影：外扩滑入 + 淡入
    const out = (1 - ek) * 30;
    const px = sx + out * (d.zeta >= 0 ? 0.7 : -0.7);
    const py = sy + out * 0.45;

    // 亮度：越靠镜头越实；机身比翼膜更实
    const near = clamp(0.40 + (dep + 40) / 150);
    const core = 1 - Math.abs(d.zeta);                 // 1 = 中线，0 = 翼缘
    let a = near * (0.62 + 0.38 * core) * (0.2 + 0.8 * ek);

    // 亮度波：和几何同相，沿身轴由前向后扫 —— 半调点阵里这一层才是运动感的主力
    let lw = 1;
    if (d.t <= 1 && d.wake === undefined) {
      lw = 1 + 0.34 * Math.sin(p.phase - ray.cfg.k * d.t * Math.PI * 2 - ray.cfg.lag * Math.abs(d.zeta));
    }

    let glow = 0;
    if (pulse > 0.001 && pulse < 1.001 && d.t <= 1) {
      const sp = lerp(-0.12, 1.12, pulse);
      glow = Math.exp(-Math.pow((d.t - sp) / 0.12, 2)) * (1 - Math.abs(pulse - 0.5) * 0.8);
      a *= 1 + 0.30 * glow;
    }

    // 尾迹粒子：越远越淡，随相位轻轻明灭（不做闪一下就消失）
    if (d.wake !== undefined) {
      const q = d.wake;
      a *= (1 - 0.82 * q) * (0.72 + 0.28 * Math.sin(p.phase * 0.9 + d.ph));
    }
    ctx.globalAlpha = clamp(a * lw * aMul);
    ctx.fillStyle = d.tone;
    const rr = d.r * k * size * (0.45 + 0.55 * ek) * (1 + 0.22 * (1 - Math.abs(d.zeta)));
    ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }
  ctx.globalAlpha = 1;
}

// ════════════════════════════════════════════════════════════════
//  骨骼层：把真实的鳐鱼骨骼「映」在鱼身上（诊断用，不进正片）
//
//  依据的是鳐形目 / 蝠鲼类的解剖：
//    · 脑颅（neurocranium）—— 狭长，前缘两枚鼻囊，顶面一个大囟门孔
//    · 腭方软骨 + 米克尔软骨（上下颌）、舌颌骨
//    · 颈胸合椎（cervicothoracic synarcual）—— 与脑颅愈合的长管
//    · 脊柱 —— 合椎之后才是个体脊椎，骨盆之后由单椎转双椎
//    · 肩带（scapulocoracoid）—— 开口向后的 V 形棒
//    · 三块鳍基骨：前鳍基骨（沿前缘伸到鼻囊）、中鳍基骨、后鳍基骨（弓形）
//    · 鳍辐骨（radials）—— 每侧 17–18 根，从三块基骨呈扇形铺到盘缘，中段再分叉
//    · 腰带（耻坐骨棒）+ 腹鳍基骨 + 腹鳍辐骨
//    · 尾椎退化变小，每节带脉弧/神经棘
//  坐标：t 沿身轴（0 鼻尖 → 1 尾根 → 2 尾尖），w 为世界单位的横向偏移
// ════════════════════════════════════════════════════════════════

// 骨骼沿身轴由深到浅：头部近黑，越靠尾部越淡
const HEAD_C = [24, 32, 44];
const TAIL_C = [132, 145, 162];

export function createSkeleton(ray) {
  const { L, span } = ray;
  const HW = t => span * halfSpan(clamp(t));
  const bones = [];
  const add = (pts, lw, closed = false) => bones.push({ pts, lw, closed });

  // ── 脑颅（闭合轮廓，左右对称）
  const skull = [
    [0.052, 0.00], [0.062, 0.85], [0.088, 1.78], [0.138, 2.36],
    [0.196, 2.40], [0.246, 1.96], [0.272, 1.06], [0.274, 0.00],
    [0.272, -1.06], [0.246, -1.96], [0.196, -2.40], [0.138, -2.36],
    [0.088, -1.78], [0.062, -0.85],
  ];
  add(skull, 0.62, true);

  // ── 囟门孔（脑颅顶面的大开口）
  const fontanelle = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    fontanelle.push([0.158 + Math.cos(a) * 0.056, Math.sin(a) * 0.78]);
  }
  add(fontanelle, 0.4, true);

  // ── 鼻囊（前缘左右各一枚）
  for (const s of [-1, 1]) {
    const c = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      c.push([0.080 + Math.cos(a) * 0.021, s * 1.72 + Math.sin(a) * 0.82]);
    }
    add(c, 0.4, true);
  }

  // ── 腭方软骨 + 米克尔软骨（颌）＋ 舌颌骨
  add([[0.212, 2.10], [0.238, 1.35], [0.246, 0.55], [0.246, -0.55], [0.238, -1.35], [0.212, -2.10]], 0.5);
  add([[0.244, 1.86], [0.266, 0.95], [0.270, 0.0], [0.266, -0.95], [0.244, -1.86]], 0.42);
  for (const s of [-1, 1]) add([[0.250, s * 1.30], [0.284, s * 2.35]], 0.48);

  // ── 颈胸合椎：与脑颅愈合的长管，两侧带横突
  add([[0.276, 1.12], [0.360, 1.05], [0.440, 0.95], [0.500, 0.86]], 0.56);
  add([[0.276, -1.12], [0.360, -1.05], [0.440, -0.95], [0.500, -0.86]], 0.56);
  for (const t of [0.310, 0.375, 0.440]) {
    const h = 2.55 - (t - 0.31) * 2.3;
    add([[t, 1.0], [t, h]], 0.42);
    add([[t, -1.0], [t, -h]], 0.42);
  }

  // ── 肩带：开口向后的 V
  add([[0.398, 0.0], [0.442, 2.95], [0.470, 1.55]], 0.66);
  add([[0.398, 0.0], [0.442, -2.95], [0.470, -1.55]], 0.66);

  // ── 躯干脊椎：合椎之后才是个体椎，双椎之前逐渐变小
  for (let i = 0; i <= 15; i++) {
    const t = lerp(0.502, 0.800, i / 15);
    const hw = lerp(0.92, 0.58, i / 15);
    add([[t - 0.008, hw], [t + 0.008, hw], [t + 0.008, -hw], [t - 0.008, -hw]], 0.34, true);
    add([[t, hw], [t, hw + 1.85]], 0.3);          // 神经棘
    add([[t, -hw], [t, -hw - 1.85]], 0.3);
  }

  // ── 尾椎：一节比一节小，带脉弧
  for (let i = 1; i <= 22; i++) {
    const q = i / 22;
    const t = 1 + q;
    const hw = lerp(0.55, 0.10, Math.pow(q, 0.8));
    add([[t, -hw], [t, hw]], 0.26);
    add([[t, hw], [t, hw * 2.9]], 0.22);
    add([[t, -hw], [t, -hw * 2.9]], 0.22);
  }

  // ── 三块鳍基骨（每侧）
  for (const s of [-1, 1]) {
    // 前鳍基骨：沿前缘一路伸到鼻囊，是最长的一块
    add([[0.096, s * 2.25], [0.170, s * 4.85], [0.250, s * 7.85], [0.336, s * 10.2]], 0.7);
    // 中鳍基骨
    add([[0.318, s * 1.55], [0.372, s * 3.55], [0.420, s * 5.6]], 0.62);
    // 后鳍基骨：弓形
    add([[0.452, s * 1.35], [0.520, s * 3.5], [0.578, s * 6.6], [0.620, s * 9.7]], 0.62);
  }

  // ── 鳍辐骨：18 根/侧，起点落在三块基骨连成的弧上，末端铺到盘缘
  const BASE = [[0.336, 10.2], [0.420, 5.6], [0.620, 9.7]];
  const baseAt = f => {
    // 沿「前鳍基骨末端 → 中鳍基骨末端 → 后鳍基骨末端」这条弧插值
    if (f <= 0.5) {
      const u = f / 0.5;
      return [lerp(BASE[0][0], BASE[1][0], u), lerp(BASE[0][1], BASE[1][1], u)];
    }
    const u = (f - 0.5) / 0.5;
    return [lerp(BASE[1][0], BASE[2][0], u), lerp(BASE[1][1], BASE[2][1], u)];
  };

  // 盘缘按弧长参数化：辐骨沿缘均匀铺开，否则后缘会空出一大块
  const ARC = [];
  {
    let acc = 0, pt = 0.14, pw = HW(0.14);
    const N = 260;
    for (let i = 0; i <= N; i++) {
      const t = lerp(0.14, 0.965, i / N);
      const w = HW(t);
      acc += Math.hypot((t - pt) * L, w - pw * 0 + (w - pw));
      ARC.push({ t, w, s: acc });
      pt = t; pw = w;
    }
  }
  const arcLen = ARC[ARC.length - 1].s;
  const marginAt = f => {
    const target = f * arcLen;
    let lo = 0, hi = ARC.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (ARC[mid].s < target) lo = mid; else hi = mid;
    }
    const a = ARC[lo], b = ARC[hi];
    const u = (target - a.s) / Math.max(1e-6, b.s - a.s);
    return [lerp(a.t, b.t, u), lerp(a.w, b.w, u)];
  };

  const NR = 22;
  for (const s of [-1, 1]) {
    for (let i = 0; i < NR; i++) {
      const f = i / (NR - 1);
      const [ts, ws] = baseAt(f);
      const [te, we0] = marginAt(0.03 + f * 0.94);
      const we = we0 * 0.99;
      // 弓一点：中点向外推开
      const tm = lerp(ts, te, 0.5), wm = lerp(ws, we, 0.5) * 1.035;
      add([[ts, s * ws], [tm, s * wm], [te, s * we]], 0.3);
      // 中段分叉（真实的辐骨在第 8–9 节开始分支）
      const j1 = [lerp(tm, te, 0.42), s * lerp(wm, we, 0.42) * 1.01];
      add([[j1[0] - 0.018, j1[1]], [j1[0] + 0.018, j1[1]]], 0.22);
      const j2 = [lerp(tm, te, 0.78), s * lerp(wm, we, 0.78) * 1.005];
      add([[j2[0] - 0.014, j2[1]], [j2[0] + 0.014, j2[1]]], 0.2);
    }
  }

  // ── 腰带（耻坐骨棒）+ 腹鳍基骨 + 腹鳍辐骨
  add([[0.756, 0.0], [0.786, 2.05], [0.836, 1.55]], 0.6);
  add([[0.756, 0.0], [0.786, -2.05], [0.836, -1.55]], 0.6);
  for (const s of [-1, 1]) {
    add([[0.800, s * 1.85], [0.862, s * 2.45], [0.918, s * 3.25]], 0.5);
    for (let i = 0; i < 5; i++) {
      const f = i / 4;
      add([[0.846 + f * 0.06, s * (1.35 + f * 1.75)],
        [0.905 + f * 0.045, s * (2.85 + f * 1.25)],
        [0.972 + f * 0.014, s * (3.85 + f * 0.95)]], 0.24);
    }
  }

  return { bones, L, TL: ray.TL, span, HW, cfg: ray.cfg ?? null };
}

// ── 绘制：骨骼全部是平涂描边，跟着机体的俯仰/侧倾/偏航一起转
export function drawBones(ctx, skel, p, k, iso, alpha = 1) {
  const { L } = skel;
  const P = (t, w) => {
    let ww = w, h = 0, u;
    // 骨骼跟着鳍面一起起伏：辐骨是嵌在鳍膜里的，膜动骨也得动
    if (t <= 1 && skel.cfg) {
      const c = skel.cfg;
      const hw = skel.HW(t);
      const zeta = hw > 1e-3 ? w / hw : 0;
      const A = p.amp * c.amp * chordGain(t) * tipGain(zeta);
      const ph = p.phase - c.k * t * TAU - c.lag * Math.abs(zeta);
      h += A * (Math.sin(ph) + 0.32 * Math.sin(2 * ph + 0.7));
    }
    if (t > 1) {
      // 尾巴超出体长的部分按「尾长」换算，不是按体长：尾巴只有 30 个单位，不是 50
      const q = clamp(t - 1);
      const [dz, dy] = tailOffset(p, q, skel.cfg || CONFIG);
      ww += dz; h = dy;
      u = L * 0.5 - (L + q * skel.TL);
    } else {
      u = L * 0.5 - t * L;
    }
    const [x, y] = bodyPoint(p, k, iso, u, ww, h, skel.cfg || CONFIG);
    return [x, y];
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const b of skel.bones) {
    // 这根骨头在身轴上的平均位置（0 头部 → 1 尾尖），用来决定深浅
    let sum = 0;
    for (const q of b.pts) sum += q[0];
    const f = Math.pow(clamp(sum / b.pts.length / 2), 0.85);
    const c = HEAD_C.map((v, i) => Math.round(lerp(v, TAIL_C[i], f)));
    ctx.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
    ctx.globalAlpha = alpha * lerp(1, 0.34, f);
    ctx.lineWidth = Math.max(0.5, b.lw * k * 0.40 * lerp(1, 0.58, f));
    ctx.beginPath();
    b.pts.forEach(([t, w], i) => {
      const [x, y] = P(t, w);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    if (b.closed) ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}
