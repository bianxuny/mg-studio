// 花园表盘 · 静态确认页：圆形花圃（放大 + 实际画幅）
import { drawStage } from './watch.js';

function blank(cv) {
  const ctx = cv.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, cv.width, cv.height);
  return ctx;
}

// ① 放大
{
  const cv = document.getElementById('v0'), ctx = blank(cv);
  drawStage(ctx, cv.width, cv.height, { hFrac: 0.70, cyFrac: 0.50 });
}
// ② 花圃更大一档（左右被屏幕裁掉一点）
{
  const cv = document.getElementById('v1'), ctx = blank(cv);
  drawStage(ctx, cv.width, cv.height, { hFrac: 0.70, cyFrac: 0.50, dial: { uFrac: 0.0112, oyFrac: 0.57 } });
}
// ③ 实际画幅
{
  const cv = document.getElementById('scene'), ctx = blank(cv);
  drawStage(ctx, cv.width, cv.height);
}
