// ════════════════════════════════════════════════════════════════
//  触控条光束（40）· MacBook Touch Bar：一条横着的海洋
//  条带内容 2170×60（Touch Bar 原生分辨率 1085×30 pt @2x），内部 2× 超采样（4340×120）
//  · 海洋视窗（几乎整条）：点阵鳐鱼在条上游动 + 点阵水母（33 的粉水母）+ 气泡 / 浮游颗粒
//  · 交互：点哪里，鱼就游过去（轻点 7 次，跨度横跨整条；弹簧追踪 + 连续朝向，掉头会先竖起来转）
//  · 轻点处有涟漪扩散 + 目标准星；右端 TGT 读数 chip + 声呐小区
//  · 舞台构图（wide 1920×1080 默认）：深色背景 + 聚光 + 水下光柱 + 键盘盖板 + 触控条（bloom / 倒影）+ 标题
// ════════════════════════════════════════════════════════════════
import { TAU, clamp, lerp, ss, rng } from '../../core/math.js';
import { createRay, drawRay, CONFIG as RAY_CONFIG } from '../../core/elements/stingray.js';
// 26 的拍动幅度（0.92）—— 触控条上点阵更小，幅度大了会糊
const CONFIG = { ...RAY_CONFIG, amp: 0.92 };
import { ACTS as ACTS26, createState as createState26, buildTimeline as buildTimeline26 } from '../26-stingray-遥测鳐/timeline.js';
import { createScene as createScene26 } from '../26-stingray-遥测鳐/scene.js';
import { SCENE26_OPTS } from '../39-watch-beam-表盘光束/scene.js';
import { drawJelly } from '../33-jelly-bloom-水母浮游/jelly.js';

export const STRIP = { w: 2170, h: 60 };
const W = STRIP.w, H = STRIP.h, RES = 2;          // 逻辑 2170×60 → 内部 4340×120

// ── 分区（逻辑 px）
const RAYZ = { x0: 16, x1: 2000 };                // 海洋视窗（鳐鱼 / 水母 / 气泡）
const SONAR = { cx: 2086, cy: 30 };               // 右端声呐小区
const SEPS = [];                                  // 分区细竖线（去掉读数 chip 后不再分隔）

const C = {
  bg: '#020409',
  ink: '#f2f2f2', paper: '#0d0d0d', acc: '#74ACFF',
  ice: 'rgba(222,234,248,0.96)', tick: 'rgba(166,200,255,0.96)',
};
const MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';

const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (t, a, b) => ss(clamp01((t - a) / (b - a)));
const easeIO = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
function rrect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ════════════════════════════════════════════════════════════════
//  交互脚本：点哪里，鱼就游过来（跨度横跨整条）
//  x 范围 140–1640 → 中间 890 / 半跨 750；TGT 读数 = (目标 − 中间) / 半跨
// ════════════════════════════════════════════════════════════════
const FISH = { x0: 890, y0: 30, cx: 890, half: 750, xMin: 140, xMax: 1640 };
const TAPS = [
  { p: [1.65, 1.77], u: [1.77, 1.93], x: 1180, y: 27 },
  { p: [6.60, 6.72], u: [6.72, 6.88], x: 300,  y: 33 },
  { p: [11.80, 11.92], u: [11.92, 12.08], x: 1580, y: 26 },
  { p: [16.40, 16.52], u: [16.52, 16.68], x: 620,  y: 34 },
  { p: [19.40, 19.50], u: [19.50, 19.64], x: 1250, y: 29 },
];
const SCRIPT = {
  fadeIn: [0.4, 0.8],
  moveIn: [0.8, 1.5],
  moveOut: [20.2, 21.2],
  fadeOut: [21.2, 21.8],
};
const P0 = { x: 2108, y: 55 };                     // 手指进/出场点（条带右下方）

function targetAt(t) {
  let tg = { x: FISH.x0, y: FISH.y0 };
  for (const tp of TAPS) if (t >= tp.p[0]) tg = tp;
  return tg;
}

