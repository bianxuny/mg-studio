// 锁链静态确认页：链节放大 + 四条链的实际尺寸（与动画同一套 2D 画法）
import { makeChain2D, drawChain2D } from './chain.js';

const BASE = '#697077';
const R = 14, TUBE = 1.4;

function clear(cv) {
  const ctx = cv.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  return ctx;
}

// 一条竖直的链：从 (cx, y0) 往下 length
const vchain = (cx, y0, length, R) =>
  makeChain2D([cx, y0], [cx, y0 + length * 0.33], [cx, y0 + length * 0.66], [cx, y0 + length], { R, gap: 1.58 });

// ① 链节放大（两节相扣）
{
  const cv = document.getElementById('v0'), ctx = clear(cv), r = 78;
  const { links } = vchain(cv.width / 2, cv.height / 2 - 2.4 * r, 4.8 * r, r);
  drawChain2D(ctx, links, { R: r, tube: r * 0.10, base: BASE });
}
// ② 一段链（放大）
{
  const cv = document.getElementById('v1'), ctx = clear(cv), r = 34;
  const { links } = vchain(cv.width / 2, cv.height / 2 - 6 * r, 12 * r, r);
  drawChain2D(ctx, links, { R: r, tube: r * 0.10, base: BASE });
}
// ③ 实际尺寸
{
  const cv = document.getElementById('v2'), ctx = clear(cv), r = 14;
  const { links } = vchain(cv.width / 2, cv.height / 2 - 6 * r, 12 * r, r);
  drawChain2D(ctx, links, { R: r, tube: r * 0.10, base: BASE });
}
// ④ 四条链，1:1（与动画一致的曲线）
{
  const cv = document.getElementById('scene'), ctx = clear(cv);
  const W = cv.width, H = cv.height, cx = W / 2;
  const xB = [0.34, 0.155, 0.155, 0.34], xT = [0.045, 0.016, 0.016, 0.045];
  xB.forEach((xb, j) => {
    const x0 = cx + xb * W, x1 = cx + xT[j] * W;
    const { links } = makeChain2D([x0, H + 10], [x0 + (x1 - x0) * 0.34, H * 0.56], [x1, H * 0.12], [x1, -H * 0.25],
      { R: W * 0.013, gap: 1.58 });
    drawChain2D(ctx, links, { R: W * 0.013, tube: W * 0.013 * 0.10, base: BASE });
  });
}
