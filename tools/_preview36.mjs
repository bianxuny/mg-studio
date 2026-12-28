// 临时：把 36 与鲨共舞 preview.html 的静态帧逐张截出来（画布原始像素）
// 用法：node tools/_preview36.mjs [id...]（默认 sA sB sC zA zB zC scene）
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['sA', 'sB', 'sC', 'zA', 'zB', 'zC', 'scene'];
const outDir = path.join(ROOT, 'exports', '36-diver-shark-与鲨共舞', 'preview');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/36-diver-shark-与鲨共舞/preview.html`, async page => {
  await page.waitForFunction('window.previewReady === true', { timeout: 60000 });
  await page.evaluate(() => document.fonts.load('500 12px "IBM Plex Mono"'));
  for (const id of ids) {
    const d = await page.evaluate(cid => {
      const c = document.getElementById(cid);
      if (!c) return null;
      return c.toDataURL('image/png');
    }, id);
    if (!d) { console.log('missing', id); continue; }
    const f = path.join(outDir, `${id}.png`);
    fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
    console.log('✓', path.relative(ROOT, f));
  }
}, { viewport: { width: 1200, height: 1000 } }));
