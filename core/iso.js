// 等距（2.5D）投影 + 系列签名元素「等距网格地面」
// 设计单位 u = H / 190（与 Figma 165×190 画板一致）；世界坐标 X 向右后、Z 向左后、Y 向上
import { rgba } from './math.js';

export function createIso(W, H, { originX = 0.5, originY = 0.7 } = {}) {
  const u = H / 190;
  const C30 = Math.cos(Math.PI / 6), S30 = Math.sin(Math.PI / 6);
  const OX = W * originX, OY = H * originY;
  // 返回 [屏幕 x, 屏幕 y, 深度]；深度 = X + Z，越大越靠近镜头（用于前后遮挡、远淡近实）
  const iso = (X, Y, Z) => [OX + (X - Z) * C30 * u, OY + ((X + Z) * S30 - Y) * u, X + Z];
  return { iso, u, C30, S30, OX, OY };
}

// 网格地面：中间实、四周渐隐（Lottie 系列风格：#C9C9C9，细线）
export function drawIsoGrid(ctx, iso, u, { extent = 84, step = 7, color = '#C9C9C9', alpha = 0.95 } = {}) {
  ctx.save(); ctx.lineWidth = Math.max(0.5, 0.2 * u);
  for (let i = -extent; i <= extent; i += step) {
    for (const [a, b] of [[[i, -extent], [i, extent]], [[-extent, i], [extent, i]]]) {
      const [x0, y0] = iso(a[0], 0, a[1]), [x1, y1] = iso(b[0], 0, b[1]);
      const g = ctx.createLinearGradient(x0, y0, x1, y1), e = 1 - Math.abs(i) / extent;
      g.addColorStop(0, rgba(color, 0)); g.addColorStop(0.5, rgba(color, alpha * e)); g.addColorStop(1, rgba(color, 0));
      ctx.strokeStyle = g; ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
  }
  ctx.restore();
}
