import { createIso } from '../../core/iso.js';
import { loadPillSprite } from '../../core/elements/pill.js';
import { render, STAGES, pillList } from './stage-layout.js';

const sprite = await loadPillSprite();
const cnt = pillList().reduce((a, p) => ((a[p.stage] = (a[p.stage] || 0) + 1), a), {});
console.log('[preview] pills per stage', JSON.stringify(cnt));

const main = document.getElementById('main'), W = main.width, H = main.height;
render(main.getContext('2d'), W, H, sprite);

// 放大：围绕某个世界点（D, S）缩放到画布中心
const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
const at = (D, S) => iso((S + D) / 2, 3, (S - D) / 2);
function zoom(id, D, S, z) {
  const c = document.getElementById(id), [x, y] = at(D, S);
  const ctx = c.getContext('2d');
  // 先在 1080×1244 的虚拟画布上渲染，再取放大区域；用 render 的 view 参数把 (x, y) 放到 c 中心
  const off = document.createElement('canvas'); off.width = W; off.height = H;
  render(off.getContext('2d'), W, H, sprite, { z, fx: x, fy: y });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(off, x - c.width / 2, y - c.height / 2, c.width, c.height, 0, 0, c.width, c.height);
}
zoom('z1', 0, -72, 2.2);                        // 循环（周围是整列）
zoom('z2', 0, 38, 2.4);                         // 淘汰 → 成药
window.previewReady = true;
