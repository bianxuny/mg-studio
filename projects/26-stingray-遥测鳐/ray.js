// ════════════════════════════════════════════════════════════════
//  遥测鳐 · 机体 + 波动鳍推进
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
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, ss, TAU } from '../../core/math.js';
import { PALETTE as P } from '../../core/palette.js';

export const CONFIG = {
  span: 31,          // 半翼展（世界单位）
  len: 50,           // 体长（鼻 → 尾根）
  tail: 30,          // 尾巴长度
  seed: 26,
  step: 2.30,        // 点阵间距
  jitter: 0.72,
  size: [0.50, 1.05],
  // 运动参数
  amp: 0.92,         // 翼尖最大竖向振幅（世界单位）——只够让表面轻颤，不揉皱剪影
  k: 6.3,            // 波数：一个体长里约 1 个波长（参考：波从前往后传）
  tailAmp: 5.2,      // 尾巴横向甩动幅度（独立于鳍波）
  lag: 0.70,         // 翼尖相对翼根的相位滞后
  hz: 0.95,          // 基础拍动频率
};

// 俯视轮廓：t = 0 鼻尖 → 1 尾根，半宽单位 = span
const KNOTS = [
  [0.00, 0.030], [0.05, 0.135], [0.14, 0.335], [0.30, 0.680],
  [0.46, 0.950], [0.55, 1.000], [0.63, 0.930], [0.74, 0.665], [0.86, 0.360], [1.00, 0.095],
];

// 半宽剖面用 Catmull-Rom 过节点：切线连续，轮廓才是一条顺的曲线
const KT = KNOTS.map(k => k[0]), KW = KNOTS.map(k => k[1]);

function halfSpan(t) {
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
const chordGain = t => 0.06 + 0.94 * ss(clamp(t / 0.42)) * (1 - 0.28 * ss(clamp((t - 0.66) / 0.34)));
// 横向包络：中线几乎不动，翼缘最大
const tipGain = z => (0.08 + 0.92 * Math.pow(Math.abs(z), 1.45)) * (1 - 0.18 * ss(clamp((Math.abs(z) - 0.86) / 0.14)));

const TONE = [
  [P.blue, 30], [P.blue2, 32], [P.blueLight, 18],
  [P.blueHi, 9], [P.blue3, 6], [P.teal, 4], [P.green3, 3],
];

export function createRay(cfg = CONFIG) {
  const { span, len: L, tail: TL, seed, step, jitter } = cfg;
  const r = rng(seed);

  const tones = TONE.flatMap(([c, n]) => Array(Math.round(n / 4)).fill(c));
  const pickTone = () => tones[Math.floor(r() * tones.length)];
  // 靠近中线更沉，靠翼缘更亮更稀：层次来自明度，不来自描边
  const toneByZone = (e, u) => {
    if (e > 0.70) return u < 0.55 ? P.blueHi : (u < 0.86 ? P.blueLight : P.blue2);
    if (e > 0.38) return u < 0.48 ? P.blueLight : (u < 0.86 ? P.blue2 : P.blue);
    return u < 0.42 ? P.blue : (u < 0.74 ? P.blue3 : (u < 0.94 ? P.blue2 : P.teal));
  };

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
      const chordDrop = 0.06 + 0.46 * ss(clamp((jt - 0.10) / 0.80));
      const rimDrop = 0.55 * ss(clamp((ez - 0.72) / 0.28));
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
      tone: q > 0.7 ? P.blue2 : P.blue,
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
      tone: q < 0.35 ? P.teal : (q < 0.7 ? P.blue2 : P.blueHi),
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
    const q = clamp((t - 1) / 1.0);
    const ph = p.phase * 0.92 - q * 2.9 - 0.75;
    const env = Math.pow(q, 1.45);
    z += cfg.tailAmp * env * Math.sin(ph);
    y += cfg.tailAmp * 0.26 * Math.pow(q, 1.7) * Math.cos(ph + 0.55);
    z += Math.sin(q * Math.PI * 0.85) * 1.5 * q;           // 静态的轻微弯曲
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

export function drawRay(ctx, ray, p, k, S, iso) {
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
    ctx.globalAlpha = clamp(a * lw);
    ctx.fillStyle = d.tone;
    const rr = d.r * k * size * (0.45 + 0.55 * ek) * (1 + 0.22 * (1 - Math.abs(d.zeta)));
    ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }
  ctx.globalAlpha = 1;
}

export { halfSpan, chordGain, tipGain };
