// ════════════════════════════════════════════════════════════════
//  潜水员（🤿 scuba diver）· 点阵机体
//
//  点阵分布沿用遥测鳐 / 双髻鲨（shark.js）：
//    间距 step 1.78、抖动 0.72、点径 0.50–1.05；
//    色调分区（核心沉、外缘亮）、外缘流失、亮度波沿身轴从前往后扫。
//
//  部件（归一化 u：0 = 头顶 → 1 = 脚蹼尖，ax = (0.5 − u)·TL）：
//    · 头（连帽）+ 面镜（镜片亮、镜框深）+ 呼吸器（下巴处一小团深色）
//    · 躯干（肩宽 → 腰收 → 胯）
//    · 气瓶（背上一根圆柱，亮色，头侧带阀）
//    · 双臂：肩 → 上臂 → 前臂 → 手（腕上 1 颗琥珀色潜水电脑）
//    · 双腿：髋 → 大腿 → 小腿 → 长脚蹼（青色）
//
//  游动（pose 由 scene.js 给）：
//    · 打腿：两腿反相，髋角 = kickBase + kickAmp·sin(ph)，回收时屈膝、脚蹼滞后轻甩
//    · 双臂：肩/肘两段方向角（swing 0 = 侧平举，π/2 = 正前方；lift 正 = 朝背侧抬）
//    · 头相对身体抬起 headPitch（看向前方，面镜才露得出来）
//    · place(ax, z, h) → [sx, sy, depth]：俯仰 + 压坡 + 航向 + 等距投影（由 diverPlace 生成）
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, ss, TAU } from '../../core/math.js';
import { PALETTE as P } from '../../core/palette.js';

export const DIVER = {
  TL: 84,              // 全长（头顶 → 脚蹼尖）世界单位 —— 比双髻鲨（96）略小一号
  seed: 36,
  step: 1.78,          // 点阵间距（世界单位）—— 同遥测鳐 / 双髻鲨
  jitter: 0.72,
  size: [0.50, 1.05],
  lag: 0.70,           // 外缘相位滞后
  amber: '#FFD166',    // 唯一暖色：腕上潜水电脑（同 deep-sea-ui 规范）
  // 肢体尺寸（× TL）
  arm: { L1: 0.125, L2: 0.115, L3: 0.045 },
  leg: { L1: 0.180, L2: 0.165, L3: 0.200 },
  // 关节位置（归一化 u）
  shoulderU: 0.150, shoulderZ: 0.100,
  hipU: 0.452, hipZ: 0.046,
};

// ── 躯干半宽 / 半高剖面（u → × TL）
const TW = [[0.095, 0.045], [0.115, 0.078], [0.145, 0.104], [0.19, 0.105], [0.26, 0.090], [0.32, 0.074], [0.37, 0.066], [0.41, 0.078], [0.45, 0.080], [0.47, 0.066]];
const TH = [[0.095, 0.042], [0.115, 0.060], [0.145, 0.070], [0.19, 0.074], [0.26, 0.068], [0.32, 0.060], [0.37, 0.054], [0.41, 0.058], [0.45, 0.058], [0.47, 0.048]];

