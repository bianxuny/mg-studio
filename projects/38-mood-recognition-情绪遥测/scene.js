// ════════════════════════════════════════════════════════════════
//  38 · 情绪遥测 —— 复刻 libraries.dev/mood-recognition 的 showcase 视图
//
//  参考（libraries.dev/mood-recognition · 「Mood recognition (beta)」）：
//    · stage 设计尺寸 880×520，底色 #171717；循环 15.8 s（K = 15800 ms）
//    · 深色卡片 460×300（#070707，r20，内沿描边 + 投影）
//    · 脚本化的模拟指针（画圈 → 停顿 → 连按 → 发抖 → 按 → 复位）
//    · 跟随指针的情绪 HUD（准星、引线、白底情绪标签、X/Y、L/C/A/F/I、扫描框、按压方波、尘点）
//
//  我们这版（按用户要求改）：
//    · 去掉 Pay / Paid / 条款勾选 / UI STATE 条 / HUD 目标行 —— 只剩卡片 + 指针 + 情绪 HUD
//    · 指针（cursor）控制鳐鱼游动：鼻尖用浮力弹簧追指针、朝速度方向转身、游得越快拍得越猛、停下时轻卷翼
//      （整段模拟预先算成 60 fps 表 → render(t) 仍是纯函数）
//    · 卡片顶部加一点深海元素：水面微光、斜落光柱、水母、气泡、海雪
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { drawJelly } from './jelly.js';
import { rng, clamp, lerp, ss, TAU } from '../../core/math.js';
import { createRay, drawRay, CONFIG as RAY_CFG } from './ray.js';

// ── 尺寸
const W0 = 880, H0 = 520, K = 15800;
const SCR = { w: 460, h: 300, r: 20 };
const scr = { x: Math.round((W0 - SCR.w) / 2), y: Math.round((H0 - SCR.h) / 2) };   // 210, 110

// ── 颜色
const MONO = '"Roboto Mono", ui-monospace, Menlo, monospace';
const C_STAGE = '#171717';
const C_SCREEN = '#070707';
const INK = '#f2f2f2';
const PAPER = '#0d0d0d';
const MOOD = { lost: '#7b4fd6', confused: '#ec8420', away: '#7b818c', frustrated: '#c8212b' };

// ── 情绪读数时间线（照抄参考 q 表：at ms, score, name, probs[L,C,A,F], instant）
const READ = [
  { at: 0, score: 0.03, name: 'neutral', probs: [0.01, 0.01, 0, 0.01], instant: 0 },
  { at: 1500, score: 0.08, name: 'neutral', probs: [0.02, 0.05, 0, 0.01], instant: 0 },
  { at: 2300, score: 0.42, name: 'confused', probs: [0.03, 0.12, 0, 0.01], instant: 0.42 },
  { at: 2800, score: 0.70, name: 'confused', probs: [0.04, 0.28, 0, 0.02], instant: 0.70 },
  { at: 3400, score: 0.78, name: 'confused', probs: [0.05, 0.41, 0, 0.02], instant: 0.78 },
  { at: 4200, score: 0.71, name: 'confused', probs: [0.05, 0.44, 0, 0.02], instant: 0.40 },
  { at: 5500, score: 0.62, name: 'confused', probs: [0.05, 0.42, 0, 0.03], instant: 0.12 },
  { at: 6000, score: 0.66, name: 'confused', probs: [0.05, 0.40, 0, 0.06], instant: 0.60 },
  { at: 6350, score: 0.90, name: 'frustrated', probs: [0.05, 0.36, 0, 0.14], instant: 0.90 },
  { at: 6950, score: 0.94, name: 'frustrated', probs: [0.04, 0.24, 0, 0.38], instant: 0.94 },
  { at: 7500, score: 0.95, name: 'frustrated', probs: [0.04, 0.18, 0, 0.52], instant: 0.95 },
  { at: 8300, score: 0.81, name: 'frustrated', probs: [0.05, 0.12, 0, 0.66], instant: 0.54 },
  { at: 9000, score: 0.72, name: 'frustrated', probs: [0.06, 0.08, 0, 0.72], instant: 0.18 },
  { at: 10100, score: 0.58, name: 'frustrated', probs: [0.05, 0.06, 0, 0.55], instant: 0 },
  { at: 10600, score: 0.30, name: 'frustrated', probs: [0.04, 0.04, 0, 0.26], instant: 0 },
  { at: 10900, score: 0.10, name: 'neutral', probs: [0.03, 0.03, 0, 0.07], instant: 0 },
  { at: 11700, score: 0.04, name: 'neutral', probs: [0.02, 0.02, 0, 0.02], instant: 0 },
];
const readAt = t => { let r = READ[0]; for (const q of READ) if (q.at <= t) r = q; return r; };

const RESET_AT = 15000;
const resetting = t => t >= RESET_AT - 400 && t < RESET_AT + 300;

// ── 数值小工具
const easeIO = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const easeOutC = x => 1 - Math.pow(1 - x, 3);
const smooth = (t, a, b) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const fmt3 = v => v.toFixed(3).replace(/^0/, '');
const fmt2 = v => v.toFixed(2).replace(/^0/, '');

// ── 指针路径（探索）：卡外 → 进卡 → 平滑曲线巡游 → 出卡
//    Catmull-Rom（Hermite）样条，时间参数化：过每个路点速度连续 → 轨迹丝滑
const PATH = [
  [0, 820, 512], [500, 756, 478], [900, 676, 430], [1300, 606, 378], [1900, 548, 348],
  [2500, 472, 352], [3100, 392, 356], [3700, 318, 338], [4300, 262, 286], [4900, 268, 222],
  [5500, 322, 178], [6100, 392, 160], [6700, 472, 166], [7300, 552, 196], [7900, 590, 250],
  [8500, 566, 300], [9100, 494, 310], [9700, 432, 268], [10300, 396, 222],
  [11000, 372, 276], [11700, 428, 326], [12400, 512, 330], [13100, 588, 336],
  [13700, 640, 372], [14300, 700, 436], [14900, 768, 482], [15400, 812, 506], [15800, 822, 510],
];
function pointerAt(t) {
  const n = PATH.length;
  const tt = clamp(t, 0, K);
  let i = 0;
  while (i < n - 2 && tt >= PATH[i + 1][0]) i++;
  const p0 = PATH[Math.max(0, i - 1)], p1 = PATH[i], p2 = PATH[i + 1], p3 = PATH[Math.min(n - 1, i + 2)];
  const span = p2[0] - p1[0];
  const u = clamp((tt - p1[0]) / span);
  const m1x = (p2[1] - p0[1]) / Math.max(1, p2[0] - p0[0]) * span;
  const m1y = (p2[2] - p0[2]) / Math.max(1, p2[0] - p0[0]) * span;
  const m2x = (p3[1] - p1[1]) / Math.max(1, p3[0] - p1[0]) * span;
  const m2y = (p3[2] - p1[2]) / Math.max(1, p3[0] - p1[0]) * span;
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  return {
    x: h00 * p1[1] + h10 * m1x + h01 * p2[1] + h11 * m2x,
    y: h00 * p1[2] + h10 * m1y + h01 * p2[2] + h11 * m2y,
  };
}

