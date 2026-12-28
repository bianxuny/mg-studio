// ════════════════════════════════════════════════════════════════
//  画面层：只负责「画什么」，render(t) 只依赖 t 和 S → 可逐帧精确导出
//  proteinbase 竞赛页 hero 的蛋白质动画（1064×766）：
//    深色底 #10121d · 左侧 ASCII 字符场 / 右侧实体丝带
//    帧序列在构建期用原页面同一套 three.js 管线烘焙（bake.js → tools/build-protein-hero.mjs），
//    运行时 Canvas 2D 只按帧号 drawImage。
//  四角 HUD 面板已拆到 hud.js（当前版本不画）。
// ════════════════════════════════════════════════════════════════
import { clamp } from '../../core/math.js';

export const CONFIG = {
  base: [1064, 766],
  bg: '#10121d',
  // 帧序列（assets/frames/meta.json）：10 s @ 30 fps，前 1.33 s 是残基描出（intro），之后持续旋转
  fps: 30, count: 300, w: 1064, h: 766,
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const k = W / CONFIG.base[0];           // 非基准画幅时整体等比缩放

  // 注意：Vite 会把 `new URL('./assets/frames/', import.meta.url)` 重写成不带结尾斜杠的路径，
  // 所以这里用模板串拼帧名，让浏览器按模块 URL 自己解析相对路径。
  const meta = await (await fetch(new URL('./assets/frames/meta.json', import.meta.url))).json();
  const frames = await Promise.all(
    Array.from({ length: meta.count }, (_, i) => loadImage(new URL(`./assets/frames/f_${String(i).padStart(3, '0')}.webp`, import.meta.url).href)),
  );

  function render(t) {
    const i = clamp(Math.floor(t * meta.fps + 1e-6), 0, meta.count - 1);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = CONFIG.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(frames[i], 0, 0, meta.w, meta.h);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { render };
}
