// ════════════════════════════════════════════════════════════════
//  深潜小卡 · 视窗内容：只有一条点阵鳐鱼和它的深度 / 速度读数
//
//  与 28 深海巡游共用同一套时间曲线（16 s 一轮，深度 0 → 1200 m，
//  整轮整数次拍动），这样左侧日志勾选的时刻和视窗读到什么深度对得上。
//  这里不再画 28 的 HUD / 雷达环 / 网格 / 海雪 —— 视窗只负责「鱼」。
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { clamp, lerp, ss, TAU } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { createRay, drawRay, CONFIG } from './ray.js';
import { createSkeleton, drawBones } from './bones.js';

export async function createScene(canvas, S, opts = {}) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const T = ACTS.结束;                  // 16s
  const DEPTH = 1200;                   // 每轮下潜 1200 m
  const FLAPS = 16;                     // 每轮拍动次数（整数 → 循环无缝）

  // 镜头：等距投影居中，再放大（鱼是视窗唯一主体）
  const ZOOM = opts.zoom ?? 1.35;
  const raw = createIso(W, H, { originY: 0.77 });
  const k = raw.u * ZOOM;
  const iso = (X, Y, Z) => {
    const [x, y, d] = raw.iso(X, Y, Z);
    return [W / 2 + (x - W / 2) * ZOOM, H / 2 + (y - H / 2) * ZOOM, d];
  };

  const ray = createRay(CONFIG);
  const skel = createSkeleton(ray);

  const wrap = t => ((t % T) + T) % T;

  // ── 下潜强度 0..1：平游 → 压头 → 全力下潜 → 收平
  const diveAt = t => {
    const x = wrap(t) / T;
    if (x < 0.08) return 0;
    if (x < 0.22) return ss(clamp((x - 0.08) / 0.14));
    if (x < 0.80) return 1;
    return 1 - ss(clamp((x - 0.80) / 0.20));
  };

  // ── 拍动频率随下潜加快，整轮相位积分成整数圈
  const hzShapeAt = t => 0.70 + 0.60 * diveAt(t);
  const NPH = 480;
  const PHT = new Float64Array(NPH + 1);
  for (let i = 1; i <= NPH; i++) PHT[i] = PHT[i - 1] + hzShapeAt(((i - 0.5) / NPH) * T);
  const phaseAt = t => {
    const x = clamp(wrap(t) / T) * NPH, i = Math.floor(x), f = x - i;
    return TAU * FLAPS * (PHT[i] + (PHT[Math.min(NPH, i + 1)] - PHT[i]) * f) / PHT[NPH];
  };

  // ── 速度 → 深度：平游慢、下潜快；积分表整轮归一化到正好 1200 m
  const shapeAt = t => 0.30 + 2.30 * diveAt(t);
  const NSP = 480;
  const SPT = new Float64Array(NSP + 1);
  for (let i = 1; i <= NSP; i++) SPT[i] = SPT[i - 1] + shapeAt(((i - 0.5) / NSP) * T);
  const totalShape = SPT[NSP];
  const meanShape = totalShape / NSP;
  const depthAt = t => {
    const x = clamp(wrap(t) / T) * NSP, i = Math.floor(x), f = x - i;
    const acc = SPT[i] + (SPT[Math.min(NSP, i + 1)] - SPT[i]) * f;
    return DEPTH * acc / totalShape;
  };
  const speedAt = t => (DEPTH / T) * shapeAt(t) / meanShape;   // m/s

  // ── 阵发-滑翔（整轮周期）
  const glideAt = t => {
    const a = (wrap(t) / T) * TAU;
    const beat = 0.5 + 0.35 * Math.sin(a + 0.6) + 0.15 * Math.sin(a * 2 + 2.3);
    return ss(clamp((beat - 0.22) / 0.60));
  };

  // ── 鱼的姿态：朝向画面正下方（yaw = π/4），下潜时压头、拍得更猛
  function pose(t) {
    const a = (wrap(t) / T) * TAU;
    const g = glideAt(t);
    const dv = diveAt(t);
    return {
      x: Math.sin(a * 2 + 0.3) * 1.1,
      z: Math.sin(a + 1.2) * 1.1,
      alt: 47 + Math.sin(a) * 3.4 + Math.sin(a * 2 + 1.0) * 1.2 - dv * 5.0,
      yaw: Math.PI / 4 + Math.sin(a + 0.7) * 0.04,
      pitch: 0.02 - 0.38 * dv + Math.sin(a + 0.4) * 0.03,
      roll: Math.sin(a * 2 + 0.9) * 0.05,
      amp: 0.16 + 0.95 * clamp(0.45 * g + 0.95 * dv),
      curl: 0,
      curlSide: -1,
      phase: phaseAt(t),
      breathe: 1 + Math.sin(a * 2 + 0.5) * 0.008,
    };
  }

  // ── 生物光：衬在鱼身后的一团深海蓝
  function drawGlow(p) {
    const [sx, sy] = iso(p.x, p.alt, p.z);
    const R = 180 * (raw.u / 4) * ZOOM;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, R);
    g.addColorStop(0, 'rgba(96,158,255,0.30)');
    g.addColorStop(0.45, 'rgba(58,112,224,0.12)');
    g.addColorStop(1, 'rgba(58,112,224,0)');
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(sx - R, sy - R, R * 2, R * 2);
    ctx.restore();
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    const tt = wrap(t);
    // 深海底色：只有一层平静的纵向渐变
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#06101E');
    bg.addColorStop(0.55, '#081728');
    bg.addColorStop(1, '#0B1E34');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const p = pose(tt);
    drawGlow(p);
    drawRay(ctx, ray, p, k, S, iso);
    drawBones(ctx, skel, p, k, iso, 0.8);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  return { render, depthAt, speedAt };
}