// 鱼的游向预演（240 Hz 查表，t 的纯函数）：
//   x 追目标点（临界阻尼弹簧 ω=2.1 → 横跨 1200px 约 2s，峰值约 900px/s）
//   y 慢一点（ω=1.5）；朝向是连续角，掉头时从竖直方向转过去（像真的转身，不瞬移翻转）
//   拍频随速度加快（3.3 → 8.7 rad/s）
const F_HZ = 240, F_LEN = ACTS26.结束 + 2.5, F_N = Math.round(F_LEN * F_HZ) + 1;
const FX = new Float64Array(F_N), FY = new Float64Array(F_N), FTH = new Float64Array(F_N),
  FSP = new Float64Array(F_N), FPH = new Float64Array(F_N), FVY = new Float64Array(F_N), FVT = new Float64Array(F_N);
{
  const dt = 1 / F_HZ, wx = 0.60, wy = 0.6, wt = 2.7;
  let x = FISH.x0, vx = 0, y = FISH.y0, vy = 0, th = 0, vth = 0, ph = 0, thT = 0;
  for (let i = 0; i < F_N; i++) {
    const t = i * dt, tg = targetAt(t);
    vx += (wx * wx * (tg.x - x) - 2 * wx * vx) * dt; x += vx * dt;
    vy += (wy * wy * (tg.y - y) - 2 * wy * vy) * dt; y += vy * dt;
    if (vx > 6) thT = 0; else if (vx < -6) thT = Math.PI;
    vth += (wt * wt * (thT - th) - 2 * wt * vth) * dt; th += vth * dt;
    const sp = Math.hypot(vx, vy);
    ph += (3.3 + 5.4 * Math.min(1, sp / 900)) * dt;
    FX[i] = x; FY[i] = y; FTH[i] = th; FSP[i] = sp; FVY[i] = vy; FPH[i] = ph; FVT[i] = vth;
  }
}
function fishAt(t) {
  const u = clamp(t / F_LEN) * (F_N - 1), i = Math.floor(u), f = u - i, j = Math.min(F_N - 1, i + 1);
  return {
    x: lerp(FX[i], FX[j], f), y: lerp(FY[i], FY[j], f), th: lerp(FTH[i], FTH[j], f),
    sp: lerp(FSP[i], FSP[j], f), vy: lerp(FVY[i], FVY[j], f), ph: lerp(FPH[i], FPH[j], f),
    vth: lerp(FVT[i], FVT[j], f),
  };
}

// 手指位置：轻点时按在落点上，两点之间抬起滑向下一个落点
function touchPosAt(t) {
  const S = SCRIPT;
  if (t < S.moveIn[0] || t > S.moveOut[1]) return { ...P0 };
  const first = TAPS[0], last = TAPS[TAPS.length - 1];
  if (t < S.moveIn[1]) {
    const f = easeIO((t - S.moveIn[0]) / (S.moveIn[1] - S.moveIn[0]));
    return { x: P0.x + (first.x - P0.x) * f, y: P0.y + ((first.y + 10) - P0.y) * f };
  }
  if (t > S.moveOut[0]) {
    const f = easeIO((t - S.moveOut[0]) / (S.moveOut[1] - S.moveOut[0]));
    return { x: last.x + (P0.x - last.x) * f, y: (last.y + 10) + (P0.y - (last.y + 10)) * f };
  }
  let prev = null, next = null;
  for (const tp of TAPS) {
    if (t >= tp.p[0] && t <= tp.u[1]) {
      const pr = smooth(t, tp.p[0], tp.p[1]) * (1 - smooth(t, tp.u[0], tp.u[1]));
      return { x: tp.x, y: tp.y + (1 - pr) * 10 };
    }
    if (t < tp.p[0]) { next = tp; break; }
    prev = tp;
  }
  if (prev && next) {
    const f = easeIO((t - prev.u[1]) / (next.p[0] - prev.u[1]));
    return { x: prev.x + (next.x - prev.x) * f, y: lerp(prev.y, next.y, f) + 10 + Math.sin(Math.PI * f) * 2 };
  }
  return { x: last.x, y: last.y + 10 };
}
const touchPressAt = t => TAPS.reduce((m, tp) =>
  Math.max(m, smooth(t, tp.p[0], tp.p[1]) * (1 - smooth(t, tp.u[0], tp.u[1]))), 0);
const touchOpAt = t => smooth(t, SCRIPT.fadeIn[0], SCRIPT.fadeIn[1]) * (1 - smooth(t, SCRIPT.fadeOut[0], SCRIPT.fadeOut[1]));

