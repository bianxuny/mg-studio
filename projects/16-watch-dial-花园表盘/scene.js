// ════════════════════════════════════════════════════════════════
//  花园表盘 · 画面层（静态确认阶段：只出一张定格的表盘，动画待确认后再加）
// ════════════════════════════════════════════════════════════════
import { PALETTE as P } from '../../core/palette.js';
import { watchBox, drawWatch } from './watch.js';

export const CONFIG = {
  variant: 'wreath',   // field | wreath | rings
  hFrac: 0.40,         // 屏幕高 / 画高
  cyFrac: 0.455,       // 表盘中心 / 画高
};

// 悬浮软影：椭圆径向渐变
function groundShadow(ctx, b) {
  const cy = b.y + b.h + b.w * 0.60;
  const rx = b.w * 1.30, ry = rx * 0.20;
  ctx.save(); ctx.translate(b.cx, cy); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, 'rgba(54,64,77,0.15)'); g.addColorStop(0.5, 'rgba(54,64,77,0.07)'); g.addColorStop(1, 'rgba(54,64,77,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    const b = watchBox(W / 2, H * CONFIG.cyFrac, H * CONFIG.hFrac);
    groundShadow(ctx, b);
    drawWatch(ctx, b, CONFIG.variant);
  }

  return { render };
}
