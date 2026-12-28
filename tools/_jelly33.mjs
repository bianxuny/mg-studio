// 临时：截 33 水母静态确认页的各画布
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const outDir = path.join(ROOT, 'exports', '33-jelly-bloom-水母浮游', 'preview');
fs.mkdirSync(outDir, { recursive: true });
await withServer(base => withPage(`${base}/projects/33-jelly-bloom-水母浮游/preview.html`, async page => {
  await page.waitForFunction('window.previewReady === true', { timeout: 60000 });
  for (const id of ['sA', 'sB', 'sC', 'v0', 'v1', 'v2', 'scene']) {
    const el = await page.$('#' + id);
    const buf = await el.screenshot({ type: 'png' });
    const f = path.join(outDir, id + '.png');
    fs.writeFileSync(f, buf);
    console.log('✓', path.relative(ROOT, f));
  }
}, { viewport: { width: 1200, height: 1000 } }));
