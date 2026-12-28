// ════════════════════════════════════════════════════════════════
//  双髻鲨（锤头鲨，Sphyrna）· 点阵机体
//
//  形态依据真实双髻鲨（FAO 物种描述 + 俯视/侧视解剖）：
//    · 头翼：宽度 ≈ 0.29 TL（< 31% TL）；前缘宽弧、中间一道浅凹（scalloped 式），
//      两端圆钝微后掠；眼睛在头翼两端
//    · 躯干：颈细 → 最宽处 ≈ 0.42 TL（半宽 0.079 TL）→ 渐收到细尾柄（0.84 TL）
//    · 胸鳍：短而宽、后掠（基部 0.20–0.32 TL，鳍尖 0.37 TL / 0.172 TL）
//    · 腹鳍：小（0.575–0.655 TL）
//    · 第一背鳍：高、镰刀形（基部 0.30–0.445 TL，全部在腹鳍之前）
//    · 第二背鳍：很小（高 < 1/4 第一背鳍），后缘有延长的游离尖，指向尾鳍上叶起点
//    · 臀鳍：小（尾柄下方）
//    · 尾鳍：强烈不对称的歪尾 —— 上叶长（0.835 → 1.0 TL，高 0.12 TL）、下叶小但清楚
//      （0.05 TL），后缘有亚端缺刻
//
//  点阵分布沿用遥测鳐（ray.js / CONFIG）：
//    间距 step 1.78、抖动 0.72、点径 0.50–1.05（越往尾缩 30%）；
//    流失沿身轴 3% → 43%、外缘 26% 以内最多再 46%；色调分区 toneByZone 原样搬用；
//    亮度波 1 + 0.34·sin(相位 − 波相位 − lag·ζ)，点径靠中线放大 22%
//
//  游动（BCF 亚鲹式行波，按真实鲨鱼巡航运动学）：
//    · 中线横向位移 y(u, t) = A(u) · sin(ωt − K·2π·u)，波从头往尾传
//    · 振幅包络 A(u) = ampHead + (ampTail − ampHead)·u^1.7：
//      头部约 0.010 L（反向轻摆），尾端约 0.088 L（峰峰值 ≈ 0.18 L）
//    · 每个截面按中线局部切线角 β = atan(dy/ds) 在水平面内旋转 —— 身体弯曲、
//      胸鳍/背鳍/尾鳍跟着身体转，尾鳍是「摆」出去的而不是整体平移
//    · 无尾迹云；胸鳍只做极轻的张合
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, ss, TAU } from '../math.js';
import { PALETTE as P } from '../palette.js';

export const SHARK = {
  TL: 96,              // 全长（吻端 → 尾尖）世界单位 —— 比遥测鳐（70）更大更长
  seed: 32,
  step: 1.78,          // 点阵间距（世界单位）—— 同遥测鳐 CONFIG.step
  jitter: 0.72,        // —— 同遥测鳐 CONFIG.jitter
  size: [0.50, 1.05],  // —— 同遥测鳐 CONFIG.size
  // 游动（仿生）
  waves: 0.80,         // 全长上的波数（0.8–1.0 波长 / 体长）
  ampHead: 0.010,      // 头部横向半幅（× TL）
  ampTail: 0.125,      // 尾端横向半幅（× TL，峰峰值 ≈ 0.25 L）—— 摆尾有力但更顺
  ampPow: 1.5,         // 振幅包络指数
  finFlap: 0.35,       // 胸鳍轻微张合（世界单位，翼尖）
  lag: 0.70,           // 外缘相位滞后 —— 同遥测鳐 CONFIG.lag
};

// ── 头翼（cephalofoil）：宽度 0.29 TL；前缘宽弧 + 中间浅凹，后缘圆滑收向颈
const HAM = { half: 0.145 };
function inHammer(u, az) {
  const e = az / HAM.half;
  if (e >= 1) return false;
  // 前缘：中间浅凹（scalloped 式）→ 两侧前凸 → 往两端后掠
  const front = 0.012 + 0.024 * Math.pow(e, 2.2) + 0.007 * Math.exp(-Math.pow(e / 0.10, 2));
  // 前后缘厚度：中间约 0.05 TL，两端收圆
  const thick = 0.050 * Math.sqrt(Math.max(0, 1 - Math.pow(e, 10)));
  return u >= front && u <= front + thick;
}

