// 蝶舞花园 —— 画面层（尚未实现：本版只定 `timeline.js` 里的时序）
// 计划：复用 02 的花园（core/elements/garden.js 的布局与 tulipShapes）与 09 的蝴蝶（同尺寸）。
import { ACTS } from './timeline.js';
import { PALETTE as P } from '../../core/palette.js';

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
  }
  return { render };
}
