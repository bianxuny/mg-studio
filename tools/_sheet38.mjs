// 临时：38 情绪遥测 的时序集合图（4×4，整轮 16 帧，与成片同尺寸 880×520 → 2× 放大为 1760×1040）
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const times = Array.from({ length: 16 }, (_, i) => +(0.5 + i).toFixed(2));
const outDir = path.join(ROOT, 'exports', '38-mood-recognition-情绪遥测');
const out = path.join(outDir, '情绪遥测-时序集合-1760x1040.png');

await withServer(base => withPage(`${base}/projects/38-mood-recognition-情绪遥测/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  await page.evaluate(() => document.fonts.load('500 9px "Roboto Mono"'));
  const data = await page.evaluate(async ({ times }) => {
    const src = document.querySelector('#mg-stage canvas');
    const W = src.width, H = src.height, cols = 4, rows = 4, cw = W * 2 / cols, ch = H * 2 / rows;
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    times.forEach((t, i) => {
      window.renderAt(t);
      x.drawImage(src, 0, 0, W, H, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
    });
    times.forEach((t, i) => {
      const px = (i % cols) * cw, py = Math.floor(i / cols) * ch;
      x.strokeStyle = 'rgba(255,255,255,0.14)'; x.lineWidth = 1;
      x.strokeRect(px + 0.5, py + 0.5, cw - 1, ch - 1);
      x.font = '600 15px "Roboto Mono", ui-monospace, Menlo, monospace';
      x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      x.fillStyle = 'rgba(242,242,242,0.8)';
      x.fillText(`${String(i + 1).padStart(2, '0')}  ${t.toFixed(1)}s`, px + 12, py + 24);
    });
    return c.toDataURL('image/png');
  }, { times });
  fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
}));
console.log('✓', path.relative(ROOT, out));
