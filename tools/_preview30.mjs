// 临时：把 30 深潜小卡 preview.html 的四张方案静态帧逐张截出来
// 用法：node tools/_preview30.mjs [id...]（默认 s1 s2 s3 s4）
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['s1', 's2', 's3', 's4'];
const outDir = path.join(ROOT, 'exports', '30-dive-card-深潜小卡', 'preview');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/30-dive-card-深潜小卡/preview.html`, async page => {
  await page.waitForFunction('window.previewReady === true', { timeout: 60000 });
  await page.setViewport({ width: 1200, height: 1000, deviceScaleFactor: 1 });
  for (const id of ids) {
    const el = await page.$(`#${id}`);
    if (!el) { console.log('missing', id); continue; }
    const buf = await el.screenshot({ type: 'png' });
    const f = path.join(outDir, `scheme${id.slice(1)}.png`);
    fs.writeFileSync(f, buf);
    console.log('✓', path.relative(ROOT, f));
  }
}, { viewport: { width: 1200, height: 1000 } }));
