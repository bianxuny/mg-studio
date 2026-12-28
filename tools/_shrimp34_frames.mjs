// 临时：截 34 深海虾在指定时刻的整张画布
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT, save } from './lib/common.mjs';

const times = process.argv.slice(2).map(Number);
const outDir = path.join(ROOT, 'exports', '34-deep-sea-shrimp-深海虾', 'frames');
fs.mkdirSync(outDir, { recursive: true });
await withServer(base => withPage(`${base}/projects/34-deep-sea-shrimp-深海虾/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  for (const t of times) {
    const url = await page.evaluate((t) => {
      window.renderAt(t);
      return document.querySelector('#mg-stage canvas').toDataURL('image/png');
    }, t);
    const f = path.join(outDir, `frame-${t.toFixed(2)}.png`);
    await save(f, url);
    console.log('✓', path.relative(ROOT, f));
  }
}));
