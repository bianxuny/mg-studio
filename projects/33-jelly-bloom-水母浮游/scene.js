// ════════════════════════════════════════════════════════════════
//  画面层：只负责「画什么」，render(t) 只依赖 t 和 S → 可逐帧精确导出
//  规则：不用 Math.random / Date.now（用 rng(seed)）；每次绘制前重置 globalAlpha
//
//  游动模型（仿生，见 README「游动调研」）：
//    · 水母沿自己的伞盖轴线前进：伞顶朝前、触手拖在身后（整体随航向倾斜）
//    · 划水冲程：伞盖环肌快速收缩（约 0.22 周期）→ 沿轴获得推力，伞体前冲
//    · 回弹冲程：中胶层弹性缓慢张开（约 0.46 周期），无推力；阻力让速度衰减
//    · 重力/浮力差：全程有轻微下沉加速度 → 回弹/滑行时身体会微微「退回」一点
//    · 航向缓慢摆动（±8–12°），轨迹有轻微弧度
//    · 触手与口腕被动拖在身后：快时绷直，慢时散开轻摆（摆动相位始终在走）
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawJelly } from './jelly.js';

export const CONFIG = {
  // 九只水母：大小、透明度、起点 / 终点（画面比例）、航向（度，-90 = 正上，0 = 正右）
  // period = 一次划水的周期（秒）；t0 = 第一次划水开始的时刻
  family: [
    { R: 58, a: 1.00, x0: 0.18, y0: 0.52, x1: 0.40, y1: 0.26, heading: -55, steer: 9, steerT: 3.6, t0: 1.50, period: 1.15, phase0: 0.0 },
    { R: 44, a: 0.92, x0: 0.62, y0: 0.46, x1: 0.78, y1: 0.22, heading: -70, steer: 8, steerT: 3.1, t0: 1.90, period: 1.00, phase0: 1.3 },
    { R: 40, a: 0.90, x0: 0.44, y0: 0.66, x1: 0.62, y1: 0.50, heading: -40, steer: 11, steerT: 3.4, t0: 2.30, period: 1.25, phase0: 2.4 },
    { R: 36, a: 0.86, x0: 0.78, y0: 0.62, x1: 0.88, y1: 0.42, heading: -65, steer: 9, steerT: 2.9, t0: 1.60, period: 0.95, phase0: 0.7 },
    { R: 34, a: 0.84, x0: 0.30, y0: 0.30, x1: 0.44, y1: 0.14, heading: -78, steer: 7, steerT: 3.8, t0: 2.00, period: 1.05, phase0: 3.3 },
    { R: 30, a: 0.80, x0: 0.08, y0: 0.40, x1: 0.20, y1: 0.22, heading: -48, steer: 10, steerT: 3.2, t0: 2.50, period: 1.20, phase0: 4.1 },
    { R: 28, a: 0.78, x0: 0.56, y0: 0.30, x1: 0.68, y1: 0.12, heading: -60, steer: 9, steerT: 2.7, t0: 1.70, period: 0.90, phase0: 1.9 },
    { R: 32, a: 0.82, x0: 0.86, y0: 0.30, x1: 0.94, y1: 0.14, heading: -72, steer: 8, steerT: 3.0, t0: 2.10, period: 1.10, phase0: 5.0 },
    { R: 26, a: 0.74, x0: 0.34, y0: 0.74, x1: 0.48, y1: 0.62, heading: -35, steer: 12, steerT: 3.5, t0: 2.70, period: 1.30, phase0: 2.8 },
  ],
  gridOrigin: 0.82,
  dt: 1 / 240,
  // 冲程占比：功率冲程 22%，恢复冲程 46%，剩下 32% 滑行
  power: 0.22,
  recover: 0.46,
  dragTau: 0.30,    // 速度衰减时间常数（秒）
  thrustA: 560,     // 功率冲程峰值加速度（px/s²，按 1080 宽）
  sink: 55,         // 下沉加速度（px/s²，按 1080 宽）—— 让步态有「退回」的节奏
};

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: CONFIG.gridOrigin });

  const DUR = ACTS.结束;
  const N = Math.ceil(DUR / CONFIG.dt) + 2;
  const sim = CONFIG.family.map(makePath);

  function makePath(f) {
    const xs = new Float32Array(N), ys = new Float32Array(N), tilts = new Float32Array(N);
    const cs = new Float32Array(N), sp = new Float32Array(N);
    let px = 0, py = 0, vx = 0, vy = 0;
    let maxSp = 1;

    for (let i = 0; i < N; i++) {
      const t = i * CONFIG.dt;

      // 航向：缓慢左右摆动一点（弧度）+ 相位
      const phi = (f.heading + f.steer * Math.sin(TAU * t / f.steerT + f.phase0)) * DEG;
      const dirx = Math.cos(phi), diry = Math.sin(phi);

      // 本次周期的冲程相位
      const uu = (t - f.t0) / f.period;
      const ph = uu - Math.floor(uu);

      // 收缩量 c：功率冲程快速收缩，恢复冲程缓慢弹性张开
      let c;
      if (ph < CONFIG.power) c = ss(clamp(ph / CONFIG.power));
      else if (ph < CONFIG.power + CONFIG.recover) c = 1 - ss(clamp((ph - CONFIG.power) / CONFIG.recover * 1.15));
      else c = 0;

      // 推力：只在功率冲程
      if (ph < CONFIG.power) {
        const x = ph / CONFIG.power;
        const a = CONFIG.thrustA * Math.sin(Math.PI * x);
        vx += dirx * a * CONFIG.dt;
        vy += diry * a * CONFIG.dt;
      }

      // 下沉（重力略大于浮力）→ 回弹期会微微往下坠
      vy += CONFIG.sink * CONFIG.dt;

      // 阻力
      const k = CONFIG.dt / CONFIG.dragTau;
      vx -= vx * k; vy -= vy * k;
      px += vx * CONFIG.dt; py += vy * CONFIG.dt;

      const speed = Math.hypot(vx, vy);
      if (speed > maxSp) maxSp = speed;
      xs[i] = px; ys[i] = py; cs[i] = c; sp[i] = speed;
      // 伞顶指向航向：整体旋转 θ = φ + π/2
      tilts[i] = phi + Math.PI / 2;
    }

    // 把模拟轨迹做相似变换：贴合到 起点→终点，保留冲程的形状
    const tgtDx = W * (f.x1 - f.x0), tgtDy = H * (f.y1 - f.y0);
    const rSim = Math.hypot(px, py) || 1, rTgt = Math.hypot(tgtDx, tgtDy);
    const sc = rTgt / rSim;
    const ang = Math.atan2(tgtDy, tgtDx) - Math.atan2(py, px);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const sx0 = W * f.x0, sy0 = H * f.y0;
    const drags = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const xr = xs[i] * ca - ys[i] * sa;
      const yr = xs[i] * sa + ys[i] * ca;
      xs[i] = sx0 + xr * sc;
      ys[i] = sy0 + yr * sc;
      tilts[i] += ang;
      drags[i] = clamp(sp[i] / maxSp);
    }
    return { xs, ys, tilts, cs, drags, f };
  }

  function sample(p, t) {
    const x = clamp(t / CONFIG.dt, 0, N - 1.001);
    const i = Math.floor(x), k = x - i;
    return {
      x: lerp(p.xs[i], p.xs[i + 1], k),
      y: lerp(p.ys[i], p.ys[i + 1], k),
      tilt: lerp(p.tilts[i], p.tilts[i + 1], k),
      c: lerp(p.cs[i], p.cs[i + 1], k),
      drag: lerp(p.drags[i], p.drags[i + 1], k),
    };
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    const z = S.zoom;
    ctx.translate(W / 2, H * 0.54); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.54);

    drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });

    // 远 → 近：小的先画
    const order = sim.map((p, i) => i).sort((a, b) => sim[a].f.R - sim[b].f.R);
    for (const fi of order) {
      const p = sim[fi], f = p.f;
      const q = sample(p, t);

      // 划水时伞顶再往前探一点（很小，只为生命感）
      const strokePitch = -0.055 * q.c;

      // 显影按顺序错开：小只的晚一点出现
      const dl = (fi % 4) * 0.10;
      const enter = clamp((S.enter - dl) / (1 - dl));

      drawJelly(ctx, q.x, q.y, f.R, {
        c: q.c,
        phase: t * 2.4 + f.phase0,
        tilt: q.tilt + strokePitch,
        alpha: f.a,
        enter,
        drag: q.drag,
      });
    }

    // 片尾整体淡出到白底
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1 - clamp(S.fade ?? 1);
    ctx.fillStyle = P.white;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  return { render };
}