function profile(pts, u) {
  if (u <= pts[0][0]) return pts[0][1];
  if (u >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  let i = 0;
  while (u > pts[i + 1][0]) i++;
  const t = (u - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
  return lerp(pts[i][1], pts[i + 1][1], t);
}

// ── 色调分区（与 shark.js 的 toneByZone 同一套明暗逻辑）
const toneSuit = (e, u) => {
  if (e > 0.70) return u < 0.55 ? P.blueHi : P.blueLight;
  if (e > 0.38) return u < 0.48 ? P.blueLight : P.blue2;
  return u < 0.42 ? P.blue : (u < 0.74 ? P.blue3 : P.blue2);
};
const toneTank = (e) => (e > 0.70 ? P.blueHi : (e > 0.38 ? P.blueLight : P.blue2));
const toneHood = (e) => (e > 0.70 ? P.blue2 : (e > 0.38 ? P.blue : P.blue3));   // 头罩更深，衬出面镜
const toneFin = (e) => (e > 0.72 ? P.blueLight : P.teal);

export function createDiver(cfg = DIVER) {
  const { TL, seed, step } = cfg;
  const r = rng(seed);
  const dt = step / TL;                       // 归一化步长
  const dots = [];
  const N = () => (r() - 0.5) * dt * cfg.jitter;

  const push = (o) => {
    const rr = o.dotR ?? lerp(cfg.size[0], cfg.size[1], r()) * (o.rs ?? 1);
    dots.push({ ...o, r: rr, u: o.u ?? 0.5, zeta: o.zeta ?? 0.5, ph: r() * TAU });
  };

  // ── 躯干（u 0.098 → 0.468 的椭圆截面管）
  for (let u = 0.098; u < 0.468; u += dt) {
    const ju = clamp(u + N(), 0.095, 0.47);
    const w = profile(TW, ju), hh = profile(TH, ju);
    const rm = Math.sqrt((w * w + hh * hh) / 2);
    const n = Math.max(8, Math.round(TAU * rm / dt));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + (r() - 0.5) * 0.3;
      const ez = Math.abs(Math.cos(a));
      const drop = 0.03 + 0.22 * ss(clamp((ju - 0.16) / 0.30)) + 0.42 * ss(clamp((ez - 0.74) / 0.26));
      if (r() < drop) continue;
      push({
        part: 'body', u: ju,
        ax: (0.5 - ju) * TL, z: w * Math.cos(a) * TL, h: hh * Math.sin(a) * TL,
        zeta: ez, tone: toneSuit(ez, ju),
      });
    }
  }

  // ── 头（连帽，椭球）
  {
    const cu = 0.050, au = 0.046, bw = 0.070, ch = 0.064;
    const nHead = Math.round(4 * Math.PI * 0.056 * 0.056 / (dt * dt));
    for (let i = 0; i < nHead; i++) {
      const zz = 2 * r() - 1, ph = r() * TAU, s = Math.sqrt(1 - zz * zz);
      const nx = s * Math.cos(ph), ny = s * Math.sin(ph), nz = zz;
      const u = cu + au * nx;
      if (u < 0.004 || u > 0.092) continue;
      // 面镜覆盖的区域不再撒头罩点（让面镜读得出来）
      if (nz < -0.10 && u > 0.018 && u < 0.076 && Math.abs(ny) * bw < 0.056) continue;
      const ez = Math.abs(ny);
      if (r() < 0.06 + 0.36 * ss(clamp((ez - 0.74) / 0.26))) continue;
      push({ part: 'head', u, ax: (0.5 - u) * TL, z: bw * ny * TL, h: ch * nz * TL, zeta: ez, tone: toneHood(ez) });
    }
  }

  // ── 面镜 + 呼吸器（贴在头的腹面 = 脸；头抬起后朝向镜头）
  {
    // 面镜：外框 u 0.020–0.074、|z| ≤ 0.054；镜片 u 0.029–0.067、|z| ≤ 0.043
    // 镜片用大而实的亮点（不抖动），镜框深色细点 → 半调里也能读出一副面镜
    const plate = z => (-0.068 + 0.014 * Math.pow(z / 0.054, 2));   // 略鼓出头的腹面
    for (let u = 0.020; u <= 0.074 + 1e-6; u += dt * 0.72) {
      for (let z = -0.054; z <= 0.054 + 1e-6; z += dt * 0.72) {
        const inLens = u >= 0.029 && u <= 0.067 && Math.abs(z) <= 0.043;
        const inFrame = u >= 0.020 && u <= 0.074 && Math.abs(z) <= 0.054;
        if (!inFrame) continue;
        push({
          part: 'head', u,
          ax: (0.5 - u) * TL, z: z * TL, h: plate(z) * TL,
          zeta: inLens ? 0.30 : 0.95,
          tone: inLens ? (r() < 0.40 ? P.ice : (r() < 0.75 ? P.blueHi : P.blueLight)) : P.blue3,
          rs: inLens ? 1.12 : 0.92,
        });
      }
    }
    // 呼吸器（下巴处一小团深色）
    for (let u = 0.076; u <= 0.098 + 1e-6; u += dt * 0.8) {
      for (let z = -0.022; z <= 0.022 + 1e-6; z += dt * 0.8) {
        push({
          part: 'head', u,
          ax: (0.5 - u) * TL, z: z * TL, h: -0.054 * TL,
          zeta: 0.5, tone: P.blue3, rs: 0.9,
        });
      }
    }
  }

  // ── 气瓶（背上的圆柱，亮色；头侧带阀）
  {
    const u0 = 0.128, u1 = 0.348, R = 0.034, hc = 0.094;
    for (let u = u0; u <= u1; u += dt) {
      const n = Math.max(6, Math.round(TAU * R / dt));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + (r() - 0.5) * 0.25;
        const ez = Math.abs(Math.cos(a));
        if (r() < 0.05 + 0.30 * ss(clamp((ez - 0.74) / 0.26))) continue;
        push({
          part: 'body', u,
          ax: (0.5 - u) * TL, z: R * Math.cos(a) * TL, h: (hc + R * Math.sin(a)) * TL,
          zeta: ez, tone: toneTank(ez),
        });
      }
    }
    // 两端封头
    for (const [ue, sgn] of [[u0, 1], [u1, -1]]) {
      for (let i = 0; i < 12; i++) {
        const rr = Math.sqrt(r()) * R, a = r() * TAU;
        const du = sgn * Math.sqrt(Math.max(0, R * R - rr * rr)) * 0.9;
        const u = ue + du;
        push({ part: 'body', u, ax: (0.5 - u) * TL, z: rr * Math.cos(a) * TL, h: (hc + rr * Math.sin(a)) * TL, zeta: 0.5, tone: P.blueLight });
      }
    }
    // 瓶阀
    for (let i = 0; i < 9; i++) {
      const u = 0.112 + r() * 0.016, z = (r() - 0.5) * 0.030, h = hc + 0.030 + r() * 0.022;
      push({ part: 'body', u, ax: (0.5 - u) * TL, z: z * TL, h: h * TL, zeta: 0.6, tone: P.blue3 });
    }
  }

  // ── 肢体通用：沿段采样（o1/o2 为截面内偏移，世界单位）
  const addLimb = (part, side, seg, L, r0, r1, toneFn, uTone) => {
    const nT = Math.max(2, Math.round(L / dt));
    for (let i = 0; i < nT; i++) {
      const t = (i + 0.5) / nT;
      const rad = lerp(r0, r1, t);
      const nA = Math.max(4, Math.round(TAU * rad / dt));
      for (let k = 0; k < nA; k++) {
        const a = (k / nA) * TAU + (r() - 0.5) * 0.3;
        const ez = Math.abs(Math.cos(a));
        if (r() < 0.04 + 0.30 * ss(clamp((ez - 0.74) / 0.26))) continue;
        push({
          part, side, seg, t,
          o1: rad * Math.cos(a) * TL, o2: rad * Math.sin(a) * TL,
          u: uTone, zeta: ez, tone: toneFn(ez, uTone),
        });
      }
    }
  };

  for (const side of [-1, 1]) {
    // 手臂：上臂 / 前臂 / 手
    addLimb('arm', side, 0, cfg.arm.L1, 0.026, 0.021, toneSuit, 0.20);
    addLimb('arm', side, 1, cfg.arm.L2, 0.021, 0.017, toneSuit, 0.30);
    addLimb('arm', side, 2, cfg.arm.L3, 0.019, 0.014, toneSuit, 0.36);
    // 腕上潜水电脑：1 颗琥珀色小点（唯一暖色）
    push({
      part: 'arm', side, seg: 1, t: 0.08,
      o1: 0, o2: -0.022 * TL, u: 0.30, zeta: 1, tone: cfg.amber, dotR: 1.25, eye: 1,
    });

    // 腿：大腿 / 小腿
    addLimb('leg', side, 0, cfg.leg.L1, 0.044, 0.034, toneSuit, 0.50);
    addLimb('leg', side, 1, cfg.leg.L2, 0.034, 0.025, toneSuit, 0.62);

    // 长脚蹼（青色）：从踝到蹼尖逐渐展开
    const Lf = cfg.leg.L3, w0 = 0.024, w1 = 0.066;
    for (let s = 0.04; s < 1; s += dt / Lf) {
      const w = lerp(w0, w1, ss(clamp(s)));
      const nW = Math.max(2, Math.round((2 * w) / dt));
      for (let k = 0; k <= nW; k++) {
        const zf = lerp(-w, w, k / nW) + (r() - 0.5) * dt * 0.5;
        const ez = Math.abs(zf) / w;
        if (r() < 0.05 + 0.42 * ss(clamp((ez - 0.74) / 0.26))) continue;
        push({
          part: 'fin', side, t: s, w: zf * TL, o1: (r() - 0.5) * 0.008 * TL,
          u: 0.86, zeta: ez, tone: toneFin(ez),
        });
      }
    }
  }

  return { dots, TL, cfg };
}

