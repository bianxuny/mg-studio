import { drawJelly, JC } from './jelly.js';
import { TAU } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';

// 色卡
const sw = document.getElementById('sw');
for (const v of Object.values(JC)) {
  sw.insertAdjacentHTML('beforeend', `<div><em style="background:${v}"></em>${v}</div>`);
}

// ① 三种画法（收缩中态）
const STYLES = [['sA', 'dots'], ['sB', 'dots'], ['sC', 'dots']];
for (const [id, style] of STYLES) {
  const c = document.getElementById(id), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  drawJelly(ctx, c.width / 2, 56, 150, { style, pulse: 0.35, phase: 0.6, tilt: -0.05 });
}

// ② 收缩三态（B 平涂）
[0, 0.5, 1].forEach((o, i) => {
  const c = document.getElementById(`v${i}`), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  drawJelly(ctx, c.width / 2, 56, 150, { style: 'dots', pulse: o, phase: 0.6 });
});

// ③ 实际尺寸：card 1080×1244，点阵，三只高低错落
const cv = document.getElementById('scene'), ctx = cv.getContext('2d');
const W = cv.width, H = cv.height;
ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
// 系列签名：等距网格地面，水母浮在上方
const { iso, u } = createIso(W, H, { originY: 0.80 });
drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });

const FAMILY = [
  { style: 'dots', x: 340, y: 230, R: 128, pulse: 0.25, phase: 0.4, tilt: -0.06, alpha: 1 },
  { style: 'dots', x: 740, y: 440, R: 96, pulse: 0.6, phase: 2.1, tilt: 0.08, alpha: 0.92 },
  { style: 'dots', x: 560, y: 740, R: 76, pulse: 0.1, phase: 4.0, tilt: -0.04, alpha: 0.8 },
];
for (const f of FAMILY) drawJelly(ctx, f.x, f.y, f.R, f);

window.previewReady = true;