// ── 海洋元素数据（确定性随机，一次生成；全部 24s 整循环）
const S_BUB = (() => { const r = rng(411), o = []; for (let i = 0; i < 26; i++) o.push({ x: RAYZ.x0 + 26 + r() * (RAYZ.x1 - RAYZ.x0 - 52), y: r(), r: 0.8 + r() * 1.7, cyc: 2 + Math.floor(r() * 3), ph: r() * TAU }); return o; })();
const S_MOTE = (() => { const r = rng(412), o = []; for (let i = 0; i < 70; i++) o.push({ x: r(), y: r(), s: 0.45 + r() * 0.85, a: 0.10 + r() * 0.22, cyc: 1 + Math.floor(r() * 2) }); return o; })();
// 水母：沿用 33 的仿生游动（功率冲程 22% + 恢复 46% + 滑行 32%，冲程给推力、全程下沉 + 阻力）。
// 每只水母按自己的周期预演到稳态，取一个周期的上下起伏曲线 → 周期整除 24s，循环接缝连续
function jellyProf(period, bob) {
  const dt = 1 / 240, n = Math.round(period / dt);
  const ys = new Float32Array(n), dr = new Float32Array(n);
  const N0 = 6 * n;
  let y = 0, v = 0;
  for (let i = 0; i < N0 + n; i++) {
    const ph = (i % n) / n;
    if (ph < 0.22) v += 520 * Math.sin(Math.PI * ph / 0.22) * dt;   // 功率冲程：向上冲
    v -= 150 * dt;                                                  // 下沉
    v -= v * dt / 0.30;                                             // 阻力
    y += v * dt;
    if (i >= N0) { const k = i - N0; ys[k] = y; dr[k] = Math.abs(v); }
  }
  const drift = ys[n - 1] - ys[0];
  for (let k = 0; k < n; k++) ys[k] -= drift * k / (n - 1);         // 去漂移，首尾对齐
  let m = 0; for (let k = 0; k < n; k++) m += ys[k]; m /= n;
  let mn = 1e9, mx = -1e9, mv = 1e-6;
  for (let k = 0; k < n; k++) { ys[k] -= m; mn = Math.min(mn, ys[k]); mx = Math.max(mx, ys[k]); mv = Math.max(mv, dr[k]); }
  const sc = bob / Math.max(1e-6, (mx - mn) / 2);
  for (let k = 0; k < n; k++) { ys[k] *= sc; dr[k] = clamp01(dr[k] / mv); }
  dr[n - 1] = dr[0]; dr[0] = dr[n - 1];
  return { ys, dr, n };
}
const JELLIES = [
  { x: 470, y: 27, R: 12.5, period: 1.2, ph: 0.10, a: 0.92, dot: 1.55, sway: 26, swayCyc: 2, swayPh: 0.4, bob: 5.5, tentCyc: 9, phase0: 0.5 },
  { x: 1010, y: 32, R: 10.5, period: 1.0, ph: 0.55, a: 0.78, dot: 1.7, sway: 20, swayCyc: 3, swayPh: 2.1, bob: 4.5, tentCyc: 11, phase0: 2.0 },
  { x: 1440, y: 26, R: 11.5, period: 1.5, ph: 0.30, a: 0.85, dot: 1.6, sway: 30, swayCyc: 2, swayPh: 4.3, bob: 6.0, tentCyc: 8, phase0: 3.6 },
  { x: 180, y: 22, R: 9.5, period: 0.8, ph: 0.20, a: 0.72, dot: 1.8, sway: 16, swayCyc: 3, swayPh: 1.2, bob: 4.0, tentCyc: 12, phase0: 1.1 },
  { x: 760, y: 24, R: 11.0, period: 1.2, ph: 0.70, a: 0.82, dot: 1.65, sway: 22, swayCyc: 2, swayPh: 3.4, bob: 5.0, tentCyc: 10, phase0: 4.2 },
  { x: 1250, y: 33, R: 9.8, period: 0.75, ph: 0.45, a: 0.74, dot: 1.75, sway: 18, swayCyc: 4, swayPh: 5.0, bob: 3.6, tentCyc: 12, phase0: 2.6 },
  { x: 1750, y: 24, R: 12.0, period: 1.5, ph: 0.85, a: 0.86, dot: 1.6, sway: 24, swayCyc: 2, swayPh: 0.9, bob: 5.5, tentCyc: 8, phase0: 5.5 },
];
const J_PROF = JELLIES.map(j => jellyProf(j.period, j.bob));
const jellyC = ph => (ph < 0.22 ? ss(ph / 0.22) : ph < 0.68 ? 1 - ss(Math.min(1, (ph - 0.22) / 0.46 * 1.15)) : 0);
const WEEDS = (() => {
  const r = rng(420), out = [];
  const clusters = [[210, 5], [680, 4], [1090, 6], [1520, 4], [1870, 5]];
  for (const [cx0, n] of clusters) {
    for (let i = 0; i < n; i++) {
      out.push({
        x: cx0 + (i - (n - 1) / 2) * (5 + r() * 4) + (r() - 0.5) * 6,
        h: 22 + r() * 26,
        w: 1.7 + r() * 1.5,
        bend: (r() - 0.5) * 0.45,
        cyc: 2 + Math.floor(r() * 2),
        ph: r() * TAU,
        tone: r(),
      });
    }
  }
  return out;
})();
const O_RAYS = (() => { const r = rng(401), o = []; for (let i = 0; i < 7; i++) o.push({ x: 0.08 + i * 0.14 + (r() - 0.5) * 0.06, w0: 0.015 + r() * 0.02, w1: 0.09 + r() * 0.10, slant: (r() - 0.5) * 0.30, a: 0.05 + r() * 0.05, ph: r() * TAU, sp: 0.6 + r() * 0.5 }); return o; })();
const O_MOTE = (() => { const r = rng(402), o = []; for (let i = 0; i < 64; i++) o.push({ x: r(), y: r(), s: 0.8 + r() * 1.6, a: 0.10 + r() * 0.26, cyc: 1 + Math.floor(r() * 3) }); return o; })();
const O_BUB = (() => { const r = rng(403), o = []; for (let i = 0; i < 14; i++) o.push({ x: 0.03 + r() * 0.94, y: r(), r: 0.003 + r() * 0.006, cyc: 1 + Math.floor(r() * 2), ph: r() * TAU, a: 0.16 + r() * 0.22 }); return o; })();

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const CW = canvas.width, CH = canvas.height;
  const buf = document.createElement('canvas'); buf.width = W * RES; buf.height = H * RES;
  const g = buf.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';

  // ── 26 的时间线只用来拿点阵状态：enter（显影）/ dotSize / pulse / fade
  const S26 = createState26();
  const { tl: tl26 } = buildTimeline26(S26);
  const T = ACTS26.结束;

  // ── 26：只要姿态（poseOnly）—— 拍翅 / 尾巴 / 卷曲 / 呼吸用它原本的节拍，永远在动、不随速度改
  let info = null;
  const opts26 = { ...SCENE26_OPTS, steer: 0, poseOnly: true, onPose: i => { info = i; } };
  window.__MG_SCENE_OPTS = opts26;
  const tiny = document.createElement('canvas'); tiny.width = 16; tiny.height = 16;
  const sc26 = await createScene26(tiny, S26, {});
  delete window.__MG_SCENE_OPTS;

  // 触控条专用的疏松点阵（60px 高的条上，点距 3 世界单位，半调点才颗粒分明）
  const cfgStrip = { ...CONFIG, step: 2.35, size: [0.86, 1.52] };
  const rayMain = createRay(cfgStrip);

  // 鳐鱼的投影（等比，不压扁）：俯视略带一点侧角 —— X → 条带右、Z → 条带下、Y（拍翅抬升）→ 条带上的小位移
  // 超出 60px 条带的部分自然被裁掉（遮挡），鱼身比例始终是 26 原本的样子
  const RK = 1.72, RKY = 0.34, K_DOT = 0.98;

  // ════════════════════════════════════════════════════════════════
  //  海洋视窗：气泡 / 浮游颗粒 / 水母 / 轻点涟漪 + 目标准星 / 点阵鳐鱼
  // ════════════════════════════════════════════════════════════════
  function drawOcean(t, op) {
    g.save();
    g.beginPath(); g.rect(RAYZ.x0, 0, RAYZ.x1 - RAYZ.x0, H); g.clip();

    // 浮游颗粒 + 气泡（缓缓上浮）
    g.save();
    for (const m of S_MOTE) {
      const yy = ((m.y + (t / T) * m.cyc) % 1);
      g.globalAlpha = op * m.a;
      g.fillStyle = C.ice;
      g.beginPath(); g.arc(RAYZ.x0 + m.x * (RAYZ.x1 - RAYZ.x0), 4 + (1 - yy) * (H - 8), m.s, 0, TAU); g.fill();
    }
    for (const b of S_BUB) {
      const yy = ((b.y + (t / T) * b.cyc) % 1);
      const bx = b.x + Math.sin(t * 1.7 + b.ph) * 2.4, by = 3 + (1 - yy) * (H - 6);
      const a = 0.42 * (0.35 + 0.65 * Math.sin(Math.PI * yy));
      g.globalAlpha = op * a;
      g.strokeStyle = C.tick; g.lineWidth = 0.9;
      g.beginPath(); g.arc(bx, by, b.r, 0, TAU); g.stroke();
      g.globalAlpha = op * a * 1.3;
      g.fillStyle = C.ice;
      g.beginPath(); g.arc(bx - b.r * 0.32, by - b.r * 0.32, Math.max(0.35, b.r * 0.24), 0, TAU); g.fill();
    }
    g.restore();

    // 绿色水草（从条带下沿长出来，随水流缓慢摆；24s 整循环）
    g.save();
    for (const b of WEEDS) {
      const N = 10, pts = [];
      for (let i = 0; i <= N; i++) {
        const q = i / N;
        const sway = Math.sin(TAU * b.cyc * t / T + b.ph + q * 2.6) * (0.8 + 5.6 * q);
        pts.push([b.x + b.bend * b.h * q * q + sway, H + 2 - q * b.h]);
      }
      g.beginPath();
      g.moveTo(pts[0][0] - b.w * 0.5, pts[0][1]);
      for (let i = 1; i <= N; i++) { const w = b.w * (1 - 0.85 * i / N) * 0.5; g.lineTo(pts[i][0] - w, pts[i][1]); }
      for (let i = N - 1; i >= 0; i--) { const w = b.w * (1 - 0.85 * i / N) * 0.5; g.lineTo(pts[i][0] + w, pts[i][1]); }
      g.closePath();
      g.globalAlpha = op * (0.5 + 0.4 * b.tone);
      g.fillStyle = b.tone < 0.4 ? 'rgba(40,138,100,1)' : b.tone < 0.75 ? 'rgba(58,186,138,1)' : 'rgba(118,228,180,1)';
      g.fill();
    }
    g.restore();

    // 点阵水母（33 的粉水母）：功率冲程 → 恢复 → 滑行，触手被拖在身后
    for (let ji = 0; ji < JELLIES.length; ji++) {
      const j = JELLIES[ji], pr = J_PROF[ji];
      const cyc = (((t + j.ph * j.period) / j.period) % 1 + 1) % 1;
      const u = cyc * pr.n, k0 = Math.floor(u) % pr.n, k1 = (k0 + 1) % pr.n, kf = u - Math.floor(u);
      const yOff = lerp(pr.ys[k0], pr.ys[k1], kf);
      const drag = lerp(pr.dr[k0], pr.dr[k1], kf);
      const c = jellyC(cyc);
      const sway = TAU * j.swayCyc * t / T + j.swayPh;
      const jx = j.x + Math.sin(sway) * j.sway;
      const jy = j.y + yOff - c * 1.2;
      const tilt = Math.sin(sway + 1.2) * 0.13 - 0.055 * c;
      drawJelly(g, jx, jy, j.R, {
        c, phase: TAU * j.tentCyc * t / T + j.phase0, tilt, alpha: j.a * op, enter: 1,
        drag: 0.15 + 0.85 * drag, dot: j.dot,
      });
    }

    // 轻点涟漪 + 目标准星
    for (const tp of TAPS) {
      const d = t - tp.p[0];
      if (d > 0 && d < 1.25) {
        for (let k = 0; k < 2; k++) {
          const u = (d - k * 0.18) / 1.05;
          if (u <= 0 || u >= 1) continue;
          const rx = 10 + 190 * (1 - Math.pow(1 - u, 2.2));
          g.save();
          g.strokeStyle = C.acc;
          g.globalAlpha = op * 0.55 * (1 - u) * (1 - u);
          g.lineWidth = 1.4 - 0.6 * u;
          g.beginPath(); g.ellipse(tp.x, tp.y, rx, rx * 0.42, 0, 0, TAU); g.stroke();
          g.restore();
        }
      }
    }
    {
      const tg = targetAt(t), f = fishAt(t);
      const dist = Math.abs(tg.x - f.x);
      const hold = f >= 0 && t >= TAPS[0].p[0] ? clamp01(1 - dist / 90) : 1;
      const a = op * 0.55 * hold * (1 - smooth(t, SCRIPT.fadeOut[0], SCRIPT.fadeOut[1]));
      if (a > 0.01) {
        g.save();
        g.strokeStyle = C.ice; g.fillStyle = C.ice;
        g.globalAlpha = a; g.lineWidth = 1.2;
        g.beginPath(); g.arc(tg.x, tg.y, 7.5, 0, TAU); g.stroke();
        g.beginPath(); g.arc(tg.x, tg.y, 1.6, 0, TAU); g.fill();
        g.globalAlpha = a * 0.8;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          g.beginPath();
          g.moveTo(tg.x + dx * 11, tg.y + dy * 11); g.lineTo(tg.x + dx * 16, tg.y + dy * 16); g.stroke();
        }
        g.restore();
      }
    }

    // 点阵鳐鱼：反色滤镜 = 39 表盘里的同款蓝（再压一档对比 / 饱和，点更实）
    g.save();
    g.filter = 'invert(1) hue-rotate(180deg) saturate(1.85) contrast(1.35) brightness(1.2)';
    if (info) drawFish(rayMain, info.main.p, fishAt(t), t, 0, 1, 1);
    g.restore();

    // 视窗四角小括号 + 标签
    g.save();
    g.strokeStyle = C.tick; g.lineWidth = 1.2; g.globalAlpha = op * 0.34;
    const bl = 7, pad = 0;
    for (const [cx, sx] of [[RAYZ.x0 + pad, 1], [RAYZ.x1 - pad, -1]]) {
      for (const [cy, sy] of [[6, 1], [H - 6, -1]]) {
        g.beginPath();
        g.moveTo(cx + sx * bl, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * bl);
        g.stroke();
      }
    }
    g.restore();

    g.restore();

    // 左右两端渐隐到黑
    const gL = g.createLinearGradient(RAYZ.x0, 0, RAYZ.x0 + 34, 0);
    gL.addColorStop(0, C.bg); gL.addColorStop(1, 'rgba(4,7,13,0)');
    g.fillStyle = gL; g.fillRect(RAYZ.x0, 0, 34, H);
    const gR = g.createLinearGradient(RAYZ.x1 - 46, 0, RAYZ.x1, 0);
    gR.addColorStop(0, 'rgba(4,7,13,0)'); gR.addColorStop(1, C.bg);
    g.fillStyle = gR; g.fillRect(RAYZ.x1 - 46, 0, 46, H);
  }

  // 单条鳐鱼：身体动作（拍翅 / 尾巴 / 卷曲 / 呼吸）全用 26 原本的 pose（永远在动、与速度无关）；
  // 只把位置和朝向换成条带上的游向（往哪游、转身）；投影等比，绝不压扁
  function drawFish(ray, p26, s, t, dy, aMul, sc = 1) {
    const bob = Math.sin(t * 1.35 + 0.6) * 1.4;
    const surge = Math.sin((p26.phase ?? 0) - 0.9) * 2.4;     // 随拍翅的进退涌动（游动姿态前行）
    const sx = s.x + Math.sin(t * 0.9) * 1.4 + Math.cos(s.th) * surge;
    const sy = s.y + dy + bob + Math.sin(s.th) * surge;
    const pose = {
      ...p26,
      x: 0, z: 0, alt: 0,
      yaw: s.th,
      pitch: p26.pitch + clamp(Math.atan2(-s.vy, 560), -0.20, 0.20),
      roll: p26.roll + clamp(-s.vth * 0.18, -0.5, 0.5),
    };
    const k = RK * sc;
    const iso = (X, Y, Z) => [sx + X * k, sy + Z * k - Y * k * RKY, X + Z];
    drawRay(g, ray, pose, K_DOT * sc, S26, iso, aMul);
  }

  // ════════════════════════════════════════════════════════════════
  //  右端：声呐小区（扫描扇 + 跟着鱼朝向的回波点）
  // ════════════════════════════════════════════════════════════════
  function drawSonar(t, op) {
    const { cx, cy } = SONAR;
    const rd = 23;
    g.save();
    g.save();
    g.beginPath(); g.arc(cx, cy, rd + 3, 0, TAU); g.clip();
    g.strokeStyle = C.tick; g.lineWidth = 1.1;
    for (const [r, a] of [[rd, 0.30], [rd * 0.64, 0.20], [rd * 0.32, 0.14]]) {
      g.globalAlpha = op * a;
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
    }
    g.globalAlpha = op * 0.14;
    g.beginPath(); g.moveTo(cx - rd, cy); g.lineTo(cx + rd, cy); g.stroke();
    g.beginPath(); g.moveTo(cx, cy - rd); g.lineTo(cx, cy + rd); g.stroke();

    const swA = t * 0.9;
    g.strokeStyle = C.acc;
    for (let i = 0; i < 12; i++) {
      const a = swA - i * 0.07;
      g.globalAlpha = op * 0.34 * Math.pow(1 - i / 12, 1.6);
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rd, cy + Math.sin(a) * rd); g.stroke();
    }
    {
      const fa = fishAt(t).th;
      g.globalAlpha = op * 0.9; g.fillStyle = C.acc;
      g.beginPath(); g.arc(cx + Math.cos(fa) * rd * 0.64, cy + Math.sin(fa) * rd * 0.64, 1.9, 0, TAU); g.fill();
    }
    g.restore();

    g.globalAlpha = op * 0.28; g.strokeStyle = C.tick; g.lineWidth = 1.1;
    g.beginPath(); g.arc(cx, cy, rd + 3, 0, TAU); g.stroke();
    g.restore();
  }

  // ════════════════════════════════════════════════════════════════
  //  手指触点：直接点在条上（光标 + 接触光斑 + 落指回声环）
  // ════════════════════════════════════════════════════════════════
  function drawTouch(t, op) {
    const to = touchOpAt(t);
    if (to < 0.002) return;
    const press = touchPressAt(t);
    const q = touchPosAt(t);
    const rad = 8 - 2 * press;
    g.save();
    const gl = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, 30);
    gl.addColorStop(0, `rgba(150,196,255,${((0.26 + 0.22 * press) * to).toFixed(3)})`);
    gl.addColorStop(1, 'rgba(150,196,255,0)');
    g.fillStyle = gl;
    g.beginPath(); g.ellipse(q.x, q.y, 30, 18, 0, 0, TAU); g.fill();

    g.globalAlpha = op * to;
    g.fillStyle = `rgba(255,255,255,${(0.09 + 0.05 * press).toFixed(3)})`;
    g.beginPath(); g.arc(q.x, q.y, rad * 2.0, 0, TAU); g.fill();
    g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 5; g.shadowOffsetY = 1.5;
    g.fillStyle = `rgba(255,255,255,${(0.26 + 0.16 * press).toFixed(3)})`;
    g.beginPath(); g.arc(q.x, q.y, rad, 0, TAU); g.fill();
    g.shadowColor = 'transparent';
    g.strokeStyle = `rgba(255,255,255,${(0.58 + 0.24 * press).toFixed(3)})`;
    g.lineWidth = 1.3;
    g.beginPath(); g.arc(q.x, q.y, rad, 0, TAU); g.stroke();
    g.restore();
    for (const tp of TAPS) {
      const d = t - tp.p[0];
      if (d > 0 && d < 0.5) {
        const u = d / 0.5;
        g.save();
        g.strokeStyle = `rgba(190,220,255,${(0.55 * (1 - u) * (1 - u) * op * to).toFixed(3)})`;
        g.lineWidth = 1.5;
        g.beginPath(); g.arc(tp.x, tp.y, 7 + 13 * u, 0, TAU); g.stroke();
        g.restore();
      }
    }
  }

  // ════════════════════════════════════════════════════════════════
  //  背景：OLED 黑 + 玻璃上下沿高光 + 分区细竖线
  // ════════════════════════════════════════════════════════════════
  function drawBg() {
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    const sh = g.createLinearGradient(0, 0, W, 0);
    sh.addColorStop(0, 'rgba(90,130,210,0.00)');
    sh.addColorStop(0.32, 'rgba(90,130,210,0.055)');
    sh.addColorStop(0.68, 'rgba(90,130,210,0.045)');
    sh.addColorStop(1, 'rgba(90,130,210,0.00)');
    g.fillStyle = sh; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(170,205,255,0.10)'; g.fillRect(0, 0, W, 1);
    g.fillStyle = 'rgba(170,205,255,0.06)'; g.fillRect(0, H - 1, W, 1);
    for (const x of SEPS) {
      g.fillStyle = 'rgba(160,200,255,0.11)';
      g.fillRect(x - 0.5, 12, 1, H - 24);
      g.fillStyle = 'rgba(160,200,255,0.22)';
      g.fillRect(x - 0.5, 12, 1, 4); g.fillRect(x - 0.5, H - 16, 1, 4);
    }
  }

  // ════════════════════════════════════════════════════════════════
  //  发布会舞台构图（wide 1920×1080 默认；xhs / stage 等同比例适配）
  // ════════════════════════════════════════════════════════════════
  let grainC = null;
  function drawGrain(c, Wc, Hc) {
    if (!grainC || grainC.width !== Wc || grainC.height !== Hc) {
      grainC = document.createElement('canvas'); grainC.width = Wc; grainC.height = Hc;
      const gc = grainC.getContext('2d');
      const id = gc.createImageData(Wc, Hc);
      const r = rng(40);
      for (let i = 0; i < Wc * Hc; i++) {
        const v = r();
        if (v < 0.05) {
          const a = 10 + r() * 22;
          id.data[i * 4] = 205; id.data[i * 4 + 1] = 222; id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = a;
        }
      }
      gc.putImageData(id, 0, 0);
    }
    c.drawImage(grainC, 0, 0);
  }

  let reflC = null;
  function composeStage(c, Wc, Hc, t) {
    const s = Wc / 1920;
    const loop = TAU * t / T;
    const portrait = Hc > Wc * 1.15;
    const cx = Wc / 2;

    // ── 版式（不放标题：触控条就是主角）
    const deckTop = portrait ? Hc * 0.24 : Hc * 0.235;
    const deckX0 = Wc * 0.10, deckX1 = Wc * 0.90, deckR = Wc * 0.026;
    const pad = Wc * 0.022;
    const stripX = deckX0 + pad, stripW = (deckX1 - deckX0) - 2 * pad;
    const stripH = stripW / (STRIP.w / STRIP.h);
    const stripTop = deckTop + Wc * 0.028;
    const stripBot = stripTop + stripH;

    // ── 纯灰背景
    c.fillStyle = '#7B7D82'; c.fillRect(0, 0, Wc, Hc);


    // ── 键盘盖板（平涂银色，无打光无投影）
    const dg = c.createLinearGradient(0, deckTop, 0, deckTop + (Hc - deckTop) * 0.72);
    dg.addColorStop(0, '#D3D6DB'); dg.addColorStop(0.30, '#B5B9BF'); dg.addColorStop(1, '#7E8288');
    c.fillStyle = dg;
    rrect(c, deckX0, deckTop, deckX1 - deckX0, Hc - deckTop + deckR, deckR);
    c.fill();

    // ── 键帽（平涂深色，别无反光）
    const ROWS = [
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
      ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']'],
      ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", '↩'],
      ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', '', ''],
    ];
    const kGap = stripH * 0.40, kH = stripH * 1.95;
    const kW = (stripW - 11 * kGap) / 12;
    const kR = Math.min(14 * s, kH * 0.24);
    const kTop0 = stripBot + kGap * 1.55;
    const kFont = Math.max(9, kH * 0.26);
    c.fillStyle = 'rgba(86,90,96,0.55)';
    rrect(c, stripX - kGap * 0.85, kTop0 - kGap * 0.85, stripW + kGap * 1.7, 4 * (kH + kGap) + kGap * 0.7, kR * 1.6);
    c.fill();
    for (let r = 0; r < ROWS.length; r++) {
      const ky = kTop0 + r * (kH + kGap);
      if (ky > Hc) break;
      const ra = 1 - r * 0.14;
      for (let i = 0; i < ROWS[r].length; i++) {
        if (!ROWS[r][i]) continue;
        const kx = stripX + i * (kW + kGap);
        c.fillStyle = `rgba(33,36,41,${(0.97 * ra).toFixed(3)})`;
        rrect(c, kx, ky, kW, kH, kR); c.fill();
        c.font = `500 ${kFont}px ${MONO}`;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = `rgba(226,232,242,${(0.46 * ra).toFixed(3)})`;
        c.fillText(ROWS[r][i], kx + kW / 2, ky + kH * 0.52);
      }
    }

    // 盖板向下隐入背景
    const fadeY0 = deckTop + (Hc - deckTop) * 0.50;
    const bf = c.createLinearGradient(0, fadeY0, 0, Hc * 0.995);
    bf.addColorStop(0, 'rgba(123,125,130,0)');
    bf.addColorStop(1, 'rgba(123,125,130,1)');
    c.fillStyle = bf; c.fillRect(0, fadeY0, Wc, Hc - fadeY0);

    // ── 触控条：凹槽 + 本体（不打光、不投影、不倒影）
    c.save();
    c.fillStyle = '#000';
    rrect(c, stripX - 5 * s, stripTop - 5 * s, stripW + 10 * s, stripH + 10 * s, stripH * 0.36);
    c.fill();
    c.restore();

    c.save();
    rrect(c, stripX, stripTop, stripW, stripH, stripH * 0.24); c.clip();
    c.drawImage(buf, stripX, stripTop, stripW, stripH);
    c.restore();

    // ── 颗粒
    drawGrain(c, Wc, Hc);
  }

  function drawStrip(tt) {
    tl26.seek(tt, false);
    sc26.render(tt);
    g.setTransform(RES, 0, 0, RES, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    drawBg();

    // 整条内容的出场/收束：淡入 0.15–0.95s，跟随 26 的收尾淡出（21.8–24s）
    const op = smooth(tt, 0.15, 0.95) * (S26.fade ?? 1);
    if (op > 0.002) {
      drawOcean(tt, op);
      const dark = 1 - op;
      if (dark > 0.002) {
        g.save(); g.beginPath(); g.rect(RAYZ.x0, 0, RAYZ.x1 - RAYZ.x0, H); g.clip();
        g.fillStyle = C.bg; g.globalAlpha = dark; g.fillRect(RAYZ.x0, 0, RAYZ.x1 - RAYZ.x0, H);
        g.restore();
      }
      drawSonar(tt, op);
      drawTouch(tt, op);
    }
  }

  function render(t) {
    const tt = Math.min(((t % T) + T) % T, T - 1e-4);
    drawStrip(tt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (CW === STRIP.w && CH === STRIP.h) { ctx.drawImage(buf, 0, 0, W, H); return; }
    composeStage(ctx, CW, CH, tt);
  }

  return { render };
}
