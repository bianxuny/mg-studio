// 临时：把 28 深海巡游 整轮 16 秒按 1s 间隔取 16 帧，拼成与成片同尺寸（1080×1244）的 4×4 时序集合图
// 用法：node tools/_sheet28.mjs
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const clamp = x => Math.max(0, Math.min(1, x));
const ss = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const T = 16, DEPTH = 1200;
const diveAt = t => { const x = t / T; if (x < 0.08) return 0; if (x < 0.22) return ss((x - 0.08) / 0.14); if (x < 0.80) return 1; return 1 - ss((x - 0.80) / 0.20); };
const shapeAt = t => 0.30 + 2.30 * diveAt(t);
const N = 480, SPT = [0];
for (let i = 1; i <= N; i++) SPT[i] = SPT[i - 1] + shapeAt(((i - 0.5) / N) * T);
const depthAt = t => { const x = clamp(t / T) * N, i = Math.floor(x), f = x - i; return DEPTH * (SPT[i] + (SPT[Math.min(N, i + 1)] - SPT[i]) * f) / SPT[N]; };

const times = Array.from({ length: 16 }, (_, i) => i + 0.5);
const depths = times.map(t => Math.floor(depthAt(t)));

const outDir = path.join(ROOT, 'exports', '28-stingray-loop-深海巡游');
const out = path.join(outDir, '深海巡游-时序集合-1080x1244.png');

await withServer(base => withPage(`${base}/projects/28-stingray-loop-深海巡游/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  const data = await page.evaluate(async ({ times, depths }) => {
    await document.fonts.load('600 12px "IBM Plex Mono"');
    const src = document.querySelector('#mg-stage canvas');
    const W = src.width, H = src.height, cols = 4, rows = 4, cw = W / cols, ch = H / rows;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    times.forEach((t, i) => {
      window.renderAt(t);
      const px = (i % cols) * cw, py = Math.floor(i / cols) * ch;
      x.drawImage(src, 0, 0, W, H, px, py, cw, ch);
    });
    // 每格左上角小标注 + 细分割线
    times.forEach((t, i) => {
      const px = (i % cols) * cw, py = Math.floor(i / cols) * ch;
      const light = depths[i] < 560;                        // 浅水白底 → 深墨字；深水暗底 → 冷白字
      x.strokeStyle = 'rgba(110,120,134,0.38)';
      x.lineWidth = 1;
      x.strokeRect(px + 0.5, py + 0.5, cw - 1, ch - 1);
      x.font = '600 12px "IBM Plex Mono", ui-monospace, Menlo, monospace';
      x.textBaseline = 'alphabetic';
      x.textAlign = 'left';
      x.fillStyle = light ? 'rgba(51,56,62,0.88)' : 'rgba(200,220,240,0.9)';
      x.fillText(`${String(i + 1).padStart(2, '0')}  ${t.toFixed(1)}s`, px + 10, py + 22);
      x.fillStyle = light ? 'rgba(51,56,62,0.6)' : 'rgba(166,200,255,0.72)';
      x.fillText(`${String(depths[i]).padStart(4, '0')} m`, px + 10, py + 38);
    });
    return c.toDataURL('image/png');
  }, { times, depths });
  fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
}));
console.log('✓', path.relative(ROOT, out));
console.log('times', times.join(' '));
console.log('depths', depths.join(' '));