// ── 向量小工具
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ── 头局部坐标 → 身体坐标（头相对身体抬起 headPitch，绕颈轴）
export function headLocalToBody(p, ax, z, h, TL = DIVER.TL) {
  const hp = p.headPitch ?? 0.55;
  const pivotAx = (0.5 - 0.085) * TL;
  const dx = ax - pivotAx;
  return [pivotAx + dx * Math.cos(hp) - h * Math.sin(hp), z, dx * Math.sin(hp) + h * Math.cos(hp)];
}

// ── 世界放置：俯仰（抬头）+ 压坡（滚转）+ 航向（返回世界坐标 [X, Y, Z]）
//    p: { x, z, alt, yaw, pitch, roll }   yaw：鼻尖在 (X, Z) 平面的方向角 → (cos yaw, sin yaw)
export function diverWorld(p) {
  const cp = Math.cos(p.pitch || 0), sp = Math.sin(p.pitch || 0);
  const cb = Math.cos(p.roll || 0), sb = Math.sin(p.roll || 0);
  const cy = Math.cos(p.yaw || 0), sy = Math.sin(p.yaw || 0);
  return (ax, z, h) => {
    // 俯仰：绕侧向轴（鼻尖抬起）
    const axp = ax * cp - h * sp;
    const hp = ax * sp + h * cp;
    // 压坡：绕身轴（+z 侧向下）
    const hb = hp * cb - z * sb;
    const zb = hp * sb + z * cb;
    // 航向
    return [p.x + axp * cy - zb * sy, p.alt + hb, p.z + axp * sy + zb * cy];
  };
}

