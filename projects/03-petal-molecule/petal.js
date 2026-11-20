// 单片郁金香花瓣：2.5D 分面（左亮右暗，与 core/elements/tulip.js 同一套光影）
// flip ∈ [-1, 1]：绕自身长轴翻转（cos 值），用于漫天飞舞时的翻滚；翻到背面时亮暗面互换
import { lerp } from '../../core/math.js';

export const PETAL_BLUES = [
  { hi: '#A6C8FF', lo: '#4589FF' },
  { hi: '#78A9FF', lo: '#0F62FE' },
  { hi: '#A6C8FF', lo: '#0F62FE' },
  { hi: '#78A9FF', lo: '#0043CE' },
];

// 从某个颜色派生花瓣两面（亮面 = 与白混合）
export function petalTones(hex) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const mix = k => `rgb(${Math.round(lerp(r, 255, k))},${Math.round(lerp(g, 255, k))},${Math.round(lerp(b, 255, k))})`;
  return { hi: mix(0.45), lo: hex };
}

// (x, y) = 花瓣中心；len = 长度（像素）；angle = 指向（弧度，0 = 朝上）
export function drawPetal(ctx, x, y, len, angle, flip, tones, alpha = 1) {
  if (alpha <= 0.004 || len < 0.5) return;
  const w = len * 0.56, f = Math.abs(flip) < 0.06 ? 0.06 * Math.sign(flip || 1) : flip;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y); ctx.rotate(angle); ctx.scale(f, 1);
  const h = len / 2;
  // 杯形花瓣：底部圆、顶部收尖（与郁金香正面花瓣同形）
  const left = new Path2D(`M0 ${h}C${-w * 0.62} ${h * 0.92} ${-w * 0.6} ${-h * 0.5} 0 ${-h}Z`);
  const right = new Path2D(`M0 ${h}C${w * 0.62} ${h * 0.92} ${w * 0.6} ${-h * 0.5} 0 ${-h}Z`);
  const front = f > 0;
  ctx.fillStyle = front ? tones.hi : tones.lo; ctx.fill(left);
  ctx.fillStyle = front ? tones.lo : tones.hi; ctx.fill(right);
  ctx.restore();
  ctx.globalAlpha = 1;
}
