// ════════════════════════════════════════════════════════════════
//  画面层：只负责「画什么」，render(t) 只依赖 t 和 S → 可逐帧精确导出
//  规则：不用 Math.random / Date.now（用 rng(seed)）；每次 save/restore 后重置 globalAlpha
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, rgba } from '../../core/math.js';
import { drawGlyph } from '../../core/sprites.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';

export const CONFIG = {
  count: 240,       // 粒子数量
  radius: 40,       // 轨道半径（世界单位）
};

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: 0.66 });

  // 预生成：所有随机量在这里一次算好（同一 seed → 每帧一致）
  const r = rng(7);
  const dots = Array.from({ length: CONFIG.count }, () => ({
    th: r() * TAU, rr: CONFIG.radius * (0.85 + r() * 0.3), h: 18 + r() * 10,
    ch: r() < 0.5 ? '0' : '1', col: [P.green, P.green2, P.green3][Math.floor(r() * 3)], v: 0.8 + r() * 0.4,
  }));

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    const z = S.zoom; ctx.translate(W / 2, H * 0.58); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.58);

    drawIsoGrid(ctx, iso, u);

    // 示例：0/1 从中心展开成环，沿环流动，最后收束落地
    for (const d of dots) {
      const rad = d.rr * S.spread * (1 - 0.6 * S.settle);
      const th = d.th + t * 0.8 * d.v;
      const [x, y, depth] = iso(Math.cos(th) * rad, lerp(d.h, 0, S.settle) * S.enter, Math.sin(th) * rad);
      const a = S.enter * clamp(0.45 + (depth + 60) / 140);   // 远淡近实
      drawGlyph(ctx, d.ch, d.col, x, y, 2.4 * u, a);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }

  return { render };
}
