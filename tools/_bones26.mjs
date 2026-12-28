// 临时：只截画布（骨骼诊断用）  用法：node tools/_bones26.mjs <urlPath> <out.png>
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const [url, out, clip, dsf] = process.argv.slice(2);
await withServer(base => withPage(base + url, async page => {
  await page.setViewport({ width: 1240, height: 1400, deviceScaleFactor: +(dsf || 1) });
  await new Promise(r => setTimeout(r, 1600));
  const el = await page.$('#mg-stage canvas');
  const [x, y, w, h] = (clip || '').split(',').map(Number);
  const opt = w ? { clip: { x, y, width: w, height: h } } : {};
  fs.writeFileSync(out, await el.screenshot(opt));
}, { viewport: { width: 1240, height: 1400 } }));
console.log('✓', out);
