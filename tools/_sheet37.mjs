// 临时：37 深海巡游·小卡 的时序集合图（4×4，整轮 16 帧，与成片同尺寸 1920×1080）
// 用法：node tools/_sheet37.mjs
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const times = Array.from({ length: 16 }, (_, i) => +(0.5 + i).toFixed(2));
const outDir = path.join(ROOT, 'exports', '37-deep-sea-cards-深海巡游·小卡');
const out = path.join(outDir, '深海巡游·小卡-时序集合-1920x1080.png');

await withServer(base => withPage(`${base}/projects/37-deep-sea-cards-深海巡游·小卡/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  await page.evaluate(() => document.fonts.load('700 22px "IBM Plex Mono"'));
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
      x.strokeStyle = 'rgba(51,56,62,0.22)'; x.lineWidth = 1;
      x.strokeRect(px + 0.5, py + 0.5, cw - 1, ch - 1);
      x.font = '600 15px "IBM Plex Mono", ui-monospace, Menlo, monospace';
      x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      x.fillStyle = 'rgba(51,56,62,0.85)';
      x.fillText(`${String(i + 1).padStart(2, '0')}  ${t.toFixed(1)}s`, px + 12, py + 24);
    });
    return c.toDataURL('image/png');
  }, { times });
  fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
}));
console.log('✓', path.relative(ROOT, out));
