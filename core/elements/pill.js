// 01 的药丸（Figma 原件）静态精灵：左右两半玻璃 + 800 个 0/1 原字形，闭合态，保留 Figma 里的 -8° 姿态
// 数据来自 core/assets/pill.json（tools/figma/extract-pill.py 从画板 SVG 提取）
// 用法：const sprite = await loadPillSprite({ digits: true });  drawPill(ctx, sprite, x, y, k, rot, alpha)  // k = 每 Figma 单位多少像素
//       digits: false → 只画玻璃外壳，不画里面的 0/1
import PILL from '../assets/pill.json';

const LEVELS = [28, 14, 7, 3.5, 1.75];   // 每单位像素数的 mipmap 档位：缩小绘制时用最接近的一档，避免锯齿

export async function loadPillSprite({ digits = true } = {}) {
  const [vx, vy, vw, vh] = PILL.view;
  const img = async svg => { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await i.decode(); return i; };
  const [L, R] = await Promise.all([img(PILL.left), img(PILL.right)]);
  const top = document.createElement('canvas'); top.width = Math.ceil(vw * LEVELS[0]); top.height = Math.ceil(vh * LEVELS[0]);
  const x = top.getContext('2d'); x.scale(LEVELS[0], LEVELS[0]); x.translate(-vx, -vy);
  x.drawImage(L, vx, vy, vw, vh); x.drawImage(R, vx, vy, vw, vh);
  if (digits) for (const [, d, fill, op] of PILL.digits) { x.globalAlpha = op; x.fillStyle = fill; x.fill(new Path2D(d)); }
  const levels = [{ px: LEVELS[0], canvas: top }];
  for (let i = 1; i < LEVELS.length; i++) {   // 逐档对半缩小，质量好
    const prev = levels[i - 1].canvas, c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil(vw * LEVELS[i])); c.height = Math.max(2, Math.ceil(vh * LEVELS[i]));
    const cx = c.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(prev, 0, 0, c.width, c.height);
    levels.push({ px: LEVELS[i], canvas: c });
  }
  return { levels, w: vw, h: vh, cx: PILL.center[0] - vx, cy: PILL.center[1] - vy };
}

// (x, y) = 药丸中心（屏幕像素）；k = 每 Figma 单位的屏幕像素；rot = 在 -8° 基础上再转的弧度
export function drawPill(ctx, sprite, x, y, k, rot = 0, alpha = 1) {
  const lv = sprite.levels.slice().reverse().find(l => l.px >= k) || sprite.levels[0];
  ctx.save(); ctx.globalAlpha = alpha; ctx.imageSmoothingQuality = 'high';
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.drawImage(lv.canvas, -sprite.cx * k, -sprite.cy * k, sprite.w * k, sprite.h * k);
  ctx.restore(); ctx.globalAlpha = 1;
}
