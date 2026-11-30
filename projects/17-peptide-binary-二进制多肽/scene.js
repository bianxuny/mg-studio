// 二进制多肽 · 静态确认阶段的画面（动画待方案确认后加）
import { buildModel, linkBonds, fit, drawPeptide } from './peptide.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';

export const CONFIG = {
  yaw: 0.42,          // 绕竖轴转的角度（弧度）
  tilt: 0.30,         // 俯视角度
  hFrac: 0.55,        // 模型高 / 画高
  cyFrac: 0.44,       // 模型中心 / 画高
  glyph: 0.28,        // 静态确认：0/1 覆盖量（0 = 纯实体）
};

const model = linkBonds(buildModel());

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: 0.80 });
  const pose = fit(model, { cx: W / 2, cy: H * CONFIG.cyFrac, targetH: H * CONFIG.hFrac, yaw: CONFIG.yaw, tilt: CONFIG.tilt });

  return {
    render() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
      drawIsoGrid(ctx, iso, u);

      // 悬浮软影
      ctx.save();
      const g = ctx.createRadialGradient(W / 2, H * 0.80, 0, W / 2, H * 0.80, W * 0.16);
      g.addColorStop(0, 'rgba(54,64,77,0.11)'); g.addColorStop(1, 'rgba(54,64,77,0)');
      ctx.fillStyle = g;
      ctx.translate(W / 2, H * 0.80); ctx.scale(1, 0.26); ctx.translate(-W / 2, -H * 0.80);
      ctx.beginPath(); ctx.arc(W / 2, H * 0.80, W * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      drawPeptide(ctx, model, pose, { solid: 1, glyph: CONFIG.glyph });
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    },
  };
}