// ── 躯干半宽剖面（归一化，u 0.055 → 0.840）
const BODY_K = [
  [0.055, 0.040], [0.090, 0.046], [0.150, 0.056], [0.240, 0.069],
  [0.340, 0.078], [0.420, 0.079], [0.500, 0.072], [0.580, 0.064],
  [0.660, 0.053], [0.730, 0.042], [0.790, 0.033], [0.840, 0.027],
];
const BK = BODY_K.map(k => k[0]), BW = BODY_K.map(k => k[1]);

export function halfW(u) {
  if (u < BK[0] || u > BK[BK.length - 1]) return 0;
  let i = 0;
  while (i < BK.length - 2 && u > BK[i + 1]) i++;
  const t = (u - BK[i]) / (BK[i + 1] - BK[i]);
  const p0 = BW[Math.max(0, i - 1)], p1 = BW[i], p2 = BW[i + 1], p3 = BW[Math.min(BW.length - 1, i + 2)];
  const v = 0.5 * (2 * p1
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  return Math.max(0, v);
}

// ── 胸鳍 / 腹鳍（水平面里的多边形，|z| 归一化）
const PECT_MAX = 0.172;
const PECT = [
  [0.205, 0.052], [0.235, 0.092], [0.295, 0.140], [0.372, 0.172],
  [0.360, 0.128], [0.340, 0.086], [0.318, 0.062],
];
const PELV = [
  [0.575, 0.050], [0.610, 0.064], [0.655, 0.072], [0.648, 0.050], [0.625, 0.036],
];

function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// 区域：0 外 / 1 头翼 / 2 躯干 / 3 胸鳍 / 4 腹鳍
function regionAt(u, az) {
  if (u < 0 || u > 0.84 || az > 0.19) return 0;
  if (u < 0.08 && inHammer(u, az)) return 1;
  if (az <= halfW(u)) return 2;
  if (u >= 0.19 && u <= 0.39 && inPoly(u, az, PECT)) return 3;
  if (u >= 0.56 && u <= 0.67 && inPoly(u, az, PELV)) return 4;
  return 0;
}

// 边缘度 ζ：0 = 中线/根部，1 = 轮廓最外沿（对应遥测鳐的 |ζ| = |z| / hw）
function edgeAt(u, az, reg) {
  if (reg === 1) return clamp(az / HAM.half);
  if (reg === 3) return clamp((az - halfW(u)) / Math.max(1e-3, PECT_MAX - halfW(u)));
  if (reg === 4) return clamp((az - halfW(u)) / Math.max(1e-3, 0.072 - halfW(u)));
  return clamp(az / Math.max(1e-3, halfW(u)));
}

export function createShark(cfg = SHARK) {
  const { TL, seed, step, jitter } = cfg;
  const r = rng(seed);
  const dots = [];
  const dt = step / TL;                         // 归一化步长（= 世界间距 / 全长）

  // 色调分区：和遥测鳐 ray.js 的 toneByZone 完全一致
  const toneByZone = (e, u) => {
    if (e > 0.70) return u < 0.55 ? P.blueHi : (u < 0.86 ? P.blueLight : P.blue2);
    if (e > 0.38) return u < 0.48 ? P.blueLight : (u < 0.86 ? P.blue2 : P.blue);
    return u < 0.42 ? P.blue : (u < 0.74 ? P.blue3 : (u < 0.94 ? P.blue2 : P.teal));
  };

  const pick = (...cs) => cs[Math.floor(r() * cs.length)];

  const push = (u, z, o = {}) => {
    const zeta = o.zeta ?? 0.5;
    const tone = o.tone ?? toneByZone(zeta, r());
    const rr = o.r ?? lerp(cfg.size[0], cfg.size[1], r()) * (1 - 0.30 * ss(clamp((u - 0.25) / 0.75)));
    dots.push({
      u, z,
      h: o.h ?? 0,                // 高度（× TL，上正下负）：立起来的鳍用
      r: rr,
      tone,
      zeta,
      fin: o.fin ?? 0,
      eye: o.eye ?? 0,
      ph: r() * TAU,
      dly: r() * 0.4 + u * 0.25,
    });
  };

  // ── 水平面主点阵：抖动网格（间距 / 抖动 / 流失公式都同遥测鳐）
  const zMax = 0.19;
  for (let u = 0.006; u < 0.839; u += dt) {
    for (let az0 = -zMax; az0 <= zMax; az0 += dt) {
      const ju = clamp(u + (r() - 0.5) * dt * jitter, 0.001, 0.839);
      const jz = az0 + (r() - 0.5) * dt * jitter;
      const az = Math.abs(jz);
      const reg = regionAt(ju, az);
      if (!reg) continue;
      const ez = edgeAt(ju, az, reg);
      // 流失：沿身轴 3% → 43%；外缘 26% 以内最多再 46%
      const chordDrop = 0.03 + 0.40 * ss(clamp((ju - 0.12) / 0.80));
      const rimDrop = 0.46 * ss(clamp((ez - 0.74) / 0.26));
      if (r() < chordDrop + rimDrop) continue;
      push(ju, jz, { zeta: ez, fin: reg === 3 ? ez : 0 });
    }
  }

  // ── 胸鳍鳍条：从前缘根部往后、往外掠的点线（同遥测鳐：默认点径与色调）
  for (const side of [-1, 1]) {
    for (let kk = 0; kk < 6; kk++) {
      const uA = 0.212 + 0.020 * kk;
      const A = [uA, halfW(uA) + 0.008];
      const B = [0.330 + 0.010 * kk, 0.088 + 0.017 * kk];
      for (let i = 1; i <= 8; i++) {
        const q = i / 9;
        const uu = lerp(A[0], B[0], q), az = lerp(A[1], B[1], q);
        const rg = regionAt(uu, az);
        if (rg !== 3) continue;
        const ez = edgeAt(uu, az, 3);
        push(uu, side * az, { zeta: ez, fin: ez });
      }
    }
  }

  // ── 立起来的鳍（竖直面，h 为高度 × TL，上正下负）
  //    在 (u, h) 平面里按同样的网格采样：lead(q) / trail(q) 给出某个高度上的前后缘
  const finDt = dt * 0.85;
  const sampleFin = (hTop, hBot, lead, trail, o = {}) => {
    const hUp = Math.max(hTop, 0), hDn = Math.max(-hBot, 0);
    for (let h = hBot; h <= hTop + 1e-6; h += finDt) {
      const q0 = h >= 0 ? (hUp > 0 ? h / hUp : 0) : (hDn > 0 ? -h / hDn : 0);
      if (q0 < -1e-6 || q0 > 1 + 1e-6) continue;
      const a = lead(Math.min(1, q0)), b = trail(Math.min(1, q0));
      if (b - a < 1e-4) continue;
      for (let u = a; u <= b + 1e-6; u += finDt) {
        const ju = u + (r() - 0.5) * dt * 0.35;
        const jh = h + (r() - 0.5) * dt * 0.28;
        const q = jh >= 0 ? (hUp > 0 ? jh / hUp : 0) : (hDn > 0 ? -jh / hDn : 0);
        if (q < -1e-6 || q > 1 + 1e-6) continue;
        const qc = Math.min(1, Math.max(0, q));
        if (ju < lead(qc) || ju > trail(qc)) continue;
        const zz = (r() - 0.5) * 0.010 * (1 - 0.4 * qc);
        const zone = o.zone ? o.zone(qc) : 0.25 + 0.5 * qc;
        push(ju, zz, {
          h: jh,
          zeta: zone,
          r: lerp(cfg.size[0], cfg.size[1], r()) * (o.rs ?? 0.9),
        });
      }
    }
  };

  // 第一背鳍：高、镰刀形 —— 基部 0.300–0.445，鳍尖 (0.420, 0.130)，后缘内凹
  sampleFin(0.130, 0, q => 0.300 + 0.120 * Math.pow(q, 1.35),
    q => 0.445 - 0.060 * q + 0.035 * Math.pow(q, 2.5));

  // 第二背鳍：很小，后缘游离尖指向尾鳍上叶起点
  sampleFin(0.034, 0, q => 0.668 + 0.062 * Math.pow(q, 1.3),
    q => 0.728 + 0.017 * Math.pow(q, 2), { rs: 0.8 });

  // 臀鳍：小，在尾柄下方
  sampleFin(0, -0.034, q => 0.700 + 0.050 * Math.pow(q, 1.3),
    q => 0.735 + 0.020 * Math.pow(q, 2), { rs: 0.8 });

  // 尾鳍：强烈不对称的歪尾 —— 上叶长（0.83 → 1.0，高 0.12），下叶小（高 0.05），后缘亚端缺刻
  {
    const NOTCH = q => 0.018 * Math.exp(-Math.pow((q - 0.84) / 0.07, 2));
    // 上叶
    sampleFin(0.120, 0,
      q => 0.835 + 0.165 * Math.pow(q, 1.45),
      q => 0.935 + 0.065 * Math.pow(q, 2.4) - NOTCH(q),
      { rs: 0.95, zone: q => 0.42 + 0.2 * q });
    // 下叶
    sampleFin(0, -0.050,
      q => 0.835 + 0.045 * Math.pow(q, 1.5),
      q => 0.935 - 0.055 * Math.pow(q, 1.15),
      { rs: 0.85, zone: q => 0.45 + 0.15 * q });
  }

  // ── 眼睛：头翼两端各一颗（略大、最实）
  for (const side of [-1, 1]) {
    push(0.046, side * 0.130, { tone: P.blue3, r: 1.30, zeta: 1, eye: 1 });
  }

  return { dots, TL, cfg };
}

// ── 行波：振幅包络 A(u) 与它沿身轴的导数（都归一化，× TL）
const envA = (u, cfg) => cfg.ampHead + (cfg.ampTail - cfg.ampHead) * Math.pow(Math.max(u, 0), cfg.ampPow);
const envD = (u, cfg) => (cfg.ampTail - cfg.ampHead) * cfg.ampPow * Math.pow(Math.max(u, 1e-4), cfg.ampPow - 1);

// p: { phase, place(ax, z, h) → [sx, sy] }
//   ax = 沿身轴（朝鼻尖为正，世界单位）、z = 横向（世界单位）、h = 高度（世界单位）
export function drawShark(ctx, shark, p, k, aMul = 1) {
  const { TL, cfg } = shark;
  const K = cfg.waves * TAU;
  const w = p.phase;

  for (const d of shark.dots) {
    // 中线横向位移（× TL）与相位（波从头往尾传）
    const ph = w - K * d.u;
    const amp = envA(d.u, cfg);
    const y = amp * Math.sin(ph);
    // 局部偏角 β = atan(dy/ds)：s 朝鼻尖为正 → ds/du = −1（归一化）
    const dydu = envD(d.u, cfg) * Math.sin(ph) - amp * K * Math.cos(ph);
    const beta = Math.atan(-dydu);
    const cb = Math.cos(beta), sb = Math.sin(beta);

    // 截面内横向偏移（世界单位），胸鳍极轻地张合
    let z0 = d.z * TL;
    if (d.fin) z0 += Math.sign(d.z || 1) * d.fin * cfg.finFlap * Math.sin(w * 0.5 - 0.9 - 0.4 * d.u);

    // 截面随局部切线转过 β
    const ax0 = (0.5 - d.u) * TL;
    const ax = ax0 - z0 * sb;
    const zw = y * TL + z0 * cb;

    const [sx, syy] = p.place(ax, zw, d.h * TL);

    const core = 1 - d.zeta;                                       // 1 = 中线，0 = 最外沿
    const near = clamp(0.55 + (zw + 16) / 80);                     // 景深：靠画面下方（近侧）更实
    // 亮度波：和几何同相，沿身轴从前向后扫；外缘相位略滞后（同遥测鳐）
    const lw = d.eye ? 1 : 1 + 0.34 * Math.sin(w - K * d.u - cfg.lag * d.zeta);
    const a = d.eye ? 1 : near * (0.62 + 0.38 * core) * lw;

    ctx.globalAlpha = clamp(a * aMul);
    ctx.fillStyle = d.tone;
    const rr = d.r * k * (1 + 0.22 * core);
    ctx.fillRect(sx - rr, syy - rr, rr * 2, rr * 2);
  }
  ctx.globalAlpha = 1;
}