// ── 等距投影版本：[sx, sy, depth]
export function diverPlace(iso, p) {
  const w = diverWorld(p);
  return (ax, z, h) => {
    const [X, Y, Z] = w(ax, z, h);
    return iso(X, Y, Z);
  };
}

// ── 肢体链（每次绘制按 pose 算一次）
export function makeChains(p, TL, cfg = DIVER) {
  const armCache = {}, legCache = {};
  const armChain = side => {
    if (armCache[side]) return armCache[side];
    const A = (side > 0 ? p.armL : p.armR) || { swing: 0.4, lift: -0.1, swing2: 0.2, lift2: 0 };
    const dirOf = (swing, lift) => {
      const cl = Math.cos(lift), sl = Math.sin(lift);
      return [Math.sin(swing) * cl, side * Math.cos(swing) * cl, sl];
    };
    const S = [(0.5 - cfg.shoulderU) * TL, side * cfg.shoulderZ * TL, 0.005 * TL];
    const d1 = dirOf(A.swing, A.lift), d2 = dirOf(A.swing2, A.lift2);
    const mk = (A0, D, L) => {
      let E1 = cross([0, 0, 1], D);
      if (Math.hypot(E1[0], E1[1], E1[2]) < 1e-4) E1 = [1, 0, 0];
      E1 = norm(E1);
      return { A: A0, D, E1, E2: cross(D, E1), L };
    };
    const L1 = cfg.arm.L1 * TL, L2 = cfg.arm.L2 * TL, L3 = cfg.arm.L3 * TL;
    const E = add(S, mul(d1, L1));
    const Wr = add(E, mul(d2, L2));
    armCache[side] = [mk(S, d1, L1), mk(E, d2, L2), mk(Wr, d2, L3)];
    return armCache[side];
  };
  const legChain = side => {
    if (legCache[side]) return legCache[side];
    const ph = (p.kick ?? 0) + (side > 0 ? 0 : Math.PI);
    const th1 = (p.kickBase ?? 0.0) + (p.kickAmp ?? 0.34) * Math.sin(ph);
    const th2 = th1 - (p.kneeAmp ?? 0.34) * (0.5 + 0.5 * Math.sin(ph - 0.8));
    const th3 = th2 + (p.finAmp ?? 0.26) * Math.sin(ph - 1.5);
    const mk = (theta, A0, L) => ({
      A: A0, D: [-Math.cos(theta), 0, Math.sin(theta)],
      E1: [Math.sin(theta), 0, Math.cos(theta)], E2: [0, 1, 0], L,
    });
    const hip = [(0.5 - cfg.hipU) * TL, side * cfg.hipZ * TL, -0.004 * TL];
    const L1 = cfg.leg.L1 * TL, L2 = cfg.leg.L2 * TL, L3 = cfg.leg.L3 * TL;
    const knee = add(hip, mul([-Math.cos(th1), 0, Math.sin(th1)], L1));
    const ankle = add(knee, mul([-Math.cos(th2), 0, Math.sin(th2)], L2));
    legCache[side] = [mk(th1, hip, L1), mk(th2, knee, L2), mk(th3, ankle, L3)];
    return legCache[side];
  };
  return { armChain, legChain };
}

