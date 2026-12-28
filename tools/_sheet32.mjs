// 临时：32 深海巡游·鲨（六芒星魔法阵 + 极光光柱 + 双鱼螺旋上升）的时序集合图（两张）
//   A《深海巡游·鲨-时序集合-1080x1244.png》：整轮 16 帧（t = 0.5 … 15.5），4×4，与成片同尺寸
//   B《深海巡游·鲨-开合时序-2160x1440.png》：开场展开 8 帧 + 收场合上 8 帧，每格 540×360，4×4
// 用法：node tools/_sheet32.mjs
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const timesA = Array.from({ length: 16 }, (_, i) => i + 0.5);
const timesB = Array.from({ length: 16 }, (_, i) => +(0.2 + i * 0.2).toFixed(1));   // 开场：法阵展开 → 光柱冲起 → 鱼入画

const outDir = path.join(ROOT, 'exports', '32-stingray-shark-深海巡游·鲨');
const outA = path.join(outDir, '深海巡游·鲨-时序集合-1080x1244.png');
const outB = path.join(outDir, '深海巡游·鲨-开场时序-1520x1752.png');

await withServer(base => withPage(`${base}/projects/32-stingray-shark-深海巡游·鲨/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  await page.evaluate(() => document.fonts.load('600 12px "IBM Plex Mono"'));

  // ── A：整轮 4×4 全画面
  {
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
  }

  // ── B：开场展开 8 帧 + 收场合上 8 帧（全画面缩到 540×360 前先裁 810×540 中段）
  {
    const data = await page.evaluate(async ({ times }) => {
      const src = document.querySelector('#mg-stage canvas');
      const W = src.width, H = src.height, cols = 4, rows = 4, cw = 380, ch = 438;   // 全画面（含底边进场带）
      const c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * ch;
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
        x.fillText(`${String(i + 1).padStart(2, '0')}  ${t.toFixed(1)}s`, px + 10, py + 20);
      });
      return c.toDataURL('image/png');
    }, { times: timesB });
    fs.writeFileSync(outB, Buffer.from(data.split(',')[1], 'base64'));
    console.log('✓', path.relative(ROOT, outB));
  }
}));
