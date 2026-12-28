// 临时：36 与鲨共舞 的时序集合图
//   exports/36-diver-shark-与鲨共舞/与鲨共舞-时序集合-1080x1244.png  整轮 16 帧 4×4 全画面
// 用法：node tools/_sheet36.mjs
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const timesA = Array.from({ length: 16 }, (_, i) => i + 0.5);
const outDir = path.join(ROOT, 'exports', '36-diver-shark-与鲨共舞');
fs.mkdirSync(outDir, { recursive: true });
const outA = path.join(outDir, '与鲨共舞-时序集合-1080x1244.png');

await withServer(base => withPage(`${base}/projects/36-diver-shark-与鲨共舞/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  await page.evaluate(() => document.fonts.load('600 12px "IBM Plex Mono"'));
  const data = await page.evaluate(async ({ times }) => {
    const src = document.querySelector('#mg-stage canvas');
    const W = src.width, H = src.height, cols = 4, rows = 4, cw = W / cols, ch = H / rows;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    times.forEach((t, i) => {
      window.renderAt(t);
      x.drawImage(src, 0, 0, W, H, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
    });
    times.forEach((t, i) => {
      const px = (i % cols) * cw, py = Math.floor(i / cols) * ch;
      x.strokeStyle = 'rgba(51,56,62,0.30)'; x.lineWidth = 1;
      x.strokeRect(px + 0.5, py + 0.5, cw - 1, ch - 1);
      x.font = '600 12px "IBM Plex Mono", ui-monospace, Menlo, monospace';
      x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      x.fillStyle = 'rgba(51,56,62,0.88)';
      x.fillText(`${String(i + 1).padStart(2, '0')}  ${t.toFixed(1)}s`, px + 10, py + 22);
    });
    return c.toDataURL('image/png');
  }, { times: timesA });
  fs.writeFileSync(outA, Buffer.from(data.split(',')[1], 'base64'));
  console.log('✓', path.relative(ROOT, outA));
}));