// 单个点在身体坐标里的位置（含头部抬起 / 肢体链）→ [ax, z, h]
export function bodyPos(d, p, TL, chains) {
  const headPitch = p.headPitch ?? 0.55;
  const pivotAx = (0.5 - 0.085) * TL;
  const chp = Math.cos(headPitch), shp = Math.sin(headPitch);
  if (d.part === 'body') return [d.ax, d.z, d.h];
  if (d.part === 'head') {
    const dx = d.ax - pivotAx;
    return [pivotAx + dx * chp - d.h * shp, d.z, dx * shp + d.h * chp];
  }
  if (d.part === 'arm' || d.part === 'leg') {
    const s = (d.part === 'arm' ? chains.armChain(d.side) : chains.legChain(d.side))[d.seg];
    const off = d.t * s.L;
    return [
      s.A[0] + s.D[0] * off + s.E1[0] * d.o1 + s.E2[0] * d.o2,
      s.A[1] + s.D[1] * off + s.E1[1] * d.o1 + s.E2[1] * d.o2,
      s.A[2] + s.D[2] * off + s.E1[2] * d.o1 + s.E2[2] * d.o2,
    ];
  }
  const s = chains.legChain(d.side)[2];       // fin
  const off = d.t * s.L;
  return [
    s.A[0] + s.D[0] * off + s.E1[0] * d.o1 + s.E2[0] * d.w,
    s.A[1] + s.D[1] * off + s.E1[1] * d.o1 + s.E2[1] * d.w,
    s.A[2] + s.D[2] * off + s.E1[2] * d.o1 + s.E2[2] * d.w,
  ];
}

// p: { place, kick, kickAmp, kickBase, kneeAmp, finAmp, headPitch, wave, armL:{swing,lift,swing2,lift2}, armR:{...} }
export function drawDiver(ctx, diver, p, k, aMul = 1) {
  const { TL, cfg } = diver;
  const chains = makeChains(p, TL, cfg);
  for (const d of diver.dots) {
    const [ax, z, h] = bodyPos(d, p, TL, chains);
    const [sx, sy, depth] = p.place(ax, z, h);
    const core = 1 - d.zeta;
    const near = clamp(0.55 + ((depth ?? 0) + 16) / 80);
    const lw = d.eye ? 1 : 1 + 0.30 * Math.sin((p.wave ?? 0) - 3.0 * d.u - cfg.lag * d.zeta);
    const a = d.eye ? 1 : near * (0.62 + 0.38 * core) * lw;
    ctx.globalAlpha = clamp(a * aMul);
    ctx.fillStyle = d.tone;
    const rr = d.r * k * (1 + 0.22 * core);
    ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  }
  ctx.globalAlpha = 1;
}
