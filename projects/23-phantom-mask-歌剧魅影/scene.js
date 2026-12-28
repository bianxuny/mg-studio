// 23 · 面具 —— 第一版：白底 + 等距网格，面具竖着浮在地面之上。
// 画幅、地面网格、原点（originY 0.7）全部沿用 22 及更早的系列设定。
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawMask } from './mask.js';

export const CONFIG = {
  // pos = 面具中心的世界坐标（X 右后 / Y 上 / Z 左后），R = 半宽（世界单位）
  mask: { pos: [0, 52, 0], R: 40, tilt: 20, yaw: 20, thick: 5.5 },
};

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

    // 先只是站着，轻轻呼吸一点，好把体积看清楚
    const bob = Math.sin(t * 0.6) * 1.6;
    const m = CONFIG.mask;
    drawMask(ctx, iso, u, { ...m, pos: [m.pos[0], m.pos[1] + bob, m.pos[2]] });
  }
  return { render };
}
