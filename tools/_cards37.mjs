// 临时：按时刻截 37 深海巡游·小卡 画布  用法：node tools/_cards37.mjs <prefix> t1 t2 ...
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const [prefix, ...ts] = process.argv.slice(2);
const outDir = path.join(ROOT, 'exports', '37-deep-sea-cards-深海巡游·小卡', 'frames');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/37-deep-sea-cards-深海巡游·小卡/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  for (const t of ts.map(Number)) {
    const d = await page.evaluate(tt => {
      window.renderAt(tt);
      const src = document.querySelector('#mg-stage canvas');
      const c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      return c.toDataURL('image/png');
    }, t);
    const f = path.join(outDir, `${prefix}-t${String(t).replace('.', '_')}.png`);
    fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
    console.log('✓', path.relative(ROOT, f));
  }
}));
