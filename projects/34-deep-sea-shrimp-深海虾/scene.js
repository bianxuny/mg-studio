// ════════════════════════════════════════════════════════════════
//  画面层：只负责「画什么」，render(t) 只依赖 t 和 S → 可逐帧精确导出
//  规则：不用 Math.random / Date.now（用 rng(seed)）；每次绘制前重置 globalAlpha
//
//  一只深海红虾：白底 + 等距网格上方，游泳足按后→前的相位波打水，
//  尾部一屈一弹（尾击逃逸反射），整只缓慢向右巡游。
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { clamp, lerp, TAU } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawShrimp } from './shrimp.js';

export const CONFIG = {
  R: 292,            // 体长的一半（像素）
  x0: 0.42, x1: 0.58, y: 0.40,   // 画面比例：起点 / 终点 / 高度
  hz: 1.7,           // 游泳足打水频率
  gridOrigin: 0.80,
};

export async function createScene(canvas, S) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: CONFIG.gridOrigin });

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    const z = S.zoom;
    ctx.translate(W / 2, H * 0.54); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.54);

    drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });

    const beatHz = CONFIG.hz * (1 + 0.5 * S.flick);
    const pleoPhase = t * TAU * beatHz;
    const bob = Math.sin(t * TAU * 0.45) * 7;
    const tilt = -0.02 + 0.028 * Math.sin(t * TAU * 0.45 + 0.7) - 0.09 * S.flick;
    const x = lerp(W * CONFIG.x0, W * CONFIG.x1, S.swim) + S.surge * W * 0.14;
    const y = H * CONFIG.y + bob - S.flick * H * 0.012;

    drawShrimp(ctx, x, y, CONFIG.R, {
      enter: S.enter,
      bend: 0.15 + 0.85 * S.flick,
      tilt,
      alpha: 1,
      time: t,
      pleoPhase,
      pleoAmp: S.beat * (1 - 0.9 * S.flick),
      glow: 1,
      flick: S.flick,
    });

    // 片尾整体淡出到白底
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1 - clamp(S.fade ?? 1);
    ctx.fillStyle = P.white;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  return { render };
}
