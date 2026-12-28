import { drawShrimp, SC } from './shrimp.js';
import { TAU } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';

// 色卡
const sw = document.getElementById('sw');
for (const [k, v] of Object.entries(SC)) {
  sw.insertAdjacentHTML('beforeend', `<div><em style="background:${v}"></em>${k} ${v}</div>`);
}

// ① 三个姿态（放大）
const POSES = [
  ['sA', { bend: 0.15, pleoAmp: 1.0, pleoPhase: 0.6, tilt: -0.02, flick: 0 }],
  ['sB', { bend: 0.60, pleoAmp: 0.5, pleoPhase: 1.4, tilt: -0.05, flick: 0.55 }],
  ['sC', { bend: 1.00, pleoAmp: 0.1, pleoPhase: 2.2, tilt: -0.09, flick: 1 }],
];
for (const [id, o] of POSES) {
  const c = document.getElementById(id), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  drawShrimp(ctx, c.width * 0.52, c.height * 0.44, 300, { enter: 1, time: 3.0, glow: 1, ...o });
}

// ② 局部放大（×2.4）：平移把局部放到画布中心
const ZOOM = [
  ['zA', 0.95, -0.08],
  ['zB', 0.20, 0.22],
  ['zC', -0.82, 0.04],
];
for (const [id, cx, cy] of ZOOM) {
  const c = document.getElementById(id), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.save();
  ctx.translate(c.width / 2, c.height / 2);
  ctx.scale(2.4, 2.4);
  ctx.translate(-cx, -cy);
  drawShrimp(ctx, 0, 0, 300, { enter: 1, time: 3.0, glow: 1, bend: 0.15, pleoAmp: 1.0, pleoPhase: 0.6, tilt: 0, flick: 0 });
  ctx.restore();
}

// ③ 实际尺寸：card 1080×1244
const cv = document.getElementById('scene'), ctx = cv.getContext('2d');
const W = cv.width, H = cv.height;
ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
const { iso, u } = createIso(W, H, { originY: 0.80 });
drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });
drawShrimp(ctx, W * 0.42, H * 0.40, 292, {
  enter: 1, bend: 0.15, tilt: -0.02, alpha: 1, time: 3.0,
  pleoPhase: 0.6, pleoAmp: 1, glow: 1, flick: 0,
});

window.previewReady = true;
