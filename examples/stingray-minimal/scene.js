// ════════════════════════════════════════════════════════════════
//  最小案例 · 画面层
//  白底 + 等距网格 + 一条点阵鳐沿圆游动
//  规则：render(t) 只依赖 t 和 S（纯函数），随机量在 createScene 里一次算好
// ════════════════════════════════════════════════════════════════
import { TAU } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { createRay, drawRay, CONFIG } from '../../core/elements/stingray.js';

export async function createScene(canvas, S) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: 0.62 });
  const ray = createRay(CONFIG);          // 点阵数据在创建时一次算好（同一 seed 每帧一致）

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = P.white;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    const z = S.zoom;
    ctx.translate(W / 2, H * 0.55);
    ctx.scale(z, z);
    ctx.translate(-W / 2, -H * 0.55);

    drawIsoGrid(ctx, iso, u, { extent: 60, step: 7 });

    // 沿圆游：角度匀速推进，朝向取切线方向（机体 +x 是鼻尖）
    const th = t * 0.55;
    const R = 26;
    const pose = {
      x: Math.cos(th) * R,
      z: Math.sin(th) * R,
      alt: 30 + Math.sin(t * 1.3) * 3,
      yaw: th + Math.PI / 2,
      pitch: 0,
      roll: 0,
      amp: 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.8)),   // 拍动幅度：0.35 滑行 → 1.0 全力
      phase: t * TAU * 0.95,
    };
    drawRay(ctx, ray, pose, u, S, iso);

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return { render };
}