// 按下时刻（同参考）：连按 4 次 → 一次 → 再一下
const HOLD_MIN = 350;                       // 按住多久算长按（ms）
const PRESSES = [
  { at: 6400, dur: 140 },                   // 短按：光束闪一下
  { at: 10100, dur: 900 },                  // 长按：显示照亮范围
  { at: 12600, dur: 1100 },                 // 长按
];
const PRESS_AT = PRESSES.map(p => p.at);
const pressDown = t => {
  let k = 0;
  for (const p of PRESSES) {
    const up = smooth(t, p.at - 40, p.at + 50);
    const dn = 1 - smooth(t, p.at + p.dur, p.at + p.dur + 80);
    k = Math.max(k, Math.min(up, dn));
  }
  return k;
};
const holdK = t => {
  let k = 0;
  for (const p of PRESSES) {
    if (p.dur < HOLD_MIN) continue;
    const up = smooth(t, p.at + HOLD_MIN - 40, p.at + HOLD_MIN + 180);
    const dn = 1 - smooth(t, p.at + p.dur, p.at + p.dur + 260);
    k = Math.max(k, Math.min(up, dn));
  }
  return k;
};
const flashK = t => {
  let k = 0;
  for (const p of PRESSES) {
    if (p.dur >= HOLD_MIN) continue;
    const d = t - p.at;
    if (d >= 0 && d < 300) k = Math.max(k, Math.pow(1 - d / 300, 2));
  }
  return k;
};

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export async function createScene(canvas, S, F) {
  let ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const SC = W / W0;
  const STEP = 1000 / 60;
  const NS = Math.ceil(K / STEP) + 2;

  // 隐藏世界离屏画布 + 光照遮罩（全黑卡面：只有手电筒照亮的一片才显形）
  const off = document.createElement('canvas'); off.width = SCR.w; off.height = SCR.h;
  const octx = off.getContext('2d');
  const mcan = document.createElement('canvas'); mcan.width = SCR.w; mcan.height = SCR.h;
  const mctx = mcan.getContext('2d');

  // ── 鳐鱼：跟指针游（浮力弹簧，同 30 的「鳐形光标」）；整段预先算成 60 fps 的表
  const ray = createRay(RAY_CFG);
  const KU = 2.0;                                   // 世界 → 像素（翼展 ≈ 132 px）
  const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
  const yawTable = [];
  for (let i = 0; i < 360; i++) {
    const y = -Math.PI + (i / 360) * TAU;
    const px = (Math.cos(y) - Math.sin(y)) * C30;
    const py = (Math.cos(y) + Math.sin(y)) * S30;
    yawTable.push({ y, phi: Math.atan2(py, px) });
  }
  const yawFor = phi => {
    let best = 0, err = Infinity;
    for (const e of yawTable) {
      const d = Math.abs(Math.atan2(Math.sin(e.phi - phi), Math.cos(e.phi - phi)));
      if (d < err) { err = d; best = e.y; }
    }
    return best;
  };
  const localToScreen = (ax, yaw) => [
    ax * (Math.cos(yaw) - Math.sin(yaw)) * C30 * KU,
    ax * (Math.cos(yaw) + Math.sin(yaw)) * S30 * KU,
  ];
  const angleLerp = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

  const JELLY = (() => {                 // 33 的点阵水母（蓝色）：铺满整张卡片，远中近三档
    const r = rng(4132);
    const arr = [];
    const tiers = [                      // [数量, r 下限, r 上限, alpha 下限, alpha 上限]（远 → 近）
      [7, 8.5, 10, 0.30, 0.40],
      [7, 11, 14, 0.46, 0.58],
      [7, 15, 21, 0.62, 0.76],
    ];
    for (const [n, r0, r1, a0, a1] of tiers) {
      for (let i = 0; i < n; i++) {
        arr.push({
          x: clamp(22 + (SCR.w - 44) * ((i + 0.5) / n + (r() - 0.5) * 0.16), 20, SCR.w - 20),
          y: lerp(16, SCR.h - 84, r()),
          r: lerp(r0, r1, r()),
          ph: r() * TAU,
          alpha: lerp(a0, a1, r()),
          k: 1 + Math.floor(r() * 3),              // 航向摆动的周期数（整数）
          cyc: 3 + Math.floor(r() * 3),            // 每轮脉冲次数（整数）
          dir: -Math.PI / 2 + (r() - 0.5) * 0.5,   // 基准航向（朝上，只左右微微散开）
          steer: 0.12 + r() * 0.14,                // 航向摆动幅度（rad）
          push: 240 + r() * 200,                   // 冲程推力（px/s²）
          ax: 8 + r() * 16, ay: 6 + r() * 12,      // 活动范围慢慢漂移（椭圆半径）
          hk: 1 + Math.floor(r() * 2), hp: r() * TAU,
          ek: 2 + Math.floor(r() * 2), ep: r() * TAU,   // 冲程力度随轮次起伏
        });
      }
    }
    return arr;
  })();

  const SIM = {
    nx: new Float32Array(NS), ny: new Float32Array(NS), yaw: new Float32Array(NS),
    ph: new Float32Array(NS), sp: new Float32Array(NS), curl: new Float32Array(NS),
    roll: new Float32Array(NS),
    jx: JELLY.map(() => new Float32Array(NS)), jy: JELLY.map(() => new Float32Array(NS)),
    jf: JELLY.map(() => new Float32Array(NS)), jt: JELLY.map(() => new Float32Array(NS)),
    jc: JELLY.map(() => new Float32Array(NS)),
    jv: JELLY.map(() => new Float32Array(NS)),
  };
  {
    // 曲线游动（仿生）：鳐鱼沿着平缓变化的弧线游，不大会走直线
    // · 指针先过延迟 + 低通 → 鱼看到的是温和移动的目标
    // · 航向上叠一层慢速摆动的偏置（S 形巡游）→ 路径始终是曲线
    // · 远离目标：朝目标游；靠近：绕目标盘旋（朝向取圆的切线），盘旋半径慢慢收放（呼吸），并带向内/向外的径向修正
    // · 转弯受曲率限制（半径 ≥ RMIN、角速度 ≤ OMAX），速度/转向都带缓动；转弯时保持巡游速度
    // 预热两轮再记录第三轮（驱动是整轮周期 → 接缝处状态连续）
    const dt = STEP / 1000;
    const RMIN = 60;                      // 最小转弯半径 px
    const OMAX = 1.0;                     // 最大转向角速度 rad/s
    const V_FAR = 74, V_NEAR = 42;        // 远处巡航 / 盘旋速度 px/s（慢慢游）
    const ACC = 0.8, DEC = 1.2;           // 速度缓动系数
    const TURN_K = 1.2, W_EASE = 2.0;     // 转向响应
    const LAG = 0.22;                     // 反应延迟 s
    const TAU_T = 0.55;                   // 目标平滑时间常数 s
    const R_ORB = 58;                     // 绕指针的盘旋半径 px
    const PM = 26, PT = 26, PB = 26;      // 位置夹住边距
    const TM = 46, TT = 52, TB = 46;      // 目标夹住边距
    const adiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    let tx = 0, ty = 0, px = 330, py = 230, th = 0.9, v = 40, w = 0, ph = 0, curl = 0, roll = 0, orb = 0;
    // 水母：自己也在游（伞盖快收慢放 → 收缩时被反推向上，舒张时下沉），另外被游过来的鳐鱼推开
    const NJ = JELLY.length;
    const R_FLEE = 82;                    // 驱散半径 px（到鱼身中心）
    const JP = JELLY.map(j => ({ hx: j.x, hy: j.y, x: j.x, y: j.y, vx: 0, vy: 0, f: 0, t: 0, c: 0, v: 0 }));
    const total = NS * 3;
    for (let i = 0; i < total; i++) {
      const t = (i % NS) * STEP;
      const a2 = (t / K) * TAU;
      const q = pointerAt(Math.max(0, t - LAG * 1000));
      const gx = clamp(q.x - scr.x, TM, SCR.w - TM);
      const gy = clamp(q.y - scr.y, TT, SCR.h - TB);
      if (i === 0) { tx = gx; ty = gy; }
      const aS = 1 - Math.exp(-dt / TAU_T);
      tx += (gx - tx) * aS; ty += (gy - ty) * aS;

      const dxp = tx - px, dyp = ty - py;
      const dist = Math.hypot(dxp, dyp) || 1;
      const bearing = Math.atan2(dyp, dxp);

      // 盘旋半径慢慢收放 + 近 → 绕目标盘旋（切线）/ 远 → 朝目标游
      const orbR = R_ORB + 9 * Math.sin(a2 * 2 + 1.2);
      const kOrb = 1 - smooth(dist, orbR * 0.8, orbR * 1.8);
      const rx = px - tx, ry = py - ty;
      const L = rx * Math.sin(th) - ry * Math.cos(th);   // 绕目标的角动量符号：>0 逆时针
      if (orb === 0) orb = L >= 0 ? 1 : -1;
      else if (L * orb < -R_ORB * 0.35) orb = -orb;
      const tang = Math.atan2(ry, rx) + orb * Math.PI / 2;
      const inw = clamp((dist - orbR) * 0.018, -0.55, 0.55);   // 太远 → 往圆内收；太近 → 往外让
      const orbWant = tang + orb * inw;
      // 慢速摆动的航向偏置：始终曲线游动（S 形）
      const wob = 0.30 * Math.sin(a2 * 2 + 0.4) + 0.16 * Math.sin(a2 * 3 + 2.1);
      const want = bearing + kOrb * adiff(orbWant, bearing) + wob;
      const diff = adiff(want, th);

      let vDes = lerp(V_FAR, V_NEAR, kOrb);
      vDes *= lerp(1, 0.82, smooth(Math.abs(diff), 0.9, 2.4));
      vDes *= 1 + 0.10 * Math.sin(ph + 0.6);              // 随扇翅轻微滑翔（一快一慢）
      v += (vDes - v) * (1 - Math.exp(-dt * (vDes > v ? ACC : DEC)));
      if (v < 24) v = 24;
      const spN = clamp(v / 110);

      const wMax = Math.min(v / RMIN, OMAX);
      const wDes = clamp(diff * TURN_K, -wMax, wMax);
      w += (wDes - w) * (1 - Math.exp(-dt * W_EASE));
      th += w * dt;

      px = clamp(px + Math.cos(th) * v * dt, PM, SCR.w - PM);
      py = clamp(py + Math.sin(th) * v * dt, PT, SCR.h - PB);

      // 水母：33 式脉冲游动（快收慢放 → 沿航向冲一下 → 缓慢下沉 → 航向左右摆）+ 被鳐鱼驱散
      const bx = px - 46 * Math.cos(th), by = py - 46 * Math.sin(th);
      for (let k = 0; k < NJ; k++) {
        const J = JP[k], j = JELLY[k];
        const pc = (t / K) * j.cyc + j.ph / TAU;
        const u = pc - Math.floor(pc);
        const PW = 0.22, RC = 0.46;                  // 功率冲程 22%，恢复冲程 46%，余下 32% 滑行
        let cj;
        if (u < PW) cj = ss(u / PW);
        else if (u < PW + RC) cj = 1 - ss(clamp((u - PW) / RC * 1.15));
        else cj = 0;
        J.c = cj;
        const phi = j.dir + j.steer * Math.sin(a2 * j.k + j.ph)
                  + j.steer * 0.45 * Math.sin(a2 * (j.k + 1) + j.hp);   // 航向缓慢左右摆（两个谐波）
        const en = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(a2 * j.ek + j.ep));   // 冲程有强有弱
        if (u < PW) {                                 // 功率冲程：沿伞盖轴线推出
          const th_ = Math.sin(Math.PI * (u / PW));
          J.vx += Math.cos(phi) * th_ * j.push * en * dt;
          J.vy += Math.sin(phi) * th_ * j.push * en * dt;
        }
        J.vy += 24 * dt;                              // 轻微下沉（回弹期微微往下坠）
        const kd = 1 - Math.exp(-dt / 0.7);           // 水阻
        J.vx -= J.vx * kd; J.vy -= J.vy * kd;
        // 活动范围本身慢慢漂移（小椭圆）→ 路线是游出来的，不是钉在原地的
        const hx = j.x + j.ax * Math.cos(a2 * j.hk + j.hp);
        const hy = j.y + j.ay * Math.sin(a2 * j.hk + j.hp + 0.9);
        J.vx += (hx - J.x) * 0.42 * dt;
        J.vy += (hy - J.y) * 0.42 * dt;

        const dxj = J.x - bx, dyj = J.y - by;
        const dj = Math.hypot(dxj, dyj) || 1;
        if (dj < R_FLEE) {
          const kf = 1 - dj / R_FLEE;
          J.f = Math.max(J.f, Math.min(1, kf * 1.25));
          const acc = kf * kf * 1500;
          J.vx += (dxj / dj) * acc * dt;
          J.vy += (dyj / dj) * acc * dt;
        }
        J.x = clamp(J.x + J.vx * dt, 12, SCR.w - 12);
        J.y = clamp(J.y + J.vy * dt, 8, SCR.h - 64);
        J.f = Math.max(0, J.f - dt * 0.85);
        const sv = Math.hypot(J.vx, J.vy);
        const vt = clamp(sv > 5 ? Math.atan2(J.vx, -J.vy) : phi + Math.PI / 2, -0.42, 0.42);   // 伞顶只小幅偏摆，不翻倒
        J.t += (vt - J.t) * (1 - Math.exp(-dt * 4));
        J.v = clamp(sv / 90);
      }

      const lead = clamp(w * 0.14, -0.26, 0.26);          // 32 式的入弯提前量：鼻尖微微探进弯里
      const yaw = yawFor(th + lead);
      ph += dt * TAU * (0.56 + 0.90 * spN);
      curl += (((1 - spN) * 0.36) - curl) * (1 - Math.exp(-dt * 6));
      roll += ((clamp(w * 0.17, -0.28, 0.28)) - roll) * (1 - Math.exp(-dt * 3.6));
      if (i >= NS * 2) {
        const k = i - NS * 2;
        SIM.nx[k] = px; SIM.ny[k] = py; SIM.yaw[k] = yaw; SIM.ph[k] = ph;
        SIM.sp[k] = spN; SIM.curl[k] = curl; SIM.roll[k] = roll;
        for (let q = 0; q < NJ; q++) {
          const J = JP[q];
          SIM.jx[q][k] = J.x; SIM.jy[q][k] = J.y; SIM.jf[q][k] = J.f; SIM.jt[q][k] = J.t; SIM.jc[q][k] = J.c; SIM.jv[q][k] = J.v;
        }
      }
    }
  }
  const simAt = t => {
    const f = clamp(t / K) * (NS - 1);
    const i = Math.floor(f), u = f - i, j = Math.min(NS - 1, i + 1);
    const da = Math.atan2(Math.sin(SIM.yaw[j] - SIM.yaw[i]), Math.cos(SIM.yaw[j] - SIM.yaw[i]));
    return {
      nx: lerp(SIM.nx[i], SIM.nx[j], u), ny: lerp(SIM.ny[i], SIM.ny[j], u),
      yaw: SIM.yaw[i] + da * u, ph: lerp(SIM.ph[i], SIM.ph[j], u),
      sp: lerp(SIM.sp[i], SIM.sp[j], u), curl: lerp(SIM.curl[i], SIM.curl[j], u),
      roll: lerp(SIM.roll[i], SIM.roll[j], u),
    };
  };
  const jellyAt = t => {
    const f = clamp(t / K) * (NS - 1);
    const i = Math.floor(f), u = f - i, j = Math.min(NS - 1, i + 1);
    return JELLY.map((_, k) => ({
      x: lerp(SIM.jx[k][i], SIM.jx[k][j], u), y: lerp(SIM.jy[k][i], SIM.jy[k][j], u),
      f: lerp(SIM.jf[k][i], SIM.jf[k][j], u), t: lerp(SIM.jt[k][i], SIM.jt[k][j], u),
      c: lerp(SIM.jc[k][i], SIM.jc[k][j], u), v: lerp(SIM.jv[k][i], SIM.jv[k][j], u),
    }));
  };

  // ── 按下爆点（每次按下的小方粒）
  const presses = PRESS_AT.map(at => ({ at }));
  const makeGrains = seed => {
    const r = rng(seed), out = [];
    const ring = (n, from, to, delay0, size) => {
      const a0 = r() * TAU;
      for (let c = 0; c < n; c++) {
        if (r() < 0.12) continue;
        out.push({
          a: a0 + (c + (r() - 0.5) * 0.7) / n * TAU,
          from: from * (0.7 + r() * 0.5), to: to * (0.65 + r() * 0.65),
          delay: delay0 + r() * 70, size: size * (0.6 + r() * 0.75), bend: (r() - 0.5) * 0.7,
        });
      }
    };
    ring(Math.round(11 + r() * 3), 6, 30, 0, 3);
    ring(Math.round(7 + r() * 3), 3, 16, 60, 2.5);
    return out;
  };
  presses.forEach((p, i) => { const q = pointerAt(p.at); p.x = q.x; p.y = q.y; p.grains = makeGrains(500 + i); });

  // ── 指针平滑表（HUD 准星用；参考的 1€ 式滤波）
  const smX = new Float32Array(NS), smY = new Float32Array(NS);
  {
    const alpha = (cut, dt) => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
    let x = null, y = null, dx = 0, dy = 0;
    for (let i = 0; i < NS; i++) {
      const t = Math.min(K, i * STEP);
      const q = pointerAt(t);
      const vis = t >= 300 && t <= 14700;
      if (!vis) { x = null; y = null; dx = 0; dy = 0; smX[i] = q.x; smY[i] = q.y; continue; }
      if (x === null) { x = q.x; y = q.y; }
      const dt = STEP / 1000;
      dx += alpha(1, dt) * ((q.x - x) / dt - dx);
      dy += alpha(1, dt) * ((q.y - y) / dt - dy);
      x += alpha(3 + 0.02 * Math.abs(dx), dt) * (q.x - x);
      y += alpha(3 + 0.02 * Math.abs(dy), dt) * (q.y - y);
      smX[i] = x; smY[i] = y;
    }
  }
  const smoothAt = t => {
    const f = clamp(t / K) * (NS - 1);
    const i = Math.floor(f), u = f - i, j = Math.min(NS - 1, i + 1);
    return { x: lerp(smX[i], smX[j], u), y: lerp(smY[i], smY[j], u) };
  };

  // ── 尘点（指针移动时每 40 px 掉一颗）
  const dust = [];
  {
    const r = rng(901);
    let prev = null, acc = 0;
    for (let t = 0; t <= 14700; t += STEP) {
      if (t < 300) { prev = null; continue; }
      const q = pointerAt(t);
      if (prev) {
        acc += Math.hypot(q.x - prev.x, q.y - prev.y);
        if (acc >= 40) {
          acc = 0;
          const ang = Math.atan2(q.y - prev.y, q.x - prev.x) + Math.PI + (r() - 0.5) * 1.8;
          const sp = 6 + r() * 18;
          dust.push({
            t, x: q.x + (r() - 0.5) * 16, y: q.y + (r() - 0.5) * 16,
            vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            size: 3 + r() * 6, life: 450 + r() * 350,
          });
        }
      }
      prev = q;
    }
  }

  // ── 扫描框（两个小方框绕光标转）
  const scans = [[], []];
  {
    const r = rng(733);
    for (let b = 0; b < 2; b++) {
      let cur = { a: r() * 360, gap: 6, w: 6, h: 6 };
      let t0 = b * 120, guard = 0;
      while (t0 < K + 800 && guard++ < 200) {
        const dur = 260 + r() * 120;
        const to = { a: cur.a + 80 + r() * 220, gap: 3 + r() * 9, w: 4 + r() * 6, h: 4 + r() * 6 };
        scans[b].push({ t0, dur, from: cur, to });
        cur = to; t0 = t0 + dur + 260 + r() * 420;
      }
    }
  }
  const scanState = (b, t) => {
    const list = scans[b];
    let seg = list[0];
    for (const s of list) { if (s.t0 <= t) seg = s; else break; }
    const k = easeIO(clamp((t - seg.t0) / seg.dur));
    return {
      a: seg.from.a + (seg.to.a - seg.from.a) * k,
      gap: lerp(seg.from.gap, seg.to.gap, k),
      w: lerp(seg.from.w, seg.to.w, k), h: lerp(seg.from.h, seg.to.h, k),
    };
  };

  // 告警起点（触发标签 glitch）
  const alertStarts = [];
  for (let i = 1; i < READ.length; i++) {
    if (READ[i].score >= 0.65 && READ[i - 1].score < 0.65) alertStarts.push(READ[i].at);
  }

  // ════════════════════════════════════════════════════════════════
  //  卡片顶部的光（一组精心设计的「水面透下来的光」）
  //    · 水面亮边 + 极细的波纹线（贴着卡片上沿，缓慢滑动）
  //    · 3 束从顶部斜落的光扇：中间主光最亮，两侧弱一些；越往下越淡
  //    · 光束里的微尘（只在光里才看得见）与几缕焦散细丝
  //    · 极淡的水母 / 气泡（点缀，不抢鱼）
  // ════════════════════════════════════════════════════════════════
  const rndD = rng(2024);
  const BEAM_H = 238;
  const BEAMS = [
    { x: 226, w: 14, dx: -78, dw: 76, a: 0.070, ph: 0.0, cyc: 1 },
    { x: 258, w: 26, dx: -22, dw: 96, a: 0.125, ph: 1.7, cyc: 1 },
    { x: 292, w: 12, dx: 50, dw: 60, a: 0.060, ph: 3.1, cyc: 2 },
  ];
  const beamX = (b, y) => { const f = y / BEAM_H; return b.x + b.dx * f + (b.w + (b.dw - b.w) * f) / 2; };
  const beamW = (b, y) => { const f = y / BEAM_H; return b.w + (b.dw - b.w) * f; };
  // 某点的光强（0..~1）：给微尘 / 气泡 / 焦散用来“只在光里可见”
  function lightAt(x, y) {
    if (y < 0 || y > BEAM_H) return 0;
    let s = 0;
    for (const b of BEAMS) {
      const half = Math.max(1, beamW(b, y) / 2);
      const dx = Math.abs(x - beamX(b, y)) / half;
      if (dx < 1) s += b.a * (1 - dx * dx) * Math.pow(1 - y / BEAM_H, 0.85) * 7.5;
    }
    return s;
  }
  // 光束里的微尘（x 用 −1..1 的横向比例，跟着光束变宽）
  const MOTES = Array.from({ length: 52 }, () => {
    const bi = Math.floor(rndD() * BEAMS.length);
    return {
      b: bi, ox: (rndD() * 2 - 1) * 0.92, y0: rndD() * BEAM_H,
      dir: rndD() < 0.55 ? -1 : 1, cyc: 1 + Math.floor(rndD() * 2),
      s: 0.7 + rndD() * 1.5, ph: rndD() * TAU,
    };
  });
  // 焦散细丝（光束里几根 1px 的亮丝，轻微明灭）
  const STREAKS = Array.from({ length: 9 }, () => {
    const bi = Math.floor(rndD() * BEAMS.length);
    return { b: bi, ox: (rndD() * 2 - 1) * 0.7, y0: 6 + rndD() * 40, len: 40 + rndD() * 80, ph: rndD() * TAU };
  });
  const BUBBLES = Array.from({ length: 6 }, () => ({
    b: Math.floor(rndD() * BEAMS.length), ox: (rndD() * 2 - 1) * 0.6,
    r: 1.2 + rndD() * 2.0, ph: rndD(), cyc: 1 + Math.floor(rndD() * 2),
  }));

  // ════════════════════════════════════════════════════════════════
  //  藏在暗处的深海物件（只有被手电筒照到才显形）：海草 · 浮游星座 · 沉锚 · 宝箱 · 小鱼群 · 热泉
  // ════════════════════════════════════════════════════════════════
  const KELP = (() => {
    const r = rng(3311), out = [];
    const cluster = (x0, x1, n) => {
      for (let i = 0; i < n; i++) {
        out.push({ x: lerp(x0, x1, r()), h: 34 + r() * 46, w: 2.6 + r() * 2.4, ph: r() * TAU, sway: 0.5 + r() * 0.7, n: 14 + Math.floor(r() * 8) });
      }
    };
    cluster(22, 128, 6);
    cluster(296, 436, 6);
    return out;
  })();
  const FISH = (() => {
    const r = rng(5521), out = [];
    for (let i = 0; i < 16; i++) {
      out.push({ a: r() * TAU, rad: 18 + r() * 34, sp: 0.6 + r() * 0.5, s: 2.2 + r() * 1.6, ph: r() * TAU, lx: (r() - 0.5) * 12, ly: (r() - 0.5) * 8 });
    }
    return out;
  })();
  const CONSTEL = (() => {
    const r = rng(8807), pts = [];
    const base = [[0, 0], [22, -14], [46, -6], [58, 14], [40, 30], [16, 24], [78, -20], [96, 4], [70, 34]];
    for (const [x, y] of base) pts.push([x + (r() - 0.5) * 5, y + (r() - 0.5) * 5]);
    const links = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [2, 6], [6, 7], [7, 8], [8, 3]];
    return { x: 124, y: 32, pts, links };
  })();

  function drawRelics(t, B) {
    const a = (t / K) * TAU;
    // 1) 海草（底部两丛）：随水流轻摆
    ctx.fillStyle = '#7FB0FF';
    for (const k of KELP) {
      for (let i = 0; i < k.n; i++) {
        const f = i / (k.n - 1);
        const yy = SCR.h - 2 - f * k.h;
        const xx = k.x + Math.sin(a * 2 + k.ph + f * 2.6) * k.sway * f * 9;
        const sz = k.w * (1 - f * 0.6);
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(a * 3 + k.ph + i * 0.5);
        ctx.fillRect(xx - sz / 2, yy - sz / 2, sz, sz);
      }
    }
    // 2) 浮游星座：细线 + 闪点
    {
      const c = CONSTEL;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(150,190,255,0.35)'; ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (const [i, j] of c.links) {
        ctx.moveTo(c.x + c.pts[i][0], c.y + c.pts[i][1]);
        ctx.lineTo(c.x + c.pts[j][0], c.y + c.pts[j][1]);
      }
      ctx.stroke();
      for (let i = 0; i < c.pts.length; i++) {
        const tw = 0.55 + 0.45 * Math.sin(a * 4 + i * 1.7);
        ctx.globalAlpha = 0.5 + 0.5 * tw;
        ctx.fillStyle = '#E4F0FF';
        const sz = 1.6 + tw * 1.2;
        ctx.fillRect(c.x + c.pts[i][0] - sz / 2, c.y + c.pts[i][1] - sz / 2, sz, sz);
      }
    }
    // 3) 沉锚
    {
      const ax = 62, ay = 118;
      ctx.fillStyle = '#C6DCFF';
      const dot = (x, y, sz = 1.6, al = 0.9) => { ctx.globalAlpha = al; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz); };
      for (let i = 0; i < 18; i++) { const th = i / 18 * TAU; dot(ax + Math.cos(th) * 6, ay - 26 + Math.sin(th) * 6, 1.7); }
      for (let y = ay - 20; y <= ay + 22; y += 3) dot(ax, y, 1.9);
      for (let x = ax - 13; x <= ax + 13; x += 3) dot(x, ay - 12, 1.7);
      for (let i = 0; i <= 30; i++) {
        const th = Math.PI * (0.12 + 0.76 * i / 30);
        dot(ax + Math.cos(th) * 20, ay + 6 + Math.sin(th) * 18, 1.8);
      }
      for (const sgn of [-1, 1]) {
        for (let i = 0; i < 6; i++) dot(ax + sgn * 19.4 + sgn * i * 0.9, ay + 11 - i * 2.4, 1.6);
      }
    }
    // 4) 宝箱
    {
      const cx = 160, cy = 270;
      ctx.fillStyle = '#BFD8FF';
      const dot = (x, y, sz = 1.6, al = 0.9) => { ctx.globalAlpha = al; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz); };
      for (let x = -22; x <= 22; x += 3) { dot(cx + x, cy - 8, 1.6); dot(cx + x, cy + 16, 1.7); }
      for (let y = -8; y <= 16; y += 3) { dot(cx - 22, cy + y, 1.6); dot(cx + 22, cy + y, 1.6); }
      for (let i = 0; i <= 24; i++) { const th = Math.PI * (1 - i / 24); dot(cx + Math.cos(th) * 22, cy - 9 + Math.sin(th) * 12, 1.7); }
      for (let x = -4; x <= 4; x += 2) for (let y = -6; y <= 2; y += 2) dot(cx + x, cy + y, 1.6, 1);
      const tw = 0.6 + 0.4 * Math.sin(a * 5);
      ctx.fillStyle = '#FFD166';
      for (const [dx, dy] of [[-12, 4], [-6, 8], [4, 5], [12, 9], [0, 10]]) dot(cx + dx, cy + dy, 1.8, 0.55 * tw);
    }
    // 5) 小鱼群：绕一个小圈游，被照到略微散开
    {
      const cx = 348, cy = 92;
      const lit = beamCov(B, cx, cy);
      ctx.fillStyle = '#DCEBFF';
      for (const f of FISH) {
        const ang = a * f.sp + f.a;
        const rad = f.rad * (1 + lit * 0.45);
        const x = cx + Math.cos(ang) * rad + f.lx * (1 + lit * 0.6);
        const y = cy + Math.sin(ang) * rad * 0.62 + f.ly * (1 + lit * 0.6);
        ctx.globalAlpha = 0.75 + 0.25 * Math.sin(a * 6 + f.ph);
        ctx.fillRect(x - f.s / 2, y - f.s / 2, f.s, f.s);
        const tx = -Math.sin(ang) * f.sp, ty = Math.cos(ang) * f.sp * 0.62;
        ctx.globalAlpha *= 0.6;
        ctx.fillRect(x - tx * 3 - 0.8, y - ty * 3 - 0.8, 1.6, 1.6);
      }
    }
    // 6) 热泉：底部小口冒气泡
    {
      const vx = 396, vy = 290;
      ctx.fillStyle = '#9CC2FF';
      ctx.globalAlpha = 0.6;
      ctx.fillRect(vx - 6, vy, 12, 6); ctx.fillRect(vx - 3, vy - 4, 6, 4);
      ctx.strokeStyle = 'rgba(190,220,255,0.7)'; ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const pp = ((t / K) * 2 + i * 0.2) % 1;
        const y = vy - 6 - pp * 90;
        const x = vx + Math.sin(pp * 9 + i * 1.3) * 5;
        ctx.globalAlpha = 0.7 * (1 - pp);
        ctx.beginPath(); ctx.arc(x, y, 1.2 + i * 0.35, 0, TAU); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawDeepSea(t) {
    const a = (t / K) * TAU;

    // ── 1) 深度渐变：顶部一层蓝、越往下越沉（分层的明暗，不糊）
    const dg = ctx.createLinearGradient(0, 0, 0, SCR.h);
    dg.addColorStop(0, 'rgba(16,38,72,0.62)');
    dg.addColorStop(0.26, 'rgba(10,22,44,0.34)');
    dg.addColorStop(0.55, 'rgba(4,9,18,0.10)');
    dg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dg; ctx.fillRect(0, 0, SCR.w, SCR.h);

    // ── 2) 水面亮边：一条清晰的亮线（主光处最亮，向两侧淡出）
    const sx = 274;
    const sg = ctx.createLinearGradient(0, 0, SCR.w, 0);
    sg.addColorStop(0, 'rgba(156,198,255,0)');
    sg.addColorStop(Math.max(0, (sx - 120) / SCR.w), 'rgba(156,198,255,0.05)');
    sg.addColorStop(sx / SCR.w, 'rgba(220,238,255,0.85)');
    sg.addColorStop(Math.min(1, (sx + 130) / SCR.w), 'rgba(156,198,255,0.05)');
    sg.addColorStop(1, 'rgba(156,198,255,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, SCR.w, 1.4);
    // 三条细波纹（缓慢滑动，111 之外基本看不见）
    const rg = ctx.createLinearGradient(0, 0, SCR.w, 0);
    rg.addColorStop(0, 'rgba(156,198,255,0)');
    rg.addColorStop(Math.max(0, (sx - 130) / SCR.w), 'rgba(156,198,255,0.02)');
    rg.addColorStop(sx / SCR.w, 'rgba(190,220,255,0.30)');
    rg.addColorStop(Math.min(1, (sx + 130) / SCR.w), 'rgba(156,198,255,0.02)');
    rg.addColorStop(1, 'rgba(156,198,255,0)');
    ctx.strokeStyle = rg; ctx.lineWidth = 0.8;
    for (let k = 0; k < 3; k++) {
      const y0 = 4.5 + k * 4.2;
      ctx.beginPath();
      for (let x = 130; x <= 420; x += 5) {
        const yy = y0 + Math.sin(x * 0.052 + a * (k % 2 ? 2 : -2) + k * 1.7) * (0.7 + k * 0.25);
        if (x === 130) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    // ── 3) 三束斜落的光：嵌套三层梯形（边缘利落、中心更亮），越往下越淡，轻微摆动
    for (const b of BEAMS) {
      const sw = Math.sin(a * b.cyc + b.ph) * 7;
      const x0 = b.x + sw, x1 = b.x + b.dx + sw;
      const fl = 0.82 + 0.18 * Math.sin(a * (b.cyc + 1) + b.ph);
      const layers = [[1, 0.42], [0.64, 0.55], [0.34, 0.65]];
      for (const [sc, al] of layers) {
        for (const [y0, y1, k] of [[0, BEAM_H, 1]]) {
          const g = ctx.createLinearGradient(0, y0, 0, y1);
          const A = b.a * 2.6 * al * fl;
          g.addColorStop(0, `rgba(176,212,255,${A.toFixed(3)})`);
          g.addColorStop(0.5, `rgba(150,190,255,${(A * 0.52).toFixed(3)})`);
          g.addColorStop(1, 'rgba(120,160,240,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(x0 - b.w * sc / 2, y0);
          ctx.lineTo(x0 + b.w * sc / 2, y0);
          ctx.lineTo(x1 + b.dw * sc / 2, y1);
          ctx.lineTo(x1 - b.dw * sc / 2, y1);
          ctx.closePath(); ctx.fill();
        }
      }
    }

    // ── 4) 焦散细丝：光束里几根 1px 亮丝（沿光束方向，轻微明灭）
    for (const st of STREAKS) {
      const b = BEAMS[st.b];
      const sc = 1 - st.y0 / BEAM_H;
      const xa = beamX(b, st.y0) + st.ox * beamW(b, st.y0) * 0.5;
      const xb = beamX(b, st.y0 + st.len) + st.ox * beamW(b, st.y0 + st.len) * 0.5;
      const fl = 0.45 + 0.55 * Math.sin(a * 2 + st.ph);
      ctx.strokeStyle = `rgba(206,228,255,${(0.20 * Math.max(0, fl) * sc).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xa, st.y0); ctx.lineTo(xb, st.y0 + st.len); ctx.stroke();
    }

    // ── 5) 光束里的微尘（只在光里可见）
    ctx.fillStyle = '#D6E6FF';
    for (const m of MOTES) {
      const y = ((m.y0 - (t / K) * m.cyc * BEAM_H * m.dir) % BEAM_H + BEAM_H) % BEAM_H;
      const b = BEAMS[m.b];
      const x = beamX(b, y) + m.ox * beamW(b, y) / 2 + Math.sin(a * m.cyc + m.ph) * 2;
      const li = lightAt(x, y);
      if (li < 0.03) continue;
      const tw = 0.55 + 0.45 * Math.sin(a * 2 + m.ph);
      ctx.globalAlpha = Math.min(0.9, li * 1.5) * tw;
      ctx.fillRect(x, y, m.s, m.s);
    }
    ctx.globalAlpha = 1;

    // ── 6) 气泡（在光束里升起）
    for (const bb of BUBBLES) {
      const p = (bb.ph + (t / K) * bb.cyc) % 1;
      const y = 232 - p * 236;
      if (y < -4) continue;
      const b = BEAMS[bb.b];
      const x = beamX(b, y) + bb.ox * beamW(b, y) / 2;
      const al = Math.min(1, lightAt(x, y) * 1.6) * Math.sin(Math.PI * p);
      if (al <= 0.02) continue;
      ctx.strokeStyle = `rgba(180,214,255,${(0.34 * al).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, bb.r, 0, TAU); ctx.stroke();
      ctx.fillStyle = `rgba(214,232,255,${(0.5 * al).toFixed(3)})`;
      ctx.fillRect(x - bb.r * 0.45, y - bb.r * 0.55, 1, 1);
    }

    // ── 7) 亮点（藏起来的磷光点）：没照到几乎看不见；被光束罩住就亮 + 十字闪光；找到后留光环慢慢暗
    const B = beamAt(t);
    for (let k = 0; k < SPOTS.length; k++) {
      const sp = SPOTS[k];
      const cov = beamCov(B, sp.x, sp.y);
      const mem = spotMemAt(t, k);
      const tw = 0.6 + 0.4 * Math.sin(a * 4 + sp.ph);
      ctx.fillStyle = '#CFE2FF';
      ctx.globalAlpha = 0.10 + 0.08 * tw + mem * 0.30;
      const ss = sp.r * (1 + mem * 0.35 + cov * 0.6);
      ctx.fillRect(sp.x - ss, sp.y - ss, ss * 2, ss * 2);
      if (cov > 0.02) {
        ctx.globalAlpha = Math.min(1, 0.45 + cov * 0.9) * (0.7 + 0.3 * Math.sin(a * 9 + sp.ph));
        ctx.fillStyle = '#EDF5FF';
        const s2 = sp.r * 0.9;
        ctx.fillRect(sp.x - s2, sp.y - s2, s2 * 2, s2 * 2);
        ctx.strokeStyle = 'rgba(214,236,255,0.85)'; ctx.lineWidth = 1;
        const L = 5 + cov * 7;
        ctx.beginPath();
        ctx.moveTo(sp.x - L, sp.y); ctx.lineTo(sp.x + L, sp.y);
        ctx.moveTo(sp.x, sp.y - L); ctx.lineTo(sp.x, sp.y + L);
        ctx.stroke();
      }
      if (mem > 0.05) {
        ctx.strokeStyle = `rgba(156,194,255,${(0.55 * mem).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 5.5 + (1 - mem) * 7, 0, TAU); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // ── 7.5) 藏起来的深海物件（被光扫到才看见）
    drawRelics(t, B);

    // ── 8) 点阵水母（蓝，造型来自 33）：只微微偏摆、不倒过来；被鳐鱼推开；被光照到就亮一点
    const js = jellyAt(t);
    for (let k = 0; k < JELLY.length; k++) {
      const j = JELLY[k], s = js[k];
      const lit = beamCov(B, s.x, s.y);
      const c = clamp(s.c + s.f * 0.35 + lit * 0.16);
      drawJelly(ctx, s.x, s.y, j.r, {
        c, phase: a * 2 + j.ph + s.f * 6, tilt: clamp(s.t - 0.055 * c, -0.45, 0.45),
        alpha: Math.min(1, j.alpha * (1 + 0.45 * lit)), enter: 1, drag: clamp(0.15 + s.v * 0.6 + s.f * 0.5),
      });
    }
    ctx.globalAlpha = 1;

    // ── 9) 暗角（轻，把注意力收回中间）
    const vg = ctx.createRadialGradient(SCR.w * 0.5, SCR.h * 0.5, 130, SCR.w * 0.5, SCR.h * 0.5, 320);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, SCR.w, SCR.h);
  }

  // ════════════════════════════════════════════════════════════════
  //  卡片描边光束（参考 39 的 Beam · line 预设）：一段带拖尾的光沿卡边游走
  // ════════════════════════════════════════════════════════════════
  const BBM = { lap: K / 5, tail: 0.30, line: 1.9, strength: 0.95 };   // 5 圈 / 轮 → 循环无缝
  const BM_STOPS = [[0, [255, 255, 255]], [0.05, [214, 236, 255]], [0.20, [116, 172, 255]], [0.50, [150, 130, 255]], [1, [96, 116, 240]]];
  const bmColor = u => {
    const st = BM_STOPS;
    if (u <= st[0][0]) return st[0][1];
    for (let i = 1; i < st.length; i++) {
      if (u <= st[i][0]) {
        const [u0, c0] = st[i - 1], [u1, c1] = st[i], k = (u - u0) / (u1 - u0);
        return [lerp(c0[0], c1[0], k), lerp(c0[1], c1[1], k), lerp(c0[2], c1[2], k)];
      }
    }
    return st[st.length - 1][1];
  };
  const BM = (() => {
    const x = scr.x + 0.6, y = scr.y + 0.6, w = SCR.w - 1.2, h = SCR.h - 1.2, r = SCR.r - 0.6, step = 2.5;
    const pts = [];
    const line = (x0, y0, x1, y1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step)); for (let i = 0; i < n; i++) pts.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n)]); };
    const arc = (cx, cy, a0, a1) => { const n = Math.max(1, Math.round(Math.abs(a1 - a0) * r / step)); for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / n); pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    line(x + w / 2, y, x + w - r, y); arc(x + w - r, y + r, -Math.PI / 2, 0);
    line(x + w, y + r, x + w, y + h - r); arc(x + w - r, y + h - r, 0, Math.PI / 2);
    line(x + w - r, y + h, x + r, y + h); arc(x + r, y + h - r, Math.PI / 2, Math.PI);
    line(x, y + h - r, x, y + r); arc(x + r, y + r, Math.PI, Math.PI * 1.5);
    const n = pts.length, s = new Float64Array(n), seg = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; seg[i] = Math.hypot(b[0] - a[0], b[1] - a[1]); s[i] = i ? s[i - 1] + seg[i - 1] : 0; }
    return { pts, n, s, seg, L: s[n - 1] + seg[n - 1] };
  })();
  function drawCardBeam(t) {
    const { pts, n, s, seg, L } = BM;
    const head = ((t / BBM.lap) % 1 + 1) % 1 * L;
    const tailLen = BBM.tail * L;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 拖尾：先晕后芯
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const sMid = s[i] + seg[i] * 0.5;
        let d = head - sMid; if (d < 0) d += L;
        if (d > tailLen) continue;
        const u = d / tailLen;
        const al = Math.pow(1 - u, 1.8) * BBM.strength;
        const c = bmColor(u);
        const p0 = pts[i], p1 = pts[(i + 1) % n];
        if (pass === 0) {
          ctx.strokeStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${(al * 0.16).toFixed(3)})`;
          ctx.lineWidth = BBM.line * 3.0;
        } else {
          ctx.strokeStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${al.toFixed(3)})`;
          ctx.lineWidth = BBM.line * (0.55 + 0.45 * (1 - u));
        }
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
      }
    }
    // 光头：白热圆点 + 径向光晕
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (s[mid] <= head) lo = mid; else hi = mid - 1; }
    const pa = pts[lo], pb = pts[(lo + 1) % n], k = clamp((head - s[lo]) / (seg[lo] || 1));
    const hx = lerp(pa[0], pb[0], k), hy = lerp(pa[1], pb[1], k);
    const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 16);
    g.addColorStop(0, `rgba(255,255,255,${0.6 * BBM.strength})`);
    g.addColorStop(0.25, `rgba(196,228,255,${0.3 * BBM.strength})`);
    g.addColorStop(1, 'rgba(116,172,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(hx, hy, 16, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.95 * BBM.strength})`;
    ctx.beginPath(); ctx.arc(hx, hy, BBM.line * 1.05, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ════════════════════════════════════════════════════════════════
  //  卡片 + 鳐鱼
  // ════════════════════════════════════════════════════════════════
  const screenOp = () => 1;   // 末尾不再闪掉卡片：最后几秒一直能看到鳐鱼游

  function drawScreen(t) {
    const op = clamp(screenOp(t));
    if (op <= 0.002) return;
    ctx.save();
    ctx.globalAlpha = op;
    // 卡片底 + 投影（全黑卡面；没照到的地方什么都没有）
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.62)';
    ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
    ctx.fillStyle = C_SCREEN;
    rr(ctx, scr.x, scr.y, SCR.w, SCR.h, SCR.r); ctx.fill();
    ctx.restore();

    const main = ctx;
    const B = beamAt(t);
    const lk = B.lk;
    if (lk > 0.002) {
      // ① 隐藏世界画到离屏（海底光、亮点、物件、水母、鳐鱼全在暗处）
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.globalCompositeOperation = 'source-over';
      octx.globalAlpha = 1;
      octx.clearRect(0, 0, SCR.w, SCR.h);
      ctx = octx;
      drawDeepSea(t);
      drawRayFollow(t);
      ctx = main;

      // ② 遮罩：光池（圆） + 锥形光束（扇形）
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.globalCompositeOperation = 'source-over';
      mctx.globalAlpha = 1;
      mctx.clearRect(0, 0, SCR.w, SCR.h);
      const g1 = mctx.createRadialGradient(B.lx, B.ly, 0, B.lx, B.ly, B.R);
      g1.addColorStop(0, `rgba(255,255,255,${lk.toFixed(3)})`);
      g1.addColorStop(0.55, `rgba(255,255,255,${(0.94 * lk).toFixed(3)})`);
      g1.addColorStop(0.82, `rgba(255,255,255,${(0.44 * lk).toFixed(3)})`);
      g1.addColorStop(1, 'rgba(255,255,255,0)');
      mctx.fillStyle = g1; mctx.fillRect(0, 0, SCR.w, SCR.h);
      mctx.globalCompositeOperation = 'lighter';
      const g2 = mctx.createRadialGradient(B.lx, B.ly, 0, B.lx, B.ly, B.RC);
      g2.addColorStop(0, `rgba(255,255,255,${(0.95 * lk).toFixed(3)})`);
      g2.addColorStop(0.5, `rgba(255,255,255,${(0.62 * lk).toFixed(3)})`);
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      mctx.fillStyle = g2;
      mctx.beginPath();
      mctx.moveTo(B.lx, B.ly);
      mctx.arc(B.lx, B.ly, B.RC, B.aim - B.half, B.aim + B.half);
      mctx.closePath(); mctx.fill();
      mctx.globalCompositeOperation = 'source-over';

      // ③ 只留遮罩内的部分
      octx.globalCompositeOperation = 'destination-in';
      octx.drawImage(mcan, 0, 0);
      octx.globalCompositeOperation = 'source-over';
    }

    // 卡内内容（圆角裁剪）
    ctx.save();
    rr(ctx, scr.x, scr.y, SCR.w, SCR.h, SCR.r); ctx.clip();
    ctx.translate(scr.x, scr.y);
    if (lk > 0.002) {
      ctx.drawImage(off, 0, 0);
      drawLightHaze(t, B);
      drawRange(t);
    }
    ctx.restore();

    // 描边 + 沿边游走的线稿光束（39 Beam · line 预设）
    ctx.strokeStyle = 'rgba(150,185,240,0.24)'; ctx.lineWidth = 1.1;
    rr(ctx, scr.x + 0.5, scr.y + 0.5, SCR.w - 1, SCR.h - 1, SCR.r - 0.5); ctx.stroke();
    drawCardBeam(t);
    ctx.restore();
  }

  // 按下脉冲：最近一次按下的 0..1 进度（从鼻尖扫到尾根的亮波）
  const rayPulseAt = t => {
    for (const at of PRESS_AT) {
      const d = t - at;
      if (d > 0 && d < 900) return d / 900;
    }
    return 0;
  };

  function drawRayFollow(t) {
    const s = simAt(t);
    const [nx, ny] = localToScreen(ray.L / 2, s.yaw);
    const cx = s.nx - nx, cy = s.ny - ny;           // 机体中心（卡片局部坐标）

    const iso = (X, Y, Z) => [cx + (X - Z) * C30 * KU, cy + ((X + Z) * S30 - Y) * KU, X + Z];
    // 拍动节奏：快慢相间（每两拍一个强弱交替），速度越快幅度越大
    const amp = (0.55 + 0.52 * s.sp) * (0.82 + 0.18 * Math.sin(s.ph * 0.5 + 0.6));
    const pose = {
      x: 0, z: 0, alt: 0,
      yaw: s.yaw + 0.06 * Math.sin(s.ph + 1.3),
      pitch: 0.03 + 0.07 * s.sp + 0.06 * Math.sin(s.ph + 0.4),
      roll: s.roll + 0.05 * Math.sin(s.ph + 0.9),
      amp,
      curl: s.curl * (1 - 0.6 * rayPulseAt(t)), curlSide: 1,
      phase: s.ph,
      breathe: 1,
    };
    ctx.save();
    drawRay(ctx, ray, pose, KU, { enter: 1, dotSize: 1, pulse: rayPulseAt(t) }, iso);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ════════════════════════════════════════════════════════════════
  //  手电筒（代替指针）· 光束 · 亮点
  // ════════════════════════════════════════════════════════════════
  const ptrOp = t => smooth(t, 150, 420) * (1 - smooth(t, 15500, 15750));

  // 12 颗藏在暗处的亮点（预生成，避开四边）
  const SPOTS = (() => {
    const r = rng(1207), out = [];
    for (let i = 0; i < 12; i++) {
      const col = i % 4, row = Math.floor(i / 4);
      out.push({
        x: clamp(50 + (col + 0.5) * ((SCR.w - 100) / 4) + (r() - 0.5) * 40, 30, SCR.w - 30),
        y: clamp(46 + (row + 0.5) * ((SCR.h - 104) / 3) + (r() - 0.5) * 28, 30, SCR.h - 36),
        r: 1.3 + r() * 1.1, ph: r() * TAU,
      });
    }
    return out;
  })();
  // 瞄准角表：由指针移动方向平滑而来（先 0.14 s 软跟，再限最大转速 5 rad/s）
  const AIM = new Float32Array(NS);
  {
    const dt = STEP / 1000;
    let ang = 0.6;
    for (let i = 0; i < NS * 3; i++) {
      const t = (i % NS) * STEP;
      const p0 = pointerAt(t), p1 = pointerAt(t + 50);
      const vx = (p1.x - p0.x) / 0.05, vy = (p1.y - p0.y) / 0.05;
      if (Math.hypot(vx, vy) > 14) {
        // 移动中：瞄向移动方向
        const want = Math.atan2(vy, vx);
        const d = Math.atan2(Math.sin(want - ang), Math.cos(want - ang));
        const lim = 5 * dt;
        ang += clamp(d * (1 - Math.exp(-dt / 0.14)), -lim, lim);
      } else {
        // 停住：慢慢转向最近的亮点（自己在找亮点）
        const fx = p0.x - scr.x, fy = p0.y - scr.y;
        let best = 1e9, bx = 0, by = 0;
        for (const sp of SPOTS) {
          if (sp.x < 60 || sp.x > SCR.w - 60 || sp.y < 60 || sp.y > SCR.h - 70) continue;   // 挑靠里的亮点，光束别大半出卡
          const dd = (sp.x - fx) * (sp.x - fx) + (sp.y - fy) * (sp.y - fy);
          if (dd < best) { best = dd; bx = sp.x; by = sp.y; }
        }
        if (Math.hypot(bx - fx, by - fy) > 1) {
          const want = Math.atan2(by - fy, bx - fx);
          const d = Math.atan2(Math.sin(want - ang), Math.cos(want - ang));
          const lim = 2.2 * dt;
          ang += clamp(d * (1 - Math.exp(-dt / 0.22)), -lim, lim);
        }
      }
      if (i >= NS * 2) AIM[i - NS * 2] = ang;
    }
  }
  const aimAt = t => {
    const f = clamp(t / K) * (NS - 1);
    const i = Math.floor(f), u = f - i, j = Math.min(NS - 1, i + 1);
    return AIM[i] + Math.atan2(Math.sin(AIM[j] - AIM[i]), Math.cos(AIM[j] - AIM[i])) * u;
  };

  // 光束参数（卡片局部坐标）：手电筒位置、灯头位置、瞄准角、光池半径、锥形射程、长按进度、亮灯系数
  function beamAt(t) {
    const q = pointerAt(t);
    const fx = q.x - scr.x, fy = q.y - scr.y;
    const hk = holdK(t);
    const p0 = pointerAt(t), p1 = pointerAt(t + 40);
    const still = Math.hypot(p1.x - p0.x, p1.y - p0.y) / 0.04 < 12;
    const aim = aimAt(t) + (still ? 0.06 * Math.sin((t / K) * TAU * 3) : 0);
    // 只有指针进入卡片才亮（卡外 34 px 内渐隐）
    const ox = Math.max(scr.x - q.x, 0, q.x - (scr.x + SCR.w));
    const oy = Math.max(scr.y - q.y, 0, q.y - (scr.y + SCR.h));
    const lk = 1 - smooth(Math.hypot(ox, oy), 0, 34);
    const R = lerp(106, 146, hk);            // 光池半径
    const RC = lerp(136, 174, hk);           // 锥形光束射程
    const half = lerp(0.30, 0.42, hk);       // 锥半角
    return { fx, fy, aim, half, R, RC, hk, lk, lx: fx + Math.cos(aim) * 14, ly: fy + Math.sin(aim) * 14 };
  }
  const beamCov = (B, x, y) => {
    if (B.lk <= 0.01) return 0;
    const dx = x - B.lx, dy = y - B.ly;
    const d = Math.hypot(dx, dy);
    let c = 0;
    if (d < B.R) c = 1 - smooth(d, B.R * 0.55, B.R);
    if (d < B.RC) {
      const ang = Math.atan2(dy, dx);
      const da = Math.abs(Math.atan2(Math.sin(ang - B.aim), Math.cos(ang - B.aim)));
      if (da < B.half) c = Math.max(c, (1 - smooth(d, B.RC * 0.42, B.RC)) * (1 - 0.5 * Math.pow(da / B.half, 2)));
    }
    return c * B.lk;
  };

  // 已找到的记忆（0..1）：照到 → 1；离开光束约 4.5 s 内缓降
  const SPOT_MEM = SPOTS.map(() => new Float32Array(NS));
  {
    const dt = STEP / 1000, mem = new Float32Array(SPOTS.length);
    for (let i = 0; i < NS * 3; i++) {
      const t = (i % NS) * STEP;
      const B = beamAt(t);
      for (let k = 0; k < SPOTS.length; k++) {
        if (beamCov(B, SPOTS[k].x, SPOTS[k].y) > 0.03) mem[k] = 1;
        else mem[k] = Math.max(0, mem[k] - dt / 4.5);
        if (i >= NS * 2) SPOT_MEM[k][i - NS * 2] = mem[k];
      }
    }
  }
  const spotMemAt = (t, k) => {
    const f = clamp(t / K) * (NS - 1);
    const i = Math.floor(f), u = f - i, j = Math.min(NS - 1, i + 1);
    return lerp(SPOT_MEM[k][i], SPOT_MEM[k][j], u);
  };

  // 光雾（叠在照亮区域上，很轻）：灯头最亮，往外淡出
  function drawLightHaze(t, B) {
    const fl = 1 + 0.6 * flashK(t);
    const g = ctx.createRadialGradient(B.lx, B.ly, 0, B.lx, B.ly, B.R);
    g.addColorStop(0, `rgba(150,190,255,${(0.15 * fl * B.lk).toFixed(3)})`);
    g.addColorStop(0.6, `rgba(120,160,255,${(0.06 * fl * B.lk).toFixed(3)})`);
    g.addColorStop(1, 'rgba(120,160,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, SCR.w, SCR.h);
    const lg = ctx.createRadialGradient(B.lx, B.ly, 0, B.lx, B.ly, 16);
    lg.addColorStop(0, `rgba(200,225,255,${(0.40 * fl * B.lk).toFixed(3)})`);
    lg.addColorStop(1, 'rgba(150,190,255,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(B.lx, B.ly, 16, 0, TAU); ctx.fill();
  }

  // 长按：显示照亮范围（光池边界 + 向外刻度 + 锥形光束边线 / 末端圆弧 / 距离环）
  function drawRange(t) {
    const B = beamAt(t);
    const hk = B.hk * B.lk;
    if (hk <= 0.002) return;
    ctx.save();
    // 光池边界（实线）
    ctx.strokeStyle = `rgba(156,194,255,${(0.62 * hk).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(B.lx, B.ly, B.R, 0, TAU); ctx.stroke();
    // 沿光池外圈的刻度
    ctx.strokeStyle = `rgba(156,194,255,${(0.5 * hk).toFixed(3)})`;
    ctx.lineWidth = 1;
    for (let d = 0; d < 360; d += 15) {
      const ang = d * Math.PI / 180;
      const L = d % 45 === 0 ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(B.lx + Math.cos(ang) * B.R, B.ly + Math.sin(ang) * B.R);
      ctx.lineTo(B.lx + Math.cos(ang) * (B.R + L), B.ly + Math.sin(ang) * (B.R + L));
      ctx.stroke();
    }
    // 锥形光束：两条边线 + 末端圆弧
    const a0 = B.aim - B.half, a1 = B.aim + B.half;
    ctx.strokeStyle = `rgba(156,194,255,${(0.72 * hk).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(B.lx, B.ly); ctx.lineTo(B.lx + Math.cos(a0) * B.RC, B.ly + Math.sin(a0) * B.RC);
    ctx.moveTo(B.lx, B.ly); ctx.lineTo(B.lx + Math.cos(a1) * B.RC, B.ly + Math.sin(a1) * B.RC);
    ctx.moveTo(B.lx + Math.cos(a0) * B.RC, B.ly + Math.sin(a0) * B.RC);
    ctx.arc(B.lx, B.ly, B.RC, a0, a1);
    ctx.stroke();
    // 距离环（虚线）
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = `rgba(156,194,255,${(0.4 * hk).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.arc(B.lx, B.ly, B.RC * 0.55, a0 + 0.04, a1 - 0.04); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 手电筒光标：尾盖 → 滚花握把（高光 / 暗边 / 防滑纹 / 指示灯）→ 开关 → 灯颈 → 喇叭灯头 + 压圈 → 冰蓝镜片
  function drawFlashlight(t) {
    const op = ptrOp(t);
    if (op <= 0.002) return;
    const q = pointerAt(t);
    const B = beamAt(t);
    const sc = (1 - 0.10 * pressDown(t)) * 1.12;
    const fl = flashK(t);
    const on = 0.30 + 0.70 * B.lk;                 // 亮灯程度（卡外暗、卡内亮）
    ctx.save();
    ctx.globalAlpha = op;
    ctx.translate(q.x, q.y);
    ctx.rotate(B.aim);
    ctx.scale(sc, sc);

    // 投影
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6; ctx.shadowOffsetX = -2; ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#EDF5FF';
    rr(ctx, -19, -4.6, 17.5, 9.2, 3.2); ctx.fill();
    ctx.restore();

    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = PAPER; ctx.lineWidth = 1.1;

    // 尾盖
    ctx.fillStyle = '#C9D8F2';
    rr(ctx, -21.4, -3.4, 3.4, 6.8, 1.5); ctx.fill(); ctx.stroke();
    // 筒身（握把）
    ctx.fillStyle = '#EDF5FF';
    rr(ctx, -19, -4.6, 17.5, 9.2, 3.2); ctx.fill(); ctx.stroke();
    // 高光 / 底部暗边
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-16.2, -2.9); ctx.lineTo(-3.4, -2.9); ctx.stroke();
    ctx.strokeStyle = 'rgba(52,84,136,0.42)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-16.2, 3.1); ctx.lineTo(-3.4, 3.1); ctx.stroke();
    // 防滑纹（握把细竖纹）
    ctx.strokeStyle = 'rgba(36,66,110,0.42)'; ctx.lineWidth = 0.8;
    for (let i = 0; i < 5; i++) {
      const xx = -14.4 + i * 2.0;
      ctx.beginPath(); ctx.moveTo(xx, -3.4); ctx.lineTo(xx, 3.4); ctx.stroke();
    }
    // 开关（顶部小钮）
    ctx.strokeStyle = PAPER; ctx.lineWidth = 1;
    ctx.fillStyle = '#B9CCEC';
    rr(ctx, -12.2, -6.6, 4.6, 2.4, 1.1); ctx.fill(); ctx.stroke();
    // 指示灯（亮灯时冰蓝）
    ctx.beginPath(); ctx.arc(-5.4, 0, 1.05, 0, TAU);
    ctx.fillStyle = (B.lk > 0.5 || fl > 0.05) ? '#9CC2FF' : 'rgba(110,140,200,0.55)';
    ctx.fill();
    // 灯颈
    ctx.fillStyle = '#DDE9FB';
    ctx.beginPath(); ctx.moveTo(-1.6, -4.0); ctx.lineTo(2.4, -5.2); ctx.lineTo(2.4, 5.2); ctx.lineTo(-1.6, 4.0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 灯头（喇叭口）
    ctx.fillStyle = '#EDF5FF';
    ctx.beginPath(); ctx.moveTo(2.4, -5.2); ctx.lineTo(9.6, -7.6); ctx.lineTo(9.6, 7.6); ctx.lineTo(2.4, 5.2); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(52,84,136,0.38)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(4.6, 5.9); ctx.lineTo(9.0, 7.3); ctx.stroke();
    // 压圈（前端金属带）
    ctx.strokeStyle = PAPER; ctx.lineWidth = 1.05;
    ctx.fillStyle = '#C9D8F2';
    rr(ctx, 9.4, -8.0, 3.0, 16.0, 1.8); ctx.fill(); ctx.stroke();
    // 镜片
    ctx.beginPath(); ctx.ellipse(12.4, 0, 1.7, 6.4, 0, 0, TAU);
    ctx.fillStyle = fl > 0.02 ? '#FFFFFF' : '#9CC2FF'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(12.4, 0, 0.8, 3.4, 0, 0, TAU);
    ctx.fillStyle = `rgba(255,255,255,${(0.5 + 0.5 * on).toFixed(3)})`; ctx.fill();

    // 镜片光晕
    const R = 16 + 6 * fl;
    const lg = ctx.createRadialGradient(13, 0, 0, 13, 0, R);
    lg.addColorStop(0, `rgba(200,226,255,${((0.28 + 0.42 * on) * (1 + fl)).toFixed(3)})`);
    lg.addColorStop(1, 'rgba(150,190,255,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(13, 0, R, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ════════════════════════════════════════════════════════════════
  //  情绪 HUD（参考 mood-hud）
  // ════════════════════════════════════════════════════════════════
  function strokeHalo(path, inkW, alpha, color = INK) {
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(7,7,7,0.9)'; ctx.lineWidth = inkW + 2.6; ctx.globalAlpha = alpha;
    ctx.stroke(path);
    ctx.strokeStyle = color; ctx.lineWidth = inkW; ctx.globalAlpha = alpha;
    ctx.stroke(path);
    ctx.restore();
  }

  function drawHud(t) {
    const op = ptrOp(t);
    if (op <= 0.002) return;
    const r = readAt(t);
    const d = clamp(r.score / 0.65);
    // 手电筒 / 亮点 读数
    const B = beamAt(t);
    const hk = B.hk;
    const fl = flashK(t);
    let litNow = 0, found = 0;
    for (let k = 0; k < SPOTS.length; k++) {
      if (beamCov(B, SPOTS[k].x, SPOTS[k].y) > 0.02) litNow++;
      if (spotMemAt(t, k) > 0.15) found++;
    }
    const recentShort = PRESSES.some(pr => pr.dur < HOLD_MIN && t >= pr.at && t < pr.at + 520);
    const word = hk > 0.05 ? 'HOLD' : (recentShort ? 'FOUND' : 'SEARCHING');
    const acc = hk > 0.05 ? '#ec8420' : (recentShort ? '#3DDBD9' : '#7b818c');
    const ms = smoothAt(t);
    const u = 35.75 - 4 * d;
    const fx = ms.x - u / 2, fy = ms.y - u / 2;

    ctx.save();
    ctx.globalAlpha = op;

    // 尘点 + 连向准星的细线（参考 hud-dust / hud-tie：离得越近越明显）
    const ties = new Path2D();
    let tieA = 0;
    for (const g of dust) {
      const f = (t - g.t) / g.life;
      if (f <= 0 || f >= 1) continue;
      const P = g.life / 1000 * (f - f * f / 2);
      const size = g.size * (1 - 0.4 * f);
      const x = g.x + g.vx * P - size / 2, y = g.y + g.vy * P - size / 2;
      ctx.globalAlpha = op * 0.78 * Math.pow(1 - f, 1.5);
      ctx.fillStyle = INK;
      ctx.fillRect(x, y, size, size);
      // 细线：从尘点指向准星，只画最近的一小段（越近越明显）
      const cx = x + size / 2, cy = y + size / 2;
      const dx = ms.x - cx, dy = ms.y - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const reach = dist - u * 0.62;
      const k0 = 1 - clamp((reach - 46) / 84);          // 46..130 px 内渐隐
      if (k0 > 0.03 && reach > 8) {
        const a0 = size * 0.75;
        ties.moveTo(cx + dx / dist * a0, cy + dy / dist * a0);
        ties.lineTo(cx + dx / dist * reach, cy + dy / dist * reach);
        tieA = Math.max(tieA, k0 * Math.pow(1 - f, 0.8));
      }
    }
    if (tieA > 0.01) {
      ctx.save();
      ctx.strokeStyle = INK; ctx.lineWidth = 1;
      ctx.globalAlpha = op * 0.38 * tieA;
      ctx.stroke(ties);
      ctx.restore();
      ctx.globalAlpha = op;
    }
    // 按压爆点
    for (const p of presses) {
      const age = t - p.at;
      if (age <= 0 || age >= 560) continue;
      for (const gr of p.grains) {
        const rr2 = (age - gr.delay) / (560 - gr.delay);
        if (rr2 <= 0 || rr2 >= 1) continue;
        const c = easeOutC(rr2);
        const dist = gr.from + (gr.to - gr.from) * c;
        const ang = gr.a + gr.bend * c;
        const size = gr.size * (1 - 0.6 * rr2);
        ctx.globalAlpha = op * Math.pow(1 - age / 560, 1.3);
        ctx.fillStyle = INK;
        ctx.fillRect(p.x + Math.cos(ang) * dist - size / 2, p.y + Math.sin(ang) * dist - size / 2, size, size);
      }
    }

    // 按压方标（7 px，按下瞬间放大回落，留 8 s）
    if (t < RESET_AT) {
      const sq = new Path2D();
      for (const p of presses) {
        const age = t - p.at;
        if (age < 0 || age > 8000) continue;
        const size = 7 + (age < 260 ? 7 * Math.pow(1 - age / 260, 3) : 0);
        sq.rect(Math.round(p.x - size / 2), Math.round(p.y - size / 2), size, size);
      }
      strokeHalo(sq, 1, 0.6 * op);
    }

    // 扫描框
    {
      const path = new Path2D(), dots = new Path2D();
      for (let b = 0; b < 2; b++) {
        const s = scanState(b, t);
        const sizeK = 1 - 0.2 * d;
        const w = s.w * sizeK, h = s.h * sizeK;
        const gap = s.gap * (1 - 0.35 * d);
        const dist = u / 2 + gap + Math.max(w, h) / 2;
        const a = s.a * Math.PI / 180;
        const cx = ms.x + Math.cos(a) * dist, cy = ms.y + Math.sin(a) * dist;
        (b === 0 ? path : dots).rect(Math.round(cx - w / 2) + 0.5, Math.round(cy - h / 2) + 0.5, Math.round(w), Math.round(h));
        if (b === 0) dots.rect(Math.round(cx - 0.75), Math.round(cy - 0.75), 1.5, 1.5);
      }
      strokeHalo(path, 1, 0.78 * op);
      ctx.save(); ctx.globalAlpha = 0.78 * op; ctx.fillStyle = INK; ctx.fill(dots); ctx.restore();
    }

    // 准星
    {
      const S = Math.min(6.5, u / 2);
      const x = fx, y = fy, e = u;
      const p = new Path2D();
      p.moveTo(x, y + S); p.lineTo(x, y); p.lineTo(x + S, y);
      p.moveTo(x + e - S, y); p.lineTo(x + e, y); p.lineTo(x + e, y + S);
      p.moveTo(x + e, y + e - S); p.lineTo(x + e, y + e); p.lineTo(x + e - S, y + e);
      p.moveTo(x + S, y + e); p.lineTo(x, y + e); p.lineTo(x, y + e - S);
      strokeHalo(p, 1, 0.5 * op);
    }

    // 标签内容（手电筒 · 找亮点）
    const q = pointerAt(t);
    const l1 = `${word}-${fmt2(found / 12)}`;
    const deg = Math.round((((B.aim * 180 / Math.PI) % 360) + 360) % 360);
    const l2 = `ANG ${String(deg).padStart(3, '0')}°  R ${Math.round(B.R)}`;
    const covPct = Math.min(99, Math.round(100 * (Math.PI * B.R * B.R + B.half * B.RC * B.RC) / (SCR.w * SCR.h)));
    const chunks = [
      ['LIT', `${String(litNow).padStart(2, '0')}/12`, litNow > 0],
      ['FND', `${String(found).padStart(2, '0')}/12`, found > 0],
      ['COV', `${String(covPct).padStart(2, '0')}%`, hk > 0.05],
    ];

    ctx.font = `500 11.25px ${MONO}`;
    const l1w = ctx.measureText(l1).width;
    const chipW = 5 + 6.25 + 5 + l1w + 5;
    ctx.font = `500 9px ${MONO}`;
    const l2w = ctx.measureText(l2).width;
    let valsW = 0;
    const valW = chunks.map((c, i) => {
      const w = ctx.measureText(c[0]).width + 3 + ctx.measureText(c[1]).width;
      valsW += w + (i ? 8 : 0);
      return w;
    });
    const labelW = Math.max(chipW, l2w, valsW);
    const LH = 11, PAD = 1;
    const labelH = 16.25 + (PAD + LH) * 2;

    const rightSpace = W0 - 8 - (ms.x + 16);
    const b = rightSpace >= labelW || (ms.x - 24) <= rightSpace + 20;
    const A = !(q.y > scr.y + SCR.h + 4);
    const T = b ? fx + u : fx;
    const U = A ? fy : fy + u;
    const Wl = T + (b ? 9 : -9), Fl = U + (A ? -9 : 9);
    {
      const p = new Path2D();
      p.moveTo(T, U); p.lineTo(Wl, Fl); p.lineTo(Wl + (b ? 5 : -5), Fl);
      strokeHalo(p, 1, 0.5 * op);
    }
    let lx = Wl + (b ? 7 : -7); if (!b) lx -= labelW;
    let ly = Fl + (A ? 5 : -5); if (A) ly -= labelH;

    // glitch
    let gx = 0, clip = 0;
    for (const a0 of alertStarts) {
      if (t >= a0 && t < a0 + 320) {
        const step = Math.floor((t - a0) / 64);
        gx = [-3, 2, -1, 3, 0][Math.min(4, step)];
        clip = step < 4 ? 1 : 0;
      }
    }

    // 白底情绪 chip
    ctx.save();
    ctx.globalAlpha = op;
    if (clip) { ctx.beginPath(); ctx.rect(lx - 4, ly - 2, chipW + 20, 9); ctx.clip(); }
    ctx.fillStyle = INK;
    ctx.fillRect(lx + gx, ly, chipW, 16.25);
    ctx.fillStyle = acc; ctx.fillRect(lx + 5 + gx, ly + 5, 6.25, 6.25);
    ctx.fillStyle = PAPER; ctx.font = `500 11.25px ${MONO}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(l1, lx + 16.25 + gx, ly + 8.4);
    ctx.restore();

    // X / Y
    let y2 = ly + 16.25 + PAD;
    ctx.globalAlpha = op * 0.55;
    ctx.fillStyle = INK; ctx.font = `500 9px ${MONO}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(l2, lx, y2 + LH / 2 + 0.5);

    // LIT / FND / COV
    y2 += PAD + LH;
    let vx = lx;
    for (let i = 0; i < chunks.length; i++) {
      const [k, v, hot] = chunks[i];
      ctx.globalAlpha = op * 0.45;
      ctx.fillText(k, vx, y2 + LH / 2 + 0.5);
      const aw = ctx.measureText(k).width;
      ctx.globalAlpha = op * (hot ? 1 : 0.6);
      ctx.fillText(v, vx + aw + 3, y2 + LH / 2 + 0.5);
      vx += valW[i] + 8;
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ════════════════════════════════════════════════════════════════
  function render(t) {
    const tm = ((t * 1000) % K + K) % K;
    ctx.setTransform(SC, 0, 0, SC, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.filter = 'none';

    ctx.fillStyle = C_STAGE; ctx.fillRect(0, 0, W0, H0);

    drawScreen(tm);
    drawFlashlight(tm);
    drawHud(tm);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.filter = 'none';
  }

  return { render };
}
