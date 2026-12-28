// 临时：按指定时刻导出 28 深海巡游 的原帧 PNG（纸杯贴图源）  用法：node tools/_cupsrc28.mjs 0.8 2.8 4.8
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const times = process.argv.slice(2).map(Number);
const outDir = path.join(ROOT, 'exports', '28-stingray-loop-深海巡游', 'cup-src');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/28-stingray-loop-深海巡游/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  for (const t of times) {
    const d = await page.evaluate(tt => {
      window.renderAt(tt);
      const src = document.querySelector('#mg-stage canvas');
      const c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      return c.toDataURL('image/png');
    }, t);
    const f = path.join(outDir, `d${String(t).replace('.', '_')}.png`);
    fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
    console.log('✓', path.relative(ROOT, f), d.length, 'b64');
  }
}));
