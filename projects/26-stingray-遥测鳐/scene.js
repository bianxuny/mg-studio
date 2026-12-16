// ════════════════════════════════════════════════════════════════
//  画面层：只负责「画什么」，render(t) 只依赖 t 和 S → 可逐帧精确导出
//  规则：不用 Math.random / Date.now（用 rng(seed)）；每次绘制前重置 globalAlpha
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, rgba } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { createRay, placeRay, drawRay, halfSpan, CONFIG } from './ray.js';

export { CONFIG };

// 字形：页面上加载了 IBM Plex Mono；没加载上就退回等宽
const HUD = '#33383E';
const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: 0.70 });
  const k = u;                      // 世界单位 → 屏幕像素（等距投影自带 1:1 缩放）

  const ray = createRay(CONFIG);
  const r = rng(91);

  // ── 相位查表：拍动频率会变（刺击时加快），用积分保证任意 t 都能直接求值
  const DUR = ACTS.结束;
  const hzAt = t => CONFIG.hz * (1 + 0.62 * ss(clamp((t - 7.05) / 0.5)) * (1 - ss(clamp((t - 8.55) / 0.95))));
  const NPH = Math.ceil(DUR * 480);
  const PH = new Float64Array(NPH + 1);
  for (let i = 1; i <= NPH; i++) PH[i] = PH[i - 1] + hzAt((i - 0.5) * DUR / NPH) * TAU * (DUR / NPH);
  const phaseAt = t => {
    const x = clamp(t / DUR) * NPH, i = Math.floor(x), f = x - i;
    return lerp(PH[i], PH[Math.min(NPH, i + 1)], f);
  };

  // 遥测追踪点：贴在机身几个位置（参考图里的方框）
  const probes = [
    { t: 0.10, zeta: 0.00, dly: 0.00 },
    { t: 0.32, zeta: -0.82, dly: 0.09 },
    { t: 0.32, zeta: 0.82, dly: 0.17 },
    { t: 0.62, zeta: -0.46, dly: 0.25 },
    { t: 0.88, zeta: 0.10, dly: 0.33 },
  ];

  // 进场 → 透视下的圆形巡游：世界坐标里走一个正圆，投到等距视角就是那个椭圆
  const OMEGA = 0.50;          // 角速度 rad/s
  const RAD = 30;              // 圆半径（世界单位）

  function pose(t) {
    const th = t * OMEGA + 2.05;
    const e = ss(clamp((t + 0.15) / 2.8));         // 进场：从外圈螺旋收进来
    const rad = lerp(RAD * 2.05, RAD, e);
    const yaw = th + Math.PI / 2;                  // 鼻尖沿圆的切线
    const dash = S.dash ?? 0;

    return {
      x: Math.cos(th) * rad + Math.cos(yaw) * dash * 14 + Math.sin(t * 0.53) * 1.2,
      z: Math.sin(th) * rad + Math.sin(yaw) * dash * 14 + Math.sin(t * 0.71 + 1.1) * 1.2,
      alt: 33 + Math.sin(t * 0.58 + 0.8) * 1.6 + Math.sin(t * 1.24) * 0.4,
      yaw: yaw + Math.sin(t * 0.61 + 0.4) * 0.05,
      pitch: 0.02 + Math.sin(t * 0.61 + 0.6) * 0.026,
      roll: -0.13 - dash * 0.03 + Math.sin(t * 0.47) * 0.03,
      amp: S.amp,
      curl: S.curl ?? 0,
      curlSide: -1,
      phase: phaseAt(t),
      breathe: 1 + Math.sin(t * 0.72 + 0.5) * 0.008,
    };
  }

  const probeWorld = (pr, p) => {
    const hw = ray.span * Math.max(0.02, 0.34 * Math.sin(Math.PI * clamp(pr.t)));
    return placeRay(ray, p, { t: pr.t, zeta: pr.zeta, z: pr.zeta * hw, d: pr.t * ray.L }, k, iso);
  };

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    const z = S.zoom;
    ctx.translate(W / 2, H * 0.56); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.56);

    const p = pose(t);

    drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });

    // HUD 地面层：环、刻度、扫描扇形
    const hub = { x: 0, z: 0 };
    drawRing(ctx, hub, t, S);

    drawRay(ctx, ray, p, k, S, iso);

    // HUD 机载层：追踪框、引线、速度矢量、读数
    drawProbes(ctx, p, t, S);
    drawVector(ctx, p, S);
    drawLabels(ctx, p, t, S);

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }

  // ── 地面：同心环 + 刻度 + 雷达扫描
  function drawRing(ctx, hub, t, S) {
    const a0 = ss(clamp(S.enter * 1.4));
    if (a0 <= 0.001) return;
    const path = (rad) => {
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const th = (i / 96) * TAU;
        const [x, y] = iso(hub.x + Math.cos(th) * rad, 0, hub.z + Math.sin(th) * rad);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    };

    ctx.save();
    ctx.lineWidth = Math.max(0.6, 0.14 * u);
    ctx.strokeStyle = HUD;

    // 外环
    ctx.globalAlpha = 0.46 * a0; path(36); ctx.stroke();
    // 内环
    ctx.globalAlpha = 0.28 * a0; path(21); ctx.stroke();
    // 虚线内圈
    ctx.globalAlpha = 0.34 * a0;
    ctx.setLineDash([2.2 * u, 4.4 * u]);
    path(28); ctx.stroke();
    ctx.setLineDash([]);

    // 刻度
    ctx.globalAlpha = 0.52 * a0;
    for (let i = 0; i < 36; i++) {
      const th = (i / 36) * TAU, long = i % 3 === 0;
      const r0 = 36, r1 = 36 - (long ? 3.4 : 1.9) * (i % 2 ? 0.6 : 1);
      const [x0, y0] = iso(hub.x + Math.cos(th) * r0, 0, hub.z + Math.sin(th) * r0);
      const [x1, y1] = iso(hub.x + Math.cos(th) * r1, 0, hub.z + Math.sin(th) * r1);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    // 扫描扇形：拖尾 + 前沿
    const sweep = t * 0.9;
    const trail = 16;
    for (let i = 0; i < trail; i++) {
      const th = sweep - i * 0.022;
      ctx.globalAlpha = 0.40 * a0 * Math.pow(1 - i / trail, 2);
      ctx.lineWidth = Math.max(0.5, 0.16 * u);
      const [x0, y0] = iso(hub.x, 0, hub.z);
      const [x1, y1] = iso(hub.x + Math.cos(th) * 36, 0, hub.z + Math.sin(th) * 36);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 追踪框 + 引线汇到 TARGET
  function drawProbes(ctx, p, t, S) {
    if (S.track <= 0.001) return;

    // 目标点落在机身正前方、地面上
    const [tx, ty] = iso(0, 0, 0);
    const tk = ss(clamp((S.track - 0.12) / 0.5));

    ctx.save();
    ctx.lineWidth = Math.max(0.5, 0.13 * u);
    ctx.strokeStyle = HUD;

    // TARGET 框
    if (tk > 0) {
      const s = 9 * u, arm = s * 0.55;
      ctx.globalAlpha = 0.90 * tk;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const px = tx + dx * s, py = ty + dy * s;
        ctx.beginPath();
        ctx.moveTo(px - dx * arm, py); ctx.lineTo(px, py); ctx.lineTo(px, py - dy * arm);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.55 * tk;
      ctx.beginPath();
      ctx.moveTo(tx - s * 0.34, ty); ctx.lineTo(tx + s * 0.34, ty);
      ctx.moveTo(tx, ty - s * 0.34); ctx.lineTo(tx, ty + s * 0.34);
      ctx.stroke();
    }

    // 机身追踪点
    for (let i = 0; i < probes.length; i++) {
      const pr = probes[i];
      const kk = ss(clamp((S.track - pr.dly) / 0.42));
      if (kk <= 0) continue;
      const [sx, sy] = probeWorld(pr, p);
      const g = 8.5 * u * (0.8 + 0.2 * kk);
      const arm = 3 * u * kk;

      ctx.globalAlpha = 0.26 * kk;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(lerp(sx, tx, 0.84), lerp(sy, ty, 0.84));
      ctx.stroke();

      ctx.globalAlpha = 0.78 * kk;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const px = sx + dx * g, py = sy + dy * g;
        ctx.beginPath();
        ctx.moveTo(px - dx * arm, py); ctx.lineTo(px, py); ctx.lineTo(px, py - dy * arm);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 速度矢量：从机身中心拉一条带箭头的细线
  function drawVector(ctx, p, S) {
    if (S.track <= 0.001) return;
    const kk = ss(clamp((S.track - 0.3) / 0.5));
    const [x0, y0] = iso(p.x, p.alt, p.z);
    const len = 26 + 12 * S.dash;
    const [x1, y1] = iso(p.x + Math.cos(p.yaw) * len, p.alt, p.z + Math.sin(p.yaw) * len);
    const th = Math.atan2((y1 - y0) / 0.5, x1 - x0);
    ctx.save();
    ctx.globalAlpha = 0.72 * kk;
    ctx.strokeStyle = HUD;
    ctx.lineWidth = Math.max(0.5, 0.13 * u);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    // 箭头
    const ah = 6 * u;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - Math.cos(th + sgn * 0.5) * ah, y1 - Math.sin(th + sgn * 0.5) * ah * 0.5);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 读数：极小的等宽字，只在锁定之后出现
  function drawLabels(ctx, p, t, S) {
    if (S.track <= 0.001) return;
    const kk = ss(clamp((S.track - 0.1) / 0.55));
    const [sx, sy] = iso(p.x, p.alt, p.z);
    const fs = Math.max(10, 1.75 * u);
    ctx.save();
    ctx.fillStyle = HUD;
    ctx.font = MONO(fs);
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.88 * kk;
    ctx.fillText('RAJ-26', sx + 20 * u, sy - 26 * u);
    ctx.fillText(`X ${Math.round(sx * 10)}  Y ${Math.round(sy * 10)}`, sx + 20 * u, sy - 26 * u + fs * 1.5);

    ctx.globalAlpha = 0.72 * kk;
    ctx.fillText('TRACKING 05', 34 * u, H - 40 * u);
    ctx.fillText(`λ ${(CONFIG.k / TAU * 2).toFixed(2)}L   f ${hzAt(t).toFixed(2)}Hz`, 34 * u, H - 40 * u + fs * 1.6);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return { render };
}
