// 临时：截 33 动画在指定时刻的整张画布
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT, save } from './lib/common.mjs';

const times = process.argv.slice(2).map(Number);
const outDir = path.join(ROOT, 'exports', '33-jelly-bloom-水母浮游', 'frames');
fs.mkdirSync(outDir, { recursive: true });
await withServer(base => withPage(`${base}/projects/33-jelly-bloom-水母浮游/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  for (const t of times) {
    const url = await page.evaluate((t) => {
      window.renderAt(t);
      const c = document.querySelector('#mg-stage canvas');
      window.__c = c;
      return c.toDataURL('image/png');
    }, t);
    const f = path.join(outDir, `frame-${t.toFixed(2)}.png`);
    await save(f, url);
    console.log('✓', path.relative(ROOT, f));
  }
}));
